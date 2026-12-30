/**
 * Een rapporttekst met opmaak: vet, cursief, onderstreept, hoog en laag, koppen, opsommingen
 * en nummering.
 *
 * Een tekst zonder opmaak blijft gewone tekst (invullen.ts, tekstRegels): één regel per rij,
 * "-" voor een opsomming, een korte regel op ":" als subkop. Zodra de editor iets zet dat
 * gewone tekst niet kan zeggen, wordt de tekst html: `<p>`, `<h4>`, `<ul>`, `<ol>` met `<li>`,
 * en daarbinnen `<b>`, `<i>`, `<u>`, `<sub>`, `<sup>`. Een bestand zonder opmaak blijft zo
 * leesbaar voor een eerdere versie, en een standaardtekst blijft herkend bij het wisselen
 * van taal.
 *
 * Html wordt nooit als html doorgegeven: `rijenVan` leest hem tot rijen met stukken tekst,
 * en wat geen opmaak van hierboven is, valt weg (de tekst erin blijft). De afdruk, de editor
 * en de export bouwen hun eigen elementen uit die rijen.
 *
 * Puur en zonder DOM: de controlescripts laden dit bestand.
 */
import { tekstRegels } from "./invullen.ts";

/** Een stuk tekst met één opmaak. */
export interface Deel {
  tekst: string;
  vet?: true;
  cursief?: true;
  onderstreept?: true;
  positie?: "sub" | "sup";
}

export type RijSoort = "alinea" | "kop" | "punt" | "nummer" | "leeg";

/** Eén rij van de tekst in het rapport. `nummer`: het volgnummer in een genummerde lijst. */
export interface Rij {
  soort: RijSoort;
  delen: Deel[];
  nummer?: number;
}

/** Staat deze tekst als html (met opmaak)? Gewone tekst begint niet met een van deze elementen. */
export function isOpmaak(tekst: string | undefined): boolean {
  return /^\s*<(?:p|h[1-6]|ul|ol)[\s>]/i.test(tekst ?? "");
}

const ENTITEIT: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

function ontcijfer(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (heel: string, naam: string) => {
    if (naam[0] === "#") {
      const code = naam[1].toLowerCase() === "x" ? parseInt(naam.slice(2), 16) : parseInt(naam.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : heel;
    }
    return ENTITEIT[naam.toLowerCase()] ?? heel;
  });
}

const codeer = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const zelfdeOpmaak = (a: Deel, b: Deel) =>
  a.vet === b.vet && a.cursief === b.cursief && a.onderstreept === b.onderstreept && a.positie === b.positie;

/** Buren met dezelfde opmaak samen, witruimte aan de randen weg, lege stukken weg. */
function netjes(delen: Deel[]): Deel[] {
  const uit: Deel[] = [];
  for (const d of delen) {
    let tekst = d.tekst.replace(/[ \t\r\n\u00a0]+/g, " ");
    const vorige = uit[uit.length - 1];
    // Een spatie aan weerszijden van een overgang in opmaak is één spatie.
    if (vorige?.tekst.endsWith(" ") && tekst.startsWith(" ")) tekst = tekst.slice(1);
    if (tekst === "") continue;
    if (vorige && zelfdeOpmaak(vorige, d)) vorige.tekst = (vorige.tekst + tekst).replace(/ {2,}/g, " ");
    else uit.push({ ...d, tekst });
  }
  if (uit.length) uit[0].tekst = uit[0].tekst.replace(/^ +/, "");
  if (uit.length) uit[uit.length - 1].tekst = uit[uit.length - 1].tekst.replace(/ +$/, "");
  return uit.filter((d) => d.tekst !== "");
}

const VET = new Set(["b", "strong"]);
const CURSIEF = new Set(["i", "em"]);
const ONDERSTREEPT = new Set(["u", "ins"]);
const BLOK = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "pre", "tr"]);
/** Wat hierin staat is geen tekst van het rapport. */
const OVERSLAAN = new Set(["script", "style", "head", "title", "template"]);

