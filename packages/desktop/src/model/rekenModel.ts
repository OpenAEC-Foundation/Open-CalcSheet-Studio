/**
 * Een parametrisch bouwmodel uit een rekenblad: een `@3d`-blok met een regel `model` (core:
 * drieDModel.ts), klaar voor het scherm Model, met de invoer die het model bepaalt.
 *
 *   maten        de invoer van de bladen boven het modelblad (breedte, dakhelling, kap): de
 *                parameters van het hele model;
 *   per element  het blad dat het onderdeel toetst en de invoer die zijn doorsnede bepaalt. Dat
 *                volgt uit `van b_r`: is b_r in het modelblad `#5.b`, dan hoort het element bij
 *                blad 5, en is b in blad 5 te wijzigen.
 *
 * Een wijziging gaat naar het blad waar de waarde is ingevuld (store/bronVeld.ts). Het model
 * bewaart zelf niets: het volgt altijd uit de doorrekening. Zuiver, zonder React of stores:
 * scripts/check-rekenmodel.mjs laadt dit in Node.
 */
import { drieDModel, evaluate, leesVerwijzing, parse, type DrieDModel, type EvaluatedNode } from "@ifc-calc/core";
import { variantVelden, type VariantVeld } from "../components/calc/varianten/velden.ts";
import { leesMaten } from "../rekenen/matenKiezen.ts";
import { padVan } from "../store/bladBoom.ts";
import { bronVeld } from "../store/bronVeld.ts";
import type { GelezenModel, ModelElement } from "./ifcLezen";

export interface ModelBlad {
  id: string;
  ref?: string;
  ouder?: string;
  naam: string;
  source: string;
  waarden: Record<string, string>;
}

/** Een invoerveld dat het model bepaalt, in het blad waar het is ingevuld. */
export interface ModelVeld {
  bladId: string;
  veld: VariantVeld;
  waarde: string;
}

export interface RekenModel {
  /** Het id van het blad met het model. */
  id: string;
  naam: string;
  model: GelezenModel;
  /** Verandert met de vorm; voor de beelden op papier. */
  hash: string;
  maten: DrieDModel["maten"];
  onderdelen: Map<string, DrieDModel["delen"][number]>;
}

/** Of een blad een bouwmodel heeft. */
export const HEEFT_MODEL = /^[ \t]*model[ \t]+"[^"\r\n]+"/m;
export const heeftRekenModel = (source: string) => HEEFT_MODEL.test(source) && /^@3d\s*$/im.test(source);

function* platteNodes(nodes: readonly EvaluatedNode[]): Generator<EvaluatedNode> {
  for (const n of nodes) {
    yield n;
    const kinderen = (n as { children?: EvaluatedNode[] }).children;
    if (kinderen) yield* platteNodes(kinderen);
  }
}

