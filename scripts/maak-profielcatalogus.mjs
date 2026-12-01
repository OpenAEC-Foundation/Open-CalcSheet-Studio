/**
 * Maakt de profielcatalogus van de rekenkern uit de profielen van Open FEM Studio.
 *
 * De server die CalcSheet meelevert, kent de Europese staalprofielen met hun
 * doorsnedegrootheden (`list_steel_profiles`). Dit script vraagt die lijst op en schrijft
 * hem als gegevensbestand voor de kern: packages/core/src/profielCatalogusGegevens.ts.
 * Zo is er één bron, en typt niemand een profieltabel over. De kern gebruikt de catalogus
 * voor `doorsnede HEA340` in een `@fem`-blok en voor de functie `profiel(…)`; het
 * hulpmiddel Staalprofielen toont hem.
 *
 * Waar de server staat: OCSS_FEM_SERVER, anders de opgehaalde server in
 * packages/desktop/src-tauri/fem-studio/ (node scripts/haal-fem-server.mjs).
 *
 * Draaien:
 *   node scripts/maak-profielcatalogus.mjs               schrijft het gegevensbestand
 *   node scripts/maak-profielcatalogus.mjs --controleer  schrijft niets: zakt als het
 *                                                        bestand afwijkt van de server
 *
 * Na een nieuwe versie van de server (pin-fem-server.mjs): opnieuw draaien, de core
 * bouwen en scripts/check-profielcatalogus.mjs draaien.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const hier = dirname(fileURLToPath(import.meta.url));
const UIT = join(hier, "..", "packages", "core", "src", "profielCatalogusGegevens.ts");
const MAP = join(hier, "..", "packages", "desktop", "src-tauri", "fem-studio");

/** De reeksen in de volgorde van de catalogus; een reeks die hier niet staat, komt achteraan. */
const REEKSEN = ["IPE", "HEA", "HEB", "HEM", "INP", "DIE", "DIL", "DIN", "UNP", "UPE", "SHS", "HFRHS", "RHS", "CHS", "L", "RD", "STRIP"];

/** De soort van de server als één letter: I, U, K (koker), B (buis), L (hoekstaal), R (rond), S (strip). */
const SOORT = { ISection: "I", Channel: "U", Shs: "K", Rhs: "K", Chs: "B", Angle: "L", RoundBar: "R", FlatBar: "S" };

export function zoekServer() {
  const kandidaten = [
    process.env.OCSS_FEM_SERVER,
    join(MAP, process.platform === "win32" ? "openaec-mcp-server.exe" : "openaec-mcp-server"),
  ].filter(Boolean);
  return kandidaten.find((p) => existsSync(p)) ?? null;
}

