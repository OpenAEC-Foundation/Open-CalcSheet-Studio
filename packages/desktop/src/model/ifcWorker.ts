/**
 * Een modelbestand lezen buiten de draad van het scherm: een groot IFC-bestand kost
 * seconden, en de app moet intussen blijven reageren. web-ifc (de lezer van IFC-STEP) en
 * zijn wasm zitten alleen in deze worker.
 */
import { IfcAPI } from "web-ifc";
import wasm from "web-ifc/web-ifc.wasm?url";
import { leesIfcModel, leesIfcxModel, type GelezenModel } from "./ifcLezen";
import type { ModelSoort } from "../store/modellen";

export interface LeesVraag {
  nr: number;
  soort: ModelSoort;
  bytes: Uint8Array;
}

export type LeesAntwoord = { nr: number; model: GelezenModel } | { nr: number; fout: string };

let lezer: Promise<IfcAPI> | null = null;
function start(): Promise<IfcAPI> {
  lezer ??= (async () => {
    const api = new IfcAPI();
    // Eén draad: de versie met meer draden vraagt een afgeschermde pagina.
    await api.Init((pad) => (pad.endsWith(".wasm") ? wasm : pad), true);
    return api;
  })();
  return lezer;
}

self.onmessage = async (e: MessageEvent<LeesVraag>) => {
  const { nr, soort, bytes } = e.data;
  try {
    const model = soort === "ifcx" ? leesIfcxModel(bytes) : leesIfcModel(await start(), bytes);
    const over = [...model.elementen, ...model.ruimten].flatMap((el) => [el.posities.buffer, el.indices.buffer]);
    (self as unknown as Worker).postMessage({ nr, model } satisfies LeesAntwoord, over);
  } catch (err) {
    (self as unknown as Worker).postMessage({ nr, fout: (err as Error)?.message ?? String(err) } satisfies LeesAntwoord);
  }
};
