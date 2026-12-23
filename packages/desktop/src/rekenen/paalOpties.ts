/**
 * Paalkeuzes rekenen met de paalkern van Open Geotechniek Studio, in CalcSheet zelf
 * (docs/geotechniek.md). Een blad vraagt ze met `@kern naam = pile_options`: voor een
 * paaltype elke maat op elk puntniveau, met het netto draagvermogen volgens NEN 9997-1.
 *
 * De rekenregels staan niet hier maar in `paalkern/kern.gen.mjs`, gebouwd uit die app
 * (scripts/bouw-paalkern.mjs). Hier alleen de invoer: de sondering, de grondlagen, de
 * niveaus en welke keuzes overblijven.
 *
 * Bij meer sonderingen telt per keuze het laagste draagvermogen; ξ is die van één
 * sondering (1,39), zoals de kern rekent. Zuiver: de controles laden dit in Node.
 */
import { FemFout } from "./femStudio.ts";
import { computePile, DEFAULT_SIZES, getPileType, PAALKERN_COMMIT, SOIL_DEFAULTS, TIMBER_TOE_MM, type Cpt, type PileInput, type SoilKind, type SoilLayer } from "./paalkern/kern.gen.mjs";

export interface PaalOptie {
  pileTypeId: string;
  sizeMm: number;
  headNap: number;
  toeNap: number;
  lengthM: number;
  /** R_c;net;d, kN: na aftrek van de negatieve kleef. */
  rcNetD: number;
  rcD: number;
  fnkD: number;
  /** Wat de paal als staaf op de kop draagt, na aftrek van de negatieve kleef; alleen staal en hout, anders 0. */
  shaftRdKn: number;
  governingCptId: string;
}

export interface PaalOptiesUit {
  source: string;
  kernel: string;
  cptIds: string[];
  waterNap: number;
  count: number;
  options: PaalOptie[];
  /** Waarom er niets of minder uitkomt. */
  message: string;
}

/** De grondsoorten van het blad: 1 zand, 2 klei, 3 veen, 4 leem. Leem rekent als klei. */
export interface Laag { topNap: number; bottomNap: number; soil: number; qc?: number }

/** Hoogstens zoveel niveaus per maat. */
const MAX_NIVEAUS = 24;
/** Opzetters voor een houten paal, rond, mm: de kleinste die minstens zo breed is als het hout. */
const OPZETTERS = [180, 220, 250, 280, 320];

const rond = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const getal = (w: unknown): number | undefined => (typeof w === "number" && Number.isFinite(w) ? w : undefined);
const lijst = (w: unknown): number[] => (Array.isArray(w) ? w.flat() : w === undefined ? [] : [w]).map(Number).filter(Number.isFinite);

/** De lagen als grondprofiel van de kern, gesplitst op de grondwaterstand. */
export function grondprofiel(lagen: readonly Laag[], waterNap: number): SoilLayer[] {
  const uit: SoilLayer[] = [];
  for (const l of lagen) {
    if (!(l.topNap > l.bottomNap)) continue;
    for (const [boven, onder, nat] of [[l.topNap, Math.max(l.bottomNap, waterNap), false], [Math.min(l.topNap, waterNap), l.bottomNap, true]] as const) {
      if (!(boven > onder)) continue;
      const kind: SoilKind = l.soil === 1 ? (nat ? "sand-wet" : "sand-dry") : l.soil === 3 ? "peat" : "clay";
      const s = SOIL_DEFAULTS[kind];
      uit.push({ kind, startNap: boven, endNap: onder, gammaK: s.gammaK, gammaW: nat ? 10 : 0, phi: s.phi });
    }
  }
  return uit;
}

/** Een sondering uit lagen met elk één conusweerstand: een punt per 0,1 m. */
export function sonderingUitLagen(lagen: readonly Laag[], id: string): Cpt {
  const top = lagen[0].topNap;
  const bodem = lagen[lagen.length - 1].bottomNap;
  const n = Math.round((top - bodem) / 0.1);
  return {
    id,
    metadata: { source_file: id, ground_level_nap: top },
    points: Array.from({ length: n + 1 }, (_, i) => {
      const nap = rond(top - i * 0.1, 3);
      const l = lagen.find((x) => nap <= x.topNap && nap > x.bottomNap) ?? lagen[lagen.length - 1];
      return { depth: rond(i * 0.1, 3), depth_nap: nap, qc: l.qc ?? 0 };
    }),
  };
}

/**
 * Tot waar de grond aan de paal hangt: de bovenkant van het zandpakket waar de punt in staat.
 * Staat de punt niet in zand, dan de punt zelf: daar is geen draagkrachtige laag.
 */
