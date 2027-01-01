/**
 * Hoofdstuk 5 en de rekenbladen blijven gelijk. Een opbouw in 5.5, een laag, een belastingklasse in
 * 5.4 en de gebouwhoogte in 5.2 kunnen aan een invoerveld van een blad hangen (`uit`):
 *
 *   het blad wijzigt      hoofdstuk 5 neemt de waarde over. Bij een opbouw vangt de laatste laag
 *                         (de toeslag) het verschil op, zodat de som de last in het blad is;
 *   hoofdstuk 5 wijzigt   de som of de waarde gaat naar het invoerveld, en het blad rekent ermee.
 *
 * De gebouwhoogte gaat maar één kant op: bij meer bladen telt de hoogste. Een veld dat zelf een
 * waarde uit een ander blad overneemt (`#1.g`), blijft zoals het is.
 *
 * Zuiver: scripts/check-rapport-volgt.mjs laadt dit in Node. De store luistert in
 * store/rapportVolgt.ts.
 */
import type { Belastingen, Belastingklasse, Bladveld, Laag, Opbouw, Rapport } from "./model.ts";
import { inNotatie } from "./model.ts";
import { klasseWaarden } from "./normwaarden.ts";
import { vlakOpbouw } from "./opbouw.ts";

export interface KoppelBlad {
  id: string;
  source: string;
  waarden: Record<string, string>;
}

/** Van de eenheid van het veld naar die van hoofdstuk 5. */
const FACTOR: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, deg: 1, "kN/m^2": 1, "kN/m^3": 1, "kN/m": 1, "N/m^2": 0.001 };
const GELIJK = 0.0051;

const naarGetal = (s: string | undefined): number => (s?.trim() ? Number(s.trim().replace(",", ".")) : NaN);
const veilig = (naam: string) => naam.replace(/[^\p{L}\p{N}_]/gu, "\\$&");

function veldIn(blad: KoppelBlad, veld: string): { waarde: number; factor: number } | null {
  const m = new RegExp(`^[ \\t]*${veilig(veld)}[ \\t]*=[ \\t]*\\?\\{([^}]*)\\}(?:[ \\t]*\\*?[ \\t]*\\(?([^)'\\s]+)\\)?)?`, "mu").exec(blad.source);
  if (!m) return null;
  const factor = FACTOR[m[2] ?? "m"];
  const waarde = naarGetal(blad.waarden[veld]?.trim() ? blad.waarden[veld] : m[1]);
  return factor && Number.isFinite(waarde) ? { waarde: waarde * factor, factor } : null;
}

const rond = (n: number, d: number) => Number(n.toFixed(d));

/** De keuze in een keuzelijst van een blad; zonder invoer de eerste keuze. */
function keuzeIn(blad: KoppelBlad, veld: string): string | undefined {
  if (blad.waarden[veld]?.trim()) return blad.waarden[veld].trim();
  return new RegExp(`^[ \\t]*@select[ \\t]+${veilig(veld)}\\b[^\\n]*\\r?\\n[^\\n]*=[ \\t]*(\\S+)[ \\t]*\\r?$`, "mu").exec(blad.source)?.[1];
}

/** Geldt deze voorwaarde? "dak & bedek" bij "2|3 & 1": elk veld heeft een van zijn waarden. Zonder blad altijd. */
function geldtBij(als: Opbouw["als"], bladen: ReadonlyMap<string, KoppelBlad>): boolean {
  const blad = als && bladen.get(als.blad);
  if (!blad) return true;
  const waarden = als!.waarde.split("&");
  return als!.veld.split("&").every((veld, i) => waarden[i]?.split("|").some((w) => w.trim() === keuzeIn(blad, veld.trim())));
}

/**
 * De teksten van het rapport die een keuze volgen ("Fundering op palen: …"), opnieuw samengesteld.
 * Een tekst die met de hand is gewijzigd, blijft staan. Hetzelfde object als er niets verandert.
 */
export function trekTekstenGelijk<R extends Pick<Rapport, "teksten" | "tekstBron">>(r: R, bladen: readonly KoppelBlad[]): R {
  if (!r.tekstBron) return r;
  const perId = new Map(bladen.map((b) => [b.id, b]));
  const teksten = { ...r.teksten };
  const tekstBron = { ...r.tekstBron };
  let anders = false;
  for (const [id, bron] of Object.entries(r.tekstBron)) {
    if (r.teksten[id] !== bron.laatst) continue;
    const uit: string[] = [];
    for (const regel of bron.regels) if (geldtBij(regel.als, perId) && (!regel.tekst.trim() || !uit.includes(regel.tekst))) uit.push(regel.tekst);
    const nieuw = uit.join("\n").trim();
    if (nieuw === bron.laatst) continue;
    teksten[id] = nieuw;
    tekstBron[id] = { ...bron, laatst: nieuw };
    anders = true;
  }
  return anders ? { ...r, teksten, tekstBron } : r;
}

