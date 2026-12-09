/**
 * Een energieblad: de BENG-berekening volgens NTA 8800 (maandmethode) van een gebouw, met
 * zones, vlakken, ramen, koudebruggen, installaties en hernieuwbare opwekking. Het model en
 * de rekenkern komen uit het werkruimtepakket `@openaec/energie`; hier staan het blad, het
 * lezen en schrijven van het model, en het voorstel voor rekenzones uit een
 * oppervlakteberekening van hetzelfde project.
 *
 * Een energieblad is een gewoon exemplaar (store/projectStore.ts) met `templateId`
 * ENERGIE_BLAD, een lege `source` en geen invoer; het model staat in `energie`. In het
 * projectbestand staat het zoals de rekenkern het opslaat (`serializeProject`: versie,
 * soort en model), zodat een ouder model bij het lezen wordt bijgewerkt.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import {
  calculateBENGMonthly,
  calculateEnergyLabel,
  deserializeProject,
  serializeProject,
  type EnergyLabelResult,
  type IBENGResultMonthly,
  type IProject,
  type IZone,
} from "@openaec/energie";
import type { OppervlakteDocument, Ruimte, RuimteCategorie } from "../requirements/typen.ts";

export const ENERGIE_BLAD = "energie";

/** De soort in een bestand van de losse energie-app (`serializeProject`). */
const BESTANDSSOORT = "open-energy-studio";

/** De hoogte van een ruimte zonder opgegeven hoogte, als de gebruiker niets anders kiest. */
export const STANDAARD_HOOGTE_M = 2.6;

export function isEnergieBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === ENERGIE_BLAD;
}

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

/** Een nieuw, leeg energiemodel: een woning, nog zonder zones en installaties. */
export function leegEnergieModel(naam = ""): IProject {
  return {
    id: nieuwId(),
    name: naam,
    description: "",
    buildingFunction: "residential_detached",
    address: "",
    city: "",
    zones: [],
    heatingSystems: [],
    ventilationSystems: [],
    coolingSystems: [],
    hotWaterSystems: [],
    solarPV: [],
    solarThermal: [],
    constructions: [],
  };
}

function nieuwId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Het model zoals het in het projectbestand komt: versie, soort en model. */
export function energieVoorBestand(project: IProject): Record<string, unknown> {
  return JSON.parse(serializeProject(project)) as Record<string, unknown>;
}

/**
 * Het model uit een object: de vorm van `energieVoorBestand` (versie, soort en model), de
 * vorm met `meta` en `project` van de voorbeeldbestanden, of het model zelf. Ontbrekende
 * lijsten worden leeg; de rest gaat door de lezer van de rekenkern, die oude versies
 * bijwerkt en standaarden invult. Gooit een fout als het geen energiemodel is.
 */
export function energieModelUit(x: unknown): IProject {
  const d = obj(x);
  if (!d) throw new Error("Not an energy model: expected a JSON object.");
  let versie = "1.3";
  let soort: unknown = BESTANDSSOORT;
  let model: Record<string, unknown> | null = d;
  if (d.type !== undefined || obj(d.project)) {
    const meta = obj(d.meta);
    versie = typeof d.version === "string" ? d.version : typeof meta?.version === "string" ? meta.version : "1.0";
    soort = d.type ?? BESTANDSSOORT;
    model = obj(d.project);
  }
  if (!model || (model === d && !Array.isArray(d.zones) && typeof d.buildingFunction !== "string")) throw new Error("Not an energy model: the project is missing.");
  return deserializeProject(JSON.stringify({ version: versie, type: soort, project: aangevuld(model) }));
}

/** Het model uit een tekst van de losse energie-app (`.oes` of `.oes.json`); gooit een fout als het geen energiemodel is. */
export function leesEnergieBestand(tekst: string): IProject {
  return energieModelUit(JSON.parse(tekst));
}

/**
 * Het model uit het projectbestand of de opgeslagen staat van de app. Onleesbaar wordt een
 * leeg model, zoals bij de andere bladen.
 */
