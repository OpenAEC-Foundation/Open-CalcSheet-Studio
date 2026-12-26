import { pastBijApp } from "../../store/moduleVersie";
import { useEffect, useMemo, useState } from "react";
import { useWizard } from "../../modules/wizardStand";
import { useTranslation } from "react-i18next";
import i18next from "../../i18n/config";
import { isNederlands } from "../../i18n/talen";
import Modal from "../Modal";
import {
  moduleCatalogus,
  bibliotheek,
  normLabels,
  type TreeNode,
} from "./projectTree";
import { templates } from "../../templates";
import { TEKEN_BLAD } from "../../store/tekenBlad";
import { useModuleKiezer, type KiezerTab } from "../../store/moduleKiezer";
import { useProjectStore } from "../../store/projectStore";
import { voegLeegMarkdownToe, voegMarkdownBestandToe } from "./markdownBlad";
import { voegRtfToe } from "./koppelingen";
import { JUPYTER_BLAD } from "../../store/jupyterBlad";
import { voegLeegJupyterToe } from "./jupyterBlad";
import { MARIMO_BLAD } from "../../store/marimoBlad";
import { voegLeegMarimoToe } from "./marimoBlad";
import {
  useModuleBibliotheek,
  vergelijkVersie,
  teOudTekst,
  bibliotheekBeeld,
  BIBLIOTHEEK_REPO,
  type CatalogusModule,
  type GeinstalleerdeModule,
  type Tweetalig,
} from "../../store/moduleBibliotheek";
import { moduleRapporten } from "../../store/componenten";
import ModuleAfbeelding from "./ModuleAfbeelding";
import LokaleNormen from "./LokaleNormen";
import TemplateKiezer, { COMPLEET_KEUZE, TEMPLATE_KEUZE, useTemplateTreffers, voegKeuzeToe } from "../../requirements/templates/TemplateKiezer";
import { INGEBOUWD, landenVan } from "../../requirements/templates/rapporttemplates";
import { useEigenTemplates } from "../../requirements/templates/eigenTemplates";
import { LANDEN } from "../../rapport/normen/landen";
import { inTaal as inRapportTaal } from "../../rapport/meertalig";
import { openBuiten } from "../../werkplek/werkplek";
import "../settings/SettingsDialog.css";
import "./ProjectBrowser.css";
import "./ModuleKiezer.css";

/**
 * Het scherm "Module toevoegen", geopend vanuit het lint.
 *
 * Tabbladen: de rekenmodules per materiaal, met hun status; de bibliotheek
 * met naslagbladen (normuitwerkingen, boeken, voorbeelden); de online
 * modulebibliotheek om modules te installeren of bij te werken; en de lokale
 * normbestanden. Een klik kiest, een dubbelklik of Toevoegen zet het blad in
 * het project; het scherm sluit dan en de projectlijst vraagt meteen om een naam.
 */

/** Tekst in de taal van de app, uit een tweetalig veld. */
const inTaal = (w: Tweetalig) => (isNederlands(i18next.language) ? w.nl : w.en) || w.nl;

type Item = Extract<TreeNode, { kind: "item" }>;
interface Groep {
  id: string;
  label: string;
  items: Item[];
  subgroepen: Groep[];
  bronUrl?: string;
}

/** De `t` van de werkruimte-vertalingen, met het catalogus-label als terugval. */
type Vertaler = (sleutel: string, opties: { defaultValue: string }) => string;

/**
 * De naam van een module of groep in de taal van de app. Een module heeft zijn
 * sleutel op sjabloon-id (net als in de projectboom), een groep op id. Zonder
 * vertaling blijft het Nederlandse label uit de catalogus staan.
 */
function catalogusNaam(tw: Vertaler, node: TreeNode): string {
  if (node.kind === "item" && node.namen) return inTaal(node.namen);
  return node.kind === "item"
    ? tw(`catalogus.modules.${node.templateId ?? node.id}`, { defaultValue: node.label })
    : tw(`catalogus.groepen.${node.id}`, { defaultValue: node.label });
}

/** Een categorie uit de catalogus als groep: eigen items plus subcategorieën. */
function naarGroep(node: TreeNode, tw: Vertaler): Groep | null {
  if (node.kind === "item") return null;
  const items = node.children.filter((c): c is Item => c.kind === "item");
  const subgroepen = node.children.map((c) => naarGroep(c, tw)).filter((g): g is Groep => g !== null);
  return { id: node.id, label: catalogusNaam(tw, node), items, subgroepen, bronUrl: node.kind === "category" ? node.bronUrl : undefined };
}