/** Zet elke opbouw met een voorwaarde bij de actieve of bij de slapende; hetzelfde object als alles al goed staat. */
function verdeel(b: Belastingen, bladen: ReadonlyMap<string, KoppelBlad>): Belastingen {
  const mee = (o: Pick<Opbouw, "als">) => geldtBij(o.als, bladen);
  const wakker = (b.slapend ?? []).filter((s) => mee(s.opbouw));
  const groepen = ["vloerenDaken", "wanden"] as const;
  const slaapt = groepen.flatMap((groep) => b[groep].filter((o) => !mee(o)).map((opbouw) => ({ groep, opbouw })));
  const kWakker = (b.slapendeKlassen ?? []).filter(mee);
  const kSlaapt = b.klassen.filter((k) => !mee(k));
  if (!wakker.length && !slaapt.length && !kWakker.length && !kSlaapt.length) return b;
  const slapendeKlassen = [...(b.slapendeKlassen ?? []).filter((k) => !kWakker.includes(k)), ...kSlaapt];
  const slapend = [...(b.slapend ?? []).filter((s) => !wakker.includes(s)), ...slaapt];
  const van = (groep: (typeof groepen)[number]) => [...b[groep].filter(mee), ...wakker.filter((s) => s.groep === groep).map((s) => s.opbouw)];
  const { slapend: _weg, slapendeKlassen: _ook, ...rest } = b;
  return { ...rest, klassen: [...b.klassen.filter(mee), ...kWakker], ...(slapendeKlassen.length ? { slapendeKlassen } : {}), vloerenDaken: van("vloerenDaken"), wanden: van("wanden"), ...(slapend.length ? { slapend } : {}) };
}

export interface Gevolg {
  belastingen: Belastingen;
  /** De invoer die in de bladen verandert. */
  waarden: Record<string, Record<string, string>>;
}

/** De opbouw met de som `doel`: het verschil komt in de laatste laag, en als die op is in die ervoor. */
export function metSom(o: Opbouw, doel: number, taal: string): Opbouw {
  if (o.soort !== "vlak" || !o.lagen.length) return o;
  const { regels, som } = vlakOpbouw(o.lagen);
  let over = rond(doel - som, 4);
  const lagen = [...o.lagen];
  for (let i = lagen.length - 1; i >= 0 && Math.abs(over) > 0.0001; i--) {
    const nieuw = Math.max(0, rond(regels[i].p + over, 3));
    over = rond(over - (nieuw - regels[i].p), 4);
    lagen[i] = { ...lagen[i], d: "", rho: "", p: inNotatie(nieuw.toFixed(Math.abs(nieuw * 100 - Math.round(nieuw * 100)) > 0.01 ? 3 : 2).replace(".", ","), taal) };
  }
  return { ...o, lagen };
}

/**
 * Wat er gelijk te trekken is; null als alles klopt. `vorig` is de stand ervoor: daaruit volgt
 * welke kant gewijzigd is. Zonder `vorig` gaan de bladen voor.
 */