export function onderkantNegatieveKleef(profiel: readonly SoilLayer[], punt: number): number {
  let i = profiel.findIndex((l) => punt < l.startNap && punt >= l.endNap);
  if (i < 0 || !profiel[i].kind.startsWith("sand")) return punt;
  while (i > 0 && profiel[i - 1].kind.startsWith("sand")) i--;
  return profiel[i].startNap;
}

/** De puntniveaus als het blad er geen geeft: elke stap in zand, met 4·D sondering eronder. */
function niveausVoor(profiel: readonly SoilLayer[], bodem: number, kop: number, maatMm: number, stap: number): number[] {
  const uit: number[] = [];
  const diepst = bodem + (4 * maatMm) / 1000;
  for (let z = Math.floor((kop - 2) / stap) * stap; z >= diepst - 1e-9; z -= stap) {
    const nap = rond(z, 3);
    const l = profiel.find((x) => nap < x.startNap && nap >= x.endNap);
    if (l?.kind.startsWith("sand") && profiel.some((x) => x.endNap >= nap && !x.kind.startsWith("sand"))) uit.push(nap);
  }
  // Zonder slappe laag is er geen begin van een draagkrachtig pakket: dan elk niveau in zand.
  if (!uit.length && profiel.every((x) => x.kind.startsWith("sand"))) for (let z = Math.floor((kop - 2) / stap) * stap; z >= diepst - 1e-9; z -= stap) uit.push(rond(z, 3));
  if (uit.length <= MAX_NIVEAUS) return uit;
  const f = (uit.length - 1) / (MAX_NIVEAUS - 1);
  return Array.from({ length: MAX_NIVEAUS }, (_, i) => uit[Math.round(i * f)]);
}

export interface PaalGrond {
  naam: string;
  sonderingen: Cpt[];
  /** De invoer van de paalberekening waar het uit komt; ontbreekt bij ingevulde lagen. */
  basis?: PileInput;
}