/**
 * Zoek ook op de groepsnaam, zodat bijvoorbeeld "staal" alle staalmodules toont, en op
 * de normen van een module ("1993-1-8"). Gezocht wordt in de namen zoals ze in beeld
 * staan, dus in de taal van de app. Met een gekozen norm blijven alleen de modules over
 * die die norm gebruiken.
 */
function filter(groep: Groep, zoek: string, tw: Vertaler, norm: string | null = null): Groep | null {
  const opNorm = (i: Item) => !norm || normLabels(i.normen).includes(norm);
  const opZoek = (i: Item) => !zoek || groep.label.toLowerCase().includes(zoek)
    || [catalogusNaam(tw, i), ...normLabels(i.normen)].some((x) => x.toLowerCase().includes(zoek));
  if (!zoek && !norm) return groep;
  const items = groep.items.filter((i) => opNorm(i) && opZoek(i));
  const subgroepen = groep.subgroepen.map((g) => filter(g, groep.label.toLowerCase().includes(zoek) ? "" : zoek, tw, norm)).filter((g): g is Groep => g !== null);
  return items.length || subgroepen.length ? { ...groep, items, subgroepen } : null;
}

/** Alle normen van de modules in de catalogus, in de volgorde van `normLabels`. */
function normenVan(nodes: TreeNode[]): string[] {
  const alle = (l: TreeNode[]): string[] => l.flatMap((n) => (n.kind === "item" ? [...(n.normen ?? [])] : alle(n.children)));
  return normLabels(alle(nodes));
}

/**
 * De labels met de normen van een module. Op een tegel kiest een klik op een label die
 * norm als filter; de tegel zelf blijft de knop om de module te kiezen.
 */
function NormLabels({ normen, actief, onNorm }: { normen: readonly string[]; actief: string | null; onNorm?: (norm: string) => void }) {
  const { t: tw } = useTranslation("werkruimte");
  const labels = normLabels(normen);
  if (labels.length === 0) return null;
  return (
    <span className="mk-norm-labels" aria-label={tw("kiezer.normen.uitleg")}>
      {labels.map((n) => (
        <span
          key={n}
          className={`mk-norm-label${actief === n ? " actief" : ""}${onNorm ? "" : " vast"}`}
          title={onNorm ? tw("kiezer.normen.filter", { norm: n }) : undefined}
          onClick={onNorm ? (e) => { e.stopPropagation(); onNorm(n); } : undefined}
          onDoubleClick={onNorm ? (e) => e.stopPropagation() : undefined}
        >
          {n}
        </span>
      ))}
    </span>
  );
}