export function trekGelijk(b0: Belastingen, bladen: readonly KoppelBlad[], taal: string, vorig?: { belastingen: Belastingen; bladen: readonly KoppelBlad[] }): Gevolg | null {
  const waarden: Gevolg["waarden"] = {};
  const perId = new Map(bladen.map((x) => [x.id, x]));
  const b = verdeel(b0, perId);
  const oudPerId = new Map((vorig?.bladen ?? []).map((x) => [x.id, x]));
  const tekst = (n: number, d: number) => inNotatie(n.toFixed(d).replace(".", ","), taal);

  /** De waarde die geldt voor dit paar; undefined als er niets te doen is. */
  const kies = (uit: readonly Bladveld[] | undefined, nu: number, oud: number | undefined): number | undefined => {
    const velden = (uit ?? []).flatMap((u) => {
      const blad = perId.get(u.blad);
      const v = blad && veldIn(blad, u.veld);
      const o = oudPerId.get(u.blad);
      const was = o && veldIn(o, u.veld);
      return v ? [{ ...u, ...v, anders: !!was && Math.abs(was.waarde - v.waarde) > 1e-9 }] : [];
    });
    if (!velden.length || velden.every((v) => Math.abs(v.waarde - nu) <= GELIJK)) return undefined;
    // Een leeg vak in hoofdstuk 5 is geen wijziging: dan geldt het blad.
    const uitRapport = oud !== undefined && Number.isFinite(nu) && Number.isFinite(oud) && Math.abs(nu - oud) > 1e-9 && !velden.some((v) => v.anders);
    const geldt = uitRapport ? nu : (velden.find((v) => v.anders) ?? velden[0]).waarde;
    for (const v of velden) if (Math.abs(v.waarde - geldt) > GELIJK) (waarden[v.blad] ??= {})[v.veld] = String(rond(geldt / v.factor, 4));
    return uitRapport ? undefined : geldt;
  };

  const opbouw = (o: Opbouw, oud: Opbouw | undefined): Opbouw => {
    if (o.soort !== "vlak") return o;
    let uit: Opbouw = o;
    const oudeLagen = oud?.soort === "vlak" ? oud.lagen : [];
    const lagen = o.lagen.map((l, i): Laag => {
      const d = kies(l.dUit, naarGetal(l.d), oudeLagen[i] && naarGetal(oudeLagen[i].d));
      const rho = kies(l.rhoUit, naarGetal(l.rho), oudeLagen[i] && naarGetal(oudeLagen[i].rho));
      const p = kies(l.pUit, naarGetal(l.p), oudeLagen[i] && naarGetal(oudeLagen[i].p));
      return d === undefined && rho === undefined && p === undefined ? l
        : { ...l, ...(d === undefined ? {} : { d: tekst(d, 3) }), ...(rho === undefined ? {} : { rho: tekst(rho, 1) }), ...(p === undefined ? {} : { p: tekst(p, 2) }) };
    });
    if (lagen.some((l, i) => l !== o.lagen[i])) uit = { ...o, lagen };
    const som = kies(o.uit, vlakOpbouw(lagen).som, oud?.soort === "vlak" ? vlakOpbouw(oud.lagen).som : undefined);
    return som === undefined ? uit : metSom(uit, som, taal);
  };

  const klasse = (k: Belastingklasse, oud: Belastingklasse | undefined): Belastingklasse => {
    const qk = kies(k.uit?.qk, klasseWaarden(k)?.qk ?? NaN, oud && (klasseWaarden(oud)?.qk ?? NaN));
    const ls = kies(k.uit?.lichteScheidingswanden, naarGetal(k.lichteScheidingswanden || "0"), oud && naarGetal(oud.lichteScheidingswanden || "0"));
    const α = kies(k.uit?.dakhelling, naarGetal(k.dakhelling), oud && naarGetal(oud.dakhelling));
    if (qk === undefined && ls === undefined && α === undefined) return k;
    return { ...k, ...(qk === undefined ? {} : { qk: tekst(qk, 2) }), ...(ls === undefined ? {} : { lichteScheidingswanden: ls ? tekst(ls, 2) : "" }),
      ...(α === undefined ? {} : { dakhelling: inNotatie(String(rond(α, 1)).replace(".", ","), taal) }) };
  };

  // Een andere volgorde of een ander aantal: dan is niet te zeggen wat er eerst stond.
  const oudVan = <T>(nu: readonly T[], oud: readonly T[] | undefined, i: number) => (oud && oud.length === nu.length ? oud[i] : undefined);
  const v = vorig?.belastingen;
  const vloerenDaken = b.vloerenDaken.map((o, i) => opbouw(o, oudVan(b.vloerenDaken, v?.vloerenDaken, i)));
  const wanden = b.wanden.map((o, i) => opbouw(o, oudVan(b.wanden, v?.wanden, i)));
  const klassen = b.klassen.map((k, i) => klasse(k, oudVan(b.klassen, v?.klassen, i)));
  const hoogtes = (b.wind.uit ?? []).flatMap((u) => { const blad = perId.get(u.blad); const h = blad && veldIn(blad, u.veld); return h ? [h.waarde] : []; });
  const h = hoogtes.length ? Math.max(...hoogtes) : NaN;
  const wind = Number.isFinite(h) && Math.abs(h - naarGetal(b.wind.gebouwhoogte)) > 1e-6 || (Number.isFinite(h) && !b.wind.gebouwhoogte.trim())
    ? { ...b.wind, gebouwhoogte: inNotatie(String(rond(h, 2)).replace(".", ","), taal) } : b.wind;
  const anders = wind !== b.wind || [[vloerenDaken, b.vloerenDaken], [wanden, b.wanden], [klassen, b.klassen]].some(([n, o]) => (n as unknown[]).some((x, i) => x !== (o as unknown[])[i]));
  if (!anders && b === b0 && !Object.keys(waarden).length) return null;
  return { belastingen: anders ? { ...b, wind, vloerenDaken, wanden, klassen } : b, waarden };
}

/** De velden van een blad die aan 5.5 hangen: de wizard vraagt ze bij de gewichten. */
export function gewichtVelden(b: Belastingen, bladId: string): Set<string> {
  const uit = new Set<string>();
  for (const o of [...b.vloerenDaken, ...b.wanden, ...(b.slapend ?? []).map((s) => s.opbouw)]) {
    for (const u of o.uit ?? []) if (u.blad === bladId) uit.add(u.veld);
    if (o.soort === "vlak") for (const l of o.lagen) for (const u of [...(l.rhoUit ?? []), ...(l.pUit ?? [])]) if (u.blad === bladId) uit.add(u.veld);
  }
  return uit;
}
