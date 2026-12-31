import { useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent } from "react";
import { icoonVanBlad } from "../../modules/rapportIcoon";
import { onderdeelIcoon } from "../../modules/onderdeelIcoon";
import { browserVoorkeur } from "../../werkplek/werkplek";
import { Trans, useTranslation } from "react-i18next";
import { modulesPerTemplate } from "./projectTree";
import { useProjectStore, MODEL_ID, type Exemplaar } from "../../store/projectStore";
import { isModelBlad } from "../../model/useRekenModellen";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import { useModuleKiezer } from "../../store/moduleKiezer";
import { useBladBijwerken } from "../../store/bladBijwerken";
import { useBladResultaten, useGroepenDoorrekenen } from "../../rekenen/doorrekening";
import { laagVan, onder, padVan } from "../../store/bladBoom";
import { templates } from "../../templates";
import type { Resultaat } from "./bladLezen";
import { heeftEigenCode, huidigeModuletekst, isVerouderd, rekenversie } from "./bladVersie";
import { isPdfBlad } from "../../store/pdfBijlage";
import { isRequirementsBlad, isSpreadsheetBlad } from "../../store/spreadsheetBlad";
import { requirementsTabSleutel } from "../../requirements/RequirementsBlad";
import { isCanvasBlad } from "../../store/canvasBlad";
import { isTekenBlad } from "../../store/tekenBlad";
import { isMarkdownBlad } from "../../store/markdownBlad";
import { isGraafBlad } from "../../store/graafBlad";
import { isEisenBlad } from "../../store/eisenBlad";
import { isJupyterBlad } from "../../store/jupyterBlad";
import { isMarimoBlad } from "../../store/marimoBlad";
import Icoon from "../Icoon";
import BladToevoegen from "./BladToevoegen";
import RapportAlsBladen from "./RapportAlsBladen";
import "./ProjectBrowser.css";
import "./BladVersie.css";

/** Een inklapbare sectie van het zijpaneel, zoals in de Blueprint-schil. */
function Sectie({ titel, teller, children }: { titel: string; teller?: number; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="panel-section">
      <button className="panel-section-header" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <svg className={`panel-section-chevron${open ? " open" : ""}`} width="10" height="10" viewBox="0 0 10 10"
          fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="2,3 5,6 8,3" />
        </svg>
        <span className="panel-section-title">{titel}</span>
        {teller !== undefined && <span className="pb-teller">{teller}</span>}
      </button>
      {open && <div className="panel-section-body pb-lijst">{children}</div>}
    </div>
  );
}

/** Pijltje omhoog of omlaag voor het verplaatsen van een blad. */
const Pijl = ({ omhoog }: { omhoog: boolean }) => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points={omhoog ? "2,6.5 5,3.5 8,6.5" : "2,3.5 5,6.5 8,3.5"} />
  </svg>
);

/**
 * De maatgevende UC van een blad als label: groen als het voldoet, rood als
 * het niet voldoet. Alleen als het blad in deze sessie al is doorgerekend.
 */
