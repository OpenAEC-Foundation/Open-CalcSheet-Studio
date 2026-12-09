/**
 * Een Bbl-toets op ruimten als blad: per ruimte van een oppervlakteberekening wat het Bbl
 * extra vraagt (verblijfsruimte, verblijfsgebied, sanitair, kooktoestel, breedte, lager
 * deel, daglicht, luchtverversing en doorgang). De toetsing doet de Rust-kern (`bbl.rs`)
 * met het normpakket `bbl-ruimten`; hier staat alleen de invoer.
 *
 * Een Bbl-blad is een gewoon exemplaar (store/projectStore.ts) met `templateId` BBL_BLAD,
 * een lege `source` en geen invoer; de gegevens staan in `bbl`.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type { BblAfgeleid, BblDocument, BblModelbron, BblRuimte, PlanStatus, Raam, Sanitair } from "../requirements/typen.ts";

/** Niet `bbl`: dat is het oudere Requirements-pakket "Bouwbesluittoetsing / Bbl". */
export const BBL_BLAD = "bbl-ruimten";

export function isBblBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === BBL_BLAD;
}

export const SANITAIR: readonly Sanitair[] = ["auto", "geen", "toilet", "badruimte", "toilet_en_bad"];
const STATUSSEN: readonly PlanStatus[] = ["concept", "ter_beoordeling", "definitief", "ingediend"];

const getal = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const tekst = (x: unknown) => (typeof x === "string" ? x : "");
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

function leesRaam(x: unknown): Raam | null {
  const r = obj(x);
  if (!r) return null;
  const uit: Raam = { naam: tekst(r.naam), glasM2: Math.max(0, getal(r.glasM2) ?? 0) };
  const cb = getal(r.cb);
  const cu = getal(r.cu);
  if (cb !== null) uit.cb = cb;
  if (cu !== null) uit.cu = cu;
  return uit;
}

export function leesBblRuimte(x: unknown): BblRuimte | null {
  const r = obj(x);
  if (!r || typeof r.ruimte !== "string" || !r.ruimte) return null;
  const uit: BblRuimte = {
    ruimte: r.ruimte,
    verblijfsgebied: tekst(r.verblijfsgebied),
    sanitair: SANITAIR.includes(r.sanitair as Sanitair) ? (r.sanitair as Sanitair) : "auto",
    lagerM2: Math.max(0, getal(r.lagerM2) ?? 0),
    ramen: (Array.isArray(r.ramen) ? r.ramen : []).map(leesRaam).filter((w): w is Raam => w !== null),
    opmerking: tekst(r.opmerking),
  };
  if (typeof r.verblijfsruimte === "boolean") uit.verblijfsruimte = r.verblijfsruimte;
  if (typeof r.kooktoestel === "boolean") uit.kooktoestel = r.kooktoestel;
  for (const veld of ["breedteM", "aeM2", "ventilatieDm3s", "doorgangBreedteM", "doorgangHoogteM"] as const) {
    const n = getal(r[veld]);
    if (n !== null) uit[veld] = n;
  }
  return uit;
}

/** De herkomst uit het model; onleesbaar of onvolledig: geen herkomst (de toets blijft, de koppeling vervalt). */
export function leesBblModelbron(x: unknown): BblModelbron | null {
  const m = obj(x);
  const ruimten = obj(m?.ruimten);
  const afgeleid = obj(m?.afgeleid);
  if (!m || !ruimten || !afgeleid || typeof m.bestandsnaam !== "string" || typeof m.versie !== "string" || !m.versie || typeof m.op !== "string") return null;
  const uit: BblModelbron = { bestandsnaam: m.bestandsnaam, versie: m.versie, op: m.op, ruimten: {}, afgeleid: {} };
  for (const [gid, v] of Object.entries(ruimten)) if (typeof v === "string") uit.ruimten[gid] = v;
  for (const [id, v] of Object.entries(afgeleid)) {
    const a = obj(v);
    if (!a) continue;
    const regel: BblAfgeleid = {};
    const b = getal(a.breedteM);
    if (b !== null) regel.breedteM = b;
    if (Array.isArray(a.ramen)) regel.ramen = a.ramen.map(leesRaam).filter((w): w is Raam => w !== null);
    uit.afgeleid[id] = regel;
  }
  return uit;
}

/** De Bbl-gegevens uit een bestand of de opgeslagen staat; onleesbaar wordt een leeg concept. */
export function leesBblDocument(x: unknown): BblDocument {
  const d = obj(x);
  if (!d) return leegBbl();
  const ruimten = (Array.isArray(d.ruimten) ? d.ruimten : []).map(leesBblRuimte);
  const kapot = ruimten.some((r) => r === null);
  const uit: BblDocument = {
    ruimten: ruimten.filter((r): r is BblRuimte => r !== null),
    status: kapot ? "concept" : STATUSSEN.includes(d.status as PlanStatus) ? (d.status as PlanStatus) : "concept",
    revisies: Array.isArray(d.revisies) ? (d.revisies as BblDocument["revisies"]) : [],
  };
  if (typeof d.oppervlakte === "string" && d.oppervlakte) uit.oppervlakte = d.oppervlakte;
  const model = leesBblModelbron(d.model);
  if (model) uit.model = model;
  return uit;
}

export function leegBbl(): BblDocument {
  return { ruimten: [], status: "concept", revisies: [] };
}

/** De gegevens van één ruimte, of een lege regel als er nog niets is ingevuld. */
export function bblRuimte(doc: BblDocument, ruimte: string): BblRuimte {
  return doc.ruimten.find((r) => r.ruimte === ruimte) ?? { ruimte, verblijfsgebied: "", sanitair: "auto", lagerM2: 0, ramen: [], opmerking: "" };
}

/** Of een regel niets meer zegt: dan hoeft hij niet in het bestand. */
function isLeeg(r: BblRuimte): boolean {
  return r.verblijfsruimte == null && !r.verblijfsgebied && r.sanitair === "auto" && r.kooktoestel == null && r.breedteM == null && !r.lagerM2
    && r.aeM2 == null && r.ramen.length === 0 && r.ventilatieDm3s == null && r.doorgangBreedteM == null && r.doorgangHoogteM == null && !r.opmerking;
}

/**
 * De gegevens van één ruimte bijwerken. Een veld met `null` of `undefined` valt weg (de
 * kern leidt het dan af of meldt het als ontbrekend); een lege regel verdwijnt.
 */
export function zetBblRuimte(doc: BblDocument, ruimte: string, wijziging: Partial<BblRuimte>): BblDocument {
  const nieuw: BblRuimte = { ...bblRuimte(doc, ruimte), ...wijziging, ruimte };
  for (const veld of ["verblijfsruimte", "kooktoestel", "breedteM", "aeM2", "ventilatieDm3s", "doorgangBreedteM", "doorgangHoogteM"] as const) {
    if (nieuw[veld] === null || nieuw[veld] === undefined) delete nieuw[veld];
  }
  const rest = doc.ruimten.filter((r) => r.ruimte !== ruimte);
  const plek = doc.ruimten.findIndex((r) => r.ruimte === ruimte);
  if (isLeeg(nieuw)) return { ...doc, ruimten: rest };
  const ruimten = plek < 0 ? [...rest, nieuw] : doc.ruimten.map((r) => (r.ruimte === ruimte ? nieuw : r));
  return { ...doc, ruimten };
}
