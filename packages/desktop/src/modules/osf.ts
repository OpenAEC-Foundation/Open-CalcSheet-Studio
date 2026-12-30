/**
 * Een bestek lezen uit en schrijven naar het Open Specificaties Formaat (.osf): een open
 * XML-formaat voor het uitwisselen van bestekken.
 *
 * Schrijven: elk artikel wordt een bestekpost, met per onderdeel een bepaling en per plaats in
 * het werk een bouwdeel. De teksten staan als eigen specificaties in het bestand zelf, dus wie
 * het opent heeft er geen catalogus voor nodig.
 * Lezen: hoofdstuk, paragraaf en bestekpost worden koppen en artikelen; een bepaling met een
 * specificatie in het bestand krijgt de tekst daarvan, met de ingevulde waarden.
 */
import { gegevenTekst, nodeVerwijzingen, type GegevenNode } from "@ifc-calc/core";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tag = (naam: string, waarde = "") => (waarde ? `<${naam}>${esc(waarde)}</${naam}>` : `<${naam} />`);

interface Deel { nr: number; titel: string; regels: string[] }
interface Post { code: string; titel: string; delen: Deel[]; plaatsen: Deel[] }
interface Hoofdstuk { code: string; titel: string; paragrafen: { code: string; titel: string; posten: Post[] }[] }

/** Een tekstregel zonder opmaak en met de gegevens ingevuld; wat nog open staat, tussen haken. */
function plat(regel: string, nodes: ReadonlyMap<string, GegevenNode>, taal: string): string {
  let t = regel.replace(/<span class="rb-merk[^"]*">(.*?)<\/span>/g, "[$1]").replace(/<[^>]+>/g, "");
  for (const v of nodeVerwijzingen(t).sort((a, b) => b.veld.length - a.veld.length || b.naam.length - a.naam.length)) {
    const u = gegevenTekst(nodes, v.naam, v.veld, taal);
    t = t.replace(`@${v.naam}${v.veld ? `.${v.veld}` : ""}`, u.open ? `[in te vullen: ${u.tekst}]` : u.tekst);
  }
  return t.replace(/&nbsp;/g, " ").trim();
}