function UcLabel({ id, delen }: { id: string; /** Wat onder het blad hangt: de hoogste UC telt. */ delen: string[] }) {
  const { t, i18n } = useTranslation("werkruimte");
  const { t: beeld } = useTranslation("beelden");
  const alle = useBladResultaten([id, ...delen]);
  if (alle[0]?.vervalt) return <span className="pb-uc">{beeld("groep.vervalt")}</span>;
  const r = maatgevend(alle);
  if (!r || r.uc === null) return null;
  // Een onderdeel dat nog niet gerekend is: nog geen getal. Is er een niet getoetst, dan zonder groen.
  if (delen.length && r.uc <= 1 && !alle.some((x) => x?.voldoet === false) && alle.slice(1).some((x) => !x)) {
    return <span className="pb-uc" title={t("browser.groepOpen")}>…</span>;
  }
  const deels = delen.length > 0 && alle.slice(1).some((x) => x?.nietGetoetst);
  const voldoet = delen.length ? !alle.some((x) => x?.voldoet === false) && r.uc <= 1 : r.voldoet ?? r.uc <= 1;
  const getal = Number.isFinite(r.uc)
    ? r.uc.toLocaleString(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "∞";
  return (
    <span className={`pb-uc${!voldoet ? " voldoet-niet" : deels ? "" : " voldoet"}`}
      title={t(voldoet && deels ? "browser.groepDeels" : voldoet ? "browser.ucVoldoet" : "browser.ucVoldoetNiet", { uc: getal })}>
      {getal}
    </span>
  );
}

/** Het resultaat met de hoogste UC. */
function maatgevend(lijst: readonly (Resultaat | null)[]): Resultaat | null {
  return lijst.reduce<Resultaat | null>((m, r) => (r && r.uc !== null && (!m || r.uc > m.uc!) ? r : m), null);
}

/** Eén rekenblad in het project, met hernoemen en de knopjes ernaast. */
function ExemplaarRij({
  ex,
  geselecteerd,
  metNaamInvoer,
  onNaamKlaar,
  laag,
  delen,
  open,
  onKlap,
}: {
  ex: Exemplaar;
  /** Het aantal lagen boven dit blad. */
  laag: number;
  /** De ids van alles wat onder dit blad hangt. */
  delen: string[];
  open: boolean;
  onKlap: () => void;
  geselecteerd: boolean;
  /** Net ingevoegd: begin direct in de naamgeef-stand. */
  metNaamInvoer: boolean;
  onNaamKlaar: () => void;
}) {
  const { t } = useTranslation();
  const { t: tw } = useTranslation("werkruimte");
  const selecteer = useProjectStore((s) => s.selecteer);
  const hernoem = useProjectStore((s) => s.hernoem);
  const dupliceer = useProjectStore((s) => s.dupliceer);
  const verwijder = useProjectStore((s) => s.verwijder);
  const verplaats = useProjectStore((s) => s.verplaats);
  const [zelfBewerken, setZelfBewerken] = useState(false);
  const bewerken = zelfBewerken || metNaamInvoer;
  const stopBewerken = () => {
    setZelfBewerken(false);
    onNaamKlaar();
  };

  const info = modulesPerTemplate[ex.templateId];
  // De modulenaam in de taal van de app; het label in de catalogus is Nederlands.
  const moduleNaam = info ? tw(`catalogus.modules.${ex.templateId}`, { defaultValue: info.label }) : "";
  const status = info?.status;
  // Modulestatus en rekenversie in de tooltip, en een eigen aanpassing van de
  // rekentekst; een blad met een nieuwere rekenversie krijgt daarnaast een
  // teken achter zijn naam.
  const verouderd = isVerouderd(ex, templates);
  const eigen = heeftEigenCode(ex);
  const nieuweVersie = verouderd ? rekenversie(huidigeModuletekst(ex, templates) ?? "") : "";
  const versieRegel = [
    status ? t(`bladVersie.status.${status}`) : "",
    `${t("bladVersie.rekenversie")} ${rekenversie(ex.source)}`,
  ].filter(Boolean).join(" · ");
  // De stip is de status van de module (hoe ver de toetsing is), niet de UC.
  // Een PDF-blad heeft geen module en geen rekenversie: een eigen icoon.
  const pdf = isPdfBlad(ex);
  const spreadsheet = isSpreadsheetBlad(ex);
  const markdown = isMarkdownBlad(ex);
  const canvas = isCanvasBlad(ex);
  const graaf = isGraafBlad(ex);
  const eisen = isEisenBlad(ex);
  const tekenblad = isTekenBlad(ex);
  const jupyter = isJupyterBlad(ex);
  const marimo = isMarimoBlad(ex);
  const requirements = isRequirementsBlad(ex);
  const rapportIcoon = icoonVanBlad(ex.source);
  const stip = requirements
    ? <Icoon id="report.validate" uit="calculations" />
    : pdf
    ? <Icoon id="report.cover" />
    : spreadsheet
    ? <Icoon id="data.table" />
    : markdown
    ? <Icoon id="report.template" />
    : canvas
    ? <Icoon id="report.workspace" uit="calculations" />
    : graaf
    ? <Icoon id="panel.model-tree" />
    : eisen
    ? <Icoon id="report.validate" uit="calculations" />
    : tekenblad
    ? <Icoon id="assistant.draw" uit="calculations" />
    : jupyter
    ? <Icoon id="file.structure" uit="calculations" />
    : marimo
    ? <Icoon id="data.chart" />
    : rapportIcoon
    ? <Icoon id={rapportIcoon.id} uit={rapportIcoon.uit} />
    : (
      <span className="pb-soort">
        <Icoon id={onderdeelIcoon(ex)} uit="rapport" />
        {status && <i className={`pb-stip pb-status-${status}`} aria-hidden="true" />}
      </span>
    );
  const uitleg = requirements
    ? `${ex.naam}\n${tw(requirementsTabSleutel(ex))}\n${tw("browser.dubbelklik")}`
    : pdf
    ? `${ex.naam}\n${tw("pdf.rij", { bestand: ex.pdf?.bestandsnaam || "—" })}\n${tw("browser.dubbelklik")}`
    : spreadsheet
    ? `${ex.naam}\n${tw("spreadsheet.rij")}\n${tw("browser.dubbelklik")}`
    : markdown
    ? `${ex.naam}\n${tw("markdown.rij")}\n${tw("browser.dubbelklik")}`
    : canvas
    ? `${ex.naam}\n${tw("canvas.rij")}\n${tw("browser.dubbelklik")}`
    : graaf
    ? `${ex.naam}\n${tw("graaf.rij")}\n${tw("browser.dubbelklik")}`
    : eisen
    ? `${ex.naam}\n${tw("eisen.rij")}\n${tw("browser.dubbelklik")}`
    : tekenblad
    ? `${ex.naam}\n${tw("tekenblad.rij")}\n${tw("browser.dubbelklik")}`
    : jupyter
    ? `${ex.naam}\n${tw("jupyter.rij")}\n${tw("browser.dubbelklik")}`
    : marimo
    ? `${ex.naam}\n${tw("marimo.rij")}\n${tw("browser.dubbelklik")}`
    : `${ex.naam}${info ? ` — ${moduleNaam}` : ""}\n${versieRegel}` +
      (eigen ? `\n${t("bladVersie.eigenUitleg", { bron: ex.bronVersie })}` : "") +
      (verouderd ? `\n${t("bladVersie.rijVerouderd", { nieuw: nieuweVersie })}` : "") +
      `\n${tw("browser.dubbelklik")}`;

  if (bewerken) {
    return (
      <div className="pb-rij gekozen">
        {stip}
        <input
          className="pb-naam-invoer"
          defaultValue={ex.naam}
          autoFocus
          // Alles geselecteerd, zodat je bij een vers blad meteen "Dak" kunt
          // typen zonder eerst de voorgestelde naam weg te halen.
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            const naam = e.target.value.trim();
            if (naam) hernoem(ex.id, naam);
            stopBewerken();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") stopBewerken();
          }}
        />
      </div>
    );
  }

  return (
    <div className={`pb-rij pb-blad${geselecteerd ? " gekozen" : ""}${laag ? " pb-laag" : ""}${delen.length ? (laag ? " pb-tussen" : " pb-hoofd") : ""}`}
      style={laag ? { "--pb-diepte": laag, paddingLeft: `${laag * 18 + (delen.length ? 0 : 18)}px` } as CSSProperties : undefined}>
      {delen.length > 0 && (
        <button type="button" className="pb-klap" aria-expanded={open} title={tw(open ? "browser.groepDicht" : "browser.groepUit")} onClick={onKlap}>
          <Klap open={open} />
        </button>
      )}
      <button
        className="pb-open"
        onClick={() => selecteer(ex.id)}
        onDoubleClick={() => setZelfBewerken(true)}
        title={uitleg}
      >
        {stip}
        <span className="pb-naam">{ex.naam}</span>
        {verouderd && <span className="bv-rij-vlag" aria-label={t("bladVersie.melding")}>↻</span>}
        {/* Het kenmerk voor verwijzingen: #1.R_paal in een ander blad (rekenen/verwijzingen.ts). */}
        {delen.length > 0 && <span className="pb-aantal" title={tw("browser.onderdelen", { count: delen.length })}>{delen.length}</span>}
        {ex.ref && <span className="pb-ref" title={tw("browser.ref", { ref: ex.ref })}>#{ex.ref}</span>}
        <UcLabel id={ex.id} delen={delen} />
      </button>
      <span className="pb-acties">
        <button title={tw("browser.omhoog")} onClick={() => verplaats(ex.id, -1)}><Pijl omhoog /></button>
        <button title={tw("browser.omlaag")} onClick={() => verplaats(ex.id, 1)}><Pijl omhoog={false} /></button>
        <button title={tw("browser.hernoemen")} onClick={() => setZelfBewerken(true)}><Icoon id="draw.text" uit="calculations" /></button>
        <button title={tw("browser.dupliceren")} onClick={() => dupliceer(ex.id)}><Icoon id="edit.copy" /></button>
        <button
          title={tw("browser.verwijderen")}
          onClick={() => {
            if (confirm(delen.length ? tw("browser.verwijderenGroep", { naam: ex.naam, aantal: delen.length }) : tw("browser.verwijderenVraag", { naam: ex.naam }))) verwijder(ex.id);
          }}
        >
          <Icoon id="edit.delete" uit="calculations" />
        </button>
      </span>
    </div>
  );
}

