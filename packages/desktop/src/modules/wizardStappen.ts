/**
 * De vragen van een rapport, uit de rekentekst zelf gelezen: de wizard (RapportWizard.tsx) maakt
 * er stappen van. Er staat per rapport niets vast; ook een eigen template krijgt zo een wizard.
 *
 * Er zijn drie soorten vragen:
 *   plek   een invulplek in de tekst (invulplekTekst.ts): het antwoord komt op die plek;
 *   veld   een rekenveld `x = ?{3}*(m)` of een keuzelijst `@select x`: het antwoord komt bij de
 *          invoer van het blad;
 *   node   een open gegeven `@node … veld = ?`: het antwoord komt in het gegeven.
 *
 * De antwoorden gaan altijd over de tekst waarmee de wizard begon. Teruggaan en een antwoord
 * wijzigen kan daardoor, ook al staat het vorige antwoord al in het blad.
 *
 * Zuiver, zonder React of stores: scripts/check-wizard.mjs laadt dit.
 */
import { leesNodes, nodeVerwijzingen, zetNodeVeld } from "@ifc-calc/core";
import { PLEK_RE, VRAAG_RE, alsRekentekst, kaal } from "./invulplekTekst.ts";

export interface Vraag {
  /** Uniek binnen het blad; de sleutel van het antwoord. */
  id: string;
  soort: "plek" | "veld" | "node";
  /** Wat er gevraagd wordt. */
  vraag: string;
  /** Waar het over gaat: de tekst ervoor, of de rij en de kolom van een tabel. */
  bij: string;
  /** De paragraaf; vragen met dezelfde paragraaf staan bij elkaar. */
  groep: string;
  eenheid: string;
  /** De waarde waarmee een rekenveld begint; leeg bij de andere soorten. */
  standaard: string;
  /** Een antwoord dat meer dan een paar woorden vraagt, krijgt een groter vak. */
  lang: boolean;
  /** Alleen bij een keuzelijst: de keuzes. */
  keuzes?: { waarde: string; tekst: string }[];
  /** Alleen bij `node`: naam en veld van het gegeven. */
  node?: { naam: string; veld: string; eerste: boolean };
}

export interface Stap {
  /** `algemeen`: gegevens van het hele werk; `hoofdstuk`: de vragen van één hoofdstuk. */
  fase: "algemeen" | "hoofdstuk";
  /** De regel waar het hoofdstuk begint; -1 voor een groep gegevens. */
  regel: number;
  titel: string;
  vragen: Vraag[];
}

export interface Hoofdstuk {
  regel: number;
  titel: string;
  /** Een hoofdstuk waar de rest van het blad mee rekent, kan er niet uit. */
  weglaatbaar: boolean;
}

export interface Antwoorden {
  /** Per vraag het antwoord; leeg of afwezig = niet ingevuld. */
  waarden: Readonly<Record<string, string>>;
  /** De beginregels van de hoofdstukken die niet in het rapport komen. */
  weg: ReadonlySet<number>;
}

const KOP1_RE = /^(?:'\s*<h1\b[^>]*>([\s\S]*?)<\/h1>|#\s+(.+?))\s*$/i;
const KOP2_RE = /^(?:#{2,4}\s+(.+?)|@article\s+(.+?))\s*$/;
const VELD_RE = /^\s*([\p{L}_][\p{L}\p{N}_,]*)\s*=\s*\?\s*(?:\{([^}]*)\})?\s*([^']*)(?:'([\s\S]*))?$/u;
const KEUZE_RE = /^\s*@select\s+([\p{L}_][\p{L}\p{N}_,]*)\s*(?:"([^"]*)")?\s*$/u;
const TOEWIJZING_RE = /^\s*([\p{L}_][\p{L}\p{N}_,]*)(?:\([^)]*\))?\s*=/u;