function leesBestek(bron: string, nodes: ReadonlyMap<string, GegevenNode>, taal: string): Hoofdstuk[] {
  const uit: Hoofdstuk[] = [];
  let post: Post | null = null;
  for (const ruw of bron.split(/\r?\n/)) {
    const r = ruw.trim();
    const h = /^# (\d\d) (.+)$/.exec(r);
    const p = /^## (\d\d\.\d\d) (.+)$/.exec(r);
    const a = /^(?:###|@article|@object article) (\d\d\.\d\d\.\d{2,3}(?:-[a-z])?) (.+)$/i.exec(r);
    if (h) { uit.push({ code: h[1], titel: h[2], paragrafen: [] }); post = null; continue; }
    if (/^# /.test(r)) break; // een bijlage
    if (p && uit.length) { uit[uit.length - 1].paragrafen.push({ code: p[1], titel: p[2], posten: [] }); post = null; continue; }
    if (a) {
      const par = uit[uit.length - 1]?.paragrafen.slice(-1)[0];
      post = { code: a[1], titel: a[2], delen: [], plaatsen: [] };
      par?.posten.push(post);
      continue;
    }
    if (!post) continue;
    const d = /^#### (\d{1,2})\. (.+)$/.exec(r);
    const w = /^##### \.(\d\d) (.+)$/.exec(r);
    if (d) post.delen.push({ nr: Number(d[1]), titel: d[2], regels: [] });
    else if (w) post.plaatsen.push({ nr: Number(w[1]), titel: w[2], regels: [] });
    else if (r.startsWith("'")) {
      if (!post.plaatsen.length && !post.delen.length) post.delen.push({ nr: 1, titel: post.titel, regels: [] });
      (post.plaatsen.slice(-1)[0] ?? post.delen.slice(-1)[0]).regels.push(plat(r.slice(1), nodes, taal));
    }
  }
  return uit;
}

/** 01.02.100 (§ 10 van de UAV) wordt 01.02.10-a; een code zonder letter krijgt een a. */
function postCode(code: string): string {
  const m = /^(\d\d)\.(\d\d)\.(\d{2,3})(?:-([a-z]))?$/.exec(code);
  if (!m) return code;
  const nr = m[1] === "01" && m[2] === "02" && !m[4] ? String(Math.floor(Number(m[3]) / 10)).padStart(2, "0") : m[3].slice(-2);
  return `${m[1]}.${m[2]}.${nr}-${m[4] ?? "a"}`;
}

export interface OsfProject { naam: string; nummer: string; opdrachtgever: string; auteur: string }

export function naarOsf(bron: string, nodes: ReadonlyMap<string, GegevenNode>, project: OsfProject, taal = "nl", nu = new Date()): string {
  const twee = (n: number) => String(n).padStart(2, "0");
  const datum = `${twee(nu.getDate())}-${twee(nu.getMonth() + 1)}-${nu.getFullYear()}`;
  const tijd = `${datum} ${twee(nu.getHours())}:${twee(nu.getMinutes())}:${twee(nu.getSeconds())}`;
  const specs: string[] = [];
  const kop = (titel: string, id: string, versie = "") => `<ItemHeader>${tag("Titel", titel)}${tag("Id", id)}${tag("Versie", versie)}</ItemHeader>`;
  const eigen = `<ItemProperties><SelectieCode></SelectieCode>${tag("CreationAuthor", project.auteur)}${tag("CreationDateTime", tijd)}${tag("SpecificatieStatus", "SK_NORMAL")}</ItemProperties>`;
  const spec = (groep: string, titel: string): string => {
    const variant = `${String((specs.length % 999) + 1).padStart(3, "0")}.c${twee(Math.floor(specs.length / 999) + 1)}`;
    specs.push(`<Specificatie><SpecificatieHeader>${tag("SpecificatieType", "ST_STABU-SPEC")}${tag("SpecificatieGroep", groep)}${tag("SpecificatieVariant", variant)}${tag("Versie", "100")}${tag("Datum", datum)}${tag("Titel", titel)}${["STABUCode", "BICode", "NENCode", "Fabrikantnaam", "Fabrikantcode", "Trefwoorden", "Productnaam", "URL"].map((k) => tag(k)).join("")}</SpecificatieHeader><SpecificatieConcept><Schrapteksten><SC>\\.....</SC></Schrapteksten></SpecificatieConcept></Specificatie>`);
    return variant;
  };
  const inhoud = (nr: string, groep: string, d: Deel) =>
    `${eigen}${tag("Volgnummer", nr)}${tag("SpecificatieGroep", groep)}${tag("Titel", d.titel)}${tag("SpecificatieVariant", spec(groep, d.titel))}${tag("Versie", "100")}` +
    (d.regels.length ? `<SpecificatieConceptInvulling>${tag("Conceptnummer", "0")}${tag("Invulplaatsnummer", "1")}${tag("Schraptekstnummer", "1")}${tag("Invultekst", d.regels.join("\n"))}</SpecificatieConceptInvulling>` : "");
  const werk = leesBestek(bron, nodes, taal).map((h) =>
    `<Hoofdstuk>${kop(h.titel, h.code, "100")}${h.paragrafen.map((p) =>
      `<Paragraaf>${kop(p.titel, p.code, "100000000")}${p.posten.map((a) =>
        `<BestekPost>${kop(a.titel, postCode(a.code))}${eigen}` +
        a.delen.map((d) => `<RubriekBepaling>${inhoud(String(d.nr), "V999999", d)}</RubriekBepaling>`).join("") +
        a.plaatsen.map((d) => `<WsBouwdeel>${inhoud(twee(d.nr), "D999999", d)}${tag("Hoeveelheid")}${tag("Eenheid")}${tag("Sorteercode")}</WsBouwdeel>`).join("") +
        "</BestekPost>").join("")}</Paragraaf>`).join("")}</Hoofdstuk>`).join("");
  return `<OPENSPECIFICATIES-XML>${tag("VersieXML", "1.0")}${tag("DocumentType", "DT_PROJECT")}<Algemeen><ProjectGegevens>${tag("Projectnaam", project.naam)}${tag("Projectnummer", project.nummer)}${tag("Omschrijving")}${tag("Auteur", project.auteur)}${tag("Perceel")}${tag("Datum", datum)}${tag("Opdrachtgever", project.opdrachtgever)}${tag("Email")}${tag("TelefoonNr")}</ProjectGegevens></Algemeen><Werksoorten>${tag("Classificatie", "STABU2")}${werk}</Werksoorten><Specificaties>${specs.join("")}</Specificaties></OPENSPECIFICATIES-XML>`;
}

/** Is dit een bestek in OSF? */
export const isOsf = (tekst: string) => /^﻿?\s*(?:<\?xml[^>]*\?>\s*)?<OPENSPECIFICATIES-XML\b/.test(tekst);

const kind = (e: Element, naam: string) => [...e.children].find((c) => c.tagName === naam);
const tekstVan = (e: Element | undefined, naam: string) => (e && kind(e, naam)?.textContent?.trim()) || "";

/** Een bestek in OSF als rekentekst, met de naam van het project. Gooit bij een bestand dat het niet is. */
export function uitOsf(xml: string): { project: string; bron: string } {
  const doc = new DOMParser().parseFromString(xml.replace(/^﻿/, ""), "text/xml");
  const wortel = doc.documentElement;
  if (doc.querySelector("parsererror") || wortel?.tagName !== "OPENSPECIFICATIES-XML") throw new Error("OSF");
  const specs = new Map<string, string[][]>();
  for (const s of doc.querySelectorAll("Specificaties > Specificatie")) {
    const h = kind(s, "SpecificatieHeader");
    specs.set(`${tekstVan(h, "SpecificatieGroep")}/${tekstVan(h, "SpecificatieVariant")}`,
      [...s.children].filter((c) => c.tagName === "SpecificatieConcept").map((c) => [...c.querySelectorAll("SC")].map((x) => (x.textContent ?? "").replace(/^\\/, ""))));
  }
  // Een regel rekentekst: geen rechte aanhalingstekens (die openen een formule) en geen html.
  const veilig = (t: string) => t.replace(/'/g, "’").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\s+/g, " ").trim();
  const regels = (b: Element): string[] => {
    const concepten = specs.get(`${tekstVan(b, "SpecificatieGroep")}/${tekstVan(b, "SpecificatieVariant")}`);
    const uit: string[] = [];
    for (const i of b.children) {
      if (i.tagName !== "SpecificatieConceptInvulling") continue;
      const vul = kind(i, "Invultekst")?.textContent ?? "";
      const vorm = concepten?.[Number(tekstVan(i, "Conceptnummer"))]?.[Number(tekstVan(i, "Schraptekstnummer")) - 1];
      const heel = vorm !== undefined && /\.{3,}/.test(vorm) ? vorm.replace(/\.{3,}/, () => vul) : [vorm ?? "", vul].filter(Boolean).join(" ");
      uit.push(...heel.split(/\r?\n/).map(veilig).filter(Boolean).map((t) => `'${t}`));
    }
    return uit;
  };
  const kopVan = (e: Element) => {
    const h = kind(e, "ItemHeader");
    return { id: tekstVan(h, "Id"), titel: veilig(tekstVan(h, "Titel")).toUpperCase() };
  };
  const uit: string[] = ["@style specification"];
  for (const h of doc.querySelectorAll("Werksoorten > Hoofdstuk")) {
    const kh = kopVan(h);
    uit.push("", `# ${kh.id} ${kh.titel}`);
    for (const p of h.children) {
      if (p.tagName !== "Paragraaf") continue;
      const kp = kopVan(p);
      uit.push("", `## ${kp.id} ${kp.titel}`);
      for (const a of p.children) {
        if (!kind(a, "ItemHeader")) continue;
        const ka = kopVan(a);
        uit.push("", `@article ${ka.id.replace(/\s+/g, "")} ${ka.titel}`);
        for (const b of a.children) {
          if (b.tagName === "RubriekBepaling") uit.push(`#### ${tekstVan(b, "Volgnummer") || "1"}. ${veilig(tekstVan(b, "Titel")).toUpperCase()}`, ...regels(b));
          else if (b.tagName === "WsBouwdeel") uit.push(`##### .${(tekstVan(b, "Volgnummer") || "1").padStart(2, "0")} ${veilig(tekstVan(b, "Titel")).toUpperCase()}`, ...regels(b));
        }
        uit.push("@end");
      }
    }
  }
  if (uit.length === 1) throw new Error("OSF");
  return { project: doc.querySelector("ProjectGegevens > Projectnaam")?.textContent?.trim() ?? "", bron: `${uit.join("\n")}\n` };
}
