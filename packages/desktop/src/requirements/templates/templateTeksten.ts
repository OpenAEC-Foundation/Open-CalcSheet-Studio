import type { TFunction } from "i18next";
import type { Sprite } from "../../components/ribbon/calcIcons";
import { icoonVanTemplate } from "../../modules/rapportIcoon";
import { INGEBOUWD, inTaal, type RapportTemplate, type TemplateBlad } from "./rapporttemplates";

/** Hoe een blad van een template heet in de lijst "maakt deze bladen". */
export function bladOmschrijving(b: TemplateBlad, t: TFunction<"rapporttemplates">, taal: string, vanTemplate?: string): string {
  const soort =
    b.soort === "plan" ? t(`plan.${b.bibliotheek}`) : b.soort === "quickscan" ? t(`thema.${b.thema}`) : t(`soort.${b.soort}`);
  // Een rekenblad zonder eigen naam heet naar het template; dan volstaat de soort.
  const verwezen = b.template === undefined ? undefined : INGEBOUWD.find((x) => x.id === b.template)?.naam;
  if (b.soort === "rekenblad" && b.naam === undefined && !verwezen) return vanTemplate ?? soort;
  const eigen = b.naam ?? verwezen;
  const naam = eigen === undefined ? null : inTaal(eigen, taal);
  // Een samengesteld rapport noemt zijn rekenbladen bij hun naam.
  if (verwezen && naam) return naam;
  const extra = [b.sjabloon ? t("metSjabloon", { sjabloon: b.sjabloon }) : null, b.document ? t("eigenInhoud") : null].filter(Boolean).join(", ");
  const kop = naam && naam !== soort ? `${naam} (${soort})` : soort;
  return extra ? `${kop}, ${extra}` : kop;
}

/** Het icoon van een template: dat van zijn bladsoort, of van een rapport bij meer bladen. */
export function templateIcoon(tpl: RapportTemplate): { id: string; uit: Sprite } {
  const eigen = icoonVanTemplate(tpl.id);
  if (eigen) return eigen;
  if (tpl.bladen.length > 1) return { id: "report.cover", uit: "standard" };
  const b = tpl.bladen[0];
  switch (b.soort) {
    case "oppervlakte":
      return { id: "assistant.floorplan", uit: "calculations" };
    case "pve":
      return { id: "report.check-block", uit: "calculations" };
    case "bbl":
      return { id: "report.validate", uit: "calculations" };
    case "plan":
      return b.bibliotheek === "bestek" ? { id: "report.template", uit: "standard" } : { id: "project.properties", uit: "standard" };
    case "energie":
      return { id: "ventilation.balanced", uit: "calculations" };
    case "oplevering":
      return { id: "file.structure", uit: "calculations" };
    case "quickscan":
      return { id: "view.search", uit: "standard" };
    case "rekenblad":
      return { id: "report.generate", uit: "standard" };
  }
}

/** Zoekt in naam, uitleg en de namen van de bladen, in de taal van de app. */
export function templatePast(tpl: RapportTemplate, zoek: string, t: TFunction<"rapporttemplates">, taal: string): boolean {
  const z = zoek.trim().toLowerCase();
  if (!z) return true;
  const tekst = [inTaal(tpl.naam, taal), inTaal(tpl.uitleg, taal), t(`groep.${tpl.groep}`), ...tpl.bladen.map((b) => bladOmschrijving(b, t, taal))]
    .join(" ")
    .toLowerCase();
  return z.split(/\s+/).every((w) => tekst.includes(w));
}