/** De normen als filter boven de modules: een klik toont alleen de modules volgens die norm. */
function NormFilter({ normen, actief, onNorm }: { normen: string[]; actief: string | null; onNorm: (norm: string | null) => void }) {
  const { t: tw } = useTranslation("werkruimte");
  if (normen.length === 0) return null;
  return (
    <div className="mk-norm-filter" role="group" aria-label={tw("kiezer.normen.kop")}>
      <button type="button" className={`mk-norm-label${actief === null ? " actief" : ""}`} aria-pressed={actief === null}
        title={tw("kiezer.normen.wis")} onClick={() => onNorm(null)}>
        {tw("kiezer.normen.alle")}
      </button>
      {normen.map((n) => (
        <button key={n} type="button" className={`mk-norm-label${actief === n ? " actief" : ""}`} aria-pressed={actief === n}
          title={actief === n ? tw("kiezer.normen.wis") : tw("kiezer.normen.filter", { norm: n })}
          onClick={() => onNorm(actief === n ? null : n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

const aantal = (g: Groep): number => g.items.length + g.subgroepen.reduce((s, sg) => s + aantal(sg), 0);

const openNormBron = openBuiten;

/**
 * De beelden van de tegels buiten de catalogus: de naam van het bestand in
 * assets/module-beelden. scripts/check-modulebeelden.mjs leest deze lijst.
 */
const TEGEL_BEELD = {
  tekening: "tekenblad",
  fem: "fem-project",
  jupyter: "jupyter",
  marimo: "marimo",
  markdown: "markdown",
  markdownImport: "markdown-import",
} as const;

/** De tabbladen; hun namen staan in werkruimte.json onder kiezer.tabs. */
const TABS: readonly KiezerTab[] = ["modules", "rapporten", "bibliotheek", "online", "normbestanden"];
type TabId = KiezerTab;

/**
 * De catalogus met de geïnstalleerde modules uit de online bibliotheek erbij.
 * Heeft een ingebouwde module hetzelfde id, dan krijgt die tegel de versie en
 * het beeld uit de bibliotheek; een nieuwe module komt in zijn categorie, of
 * in een nieuwe groep als die categorie er nog niet is.
 */
function metBibliotheek(catalogus: TreeNode[], geinstalleerd: Record<string, GeinstalleerdeModule>): TreeNode[] {
  const lijst = Object.values(geinstalleerd);
  if (lijst.length === 0) return catalogus;
  const kopie: TreeNode[] = catalogus.map((n) =>
    n.kind === "item" ? n : { ...n, children: n.children.map((c) => (c.kind === "item" ? { ...c } : c)) },
  );
  const items = (nodes: TreeNode[]): Item[] =>
    nodes.flatMap((n) => (n.kind === "item" ? [n] : items(n.children)));
  for (const m of lijst) {
    const extra = {
      namen: m.naam, beeldUrl: m.beeldData, versie: m.versie, status: m.status, gepubliceerd: m.gepubliceerd,
      // De normen uit de bibliotheek; zonder normen daar houdt een ingebouwde module de zijne.
      ...(m.normen?.length ? { normen: normLabels(m.normen) } : {}),
    };
    const bestaand = items(kopie).find((i) => i.templateId === m.id);
    if (bestaand) {
      Object.assign(bestaand, extra);
      continue;
    }
    const groepId = `cat-${m.categorie}`;
    let groep = kopie.find((n) => n.kind === "category" && n.id === groepId);
    if (!groep) {
      groep = { kind: "category", id: groepId, label: m.categorie.charAt(0).toUpperCase() + m.categorie.slice(1), children: [] };
      kopie.push(groep);
    }
    if (groep.kind === "category") {
      groep.children.push({ kind: "item", id: `bib-${m.id}`, label: m.naam.nl, templateId: m.id, ...extra });
    }
  }
  return kopie;
}

function Tegel({ item, gekozen, onKies, onVoegToe, norm, onNorm }: {
  item: Item;
  gekozen: boolean;
  onKies: () => void;
  onVoegToe: () => void;
  norm: string | null;
  onNorm: (norm: string) => void;
}) {
  // De teksten van de modulestatus staan in de vertalingen (bladVersie.status
  // en .statusUitleg), dezelfde als in de kop van een geopend blad.
  const { t } = useTranslation();
  const { t: tw } = useTranslation("werkruimte");
  const beschikbaar = !!item.templateId && !!templates[item.templateId];
  const status = item.status;
  const naam = catalogusNaam(tw, item);
  // Publicatie staat los van de status: zie `gepubliceerd` in projectTree.ts.
  const uitleg = !beschikbaar
    ? tw("kiezer.nietBeschikbaar", { naam })
    : status
      ? `${naam}\n${t(`bladVersie.statusUitleg.${status}`)}\n${tw(item.gepubliceerd ? "kiezer.publicatie.gepubliceerd" : "kiezer.publicatie.onuitgegeven")}`
      : naam;
  return (
    <button
      type="button"
      className={`mk-tegel${gekozen ? " gekozen" : ""}${beschikbaar ? "" : " uit"}`}
      disabled={!beschikbaar}
      aria-pressed={gekozen}
      onClick={onKies}
      onDoubleClick={onVoegToe}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onVoegToe();
        }
      }}
      title={uitleg}
    >
      {item.templateId && <ModuleAfbeelding templateId={item.templateId} beeldUrl={item.beeldUrl} />}
      <span className="mk-kop">
        {status && (
          <span className={`tree-item-icon tree-status-${status}`}>{status === "concept" ? "○" : "●"}</span>
        )}
        <span className="mk-naam">{naam}</span>
      </span>
      {(status || item.gepubliceerd) && (
        <span className={`mk-onder${status ? "" : " zonder-stip"}`}>
          {status && <span className="mk-status">{t(`bladVersie.status.${status}`)}</span>}
          {item.gepubliceerd && <span className="tree-vlag">{tw("kiezer.gepubliceerd")}</span>}
          {item.versie && <span className="mk-versie" title={tw("kiezer.online.uitBibliotheek")}>v{item.versie}</span>}
        </span>
      )}
      {item.normen && <NormLabels normen={item.normen} actief={norm} onNorm={onNorm} />}
    </button>
  );
}

function GroepBlok({ groep, niveau, gekozen, onKies, onVoegToe, norm, onNorm }: {
  groep: Groep;
  niveau: number;
  gekozen: string | null;
  onKies: (item: Item) => void;
  onVoegToe: (item: Item) => void;
  norm: string | null;
  onNorm: (norm: string) => void;
}) {
  const { t: tw } = useTranslation("werkruimte");
  const Kop = niveau === 0 ? "h3" : "h4";
  return (
    <section className={`mk-groep mk-niveau-${Math.min(niveau, 2)}`}>
      <Kop>
        {groep.label} <span className="mk-aantal">{aantal(groep)}</span>
        {groep.bronUrl && (
          <button type="button" className="mk-bron" onClick={() => void openNormBron(groep.bronUrl!)}>
            {tw("kiezer.nenOverzicht")}
          </button>
        )}
      </Kop>
      {groep.id === "standards" && (
        <p className="mk-norm-uitleg">{tw("kiezer.normUitleg")}</p>
      )}
      {groep.items.length > 0 && (
        <div className="mk-tegels">
          {groep.items.map((item) => (
            <Tegel
              key={item.id}
              item={item}
              gekozen={gekozen === item.id}
              onKies={() => onKies(item)}
              onVoegToe={() => onVoegToe(item)}
              norm={norm}
              onNorm={onNorm}
            />
          ))}
        </div>
      )}
      {groep.subgroepen.map((sg) => (
        <GroepBlok key={sg.id} groep={sg} niveau={niveau + 1} gekozen={gekozen} onKies={onKies} onVoegToe={onVoegToe} norm={norm} onNorm={onNorm} />
      ))}
    </section>
  );
}

/** Bladen zonder rekentekst: nieuw of uit een bestand. Een klik voegt toe en sluit het scherm. */
function DocumentenGroep({ onKlaar }: { onKlaar: () => void }) {
  const { t: tw } = useTranslation("werkruimte");
  const voegToe = useProjectStore((s) => s.voegMarkdownToe);
  return (
    <section className="mk-groep mk-niveau-0">
      <h3>{tw("kiezer.documenten")} <span className="mk-aantal">3</span></h3>
      <div className="mk-tegels">
        <button type="button" className="mk-tegel" title={tw("markdown.toevoegenUitleg")}
          onClick={() => { voegLeegMarkdownToe(voegToe); onKlaar(); }}>
          <ModuleAfbeelding templateId={TEGEL_BEELD.markdown} />
          <span className="mk-kop"><span className="mk-naam">{tw("markdown.toevoegen")}</span></span>
        </button>
        <button type="button" className="mk-tegel" title={tw("markdown.importerenUitleg")}
          onClick={() => { void voegMarkdownBestandToe(voegToe); onKlaar(); }}>
          <ModuleAfbeelding templateId={TEGEL_BEELD.markdownImport} />
          <span className="mk-kop"><span className="mk-naam">{tw("markdown.importeren")}</span></span>
        </button>
        <button type="button" className="mk-tegel" title={tw("koppeling.rtfUitleg")}
          onClick={() => { void voegRtfToe(); onKlaar(); }}>
          <ModuleAfbeelding templateId={TEGEL_BEELD.markdownImport} />
          <span className="mk-kop"><span className="mk-naam">{tw("koppeling.rtfImporteren")}</span></span>
        </button>
      </div>
    </section>
  );
}

/** De keuze "lege tekening": geen module uit de catalogus, wel op dezelfde manier te kiezen. */
const LEGE_TEKENING: Item = { kind: "item", id: "leeg-tekenblad", label: "Lege tekening", templateId: TEKEN_BLAD };

/**
 * Wat je zonder module aan het rapport toevoegt: een leeg tekenblad, en straks een
 * project uit Open FEM Studio. Dat laatste staat er al wel, maar is nog uitgeschakeld.
 */
function LegeBladen({ zoek, gekozen, onKies, onVoegToe }: {
  zoek: string;
  gekozen: boolean;
  onKies: () => void;
  onVoegToe: () => void;
}) {
  const { t: tw } = useTranslation("werkruimte");
  const tekening = tw("kiezer.leeg.tekening");
  const fem = tw("kiezer.leeg.fem");
  const z = zoek.trim().toLowerCase();
  const toon = (naam: string) => !z || naam.toLowerCase().includes(z);
  if (!toon(tekening) && !toon(fem)) return null;
  return (
    <section className="mk-groep mk-niveau-0">
      <h3>{tw("kiezer.leeg.kop")}</h3>
      <div className="mk-tegels">
        {toon(tekening) && (
          <button
            type="button"
            className={`mk-tegel${gekozen ? " gekozen" : ""}`}
            aria-pressed={gekozen}
            onClick={onKies}
            onDoubleClick={onVoegToe}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onVoegToe();
              }
            }}
            title={tw("kiezer.leeg.tekeningUitleg")}
          >
            <ModuleAfbeelding templateId={TEGEL_BEELD.tekening} />
            <span className="mk-kop"><span className="mk-naam">{tekening}</span></span>
            <span className="mk-onder zonder-stip"><span className="mk-status">{tw("kiezer.leeg.tekeningOnder")}</span></span>
          </button>
        )}
        {toon(fem) && (
          <button type="button" className="mk-tegel uit" disabled aria-disabled="true" title={tw("kiezer.leeg.femUitleg")}>
            <ModuleAfbeelding templateId={TEGEL_BEELD.fem} />
            <span className="mk-kop"><span className="mk-naam">{fem}</span></span>
            <span className="mk-onder zonder-stip"><span className="mk-status">{tw("kiezer.leeg.femLater")}</span></span>
          </button>
        )}
      </div>
    </section>
  );
}

/** De betekenis van de statusbolletjes en van "gepubliceerd", onder in het scherm. */
function Legenda() {
  const { t } = useTranslation();
  const { t: tw } = useTranslation("werkruimte");
  return (
    <span className="mk-legenda">
      {(["gereed", "controleren", "raming", "concept"] as const).map((status) => (
        <span key={status} title={t(`bladVersie.statusUitleg.${status}`)}>
          <span className={`tree-item-icon tree-status-${status}`}>{status === "concept" ? "○" : "●"}</span>{" "}
          {t(`bladVersie.status.${status}`)}
        </span>
      ))}
      <span title={tw("kiezer.publicatie.gepubliceerd")}>
        <span className="tree-vlag">{tw("kiezer.gepubliceerd")}</span> {tw("kiezer.gepubliceerdLegenda")}
      </span>
    </span>
  );
}

/** De keuzes Jupyter en Marimo: geen module uit de catalogus, wel op dezelfde manier te kiezen. */
const JUPYTER_KEUZE: Item = { kind: "item", id: "jupyter-blad", label: "Jupyter", templateId: JUPYTER_BLAD };
const MARIMO_KEUZE: Item = { kind: "item", id: "marimo-blad", label: "Marimo", templateId: MARIMO_BLAD };

/** Een notebook-tegel: een klik kiest, een dubbelklik of Enter voegt toe. */
function NotebookTegel({ beeld, naam, uitleg, gekozen, onKies, onVoegToe }: {
  beeld: string;
  naam: string;
  uitleg: string;
  gekozen: boolean;
  onKies: () => void;
  onVoegToe: () => void;
}) {
  return (
    <button
      type="button"
      className={`mk-tegel${gekozen ? " gekozen" : ""}`}
      aria-pressed={gekozen}
      title={uitleg}
      onClick={onKies}
      onDoubleClick={onVoegToe}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onVoegToe();
        }
      }}
    >
      <ModuleAfbeelding templateId={beeld} />
      <span className="mk-kop"><span className="mk-naam">{naam}</span></span>
    </button>
  );
}

