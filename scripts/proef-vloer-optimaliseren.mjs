/**
 * Proef: de paalafstand van de vloer op palen optimaliseren op de kosten.
 *
 * Rekent de module `vloer-op-palen` door voor een reeks paalafstanden, met de echte
 * server van Open FEM Studio, precies zoals Optimaliseren in de tab Varianten dat doet:
 * per combinatie de verzoeken van het blad naar de server, het antwoord terug in het
 * blad, en dan het oordeel (voldoet het blad?) en het doel (het totaal K van de
 * begroting, per m² vloer). `zoekLaagste` kiest de goedkoopste combinatie die voldoet.
 *
 * De proef toont per combinatie: de grootste UC, het oordeel, de paalbelasting, de
 * schacht van de paal, de posten van de begroting en het totaal. Daarna het antwoord van
 * de zoeker. Zo is te zien waarom het optimum ligt waar het ligt: een groter raster kost
 * minder palen per m², maar vraagt een zwaardere paal en meer van de vloer.
 *
 * Draaien:  node scripts/proef-vloer-optimaliseren.mjs [--snel | --advies]
 *   --snel   alleen de paalafstand, bij de standaardvloer
 *   --advies alleen de paalafstand met de paal uit een funderingsadvies: per combinatie kiest
 *            het blad de maat en het paalpuntniveau (een verzonnen advies, hieronder)
 * Zonder --snel ook de paalafstand samen met de vloerdikte (twee velden).
 *
 * Waar de server staat: OCSS_FEM_SERVER, of de geïnstalleerde FEM Studio. Zonder server
 * stopt de proef; het is geen controle voor CI (scripts/check-kosten-onderdelen.mjs rekent
 * de begroting zelf na, zonder server).
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { alsAntwoord, femArgumenten, femBewaar, kernAanroepen, kernVerzoekBewaard } from "../packages/core/dist/index.js";

const { rekenVariant, rooster, zoekLaagste } = await import("../packages/desktop/src/rekenen/varianten.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const VLOER = readFileSync(join(hier, "../packages/desktop/src/templates/vloer-op-palen.cpd"), "utf8").replace(/\r\n/g, "\n");
const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 1 };

const kandidaten = [
  process.env.OCSS_FEM_SERVER,
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Open FEM Studio", "openaec-mcp-server.exe"),
  process.env.ProgramFiles && join(process.env.ProgramFiles, "Open FEM Studio", "openaec-mcp-server.exe"),
  "/Applications/Open FEM Studio.app/Contents/MacOS/openaec-mcp-server",
  "/usr/bin/openaec-mcp-server",
].filter(Boolean);
const server = kandidaten.find((p) => existsSync(p));
if (!server) {
  console.log("Geen FEM Studio gevonden: zet OCSS_FEM_SERVER of installeer Open FEM Studio.");
  process.exit(1);
}

/** Eén server over stdin/stdout: één JSON-RPC-bericht per regel, antwoorden op id. */
function start(pad) {
  const kind = spawn(pad, [], { stdio: ["pipe", "pipe", "ignore"] });
  const wacht = new Map();
  let buffer = "";
  kind.stdout.on("data", (d) => {
    buffer += d.toString("utf8");
    let i;
    while ((i = buffer.indexOf("\n")) >= 0) {
      const regel = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!regel) continue;
      let v;
      try {
        v = JSON.parse(regel);
      } catch {
        continue;
      }
      if (v.id != null && wacht.has(v.id)) {
        wacht.get(v.id)(v);
        wacht.delete(v.id);
      }
    }
  });
  let id = 0;
  const roep = (method, params) =>
    new Promise((klaar) => {
      const n = ++id;
      wacht.set(n, klaar);
      kind.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n");
    });
  return { roep, stop: () => kind.kill() };
}