/** Het driehoekje voor een rapport: naar beneden als zijn bladen in beeld zijn. */
const Klap = ({ open }: { open: boolean }) => (
  <svg className={`panel-section-chevron${open ? " open" : ""}`} width="10" height="10" viewBox="0 0 10 10"
    fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="2,3 5,6 8,3" />
  </svg>
);

/**
 * Eén rapport in een project met meer dan één rapport (store/rapporten.ts). Een klik op
 * een ander rapport opent het; een klik op het open rapport klapt zijn bladen in of uit.
 */
function RapportRij({
  id,
  naam,
  aantal,
  open,
  uitgeklapt,
  bewerken,
  onKlik,
  onBewerk,
  onNaam,
  onVerwijder,
}: {
  id: string;
  naam: string;
  aantal: number;
  /** Dit is het open rapport. */
  open: boolean;
  uitgeklapt: boolean;
  bewerken: boolean;
  onKlik: () => void;
  onBewerk: (aan: boolean) => void;
  onNaam: (titel: string) => void;
  onVerwijder: () => void;
}) {
  const { t: tw } = useTranslation("werkruimte");
  if (bewerken) {
    return (
      <div className="pb-rij pb-rapport gekozen">
        <Icoon id="report.cover" />
        <input
          className="pb-naam-invoer"
          defaultValue={naam}
          autoFocus
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            const titel = e.target.value.trim();
            if (titel) onNaam(titel);
            onBewerk(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") onBewerk(false);
          }}
        />
      </div>
    );
  }
  return (
    <div className={`pb-rij pb-blad pb-rapport${open ? " open" : ""}`}>
      <button
        className="pb-open"
        onClick={onKlik}
        onDoubleClick={() => onBewerk(true)}
        aria-expanded={open && uitgeklapt}
        title={`${tw(open ? "rapporten.klappen" : "rapporten.openen", { naam })}\n${tw("browser.dubbelklik")}`}
      >
        <Klap open={open && uitgeklapt} />
        <Icoon id="report.cover" />
        <span className="pb-naam">{naam}</span>
        {/* Het id voor een verwijzing uit een ander rapport: #r2_1.R_paal (rekenen/verwijzingen.ts). */}
        <span className="pb-ref" title={tw("rapporten.ref", { id })}>#{id}</span>
        <span className="pb-teller">{aantal}</span>
      </button>
      <span className="pb-acties">
        <button title={tw("rapporten.hernoemen")} onClick={() => onBewerk(true)}><Icoon id="draw.text" uit="calculations" /></button>
        <button title={tw("rapporten.verwijderen")} onClick={onVerwijder}><Icoon id="edit.delete" uit="calculations" /></button>
      </span>
    </div>
  );
}