function NotebookGroep({ zoek, gekozen, onKies, onVoegToe }: {
  zoek: string;
  gekozen: Item | null;
  onKies: (item: Item) => void;
  onVoegToe: (item: Item) => void;
}) {
  const { t: tw } = useTranslation("werkruimte");
  const jupyter = tw("jupyter.kiezer.naam");
  const marimo = tw("marimo.kiezer.naam");
  const z = zoek.trim().toLowerCase();
  const toon = (naam: string) => !z || naam.toLowerCase().includes(z);
  if (!toon(jupyter) && !toon(marimo)) return null;
  return (
    <section className="mk-groep mk-niveau-0">
      <h3>{tw("kiezer.notebooks")}</h3>
      <div className="mk-tegels">
        {toon(jupyter) && (
          <NotebookTegel beeld={TEGEL_BEELD.jupyter} naam={jupyter} uitleg={tw("jupyter.toevoegenUitleg")}
            gekozen={gekozen === JUPYTER_KEUZE} onKies={() => onKies(JUPYTER_KEUZE)} onVoegToe={() => onVoegToe(JUPYTER_KEUZE)} />
        )}
        {toon(marimo) && (
          <NotebookTegel beeld={TEGEL_BEELD.marimo} naam={marimo} uitleg={tw("marimo.toevoegenUitleg")}
            gekozen={gekozen === MARIMO_KEUZE} onKies={() => onKies(MARIMO_KEUZE)} onVoegToe={() => onVoegToe(MARIMO_KEUZE)} />
        )}
      </div>
    </section>
  );
}