export function leesEnergieModel(x: unknown): IProject {
  try {
    return energieModelUit(x);
  } catch {
    return leegEnergieModel();
  }
}

/** Lijsten en teksten die in een heel oud of half model kunnen ontbreken. */
function aangevuld(p: Record<string, unknown>): Record<string, unknown> {
  const lijst = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.map((e) => obj(e) ?? {}) : []);
  const tekst = (x: unknown) => (typeof x === "string" ? x : "");
  return {
    ...p,
    id: typeof p.id === "string" && p.id ? p.id : nieuwId(),
    name: tekst(p.name),
    description: tekst(p.description),
    address: tekst(p.address),
    city: tekst(p.city),
    zones: lijst(p.zones).map((z) => ({
      ...z,
      surfaces: lijst(z.surfaces).map((s) => ({ ...s, windows: lijst(s.windows) })),
      thermalBridges: lijst(z.thermalBridges),
      airTightness: obj(z.airTightness) ?? { qv10: 0.4 },
    })),
    heatingSystems: lijst(p.heatingSystems),
    ventilationSystems: lijst(p.ventilationSystems),
    coolingSystems: lijst(p.coolingSystems),
    hotWaterSystems: lijst(p.hotWaterSystems),
    solarPV: lijst(p.solarPV),
    solarThermal: lijst(p.solarThermal),
    constructions: lijst(p.constructions),
  };
}

/** De BENG-uitkomst van een model; null als het model niet te berekenen is. */
export function berekenEnergie(project: IProject): IBENGResultMonthly | null {
  try {
    return calculateBENGMonthly(project);
  } catch {
    return null;
  }
}

/** Het energielabel bij een uitkomst; null zonder uitkomst of zonder label voor deze functie. */
export function energieLabel(project: IProject, uitkomst: IBENGResultMonthly | null): EnergyLabelResult | null {
  if (!uitkomst) return null;
  try {
    return calculateEnergyLabel(uitkomst.beng2, project.buildingFunction) ?? null;
  } catch {
    return null;
  }
}

// ── Zones uit de oppervlakteberekening ─────────────────────────────────────

/** Ruimten die niet binnen de thermische schil liggen en dus niet in een zone horen. */
const BUITEN: readonly RuimteCategorie[] = ["buitenruimte", "externe_berging"];
/** Ruimten die wel binnen liggen maar niet meetellen voor de gebruiksoppervlakte. */
const GEEN_GO: readonly RuimteCategorie[] = ["schacht", "liftschacht", "vide"];

/** Een voorgestelde rekenzone: één per object en gebruiksfunctie. */
export interface ZoneVoorstel {
  naam: string;
  object: string;
  functie: string;
  /** Gebruiksoppervlakte A_g, m². */
  floorArea: number;
  /** Som van oppervlakte × hoogte van de ruimten, m³. */
  volume: number;
  /** De gemiddelde hoogte, gewogen naar oppervlakte, m. */
  height: number;
  ruimten: number;
  /** Ruimten zonder hoogte, gerekend met de standaardhoogte. */
  zonderHoogte: number;
  /** Het id van een zone met dezelfde naam in het model, of null. */
  bestaand: string | null;
}

export interface ZonesUitOppervlakte {
  voorstellen: ZoneVoorstel[];
  /** Het aantal ruimten zonder hoogte, in alle voorstellen samen. */
  zonderHoogte: number;
  standaardHoogteM: number;
}

const rond = (x: number) => Math.round(x * 100) / 100;

/** De naam van de zone van een object en functie. */
export function zoneNaam(object: string, functie: string): string {
  const f = functie.trim() || "zonder gebruiksfunctie";
  return object.trim() ? `${object.trim()} · ${f}` : f;
}

/**
 * Een voorstel voor rekenzones uit een oppervlakteberekening: per object en gebruiksfunctie
 * één zone met de gebruiksoppervlakte en het volume (oppervlakte × hoogte). `go` is de
 * gebruiksoppervlakte per ruimte zoals de rekenkern van de oppervlakteberekening die
 * geeft; zonder die lijst telt de vloer min het lage deel, zonder schachten en vides.
 * Buitenruimte en externe berging liggen buiten de schil en tellen niet mee.
 */