/** De rijen van een tekst in html. Onbekende elementen vallen weg, hun tekst blijft. */
function rijenUitHtml(html: string): Rij[] {
  const rijen: Rij[] = [];
  let rij: Rij | null = null;
  // Via een functie: de rij verandert in de functies hieronder, en dat ziet de typecontrole anders niet.
  const nu = (): Rij | null => rij;
  const tel = { vet: 0, cursief: 0, onderstreept: 0, sub: 0, sup: 0, kop: 0 };
  const lijsten: { genummerd: boolean; n: number }[] = [];
  let overslaan = 0;

  const sluit = () => {
    if (!rij) return;
    rij.delen = netjes(rij.delen);
    if (rij.delen.length === 0 && rij.soort !== "punt" && rij.soort !== "nummer") rij = { soort: "leeg", delen: [] };
    rijen.push(rij);
    rij = null;
  };
  const open = (soort: RijSoort, nummer?: number) => {
    // Een lege rij die net openging voor een lijst of een blok erin (<p><ul>…) telt niet.
    if (rij && netjes(rij.delen).length === 0) rij = null;
    sluit();
    rij = nummer === undefined ? { soort, delen: [] } : { soort, delen: [], nummer };
  };
  const tekst = (ruw: string) => {
    if (overslaan > 0 || ruw === "") return;
    const s = ontcijfer(ruw);
    if (!rij) {
      if (s.trim() === "") return;
      rij = { soort: tel.kop > 0 ? "kop" : "alinea", delen: [] };
    }
    const deel: Deel = { tekst: s };
    if (tel.vet > 0) deel.vet = true;
    if (tel.cursief > 0) deel.cursief = true;
    if (tel.onderstreept > 0) deel.onderstreept = true;
    if (tel.sub > 0) deel.positie = "sub";
    else if (tel.sup > 0) deel.positie = "sup";
    rij.delen.push(deel);
  };

  const inLeegPunt = () => {
    const r = nu();
    return !!r && (r.soort === "punt" || r.soort === "nummer") && netjes(r.delen).length === 0;
  };

  const zonderCommentaar = html.replace(/<!--[\s\S]*?-->/g, "");
  const tag = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  let vanaf = 0;
  for (let m = tag.exec(zonderCommentaar); m; m = tag.exec(zonderCommentaar)) {
    tekst(zonderCommentaar.slice(vanaf, m.index));
    vanaf = tag.lastIndex;
    const dicht = m[1] === "/";
    const naam = m[2].toLowerCase();
    const stap = dicht ? -1 : 1;
    if (OVERSLAAN.has(naam)) overslaan = Math.max(0, overslaan + stap);
    else if (VET.has(naam)) tel.vet = Math.max(0, tel.vet + stap);
    else if (CURSIEF.has(naam)) tel.cursief = Math.max(0, tel.cursief + stap);
    else if (ONDERSTREEPT.has(naam)) tel.onderstreept = Math.max(0, tel.onderstreept + stap);
    else if (naam === "sub") tel.sub = Math.max(0, tel.sub + stap);
    else if (naam === "sup") tel.sup = Math.max(0, tel.sup + stap);
    else if (naam === "br") {
      if (dicht) continue;
      // Een regeleinde in een rij begint een nieuwe rij van dezelfde soort; het enige in een rij: een lege rij.
      const open0 = nu();
      const soort: RijSoort = open0?.soort === "kop" ? "kop" : "alinea";
      if (open0 && netjes(open0.delen).length > 0) {
        sluit();
        rij = { soort, delen: [] };
      }
    } else if (naam === "ul" || naam === "ol") {
      if (dicht) {
        sluit();
        lijsten.pop();
      } else {
        const open0 = nu();
        if (open0 && netjes(open0.delen).length === 0) rij = null;
        sluit();
        lijsten.push({ genummerd: naam === "ol", n: 0 });
      }
    } else if (BLOK.has(naam)) {
      const isKop = /^h[1-6]$/.test(naam);
      if (dicht) {
        sluit();
        if (isKop) tel.kop = Math.max(0, tel.kop - 1);
      } else if (naam === "li") {
        const lijst = lijsten[lijsten.length - 1];
        if (lijst?.genummerd) open("nummer", ++lijst.n);
        else open("punt");
      } else if (inLeegPunt()) {
        // Een blok in een punt (<li><p>…): de tekst hoort bij het punt.
        if (isKop) tel.kop++;
      } else {
        if (isKop) tel.kop++;
        open(isKop ? "kop" : "alinea");
      }
    }
  }
  tekst(zonderCommentaar.slice(vanaf));
  sluit();
  return zonderRanden(rijen);
}

/** Zonder lege rijen voor- en achteraan, zoals tekstRegels. */
function zonderRanden(rijen: Rij[]): Rij[] {
  let begin = 0;
  let eind = rijen.length;
  while (begin < eind && rijen[begin].soort === "leeg") begin++;
  while (eind > begin && rijen[eind - 1].soort === "leeg") eind--;
  return rijen.slice(begin, eind);
}

/** De rijen van gewone tekst: de regels van tekstRegels, het streepje van een opsomming eraf. */
function rijenUitPlat(tekst: string, subkoppen: boolean): Rij[] {
  return tekstRegels(tekst, subkoppen).map((r): Rij => {
    if (r.leeg) return { soort: "leeg", delen: [] };
    if (r.inspringen) {
      const zonder = r.tekst.replace(/^-\s*/, "");
      return { soort: "punt", delen: zonder ? [{ tekst: zonder }] : [] };
    }
    return { soort: r.kop ? "kop" : "alinea", delen: [{ tekst: r.tekst }] };
  });
}

/**
 * De rijen van een rapporttekst, met of zonder opmaak. `subkoppen` (rapport.opmaak.subkoppen)
 * geldt alleen voor gewone tekst: daar is een korte regel op ":" een kop.
 */