/** De tekst van een modulebestand dat de gebruiker kiest; null als hij annuleert. */
function kiesModuleBestand(): Promise<string | null> {
  return new Promise((klaar) => {
    const invoer = document.createElement("input");
    invoer.type = "file";
    invoer.accept = ".ocsmodule,.json";
    invoer.onchange = () => { const f = invoer.files?.[0]; if (f) void f.text().then(klaar); else klaar(null); };
    invoer.oncancel = () => klaar(null);
    invoer.click();
  });
}

export default function ModuleKiezer() {
  const open = useModuleKiezer((s) => s.open);
  const sluiten = useModuleKiezer((s) => s.sluiten);
  const voegToe = useModuleKiezer((s) => s.voegToe);
  const voegTekenbladToe = useModuleKiezer((s) => s.voegTekenbladToe);
  const startTab = useModuleKiezer((s) => s.tab);
  const geinstalleerd = useModuleBibliotheek((s) => s.geinstalleerd);
  const { t: tw } = useTranslation("werkruimte");
  const [tab, setTab] = useState<TabId>("modules");
  // Het lint kan het scherm op een bepaald tabblad openen (Uitbreidingen).
  useEffect(() => {
    if (open) setTab(startTab);
  }, [open, startTab]);
  const [zoek, setZoek] = useState("");
  const [gekozen, setGekozen] = useState<Item | null>(null);
  // Een norm als filter op de modules: een klik op een normlabel.
  const [norm, setNorm] = useState<string | null>(null);
  // Rapporten: standaard die van het land van het project, plus wat bij elk land hoort.
  const projectLand = useProjectStore((s) => s.gegevens.land || "NL");
  const eigenTemplates = useEigenTemplates((s) => s.lijst);
  const rapportLanden = useMemo(() => landenVan([...INGEBOUWD, ...eigenTemplates]), [eigenTemplates]);
  const [land, setLand] = useState<string | null>(null);
  // Een project kan meer rapporten hebben. Staan er al bladen in het open rapport, dan komt
  // een rapport uit de bibliotheek standaard als nieuw rapport in het project.
  const [alsRapport, setAlsRapport] = useState(false);
  useEffect(() => {
    if (!open) return;
    setLand(projectLand);
    setAlsRapport(useProjectStore.getState().exemplaren.length > 0);
  }, [open, projectLand]);

  const catalogus = useMemo(() => metBibliotheek(moduleCatalogus, geinstalleerd), [geinstalleerd]);
  const bron = tab === "modules" ? catalogus : bibliotheek;
  const normen = useMemo(() => normenVan(bron), [bron]);
  // Een norm die in deze lijst niet voorkomt (een ander tabblad), filtert niet.
  const filterNorm = norm !== null && normen.includes(norm) ? norm : null;
  // `tw` hoort erbij: bij een taalwissel krijgen de groepen hun nieuwe namen.
  const groepen = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return bron
      .map((node) => naarGroep(node, tw))
      .filter((g): g is Groep => g !== null)
      .map((g) => filter(g, z, tw, filterNorm))
      .filter((g): g is Groep => g !== null);
  }, [bron, zoek, tw, filterNorm]);
  const kiesNorm = (n: string | null) => {
    setNorm(n);
    setGekozen(null);
  };

  const toevoegen = (item: Item | null, metWizard = false) => {
    if (item?.templateId === TEKEN_BLAD) {
      voegTekenbladToe(tw("kiezer.leeg.tekening"), tw("tekenblad.viewNaam", { n: 1 }));
      setGekozen(null);
      setZoek("");
      return;
    }
    if (item === JUPYTER_KEUZE) {
      voegLeegJupyterToe(useProjectStore.getState().voegJupyterToe);
      afbreken();
      return;
    }
    if (item === MARIMO_KEUZE) {
      voegLeegMarimoToe(useProjectStore.getState().voegMarimoToe);
      afbreken();
      return;
    }
    // Een rapporttemplate van Requirements: één of meer bladen (requirements/templates/).
    if (item?.id.startsWith(TEMPLATE_KEUZE)) {
      void voegKeuzeToe(item.id, alsRapport).then((bladen) => { if (metWizard) useWizard.getState().toon(bladen); });
      afbreken();
      return;
    }
    if (!item?.templateId || !templates[item.templateId]) return;
    voegToe(item.templateId);
    setGekozen(null);
    setZoek("");
  };
  const vanSchijf = async () => {
    const tekst = await kiesModuleBestand();
    if (tekst === null) return;
    const uit = useModuleBibliotheek.getState().installeerBestand(tekst);
    if ("fout" in uit) { alert(tw("kiezer.vanSchijfFout", { fout: uit.fout })); return; }
    // Bij de rapporten staat het complete rapport van de module dan gekozen klaar.
    if (tab === "rapporten" && moduleRapporten[uit.id]) {
      setGekozen({ kind: "item", id: `${COMPLEET_KEUZE}${uit.id}`, label: inTaal(moduleRapporten[uit.id].titel) });
      setZoek("");
      return;
    }
    voegToe(uit.id);
    setGekozen(null);
    setZoek("");
  };
  const afbreken = () => {
    setGekozen(null);
    setZoek("");
    setNorm(null);
    sluiten();
  };

  const kiest = tab === "modules" || tab === "bibliotheek" || tab === "rapporten";
  // Geen module, maar wel een blad in het project: hier zoekt iemand ernaar.
  const z = zoek.trim().toLowerCase();
  const documenten = tab === "modules" && !filterNorm && (!z || `${tw("kiezer.documenten")} markdown md`.toLowerCase().includes(z));
  const templatesGevonden = useTemplateTreffers(zoek, land);
  const footer = (
    <>
      {kiest && tab !== "rapporten" && <Legenda />}
      {(tab === "modules" || tab === "rapporten") && (
        <button className="mk-bron" title={tw("kiezer.vanSchijfUitleg")} onClick={() => void vanSchijf()}>{tw("kiezer.vanSchijf")}</button>
      )}
      {tab === "online" && (
        <button className="mk-bron mk-bijdragen" onClick={() => void openNormBron(`${BIBLIOTHEEK_REPO}/blob/main/CONTRIBUTING.md`)}>
          {tw("kiezer.online.bijdragen")}
        </button>
      )}
      <button className="oa-button settings-btn settings-btn-secondary" onClick={afbreken}>{tw(kiest ? "common:cancel" : "common:close")}</button>
      {kiest && (
        <button
          className={`oa-button settings-btn ${tab === "rapporten" ? "settings-btn-secondary" : "oa-button--primary settings-btn-primary"}`}
          disabled={!gekozen}
          onClick={() => toevoegen(gekozen)}
        >
          {tw("kiezer.toevoegen")}
        </button>
      )}
      {tab === "rapporten" && (
        <button className="oa-button settings-btn oa-button--primary settings-btn-primary" title={tw("kiezer.metWizardUitleg")} disabled={!gekozen} onClick={() => toevoegen(gekozen, true)}>
          {tw("kiezer.metWizard")}
        </button>
      )}
    </>
  );

  return (
    <Modal
      open={open}
      onClose={afbreken}
      title={tab === "rapporten" ? tw("kiezer.titelRapport") : kiest ? tw("kiezer.titel") : tw(`kiezer.tabs.${tab}`)}
      width={Math.min(960, window.innerWidth - 32)}
      height={Math.min(720, window.innerHeight - 64)}
      className="module-kiezer"
      footer={footer}
    >
      <div className="settings-body">
        <div className="settings-sidebar">
          {TABS.map((id) => (
            <button
              key={id}
              className={`settings-tab${tab === id ? " active" : ""}`}
              onClick={() => { setTab(id); setGekozen(null); setZoek(""); setNorm(null); }}
            >
              {tw(`kiezer.tabs.${id}`)}
            </button>
          ))}
        </div>
        <div className="settings-content mk-inhoud">
          <input
            className="mk-zoek"
            type="search"
            aria-label={tw(`kiezer.zoekLabel.${tab}`)}
            placeholder={tw(`kiezer.zoekPlaceholder.${tab}`)}
            value={zoek}
            autoFocus
            onChange={(e) => { setZoek(e.target.value); setGekozen(null); }}
          />
          {(tab === "modules" || tab === "bibliotheek") && (
            <NormFilter normen={normen} actief={filterNorm} onNorm={kiesNorm} />
          )}
          {tab === "rapporten" && (
            <div className="mk-land">
              <label htmlFor="mk-land-keuze">{tw("kiezer.land")}</label>
              <select id="mk-land-keuze" value={land ?? ""} onChange={(e) => { setLand(e.target.value || null); setGekozen(null); }}>
                <option value="">{tw("kiezer.alleLanden")}</option>
                {[...new Set([projectLand, ...rapportLanden])].map((code) => {
                  const l = LANDEN.find((x) => x.code === code);
                  return <option key={code} value={code}>{l ? inRapportTaal(l.naam, i18next.language) : code}</option>;
                })}
              </select>
              <span className="mk-als-rapport" title={tw("kiezer.alsRapportUitleg")}>
                <input id="mk-als-rapport" type="checkbox" checked={alsRapport} onChange={(e) => setAlsRapport(e.target.checked)} />
                <label htmlFor="mk-als-rapport">{tw("kiezer.alsRapport")}</label>
              </span>
            </div>
          )}
          {tab === "normbestanden" ? <LokaleNormen zoek={zoek} /> : tab === "online" ? <OnlineBibliotheek zoek={zoek} /> : tab === "rapporten" ? (
            <div className="mk-lijst">
              <TemplateKiezer zoek={zoek} land={land} gekozen={gekozen?.id ?? null}
                onKies={(id, label) => setGekozen(id ? { kind: "item", id, label } : null)}
                onVoegToe={(id, label) => toevoegen({ kind: "item", id, label })} />
              {!templatesGevonden && <p className="mk-leeg">{zoek.trim() ? tw("kiezer.nietsGevonden", { zoek }) : tw("kiezer.geenRapporten")}</p>}
            </div>
          ) : (
            <div className="mk-lijst">
              {tab === "modules" && !filterNorm && (
                <LegeBladen
                  zoek={zoek}
                  gekozen={gekozen?.id === LEGE_TEKENING.id}
                  onKies={() => setGekozen(LEGE_TEKENING)}
                  onVoegToe={() => toevoegen(LEGE_TEKENING)}
                />
              )}
              {tab === "modules" && !filterNorm && (
                <NotebookGroep zoek={zoek} gekozen={gekozen} onKies={setGekozen} onVoegToe={toevoegen} />
              )}
              {groepen.length === 0 && !documenten && <p className="mk-leeg">{tw("kiezer.nietsGevonden", { zoek })}</p>}
              {groepen.map((g) => (
                <GroepBlok
                  key={g.id}
                  groep={g}
                  niveau={0}
                  gekozen={gekozen?.id ?? null}
                  onKies={setGekozen}
                  onVoegToe={toevoegen}
                  norm={filterNorm}
                  onNorm={(n) => kiesNorm(filterNorm === n ? null : n)}
                />
              ))}
              {documenten && <DocumentenGroep onKlaar={afbreken} />}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}


/**
 * De online modulebibliotheek: de catalogus uit de openbare repository, met
 * per module installeren, bijwerken of verwijderen. Een geïnstalleerde module
 * staat daarna gewoon onder Modules.
 */
function OnlineBibliotheek({ zoek }: { zoek: string }) {
  const { t } = useTranslation();
  const { t: tw } = useTranslation("werkruimte");
  const { catalogus, geinstalleerd, laden, fout, bezig, haalCatalogus, installeer, verwijder } = useModuleBibliotheek();

  useEffect(() => {
    if (catalogus === null && !laden && !fout) void haalCatalogus();
  }, [catalogus, laden, fout, haalCatalogus]);

  const z = zoek.trim().toLowerCase();
  const lijst = (catalogus ?? []).filter((m: CatalogusModule) =>
    !z || [inTaal(m.naam), inTaal(m.omschrijving), m.categorie, ...m.normen].some((x) => x.toLowerCase().includes(z)));

  return (
    <div className="mk-online">
      <p className="mk-norm-uitleg">{tw("kiezer.online.uitleg")}</p>
      {laden && <p className="mk-leeg">{tw("kiezer.online.laden")}</p>}
      {fout && (
        <p className="mk-online-fout">
          {tw("kiezer.online.fout", { fout })}{" "}
          <button className="mk-bron" onClick={() => void haalCatalogus()}>{tw("kiezer.online.opnieuw")}</button>
        </p>
      )}
      {!laden && catalogus && lijst.length === 0 && <p className="mk-leeg">{tw("kiezer.nietsGevonden", { zoek })}</p>}
      {lijst.map((m) => {
        const eigen = geinstalleerd[m.id];
        const nieuwer = !!eigen && vergelijkVersie(eigen.versie, m.versie) < 0;
        const past = pastBijApp(m.minimaleAppVersie);
        return (
          <div key={m.id} className="mk-online-rij">
            <ModuleAfbeelding templateId={m.id} beeldUrl={eigen?.beeldData ?? bibliotheekBeeld(m)} />
            <div className="mk-online-tekst">
              <strong>{inTaal(m.naam)}</strong>
              <span>{inTaal(m.omschrijving)}</span>
              <span className="mk-online-meta">
                <span className="mk-online-status">
                  <span className={`pb-stip pb-status-${m.status}`} aria-hidden="true" />
                  {t(`bladVersie.status.${m.status}`)}
                </span>
                <span>· v{m.versie}</span>
                {m.gepubliceerd && <span className="tree-vlag">{tw("kiezer.gepubliceerd")}</span>}
              </span>
              <NormLabels normen={m.normen ?? []} actief={null} />
            </div>
            <div className="mk-online-acties">
              {(!eigen || nieuwer) && !past && <span className="mk-online-fout">{teOudTekst(m)}</span>}
              {(!eigen || nieuwer) && past && (
                <button className="oa-button settings-btn oa-button--primary settings-btn-primary" disabled={bezig === m.id} onClick={() => void installeer(m)}>
                  {bezig === m.id
                    ? tw("kiezer.online.bezig")
                    : eigen ? tw("kiezer.online.bijwerken", { versie: m.versie }) : tw("kiezer.online.installeren")}
                </button>
              )}
              {eigen && (!nieuwer || !past) && <span className="mk-online-klaar">{tw("kiezer.online.geinstalleerd", { versie: eigen.versie })}</span>}
              {eigen && (
                <button className="oa-button settings-btn settings-btn-secondary" onClick={() => verwijder(m.id)}>
                  {tw("kiezer.online.verwijderen")}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
