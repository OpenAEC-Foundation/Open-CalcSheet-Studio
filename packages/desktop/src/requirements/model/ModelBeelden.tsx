/**
 * Het hoofdstukje "Het bouwwerk" in een rapport: beelden uit het gekoppelde bouwmodel.
 * Zonder model, of zonder 3D op deze computer, staat er niets.
 */
import { useEffect, useMemo, type ReactElement } from "react";
import { IN_WERKPLEK } from "../../werkplek/werkplek";
import type { BladBeeld } from "@ifc-calc/core";
import { create } from "zustand";
import { useProjectStore } from "../../store/projectStore";
import { useIfcGeheugen, zorgVoorIfc } from "./ifcGeheugen";
import { heeftUitbreiding } from "./modelFase";
import type { Aanzicht } from "./modelBeeld";
import type { IfcElement } from "../typen";
import { leesIfc, type IfcMesh } from "./ifcLezen";
import { bronBytes } from "../../model/modelLader";
import { naamVan } from "../../store/koppeling";

interface Beelden {
  sleutel: string;
  beelden: Partial<Record<Aanzicht, string>>;
  /** Heeft het model nieuwe en bestaande delen? */
  uitbreiding: boolean;
  bezig: boolean;
}

const useBeelden = create<Beelden>(() => ({ sleutel: "", beelden: {}, uitbreiding: false, bezig: false }));

/** Eén keer per model: lezen, tekenen en bewaren. Een model dat niet lukt, geeft geen beelden. */
async function maak(sleutel: string, haal: () => Promise<Gelezen | null>) {
  if (useBeelden.getState().bezig || useBeelden.getState().sleutel === sleutel) return;
  useBeelden.setState({ bezig: true });
  let beelden: Beelden["beelden"] = {};
  let uitbreiding = false;
  try {
    // Eerder gemaakt voor ditzelfde bestand: dan hoeft het model niet opnieuw gelezen te worden.
    const bewaard = await leesBewaard(sleutel);
    if (bewaard) {
      useBeelden.setState({ sleutel, ...bewaard, bezig: false });
      return;
    }
    const g = await haal();
    if (g) {
      const { tekenModelBeelden } = await import("./modelBeeld");
      beelden = tekenModelBeelden({ ...g, aanzichten: ["voor", "achter", "boven", "plattegrond"] });
      uitbreiding = heeftUitbreiding(g.elementen);
    }
  } catch (err) {
    console.error("Beelden uit het model mislukt:", err);
  }
  useBeelden.setState({ sleutel, beelden, uitbreiding, bezig: false });
  if (Object.keys(beelden).length) void bewaar(sleutel, { beelden, uitbreiding });
}

// ── De beelden blijven op deze computer bewaard, per bestand (de sleutel draagt zijn hash) ──
// Een groot model lezen en tekenen kost seconden; het afdrukvoorbeeld wachtte daar elke sessie op.
const WINKEL = "beelden";
function winkel(): Promise<IDBDatabase | null> {
  // In de werkplek van de SuperCloud heeft het frame geen IndexedDB: daar wordt niets bewaard.
  if (IN_WERKPLEK) return Promise.resolve(null);
  return new Promise((klaar) => {
    try {
      const v = indexedDB.open("ocs-modelbeelden", 1);
      v.onupgradeneeded = () => v.result.createObjectStore(WINKEL);
      v.onsuccess = () => klaar(v.result);
      v.onerror = () => klaar(null);
    } catch {
      klaar(null);
    }
  });
}
async function leesBewaard(sleutel: string): Promise<Pick<Beelden, "beelden" | "uitbreiding"> | null> {
  // Alleen een gekoppeld bestand heeft een hash in zijn sleutel.
  if (!sleutel.startsWith("model:")) return null;
  const db = await winkel();
  if (!db) return null;
  return new Promise((klaar) => {
    const v = db.transaction(WINKEL).objectStore(WINKEL).get(sleutel);
    v.onsuccess = () => klaar(v.result && typeof v.result === "object" && v.result.beelden ? v.result : null);
    v.onerror = () => klaar(null);
  });
}
async function bewaar(sleutel: string, wat: Pick<Beelden, "beelden" | "uitbreiding">): Promise<void> {
  if (!sleutel.startsWith("model:")) return;
  const db = await winkel();
  if (!db) return;
  try {
    const w = db.transaction(WINKEL, "readwrite").objectStore(WINKEL);
    // Alleen het laatste paar modellen: de beelden zijn groot.
    const sleutels = w.getAllKeys();
    sleutels.onsuccess = () => { for (const k of sleutels.result.slice(0, Math.max(0, sleutels.result.length - 5))) w.delete(k); };
    w.put(wat, sleutel);
  } catch {
    // Geen opslag: dan worden de beelden de volgende keer opnieuw gemaakt.
  }
}

type Gelezen = { meshes: IfcMesh[]; elementen: IfcElement[] };

/**
 * Het model van het project: dat van de bouwplaats, of anders het eerste gekoppelde
 * IFC-model. Het laatste staat niet in het project zelf, dus lezen we zijn bestand.
 */
