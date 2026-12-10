/**
 * Het gelezen 3D-model als gegevens voor de rekenkern (`@tabel`, core: modelTabelBlok.ts): per
 * ruimte en per bouwdeel de naam, de bouwlaag en de maten uit de vorm.
 *
 * Bij elke wijziging van de gelezen modellen of van de lijst modellen in het project staat het
 * nieuwe model klaar voor de volgende doorrekening (rekenen/modelCache.ts). Het lezen zelf
 * gebeurt pas als een blad een tabel heeft (`zorgVoorModel`).
 */
import type { ModelGegevens, ModelRij } from "@ifc-calc/core";
import { useProjectStore } from "../store/projectStore";
import { doosVan, vloerOppervlak } from "../store/aanzichtMaten";
import { alsModelRij, type TabelBron } from "../store/modelTabel";
import { modelSleutel, zetModel } from "../rekenen/modelCache";
import { categorie } from "./categorie";
import type { ModelElement } from "./ifcLezen";
import { laadModellen, useModelStand } from "./modelLader";

/** Een element als rij van een tabel; null zonder vorm. */
export function alsTabelBron(e: ModelElement): TabelBron | null {
  const doos = doosVan(e.posities);
  return doos ? { id: e.id, naam: e.naam, bouwlaag: e.bouwlaag ?? "", klasse: e.klasse, doos, oppervlakte: vloerOppervlak(e.posities, e.indices) } : null;
}

function werkBij() {
  const modellen = useProjectStore.getState().modellen;
  const { geladen } = useModelStand.getState();
  const klaar = modellen.flatMap((m) => {
    const stand = geladen[m.id];
    return stand?.stand === "klaar" ? [stand] : [];
  });
  // Pas als er geen model meer gelezen wordt: een half model geeft een tabel die nog verandert.
  const bezig = modellen.some((m) => !geladen[m.id] || geladen[m.id].stand === "laden");
  if (klaar.length === 0 || bezig) {
    zetModel(undefined, "");
    return;
  }
  const sleutel = klaar.map((m) => m.hash).join(" ");
  if (sleutel === modelSleutel()) return;
  const rijen = (elementen: readonly ModelElement[]): ModelRij[] =>
    elementen.flatMap((e) => {
      const b = alsTabelBron(e);
      return b ? [alsModelRij(b, categorie(e.klasse))] : [];
    });
  const gegevens: ModelGegevens = {
    ruimten: rijen(klaar.flatMap((m) => m.model.ruimten ?? [])),
    bouwdelen: rijen(klaar.flatMap((m) => m.model.elementen)),
    peilen: klaar.flatMap((m) => m.model.peilen.map((p) => ({ naam: p.naam, peil: p.peil }))),
  };
  zetModel(gegevens, sleutel);
}

let gestart = false;

/** Houdt het model voor de rekenkern bij; één keer aanroepen is genoeg. */
export function volgModelVoorRekenen(): void {
  if (gestart) return;
  gestart = true;
  useModelStand.subscribe(werkBij);
  useProjectStore.subscribe((s, vorige) => {
    if (s.modellen !== vorige.modellen) werkBij();
  });
  werkBij();
}

/** Leest de modellen van het project als dat nog niet gebeurd is: een blad met een tabel heeft ze nodig. */
export function zorgVoorModel(): void {
  volgModelVoorRekenen();
  if (useProjectStore.getState().modellen.length > 0) void laadModellen();
}

// De app volgt het model vanaf het begin: ook de afdruk en het rapport rekenen ermee.
volgModelVoorRekenen();
