/**
 * Open Geotechniek Studio, live in CalcSheet: een rekenblad leest een berekening uit de
 * Geotechniek Studio die open staat, met `@kern naam = studio_get_calculation`
 * (src-tauri/src/geo_studio.rs start de live server van die app en geeft de vraag door).
 *
 * Alleen lezen (`GEO_TOOLS` in de rekenkern). Het antwoord is een momentopname: het
 * wordt bij het blad bewaard, en *Opnieuw ophalen* in het blad haalt de stand van nu.
 *
 * Welke berekening: het veld `id` van het blok is het id uit Geotechniek Studio, de naam
 * van de berekening daar, of `actief`: de berekening die daar open staat als dat een
 * paaldraagvermogen is, en anders het paaldraagvermogen dat het laatst gewijzigd is.
 *
 * Voor een funderingsadvies (`studio_get_foundation_advice`) is `actief` het advies: dat open staat,
 * of het laatst gewijzigde. Is er geen advies, dan het paaldraagvermogen, zoals hierboven.
 *
 * Een sondering (`studio_get_cpt`) komt in het kort: lagen en stappen (`sonderingInHetKort`).
 *
 * Buiten de desktop-app is er geen Geotechniek Studio: dan gooit een aanroep een `FemFout`.
 */
import { FemFout } from "./femStudio.ts";
import { paalOpties, type PaalGrond } from "./paalOpties.ts";
import type { Cpt, PileInput } from "./paalkern/kern.gen.mjs";

/** De module van Geotechniek Studio waar `actief` naar zoekt. */
export const PAALMODULE = "pile-bearing-capacity";
/** De module van het funderingsadvies: de paalberekeningen en sonderingen van een project samen. */
export const ADVIESMODULE = "foundation-advice";

/** Een lijst langer dan dit gaat niet mee in het antwoord: krommen en profielen horen in Geotechniek Studio. */
export const MAX_LIJST = 40;
/** Voor een funderingsadvies: een keuze per paaltype, maat en puntniveau. Daarboven is het antwoord een fout, geen kale lijst. */
export const MAX_KEUZES = 400;

export interface GeoBerekening {
  id: string;
  name?: string;
  moduleId?: string;
  updatedAt?: string;
}
export interface GeoStand {
  activeCalculationId?: string | null;
  calculations?: GeoBerekening[];
}

/**
 * Het id van de berekening die het blad bedoelt, of de reden waarom die er niet is.
 * `vraag`: een id, een naam, of `actief` (ook leeg). `modules`: waar `actief` naar zoekt, de eerste die er is.
 * Puur: de controles laden dit in Node.
 */
export function kiesBerekening(stand: GeoStand, vraag: string, modules: readonly string[] = [PAALMODULE]): { id: string } | { fout: string } {
  const lijst = stand.calculations ?? [];
  const kaal = vraag.trim();
  if (kaal === "" || kaal.toLowerCase() === "actief" || kaal.toLowerCase() === "active") {
    const module = modules.find((m) => lijst.some((c) => c.moduleId === m));
    const palen = lijst.filter((c) => c.moduleId === module);
    const open = palen.find((c) => c.id === stand.activeCalculationId);
    if (open) return { id: open.id };
    if (palen.length === 0) return { fout: "In Open Geotechniek Studio staat geen berekening van het paaldraagvermogen open." };
    return { id: [...palen].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))[0].id };
  }
  const opId = lijst.find((c) => c.id === kaal);
  if (opId) return { id: opId.id };
  const opNaam = lijst.filter((c) => (c.name ?? "").trim().toLowerCase() === kaal.toLowerCase());
  if (opNaam.length === 1) return { id: opNaam[0].id };
  if (opNaam.length > 1) return { fout: `In Open Geotechniek Studio heten ${opNaam.length} berekeningen "${kaal}": geef het id.` };
  const namen = lijst.map((c) => c.name).filter(Boolean).join(", ");
  return { fout: `Open Geotechniek Studio heeft geen berekening "${kaal}"${namen ? `; wel: ${namen}` : ""}.` };
}

/** Het antwoord zonder de lange lijsten (de sondeerkromme, de last-zakkingslijn): het blad rekent met de getallen. */
export function zonderLangeLijsten(x: unknown, max = MAX_LIJST): unknown {
  if (Array.isArray(x)) return x.length > max ? undefined : x.map((v) => zonderLangeLijsten(v, max)).filter((v) => v !== undefined);
  if (x && typeof x === "object") {
    const uit: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) {
      const w = zonderLangeLijsten(v, max);
      if (w !== undefined) uit[k] = w;
    }
    return uit;
  }
  return x;
}

/** Zoveel stappen en lagen van een sondering gaan hoogstens mee naar het blad. */
export const MAX_STAPPEN = 60;
export const MAX_LAGEN = 12;