function useProjectModel(aan = true): { naam: string; klaar: boolean; fout: boolean } | null {
  const ifc = useProjectStore((s) => s.bouwmodel.ifc);
  const gekoppeld = useProjectStore((s) => s.modellen.find((m) => m.soort === "ifc" && m.zichtbaar));
  const gelezen = useIfcGeheugen();
  const gemaakt = useBeelden((s) => s.sleutel);
  const bezig = useBeelden((s) => s.bezig);
  const sleutel = ifc ? `ifc:${gelezen.sleutel}` : gekoppeld ? `model:${gekoppeld.id}:${gekoppeld.hash}` : "";
  useEffect(() => {
    if (aan && ifc) void zorgVoorIfc();
  }, [aan, ifc]);
  useEffect(() => {
    if (!aan || bezig) return;
    if (ifc) {
      if (gelezen.sleutel && !gelezen.bezig && gelezen.meshes.length) void maak(sleutel, async () => ({ meshes: gelezen.meshes, elementen: gelezen.elementen }));
    } else if (gekoppeld) {
      void maak(sleutel, async () => {
        const bytes = await bronBytes(gekoppeld.id);
        return bytes ? leesIfc(bytes) : null;
      });
    }
  }, [aan, ifc, gekoppeld, sleutel, bezig, gelezen]);
  if (!sleutel) return null;
  return { naam: ifc?.bestandsnaam ?? naamVan(gekoppeld!.pad), klaar: gemaakt === sleutel, fout: !!ifc && !!gelezen.fout };
}

function ondertitels(uitbreiding: boolean): Record<Aanzicht, string> {
  return {
    voor: uitbreiding ? "De uitbreiding (in kleur) aan het bestaande gebouw" : "Het bouwwerk in vogelvlucht",
    achter: uitbreiding ? "De uitbreiding van de andere kant" : "Het bouwwerk van de andere kant",
    boven: uitbreiding ? "Bovenaanzicht, met de uitbreiding in kleur" : "Bovenaanzicht",
    plattegrond: uitbreiding ? "Plattegrond van de begane grond, met de uitbreiding in kleur" : "Plattegrond van de begane grond",
  };
}

/**
 * De blokken voor een rapport. Een lege lijst als er geen model is; het hoofdstuk staat
 * dan niet in het rapport.
 */
export function useModelBlokken(aanzichten: Aanzicht[] = ["voor", "boven"]): ReactElement[] {
  const model = useProjectModel();
  const { beelden, uitbreiding } = useBeelden();
  if (!model || model.fout) return [];
  if (!model.klaar) return [<p key="model-laadt" className="print-pdf-melding" data-afdruk-laadt="">De beelden uit het bouwmodel worden gemaakt…</p>];
  const kies = aanzichten.filter((a) => beelden[a]);
  if (kies.length === 0) return [];
  const ondertitel = ondertitels(uitbreiding);
  return [
    <h3 key="model-kop" className="plan-papier-kop">Het bouwwerk</h3>,
    ...kies.map((a) => (
      <figure key={`model-${a}`} className="model-papier-beeld">
        <img src={beelden[a]} alt={ondertitel[a]} />
        <figcaption>{ondertitel[a]}. Uit het bouwmodel {model.naam}.</figcaption>
      </figure>
    )),
  ];
}

/** Eén beeld uit het gekoppelde model, bijvoorbeeld voor de omslag van een rapport. */
export function useModelBeeld(aanzicht: Aanzicht): { url: string; bezig: boolean } {
  const model = useProjectModel();
  const url = useBeelden((s) => s.beelden[aanzicht]);
  if (!model || model.fout) return { url: "", bezig: false };
  return { url: model.klaar ? (url ?? "") : "", bezig: !model.klaar };
}

const NAMEN: Record<string, Aanzicht> = {
  model_front: "voor", model_back: "achter", model_top: "boven", model_plan: "plattegrond",
  model_voor: "voor", model_achter: "achter", model_boven: "boven", model_plattegrond: "plattegrond",
};

/**
 * De beelden van het model voor `image("model_front")` in een rekenblad: model_front, model_back,
 * model_top en model_plan. Alleen als het blad erom vraagt; ze volgen het gekoppelde model.
 */
export function useModelBladBeelden(html: string): Record<string, BladBeeld> | undefined {
  const aan = html.includes('data-beeld="model_');
  const model = useProjectModel(aan);
  const { beelden, uitbreiding } = useBeelden();
  const klaar = aan && !!model?.klaar;
  return useMemo(() => {
    if (!klaar) return undefined;
    const titels = ondertitels(uitbreiding);
    const uit: Record<string, BladBeeld> = {};
    for (const [naam, a] of Object.entries(NAMEN)) {
      const data = beelden[a];
      if (data) uit[naam] = { data, titel: titels[a], bron: "gebruiker", datum: "" };
    }
    return uit;
  }, [klaar, beelden, uitbreiding]);
}
