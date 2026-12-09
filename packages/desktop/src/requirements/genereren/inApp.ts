/**
 * Genereren uit het model, in de app: het gelezen IFC-model ophalen en een Bbl-blad ermee
 * vullen. De regels staan in bblUitModel.ts; dit is de koppeling met de projectstore, het
 * gelezen model en de kern.
 */
import { useProjectStore } from "../../store/projectStore";
import { isBblBlad } from "../../store/bblBlad";
import { isOppervlakteBlad, leegOppervlakte } from "../../store/oppervlakteBlad";
import { kernApi, laadKern } from "../kern";
import { useIfcGeheugen, zorgVoorIfc } from "../model/ifcGeheugen";
import type { Bouwlaag } from "../typen";
import { genereerBbl, modelversie, type ModelInvoer } from "./bblUitModel";

/** Het model zoals de generator het nodig heeft, met wat de oppervlakteberekening erbij vraagt. */
export interface GelezenModel extends ModelInvoer {
  vloeren: { bouwlaag: string; oppervlakte: number }[];
  bouwlagen: Bouwlaag[];
}

export type Voorbereid = { model: GelezenModel; fout: null } | { model: null; fout: string };

/** De versie van het model dat nu in het project zit, of null zonder model. */
export function modelversieNu(): string | null {
  const ifc = useProjectStore.getState().bouwmodel.ifc;
  return ifc ? modelversie(ifc) : null;
}

/**
 * Leest het model van het project (als dat nog niet gebeurd is) en laadt de kern. Geeft de
 * reden als er niets te genereren valt: geen model, een leesfout, of een model zonder ruimten.
 */
export async function bereidGenererenVoor(): Promise<Voorbereid> {
  const weg = (fout: string): Voorbereid => ({ model: null, fout });
  if (!useProjectStore.getState().bouwmodel.ifc) return weg("Het project heeft nog geen IFC-model. Koppel er een in het scherm Model.");
  await zorgVoorIfc();
  // Een ander deel van de app kan het model op dit moment aan het lezen zijn: wacht daarop.
  for (let i = 0; i < 600 && useIfcGeheugen.getState().bezig; i++) await new Promise((r) => setTimeout(r, 100));
  await laadKern();
  const g = useIfcGeheugen.getState();
  const model = useProjectStore.getState().bouwmodel;
  if (!model.ifc) return weg("Het project heeft geen IFC-model meer.");
  if (g.fout) return weg(`Het IFC-model is niet te lezen: ${g.fout}`);
  if (g.bezig) return weg("Het IFC-model wordt nog gelezen. Probeer het zo opnieuw.");
  if (g.ruimten.length === 0) return weg("Het IFC-model bevat geen ruimten (IfcSpace). Voeg ruimten toe in het tekenpakket.");
  return {
    model: {
      bestandsnaam: model.ifc.bestandsnaam,
      versie: modelversie(model.ifc),
      ruimten: g.ruimten,
      elementen: g.elementen,
      vloeren: g.vloeren,
      bouwlagen: model.feiten?.bouwlagen_lijst ?? [],
    },
    fout: null,
  };
}

/**
 * Vult het Bbl-blad uit het model: de ruimten gaan naar de oppervlakteberekening waaraan het
 * blad toetst (zonder zo'n blad komt er een bij), en de toets krijgt de breedtes, de ramen en
 * zijn herkomst. Geeft het aantal ruimten uit het model, of 0 als het blad er niet is.
 * Synchroon, zodat de aanroeper het als één stap in de geschiedenis kan zetten.
 */
export function genereerBblBladNu(bblId: string, model: GelezenModel): number {
  const s = () => useProjectStore.getState();
  const ex = s().exemplaren.find((e) => e.id === bblId);
  if (!ex || !isBblBlad(ex) || !ex.bbl) return 0;
  const gekozen = ex.bbl.oppervlakte ? s().exemplaren.find((e) => e.id === ex.bbl?.oppervlakte && isOppervlakteBlad(e)) : undefined;
  const blad = gekozen ?? s().exemplaren.find((e) => isOppervlakteBlad(e));
  const oppervlakteId = blad?.id ?? s().voegOppervlakteToe();
  const oppervlakte = kernApi.oppervlakteImporteer(blad?.oppervlakte ?? leegOppervlakte(), [...model.ruimten], model.vloeren, model.bouwlagen);
  s().zetOppervlakte(oppervlakteId, oppervlakte);
  s().zetBbl(bblId, { ...genereerBbl(ex.bbl, oppervlakte, model, new Date().toISOString()), oppervlakte: oppervlakteId });
  // Een nieuw oppervlakteblad kwam achteraan en is nu gekozen; de toets is waar het om gaat.
  if (!blad) s().selecteer(bblId);
  return model.ruimten.length;
}