/** De grondsoorten van het blad: 1 zand, 2 klei, 3 veen, 4 leem. */
export type Grondsoort = 1 | 2 | 3 | 4;

export interface SonderingKort {
  id: string;
  name: string;
  groundLevelNap: number | null;
  layerCount: number;
  /** Van boven naar beneden; `soil`: zie Grondsoort. */
  layers: { topNap: number; bottomNap: number; soil: Grondsoort; qc: number }[];
  pointCount: number;
  points: { nap: number; qc: number }[];
}

/**
 * De grondsoort bij een conusweerstand (MPa) en een wrijvingsgetal (%): de grenzen van
 * Robertson zoals Geotechniek Studio ze gebruikt, samengevat tot vier soorten. Zonder
 * wrijvingsgetal: zand vanaf 5 MPa, anders klei.
 */
export function grondsoort(qc: number, rf: number | undefined): Grondsoort {
  if (rf === undefined || !Number.isFinite(rf) || rf < 0) return qc > 5 ? 1 : 2;
  if (qc > 25) return 1;
  if (qc > 10) return rf < 3 ? 1 : 2;
  if (qc > 5) return rf < 2 ? 1 : rf < 4 ? 4 : 2;
  if (qc > 2) return rf < 1 ? 1 : rf < 2.5 ? 4 : rf < 5 ? 2 : 3;
  if (qc > 0.5) return rf < 1 ? 4 : rf < 3 ? 2 : 3;
  return rf < 2 ? 2 : rf < 5 ? 3 : 2;
}

/**
 * Een sondering in lagen en stappen voor het beeld in een blad: gemiddelden per stap van
 * minstens 0,25 m, en opeenvolgende stappen met dezelfde grondsoort samen als laag. Een laag
 * dunner dan een halve meter gaat op in de laag erboven. Alleen om te tonen: de paal rekent in
 * Geotechniek Studio met de hele sondering.
 */
export function sonderingInHetKort(cpt: unknown): SonderingKort {
  const c = (cpt ?? {}) as { id?: string; metadata?: { ground_level_nap?: number; source_file?: string }; position?: { z_nap?: number }; points?: { depth?: number; depth_nap?: number; qc?: number; rf?: number }[] };
  const maaiveld = c.metadata?.ground_level_nap ?? c.position?.z_nap ?? null;
  const punten = (c.points ?? [])
    .map((p) => ({ z: typeof p.depth_nap === "number" ? p.depth_nap : typeof p.depth === "number" && maaiveld !== null ? maaiveld - p.depth : NaN, qc: p.qc ?? NaN, rf: p.rf }))
    .filter((p) => Number.isFinite(p.z) && Number.isFinite(p.qc) && p.qc >= 0)
    .sort((a, b) => b.z - a.z);
  const naam = c.metadata?.source_file?.replace(/^.*[\\/]/, "").replace(/\.[^.]*$/, "") || c.id || "";
  const uit: SonderingKort = { id: c.id ?? "", name: naam, groundLevelNap: maaiveld, layerCount: 0, layers: [], pointCount: 0, points: [] };
  if (punten.length < 2) return uit;
  const top = punten[0].z;
  const diep = top - punten[punten.length - 1].z;
  if (!(diep > 0)) return uit;
  const stap = Math.max(0.25, diep / MAX_STAPPEN);
  const vakken = new Map<number, { qc: number; rf: number; n: number; nrf: number }>();
  for (const p of punten) {
    const k = Math.min(Math.ceil(diep / stap - 1e-9) - 1, Math.floor((top - p.z) / stap));
    const v = vakken.get(k) ?? { qc: 0, rf: 0, n: 0, nrf: 0 };
    v.qc += p.qc;
    v.n++;
    if (typeof p.rf === "number" && Number.isFinite(p.rf)) { v.rf += p.rf; v.nrf++; }
    vakken.set(k, v);
  }
  const rond = (x: number) => Math.round(x * 100) / 100;
  const stappen = [...vakken].sort((a, b) => a[0] - b[0]).map(([k, v]) => {
    const qc = v.qc / v.n;
    return { boven: top - k * stap, onder: Math.max(top - (k + 1) * stap, top - diep), qc, soort: grondsoort(qc, v.nrf ? v.rf / v.nrf : undefined) };
  });
  uit.points = stappen.map((s) => ({ nap: rond((s.boven + s.onder) / 2), qc: rond(s.qc) }));
  uit.pointCount = uit.points.length;
  let lagen: { boven: number; onder: number; som: number; soort: Grondsoort }[] = [];
  const voegSamen = (l: typeof lagen) => l.reduce<typeof lagen>((r, x) => {
    const v = r[r.length - 1];
    if (v && v.soort === x.soort) { v.onder = x.onder; v.som += x.som; } else r.push({ ...x });
    return r;
  }, []);
  lagen = voegSamen(stappen.map((s) => ({ boven: s.boven, onder: s.onder, som: s.qc * (s.boven - s.onder), soort: s.soort })));
  // De dunste laag gaat op in haar buur, tot alles dik genoeg is en er niet te veel lagen zijn.
  while (lagen.length > 1) {
    let i = 0;
    lagen.forEach((l, j) => { if (l.boven - l.onder < lagen[i].boven - lagen[i].onder) i = j; });
    if (lagen[i].boven - lagen[i].onder >= 0.5 && lagen.length <= MAX_LAGEN) break;
    lagen[i].soort = lagen[i > 0 ? i - 1 : 1].soort;
    lagen = voegSamen(lagen);
  }
  uit.layers = lagen.map((l) => ({ topNap: rond(l.boven), bottomNap: rond(l.onder), soil: l.soort, qc: rond(l.som / (l.boven - l.onder)) }));
  uit.layerCount = uit.layers.length;
  return uit;
}

function inDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function roep(tool: string, argumenten: unknown): Promise<unknown> {
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    return await invoke<unknown>("geo_studio_aanroep", { tool, argumenten });
  } catch (e) {
    const fout = e as { melding?: unknown } | string;
    throw new FemFout(typeof fout === "string" ? fout : typeof fout?.melding === "string" ? fout.melding : String(e));
  }
}

/** Eén leesvraag aan de Geotechniek Studio die open staat. Zoekt eerst de berekening op als het blok een naam of `actief` geeft. */
export async function geoStudioAanroep(tool: string, argumenten: unknown): Promise<unknown> {
  if (!inDesktop()) throw new FemFout("no desktop app", undefined, "geenDesktop");
  let args = (argumenten ?? {}) as Record<string, unknown>;
  if (tool === "studio_get_cpt") {
    const id = typeof args.id === "string" ? args.id.trim() : "";
    if (!id) throw new FemFout("De paalberekening in Open Geotechniek Studio noemt geen sondering.");
    return sonderingInHetKort(await roep(tool, { id }));
  }
  const advies = tool === "studio_get_foundation_advice";
  if (tool !== "studio_get_state" && typeof args.id === "string") {
    const stand = (await roep("studio_get_state", {})) as GeoStand;
    const keuze = kiesBerekening(stand, args.id, advies ? [ADVIESMODULE, PAALMODULE] : [PAALMODULE]);
    if ("fout" in keuze) throw new FemFout(keuze.fout);
    args = { ...args, id: keuze.id };
  }
  const antwoord = await roep(tool, args);
  if (!advies) return zonderLangeLijsten(antwoord);
  const keuzes = (antwoord as { options?: unknown } | null)?.options;
  if (Array.isArray(keuzes) && keuzes.length > MAX_KEUZES) {
    throw new FemFout(`Het funderingsadvies geeft ${keuzes.length} paalkeuzes; een blad rekent met hoogstens ${MAX_KEUZES}. Kies in Open Geotechniek Studio minder maten of niveaus.`);
  }
  return zonderLangeLijsten(antwoord, MAX_KEUZES);
}

/**
 * De sonderingen en de grond van de paalberekening die in Geotechniek Studio open staat: de invoer
 * van die berekening, en de sonderingen van haar draagvermogentabel (anders haar eigen sondering).
 */
async function grondUitStudio(vraag: string): Promise<PaalGrond> {
  const stand = (await roep("studio_get_state", {})) as GeoStand;
  const keuze = kiesBerekening(stand, vraag);
  if ("fout" in keuze) throw new FemFout(keuze.fout);
  const b = (await roep("studio_get_calculation", { id: keuze.id })) as { name?: string; instance?: { name?: string; input?: PileInput } };
  const basis = b.instance?.input;
  if (!basis) throw new FemFout("De paalberekening in Open Geotechniek Studio heeft geen invoer.");
  const ids = basis.capacityTable?.cptIds?.length ? basis.capacityTable.cptIds : basis.cptId ? [basis.cptId] : [];
  const sonderingen: Cpt[] = [];
  for (const id of ids) sonderingen.push((await roep("studio_get_cpt", { id })) as Cpt);
  return { naam: b.instance?.name ?? b.name ?? keuze.id, sonderingen, basis };
}

/**
 * Paalkeuzes met de paalkern in CalcSheet (paalOpties.ts). Uit ingevulde lagen rekent dat overal;
 * met `source = "studio"` komen de sonderingen en de grond uit de Geotechniek Studio die open staat.
 */
export async function paalKernAanroep(_tool: string, argumenten: unknown): Promise<unknown> {
  const args = (argumenten ?? {}) as Record<string, unknown>;
  if (args.source !== "studio") return paalOpties(args);
  if (!inDesktop()) throw new FemFout("no desktop app", undefined, "geenDesktop");
  return paalOpties(args, await grondUitStudio(typeof args.id === "string" ? args.id : ""));
}
