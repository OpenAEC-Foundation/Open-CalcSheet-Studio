/**
 * Wat de rekenkern van het 3D-model van het project weet, voor `@tabel` (core:
 * modelTabelBlok.ts): de ruimten, de bouwdelen en de bouwlagen als gegevens.
 *
 * De app zet hier neer wat hij uit de gelezen modellen haalt (model/modelVoorRekenen.ts);
 * elke doorrekening neemt het mee in zijn opties (toetsCache.ts, metToetsingen). Zolang er
 * geen model gelezen is, staat hier niets en rekent een tabel niet.
 *
 * Zuiver, zonder React of three.js: ook de rekenworker laadt dit bestand.
 */
import type { ModelGegevens } from "@ifc-calc/core";

let gegevens: ModelGegevens | undefined;
let sleutel = "";
const luisteraars = new Set<() => void>();

/** Het model voor `EvalOpties.model`, of niets zolang er geen gelezen is. */
export function modelNu(): ModelGegevens | undefined {
  return gegevens;
}

/** Verandert als het model verandert: een doorrekening met een andere sleutel is verouderd. */
export function modelSleutel(): string {
  return sleutel;
}

export function zetModel(g: ModelGegevens | undefined, nieuweSleutel: string): void {
  if (nieuweSleutel === sleutel) return;
  gegevens = g;
  sleutel = nieuweSleutel;
  for (const l of luisteraars) l();
}

export function abonneerOpModel(l: () => void): () => void {
  luisteraars.add(l);
  return () => {
    luisteraars.delete(l);
  };
}

/** Staat er in de rekentekst een tabel uit het model? Zonder hangt een blad niet van het model af. */
export const HEEFT_MODELTABEL = /^[ \t]*@(tabel|table)\b/im;
