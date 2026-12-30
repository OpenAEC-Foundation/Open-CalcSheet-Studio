/**
 * De modules: welk lint er bij een rekenblad hoort. Een blad noemt zijn module met
 * `@module naam` (rapporttemplates zetten dat er zelf bij); een blad met `@style specification`
 * is een bestek. Een module is hier alleen een lijst: de groepen met fragmenten rekentaal die
 * het lint invoegt. De groepen Invullen, Nakijken en Uitvoer heeft elke module (ModuleLaag.tsx).
 */
import type { Sprite } from "../components/ribbon/calcIcons";

export interface ModuleFragment { id: string; nl: string; en: string; icoon: string; sprite?: Sprite; klein?: boolean; tekst: string }
export interface ModuleGroep { nl: string; en: string; knoppen: ModuleFragment[] }
export interface Module { nl: string; en: string; groepen: ModuleGroep[] }

const f = (id: string, nl: string, en: string, icoon: string, tekst: string, klein = false, sprite: Sprite = "rapport"): ModuleFragment => ({ id, nl, en, icoon, tekst, sprite, klein });
const tabel = (id: string, nl: string, en: string, kop: string[], icoon = "report.table-block", klein = false) =>
  f(id, nl, en, icoon, [`'| ${kop.join(" | ")} |`, `'|${kop.map(() => "---").join("|")}|`, `'| ⟨…⟩ |${" … |".repeat(kop.length - 1)}`].join("\n"), klein);
/** Wat elk rapport heeft: de opbouw van de tekst, klein onder elkaar. */
const opbouw: ModuleGroep = { nl: "Opbouw", en: "Structure", knoppen: [
  f("h", "Hoofdstuk", "Chapter", "report.chapter-add", "# ⟨Hoofdstuk⟩", true),
  f("p", "Paragraaf", "Section", "report.heading-block", "## ⟨Paragraaf⟩", true),
  f("t", "Tekst", "Text", "report.text-block", "'⟨tekst⟩", true),
] };
const rapport = (nl: string, en: string, ...knoppen: ModuleFragment[]): Module => ({ nl, en, groepen: [opbouw, { nl: "Invoegen", en: "Insert", knoppen }] });
const bron = tabel("bron", "Bronnen", "Sources", ["Bron", "Datum", "Gebruikt voor"], "report.catalog", true);
const actie = tabel("actie", "Acties", "Actions", ["Actie", "Wie", "Wanneer"], "report.list-block", true);
const voor = f("voor", "Vooraanzicht", "Front view", "report.image-block", 'image("model_front"; 165)', true);
const boven = f("boven", "Bovenaanzicht", "Top view", "report.map-block", 'image("model_top"; 165)', true);

export const MODULES: Record<string, Module> = {
  // De hoofdstukken en artikelen van een bestek komen uit de catalogus (ModuleLaag.tsx); hier staat wat je zelf schrijft.
  bestek: { nl: "Bestek", en: "Specification", groepen: [
    { nl: "Invoegen", en: "Insert", knoppen: [
      f("paragraaf", "Paragraaf", "Section", "report.heading-block", "## 22.31 ⟨PARAGRAAF⟩", true),
      f("bepaling", "Bepaling", "Clause", "report.text-block", "#### 01. ⟨BEPALING⟩\n'Tekst.", true),
      f("plaats", "Plaats (.01)", "Location (.01)", "location.select", "##### .01 ⟨PLAATS IN HET WERK⟩\n'Zoals aangegeven op de tekeningen.", true),
      tabel("staat", "Staat", "Schedule", ["Onderdeel", "Omschrijving", "Aantal"], "draw.schedule-table", true),
    ] },
  ] },
  plan: rapport("Plan", "Plan", tabel("risico", "Risico's", "Risks", ["Risico", "Maatregel", "Wie"], "panel.warnings"), tabel("contact", "Contacten", "Contacts", ["Rol", "Naam", "Telefoon"], "team.add"), actie, boven, voor),
  onderzoek: rapport("Onderzoek", "Survey", tabel("uitkomst", "Uitkomst", "Result", ["Onderdeel", "Uitkomst", "Advies"], "report.check-block"), bron, actie, boven),
  stikstof: rapport("Stikstof", "Nitrogen", tabel("materieel", "Materieel", "Equipment", ["Materieel", "Vermogen kW", "Uren", "NOx kg"]), tabel("verkeer", "Verkeer", "Traffic", ["Voertuig", "Aantal", "NOx kg"], "draw.schedule-table"), bron),
  bouwfysica: rapport("Energie", "Energy", tabel("schil", "Schil", "Envelope", ["Onderdeel", "Opbouw", "Rc / U"]), tabel("installatie", "Installaties", "Systems", ["Installatie", "Type", "Rendement"], "draw.schedule-table"), bron),
  bbl: rapport("Bbl-toets", "Building code", tabel("toets", "Toetsing", "Check", ["Artikel", "Eis", "Ontwerp", "Oordeel"], "report.check-block"), boven),
  pve: rapport("Programma van eisen", "Brief", tabel("ruimten", "Ruimten", "Rooms", ["Ruimte", "Aantal", "m²", "Eisen"]), tabel("eisen", "Eisen", "Requirements", ["Nr", "Eis", "Bron"], "report.list-block")),
  balans: rapport("Balans", "Balance", tabel("balans", "Balans", "Balance", ["Post", "Aantal", "Norm", "Totaal"], "report.calculation-block"), bron, boven),
  kosten: rapport("Kosten", "Cost", f("kosten", "Kostenblok", "Cost block", "report.calculation-block", '@kosten K "⟨Raming⟩"\n@end'), tabel("uitgangspunt", "Uitgangspunten", "Assumptions", ["Uitgangspunt", "Waarde", "Bron"], "report.list-block", true)),
  oplevering: rapport("Opleverdossier", "Handover file", tabel("stukken", "Stukken", "Documents", ["Nr", "Document", "Status"], "report.catalog"), tabel("garantie", "Garanties", "Warranties", ["Onderdeel", "Termijn", "Wie"], "report.check-block", true)),
};

const VAN_TEMPLATE: [RegExp, string][] = [
  [/^(bestek|technische-omschrijving)/, "bestek"], [/^(vg-plan|blvc-plan|uitvoering)/, "plan"], [/^stikstof/, "stikstof"], [/^beng/, "bouwfysica"],
  [/^(bbl|bouwaanvraag)/, "bbl"], [/^pve/, "pve"], [/^(grondbalans|parkeerbalans|oppervlakte|hemelwater|stellplatz)/, "balans"], [/^(kosten|haalbaarheid)/, "kosten"], [/^oplever/, "oplevering"],
  [/^(archeologie|bodem|ecologie|oo|omgevingstoets|water|veiligheid)/, "onderzoek"],
];

/** De rekentekst van een rapporttemplate met zijn module erbij, en uit welk rapport hij komt (rapportIcoon.ts). */
export function metModule(bron: string, templateId: string): string {
  const rapport = /^[a-z][a-z-]*$/.test(templateId) ? `//@rapport ${templateId}\n` : "";
  if (/^@(module|style)\b/m.test(bron)) return rapport + bron;
  const m = VAN_TEMPLATE.find(([re]) => re.test(templateId))?.[1];
  return m ? `@module ${m}\n${rapport}${bron}` : bron;
}

/** De module van een blad; null als het er geen heeft. */
export function moduleVan(bron: string): string | null {
  if (/^@style\s+specification\s*$/m.test(bron)) return "bestek";
  const m = /^@module\s+([a-z][a-z-]*)\s*$/m.exec(bron)?.[1];
  return m && m in MODULES ? m : null;
}