function hashVan(tekst: string): string {
  let h = 5381;
  for (let i = 0; i < tekst.length; i++) h = ((h * 33) ^ tekst.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255) as [number, number, number];

/** Het model uit een doorgerekend blad; null als er (nog) niets te tekenen is. */
export function rekenModelVan(blad: Pick<ModelBlad, "id" | "naam">, nodes: readonly EvaluatedNode[]): RekenModel | null {
  for (const n of platteNodes(nodes)) {
    if (n.type !== "3d" || !n.scene.model) continue;
    const m = drieDModel(n.scene, blad.id);
    if (!m || m.delen.length === 0) return null;
    const elementen = m.delen.map((d): ModelElement => ({
      id: d.id, naam: d.naam, klasse: d.klasse,
      // Elke driehoek zijn eigen punten: zo blijft een vlak vlak in het licht.
      posities: new Float32Array(d.driehoeken.flatMap((k) => d.punten[k])), indices: Uint32Array.from(d.driehoeken.keys()),
      kleur: rgb(d.kleur), opaciteit: d.opaciteit,
    }));
    return {
      id: blad.id, naam: m.naam, maten: m.maten, hash: `${blad.id}:${hashVan(JSON.stringify(m))}`,
      model: { elementen, ruimten: [], peilen: [], stramien: [], meldingen: n.meldingen },
      onderdelen: new Map(m.delen.map((d) => [d.id, d])),
    };
  }
  return null;
}

const gelezenVelden = new Map<string, VariantVeld[]>();
function veldenVan(source: string): VariantVeld[] {
  let v = gelezenVelden.get(source);
  if (!v) {
    try {
      v = variantVelden(parse(source));
    } catch {
      v = [];
    }
    gelezenVelden.set(source, v);
    if (gelezenVelden.size > 60) gelezenVelden.delete(gelezenVelden.keys().next().value!);
  }
  return v;
}

/**
 * De velden die bij deze keuzes meedoen: een veld in een tak van `#if` die niet gekozen is, wordt
 * niet gevraagd. null als het blad niet doorrekent; dan komt elk veld aan bod.
 */
export function veldenInGebruik(bron: string, waarden: Readonly<Record<string, string>>, scope: Parameters<typeof evaluate>[2]): Set<string> | null {
  const uit = new Set<string>();
  const loop = (l: readonly EvaluatedNode[]) => {
    for (const n of l) {
      if (n.type === "input-prompt" || n.type === "select") uit.add(n.name);
      if (n.type === "conditional-branch") loop(n.children);
    }
  };
  try {
    loop(evaluate(parse(bron), waarden, scope));
  } catch {
    return null;
  }
  return uit.size ? uit : null;
}

/** Wat er in een veld is ingevuld, of anders zijn beginwaarde. */
const ingevuld = (blad: ModelBlad, naam: string) => blad.waarden[naam] ?? veldenVan(blad.source).find((v) => v.naam === naam)?.beginwaarde ?? "";

/** Een veld met zijn waarde, als het in dit blad zelf is ingevuld en bij de keuzes meedoet. */
function alsVeld(bladen: readonly ModelBlad[], blad: ModelBlad, naam: string): ModelVeld | null {
  const velden = veldenVan(blad.source);
  const veld = velden.find((v) => v.naam === naam);
  if (!veld) return null;
  if (veld.voorwaarde) {
    // De keuze kan zelf uit een ander blad komen (hout of staal in het blad erboven).
    const keuze = bronVeld(bladen, blad, veld.voorwaarde.veld);
    if (keuze && ingevuld(keuze.blad, keuze.naam) !== veld.voorwaarde.waarde) return null;
  }
  return { bladId: blad.id, veld, waarde: ingevuld(blad, naam) };
}

const uniek = (lijst: (ModelVeld | null)[]): ModelVeld[] => {
  const gezien = new Set<string>();
  return lijst.filter((v): v is ModelVeld => {
    if (!v) return false;
    const sleutel = `${v.bladId} ${v.veld.naam}`;
    if (gezien.has(sleutel)) return false;
    gezien.add(sleutel);
    return true;
  });
};

/** De parameters van het hele model: de eigen invoer van het modelblad en die van de bladen erboven. */
export function modelVelden(bladen: readonly ModelBlad[], modelBlad: ModelBlad): ModelVeld[] {
  const boven = new Set([modelBlad, ...padVan(bladen, modelBlad)].map((b) => b.id));
  return uniek(veldenVan(modelBlad.source).map((v) => {
    const bron = bronVeld(bladen, modelBlad, v.naam);
    return bron && boven.has(bron.blad.id) ? alsVeld(bladen, bron.blad, bron.naam) : null;
  }));
}

/** De rest van de invoer van het bovenste blad (lasten, materiaal), zonder wat al bij de maten staat. */
export function overigeVelden(bladen: readonly ModelBlad[], top: ModelBlad, al: readonly ModelVeld[]): ModelVeld[] {
  const gehad = new Set(al.filter((v) => v.bladId === top.id).map((v) => v.veld.naam));
  return uniek(veldenVan(top.source).filter((v) => !gehad.has(v.naam)).map((v) => {
    const bron = bronVeld(bladen, top, v.naam);
    return bron?.blad.id === top.id ? alsVeld(bladen, bron.blad, bron.naam) : null;
  }));
}

/** Het veld achter een maatlijn van het model; null als die maat wordt uitgerekend. */
export function veldVanMaat(bladen: readonly ModelBlad[], modelBlad: ModelBlad, naam: string): ModelVeld | null {
  const bron = bronVeld(bladen, modelBlad, naam);
  return bron ? alsVeld(bladen, bron.blad, bron.naam) : null;
}

/** De velden waar dit blad nu zijn maat uit kiest: de eerste regel `//@maten` waarvan elk veld bij de keuzes meedoet. */
export function maatVelden(bladen: readonly ModelBlad[], blad: ModelBlad): { namen: string[]; velden: ModelVeld[] } | null {
  for (const r of leesMaten(blad.source)) {
    const velden = r.velden.map((v) => {
      const b = bronVeld(bladen, blad, v);
      return b ? alsVeld(bladen, b.blad, b.naam) : null;
    });
    if (velden.every((v): v is ModelVeld => v !== null)) return { namen: r.velden, velden };
  }
  return null;
}

/** Het blad dat een onderdeel toetst, en de invoer die zijn doorsnede bepaalt. */
export function bladVanDeel(bladen: readonly ModelBlad[], modelBlad: ModelBlad, van: string | undefined): { blad: ModelBlad; velden: ModelVeld[] } | null {
  if (!van) return null;
  const verwijzing = leesVerwijzing(modelBlad.waarden[van] ?? "");
  const blad = verwijzing ? bladen.find((b) => b.ref === verwijzing.ref) : modelBlad;
  if (!blad) return null;
  const bron = bronVeld(bladen, modelBlad, van);
  const keuzes = maatVelden(bladen, blad)?.velden ?? [];
  // Bij zelf ingevulde maten ook de keuze waar ze onder staan, anders is er geen weg terug. Komt
  // die keuze uit een ander blad, dan staat hij bij de maten van het geheel.
  const keuzeVan = (v: ModelVeld): ModelVeld | null => {
    const eigen = bladen.find((b) => b.id === v.bladId);
    const k = v.veld.voorwaarde && eigen ? bronVeld(bladen, eigen, v.veld.voorwaarde.veld) : null;
    return k && k.blad.id === v.bladId ? alsVeld(bladen, k.blad, k.naam) : null;
  };
  const metKeuze = keuzes.flatMap((v) => [keuzeVan(v), v]);
  return { blad, velden: uniek([...metKeuze, bron ? alsVeld(bladen, bron.blad, bron.naam) : null]) };
}