export function paalOpties(argumenten: Record<string, unknown>, grond?: PaalGrond): PaalOptiesUit {
  const typeId = String(argumenten.pileTypeId ?? "");
  const type = getPileType(typeId);
  if (!type) throw new FemFout(`Het paaltype "${typeId}" staat niet in de paalkern.`);
  if (type.factorsMissing) throw new FemFout(`Het paaltype "${type.name}" heeft geen factoren in tabel 7.c van NEN 9997-1.`);
  const kop = getal(argumenten.headNap) ?? grond?.basis?.pileTopNap;
  if (kop === undefined) throw new FemFout("De paalkop (headNap) ontbreekt.");
  const water = getal(argumenten.waterNap) ?? grond?.basis?.waterNap ?? kop;

  let profiel: SoilLayer[];
  let sonderingen: Cpt[];
  let naam: string;
  if (grond) {
    sonderingen = grond.sonderingen;
    profiel = grond.basis?.soilProfile ?? [];
    naam = grond.naam;
  } else {
    const l = (argumenten.layers ?? {}) as Record<string, unknown>;
    const boven = lijst(l.topNap);
    const onder = lijst(l.bottomNap);
    const soort = lijst(l.soil);
    const qc = lijst(l.qc);
    const lagen = boven.map((topNap, i) => ({ topNap, bottomNap: onder[i], soil: soort[i], qc: qc[i] })).filter((x) => x.topNap > x.bottomNap);
    if (!lagen.length) throw new FemFout("De grondlagen ontbreken, of een laag eindigt boven zijn bovenkant.");
    naam = "layers";
    sonderingen = [sonderingUitLagen(lagen, "ingevulde lagen")];
    profiel = grondprofiel(lagen, water);
  }
  const uit: PaalOptiesUit = { source: naam, kernel: PAALKERN_COMMIT.slice(0, 8), cptIds: sonderingen.map((c) => c.id), waterNap: water, count: 0, options: [], message: "" };
  if (!sonderingen.length) return { ...uit, message: "Er is geen sondering." };

  const maten = lijst(argumenten.sizesMm);
  const stap = Math.max(0.1, getal(argumenten.stepM) ?? 0.5);
  const kleef = argumenten.negativeFriction !== false && argumenten.negativeFriction !== 0;
  const kleefNap = getal(argumenten.negativeFrictionNap) ?? grond?.basis?.negKleefBottomNap;
  const bodem = Math.max(...sonderingen.map((c) => {
    const p = c.points[c.points.length - 1];
    return p?.depth_nap ?? (c.metadata.ground_level_nap ?? 0) - (p?.depth ?? 0);
  }));
  const opzetter = type.material === "wood" && argumenten.concreteHead !== false && argumenten.concreteHead !== 0;
  let reden = "";

  for (const maat of maten.length ? maten : DEFAULT_SIZES[typeId] ?? []) {
    const gevraagd = lijst(argumenten.toeNaps);
    // De grondopbouw van een berekening stopt vaak boven het zand: dan gelden de niveaus uit haar draagvermogentabel.
    const uitTabel = (grond?.basis?.capacityTable?.toeNaps ?? []).filter((z) => z >= bodem + (4 * maat) / 1000 - 1e-9);
    const niveaus = (gevraagd.length ? gevraagd : uitTabel.length ? uitTabel : niveausVoor(profiel, bodem, kop, maat, stap)).filter((z) => z < kop - 1).sort((a, b) => b - a);
    let hoogste = 0;
    for (const punt of niveaus) {
      const onderKleef = kleef ? Math.min(kop, Math.max(punt, kleefNap ?? onderkantNegatieveKleef(profiel, punt))) : kop;
      // Zonder negatieve kleef draagt de schacht pas vanaf het zand: slappe lagen tellen niet mee.
      const eigenSchacht = grond?.basis?.posKleefTopNap;
      const bovenSchacht = eigenSchacht === undefined && kleef ? undefined : Math.min(kop, Math.max(punt, eigenSchacht ?? onderkantNegatieveKleef(profiel, punt)));
      // Hout blijft onder de grondwaterstand: de las een halve meter eronder, minstens 1 m opzetter.
      const las = Math.min(water - 0.5, kop - 1);
      if (opzetter && las <= punt + 1) continue;
      const teen = Math.min(getal(argumenten.toeDiameterMm) ?? TIMBER_TOE_MM, maat);
      const invoer: PileInput = {
        cptId: null, pileTypeId: typeId, diameterMm: maat, wallThicknessMm: getal(argumenten.wallThicknessMm) ?? 8,
        pileTopNap: kop, pileToeNap: punt, waterNap: water, excavationNap: grond?.basis?.excavationNap ?? kop,
        nEd: 0, nEk: 0, gammaM: grond?.basis?.gammaM ?? 1.2, gammaFnk: grond?.basis?.gammaFnk ?? 1, ksMinFactor: grond?.basis?.ksMinFactor ?? 0.25,
        negKleefBottomNap: onderKleef, ...(bovenSchacht === undefined ? {} : { posKleefTopNap: bovenSchacht }), soilProfile: profiel,
        // De stijfheid telt alleen voor de zakking, en die vraagt het blad hier niet.
        ...(type.requiresEA ? { axialStiffnessKn: (20000 * Math.PI * maat * maat) / 4000 } : {}),
        ...(type.material === "wood" ? { timberTaper: { toeDiameterMm: teen, lengthM: rond((opzetter ? las : kop) - punt, 3) } } : {}),
        ...(opzetter ? { concreteExtension: { jointNap: las, sizeMm: Math.max(maat, getal(argumenten.headSizeMm) ?? OPZETTERS.find((d) => d >= maat) ?? maat), isCircular: true } } : {}),
        ...(type.material === "steel" || type.material === "wood" ? { strengthCheck: { enabled: true, steelGrade: String(argumenten.steelGrade ?? "S235"), timberClass: String(argumenten.timberClass ?? "C18") } } : {}),
      };
      let laagste: PaalOptie | null = null;
      for (const c of sonderingen) {
        const r = computePile({ ...invoer, cptId: c.id }, c);
        if (!r.ok) { reden ||= r.error ?? ""; laagste = null; break; }
        const rij = r.strength?.rows.find((x) => x.id === "steelAxial" || x.id === "timberAxial");
        // Hout toetst op spanning (MPa): maal de doorsnede is het een kracht. Staal geeft de kracht zelf.
        const vlak = rij?.id === "timberAxial" ? (rij.steps?.find((x) => x.s === "A")?.v ?? 0) / 1000 : 1;
        const optie: PaalOptie = {
          pileTypeId: typeId, sizeMm: maat, headNap: rond(kop, 3), toeNap: punt, lengthM: rond(kop - punt, 3),
          rcNetD: rond(r.summary.rcNetD, 1), rcD: rond(r.summary.rcD, 1), fnkD: rond(r.negKleef.fnkD, 1),
          shaftRdKn: rij?.resistance ? rond(rij.resistance.v * vlak - r.negKleef.fnkD, 1) : 0,
          governingCptId: c.id,
        };
        if (!laagste || optie.rcNetD < laagste.rcNetD) laagste = optie;
      }
      // Een diepere paal die niet meer draagt dan een kortere, is geen keuze; een opgegeven niveau wel.
      if (laagste && (gevraagd.length || laagste.rcNetD > hoogste)) {
        hoogste = Math.max(hoogste, laagste.rcNetD);
        uit.options.push(laagste);
      }
    }
  }
  uit.count = uit.options.length;
  if (!uit.count) uit.message = reden || "Geen puntniveau in een zandlaag met genoeg sondering eronder.";
  return uit;
}