const naamVan = (n: string) => n.replace(/,/g, "_");
const schoon = (t: string) => kaal(t.replace(/<br\s*\/?>/gi, " ").replace(/<\/(?:li|p|div|td)>/gi, " ")).replace(/^['\s|*•–-]+/, "").replace(/\s+([.,;:])/g, "$1").trim();
const kop = (t: string) => schoon(t);

/** De regels die binnen een `@node … @end` staan. */
function nodeRegels(regels: readonly string[]): boolean[] {
  const uit: boolean[] = [];
  let in_ = false;
  for (const r of regels) {
    if (/^\s*@node\b/.test(r)) in_ = true;
    uit.push(in_);
    if (in_ && (/^\s*@end\b/.test(r) || /^\s*@node\s+\w+.*?=\s*\S/.test(r))) in_ = false;
  }
  return uit;
}

/** De laatste zin of het laatste stuk vóór een invulplek, ten hoogste een regel lang. */
function ervoor(tekst: string): string {
  const t = schoon(tekst.replace(PLEK_RE, "…"));
  const zin = t.split(/(?<=[.!?])\s+/).pop() ?? "";
  const kort = zin.length > 90 ? `…${zin.slice(-88).replace(/^\S*\s/, "")}` : zin;
  return kort.replace(/[\s:,;]+$/, "");
}

/** De hoofdstukken van een rapporttekst. */
export function leesHoofdstukken(bron: string): Hoofdstuk[] {
  const regels = bron.split(/\r?\n/);
  const inNode = nodeRegels(regels);
  const begin: { regel: number; titel: string }[] = [];
  regels.forEach((r, i) => {
    const m = !inNode[i] && KOP1_RE.exec(r);
    if (m) begin.push({ regel: i, titel: kop(m[1] ?? m[2]) });
  });
  return begin.map((h, k) => {
    const eind = begin[k + 1]?.regel ?? regels.length;
    const namen = new Set<string>();
    for (let i = h.regel; i < eind; i++) {
      if (inNode[i] || /^\s*['"]/.test(regels[i])) continue;
      const m = TOEWIJZING_RE.exec(regels[i]);
      if (m) namen.add(m[1]);
    }
    const buiten = regels.filter((_, i) => (i < h.regel || i >= eind) && !inNode[i]).join("\n");
    const gebruikt = [...namen].some((n) => new RegExp(`(?<![\\p{L}\\p{N}_])${n.replace(/,/g, "[,_]")}(?![\\p{L}\\p{N}_])`, "u").test(buiten));
    // Een open #if of #hide over de grens van het hoofdstuk heen: dan is het geen los stuk.
    const diepte = regels.slice(h.regel, eind).reduce((n, r) => n + (/^\s*#(?:if|repeat|for|while)\b/.test(r) ? 1 : /^\s*#(?:end\s+if|loop|end\s+repeat)\b/.test(r) ? -1 : 0), 0);
    return { ...h, weglaatbaar: !gebruikt && diepte === 0 };
  });
}

/** Een kop in hoofdletters ("STUT- EN SLOOPWERK") als gewone tekst; afkortingen blijven staan. */
export function leesbaar(titel: string): string {
  if (/\p{Ll}/u.test(titel.replace(/^[\d.\-a-z\s]+/, ""))) return titel;
  const m = /^([\d.]*(?:-[a-z])?\s*(?:§\s*\d+\s*)?)([\s\S]*)$/.exec(titel)!;
  const tekst = m[2].replace(/\p{L}[\p{L}&]*/gu, (w) => (/^(?:UAV|V&G|CV|PVC|EPDM|CO|CE|BHV|LED|HVAC|IFC|BIM|KLIC|NEN|RVS|MDF|HSB|WKO|UV|ICT|USB|WC|MV|II|III|IV)$/.test(w) ? w : w.toLowerCase()));
  return m[1] + tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

/** Bij welk onderwerp een gegeven hoort, uit zijn IFC-klasse. */
const ONDERWERP: [RegExp, string, string][] = [
  [/^Ifc(?:Organization|Actor|Person)/, "Betrokkenen", "Parties"],
  [/^Ifc(?:Date|Duration|Time|WorkSchedule|WorkPlan)/, "Planning", "Schedule"],
];

/**
 * De vragen van een rapporttekst. Eerst wat voor het hele werk geldt (de gegevens `@node`, per
 * onderwerp bij elkaar), dan per hoofdstuk. Een gegeven dat bij één hoofdstuk hoort ("10 Stut- en
 * sloopwerk"), staat bij dat hoofdstuk.
 */
export function leesStappen(bron: string, taal = "nl"): Stap[] {
  const regels = bron.split(/\r?\n/);
  const inNode = nodeRegels(regels);
  const stappen: Stap[] = [];
  const algemeen: Stap[] = [];
  let stap: Stap = { fase: "hoofdstuk", regel: 0, titel: "", vragen: [] };
  let groep = "";
  let tabel: string[] | null = null;
  const teller = new Map<string, number>();
  const gezien = new Set<string>();
  stappen.push(stap);

  for (let i = 0; i < regels.length; i++) {
    const r = regels[i];
    if (inNode[i]) continue;
    const h1 = KOP1_RE.exec(r);
    if (h1) {
      stap = { fase: "hoofdstuk", regel: i, titel: leesbaar(kop(h1[1] ?? h1[2])), vragen: [] };
      stappen.push(stap);
      groep = "";
      tabel = null;
      continue;
    }
    const h2 = KOP2_RE.exec(r);
    if (h2) {
      groep = leesbaar(kop(h2[1] ?? h2[2]));
      tabel = null;
      continue;
    }
    const keuze = KEUZE_RE.exec(r);
    if (keuze) {
      const naam = naamVan(keuze[1]);
      const keuzes: { waarde: string; tekst: string }[] = [];
      for (; i + 1 < regels.length && !/^\s*@end\b/.test(regels[i + 1]); i++) {
        const m = /^\s*(\S.*?)\s*=\s*(\S+)\s*$/.exec(regels[i + 1]);
        if (m) keuzes.push({ waarde: m[2], tekst: schoon(m[1]) });
      }
      if (keuzes.length && !gezien.has(naam)) {
        gezien.add(naam);
        stap.vragen.push({ id: `veld:${naam}`, soort: "veld", vraag: schoon(keuze[2] ?? "") || keuze[1], bij: "", groep, eenheid: "", standaard: keuzes[0].waarde, lang: false, keuzes });
      }
      continue;
    }
    const veld = !/^\s*['"]/.test(r) && VELD_RE.exec(r);
    if (veld) {
      const naam = naamVan(veld[1]);
      if (!gezien.has(naam)) {
        gezien.add(naam);
        const eenheid = veld[3].trim().replace(/^\*\s*/, "").replace(/^\((.*)\)$/, "$1").trim();
        const uitleg = schoon((veld[4] ?? "").replace(/'\s*$/, "")).replace(/^[\s,;:]+/, "");
        stap.vragen.push({ id: `veld:${naam}`, soort: "veld", vraag: uitleg || veld[1], bij: "", groep, eenheid, standaard: (veld[2] ?? "").trim() || "0", lang: false });
      }
      continue;
    }
    const isRij = /^\s*'\s*\|/.test(r);
    const cellen = isRij ? r.replace(/^\s*'\s*\|/, "").replace(/\|\s*$/, "").split("|") : null;
    if (cellen && !tabel) tabel = cellen.map(schoon);
    if (!cellen) tabel = null;
    const stukken = cellen ?? [r.replace(/^\s*'/, "")];
    stukken.forEach((stuk, k) => {
      for (const m of stuk.matchAll(PLEK_RE)) {
        const tekst = kaal(m[1]);
        const nr = teller.get(tekst) ?? 0;
        teller.set(tekst, nr + 1);
        const q = VRAAG_RE.exec(tekst);
        if (!q) continue;
        let bij = ervoor(stuk.slice(0, m.index));
        if (cellen) {
          const rij = cellen.slice(0, k).map((c) => (c.includes("rb-open") ? "" : schoon(c))).find((c) => c && !/^[\d.,\s]+$/.test(c)) ?? "";
          const kolom = tabel && !tabel.includes("…") ? tabel[k] ?? "" : "";
          bij = [rij, bij || kolom].filter((x, n, a) => x && a.indexOf(x) === n).join(" — ");
        }
        const vraag = q[2].trim();
        stap.vragen.push({ id: `plek:${nr}:${tekst}`, soort: "plek", vraag, bij, groep, eenheid: "", standaard: "", lang: vraag.length > 55 });
      }
    });
  }

  const nl = taal.startsWith("nl");
  const overig = nl ? "Het werk" : "The work";
  const bijOnderwerp = (titel: string) => {
    let x = algemeen.find((y) => y.titel === titel);
    if (!x) algemeen.push((x = { fase: "algemeen", regel: -1, titel, vragen: [] }));
    return x;
  };
  for (const n of leesNodes(bron)) {
    const open = n.velden.filter((v) => v.waarde === "" || v.waarde.startsWith("?"));
    if (!open.length) continue;
    const titel = kop(n.titel || n.naam);
    const nr = /^\d+(?=\s)/.exec(titel)?.[0];
    const hoofdstuk = nr ? stappen.find((x) => x.titel.startsWith(`${nr} `)) : undefined;
    const onderwerp = ONDERWERP.find(([re]) => re.test(n.klasse));
    // Een gegeven met veel vragen krijgt zijn eigen stap; de kleine staan bij elkaar.
    const doel = hoofdstuk ?? bijOnderwerp(onderwerp ? onderwerp[nl ? 1 : 2] : open.length > 6 ? titel : overig);
    const vragen = open.map((v): Vraag => {
      const vraag = v.waarde.slice(1).trim() || v.naam.replace(/_/g, " ");
      // De naam van het veld erbij als de vraag hem niet al noemt: "Kraan", met als vraag "type en maximale last".
      const veld = v.naam.replace(/_/g, " ");
      const bij = /^(?:waarde|naam|omschrijving)$/.test(v.naam) || vraag.toLowerCase().includes(veld.slice(0, 6)) ? "" : veld.charAt(0).toUpperCase() + veld.slice(1);
      return { id: `node:${n.naam}.${v.naam}`, soort: "node", vraag, bij, groep: hoofdstuk || doel.titel === titel ? "" : titel, eenheid: "", standaard: "", lang: vraag.length > 55, node: { naam: n.naam, veld: v.naam, eerste: n.velden[0] === v } };
    });
    if (hoofdstuk) doel.vragen.unshift(...vragen);
    else doel.vragen.push(...vragen);
  }
  return [...algemeen, ...stappen].filter((x) => x.vragen.length > 0);
}

/** De regels die overblijven als hoofdstukken wegvallen; de gegevens (`@node`) blijven staan. */
function zonderHoofdstukken(bron: string, weg: ReadonlySet<number>): string {
  if (!weg.size) return bron;
  const regels = bron.split(/\r?\n/);
  const inNode = nodeRegels(regels);
  const begin = new Set(leesHoofdstukken(bron).map((h) => h.regel));
  let uit = false;
  const blijft = regels.map((_, i) => {
    if (begin.has(i)) uit = weg.has(i);
    return !uit || inNode[i];
  });
  const namen = (kies: (i: number) => boolean) => new Set(nodeVerwijzingen(regels.filter((_, i) => !inNode[i] && kies(i)).join("\n")).map((v) => v.naam));
  const over = namen((i) => blijft[i]);
  const ooit = namen(() => true);
  // Een gegeven dat alleen nog in de weggelaten hoofdstukken werd genoemd, gaat ook weg.
  const nodes = leesNodes(bron);
  const via = new Set(nodes.filter((n) => over.has(n.naam)).flatMap((n) => n.velden.flatMap((v) => nodeVerwijzingen(v.waarde).map((x) => x.naam))));
  const los = nodes.map((n) => n.naam).filter((n) => ooit.has(n) && !over.has(n) && !via.has(n));
  const tekst = regels.filter((_, i) => blijft[i]).join("\n");
  return los.reduce((t, n) => t.replace(nodeBlokRe(n), ""), tekst);
}

const nodeBlokRe = (naam: string) => new RegExp(`^[ \\t]*@node[ \\t]+${naam}\\b[\\s\\S]*?^[ \\t]*@end[ \\t]*\\n?`, "m");
const nummer = (titel: string) => /^\d+/.exec(titel)?.[0] ?? "";

/**
 * Een bestek met de hoofdstukken uit de catalogus erbij die het nog niet heeft, op volgorde van
 * hun nummer. `erbij` zijn hun beginregels: de wizard toont ze uitgevinkt, en wat uitgevinkt
 * blijft gaat er weer uit (pasAntwoordenToe).
 */
export function metCatalogus(bron: string, catalogus: string): { bron: string; erbij: Set<number> } {
  const heeft = new Set(leesHoofdstukken(bron).map((h) => nummer(h.titel)));
  const regels = catalogus.split(/\r?\n/);
  const inNode = nodeRegels(regels);
  const lijst = leesHoofdstukken(catalogus);
  let uit = bron.replace(/\r\n/g, "\n").replace(/\s*$/, "\n");
  const nieuw: string[] = [];
  for (const [k, h] of lijst.entries()) {
    const nr = nummer(h.titel);
    if (!nr || heeft.has(nr)) continue;
    const tekst = regels.slice(h.regel, lijst[k + 1]?.regel ?? regels.length).filter((r, i) => !inNode[h.regel + i] && !/^\s*\/\//.test(r)).join("\n").trim();
    const nu = uit.split("\n");
    const na = leesHoofdstukken(uit).find((x) => Number(nummer(x.titel)) > Number(nr));
    const eersteNode = nu.findIndex((r) => /^\s*(?:@node\b|\/\/ De gegevens)/.test(r));
    const plek = na?.regel ?? (eersteNode >= 0 ? eersteNode : nu.length);
    uit = [...nu.slice(0, plek), tekst, "", ...nu.slice(plek)].join("\n");
    nieuw.push(nr);
    for (const naam of new Set(nodeVerwijzingen(tekst).map((v) => v.naam))) {
      const blok = !nodeBlokRe(naam).test(uit) && nodeBlokRe(naam).exec(catalogus)?.[0];
      if (blok) uit = `${uit.replace(/\s*$/, "\n")}${blok.trim()}\n`;
    }
  }
  return { bron: uit, erbij: new Set(leesHoofdstukken(uit).filter((h) => nieuw.includes(nummer(h.titel))).map((h) => h.regel)) };
}

/** Een keuze in de vraag ("ja of nee", "ontwerpfase of uitvoeringsfase"): als knoppen te tonen. */
export function keuzesVan(vraag: string): string[] {
  const m = /^([\p{L}-]+) (?:of|or) ([\p{L}-]+)$/u.exec(vraag);
  return m ? [m[1], m[2]] : [];
}

/** Wat het project al weet van een vraag: de opdrachtgever en het adres. */
export function voorstelVoor(v: Vraag, project: Readonly<Record<string, string | undefined>>): string {
  const klant = project.opdrachtgever ?? "";
  const plek = project.locatie ?? "";
  if (v.node?.eerste) return v.node.naam === "Opdrachtgever" ? klant : v.node.naam === "Locatie" ? plek : "";
  if (v.soort !== "plek") return "";
  if (/^(opdrachtgever|client)\b/i.test(v.bij) && /^(naam|name)$/i.test(v.vraag)) return klant;
  if (/^(adres|address)$/i.test(v.bij) && /^(adres|address)$/i.test(v.vraag)) return plek;
  return "";
}

/**
 * De rekentekst en de invoer met de antwoorden erin. `bron` is de tekst waarmee de wizard
 * begon, niet die van de vorige stap.
 */
export function pasAntwoordenToe(bron: string, a: Antwoorden): { bron: string; waarden: Record<string, string> } {
  const waarden: Record<string, string> = {};
  const teller = new Map<string, number>();
  let uit = bron.replace(PLEK_RE, (heel: string, binnen: string) => {
    const tekst = kaal(binnen);
    const nr = teller.get(tekst) ?? 0;
    teller.set(tekst, nr + 1);
    const w = a.waarden[`plek:${nr}:${tekst}`]?.trim();
    return w ? alsRekentekst(w) : heel;
  });
  for (const [id, ruw] of Object.entries(a.waarden)) {
    const w = ruw.trim();
    if (!w) continue;
    if (id.startsWith("veld:")) waarden[id.slice(5)] = w;
    else if (id.startsWith("node:")) {
      const [naam, veld] = id.slice(5).split(".");
      uit = zetNodeVeld(uit, naam, veld, w.replace(/\s*\r?\n\s*/g, " ")) ?? uit;
    }
  }
  return { bron: zonderHoofdstukken(uit, a.weg), waarden };
}

/** De gegevens die na het weglaten van hoofdstukken nog ergens genoemd worden. */
export function nodesInGebruik(bron: string, weg: ReadonlySet<number>): Set<string> {
  return new Set(leesNodes(zonderHoofdstukken(bron, weg)).map((n) => n.naam));
}
