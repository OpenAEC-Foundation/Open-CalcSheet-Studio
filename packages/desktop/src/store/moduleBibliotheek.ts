import { create } from "zustand";
import { getSetting, setSetting } from "../store";
import { templates } from "../templates";
import { componenten, moduleRapporten } from "./componenten";
import { moduleRapportFout, type ModuleRapport } from "./moduleRapport";
import { ingebouwdeComponenten, ingebouwdeRapporten } from "../templates/onderdelen";
import { componentFout, type Component } from "./bladBoom";
import { modulesPerTemplate, normLabels, type ModuleStatus } from "../components/calc/projectTree";
import i18next from "i18next";
import { IN_WERKPLEK, nietInWerkplek } from "../werkplek/werkplek";
import { huidigeAppVersie, pastBijApp, teOudMelding, vergelijkVersie } from "./moduleVersie";

export { vergelijkVersie };

/**
 * De online modulebibliotheek: rekenmodules uit de openbare repository
 * OpenAEC-Foundation/Open-CalcSheet-Studio-modules. De catalogus
 * (index.json) wordt opgehaald als je het tabblad opent; een geïnstalleerde
 * module wordt met blad en beeld bewaard in de instellingen, zodat hij ook
 * zonder internet werkt.
 *
 * Een geïnstalleerde module komt in de gewone catalogus terecht: `templates`
 * krijgt zijn rekentekst en `modulesPerTemplate` zijn naam en status. Heeft
 * een ingebouwde module hetzelfde id (zoals de balklaag), dan vervangt de
 * versie uit de bibliotheek de ingebouwde rekentekst voor nieuwe bladen;
 * bestaande bladen houden hun eigen kopie.
 */

export const BIBLIOTHEEK_REPO = "https://github.com/OpenAEC-Foundation/Open-CalcSheet-Studio-modules";
const RAW = "https://raw.githubusercontent.com/OpenAEC-Foundation/Open-CalcSheet-Studio-modules/main";
const INSTELLING = "moduleBibliotheek";

export interface Tweetalig {
  nl: string;
  en: string;
}

/** Een module zoals index.json hem beschrijft. */
export interface CatalogusModule {
  id: string;
  versie: string;
  naam: Tweetalig;
  omschrijving: Tweetalig;
  categorie: string;
  status: ModuleStatus;
  gepubliceerd: boolean;
  normen: string[];
  map: string;
  blad: string;
  beeld: string;
  minimaleAppVersie: string;
}

/** Een geïnstalleerde module: de beschrijving plus blad en beeld. */
export interface GeinstalleerdeModule extends CatalogusModule {
  bron: string;
  /** Het beeld als data-URL, zodat het ook zonder internet werkt. */
  beeldData: string | null;
  /** Een module van meer bladen in lagen (store/bladBoom.ts); `bron` is dan het bovenste blad. */
  component?: Component;
  /** Het complete rapport dat deze module kan maken (store/moduleRapport.ts). */
  rapport?: ModuleRapport;
}

/** Het beeld van een module in de online bibliotheek, voor hij is geïnstalleerd. */
export const bibliotheekBeeld = (m: CatalogusModule) => (IN_WERKPLEK ? "" : `${RAW}/${m.map}/${m.beeld}`);

/** De melding in de taal van de app als een module een nieuwere app vraagt. */
export const teOudTekst = (m: { minimaleAppVersie: string }) => {
  const tekst = i18next.t("werkruimte:kiezer.online.teOud", { vereist: m.minimaleAppVersie, huidig: huidigeAppVersie(), defaultValue: "" });
  return tekst || teOudMelding(m.minimaleAppVersie);
};

/** De ingebouwde rekenteksten, om bij verwijderen naar terug te kunnen. */
const ingebouwd: Record<string, string> = { ...templates };

/** Zet een geïnstalleerde module in de catalogus van de app. */
function registreer(m: GeinstalleerdeModule) {
  templates[m.id] = m.bron;
  if (m.component) componenten[m.id] = m.component;
  else delete componenten[m.id];
  if (m.rapport) moduleRapporten[m.id] = m.rapport;
  else delete moduleRapporten[m.id];
  modulesPerTemplate[m.id] = {
    templateId: m.id,
    label: m.naam.nl,
    namen: m.naam,
    status: m.status,
    categorie: modulesPerTemplate[m.id]?.categorie ?? m.categorie,
    normen: normLabels(m.normen),
  };
}

