/**
 * De 3D-modellen van een project: IFC-bestanden (`.ifc` of `.ifcx`) die aan het project
 * gekoppeld zijn. Een model is van het project en geldt voor alle rapporten
 * (store/rapporten.ts).
 *
 * Het project bewaart van een model niet de geometrie, maar:
 *   • waar het bestand staat, absoluut en relatief tot het projectbestand, zoals bij een
 *     gekoppeld bestand (store/koppeling.ts);
 *   • wanneer het laatst gelezen is en de hash van die lezing;
 *   • of het in beeld staat;
 *   • de peilen (bouwlagen) en het stramien uit het model: daarmee kan een rapport een plek
 *     aanwijzen, ook als het modelbestand er niet is.
 *
 * De geometrie wordt bij het openen van het scherm Model uit het bestand gelezen
 * (model/modelLader.ts) en staat alleen in het geheugen.
 *
 * Puur en zonder imports van waarde: de controlescripts laden dit bestand in Node.
 */

/** Een bouwlaag met zijn peil in meters. */
export interface ModelPeil {
  naam: string;
  peil: number;
}

/** Een stramienlijn in het horizontale vlak, in meters, in de coördinaten van het model. */
export interface ModelAs {
  naam: string;
  van: [number, number];
  naar: [number, number];
}

export type ModelSoort = "ifc" | "ifcx";

export interface ProjectModel {
  /** `m1`, `m2`, …: vast zolang het model in het project staat. */
  id: string;
  naam: string;
  soort: ModelSoort;
  /** Het absolute pad van het bestand; in de browser alleen de bestandsnaam. */
  pad: string;
  /** Het pad vanaf de map van het projectbestand, met `/`. */
  relatief?: string;
  /** In beeld in het scherm Model. */
  zichtbaar: boolean;
  /** Wanneer het bestand laatst gelezen is (ISO 8601). */
  gelezenOp: string;
  /** Hash van de bytes bij die lezing. */
  hash: string;
  peilen: ModelPeil[];
  stramien: ModelAs[];
}

/** Het id van een nieuw model: het laagste vrije nummer na het hoogste. */
export function nieuweModelId(bezet: readonly string[]): string {
  let hoogste = 0;
  for (const id of bezet) {
    const m = /^m([0-9]+)$/.exec(id);
    if (m) hoogste = Math.max(hoogste, Number(m[1]));
  }
  return `m${hoogste + 1}`;
}

/** Het soort model bij een bestandsnaam; iets anders dan `.ifc` of `.ifcx` is geen model. */
export function modelSoort(pad: string): ModelSoort | undefined {
  const m = /\.(ifcx?)$/i.exec(pad);
  return m ? (m[1].toLowerCase() as ModelSoort) : undefined;
}

const eindig = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const punt = (x: unknown): x is [number, number] => Array.isArray(x) && x.length === 2 && eindig(x[0]) && eindig(x[1]);

function leesPeilen(x: unknown): ModelPeil[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((p: { naam?: unknown; peil?: unknown }) =>
    p && typeof p.naam === "string" && eindig(p.peil) ? [{ naam: p.naam, peil: p.peil }] : []);
}

function leesStramien(x: unknown): ModelAs[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((a: { naam?: unknown; van?: unknown; naar?: unknown }) =>
    a && typeof a.naam === "string" && punt(a.van) && punt(a.naar) ? [{ naam: a.naam, van: [...a.van] as [number, number], naar: [...a.naar] as [number, number] }] : []);
}

/** De modellen uit een bestand of de opgeslagen staat. Wat onbruikbaar is, valt weg. */
export function leesModellen(x: unknown): ProjectModel[] {
  if (!Array.isArray(x)) return [];
  const uit: ProjectModel[] = [];
  for (const ruw of x) {
    if (!ruw || typeof ruw !== "object" || Array.isArray(ruw)) continue;
    const m = ruw as Partial<Record<keyof ProjectModel, unknown>>;
    if (typeof m.id !== "string" || !/^m[0-9]+$/.test(m.id) || uit.some((u) => u.id === m.id)) continue;
    if (typeof m.pad !== "string" || m.pad === "") continue;
    const soort = m.soort === "ifc" || m.soort === "ifcx" ? m.soort : modelSoort(m.pad);
    if (!soort) continue;
    const model: ProjectModel = {
      id: m.id,
      naam: typeof m.naam === "string" && m.naam.trim() ? m.naam : m.pad.split(/[\\/]/).pop()!,
      soort,
      pad: m.pad,
      zichtbaar: m.zichtbaar !== false,
      gelezenOp: typeof m.gelezenOp === "string" ? m.gelezenOp : "",
      hash: typeof m.hash === "string" ? m.hash : "",
      peilen: leesPeilen(m.peilen),
      stramien: leesStramien(m.stramien),
    };
    if (typeof m.relatief === "string" && m.relatief !== "") model.relatief = m.relatief;
    uit.push(model);
  }
  return uit;
}

/** De modellen voor het bestand en de opslag; zonder modellen niets. */
export function modellenVoorOpslag(modellen: readonly ProjectModel[]): ProjectModel[] | undefined {
  return modellen.length ? [...modellen] : undefined;
}
