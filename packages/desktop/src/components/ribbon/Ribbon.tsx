import { useState, useRef, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import RibbonTab from "./RibbonTab";
import CalcTab from "./CalcTab";
import IfcTab from "./IfcTab";
import RekentaalTab from "./RekentaalTab";
import SpreadsheetTab from "./SpreadsheetTab";
import PdfTab from "./PdfTab";
import ModuleTab from "./ModuleTab";
import RapportenTab from "./RapportenTab";
import { isSchermLint, useModuleLint } from "../../store/moduleLint";
import TekenenTab from "../tekenen/TekenenTab";
import { toonTekenen, useTeken, verbergTekenen } from "../tekenen/tekenStore";
import { useEditorViewStore } from "../../store/editorViewStore";
import { useSpreadsheetEditor } from "../../store/spreadsheetEditor";
import { usePdfViewer } from "../../store/pdfViewer";
import { vraagCode } from "../../store/codeVerzoek";
import "./Ribbon.css";

interface RibbonProps {
  onFileTabClick?: () => void;
  /** Opent de instellingen, eventueel op een bepaalde tab ("about"). */
  onSettingsClick?: (tab?: string) => void;
  onHelpClick?: () => void;
  onWelkomClick?: () => void;
  activeView: string;
  onViewChange: (view: string) => void;
}

// De extensie heeft één eigen tab, Rapporten en Requirements, met één knop: Rapport toevoegen.
// Welk rapport het wordt, kies je in de bibliotheek die dan opent; er is geen knop per
// rapportsoort (docs/rapporttemplates.md).
const TABS = ["calc", "rekentaal", "tekenen", "ifc", "rapporten"] as const;
/** Spreadsheet is er alleen als een spreadsheet-blad openstaat. */
const MET_SPREADSHEET = [...TABS, "spreadsheet"] as const;
/** PDF is er alleen als een PDF-blad openstaat. */
const MET_PDF = [...TABS, "pdf"] as const;
/**
 * Een blad of scherm van de extensie Requirements (plan, bestek, oppervlakte, PvE, Bbl,
 * energie, opleverdossier, quickscan) zet zijn knoppen in de tab Rapporten en Requirements
 * (store/moduleLint.ts); de schermen Model en Bouwplaats hebben een eigen tab.
 */
type TabId = (typeof MET_SPREADSHEET)[number] | (typeof MET_PDF)[number] | "module";

export default function Ribbon({ onFileTabClick, onSettingsClick, onHelpClick, onWelkomClick, onViewChange }: RibbonProps) {
  const { t, i18n } = useTranslation("ribbon");
  // De tab Rekentaal staat er altijd; zijn knoppen voegen in op de cursor in de
  // editor. Wie de tab kiest, wil code schrijven: staat die niet in beeld, dan
  // zet de werkruimte hem erbij (store/codeVerzoek.ts).
  const spreadsheet = useSpreadsheetEditor((s) => s.zichtbaar);
  const pdf = usePdfViewer((s) => s.zichtbaar);
  const moduleTitel = useModuleLint((s) => (s.eigenaar ? s.titel : null));
  const moduleEigenaar = useModuleLint((s) => s.eigenaar);
  const basis: readonly TabId[] = spreadsheet ? MET_SPREADSHEET : pdf ? MET_PDF : TABS;
  // Een rapport heeft geen eigen tab: zijn knoppen staan in Rapporten en Requirements.
  const eigenTab = moduleEigenaar !== null && isSchermLint(moduleEigenaar);
  const tabs: readonly TabId[] = moduleTitel && eigenTab ? [...basis, "module"] : basis;
  const [activeTab, setActiveTab] = useState<TabId>("calc");
  const [prevTab, setPrevTab] = useState<TabId | null>(null);
  const [animating, setAnimating] = useState(false);
  const [direction, setDirection] = useState<"left" | "right">("right");
  const tabsRef = useRef<HTMLDivElement>(null);
  const borderRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);

  const updateHighlight = useCallback(() => {
    const tabsEl = tabsRef.current;
    const borderEl = borderRef.current;
    const gapEl = gapRef.current;
    if (!tabsEl || !borderEl || !gapEl) return;

    const activeEl = tabsEl.querySelector(".ribbon-tab.active") as HTMLElement | null;
    if (!activeEl) {
      borderEl.style.opacity = "0";
      gapEl.style.opacity = "0";
      return;
    }

    const tabsRect = tabsEl.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    const left = activeRect.left - tabsRect.left;
    const top = activeRect.top - tabsRect.top;
    const width = activeRect.width;
    const height = activeRect.height;

    borderEl.style.opacity = "1";
    borderEl.style.left = `${left}px`;
    borderEl.style.top = `${top}px`;
    borderEl.style.width = `${width}px`;
    borderEl.style.height = `${height}px`;

    gapEl.style.opacity = "1";
    gapEl.style.left = `${left + 1}px`;
    gapEl.style.width = `${width - 2}px`;
  }, []);

  const switchTab = useCallback((newTab: TabId) => {
    if (newTab === activeTab) return;
    const oldIndex = tabs.indexOf(activeTab);
    const newIndex = tabs.indexOf(newTab);
    setDirection(newIndex > oldIndex ? "right" : "left");
    setPrevTab(activeTab);
    setActiveTab(newTab);
    setAnimating(true);

    // IFC tab → switch main view to IFC code panel
    onViewChange(newTab === "ifc" ? "ifc" : "default");
    if (newTab === "rekentaal" && !useEditorViewStore.getState().view) vraagCode();
    // Tekenen: de tekeneditor komt over de uitwerking; weg van de tab gaat hij uit beeld.
    if (newTab === "tekenen") toonTekenen();
    else if (activeTab === "tekenen") verbergTekenen();
  }, [activeTab, onViewChange, tabs]);

  // Een spreadsheet-blad open: meteen zijn gereedschap; weg ervan: terug naar Start.
  const vorigeSpreadsheet = useRef(spreadsheet);
  useEffect(() => {
    if (vorigeSpreadsheet.current === spreadsheet) return;
    vorigeSpreadsheet.current = spreadsheet;
    if (spreadsheet) switchTab("spreadsheet");
    else if (activeTab === "spreadsheet") switchTab("calc");
  }, [spreadsheet, activeTab, switchTab]);

  // Een PDF-blad open: meteen zijn gereedschap; weg ervan: terug naar Start.
  const vorigePdf = useRef(pdf);
  useEffect(() => {
    if (vorigePdf.current === pdf) return;
    vorigePdf.current = pdf;
    if (pdf) switchTab("pdf");
    else if (activeTab === "pdf") switchTab("calc");
  }, [pdf, activeTab, switchTab]);

  // Een blad van Requirements open: meteen zijn lint; weg ervan: terug naar Start. Van het
  // ene blad naar het andere blijft het lint op het blad.
  const vorigeModule = useRef(moduleEigenaar);
  // De IFC-tab legt zijn eigen beeld over het blad. Dat telt niet als weggaan: wie daarna een
  // andere tab kiest, krijgt die tab, en niet opnieuw die van het blad.
  const onderIfc = useRef<string | null>(null);
  useEffect(() => {
    if (vorigeModule.current === moduleEigenaar) return;
    const vorige = vorigeModule.current;
    vorigeModule.current = moduleEigenaar;
    if (!moduleEigenaar && activeTab === "ifc") {
      onderIfc.current = vorige;
      return;
    }
    const terug = moduleEigenaar !== null && moduleEigenaar === onderIfc.current;
    onderIfc.current = null;
    if (terug) return;
    if (moduleEigenaar) switchTab(isSchermLint(moduleEigenaar) ? "module" : "rapporten");
    else if (activeTab === "module" || activeTab === "rapporten") switchTab("calc");
  }, [moduleEigenaar, activeTab, switchTab]);

  // Een view van een tekenblad gaat open: de tab Tekenen erbij.
  const lintVerzoek = useTeken((s) => s.lintVerzoek);
  useEffect(() => {
    if (lintVerzoek > 0) switchTab("tekenen");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lintVerzoek]);

  useEffect(() => {
    updateHighlight();
    requestAnimationFrame(updateHighlight);
  }, [activeTab, spreadsheet, pdf, moduleTitel, i18n.language, updateHighlight]);

  useEffect(() => {
    window.addEventListener("resize", updateHighlight);
    // Opnieuw meten zodra de lettertypen er zijn: daarvoor zijn de tabs smaller.
    void document.fonts?.ready.then(updateHighlight);
    return () => window.removeEventListener("resize", updateHighlight);
  }, [updateHighlight]);

  useEffect(() => {
    if (!animating) return;
    const timer = setTimeout(() => {
      setAnimating(false);
      setPrevTab(null);
    }, 250);
    return () => clearTimeout(timer);
  }, [animating]);

  const renderContent = (tab: TabId) => {
    switch (tab) {
      case "calc": return <CalcTab onSettingsClick={onSettingsClick} onHelpClick={onHelpClick} onWelkomClick={onWelkomClick} />;
      case "ifc": return <IfcTab />;
      case "rekentaal": return <RekentaalTab />;
      case "tekenen": return <TekenenTab />;
      case "spreadsheet": return <SpreadsheetTab />;
      case "pdf": return <PdfTab />;
      case "rapporten": return <RapportenTab />;
      case "module": return <ModuleTab />;
    }
  };

  return (
    <div className="ribbon-container">
      <div className="ribbon-tabs" ref={tabsRef}>
        <RibbonTab label={t("tabs.file")} isFileTab onClick={() => onFileTabClick?.()} />
        {tabs.map((tab) => (
          <RibbonTab
            key={tab}
            label={tab === "module" ? (moduleTitel ?? "") : t(`tabs.${tab}`, tab === "rekentaal" ? "Rekentaal" : tab)}
            isActive={activeTab === tab}
            onClick={() => switchTab(tab)}
          />
        ))}
        <div className="ribbon-tab-border" ref={borderRef} />
        <div className="ribbon-tab-gap" ref={gapRef} />
      </div>

      <div
        className="ribbon-content-wrapper"
        // Een lint dat breder is dan het venster schuift met het muiswiel.
        onWheel={(e) => {
          const paneel = (e.target as HTMLElement).closest(".ribbon-content-panel");
          if (paneel && paneel.scrollWidth > paneel.clientWidth && e.deltaY !== 0) {
            paneel.scrollLeft += e.deltaY;
          }
        }}
      >
        {animating && prevTab && (
          <div
            className={`ribbon-content-panel ribbon-panel-exit-${direction}`}
            key={`prev-${prevTab}`}
          >
            {renderContent(prevTab)}
          </div>
        )}
        <div
          className={`ribbon-content-panel${animating ? ` ribbon-panel-enter-${direction}` : ""}`}
          key={`active-${activeTab}`}
        >
          {renderContent(activeTab)}
        </div>
      </div>
    </div>
  );
}