/** Eén server over stdin/stdout: één JSON-RPC-bericht per regel. */
export function startServer(pad) {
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

/** De versie van de server en het antwoord van één tool. */
export async function vraagServer(pad, aanroepen) {
  const fem = startServer(pad);
  try {
    const init = await fem.roep("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "maak-profielcatalogus", version: "1" } });
    const versie = init.result?.serverInfo?.version ?? "";
    const antwoorden = {};
    for (const [tool, argumenten] of aanroepen) {
      const r = await fem.roep("tools/call", { name: tool, arguments: argumenten });
      if (r.error || r.result?.isError) throw new Error(`${tool}: ${r.error?.message ?? r.result?.content?.[0]?.text ?? "onbekende fout"}`);
      antwoorden[tool] = r.result?.structuredContent ?? JSON.parse(r.result?.content?.[0]?.text ?? "null");
    }
    return { versie, antwoorden };
  } finally {
    fem.stop();
  }
}

/** Zes cijfers: genoeg voor een tabelwaarde, en zonder de ruis van het rekenen met zwevende komma. */
const zes = (v) => (Number.isFinite(v) ? Number(v.toPrecision(6)) : 0);

const reeksVan = (naam) => (naam.match(/^[A-Za-z]+/)?.[0] ?? "").toUpperCase();

/** De naam zoals de tabellen hem schrijven: de reeks, een spatie en de maat (`UNP 350`). */
const nette = (naam) => naam.replace(/^([A-Za-z]+)\s*/, (_m, r) => `${r} `).replace(/X/g, "x").trim();

/** Van het antwoord van de server naar de regels van de catalogus, gesorteerd per reeks en op maat. */
export function regelsUit(antwoord) {
  const rang = (r) => (REEKSEN.indexOf(r) >= 0 ? REEKSEN.indexOf(r) : REEKSEN.length);
  const regels = antwoord.profiles.map((p) => {
    const g = p.geometry;
    const e = p.properties;
    const soort = SOORT[p.kind];
    if (!soort) throw new Error(`onbekende soort ${p.kind} bij ${p.name}`);
    const basis = [
      nette(p.name), soort,
      zes(g.h), zes(g.b), zes(g.tw || g.t), zes(g.tf || g.t), zes(g.r), zes(g.r2), zes(g.flange_slope),
      zes(e.area_mm2), zes(e.iy_mm4), zes(e.iz_mm4),
      zes(e.wel_y_mm3), zes(e.wel_z_mm3), zes(e.wpl_y_mm3), zes(e.wpl_z_mm3),
      zes(e.iy_radius_mm), zes(e.iz_radius_mm), zes(e.av_y_mm2), zes(e.av_z_mm2),
      zes(e.it_mm4), zes(e.iw_mm6),
      p.buckling_curves?.y_axis ?? "", p.buckling_curves?.z_axis ?? "",
    ];
    // Alleen hoekstaal heeft hoofdassen die niet langs y en z liggen.
    const hoek = soort === "L" ? [zes(e.iu_mm4), zes(e.iv_mm4), zes(e.alpha_hoofdas_rad), zes(e.y_c_mm), zes(e.z_c_mm), zes(e.iyz_mm4)] : [];
    return [...basis, ...hoek];
  });
  return regels.sort((a, b) => {
    const [ra, rb] = [reeksVan(a[0]), reeksVan(b[0])];
    if (ra !== rb) return rang(ra) - rang(rb) || ra.localeCompare(rb);
    // Binnen een reeks op de maat in de naam: eerst het eerste getal, dan het tweede, dan het derde.
    const [na, nb] = [a[0], b[0]].map((n) => (n.match(/[\d.]+/g) ?? []).map(Number));
    for (let i = 0; i < Math.max(na.length, nb.length); i++) {
      if ((na[i] ?? 0) !== (nb[i] ?? 0)) return (na[i] ?? 0) - (nb[i] ?? 0);
    }
    return a[0].localeCompare(b[0]);
  });
}

/** De tekst van het gegevensbestand. */
export function bestandTekst(versie, regels) {
  const kop = `/**
 * De profielcatalogus: de staalprofielen van Open FEM Studio ${versie} (\`list_steel_profiles\`).
 *
 * GEMAAKT door scripts/maak-profielcatalogus.mjs; niet met de hand wijzigen. Lezen gaat via
 * profielCatalogus.ts.
 *
 * Per regel: naam, soort (I, U, K = koker, B = buis, L = hoekstaal, R = rond, S = strip) |
 * h, b, t_w, t_f, r, r_2 (mm), flenshelling | A (mm²) | I_y, I_z (mm⁴) | W_el,y, W_el,z,
 * W_pl,y, W_pl,z (mm³) | i_y, i_z (mm) | A_v,y, A_v,z (mm²) | I_t (mm⁴), I_w (mm⁶) |
 * knikkromme om y en om z (EN 1993-1-1 tabel 6.2) | bij hoekstaal ook I_u, I_v (mm⁴),
 * α van de hoofdas (rad), y_c, z_c (mm) en I_yz (mm⁴).
 *
 * Herkomst van de getallen, zoals de server die opgeeft: bij IPE, HEA, HEB en HEM de
 * afgeronde waarden van de profieltabel (EN 10365), met I_w uit de doorsnedemotor; bij de
 * andere reeksen afgeleid uit de genormeerde maten.
 */
`;
  const rijen = regels.map((r) => `  ${JSON.stringify(r)},`).join("\n");
  return `${kop}
/** De versie van Open FEM Studio waar de catalogus uit komt. */
export const CATALOGUS_VERSIE = ${JSON.stringify(versie)};

export const CATALOGUS_REGELS: readonly (readonly (string | number)[])[] = [
${rijen}
];
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const server = zoekServer();
  if (!server) {
    console.log("Geen server van Open FEM Studio gevonden: zet OCSS_FEM_SERVER of draai node scripts/haal-fem-server.mjs.");
    process.exit(1);
  }
  const { versie, antwoorden } = await vraagServer(server, [["list_steel_profiles", {}]]);
  const tekst = bestandTekst(versie, regelsUit(antwoorden.list_steel_profiles));
  if (process.argv.includes("--controleer")) {
    const nu = existsSync(UIT) ? readFileSync(UIT, "utf8").replace(/\r\n/g, "\n") : "";
    const gelijk = nu === tekst;
    console.log(gelijk ? `De catalogus is gelijk aan de profielen van Open FEM Studio ${versie}.` : `De catalogus wijkt af van Open FEM Studio ${versie}: draai node scripts/maak-profielcatalogus.mjs.`);
    process.exit(gelijk ? 0 : 1);
  }
  writeFileSync(UIT, tekst);
  console.log(`Open FEM Studio ${versie}: ${antwoorden.list_steel_profiles.profiles.length} profielen naar ${UIT}`);
  process.exit(0);
}
