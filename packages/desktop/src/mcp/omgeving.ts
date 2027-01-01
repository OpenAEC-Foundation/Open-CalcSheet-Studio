import i18next from "i18next";
import { SCHEMA_VERSIE, schemaVersieVan } from "@ifc-calc/core";
import { groepNaam, moduleNaam } from "../components/calc/moduleNaam";
import { useProjectStore, PROJECT_ID, RAPPORT_ID } from "../store/projectStore";
import { usePrintStore } from "../store/printStore";
import { useBureauStore } from "../store/bureauProfiel";
import { useModuleBibliotheek, type CatalogusModule } from "../store/moduleBibliotheek";
import { leesProjectBestand } from "../store/projectBestand";
import { templates } from "../templates";
import { getSetting, setSetting } from "../store";
import { projectInhoud } from "../hooks/useBestandActies";
import { bewaarOudeVersie } from "../tauri/fileOps";
import { applyTheme, applyTextSize, themeId, UNITS_DEFAULTS, type UnitsSettings } from "../components/settings/SettingsDialog";
import { STANDAARD_TAAL, changeLanguage } from "../i18n/config";
import { leesPad, zetOpPad } from "../rapport/pad";
import { normaliseerRapport } from "../rapport/model";
import { datumTekst } from "../rapport/revisies";
import { standaardTeksten } from "../rapport/standaardteksten";
import { documentToReport, projectToReport } from "../lib/documentToReport";
import { projectScope } from "../store/projectGegevens";
import { prijzenVan, rekenDoor } from "./rekenen";
import { kernApi, laadKern } from "../requirements/kern";
import { useIfcGeheugen, zorgVoorIfc } from "../requirements/model/ifcGeheugen";
import { bewaarEigenPakket, ingebouwdeNormen, laadEigenNormen, normpakketNu, useEigenNormen } from "../requirements/normen/normenBibliotheek";
import { leegBouwmodel } from "../store/bouwmodel";
import { useEigenTemplates } from "../requirements/templates/eigenTemplates";
import { inEenStap } from "../store/eenStap";
import { kiesbaar } from "../rekenen/matenKiezen";
import { neemMatenOver, startMaten, useMaten } from "../rekenen/matenApp";
import { appKoppeling, type SplitModus } from "./appKoppeling";
import { kanRapportPdfSchrijven } from "../tauri/rapportPdf";
import { bewaarIfcx, onthoudGeopend, OpslaanGeweigerd, vergeetGeopend } from "../tauri/geopendBestand";
import { huidigeAppVersie } from "../store/moduleVersie";
import { McpFout, type McpBibliotheekModule, type McpInstellingen, type McpOmgeving, type McpWeergave } from "./contracts";

/**
 * De API-tools op de echte app. Lezen gaat via `getState()`; het project
 * wijzigen alleen via de bestaande acties van de projectstore — niets eromheen —
 * zodat elke wijziging in de geschiedenis staat (Ctrl+Z) en het project op
 * "niet opgeslagen" zet, precies alsof de gebruiker het zelf deed. Bestanden,
 * instellingen, de modulebibliotheek en het afdrukken lopen via dezelfde
 * functies als de knoppen van de app.
 */

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const fs = () => import("@tauri-apps/plugin-fs");

/** Een bestand dat er niet is, wordt NOT_FOUND (404) in plaats van een interne fout. */
async function lees<T>(pad: string, doe: () => Promise<T>): Promise<T> {
  try {
    return await doe();
  } catch (e) {
    const melding = e instanceof Error ? e.message : String(e);
    if (/os error (2|3)\b|not found|cannot find|no such file/i.test(melding)) throw new McpFout("NOT_FOUND", `File not found: ${pad}`);
    throw e;
  }
}

function bestandsnaam(pad: string): string {
  return (pad.split(/[/\\]/).pop() ?? pad).replace(/\.[^.]+$/, "");
}

/**
 * Het pad bij de recente bestanden zetten, zoals useBestandActies (`onthoud`)
 * en useRecentFiles dat doen: bovenaan, hooguit tien, en de lijsten in de app
 * horen het via het event.
 */
