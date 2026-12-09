/**
 * Het gelezen IFC-model in het geheugen: de vormen voor de 3D-weergave en de
 * elementen voor koppelingen en MCP. Niet opgeslagen: het bronbestand staat in het
 * project (store/projectModel.ts) en wordt bij openen opnieuw gelezen.
 */
import { create } from "zustand";
import type { IfcElement } from "../typen";
import { base64NaarBytes, bytesNaarBase64, leesIfc, type IfcMesh, type IfcRuimte } from "./ifcLezen";
import { kernApi, laadKern } from "../kern";
import { useProjectStore } from "../../store/projectStore";
import type { BouwModel } from "../../store/bouwmodel";

interface IfcGeheugen {
  /** Welk bestand er gelezen is: naam en grootte en het begin van de data. */
  sleutel: string;
  meshes: IfcMesh[];
  elementen: IfcElement[];
  /** De ruimten (IfcSpace) en de vloeroppervlakte per bouwlaag, voor de oppervlakteberekening. */
  ruimten: IfcRuimte[];
  vloeren: { bouwlaag: string; oppervlakte: number }[];
  /** De vormen van de ruimten, voor het programma van eisen in 3D. */
  ruimteMeshes: IfcMesh[];
  bezig: boolean;
  fout: string;
}

export const useIfcGeheugen = create<IfcGeheugen>(() => ({ sleutel: "", meshes: [], elementen: [], ruimten: [], vloeren: [], ruimteMeshes: [], bezig: false, fout: "" }));

const sleutelVan = (m: BouwModel) => (m.ifc ? `${m.ifc.bestandsnaam}|${m.ifc.data.length}|${m.ifc.data.slice(0, 64)}` : "");

/** Lees het IFC-model van het project als dat nog niet gebeurd is; vul de feiten aan als ze ontbreken. */
export async function zorgVoorIfc(): Promise<void> {
  const model = useProjectStore.getState().bouwmodel;
  const sleutel = sleutelVan(model);
  const g = useIfcGeheugen.getState();
  if (!model.ifc) {
    if (g.sleutel) useIfcGeheugen.setState({ sleutel: "", meshes: [], elementen: [], ruimten: [], vloeren: [], ruimteMeshes: [], fout: "" });
    return;
  }
  if (g.sleutel === sleutel || g.bezig) return;
  useIfcGeheugen.setState({ bezig: true, fout: "" });
  try {
    const gelezen = await leesIfc(base64NaarBytes(model.ifc.data), model.ifc.oorsprong);
    useIfcGeheugen.setState({ sleutel, meshes: gelezen.meshes, elementen: gelezen.elementen, ruimten: gelezen.ruimten, vloeren: gelezen.vloeren, ruimteMeshes: gelezen.ruimteMeshes, bezig: false });
    if (!model.feiten) {
      await laadKern();
      const feiten = kernApi.feiten(gelezen.elementen, gelezen.bouwlagen);
      const nu = useProjectStore.getState().bouwmodel;
      if (sleutelVan(nu) === sleutel) useProjectStore.getState().zetBouwmodel({ ...nu, feiten });
    }
  } catch (err) {
    useIfcGeheugen.setState({ bezig: false, fout: (err as Error).message, sleutel });
  }
}

/** Een nieuw IFC-bestand in het project zetten: lezen, feiten afleiden, opslaan. */
export async function zetIfcBestand(naam: string, bytes: Uint8Array): Promise<void> {
  useIfcGeheugen.setState({ bezig: true, fout: "" });
  try {
    const gelezen = await leesIfc(bytes);
    await laadKern();
    const feiten = kernApi.feiten(gelezen.elementen, gelezen.bouwlagen);
    const model = useProjectStore.getState().bouwmodel;
    const ifc = {
      bestandsnaam: naam,
      data: bytesNaarBase64(bytes),
      grootte: bytes.length,
      ...(gelezen.oorsprong[0] || gelezen.oorsprong[1] ? { oorsprong: gelezen.oorsprong } : {}),
    };
    const nieuw: BouwModel = { ...model, ifc, feiten };
    useIfcGeheugen.setState({ sleutel: sleutelVan(nieuw), meshes: gelezen.meshes, elementen: gelezen.elementen, ruimten: gelezen.ruimten, vloeren: gelezen.vloeren, ruimteMeshes: gelezen.ruimteMeshes, bezig: false });
    useProjectStore.getState().zetBouwmodel(nieuw);
  } catch (err) {
    useIfcGeheugen.setState({ bezig: false, fout: (err as Error).message });
    throw err;
  }
}

export function verwijderIfc() {
  const model = useProjectStore.getState().bouwmodel;
  const { ifc: _ifc, feiten: _feiten, ...rest } = model;
  useIfcGeheugen.setState({ sleutel: "", meshes: [], elementen: [], ruimten: [], vloeren: [], ruimteMeshes: [], fout: "" });
  useProjectStore.getState().zetBouwmodel({ ...rest, bouwplaats: model.bouwplaats });
}