export function rijenVan(tekst: string | undefined, subkoppen: boolean): Rij[] {
  const t = tekst ?? "";
  return isOpmaak(t) ? rijenUitHtml(t) : rijenUitPlat(t, subkoppen);
}

/** De rijen van geplakte of getypte html (de editor): altijd als html gelezen. */
export function rijenVanHtml(html: string): Rij[] {
  return rijenUitHtml(html);
}

function deelHtml(d: Deel): string {
  let s = codeer(d.tekst);
  if (d.positie) s = `<${d.positie}>${s}</${d.positie}>`;
  if (d.onderstreept) s = `<u>${s}</u>`;
  if (d.cursief) s = `<i>${s}</i>`;
  if (d.vet) s = `<b>${s}</b>`;
  return s;
}

const delenHtml = (delen: readonly Deel[]) => delen.map(deelHtml).join("");

/**
 * De rijen als html: zo staat een tekst met opmaak in het rapport, en zo toont de editor
 * hem. `leeg`: wat er in een lege rij staat (de editor heeft een `<br>` nodig om de rij
 * hoogte te geven).
 */
export function htmlVan(rijen: readonly Rij[], leeg = ""): string {
  let uit = "";
  let lijst: "ul" | "ol" | null = null;
  const sluitLijst = () => {
    if (lijst) uit += `</${lijst}>`;
    lijst = null;
  };
  for (const r of rijen) {
    if (r.soort === "punt" || r.soort === "nummer") {
      const soort = r.soort === "punt" ? "ul" : "ol";
      // Een nummering die opnieuw bij 1 begint, is een nieuwe lijst.
      if (lijst !== soort || (soort === "ol" && r.nummer === 1)) {
        sluitLijst();
        uit += `<${soort}>`;
        lijst = soort;
      }
      uit += `<li>${delenHtml(r.delen) || leeg}</li>`;
      continue;
    }
    sluitLijst();
    if (r.soort === "leeg") uit += `<p>${leeg}</p>`;
    else if (r.soort === "kop") uit += `<h4>${delenHtml(r.delen)}</h4>`;
    else uit += `<p>${delenHtml(r.delen)}</p>`;
  }
  sluitLijst();
  return uit;
}

const zonderOpmaak = (d: Deel) => !d.vet && !d.cursief && !d.onderstreept && !d.positie;
const tekstVan = (r: Rij) => r.delen.map((d) => d.tekst).join("");

function zelfdeRijen(a: readonly Rij[], b: readonly Rij[]): boolean {
  return a.length === b.length && a.every((r, i) => {
    const s = b[i];
    return r.soort === s.soort && r.delen.length === s.delen.length && r.delen.every((d, j) => d.tekst === s.delen[j].tekst && zelfdeOpmaak(d, s.delen[j]));
  });
}

/**
 * De rijen als gewone tekst, als gewone tekst precies deze rijen geeft; anders null. Een
 * alinea die met "-" begint of er als subkop uitziet, een kop die geen subkop zou worden, een
 * nummering of opmaak in de regel: dat kan gewone tekst niet zeggen.
 */
export function platVan(rijen: readonly Rij[], subkoppen: boolean): string | null {
  if (rijen.some((r) => r.soort === "nummer" || !r.delen.every(zonderOpmaak))) return null;
  const plat = rijen.map((r) => (r.soort === "leeg" ? "" : r.soort === "punt" ? `- ${tekstVan(r)}`.trimEnd() : tekstVan(r))).join("\n");
  const kaal = rijen.map((r): Rij => ({ soort: r.soort, delen: netjes([{ tekst: tekstVan(r) }]) }));
  return zelfdeRijen(rijenUitPlat(plat, subkoppen), kaal) ? plat : null;
}

/**
 * Hoe de rijen in het rapport komen te staan: gewone tekst als dat kan, anders html. Zonder
 * tekst: leeg.
 */
export function opslagVan(rijen: readonly Rij[], subkoppen: boolean): string {
  const kern = zonderRanden([...rijen]);
  if (kern.every((r) => r.delen.length === 0 && r.soort !== "nummer" && r.soort !== "punt")) return "";
  return platVan(kern, subkoppen) ?? htmlVan(kern);
}

/** De tekst zonder opmaak, een rij per regel: voor het herkennen van de taal en een uittreksel. */
export function platteTekst(tekst: string | undefined): string {
  const t = tekst ?? "";
  if (!isOpmaak(t)) return t;
  return rijenUitHtml(t).map((r) => (r.soort === "punt" ? `- ${tekstVan(r)}` : r.soort === "nummer" ? `${r.nummer}. ${tekstVan(r)}` : tekstVan(r))).join("\n");
}

/** Wat er voor een punt of een nummer staat in het rapport: "- " of "1. ". */
export function voorloop(r: Rij): string {
  return r.soort === "punt" ? "- " : r.soort === "nummer" ? `${r.nummer ?? 1}. ` : "";
}