const fem = start(server);
const init = await fem.roep("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "proef-vloer-optimaliseren", version: "1" } });
const herkomst = { versie: init.result?.serverInfo?.version ?? "" };
console.log(`FEM Studio ${herkomst.versie}`);

/** De antwoorden van de server, op de hash van het verzoek: een combinatie die al gerekend is, kost niets meer. */
const toetsingen = {};
let sommen = 0;
let rekentijd = 0;

/** Een verzonnen funderingsadvies, in de vorm van `studio_get_foundation_advice`: draagvermogen groeit met maat en diepte. */
const keuzes = [250, 290, 320, 350, 400].flatMap((maat) => [-16, -17, -18, -19, -20].map((z) => ({
  calculation: "Paal", pileTypeId: "concrete-prefab-prestressed-driven", sizeMm: maat, sideBMm: maat, headNap: -0.5, toeNap: z,
  lengthM: -0.5 - z, rcNetD: Math.round((maat / 290) ** 2 * (650 + 130 * (-16 - z))), governingCptId: "S01",
})));
const ADVIES = { advice: { id: "a", name: "Proef", reference: "", version: "1.0", status: "concept" }, cptIds: ["S01"], count: keuzes.length, options: keuzes, notComputed: [] };

/** Eén aanroep van een tool van de server; een fout van de server is een fout hier. */
async function aanroep(tool, argumenten) {
  if (tool === "studio_get_foundation_advice") return ADVIES;
  const r = await fem.roep("tools/call", { name: tool, arguments: argumenten });
  sommen++;
  if (r.error || r.result?.isError) throw new Error(r.error?.message ?? r.result.content?.[0]?.text ?? "fout van de server");
  return r.result.structuredContent ?? JSON.parse(r.result.content[0].text);
}

/** Rekent het blad door met deze invoer; vraagt de server wat het blad nog mist. */
async function beoordeel(waarden) {
  for (let ronde = 0; ronde < 8; ronde++) {
    const u = rekenVariant(VLOER, waarden, SCOPE, "Vloer op palen", { evalOpties: { toetsModus: "vragen", toetsingen } });
    const open = u.verzoeken.filter((v) => !toetsingen[v.hash]);
    if (open.length === 0) return u.fout ? null : { resultaat: u.resultaat, getallen: u.getallen };
    for (const v of open) {
      const t0 = Date.now();
      // Een @fem-blok geeft zijn rekenmodel mee; een @kern-blok een aanroep of een reeks aanroepen.
      const ruw = v.bewaar ? await aanroep(v.tool, femArgumenten(v.bewaar)) : await kernAanroepen(v, aanroep);
      rekentijd += Date.now() - t0;
      toetsingen[v.hash] = alsAntwoord({ tool: v.tool, verzoek: v.bewaar ?? kernVerzoekBewaard(v), uitkomst: v.bewaar ? femBewaar(v.bewaar, ruw) : ruw, datum: new Date().toISOString(), herkomst });
    }
  }
  throw new Error("het blad blijft om antwoorden vragen");
}

const eur = (n) => (Number.isFinite(n) ? n.toFixed(2).padStart(8) : "       —");
const kolom = (t, b) => String(t).padStart(b);

async function tabel(titel, combinaties) {
  console.log(`\n${titel}`);
  console.log("  raster      h    UC   oordeel        paal    schacht   beton  afwerk  wapening    paal   heien   totaal €/m²");
  const rijen = [];
  for (const w of combinaties) {
    const u = await beoordeel(w);
    const g = u?.getallen ?? {};
    const voldoet = u?.resultaat.voldoet === true;
    rijen.push({ w, voldoet, K: g.K });
    console.log(
      `  ${kolom(w.L_x, 4)}×${kolom(w.L_y, 4).trim().padEnd(4)} ${kolom(w.h ?? "250", 4)} ${kolom(u?.resultaat.uc?.toFixed(2) ?? "—", 5)}   ${(voldoet ? "voldoet" : "voldoet niet").padEnd(13)}` +
      `${kolom(Number.isFinite(g.R_p) ? Math.round(g.R_p) + " kN" : "—", 8)} ${kolom(g.b_p ?? "—", 8)} ${eur(g.K_1)}${eur(g.K_2)}  ${eur(g.K_3)}${eur(g.K_4)}${eur(g.K_5)}   ${eur(g.K)}`,
    );
  }
  return rijen;
}

async function metAdvies() {
  const afstanden = ["3", "4.2"];
  const invoer = (w) => ({ ...w, L_y: w.L_x, h: "300", rcd_bron: "3" });
  const rijen = await tabel("De paalafstand, vloer 300 mm, met de paal uit het funderingsadvies", afstanden.map((L) => invoer({ L_x: L })));
  for (const { w } of rijen) {
    const g = (await beoordeel(w))?.getallen ?? {};
    console.log(`  ${w.L_x} m: schacht ${g.b_p} mm, paalpunt NAP ${g.z_punt} m, ${g.L_paal} m lang, R_cd ${g.R_cd} kN tegen ${Math.round(g.R_p)} kN`);
    // De goedkoopste keuze die de reactie draagt, los van het blad gezocht.
    const schacht = { 250: 750, 290: 1000, 320: 1250, 350: 1500, 400: 1950 };
    const prijs = { 250: 31, 290: 39, 320: 46, 350: 54, 400: 68 };
    const best = keuzes.filter((k) => Math.min(k.rcNetD, schacht[k.sizeMm]) >= g.R_p).sort((a, b) => prijs[a.sizeMm] * a.lengthM - prijs[b.sizeMm] * b.lengthM)[0];
    if (best && (best.sizeMm !== g.b_p || best.toeNap !== g.z_punt)) {
      console.log(`  FOUT: de goedkoopste paal die draagt is ${best.sizeMm} mm op ${best.toeNap} m.`);
      process.exitCode = 1;
    }
  }
  const uit = await zoekLaagste(rooster({ veld: "L_x", waarden: afstanden }), (w) => beoordeel(invoer(w)), 1, "K");
  console.log(uit.waarden ? `  → Optimaliseren kiest ${uit.waarden.L_x} m: ${uit.doel.toFixed(2)} €/m².` : "  → Optimaliseren vindt geen afstand die voldoet.");
}

try {
  if (process.argv.includes("--advies")) await metAdvies();
  else {
  // ── 1. Alleen de paalafstand, vierkant raster, bij de standaardvloer ──────────
  const afstanden = ["2.7", "3", "3.3", "3.6", "3.9", "4.2", "4.5", "4.8"];
  const vierkant = (w) => ({ ...w, L_y: w.L_x });
  const rijen = await tabel("1. De paalafstand (vierkant raster), vloer 250 mm, q = 20 kN/m²", afstanden.map((L) => vierkant({ L_x: L })));
  const uit = await zoekLaagste(rooster({ veld: "L_x", waarden: afstanden }), (w) => beoordeel(vierkant(w)), 1, "K");
  const goed = rijen.filter((r) => r.voldoet && Number.isFinite(r.K));
  const laagste = goed.reduce((a, b) => (b.K < a.K ? b : a), goed[0]);
  console.log(uit.waarden
    ? `  → Optimaliseren kiest ${uit.waarden.L_x} m: ${uit.doel.toFixed(2)} €/m², de goedkoopste van de ${goed.length} afstanden die voldoen (van ${rijen.length}).`
    : `  → Optimaliseren vindt geen afstand die voldoet.`);
  if (laagste && uit.waarden?.L_x !== laagste.w.L_x) {
    console.log(`  FOUT: de tabel zegt ${laagste.w.L_x} m (${laagste.K}).`);
    process.exitCode = 1;
  }

  // ── 2. De paalafstand samen met de vloerdikte ─────────────────────────────────
  if (!process.argv.includes("--snel")) {
    const diktes = ["250", "300", "350"];
    const lijst = rooster({ veld: "L_x", waarden: ["3.6", "4.2", "4.8"] }, { veld: "h", waarden: diktes }).map(vierkant);
    const rijen2 = await tabel("2. De paalafstand en de vloerdikte samen", lijst);
    const uit2 = await zoekLaagste(rooster({ veld: "L_x", waarden: ["3.6", "4.2", "4.8"] }, { veld: "h", waarden: diktes }), (w) => beoordeel(vierkant(w)), 1, "K");
    const goed2 = rijen2.filter((r) => r.voldoet && Number.isFinite(r.K));
    console.log(uit2.waarden
      ? `  → Optimaliseren kiest ${uit2.waarden.L_x} m bij ${uit2.waarden.h} mm: ${uit2.doel.toFixed(2)} €/m² (${goed2.length} van de ${rijen2.length} combinaties voldoen).`
      : `  → Optimaliseren vindt geen combinatie die voldoet.`);
  }
  }
  console.log(`\n${sommen} aanroepen van FEM Studio, ${(rekentijd / 1000).toFixed(1)} s rekentijd.`);
} finally {
  fem.stop();
}
