/**
 * Eén model voor het hele project.
 *
 * Een project heeft gekoppelde modellen (store/modellen.ts, gelezen door modelLader.ts): een
 * bestand op schijf, voor het beeld, de aanzichten en de koppeling met rekenbladen. De
 * bouwplaats en de toetsen van Requirements (hoogte, contour, bouwlagen, ruimten) werken met
 * een kopie van één IFC-model in het project zelf (store/bouwmodel.ts), zodat het
 * projectbestand overdraagbaar blijft en de feiten er ook zonder het bestand zijn.
 *
 * Dit bestand houdt die twee bij elkaar, zodat je een model maar één keer binnenhaalt:
 *
 *   • een gekoppeld IFC-model wordt vanzelf het model van de bouwplaats als er nog geen is,
 *     en volgt het bestand als dat verandert. Een groot model (boven GRENS_MB) niet vanzelf:
 *     de kopie maakt het projectbestand zoveel groter, dus dat kiest de gebruiker;
 *   • een project met alleen de kopie (van vóór de samenvoeging, of uit de losse
 *     Requirements-app) krijgt die als gekoppeld model, bij het openen van het scherm Model;
 *   • staat het bestand van een gekoppeld model nergens meer, dan wordt de kopie gelezen.
 */
import { useProjectStore } from "../store/projectStore";
import { naamVan } from "../store/koppeling";
import type { ProjectModel } from "../store/modellen";
import { bijGelezen, bronBytes, koppelBron, koppelModel, zetNoodbron } from "./modelLader";
import { zetIfcBestand } from "../requirements/model/ifcGeheugen";
import { base64NaarBytes } from "../requirements/model/ifcLezen";

/** Tot deze grootte wordt een gekoppeld model vanzelf het model van de bouwplaats. */
export const GRENS_MB = 40;

const store = () => useProjectStore.getState();

/** Of dit gekoppelde model het bestand is waar de kopie in het project van gemaakt is. */
const isKopieVan = (m: Pick<ProjectModel, "pad">) => store().bouwmodel.ifc?.bestandsnaam === naamVan(m.pad);

/** Waarom een model niet (vanzelf) gebruikt wordt, of null als het kan. */
export function nietVanzelf(bytes: number): "groot" | null {
  return bytes > GRENS_MB * 1024 * 1024 ? "groot" : null;
}

let ingesteld = false;
/** Zet de koppeling tussen de lader en het model van de bouwplaats; één keer. */
export function stelModelEnBouwplaatsIn(): void {
  if (ingesteld) return;
  ingesteld = true;

  bijGelezen((_id, bron, soort) => {
    if (soort !== "ifc") return;
    const ifc = store().bouwmodel.ifc;
    const naam = naamVan(bron.pad);
    // Er is al een ander model in gebruik, of dit is hetzelfde bestand, onveranderd.
    if (ifc && (ifc.bestandsnaam !== naam || ifc.grootte === bron.bytes.length)) return;
    if (!ifc && nietVanzelf(bron.bytes.length)) return;
    void zetIfcBestand(naam, bron.bytes).catch((err) => console.warn("Model voor de bouwplaats lezen mislukt:", err));
  });

  zetNoodbron((m) => {
    const ifc = store().bouwmodel.ifc;
    return ifc && m.soort === "ifc" && isKopieVan(m) ? base64NaarBytes(ifc.data) : null;
  });
}

/**
 * Een project met alleen de kopie in het project: maak daar een gekoppeld model van, zodat
 * het in het scherm Model staat. Doet niets als er al een gekoppeld model is.
 */
export async function koppelIngeslotenModel(): Promise<void> {
  const { modellen, bouwmodel } = store();
  if (modellen.length > 0 || !bouwmodel.ifc) return;
  await koppelBron({ pad: bouwmodel.ifc.bestandsnaam, bytes: base64NaarBytes(bouwmodel.ifc.data) });
}

/** Een gekoppeld model gebruiken voor de bouwplaats en de toetsen. Geeft false als zijn bestand niet te lezen is. */
export async function gebruikVoorBouwplaats(id: string): Promise<boolean> {
  const m = store().modellen.find((x) => x.id === id);
  if (!m || m.soort !== "ifc") return false;
  const bytes = await bronBytes(id);
  if (!bytes) return false;
  await zetIfcBestand(naamVan(m.pad), bytes);
  return true;
}

/**
 * Een modelbestand kiezen, aan het project koppelen en gebruiken voor de bouwplaats. Geeft
 * false bij afbreken, of als het gekozen bestand geen IFC-model is.
 */
export async function koppelVoorBouwplaats(): Promise<boolean> {
  stelModelEnBouwplaatsIn();
  const id = await koppelModel();
  if (!id) return false;
  const m = store().modellen.find((x) => x.id === id);
  if (!m || m.soort !== "ifc") return false;
  // Een klein model is bij het lezen al overgenomen; een groot model of een tweede model niet.
  if (isKopieVan(m)) return true;
  return gebruikVoorBouwplaats(id);
}