async function onthoud(pad: string, schema: string | null): Promise<void> {
  const huidig = await getSetting<{ path: string }[]>("recentFiles", []);
  const nieuw = [
    { path: pad, name: bestandsnaam(pad), type: "report", timestamp: Date.now(), schema: schema ?? undefined },
    ...huidig.filter((f) => f.path !== pad),
  ].slice(0, 10);
  await setSetting("recentFiles", nieuw);
  window.dispatchEvent(new Event("recent-files-changed"));
}

function naarBase64(bytes: Uint8Array): string {
  let tekst = "";
  for (let i = 0; i < bytes.length; i += 0x8000) tekst += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(tekst);
}

function alsModule(m: CatalogusModule): McpBibliotheekModule {
  return {
    id: m.id,
    versie: m.versie,
    naam: m.naam,
    omschrijving: m.omschrijving,
    categorie: m.categorie,
    status: m.status,
    gepubliceerd: m.gepubliceerd,
    normen: m.normen,
    minimaleAppVersie: m.minimaleAppVersie,
  };
}

const SPLIT: Record<SplitModus, McpWeergave> = { c: "code", v: "visual", u: "output", cv: "code-visual", cu: "code-output", vu: "visual-output", cvu: "code-visual-output" };
const TERUG: Partial<Record<McpWeergave, SplitModus>> = Object.fromEntries(Object.entries(SPLIT).map(([m, w]) => [w, m as SplitModus]));

async function leesInstellingen(): Promise<McpInstellingen> {
  const [theme, language, textSize, units] = await Promise.all([
    getSetting<string>("theme", "light"),
    getSetting<string>("language", STANDAARD_TAAL),
    getSetting<string>("textSize", "standard"),
    getSetting<UnitsSettings>("units", UNITS_DEFAULTS),
  ]);
  return { theme: themeId(theme), language, textSize, units: { ...UNITS_DEFAULTS, ...units } };
}

