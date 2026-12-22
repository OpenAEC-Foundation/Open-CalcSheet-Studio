/**
 * De Bbl-toets op ruimten: de kern als WebAssembly (toets van een kleine woning, ontbrekende
 * gegevens, daglicht uit ramen, status), de kleuring in 3D, opslaan en heropenen in IFCX en
 * de MCP-tools.
 *
 * Draaien:  node scripts/check-bbl.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import assert from "node:assert/strict";
import { createServer } from "vite";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true }, define: { __LIBRARY_DEV__: '""' } });
let stappen = 0;
const ok = (tekst) => {
  stappen++;
  console.log(`  OK  ${tekst}`);
};

/** Een ruimte van een kleine woning op de begane grond. */
const ruimte = (id, naam, categorie, m2, hoogte, globalId) => ({
  id, naam, bouwlaag: "00 begane grond", functie: "woonfunctie", object: "Woning 1", categorie,
  oppervlakteM2: m2, laagM2: 0, hoogteM: hoogte, bron: "handmatig", eigen: [], ...(globalId ? { globalId } : {}),
});
const ontwerp = {
  ruimten: [
    ruimte("woon", "Woonkamer", "verblijf", 30, 2.7, "G-WOON"),
    ruimte("keuken", "Keuken", "verblijf", 10, 2.7, "G-KEUKEN"),
    ruimte("slk", "Slaapkamer", "verblijf", 12, 2.7, "G-SLK"),
    ruimte("bad", "Badkamer", "functioneel", 5, 2.6, "G-BAD"),
    ruimte("wc", "Toilet", "functioneel", 1.5, 2.6),
    ruimte("hal", "Hal", "verkeer", 8, 2.6, "G-HAL"),
  ],
  bouwlagen: [],
  status: "concept",
  revisies: [],
};
const compleet = (id, gebied, breedte, ae, vent) => ({
  ruimte: id, verblijfsgebied: gebied, sanitair: "auto", lagerM2: 0, ramen: [], opmerking: "",
  breedteM: breedte, aeM2: ae, ventilatieDm3s: vent, doorgangBreedteM: 0.93, doorgangHoogteM: 2.4,
});
const goed = {
  ruimten: [
    compleet("woon", "Woonkamer en keuken", 4.2, 4.5, 30),
    compleet("keuken", "Woonkamer en keuken", 3, 0.6, 21),
    compleet("slk", "", 3.1, 1.5, 11),
    { ruimte: "bad", verblijfsgebied: "", sanitair: "auto", lagerM2: 0, ramen: [], opmerking: "", ventilatieDm3s: 14 },
    { ruimte: "wc", verblijfsgebied: "", sanitair: "auto", lagerM2: 0, ramen: [], opmerking: "", ventilatieDm3s: 7 },
  ],
  status: "concept",
  revisies: [],
};

