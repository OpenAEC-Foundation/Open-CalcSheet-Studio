/**
 * De rapporttemplates die met de app meekomen, in de volgorde van de bibliotheek. Elk template
 * is een eigen JSON-bestand in ingebouwd/ (formaat in docs/rapporttemplates.md); een nieuw
 * bestand komt pas in de app als het hier ook staat. scripts/check-rapporttemplates.mjs
 * controleert dat elk bestand in de map hier staat en geldig is.
 *
 * Alle templates maken rekenbladen: tekst, invoer en formules in de rekentaal, geen formulieren.
 * Gebundeld in plaats van opgehaald, zoals de Library: de rekentekst hoort bij de rekentaal van
 * deze versie van de app.
 */
import oppervlakte from "./ingebouwd/oppervlakte.json" with { type: "json" };
import pveLeeg from "./ingebouwd/pve-leeg.json" with { type: "json" };
import pveWoning from "./ingebouwd/pve-woning.json" with { type: "json" };
import pveAppartement from "./ingebouwd/pve-appartement.json" with { type: "json" };
import pveKantoor from "./ingebouwd/pve-kantoor.json" with { type: "json" };
import bestek from "./ingebouwd/bestek.json" with { type: "json" };
import bblWoonfunctie from "./ingebouwd/bbl-woonfunctie.json" with { type: "json" };
import stikstofNieuwbouw from "./ingebouwd/stikstof-nieuwbouw.json" with { type: "json" };
import stikstofGroot from "./ingebouwd/stikstof-groot.json" with { type: "json" };
import stikstofVerbouw from "./ingebouwd/stikstof-verbouw.json" with { type: "json" };
import archeologie from "./ingebouwd/archeologie.json" with { type: "json" };
import oo from "./ingebouwd/oo.json" with { type: "json" };
import bodem from "./ingebouwd/bodem.json" with { type: "json" };
import ecologie from "./ingebouwd/ecologie.json" with { type: "json" };
import waterKlimaat from "./ingebouwd/water-klimaat.json" with { type: "json" };
import veiligheidGeluidLucht from "./ingebouwd/veiligheid-geluid-lucht.json" with { type: "json" };
import technischeOmschrijving from "./ingebouwd/technische-omschrijving.json" with { type: "json" };
import blvcPlan from "./ingebouwd/blvc-plan.json" with { type: "json" };
import vgPlan from "./ingebouwd/vg-plan.json" with { type: "json" };
import bengWoning from "./ingebouwd/beng-woning.json" with { type: "json" };
import bengAppartement from "./ingebouwd/beng-appartement.json" with { type: "json" };
import bengKantoor from "./ingebouwd/beng-kantoor.json" with { type: "json" };
import opleverdossier from "./ingebouwd/opleverdossier.json" with { type: "json" };
import haalbaarheidWoningbouw from "./ingebouwd/haalbaarheid-woningbouw.json" with { type: "json" };
import bouwaanvraagWoning from "./ingebouwd/bouwaanvraag-woning.json" with { type: "json" };
import omgevingstoetsGraafwerk from "./ingebouwd/omgevingstoets-graafwerk.json" with { type: "json" };
import uitvoering from "./ingebouwd/uitvoering.json" with { type: "json" };
import bestekEnOplevering from "./ingebouwd/bestek-en-oplevering.json" with { type: "json" };
import kostenraming from "./ingebouwd/kostenraming.json" with { type: "json" };
import grondbalans from "./ingebouwd/grondbalans.json" with { type: "json" };
import parkeerbalans from "./ingebouwd/parkeerbalans.json" with { type: "json" };
import stellplatznachweis from "./ingebouwd/stellplatznachweis.json" with { type: "json" };
import hemelwater from "./ingebouwd/hemelwater.json" with { type: "json" };

/** Ongelezen: rapporttemplates.ts controleert ze (INGEBOUWD). */
export const INGEBOUWDE_BESTANDEN: Record<string, unknown> = {
  "haalbaarheid-woningbouw.json": haalbaarheidWoningbouw,
  "bouwaanvraag-woning.json": bouwaanvraagWoning,
  "omgevingstoets-graafwerk.json": omgevingstoetsGraafwerk,
  "uitvoering.json": uitvoering,
  "bestek-en-oplevering.json": bestekEnOplevering,
  "oppervlakte.json": oppervlakte,
  "pve-leeg.json": pveLeeg,
  "pve-woning.json": pveWoning,
  "pve-appartement.json": pveAppartement,
  "pve-kantoor.json": pveKantoor,
  "technische-omschrijving.json": technischeOmschrijving,
  "bestek.json": bestek,
  "bbl-woonfunctie.json": bblWoonfunctie,
  "stikstof-nieuwbouw.json": stikstofNieuwbouw,
  "stikstof-groot.json": stikstofGroot,
  "stikstof-verbouw.json": stikstofVerbouw,
  "archeologie.json": archeologie,
  "oo.json": oo,
  "bodem.json": bodem,
  "ecologie.json": ecologie,
  "water-klimaat.json": waterKlimaat,
  "veiligheid-geluid-lucht.json": veiligheidGeluidLucht,
  "blvc-plan.json": blvcPlan,
  "vg-plan.json": vgPlan,
  "beng-woning.json": bengWoning,
  "beng-appartement.json": bengAppartement,
  "beng-kantoor.json": bengKantoor,
  "opleverdossier.json": opleverdossier,
  "kostenraming.json": kostenraming,
  "grondbalans.json": grondbalans,
  "parkeerbalans.json": parkeerbalans,
  "stellplatznachweis.json": stellplatznachweis,
  "hemelwater.json": hemelwater,
};
