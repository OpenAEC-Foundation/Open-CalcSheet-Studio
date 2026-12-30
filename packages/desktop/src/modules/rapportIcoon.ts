/**
 * Het icoon van elk rapport, naar zijn onderwerp: in de bibliotheek en in het projectpaneel.
 * Een blad onthoudt uit welk rapport het komt met de regel `//@rapport id` (modules.ts); zonder
 * die regel volgt het icoon van zijn module.
 *
 * Een nieuw icoon komt uit de iconenset van de Blueprint; wat er niet in zit staat in
 * public/icons/rapport.svg met een id dat met `rapport.` begint.
 */
import type { Sprite } from "../components/ribbon/calcIcons";
import { moduleVan } from "./modules";

const ICOON: Record<string, string> = {
  "haalbaarheid-woningbouw": "building.new-housing",
  "bouwaanvraag-woning": "report.project-dossier",
  "omgevingstoets-graafwerk": "tools.category-gis",
  uitvoering: "symbol.category-site",
  "bestek-en-oplevering": "report.input-dossier",
  oppervlakte: "measure.area",
  "pve-leeg": "tools.category-veld",
  "pve-woning": "building.housing",
  "pve-appartement": "building.apartment",
  "pve-kantoor": "building.office",
  "technische-omschrijving": "tools.category-constructief",
  bestek: "report.view-specification",
  kostenraming: "tools.category-calculatie",
  "bbl-woonfunctie": "report.check-block",
  parkeerbalans: "rapport.parkeren",
  stellplatznachweis: "rapport.parkeren",
  "stikstof-nieuwbouw": "rapport.stikstof",
  "stikstof-groot": "rapport.stikstof",
  "stikstof-verbouw": "rapport.stikstof",
  archeologie: "rapport.archeologie",
  oo: "rapport.explosief",
  bodem: "tools.category-geotechniek",
  ecologie: "energy.biomass",
  "water-klimaat": "rapport.water",
  "veiligheid-geluid-lucht": "rapport.geluid",
  grondbalans: "mesh.terrain",
  hemelwater: "tool.rainwater",
  "beng-woning": "energy.fetch-label",
  "beng-appartement": "energy.fetch-label",
  "beng-kantoor": "energy.fetch-label",
  "blvc-plan": "layout.equipment",
  "vg-plan": "layout.crew",
  opleverdossier: "field.handovers",
};
const VAN_MODULE: Record<string, string> = {
  bestek: "report.view-specification", plan: "layout.crew", onderzoek: "tools.category-gis", stikstof: "rapport.stikstof", bouwfysica: "energy.fetch-label", bbl: "report.check-block",
  pve: "tools.category-veld", balans: "measure.area", kosten: "tools.category-calculatie", oplevering: "field.handovers",
};

export interface RapportIcoon { id: string; uit: Sprite }
export const RAPPORT_ICONEN = ICOON;

/** Het icoon van een rapporttemplate; null als het er geen heeft (een eigen template). */
export const icoonVanTemplate = (id: string): RapportIcoon | null => (ICOON[id] ? { id: ICOON[id], uit: "rapport" } : null);

/** Het icoon van een blad met een rapporttekst; null bij elk ander blad. */
export function icoonVanBlad(bron: string): RapportIcoon | null {
  const id = /^\/\/@rapport ([a-z-]+)\s*$/m.exec(bron)?.[1];
  const icoon = (id && ICOON[id]) || VAN_MODULE[moduleVan(bron) ?? ""];
  return icoon ? { id: icoon, uit: "rapport" } : null;
}
