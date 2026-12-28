/**
 * Huisstijlpakketten: de YAML-lezer, een bedrijfsmap, en de huisstijl van een klantomgeving.
 *
 * Draaien:  node scripts/check-huisstijl.mjs [map van een echt pakket]
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";

const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true } });
let n = 0;
const ok = (t) => { n++; console.log(`  OK  ${t}`); };
try {
  const { leesYaml } = await server.ssrLoadModule("/src/rapport/miniYaml.ts");
  const { leesHuisstijlpakket, normaliseerPakket, bureauMetPakket } = await server.ssrLoadModule("/src/rapport/huisstijlPakket.ts");
  const { pakketUitHuisstijl1 } = await server.ssrLoadModule("/src/rapport/huisstijlSupercloud.ts");
  const enc = (s) => new TextEncoder().encode(s);
  const beeld = async (pad) => `data:image/png;naam=${pad}`;

  assert.deepEqual(
    leesYaml(`# kop\na: 1\nb:\n  c: "x # y"  # commentaar\n  d: [1, 2.5, -3]\n  e: {k: v, w: "a, b"}\nlijst:\n  - key: p\n    y: 4\n  - key: q\n  - [1, 2]\nleeg:\nja: true\nurl: http://x.nl/a\n`),
    { a: 1, b: { c: "x # y", d: [1, 2.5, -3], e: { k: "v", w: "a, b" } }, lijst: [{ key: "p", y: 4 }, { key: "q" }, [1, 2]], leeg: null, ja: true, url: "http://x.nl/a" },
  );
  assert.throws(() => leesYaml("a:\n    b: 1\n  c: 2"), /inspringing/);
  ok("YAML: blokken, lijsten, regels met { } en [ ], commentaar en fouten");

  const map = new Map(Object.entries({
    "x/brand.yaml": enc('brand:\n  name: "Bureau Proef"\ncolors:\n  primary: "#112233"\n  secondary: "#445566"\nfonts:\n  heading: "ProefVet"\n  body: "Proef"\n'),
    "x/fonts/Proef.ttf": enc("A"), "x/fonts/Proef-Vet.otf": enc("B"), "x/fonts/Ongebruikt.ttf": enc("C"),
    "x/stationery/omslag.png": enc("P"), "x/stationery/vel.pdf": enc("V"),
    "x/templates/cover.yaml": enc("photo:\n  x: 10\n  y: 100\n  width: 50\n  height: 60\noverlay:\n  file: omslag.png\ndynamic_fields:\n  rapport_type:\n    x: 5\n    y_bl: 141.89\n    size: 20\n    font: ProefVet\n    color: \"$colors.secondary\"\n"),
    "x/templates/standaard.yaml": enc("page:\n  background: vel.pdf\nmargins:\n  left: 64\n  right: 52\n  top: 60\n  bottom: 92\npage_number:\n  x: 525\n  y_td: 100\n  size: 10\n"),
  }));
  const p = await leesHuisstijlpakket(map, beeld);
  assert.equal(p.slug, "bureau-proef");
  assert.deepEqual(Object.keys(p.letters).sort(), ["proef", "proefvet"], "alleen gebruikte letters");
  assert.equal(p.omslag.titel.kleur, "#445566", "verwijzing naar een kleur");
  assert(Math.abs(p.omslag.titel.y - 700) < 0.01 && Math.abs(p.omslag.foto.y - 681.89) < 0.01);
  assert.equal(p.pagina.nummer.y, 108);
  assert.equal(p.pagina.achtergrond, "data:image/png;naam=stationery/vel.pdf");
  assert.equal(p.colofon, undefined);
  assert(normaliseerPakket(JSON.parse(JSON.stringify(p))) && !normaliseerPakket({ versie: 2 }) && !normaliseerPakket(null));
  await assert.rejects(leesHuisstijlpakket(new Map([["a.txt", enc("x")]]), beeld), /geenBrand/);
  await assert.rejects(leesHuisstijlpakket(new Map([["a/brand.yaml", enc("x: 1")], ["b/brand.yaml", enc("x: 1")]]), beeld), /meerBureaus/);
  ok("een bedrijfsmap wordt één pakket; kleuren, letters en maten kloppen");

  // Er is altijd een complete opmaak: uit het bureauprofiel, en als aanvulling op een half pakket.
  const { pakketVanBureau, vulPakketAan } = await server.ssrLoadModule("/src/rapport/standaardPakket.ts");
  const { OPENAEC_BUREAU } = await server.ssrLoadModule("/src/rapport/model.ts");
  const heel = (q) => !!(q.omslag?.laag && q.omslag.titel && q.colofon?.achtergrond && q.pagina.achtergrond && q.achterblad && q.bijlage?.achtergrond);
  const oa = pakketVanBureau(OPENAEC_BUREAU);
  assert(heel(oa) && oa.colofon.tabel && oa.pagina.kop && oa.pagina.voet, "de standaardopmaak heeft elk onderdeel");
  assert.equal(oa.omslag.vast[0].tekst, "OpenAEC", "zonder logo staat de naam op de omslag");
  assert.match(oa.families.kop, /Space Grotesk/);
  assert.match(oa.families.gewoon, /^Inter/, "de kopletter is niet de letter van de tekst");
  const metLogoEnVoet = pakketVanBureau({ ...OPENAEC_BUREAU, naam: "Bureau & Zn", logo: "data:image/png;base64,AA", voetafbeelding: "data:image/png;base64,BB" });
  assert.equal(metLogoEnVoet.omslag.vast.length, 0, "met een logo geen naam erbij");
  assert(decodeURIComponent(metLogoEnVoet.omslag.laag).includes("base64,AA") && decodeURIComponent(metLogoEnVoet.pagina.achtergrond).includes("base64,BB"));
  assert.equal(metLogoEnVoet.pagina.voet, "||{pagina}", "op de voetafbeelding alleen het paginanummer");
  assert(!/<script|onload/i.test(decodeURIComponent(pakketVanBureau({ ...OPENAEC_BUREAU, logo: 'x" onload="y' }).omslag.laag).replace(/&quot;[^"]*/g, "")), "een adres breekt niet uit zijn attribuut");
  const half = await leesHuisstijlpakket(new Map(Object.entries({
    "h/brand.yaml": enc('brand:\n  name: "Half Pakket"\ncolors:\n  primary: "#d97706"\n  text_accent: "#aa5500"\nfonts:\n  heading: "KopVet"\n  body: "Lijf"\nlogos:\n  main: "logos/donker.png"\n  light: "logos/licht.png"\ncontact:\n  website: "half.example"\nstyles:\n  Heading1:\n    fontName: "KopVet"\n    textColor: "#222233"\n'),
    "h/fonts/KopVet.ttf": enc("K"), "h/fonts/Lijf.ttf": enc("L"), "h/logos/donker.png": enc("D"), "h/logos/licht.png": enc("W"),
  })), beeld);
  assert(!heel(half) && half.kopletter === "kopvet" && half.kleuren.hoofd === "#222233", "kopletter en kopkleur uit styles.Heading1");
  const aangevuld = vulPakketAan(half, { ...OPENAEC_BUREAU, naam: "Een ander bureau", telefoon: "0123" });
  assert(heel(aangevuld) && aangevuld.naam === "Half Pakket" && aangevuld.kleuren.hoofd === "#222233");
  assert(decodeURIComponent(aangevuld.omslag.laag).includes("naam=logos/licht.png"), "op wit papier het lichte logo");
  assert(!JSON.stringify(aangevuld.achterVast).includes("0123") && JSON.stringify(aangevuld.achterVast).includes("half.example"), "het achterblad noemt het pakket, niet het bureauprofiel");
  assert.equal(vulPakketAan({ ...aangevuld }, OPENAEC_BUREAU).omslag, aangevuld.omslag, "een compleet pakket blijft zoals het is");
  ok("altijd een omslag, colofon, vel en achterblad: uit het bureau, of als aanvulling op een half pakket");

  // Een pakket dat zijn letters noemt maar de bestanden niet meelevert: de terugvalletter, in het gewicht dat de naam zegt.
  const zonder = await leesHuisstijlpakket(new Map([...map].filter(([pad]) => !pad.includes("/fonts/"))), beeld);
  assert.deepEqual(zonder.letters, {});
  assert.equal(zonder.vet, "", "geen eigen vette letter");
  assert.equal(zonder.omslag.titel.letter, "");
  assert.equal(zonder.omslag.titel.vet, true, "de titel blijft vet in de terugvalletter");
  assert.equal(zonder.pagina.nummer.vet, undefined, "het paginanummer niet");
  assert.equal(p.omslag.titel.vet, undefined, "met de eigen letter geen kunstmatig gewicht");
  ok("zonder letterbestanden: de terugvalletter, met vet waar de naam van de letter dat zegt");

  // Het bureau op papier (rapport, los blad, tekening, tekstdocument) neemt de stijl van het pakket over.
  const metLogo = await leesHuisstijlpakket(new Map([...map, ["x/brand.yaml", enc('brand:\n  name: "Bureau Proef"\ncolors:\n  primary: "#112233"\n  secondary: "#445566"\nfonts:\n  body: "Proef"\nlogos:\n  main: "logos/merk.png"\n')], ["x/logos/merk.png", enc("L")]]), beeld);
  assert.equal(metLogo.logo, "data:image/png;naam=logos/merk.png");
  assert.equal(p.logo, undefined, "zonder logo in brand.yaml blijft het veld weg");
  const kaal = { naam: "", adres: "Straat 1", logo: "eigen", huisstijl: { hoofdkleur: "#000" } };
  const opPapier = bureauMetPakket(kaal, metLogo);
  assert.deepEqual([opPapier.naam, opPapier.adres, opPapier.logo], ["Bureau Proef", "Straat 1", metLogo.logo]);
  assert.equal(opPapier.huisstijl.hoofdkleur, "#112233");
  assert(opPapier.huisstijl.lettertype.startsWith('"hs-bureau-proef", "Proef", '), "eerst de meegeleverde letter, dan die van de computer");
  assert.equal(bureauMetPakket({ ...kaal, naam: "Eigen naam" }, p).naam, "Eigen naam", "een ingevuld profiel houdt zijn naam");
  assert.equal(bureauMetPakket(kaal, p).logo, "eigen", "zonder logo in het pakket blijft dat van het profiel");
  ok("het bureau op papier volgt het pakket: kleuren, letter, logo en naam");

  // Welk blad een berekening is (bladkop, geen eigen omslag) en welk een verslag.
  const { isToetsblad, isVerslag } = await server.ssrLoadModule("/src/rapport/bladOpPapier.ts");
  assert(isToetsblad("\"Toets\nUC_max = 0.5") && !isToetsblad("\"Memo\nx = 1"));
  const verslag = `'<h1 class="rb-los">Verslag</h1>\nUC_a = 0.5`;
  assert(isVerslag(verslag) && !isToetsblad(verslag), "een verslag met een toets erin blijft een verslag");
  ok("een berekening krijgt een bladkop, een verslag met een toets erin niet");

  const h1 = {
    schema: "huisstijl/1", handelsnaam: { naam: "Bureau Wolk", telefoon: "010 1234567", adressen: { bezoek: { straat: "Kade 1", postcode: "1000 AA", plaats: "Stad" } } },
    merk: { slug: "wolk" }, kleuren: { primary: { hex: "#abcdef" } }, fonts: { rollen: { body: "Letter" }, bestanden: { Letter: { url: "/f/1", bestandsnaam: "l.otf" } } },
    briefpapier: { content: { bron: "/b/1" }, backcover: { bron: "/b/2" } }, rapportbestanden: [{ pad: "templates/standaard.yaml", url: "/r/1" }],
  };
  const w = await pakketUitHuisstijl1(h1, async (url) => enc(url === "/r/1" ? "page:\n  background: standaard.pdf\n" : url), beeld);
  assert.equal(w.naam, "Bureau Wolk");
  assert.equal(w.adres, "Kade 1  |  1000 AA Stad  |  T. 010 1234567");
  assert.equal(w.kleuren.hoofd, "#abcdef");
  assert.equal(w.pagina.achtergrond, "data:image/png;naam=stationery/standaard.pdf");
  assert(w.achterblad && w.letters.letter);
  await assert.rejects(pakketUitHuisstijl1({ schema: "anders" }, async () => enc(""), beeld), /geenHuisstijl/);
  ok("de huisstijl van een klantomgeving wordt hetzelfde pakket");

  if (process.argv[2]) {
    const echt = new Map();
    const loop = (d, v) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) loop(q, `${v}${f}/`); else echt.set(`${v}${f}`, new Uint8Array(readFileSync(q))); } };
    loop(process.argv[2], "");
    const e = await leesHuisstijlpakket(echt, beeld);
    console.log(`      ${e.naam} · ${e.adres} · letters ${Object.keys(e.letters).join(", ")} · omslag ${!!e.omslag?.foto} · colofon ${e.colofon?.velden.length} velden · achterblad ${!!e.achterblad}`);
  }
  console.log(`Huisstijl: ${n} controles geslaagd.`);
} finally {
  await server.close();
}