export function zonesUitOppervlakte(
  doc: OppervlakteDocument,
  project: IProject,
  opties: { go?: Map<string, number>; standaardHoogteM?: number } = {},
): ZonesUitOppervlakte {
  const standaard = opties.standaardHoogteM && opties.standaardHoogteM > 0 ? opties.standaardHoogteM : STANDAARD_HOOGTE_M;
  const groepen = new Map<string, { object: string; functie: string; ruimten: Ruimte[] }>();
  for (const r of doc.ruimten) {
    if (r.vervallen || BUITEN.includes(r.categorie)) continue;
    const sleutel = `${r.object.trim()}\u0000${r.functie.trim()}`;
    const g = groepen.get(sleutel) ?? { object: r.object.trim(), functie: r.functie.trim(), ruimten: [] };
    g.ruimten.push(r);
    groepen.set(sleutel, g);
  }
  let zonderHoogte = 0;
  const voorstellen: ZoneVoorstel[] = [];
  for (const g of groepen.values()) {
    let go = 0;
    let volume = 0;
    let vloer = 0;
    let zonder = 0;
    for (const r of g.ruimten) {
      const m2 = Math.max(0, r.oppervlakteM2 || 0);
      const hoogte = typeof r.hoogteM === "number" && r.hoogteM > 0 ? r.hoogteM : null;
      if (hoogte === null) zonder++;
      volume += m2 * (hoogte ?? standaard);
      vloer += m2;
      go += opties.go?.get(r.id) ?? (GEEN_GO.includes(r.categorie) ? 0 : Math.max(0, m2 - Math.max(0, r.laagM2 || 0)));
    }
    zonderHoogte += zonder;
    const naam = zoneNaam(g.object, g.functie);
    voorstellen.push({
      naam,
      object: g.object,
      functie: g.functie,
      floorArea: rond(go),
      volume: rond(volume),
      height: rond(vloer > 0 ? volume / vloer : standaard),
      ruimten: g.ruimten.length,
      zonderHoogte: zonder,
      bestaand: project.zones.find((z) => z.name.trim() === naam)?.id ?? null,
    });
  }
  voorstellen.sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
  return { voorstellen, zonderHoogte, standaardHoogteM: standaard };
}

/**
 * Past een voorstel toe: nieuwe zones komen erbij, een bestaande zone met dezelfde naam
 * wordt alleen bijgewerkt (oppervlakte, volume en hoogte) als zijn naam in `bijwerken`
 * staat. Vlakken, ramen, koudebruggen en alle andere invoer blijven staan.
 */
export function pasZonesToe(project: IProject, voorstellen: ZoneVoorstel[], bijwerken: readonly string[] = []): { project: IProject; toegevoegd: string[]; bijgewerkt: string[]; ongemoeid: string[] } {
  const toegevoegd: string[] = [];
  const bijgewerkt: string[] = [];
  const ongemoeid: string[] = [];
  let zones = project.zones;
  for (const v of voorstellen) {
    const bestaand = zones.find((z) => z.name.trim() === v.naam);
    if (!bestaand) {
      const zone: IZone = { id: nieuwId(), name: v.naam, floorArea: v.floorArea, volume: v.volume, height: v.height, surfaces: [], thermalBridges: [], airTightness: { qv10: 0.4 } };
      zones = [...zones, zone];
      toegevoegd.push(v.naam);
    } else if (bijwerken.includes(v.naam)) {
      zones = zones.map((z) => (z.id === bestaand.id ? { ...z, floorArea: v.floorArea, volume: v.volume, height: v.height } : z));
      bijgewerkt.push(v.naam);
    } else {
      ongemoeid.push(v.naam);
    }
  }
  return { project: zones === project.zones ? project : { ...project, zones }, toegevoegd, bijgewerkt, ongemoeid };
}