/**
 * Het zijpaneel links: het project met zijn bladen. Heeft het project meer dan één rapport,
 * dan staan de rapporten onder elkaar en de bladen onder het open rapport. Opbouw en opmaak volgen het linkerpaneel van de
 * Blueprint-schil (left-panel en panel-section in App.css).
 */
const BREEDTE_SLEUTEL = "ocs.projectpaneel.breedte";

export default function ProjectBrowser() {
  const [collapsed, setCollapsed] = useState(false);
  // De breedte van het paneel, te verslepen aan de rechterrand; 0 = de standaardbreedte.
  const [breedte, setBreedte] = useState(() => Number(browserVoorkeur.lees(BREEDTE_SLEUTEL)) || 0);
  const zetBreedte = (px: number) => {
    setBreedte(px);
    browserVoorkeur.bewaar(BREEDTE_SLEUTEL, String(px));
  };
  const sleep = (e: ReactPointerEvent<HTMLDivElement>) => {
    const paneel = e.currentTarget.parentElement;
    if (e.button !== 0 || !paneel) return;
    e.preventDefault();
    const greep = e.currentTarget;
    const vak = paneel.getBoundingClientRect();
    // Tijdens het slepen beweegt alleen de lijn; de werkruimte krijgt haar nieuwe breedte bij het
    // loslaten. Een groot blad hoeft zo maar één keer opnieuw te worden ingedeeld.
    let doel = vak.width;
    const volg = (b: PointerEvent) => {
      doel = Math.round(Math.min(Math.max(b.clientX - vak.left, 160), window.innerWidth * 0.6));
      greep.style.transform = `translateX(${doel - vak.width}px)`;
    };
    greep.classList.add("sleept");
    const klaar = () => {
      window.removeEventListener("pointermove", volg);
      window.removeEventListener("pointerup", klaar);
      greep.classList.remove("sleept");
      greep.style.transform = "";
      zetBreedte(doel);
    };
    window.addEventListener("pointermove", volg);
    window.addEventListener("pointerup", klaar);
  };
  // Een vers ingevoegd blad opent meteen met de naam in bewerkstand; zie
  // store/moduleKiezer.ts.
  const nieuwId = useModuleKiezer((s) => s.nieuwId);
  const naamKlaar = useModuleKiezer((s) => s.naamKlaar);
  const openRapporten = useModuleKiezer((s) => s.openen);

  const exemplaren = useProjectStore((s) => s.exemplaren);
  const activeId = useProjectStore((s) => s.activeId);
  const projectNaam = useProjectStore((s) => s.projectNaam);
  // De rapporten van het project (store/rapporten.ts). De regel van het open rapport telt
  // alleen voor zijn plek: zijn titel en zijn bladen staan in de store zelf.
  const rapporten = useProjectStore((s) => s.rapporten);
  const rapportId = useProjectStore((s) => s.rapportId);
  const titel = useProjectStore((s) => s.rapport.titel);
  const kiesRapport = useProjectStore((s) => s.kiesRapport);
  const hernoemRapport = useProjectStore((s) => s.hernoemRapport);
  const verwijderRapport = useProjectStore((s) => s.verwijderRapport);
  const meerdere = rapporten.length > 1;
  // De gekoppelde 3D-modellen van het project (store/modellen.ts); ze gelden voor alle rapporten.
  const aantalModellen = useProjectStore((s) => s.modellen.length);
  const uitBladen = useProjectStore((s) => s.exemplaren.filter(isModelBlad).length);
  const kiesModel = useProjectStore((s) => s.selecteer);
  // De bladen van het open rapport ingeklapt, en het rapport waarvan de titel wordt getypt.
  const [ingeklapt, setIngeklapt] = useState(false);
  // De bladen waarvan de onderdelen zijn ingeklapt (store/bladBoom.ts).
  const [dicht, setDicht] = useState<ReadonlySet<string>>(new Set());
  useGroepenDoorrekenen();
  const [titelVan, setTitelVan] = useState<string | null>(null);
  const { t } = useTranslation();
  const { t: tw } = useTranslation("werkruimte");
  const openBijwerken = useBladBijwerken((s) => s.openen);
  // De bladen waarvan de module intussen een nieuwere rekenversie heeft.
  const verouderd = exemplaren.filter((ex) => isVerouderd(ex, templates));

  if (collapsed) {
    return (
      <aside className="left-panel project-browser ingeklapt">
        <button className="left-panel-collapsed-tab" onClick={() => setCollapsed(false)} title={tw("browser.uitklappen")}>
          <span>{tw("algemeen.project")}</span>
        </button>
        <RapportAlsBladen />
      </aside>
    );
  }

  // De bladen van het open rapport, met alles wat erbij hoort.
  const bladen = (
    <>
      {exemplaren.length === 0 && (
        <p className="pb-leeg">
          <Trans t={tw} i18nKey="browser.geenBladen" components={{ b: <b /> }} />
        </p>
      )}

      {exemplaren.filter((ex) => !padVan(exemplaren, ex).some((o) => dicht.has(o.id))).map((ex) => (
        <ExemplaarRij
          key={ex.id}
          ex={ex}
          laag={laagVan(exemplaren, ex)}
          delen={onder(exemplaren, ex).map((o) => o.id)}
          open={!dicht.has(ex.id)}
          onKlap={() => setDicht((d) => { const n = new Set(d); if (!n.delete(ex.id)) n.add(ex.id); return n; })}
          geselecteerd={ex.id === activeId}
          metNaamInvoer={ex.id === nieuwId}
          onNaamKlaar={naamKlaar}
        />
      ))}

      <BladToevoegen />
      {/* Een rapport uit de bibliotheek: een bestek, een plan, een quickscan, een berekening. */}
      <button className="pb-rij pb-toevoegen" title={tw("project.rapportToevoegenUitleg")} onClick={() => openRapporten("rapporten")}>
        <Icoon id="report.cover" />
        <span className="pb-naam">{tw("project.rapportToevoegen")}</span>
      </button>
      {/* De knop staat bij Rapport toevoegen (TemplateKiezer.tsx); hier alleen het werk zelf. */}
      <RapportAlsBladen />

      {/* Alleen als er iets bij te werken is; bijwerken gaat altijd via de vergelijking. */}
      {verouderd.length > 0 && (
        <button className="pb-rij pb-toevoegen"
          onClick={() => openBijwerken(verouderd.map((ex) => ex.id))}
          title={t("bladVersie.alleUitleg")}>
          <Icoon id="calculation.recalculate" uit="calculations" />
          <span className="pb-naam">{t("bladVersie.alle")}</span>
          <span className="pb-teller">{verouderd.length}</span>
        </button>
      )}
    </>
  );

  return (
    <aside className="left-panel project-browser" style={breedte ? { width: breedte } : undefined}>
      <div className="pb-greep" role="separator" aria-orientation="vertical" title={tw("browser.breedte", { defaultValue: "" }) || undefined}
        onPointerDown={sleep} onDoubleClick={() => zetBreedte(0)} />
      <div className="left-panel-toolbar">
        <span className="left-panel-title">{tw("algemeen.project")}</span>
        <button className="left-panel-close-btn" onClick={() => setCollapsed(true)} title={tw("browser.inklappen")}>
          <Icoon id="panel.left" />
        </button>
      </div>

      <div className="left-panel-body">
        {/* Projectgegevens, het rapport en de inhoud staan niet meer in de boom: het rapport
            bestaat uit bladen. Hun gegevens blijven bewaard in het projectbestand. */}
        <Sectie titel={projectNaam || tw("browser.bladen")} teller={meerdere ? rapporten.length : exemplaren.length}>
          <button className={`pb-rij pb-model${activeId === MODEL_ID || activeId === BOUWMODEL_ID ? " gekozen" : ""}`} title={tw("model.browserUitleg")}
            onClick={() => kiesModel(MODEL_ID)}>
            <Icoon id="panel.model-tree" />
            <span className="pb-naam">{tw("model.browser")}</span>
            {aantalModellen + uitBladen > 0 && <span className="pb-teller">{aantalModellen + uitBladen}</span>}
          </button>
          {/* Eén rapport: de bladen staan direct onder het project, zoals altijd. */}
          {!meerdere && bladen}

          {meerdere && rapporten.map((r, i) => {
            const open = r.id === rapportId;
            const naam = (open ? titel : r.rapport.titel).trim() || tw("rapporten.naamloos", { nr: i + 1 });
            const aantal = open ? exemplaren.length : r.exemplaren.length;
            return (
              <div key={r.id} className="pb-rapport-blok">
                <RapportRij
                  id={r.id}
                  naam={naam}
                  aantal={aantal}
                  open={open}
                  uitgeklapt={!ingeklapt}
                  bewerken={titelVan === r.id}
                  onKlik={() => {
                    if (open) setIngeklapt((dicht) => !dicht);
                    else {
                      setIngeklapt(false);
                      kiesRapport(r.id);
                    }
                  }}
                  onBewerk={(aan) => setTitelVan(aan ? r.id : null)}
                  onNaam={(nieuw) => hernoemRapport(r.id, nieuw)}
                  onVerwijder={() => {
                    if (confirm(tw("rapporten.verwijderenVraag", { naam, aantal }))) verwijderRapport(r.id);
                  }}
                />
                {open && !ingeklapt && <div className="pb-rapport-bladen">{bladen}</div>}
              </div>
            );
          })}
        </Sectie>

      </div>
    </aside>
  );
}
