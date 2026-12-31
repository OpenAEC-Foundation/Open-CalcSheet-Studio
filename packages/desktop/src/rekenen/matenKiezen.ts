/**
 * Maten kiezen: voor elk onderdeel van een groep bladen (een dakkapel, een aanbouw) de lichtste
 * maat die alle toetsen haalt (docs/maten-kiezen.md).
 *
 * Een blad zegt zelf waaruit het kan kiezen, in een regel commentaar van de rekentaal:
 *
 *     //@maten b h = 71 146; 71 171; 71 196; 96 196
 *     //@maten profiel = 1; 2; 11; 3
 *
 * De velden staan links, de keuzes rechts, van licht naar zwaar. Heeft een blad meer regels (hout
 * of staal), dan geldt de regel waarvan alle velden in het blad meedoen. Een veld dat een maat van
 * een ander blad overneemt (`#1.b_f`), wordt daar gezet.
 *
 * De toetsen van een onderdeel zijn die van zijn eigen blad en van de bladen eronder, tot het
 * volgende blad dat zelf een maat kiest. Een toets die niet op de maat reageert (het metselwerk
 * onder een ligger) houdt de keuze niet tegen, maar staat wel in de uitslag als hij niet voldoet.
 *
 * Elke gekozen maat is doorgerekend, ook met Open FEM Studio; er wordt niets geschat. De keuzes
 * gaan op volgorde van de bladen en worden daarna samen nagerekend, want een zwaardere maat kan
 * een ander onderdeel zwaarder belasten. Zuiver: scripts/check-maten-kiezen.mjs laadt dit in Node.
 */
import { onder } from "../store/bladBoom.ts";
import type { VariantUitkomst } from "./varianten.ts";

export interface KiesBlad {
  id: string;
  ref?: string;
  ouder?: string;
  naam: string;
  source: string;
  waarden: Record<string, string>;
}

export interface Maatregel {
  velden: string[];
  /** Per keuze de waarde van elk veld, van licht naar zwaar. */
  keuzes: string[][];
}

/** De regels `//@maten` van een blad; een regel die niet klopt, telt niet mee. */
export function leesMaten(source: string): Maatregel[] {
  const uit: Maatregel[] = [];
  for (const m of source.matchAll(/^[ \t]*\/\/@maten[ \t]+([^=\r\n]+)=([^\r\n]+)$/gmu)) {
    const velden = m[1].trim().split(/\s+/);
    const keuzes = m[2].split(";").map((k) => k.trim().split(/\s+/)).filter((k) => k.length === velden.length && k.every(Boolean));
    if (keuzes.length) uit.push({ velden, keuzes });
  }
  return uit;
}

/** De bladen van de groep die een maat kunnen kiezen; leeg als er niets te kiezen is. */
export function kiesbaar<T extends KiesBlad>(bladen: readonly T[], top: T): T[] {
  const zelf = bladen.find((b) => b.id === top.id);
  if (!zelf) return [];
  return [zelf, ...onder(bladen, zelf)].filter((b) => leesMaten(b.source).length > 0);
}

/** Een toets die niet voldoet: het blad en zijn UC (null als het blad geen UC gaf). */
export interface OpenToets {
  id: string;
  naam: string;
  uc: number | null;
}

export type KiesStatus =
  /** Een andere maat dan er stond. */
  | "gekozen"
  /** De maat die er stond, is de lichtste die voldoet. */
  | "gelijk"
  /** Geen enkele maat haalt de toetsen; de oude maat blijft staan. */
  | "geen"
  /** Het onderdeel doet bij deze keuzes niet mee, of geeft geen toets. */
  | "vervalt"
  /** De gebruiker houdt deze maat zelf vast. */
  | "vast";

export interface KiesRegel {
  id: string;
  naam: string;
  status: KiesStatus;
  velden: string[];
  was: string[];
  nu: string[];
  /** De hoogste UC van de toetsen die op de maat reageren. */
  uc: number | null;
}

