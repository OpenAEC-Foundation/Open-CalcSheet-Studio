/**
 * Rapporttemplates in de app: toepassen op het open project en een blad of het rapport als
 * eigen template bewaren. De regels staan in rapporttemplates.ts; dit is alleen de koppeling met
 * de projectstore, de kern en de eigen templates.
 */
import i18next from "../../i18n/config";
import { componenten, moduleRapporten } from "../../store/componenten";
import { vulRapport } from "../../store/moduleRapport";
import { useProjectStore } from "../../store/projectStore";
import { isRequirementsBlad } from "../../store/spreadsheetBlad";
import { kernApi, laadKern } from "../kern";
import type { Context } from "../typen";
import { bereidGenererenVoor, genereerBblBladNu, rapportInvoer } from "../genereren/inApp";
import { bblRapportBladen } from "../genereren/bblRapport";
import { koppelIngeslotenModel } from "../../model/modelEnBouwplaats";
import { ingebouwdeNormen, normpakketNu } from "../normen/normenBibliotheek";
import { useEigenTemplates } from "./eigenTemplates";
import { eigenTemplateUit, inTaal, pasTemplateToe, type AangemaaktBlad, type RapportTemplate, type TemplateDoel } from "./rapporttemplates";

/** De grens voor de vrije hoogte uit het normpakket voor de Bbl-toets op ruimten, met zijn bron; null zonder. */
function hoogteEisUitPakket(): { waarde: number; bron: string } | null {
  // Zonder keuze in het project rekent de Bbl-toets met het ingebouwde pakket; hier dus ook.
  const pakket = normpakketNu("bbl-ruimten") ?? ingebouwdeNormen().find((p) => p.onderwerp === "bbl-ruimten");
  const w = pakket?.waarden.find((x) => x.id === "verblijfsgebied_hoogte_m" && x.eenheid === "m");
  return pakket && w ? { waarde: w.waarde, bron: [pakket.titel, w.bron].filter(Boolean).join(", ") } : null;
}

/**
 * Voert `doe` uit als één stap in de geschiedenis: elke store-actie zet een eigen stap, maar een
 * samengesteld template hoort in één keer ongedaan te maken. Alleen de eerste nieuwe stap (de
 * stand van vóór het template) blijft.
 */
export function inEenStap<T>(doe: () => T): T {
  const voor = new Set(useProjectStore.getState().verleden);
  try {
    return doe();
  } finally {
    useProjectStore.setState((s) => {
      const eerste = s.verleden.findIndex((p) => !voor.has(p));
      return eerste < 0 ? {} : { verleden: s.verleden.filter((p, i) => voor.has(p) || i === eerste) };
    });
  }
}

/** De projectstore als doel van een template. */
function storeDoel(): TemplateDoel {
  const s = () => useProjectStore.getState();
  return {
    kern: kernApi,
    voegPlanToe: (bibliotheek, naam) => s().voegPlanToe(bibliotheek, naam),
    zetPlan: (id, plan) => s().zetPlan(id, plan),
    voegOppervlakteToe: (naam) => s().voegOppervlakteToe(naam),
    zetOppervlakte: (id, doc) => s().zetOppervlakte(id, doc),
    voegPveToe: (naam, pve) => s().voegPveToe(naam, pve),
    zetPve: (id, pve) => s().zetPve(id, pve),
    voegBblToe: (naam, bbl) => s().voegBblToe(naam, bbl),
    zetBbl: (id, bbl) => s().zetBbl(id, bbl),
    voegEnergieToe: (naam, model) => s().voegEnergieToe(naam, model),
    voegOpleveringToe: (naam, dossier) => s().voegOpleveringToe(naam, dossier),
    voegQuickscanToe: (thema, naam, doc) => s().voegQuickscanToe(thema, naam, doc),
    voegRekenbladToe: (naam, bron) => {
      const id = s().voegToe("leeg", naam, bron);
      // Precies de naam van het rapport, zonder volgnummer erachter als hij nog vrij is.
      if (!s().exemplaren.some((e) => e.id !== id && e.naam === naam)) s().hernoem(id, naam);
      return id;
    },
  };
}

/** De projectgegevens en de feiten uit het model, zoals de editors ze aan de kern geven. */
function projectContext(): Context {
  const s = useProjectStore.getState();
  return { gegevens: s.gegevens as unknown as Record<string, string>, feiten: s.bouwmodel?.feiten ?? null };
}

/**
 * Zet de bladen van een template achteraan in het open rapport, als één stap, en opent het
 * eerste. Met `alsRapport` (een titel) komen ze in een nieuw rapport in het project, dat dan
 * open staat (store: voegRapportToe). Laadt eerst de kern. Gooit met de reden als het template
 * niet kan; het project is dan niet veranderd.
 *
 * Een template met `uitModel` wordt in dezelfde stap uit het IFC-model van het project
 * gegenereerd: vóór de bladen van het template komen rekenbladen met de uitgangspunten, een
 * plattegrond per bouwlaag, een doorsnede en de vrije hoogte (genereren/bblRapport.ts). Is er
 * geen model (of geen ruimten erin), dan komen alleen de bladen van het template. Een eigen
 * template met een Bbl-toets als formulier vult die toets ook uit het model.
 */