try {
  const { laadKern, kernApi } = await server.ssrLoadModule("/src/requirements/kern.ts");
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const bestand = await server.ssrLoadModule("/src/store/projectBestand.ts");
  const { BBL_BLAD, leesBblDocument, leegBbl, zetBblRuimte } = await server.ssrLoadModule("/src/store/bblBlad.ts");
  await laadKern();
  await new Promise((r) => setTimeout(r, 50));

  // ── Kern ─────────────────────────────────────────────────────────────
  const pakket = kernApi.normpakketten().find((p) => p.onderwerp === "bbl-ruimten");
  assert(pakket && pakket.ingebouwd, "het normpakket bbl-ruimten is ingebouwd");
  assert(kernApi.normonderwerpen().some((o) => o.id === "bbl-ruimten"));
  const t = kernApi.bblToets(goed, ontwerp, pakket);
  assert(t.ontwerp);
  assert.equal(t.functies.length, 1);
  const f = t.functies[0];
  assert.equal(f.oordeel, "voldoet", JSON.stringify(f).slice(0, 400));
  assert.equal(f.verblijfsgebiedM2, 52);
  assert.equal(f.gebieden.length, 2, "woonkamer en keuken vormen één gebied, de slaapkamer een eigen");
  assert.equal(t.telling.voldoetNiet + t.telling.nietTeBepalen, 0);
  assert.equal(t.ruimten.find((r) => r.ruimte === "keuken").rol, "verblijfsruimte, kooktoestel");
  assert.equal(t.ruimten.find((r) => r.ruimte === "hal").oordeel, "niet_van_toepassing");
  assert(t.bron.includes("Besluit bouwwerken leefomgeving"));
  ok(`kleine woning voldoet: ${f.verblijfsgebiedM2} m² verblijfsgebied in ${f.gebieden.length} gebieden, ${t.telling.voldoet} ruimten voldoen`);

  const leeg = kernApi.bblToets(leegBbl(), ontwerp);
  const slk = leeg.ruimten.find((r) => r.ruimte === "slk");
  assert.equal(slk.oordeel, "niet_te_bepalen");
  assert.equal(slk.delen.find((d) => d.soort === "daglicht").oordeel, "niet_te_bepalen");
  assert.equal(slk.delen.find((d) => d.soort === "oppervlakte").oordeel, "voldoet");
  assert.equal(leeg.functies[0].oordeel, "niet_te_bepalen");
  assert(!leeg.ruimten.some((r) => r.oordeel === "voldoet" && r.delen.some((d) => d.oordeel === "niet_te_bepalen")));
  assert.throws(() => kernApi.bblZetStatus(leegBbl(), "definitief", ontwerp), /Bbl-toets kan nog niet/);
  assert.equal(kernApi.bblZetStatus(goed, "definitief", ontwerp).status, "definitief");
  assert.equal(kernApi.bblToets(goed, null).meldingen.length, 1, "zonder oppervlakteberekening een melding");
  ok("zonder gegevens niet te bepalen, nooit voldoet; definitief pas als de toets compleet is");

  // Daglicht uit ramen: 3 × 0,8 + 1 × 0,5 = 2,9 m²; zonder factor onbekend.
  let doc = zetBblRuimte(goed, "slk", { aeM2: null, ramen: [{ naam: "voorgevel", glasM2: 3, cb: 0.8, cu: 1 }, { naam: "zij", glasM2: 1, cb: 0.5, cu: 1 }] });
  assert.equal(kernApi.bblToets(doc, ontwerp).ruimten.find((r) => r.ruimte === "slk").daglichtM2, 2.9);
  doc = zetBblRuimte(doc, "slk", { ramen: [{ naam: "voorgevel", glasM2: 3, cu: 1 }] });
  assert.equal(kernApi.bblToets(doc, ontwerp).ruimten.find((r) => r.ruimte === "slk").delen.find((d) => d.soort === "daglicht").oordeel, "niet_te_bepalen");
  doc = zetBblRuimte(doc, "slk", { breedteM: 2.2 });
  assert.equal(kernApi.bblToets(doc, ontwerp).ruimten.find((r) => r.ruimte === "slk").delen.find((d) => d.soort === "breedte").oordeel, "voldoet_niet");
  assert.equal(zetBblRuimte(goed, "wc", { ventilatieDm3s: null }).ruimten.some((r) => r.ruimte === "wc"), false, "een lege regel verdwijnt");
  ok("daglicht uit ramen (glas × C_b × C_u), een raam zonder factor is onbekend, te smal voldoet niet");

  // ── 3D ───────────────────────────────────────────────────────────────
  const { kleurenVoor, tellingVoor, KLEUR_3D } = await server.ssrLoadModule("/src/requirements/pve/pve3d.ts");
  const fout = kernApi.bblToets(zetBblRuimte(goed, "slk", { breedteM: 2.2 }), ontwerp);
  const kleuren = kleurenVoor(fout);
  assert.equal(kleuren.get("G-SLK"), KLEUR_3D.voldoet_niet);
  assert.equal(kleuren.get("G-WOON"), KLEUR_3D.voldoet);
  assert.equal(kleuren.get("G-HAL"), KLEUR_3D.niet_van_toepassing);
  assert.equal(kleuren.size, 5, "het toilet heeft geen GlobalId");
  assert.equal(tellingVoor(fout).voldoet_niet, 1);
  ok(`3D: ${kleuren.size} ruimten gekleurd naar hun oordeel, de te smalle slaapkamer rood`);

  // ── Opslaan en heropenen ─────────────────────────────────────────────
  const st = () => useProjectStore.getState();
  st().nieuwProject();
  const oppBlad = st().voegOppervlakteToe();
  st().zetOppervlakte(oppBlad, ontwerp);
  const bblBlad = st().voegBblToe(undefined, { ...goed, oppervlakte: oppBlad });
  st().zetBbl(bblBlad, zetBblRuimte(st().exemplaren.find((e) => e.id === bblBlad).bbl, "slk", { opmerking: "Dakraam aan de tuinzijde.", ramen: [{ naam: "dakraam", glasM2: 1.2, cb: 1, cu: 1 }] }));
  const tekst = bestand.bouwProjectBestand({ versie: 2, naam: "Bbl", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const knoop = JSON.parse(tekst).data.find((k) => k.attributes?.["openaec::calcsheet::blad::bbl"]);
  assert.equal(knoop?.attributes["openaec::calcsheet::blad"].soort, "bbl");
  const project = bestand.leesProjectBestand(tekst, "Bbl.ifcx");
  const terug = project.exemplaren.find((e) => e.templateId === BBL_BLAD).bbl;
  assert.equal(terug.oppervlakte, oppBlad);
  const slkTerug = terug.ruimten.find((r) => r.ruimte === "slk");
  assert.equal(slkTerug.opmerking, "Dakraam aan de tuinzijde.");
  assert.equal(slkTerug.ramen[0].glasM2, 1.2);
  assert.equal(slkTerug.verblijfsgebied, "");
  const oppTerug = project.exemplaren.find((e) => e.id === terug.oppervlakte).oppervlakte;
  assert.equal(kernApi.bblToets(terug, oppTerug).functies[0].oordeel, "voldoet");
  assert.deepEqual(leesBblDocument({ ruimten: [{ geen: "ruimte" }], status: "definitief" }), leegBbl(), "onleesbaar wordt een leeg concept");
  // Een bestand zonder Bbl-blad laat zich nog steeds lezen.
  st().nieuwProject();
  st().zetOppervlakte(st().voegOppervlakteToe(), ontwerp);
  const zonder = bestand.bouwProjectBestand({ versie: 2, naam: "Zonder", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  assert(!bestand.leesProjectBestand(zonder, "Zonder.ifcx").exemplaren.some((e) => e.templateId === BBL_BLAD));
  ok("opslaan en heropenen in IFCX: gegevens per ruimte, ramen, opmerking en koppeling blijven; de toets geeft hetzelfde");

  // ── MCP ───────────────────────────────────────────────────────────────
  const { BBLTOOLS } = await server.ssrLoadModule("/src/mcp/tools/bbl.ts");
  const { MCP_TOOLS } = await server.ssrLoadModule("/src/mcp/tools.ts");
  assert(["bbl_create", "bbl_read", "bbl_space_set", "bbl_status_set"].every((n) => MCP_TOOLS.some((t) => t.name === n)));
  st().nieuwProject();
  const opp = st().voegOppervlakteToe();
  st().zetOppervlakte(opp, ontwerp);
  const ctx = {
    alleenLezen: false,
    gepauzeerd: false,
    server: { naam: "test", versie: "0", poort: 0 },
    omgeving: {
      stand: () => ({ ...st(), stappenTerug: 0, stappenVooruit: 0 }),
      requirements: {
        laad: laadKern,
        kern: kernApi,
        normpakket: () => undefined,
        voegBblToe: (n, d) => st().voegBblToe(n, d),
        zetBbl: (i, d) => st().zetBbl(i, d),
      },
    },
  };
  const tool = async (naam, args) => {
    const r = await BBLTOOLS.find((x) => x.name === naam).handler(args, ctx);
    if (!r.ok) throw new Error(`${naam}: ${JSON.stringify(r)}`);
    return r.data;
  };
  const nieuw = await tool("bbl_create", { name: "Bbl woning" });
  assert.equal(nieuw.checkedAgainstSpaces, 6);
  assert.equal(nieuw.functions[0].verdict, "niet_te_bepalen");
  for (const r of goed.ruimten) {
    await tool("bbl_space_set", {
      id: nieuw.id, space: r.ruimte, habitableArea: r.verblijfsgebied, widthM: r.breedteM ?? null, daylightAreaM2: r.aeM2 ?? null,
      ventilationDm3s: r.ventilatieDm3s, passageWidthM: r.doorgangBreedteM ?? null, passageHeightM: r.doorgangHoogteM ?? null,
    });
  }
  const gelezen = await tool("bbl_read", { id: nieuw.id });
  assert.equal(gelezen.functions[0].verdict, "voldoet", JSON.stringify(gelezen.warnings));
  assert.equal(gelezen.perSpace.find((r) => r.globalId === "G-SLK").oordeel, "voldoet");
  const ramen = await tool("bbl_space_set", { id: nieuw.id, space: "slk", daylightAreaM2: null, windows: [{ name: "voorgevel", glassM2: 2, cb: 0.75, cu: 1 }] });
  assert.equal(ramen.check.daglichtM2, 1.5);
  const onbekend = await BBLTOOLS.find((x) => x.name === "bbl_space_set").handler({ id: nieuw.id, space: "bestaat-niet", widthM: 3 }, ctx);
  assert.equal(onbekend.code, "NOT_FOUND");
  const weigering = await BBLTOOLS.find((x) => x.name === "bbl_status_set").handler({ id: nieuw.id, status: "definitief", areasSheet: "geen-blad" }, ctx);
  assert.equal(weigering.code, "VALIDATION");
  const def = await tool("bbl_status_set", { id: nieuw.id, status: "definitief" });
  assert.equal(def.status, "definitief");
  ok("MCP: aanmaken, gegevens per ruimte en ramen zetten, toetsing lezen, onbekende ruimte geweigerd, vaststellen");

  console.log(`Bbl-toets op ruimten: ${stappen} controles geslaagd.`);
} finally {
  await server.close();
  dom.window.close();
}