export interface KiesUitslag {
  regels: KiesRegel[];
  /** De invoer die verandert, per blad. */
  wijzigingen: Record<string, Record<string, string>>;
  /** Toetsen in de groep die met de gekozen maten nog niet voldoen. */
  open: OpenToets[];
  /** De hoogste UC in de groep. */
  uc: number | null;
  afgebroken: boolean;
}

export interface KiesOpties {
  /** De hoogste UC die nog voldoet; standaard 1. */
  grens?: number;
  /** Bladen waarvan de maat blijft staan. */
  vast?: ReadonlySet<string>;
  /** Hoeveel maten tegelijk doorrekenen. */
  tegelijk?: number;
  stop?: () => boolean;
  opStap?: (stap: { naam: string; nr: number; totaal: number }) => void;
}

/** Rekent een blad van de groep door, met de bladen eronder; null als dat niet lukt. */
export type RekenGroep = (bladen: readonly KiesBlad[], blad: KiesBlad) => Promise<VariantUitkomst | null>;

/** Hoeveel een UC moet veranderen om te zeggen dat hij van de maat afhangt. */
const REAGEERT = 0.02;
const RONDES = 4;

const LINK = /^#([A-Za-z0-9_]+)\.([\p{L}_][\p{L}\p{N}_,]*)$/u;

/** Waar een veld echt staat: in het blad zelf, of in het blad waar het zijn waarde uit overneemt. */
function plekVan(bladen: readonly KiesBlad[], blad: KiesBlad, veld: string): { id: string; veld: string } {
  let nu = { blad, veld };
  for (let i = 0; i < 10; i++) {
    const m = LINK.exec(nu.blad.waarden[nu.veld]?.trim() ?? "");
    const ander = m && bladen.find((b) => b.ref === m[1]);
    // Alleen een invoerveld is te zetten; een uitkomst van een ander blad niet.
    if (!m || !ander || !isVeld(ander.source, m[2])) break;
    nu = { blad: ander, veld: m[2] };
  }
  return { id: nu.blad.id, veld: nu.veld };
}

const kaal = (naam: string) => naam.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
const isVeld = (source: string, naam: string) => new RegExp(`^[ \\t]*(?:${kaal(naam)}[ \\t]*=[ \\t]*\\?|@select[ \\t]+${kaal(naam)}(?:[ \\t]|$))`, "mu").test(source);
/** De beginwaarde die in de tekst staat, voor een veld dat nooit is ingevuld. */
function standaard(source: string, naam: string): string {
  return new RegExp(`^[ \\t]*${kaal(naam)}[ \\t]*=[ \\t]*\\?\\{([^}]*)\\}`, "mu").exec(source)?.[1].trim()
    ?? new RegExp(`^[ \\t]*@select[ \\t]+${kaal(naam)}(?:[ \\t][^\\n]*)?\\r?\\n[^\\n]*=[ \\t]*(\\S+)[ \\t]*\\r?$`, "mu").exec(source)?.[1]
    ?? "";
}

const zelfde = (a: string, b: string) => a === b || (a !== "" && b !== "" && Number(a.replace(",", ".")) === Number(b.replace(",", ".")));

function metWaarden(bladen: readonly KiesBlad[], plekken: readonly { id: string; veld: string }[], waarden: readonly string[]): KiesBlad[] {
  return bladen.map((b) => {
    const eigen = plekken.flatMap((p, i) => (p.id === b.id ? [[p.veld, waarden[i]] as const] : []));
    return eigen.length ? { ...b, waarden: { ...b.waarden, ...Object.fromEntries(eigen) } } : b;
  });
}

interface Toets {
  id: string;
  naam: string;
  uc: number | null;
  voldoet: boolean;
}

/** De toetsen in een uitkomst: het blad zelf en de bladen eronder, zonder wat vervalt of niets toetst. */
function toetsenUit(u: VariantUitkomst, blad: KiesBlad, delen: readonly KiesBlad[], grens: number): Toets[] {
  return [blad, ...delen].flatMap((b): Toets[] => {
    const r = b === blad ? u.eigen ?? u.resultaat : u.delen?.[b.ref ?? ""];
    if (!r || r.vervalt || (r.uc === null && r.voldoet === null && !r.nietGetoetst)) return [];
    const voldoet = !r.nietGetoetst && r.voldoet !== false && (r.uc !== null ? r.uc <= grens : r.voldoet === true);
    return [{ id: b.id, naam: b.naam, uc: r.uc, voldoet }];
  });
}