export async function voegTemplateToe(t: RapportTemplate, alsRapport?: string): Promise<AangemaaktBlad[]> {
  await laadKern();
  const model = t.uitModel ? (await bereidGenererenVoor()).model : null;
  let nieuw: AangemaaktBlad[];
  let hernoemd = false;
  try {
    nieuw = inEenStap(() => {
      const taal = i18next.language;
      if (alsRapport) useProjectStore.getState().voegRapportToe(alsRapport);
      else {
        // Het eerste rapport in een leeg project: het open rapport krijgt de naam van wat erin komt.
        const s = useProjectStore.getState();
        const naam = inTaal(t.naam, taal);
        if (s.exemplaren.length === 0 && s.rapporten.length <= 1 && naam && s.rapport.titel !== naam) {
          s.hernoemRapport(s.rapportId, naam);
          hernoemd = true;
        }
      }
      // De rekenbladen van het rapport: tekst, plattegronden en tabellen die het model volgen.
      const vooraf: AangemaaktBlad[] = !model ? [] : bblRapportBladen({
        bestandsnaam: model.bestandsnaam, datum: new Date().toLocaleDateString(taal), taal, ...rapportInvoer(model),
        hoogteEis: hoogteEisUitPakket(),
      }).map((b) => ({ id: storeDoel().voegRekenbladToe(b.naam, b.bron), soort: "rekenblad" as const }));
      const bladen = pasTemplateToe(t, storeDoel(), projectContext(), taal);
      if (model) for (const b of bladen) if (b.soort === "bbl") genereerBblBladNu(b.id, model);
      return [...vooraf, ...bladen];
    });
  } catch (err) {
    // Het nieuwe rapport stond er al; zonder bladen heeft het geen zin.
    if (alsRapport || hernoemd) useProjectStore.getState().ongedaan();
    throw err;
  }
  if (nieuw.length > 1) useProjectStore.getState().selecteer(nieuw[0].id);
  // De plattegronden lezen het model van het scherm Model: staat het model alleen in het project
  // zelf, dan wordt het daar ook gekoppeld.
  if (model) void koppelIngeslotenModel().catch((err) => console.warn("Het model koppelen voor de aanzichten mislukt:", err));
  return nieuw;
}

/**
 * Zet een compleet rapport in het project: de bladen van de module met alles eronder, en het
 * rapport eromheen met de titel, de teksten en de belastingklassen van de module
 * (store/moduleRapport.ts). Als nieuw rapport, of in het open rapport als dat nog leeg is; staan
 * daar al bladen, dan komen alleen de bladen erbij en blijft het rapport zoals het is. Eén stap
 * ongedaan maken. Geeft het id van het bovenste blad, of null als de module er niet (meer) is.
 */
export function voegCompleetRapportToe(moduleId: string, alsRapport: boolean): string | null {
  const component = componenten[moduleId];
  const rapport = moduleRapporten[moduleId];
  if (!component || !rapport) return null;
  return inEenStap(() => {
    const s = () => useProjectStore.getState();
    const leeg = s().exemplaren.length === 0;
    if (alsRapport) s().voegRapportToe(inTaal(rapport.titel, i18next.language));
    const id = s().voegComponentToe(moduleId, inTaal(component.delen[0].naam, i18next.language), component);
    if (alsRapport || leeg) useProjectStore.setState((p) => ({ rapport: vulRapport(p.rapport, rapport) }));
    return id;
  });
}

/**
 * Genereert een Bbl-blad (opnieuw) uit het model, als één stap. Geeft het aantal ruimten uit het
 * model; gooit met de reden als er niets te genereren valt.
 */
export async function genereerBblBlad(id: string): Promise<number> {
  const v = await bereidGenererenVoor();
  if (!v.model) throw new Error(v.fout);
  const model = v.model;
  return inEenStap(() => genereerBblBladNu(id, model));
}

/** Bewaart één Requirements-blad als eigen template, met de naam van het blad. */
export function bewaarBladAlsTemplate(id: string): RapportTemplate | null {
  const ex = useProjectStore.getState().exemplaren.find((e) => e.id === id);
  if (!ex || !isRequirementsBlad(ex)) return null;
  return bewaar([ex], ex.naam);
}

/** Bewaart alle Requirements-bladen van het project, in hun volgorde, als één samengesteld template. */
export function bewaarRapportAlsTemplate(naam: string): RapportTemplate | null {
  return bewaar(useProjectStore.getState().exemplaren.filter(isRequirementsBlad), naam);
}

/** Of het project Requirements-bladen heeft om als template te bewaren. */
export const heeftRequirementsBladen = (exemplaren: readonly { templateId?: string }[]) => exemplaren.some(isRequirementsBlad);

function bewaar(bladen: Parameters<typeof eigenTemplateUit>[0], naam: string): RapportTemplate | null {
  const eigen = useEigenTemplates.getState();
  const t = eigenTemplateUit(bladen, naam, eigen.lijst.map((x) => x.id));
  if (t) eigen.bewaar(t);
  return t;
}