export const liveOmgeving: McpOmgeving = {
  stand: () => {
    const s = useProjectStore.getState();
    return {
      projectId: s.projectId,
      projectNaam: s.projectNaam,
      bestandspad: s.bestandspad,
      gegevens: s.gegevens,
      exemplaren: s.exemplaren,
      activeId: s.activeId,
      dirty: s.dirty,
      verborgen: s.verborgen,
      vreemd: s.vreemd,
      rapport: s.rapport,
      stappenTerug: s.verleden.length,
      stappenVooruit: s.toekomst.length,
    };
  },
  sjabloon: (templateId) => (Object.prototype.hasOwnProperty.call(templates, templateId) ? templates[templateId] : undefined),
  moduleNaam,
  groepNaam,
  speciaal: { project: PROJECT_ID, rapport: RAPPORT_ID },
  bureauProfiel: () => useBureauStore.getState().profiel,

  acties: {
    voegToe: (templateId, basisNaam, source) => useProjectStore.getState().voegToe(templateId, basisNaam, source),
    voegPdfToe: (naam, pdf) => useProjectStore.getState().voegPdfToe(naam, pdf),
    zetPdf: (id, pdf) => useProjectStore.getState().zetPdf(id, pdf),
    zetBeeld: (id, naam, beeld) => useProjectStore.getState().zetBladBeeld(id, naam, beeld ?? undefined),
    voegEisenToe: (naam, eisen) => useProjectStore.getState().voegEisenToe(naam, eisen),
    zetEisen: (id, eisen) => useProjectStore.getState().zetEisen(id, eisen),
    dupliceer: (id) => useProjectStore.getState().dupliceer(id),
    verplaats: (id, richting) => useProjectStore.getState().verplaats(id, richting),
    hernoem: (id, naam) => useProjectStore.getState().hernoem(id, naam),
    verwijder: (id) => useProjectStore.getState().verwijder(id),
    selecteer: (id) => useProjectStore.getState().selecteer(id),
    zetBron: (id, source) => useProjectStore.getState().zetBron(id, source),
    zetWaarde: (id, naam, waarde) => useProjectStore.getState().zetWaarde(id, naam, waarde),
    zetGegeven: (naam, waarde) => useProjectStore.getState().zetGegeven(naam, waarde),
    zetProjectNaam: (naam) => useProjectStore.getState().zetProjectNaam(naam),
    zetVerborgen: (onderdeel, verborgen) => useProjectStore.getState().zetVerborgen(onderdeel, verborgen),
    zetRapportVeld: (pad, waarde) => useProjectStore.getState().zetRapportVeld(pad, waarde),
    // Een heel stuk rapport: daarna aanvullen tot een geldig rapport, net als bij openen.
    zetRapportDeel: (pad, waarde) =>
      useProjectStore.getState().werkRapportBij((r) =>
        normaliseerRapport(zetOpPad(r, leesPad(pad), waarde), datumTekst(new Date()), standaardTeksten),
      ),
    ongedaan: () => useProjectStore.getState().ongedaan(),
    opnieuw: () => useProjectStore.getState().opnieuw(),
  },

  maten: {
    kiesbaar: (id) => {
      const { exemplaren } = useProjectStore.getState();
      const top = exemplaren.find((e) => e.id === id);
      return top ? kiesbaar(exemplaren, top).map(({ id, naam }) => ({ id, naam })) : [];
    },
    start: (id, opties) => {
      if (useMaten.getState().bezig) return false;
      void startMaten(id, opties);
      return true;
    },
    stand: () => useMaten.getState(),
    neemOver: neemMatenOver,
  },

  bestanden: {
    beschikbaar: isTauri,
    nieuwProject: () => {
      useProjectStore.getState().nieuwProject();
      vergeetGeopend();
    },
    openProject: async (pad) => {
      const raw = await lees(pad, async () => (await fs()).readTextFile(pad));
      const store = useProjectStore.getState();
      store.laadProject(leesProjectBestand(raw, bestandsnaam(pad)));
      store.markeerOpgeslagen(pad);
      onthoudGeopend(pad, raw, projectInhoud);
      await onthoud(pad, schemaVersieVan(raw));
    },
    bewaarProject: async (pad) => {
      await bewaarOudeVersie(pad);
      // Het eigen bestand: samenvoegen met wat er nu staat. Een ander pad is uitdrukkelijk gekozen.
      try {
        await bewaarIfcx(pad, projectInhoud(), pad === useProjectStore.getState().bestandspad);
      } catch (e) {
        // Een ander wijzigde dezelfde plek, of het bestand is niet te lezen: niets geschreven.
        if (e instanceof OpslaanGeweigerd) throw new McpFout("CONFLICT", e.message);
        throw e;
      }
      useProjectStore.getState().markeerOpgeslagen(pad);
      await onthoud(pad, SCHEMA_VERSIE);
    },
    recent: async () => {
      const lijst = await getSetting<{ path: string; name: string; timestamp: number }[]>("recentFiles", []);
      return lijst.map((f) => ({ path: f.path, name: f.name, timestamp: f.timestamp }));
    },
    leesBase64: async (pad) => naarBase64(await lees(pad, async () => (await fs()).readFile(pad))),
    schrijfTekst: async (pad, tekst) => {
      await (await fs()).writeTextFile(pad, tekst);
    },
  },

  // De extensie Requirements (docs/requirements.md).
  requirements: {
    laad: async () => {
      await laadKern();
      await laadEigenNormen();
      await zorgVoorIfc();
    },
    kern: kernApi,
    model: () => useProjectStore.getState().bouwmodel ?? leegBouwmodel(),
    zetBouwmodel: (model) => useProjectStore.getState().zetBouwmodel(model),
    zetGegevens: (gegevens) => useProjectStore.getState().zetGegevens(gegevens),
    voegPlanToe: (bibliotheek, naam) => useProjectStore.getState().voegPlanToe(bibliotheek, naam),
    zetPlan: (id, plan) => useProjectStore.getState().zetPlan(id, plan),
    elementen: () => useIfcGeheugen.getState().elementen,
    voegOppervlakteToe: (naam) => useProjectStore.getState().voegOppervlakteToe(naam),
    zetOppervlakte: (id, oppervlakte) => useProjectStore.getState().zetOppervlakte(id, oppervlakte),
    voegPveToe: (naam, pve) => useProjectStore.getState().voegPveToe(naam, pve),
    zetPve: (id, pve) => useProjectStore.getState().zetPve(id, pve),
    voegBblToe: (naam, bbl) => useProjectStore.getState().voegBblToe(naam, bbl),
    zetBbl: (id, bbl) => useProjectStore.getState().zetBbl(id, bbl),
    voegEnergieToe: (naam, model) => useProjectStore.getState().voegEnergieToe(naam, model),
    zetEnergie: (id, model) => useProjectStore.getState().zetEnergie(id, model),
    voegOpleveringToe: (naam, dossier) => useProjectStore.getState().voegOpleveringToe(naam, dossier),
    zetOplevering: (id, dossier) => useProjectStore.getState().zetOplevering(id, dossier),
    voegQuickscanToe: (thema, naam, doc) => useProjectStore.getState().voegQuickscanToe(thema, naam, doc),
    zetQuickscan: (id, doc) => useProjectStore.getState().zetQuickscan(id, doc),
    voegRekenbladToe: (naam, bron) => useProjectStore.getState().voegToe("leeg", naam, bron),
    quickscanOphalen: async (doc) => (await import("../requirements/quickscan/bronnen")).haalQuickscan(doc),
    perceel: async (punt) => (await import("../requirements/quickscan/bronnen")).haalPerceel(punt),
    voegMarkdownToe: (naam, tekst) => useProjectStore.getState().voegMarkdownToe(naam, { bestandsnaam: "", tekst }),
    ruimten: () => useIfcGeheugen.getState().ruimten,
    vloeren: () => useIfcGeheugen.getState().vloeren,
    normpakket: (onderwerp) => normpakketNu(onderwerp),
    normpakketten: () => {
      const eigen = useProjectStore.getState().normpakketten?.pakketten ?? [];
      const alle = [...ingebouwdeNormen(), ...eigen, ...useEigenNormen.getState().pakketten];
      return alle.filter((p, i) => alle.findIndex((q) => q.id === p.id && q.versie === p.versie) === i);
    },
    normkeuze: () => useProjectStore.getState().normpakketten?.keuze ?? {},
    kiesNormpakket: (onderwerp, pakket) => useProjectStore.getState().kiesNormpakket(onderwerp, pakket),
    bewaarNormpakket: (pakket) => bewaarEigenPakket(pakket),
    eigenRapporttemplates: () => useEigenTemplates.getState().lijst,
    inEenStap,
    selecteer: (id) => useProjectStore.getState().selecteer(id),
  },

  bibliotheek: {
    catalogus: async (vernieuw) => {
      if (vernieuw || useModuleBibliotheek.getState().catalogus === null) await useModuleBibliotheek.getState().haalCatalogus();
      const s = useModuleBibliotheek.getState();
      return { modules: (s.catalogus ?? []).map(alsModule), fout: s.fout };
    },
    geinstalleerd: () =>
      Object.fromEntries(Object.entries(useModuleBibliotheek.getState().geinstalleerd).map(([id, m]) => [id, alsModule(m)])),
    appVersie: huidigeAppVersie,
    installeer: async (id) => {
      const m = useModuleBibliotheek.getState().catalogus?.find((x) => x.id === id);
      if (!m) return `module "${id}" is not in the catalog`;
      await useModuleBibliotheek.getState().installeer(m);
      const s = useModuleBibliotheek.getState();
      return s.geinstalleerd[id]?.versie === m.versie ? null : (s.fout ?? "unknown error");
    },
    verwijder: (id) => useModuleBibliotheek.getState().verwijder(id),
  },

  instellingen: {
    lees: leesInstellingen,
    zet: async (w) => {
      if (w.theme !== undefined) {
        applyTheme(w.theme);
        appKoppeling()?.setTheme(w.theme);
        await setSetting("theme", w.theme);
      }
      if (w.language !== undefined) {
        changeLanguage(w.language);
        await setSetting("language", w.language);
      }
      if (w.textSize !== undefined) {
        applyTextSize(w.textSize);
        await setSetting("textSize", w.textSize);
      }
      if (w.units !== undefined) {
        await setSetting("units", w.units);
        window.dispatchEvent(new CustomEvent("units-changed", { detail: w.units }));
      }
      return leesInstellingen();
    },
  },

  weergave: {
    huidige: () => {
      const app = appKoppeling();
      if (!app) return null;
      const p = usePrintStore.getState();
      const voorbeeld = p.voorbeeld ? (p.soort === "rapport" ? "report" : "sheets") : null;
      const weergave: McpWeergave = voorbeeld ? "print-preview" : app.activeView === "ifc" ? "ifc" : SPLIT[app.splitMode];
      return { weergave, voorbeeld };
    },
    kies: (w) => {
      const app = appKoppeling();
      if (!app) return "The app window is not ready.";
      const { activeId, exemplaren } = useProjectStore.getState();
      const blad = exemplaren.some((e) => e.id === activeId);
      const print = usePrintStore.getState();
      if (w === "print-preview") {
        app.setActiveView("default");
        if (activeId === RAPPORT_ID) print.toonVoorbeeld(null, "rapport");
        else print.toonVoorbeeld(blad ? [activeId] : null, "bladen");
        return null;
      }
      if (!blad) return "Open a sheet first (sheet_select): the project data form and the report have no code, drawing or IFC view.";
      print.sluitVoorbeeld();
      if (w === "ifc") {
        app.setActiveView("ifc");
        return null;
      }
      app.setActiveView("default");
      app.setSplitMode(TERUG[w]!);
      return null;
    },
  },

  afdruk: {
    start: (soort, selectie) => usePrintStore.getState().afdrukken(selectie, soort),
    rapportPdf: async (pad) => {
      if (!(await kanRapportPdfSchrijven())) {
        throw new McpFout("NOT_AVAILABLE", "This app cannot write the report PDF by itself (Windows, Linux or macOS desktop app only). Use the print tool and choose a PDF printer.");
      }
      if (usePrintStore.getState().bezig) throw new McpFout("CONFLICT", "The app is already printing. Try again when it has finished.");
      // Dezelfde weg als de knop Rapport (PDF): App.tsx zet de vellen klaar en schrijft ze weg.
      usePrintStore.getState().rapportNaarPdf(pad, true);
      await new Promise<void>((klaar) => {
        const stop = usePrintStore.subscribe((s) => {
          if (!s.bezig) {
            stop();
            klaar();
          }
        });
      });
      const { pdfGeschreven, pdfFout, pdfBytes } = usePrintStore.getState();
      if (pdfGeschreven !== pad) throw new McpFout("INTERNAL", `The report PDF was not written: ${pdfFout ?? "unknown reason"}`);
      return pdfBytes;
    },
    pdfViaEngine: async (ids, pad) => {
      const { exemplaren, gegevens, projectNaam } = useProjectStore.getState();
      const scope = projectScope(gegevens);
      const bladen = ids.map((id) => {
        const ex = exemplaren.find((e) => e.id === id)!;
        return { naam: ex.naam, nodes: rekenDoor(ex.source, ex.waarden, scope, ex.naam, "lezen", prijzenVan(gegevens)).nodes };
      });
      const report = bladen.length === 1 ? documentToReport(bladen[0].nodes, bladen[0].naam) : projectToReport(bladen, projectNaam, gegevens, { taal: i18next.language });
      const { invoke } = await import("@tauri-apps/api/core");
      try {
        return await invoke<number>("engine_save_pdf", { report, path: pad });
      } catch (e) {
        const melding = e instanceof Error ? e.message : String(e);
        if (/rapportengine/i.test(melding)) {
          throw new McpFout(
            "NOT_AVAILABLE",
            "This build lacks the optional report engine. On Windows or Linux, use report_export_pdf to write the full report with drawings without opening a dialog.",
          );
        }
        throw e;
      }
    },
  },
};