function afmelden(id: string) {
  if (ingebouwdeComponenten[id]) componenten[id] = ingebouwdeComponenten[id];
  else delete componenten[id];
  if (ingebouwdeRapporten[id]) moduleRapporten[id] = ingebouwdeRapporten[id];
  else delete moduleRapporten[id];
  if (ingebouwd[id] !== undefined) templates[id] = ingebouwd[id];
  else {
    delete templates[id];
    delete modulesPerTemplate[id];
  }
}

async function alsDataUrl(url: string): Promise<string | null> {
  try {
    const antwoord = await fetch(url);
    if (!antwoord.ok) return null;
    const blob = await antwoord.blob();
    return await new Promise((klaar) => {
      const lezer = new FileReader();
      lezer.onload = () => klaar(typeof lezer.result === "string" ? lezer.result : null);
      lezer.onerror = () => klaar(null);
      lezer.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

interface ModuleBibliotheek {
  geinstalleerd: Record<string, GeinstalleerdeModule>;
  /**
   * Bewaarde modules die een nieuwere app vragen dan deze. Ze staan niet in de catalogus van de
   * app en vervangen geen ingebouwde module; ze blijven bewaard tot de app is bijgewerkt.
   */
  teNieuw: Record<string, GeinstalleerdeModule>;
  catalogus: CatalogusModule[] | null;
  laden: boolean;
  fout: string | null;
  /** Het id van de module die nu wordt geïnstalleerd. */
  bezig: string | null;
  haalCatalogus: () => Promise<void>;
  installeer: (m: CatalogusModule) => Promise<void>;
  /** Installeert een module uit een bestand op schijf (`.ocsmodule`); geeft de fout, of null. */
  installeerBestand: (tekst: string) => { id: string } | { fout: string };
  verwijder: (id: string) => void;
}

export const useModuleBibliotheek = create<ModuleBibliotheek>((set, get) => ({
  geinstalleerd: {},
  teNieuw: {},
  catalogus: null,
  laden: false,
  fout: null,
  bezig: null,

  haalCatalogus: async () => {
    // De catalogus staat op GitHub: geen netwerk in de werkplek. Geïnstalleerde modules werken wel.
    if (IN_WERKPLEK) {
      set({ laden: false, fout: nietInWerkplek(i18next.t("werkruimte:werkplek.onlineBibliotheek")) });
      return;
    }
    set({ laden: true, fout: null });
    try {
      const antwoord = await fetch(`${RAW}/index.json`, { cache: "no-store" });
      if (!antwoord.ok) throw new Error(`HTTP ${antwoord.status}`);
      const index = (await antwoord.json()) as { formaat: number; modules: CatalogusModule[] };
      set({ catalogus: index.modules ?? [], laden: false });
    } catch (err) {
      set({ laden: false, fout: (err as Error).message });
    }
  },

  installeer: async (m) => {
    if (IN_WERKPLEK) {
      set({ fout: nietInWerkplek(i18next.t("werkruimte:werkplek.onlineBibliotheek")) });
      return;
    }
    // Vóór alles: een module voor een nieuwere app raakt niets aan, ook de oude versie niet.
    if (!pastBijApp(m.minimaleAppVersie)) {
      set({ fout: teOudTekst(m) });
      return;
    }
    set({ bezig: m.id, fout: null });
    try {
      const antwoord = await fetch(`${RAW}/${m.map}/${m.blad}`, { cache: "no-store" });
      if (!antwoord.ok) throw new Error(`HTTP ${antwoord.status}`);
      const bron = await antwoord.text();
      const beeldData = await alsDataUrl(`${RAW}/${m.map}/${m.beeld}`);
      const module: GeinstalleerdeModule = { ...m, bron, beeldData };
      registreer(module);
      const geinstalleerd = { ...get().geinstalleerd, [m.id]: module };
      set({ geinstalleerd, bezig: null });
      bewaar();
    } catch (err) {
      set({ bezig: null, fout: (err as Error).message });
    }
  },

  installeerBestand: (tekst) => {
    let m: Partial<GeinstalleerdeModule>;
    try { m = JSON.parse(tekst) as Partial<GeinstalleerdeModule>; } catch (err) { return { fout: (err as Error).message }; }
    const tweetalig = (w: unknown): w is Tweetalig => typeof (w as Tweetalig)?.nl === "string" && typeof (w as Tweetalig)?.en === "string";
    if (!m || typeof m.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id) || !tweetalig(m.naam)) return { fout: "id, naam" };
    // Een ingebouwde module vervang je niet met een bestand.
    if (ingebouwd[m.id] !== undefined) return { fout: m.id };
    if (typeof m.minimaleAppVersie === "string" && !pastBijApp(m.minimaleAppVersie)) return { fout: teOudTekst({ minimaleAppVersie: m.minimaleAppVersie }) };
    const fout = m.component ? componentFout(m.component) : typeof m.bron === "string" && m.bron.trim() ? null : "bron";
    const rapportFout = m.rapport ? moduleRapportFout(m.rapport) : null;
    if (fout || rapportFout) return { fout: (fout || rapportFout)! };
    const module: GeinstalleerdeModule = {
      id: m.id,
      versie: typeof m.versie === "string" ? m.versie : "0",
      naam: m.naam,
      omschrijving: tweetalig(m.omschrijving) ? m.omschrijving : { nl: "", en: "" },
      categorie: typeof m.categorie === "string" ? m.categorie : "overig",
      status: m.status === "controleren" || m.status === "gereed" || m.status === "raming" ? m.status : "concept",
      gepubliceerd: m.gepubliceerd === true,
      normen: Array.isArray(m.normen) ? m.normen.filter((n): n is string => typeof n === "string") : [],
      map: "", blad: "", beeld: "", minimaleAppVersie: typeof m.minimaleAppVersie === "string" ? m.minimaleAppVersie : "",
      bron: m.component ? m.component.delen[0].blad : m.bron!,
      beeldData: typeof m.beeldData === "string" && m.beeldData.startsWith("data:image/") ? m.beeldData : null,
      ...(m.component ? { component: m.component } : {}),
      ...(m.rapport ? { rapport: m.rapport } : {}),
    };
    registreer(module);
    const geinstalleerd = { ...get().geinstalleerd, [module.id]: module };
    set({ geinstalleerd });
    bewaar();
    return { id: module.id };
  },

  verwijder: (id) => {
    afmelden(id);
    const geinstalleerd = { ...get().geinstalleerd };
    delete geinstalleerd[id];
    set({ geinstalleerd });
    bewaar();
  },
}));

/** Alles wat bewaard hoort: de modules die werken en die op een nieuwere app wachten. */
function bewaar() {
  const s = useModuleBibliotheek.getState();
  void setSetting(INSTELLING, { ...s.teNieuw, ...s.geinstalleerd });
}

/**
 * De bewaarde modules terug in de catalogus van de app. Een module die een nieuwere app vraagt
 * (de app is teruggezet, of de instellingen komen van een andere computer) wordt niet
 * geregistreerd: de ingebouwde module met dat id blijft gelden.
 */
export function herstelModules(opgeslagen: Record<string, GeinstalleerdeModule> | null | undefined): void {
  const heel = Object.entries(opgeslagen ?? {}).filter(([, m]) => m && typeof m.bron === "string" && typeof m.id === "string" && (!m.component || !componentFout(m.component)) && (!m.rapport || !moduleRapportFout(m.rapport)));
  const geldig = Object.fromEntries(heel.filter(([, m]) => pastBijApp(m.minimaleAppVersie)));
  const teNieuw = Object.fromEntries(heel.filter(([, m]) => !pastBijApp(m.minimaleAppVersie)));
  for (const m of Object.values(geldig)) registreer(m);
  useModuleBibliotheek.setState({ geinstalleerd: geldig, teNieuw });
}

// Bij het opstarten: de geïnstalleerde modules terug in de catalogus.
void getSetting<Record<string, GeinstalleerdeModule>>(INSTELLING, {}).then(herstelModules);