const hoogste = (t: readonly Toets[]) => t.reduce<number | null>((h, x) => (x.uc === null ? h : Math.max(h ?? 0, x.uc)), null);

/**
 * Kiest de maten van alles onder en in `topId`. De bladen blijven zoals ze zijn; wat er zou
 * veranderen, staat in `wijzigingen`.
 */
export async function kiesMaten(begin: readonly KiesBlad[], topId: string, reken: RekenGroep, opties: KiesOpties = {}): Promise<KiesUitslag> {
  const grens = opties.grens ?? 1;
  const tegelijk = Math.max(1, opties.tegelijk ?? 1);
  const stop = () => opties.stop?.() ?? false;
  let bladen: KiesBlad[] = begin.map((b) => ({ ...b }));
  const blad = (id: string) => bladen.find((b) => b.id === id)!;
  const top = bladen.find((b) => b.id === topId);
  if (!top) throw new Error(`Unknown sheet ${topId}`);
  const kies = kiesbaar(bladen, top).map((b) => b.id);
  const regels = new Map<string, KiesRegel>();
  const plekken = new Map<string, { id: string; veld: string }[]>();

  /** De bladen waarvan de toetsen bij de maat van dit blad horen. */
  const eigenDelen = (b: KiesBlad): KiesBlad[] => {
    const lager = onder(bladen, b);
    const grensbladen = lager.filter((x) => kies.includes(x.id));
    return lager.filter((x) => !grensbladen.some((g) => g === x || onder(bladen, g).includes(x)));
  };
  const toetsen = async (stand: readonly KiesBlad[], id: string): Promise<{ t: Toets[]; u: VariantUitkomst | null; fout: boolean }> => {
    const b = stand.find((x) => x.id === id)!;
    const delen = eigenDelen(blad(id)).map((d) => stand.find((x) => x.id === d.id)!);
    const u = await reken(stand, b);
    // Een blad met een fout is nooit goed: de uitkomst is dan niet te vertrouwen.
    return { t: u ? toetsenUit(u, b, delen, grens) : [], u, fout: !u || u.fout !== undefined };
  };

  /** Zoekt de lichtste maat van één blad; `vanaf` slaat lichtere maten over. */
  const zoek = async (id: string, alleenZwaarder: boolean): Promise<boolean> => {
    const b = blad(id);
    const nuUit = await toetsen(bladen, id);
    const actief = new Set(nuUit.u?.actief ?? []);
    const regel = leesMaten(b.source).find((r) => r.velden.every((v) => actief.has(v)));
    const oud = regels.get(id);
    const zet = (r: Omit<KiesRegel, "id" | "naam">) => regels.set(id, { id, naam: b.naam, ...r });
    if (!regel || !nuUit.t.length) {
      zet({ status: "vervalt", velden: regel?.velden ?? [], was: [], nu: [], uc: null });
      return false;
    }
    const pl = regel.velden.map((v) => plekVan(bladen, b, v));
    plekken.set(id, pl);
    const huidig = pl.map((p) => { const bron = blad(p.id); return bron.waarden[p.veld]?.trim() || standaard(bron.source, p.veld); });
    const was = oud?.was.length ? oud.was : huidig;
    if (opties.vast?.has(id)) {
      zet({ status: "vast", velden: regel.velden, was, nu: huidig, uc: hoogste(nuUit.t) });
      return false;
    }
    const isHuidig = (k: readonly string[]) => k.every((w, i) => zelfde(w, huidig[i]));
    let keuzes = regel.keuzes;
    if (alleenZwaarder) {
      if (nuUit.t.every((x) => x.voldoet) && !nuUit.fout) return false;
      keuzes = keuzes.slice(keuzes.findIndex(isHuidig) + 1);
      if (!keuzes.length) return false;
    }
    // De zwaarste maat zegt welke toetsen met een maat te halen zijn, de lichtste welke erop reageren.
    const probeer = async (k: readonly string[]) => (isHuidig(k) ? nuUit : toetsen(metWaarden(bladen, pl, k), id));
    const zwaarst = await probeer(keuzes[keuzes.length - 1]);
    const lichtst = keuzes.length > 1 ? await probeer(keuzes[0]) : zwaarst;
    const los = new Set(zwaarst.t.filter((x) => {
      const y = lichtst.t.find((z) => z.id === x.id);
      return !x.voldoet && keuzes.length > 1 && x.uc !== null && y?.uc != null && Math.abs(y.uc - x.uc) <= REAGEERT * Math.max(x.uc, 1e-9);
    }).map((x) => x.id));
    const goed = (r: { t: Toets[]; fout: boolean }) => !r.fout && r.t.some((x) => !los.has(x.id)) && r.t.every((x) => x.voldoet || los.has(x.id));
    let gevonden: { k: string[]; t: Toets[] } | null = null;
    for (let i = 0; i < keuzes.length && !gevonden && !stop(); i += tegelijk) {
      opties.opStap?.({ naam: b.naam, nr: Math.min(i + tegelijk, keuzes.length), totaal: keuzes.length });
      const groep = keuzes.slice(i, i + tegelijk);
      const uit = await Promise.all(groep.map((k, j) => (i + j === 0 ? lichtst : i + j === keuzes.length - 1 ? zwaarst : probeer(k))));
      const j = uit.findIndex(goed);
      if (j >= 0) gevonden = { k: groep[j], t: uit[j].t };
    }
    if (stop() && !gevonden) return false;
    if (!gevonden) {
      // De maat die er staat, kan voldoen zonder in de lijst te staan (zelf ingevuld).
      zet({ status: goed(nuUit) ? "gelijk" : "geen", velden: regel.velden, was, nu: huidig, uc: hoogste(nuUit.t.filter((x) => !los.has(x.id))) });
      return false;
    }
    const anders = !isHuidig(gevonden.k);
    if (anders) bladen = metWaarden(bladen, pl, gevonden.k);
    zet({
      status: gevonden.k.every((w, i) => zelfde(w, was[i])) ? "gelijk" : "gekozen",
      velden: regel.velden, was, nu: anders ? gevonden.k : huidig, uc: hoogste(gevonden.t.filter((x) => !los.has(x.id))),
    });
    return anders;
  };

  for (const id of kies) {
    if (stop()) break;
    await zoek(id, false);
  }
  // Samen narekenen: een andere maat elders kan een toets hier hebben veranderd. Alleen zwaarder,
  // zodat twee onderdelen elkaar niet blijven wisselen.
  for (let ronde = 1; ronde < RONDES && !stop(); ronde++) {
    let anders = false;
    for (const id of kies) if (!stop() && ["gekozen", "gelijk"].includes(regels.get(id)?.status ?? "")) anders = (await zoek(id, true)) || anders;
    if (!anders) break;
  }

  const heel = await reken(bladen, blad(topId));
  const alle = heel ? toetsenUit(heel, blad(topId), onder(bladen, blad(topId)), grens) : [];
  // De UC per onderdeel zoals hij in de eindstand is.
  for (const r of regels.values()) {
    if (r.status === "vervalt" || r.status === "geen") continue;
    const bij = new Set([r.id, ...eigenDelen(blad(r.id)).map((d) => d.id)]);
    const eind = alle.filter((t) => bij.has(t.id) && t.voldoet);
    if (eind.length) r.uc = hoogste(eind);
  }
  const wijzigingen: Record<string, Record<string, string>> = {};
  for (const [id, pl] of plekken) {
    if (regels.get(id)?.status !== "gekozen") continue;
    for (const p of pl) (wijzigingen[p.id] ??= {})[p.veld] = blad(p.id).waarden[p.veld];
  }
  return {
    regels: kies.flatMap((id) => (regels.has(id) ? [regels.get(id)!] : [])),
    wijzigingen,
    open: alle.filter((t) => !t.voldoet).map(({ id, naam, uc }) => ({ id, naam, uc })),
    uc: hoogste(alle),
    afgebroken: stop(),
  };
}
