/// <reference lib="webworker" />
/**
 * Rekent varianten door buiten de UI-thread (docs/varianten.md). Los van de worker van
 * de werkruimte (rekenWorker.ts): die houdt alleen het laatste verzoek vast, en een tabel
 * met tien varianten stuurt er tien tegelijk. Eén variant per bericht, zodat de stand
 * meeloopt; de wachtrij staat in variantRekenen.ts.
 */
import { setAngleMode, type AngleMode, type ToetsAntwoord } from "@ifc-calc/core";
import { rekenVariant } from "./varianten";
import type { VariantAntwoord, VariantVerzoek } from "./variantRekenen";

/** De antwoorden van FEM Studio tot nu toe; elk bericht werkt ze bij (variantRekenen.ts: verstuur). */
const toetsingen: Record<string, ToetsAntwoord> = {};

self.onmessage = (e: MessageEvent<VariantVerzoek>) => {
  const v = e.data;
  let antwoord: VariantAntwoord;
  for (const hash of v.toetsWeg ?? []) delete toetsingen[hash];
  Object.assign(toetsingen, v.toetsBij);
  try {
    setAngleMode(v.hoekmodus as AngleMode);
    const evalOpties = { ...v.evalOpties, toetsingen };
    const parseOpties = {
      includes: new Map(v.includes),
      includeStaat: new Map(v.includeStaat ?? []),
      imageUrls: new Map(v.imageUrls),
      eenheden: (evalOpties.eigenEenheden ?? []).map((x) => x.naam),
    };
    const uitkomst = rekenVariant(v.source, v.waarden, v.scope, v.naam, {
      evalOpties,
      parseOpties,
      verwijzingen: v.verwijzingen,
      ref: v.ref,
      onder: v.onder,
    });
    antwoord = { sleutel: v.sleutel, uitkomst };
  } catch (err) {
    antwoord = { sleutel: v.sleutel, uitkomst: null, fout: (err as Error).message };
  }
  self.postMessage(antwoord);
};
