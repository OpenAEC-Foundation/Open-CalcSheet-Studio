/**
 * De editor van een energieblad: de BENG-berekening volgens NTA 8800 (maandmethode).
 *
 * Links de boom met zones, vlakken, ramen, constructies, installaties en hernieuwbare
 * opwekking; in het midden het gekozen scherm (project, gebouwschil, resultaten, rapport,
 * 3D of een rekenhulp); rechts het voorbeeldpaneel met BENG 1, 2 en 3 of de eigenschappen
 * van het gekozen onderdeel. De knoppen staan in een eigen tab "Energie" in het lint.
 *
 * Het model staat in het blad (store/energieBlad.ts); de uitkomst rekent de kern bij elke
 * wijziging opnieuw uit.
 */
import { useCallback, useState } from "react";
import {
  exportBENGToIFCString,
  exportModelToIFC,
  exportToBuildingModel,
  exportToEnergyExchange,
  generateReportHTML,
  type DialogType,
  type ViewMode,
} from "@openaec/energie";
import type { Exemplaar } from "../store/projectStore";
import { useProjectStore } from "../store/projectStore";
import { isOppervlakteBlad } from "../store/oppervlakteBlad";
import { useModuleLintVoor, type LintKnop } from "../store/moduleLint";
import { usePrintStore } from "../store/printStore";
import { EnergyProvider, useEnergy, type EnergyAction } from "./context/EnergyContext";
import { useI18n } from "./i18n/i18n";
import { bewaarUitvoer, bladnaamVoorBestand, kiesImport, leesImport } from "./bestanden";
import { ProjectBrowser } from "./components/ProjectBrowser/ProjectBrowser";
import { MainView } from "./components/MainView/MainView";
import { PreviewPanel } from "./components/PreviewPanel/PreviewPanel";
import { PropertiesPanel } from "./components/PropertiesPanel/PropertiesPanel";
import { ProjectInfoDialog } from "./components/dialogs/ProjectInfoDialog/ProjectInfoDialog";
import { ZoneEditorDialog } from "./components/dialogs/ZoneEditorDialog/ZoneEditorDialog";
import { ConstructionEditorDialog } from "./components/dialogs/ConstructionEditorDialog/ConstructionEditorDialog";
import { SurfaceEditorDialog } from "./components/dialogs/SurfaceEditorDialog/SurfaceEditorDialog";
import { WindowEditorDialog } from "./components/dialogs/WindowEditorDialog/WindowEditorDialog";
import { ThermalBridgeDialog } from "./components/dialogs/ThermalBridgeDialog/ThermalBridgeDialog";
import { AirTightnessDialog } from "./components/dialogs/AirTightnessDialog/AirTightnessDialog";
import { HeatingSystemDialog } from "./components/dialogs/HeatingSystemDialog/HeatingSystemDialog";
import { VentilationSystemDialog } from "./components/dialogs/VentilationSystemDialog/VentilationSystemDialog";
import { CoolingSystemDialog } from "./components/dialogs/CoolingSystemDialog/CoolingSystemDialog";
import { HotWaterSystemDialog } from "./components/dialogs/HotWaterSystemDialog/HotWaterSystemDialog";
import { SolarPVDialog } from "./components/dialogs/SolarPVDialog/SolarPVDialog";
import { SolarThermalDialog } from "./components/dialogs/SolarThermalDialog/SolarThermalDialog";
import { ZonesUitOppervlakteDialoog } from "./ZonesUitOppervlakte";
import "./energie.css";

/** Per soort onderdeel in de boom: de dialoog om het te bewerken en de actie om het te verwijderen. */
function bewerking(project: ReturnType<typeof useEnergy>["state"]["project"], soort: string | null, id: string | null): { dialoog: DialogType; editId: string; weg: EnergyAction } | null {
  if (!soort || !id) return null;
  const zoneVan = (pred: (z: (typeof project.zones)[number]) => boolean) => project.zones.find(pred);
  switch (soort) {
    case "zone":
      return { dialoog: "zone-editor", editId: id, weg: { type: "DELETE_ZONE", payload: id } };
    case "surface": {
      const zone = zoneVan((z) => z.surfaces.some((s) => s.id === id));
      return zone ? { dialoog: "surface-editor", editId: id, weg: { type: "DELETE_SURFACE", payload: { zoneId: zone.id, surfaceId: id } } } : null;
    }
    case "window": {
      for (const z of project.zones) for (const s of z.surfaces) {
        if (s.windows.some((w) => w.id === id)) return { dialoog: "window-editor", editId: id, weg: { type: "DELETE_WINDOW", payload: { zoneId: z.id, surfaceId: s.id, windowId: id } } };
      }
      return null;
    }
    case "thermalBridge": {
      const zone = zoneVan((z) => z.thermalBridges.some((b) => b.id === id));
      return zone ? { dialoog: "thermal-bridge", editId: id, weg: { type: "DELETE_THERMAL_BRIDGE", payload: { zoneId: zone.id, bridgeId: id } } } : null;
    }
    case "construction":
      return { dialoog: "construction-editor", editId: id, weg: { type: "DELETE_CONSTRUCTION", payload: id } };
    case "heatingSystem":
      return { dialoog: "heating-system", editId: id, weg: { type: "DELETE_HEATING_SYSTEM", payload: id } };
    case "ventilationSystem":
      return { dialoog: "ventilation-system", editId: id, weg: { type: "DELETE_VENTILATION_SYSTEM", payload: id } };
    case "coolingSystem":
      return { dialoog: "cooling-system", editId: id, weg: { type: "DELETE_COOLING_SYSTEM", payload: id } };
    case "hotWaterSystem":
      return { dialoog: "hot-water-system", editId: id, weg: { type: "DELETE_HOT_WATER_SYSTEM", payload: id } };
    case "solarPV":
      return { dialoog: "solar-pv", editId: id, weg: { type: "DELETE_SOLAR_PV", payload: id } };
    case "solarThermal":
      return { dialoog: "solar-thermal", editId: id, weg: { type: "DELETE_SOLAR_THERMAL", payload: id } };
    default:
      return null;
  }
}

function Werkblad({ ex }: { ex: Exemplaar }) {
  const { t } = useI18n();
  const { state, dispatch } = useEnergy();
  const { project, result, dialog } = state;
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const [zonesOpen, setZonesOpen] = useState(false);
  const heeftOppervlakte = useProjectStore((s) => s.exemplaren.some((e) => isOppervlakteBlad(e) && e.oppervlakte));
  const zetEnergie = useProjectStore((s) => s.zetEnergie);

  const open = useCallback((type: DialogType, editId: string | null = null) => dispatch({ type: "OPEN_DIALOG", payload: { type, editId } }), [dispatch]);
  const sluit = useCallback(() => dispatch({ type: "CLOSE_DIALOG" }), [dispatch]);
  const toon = useCallback((v: ViewMode) => dispatch({ type: "SET_VIEW_MODE", payload: v }), [dispatch]);
  const naam = project.name || ex.naam;

  const importeer = async () => {
    const gekozen = await kiesImport();
    if (!gekozen) return;
    try {
      const { project: nieuw, warnings } = leesImport(gekozen.naam, gekozen.bytes);
      const leeg = project.zones.length === 0 && project.heatingSystems.length === 0 && project.constructions.length === 0;
      if (!leeg && !window.confirm(t("blad.importVervangen", { naam: gekozen.naam }))) return;
      zetEnergie(ex.id, { ...nieuw, name: nieuw.name || bladnaamVoorBestand(gekozen.naam) });
      dispatch({ type: "DESELECT_ITEM" });
      const geraden = warnings.map((w) => t("import.functionAmbiguous", { fn: t(`function.${w.buildingFunction}`) }));
      setMelding({ tekst: [t("blad.importGelukt", { naam: gekozen.naam }), ...geraden].join("\n") });
    } catch (err) {
      setMelding({ tekst: t("blad.importMislukt", { fout: (err as Error).message }), fout: true });
    }
  };

  const bewaar = (inhoud: string | Uint8Array, bestand: string, extensie: string, type: string) => {
    bewaarUitvoer(inhoud, bestand, extensie, type).catch((err) => setMelding({ tekst: t("blad.opslaanMislukt", { fout: (err as Error).message }), fout: true }));
  };

  const gekozen = bewerking(project, state.selectedItemType, state.selectedItemId);
  const vereist = result ? undefined : t("export.requiresResult");
  const knop = (id: string, label: string, icoon: string, doe: () => void, extra: Partial<LintKnop> = {}): LintKnop => ({ id, label, icoon, doe, ...extra });
  const ui = "calculations" as const;

  useModuleLintVoor(ex.id, t("lint.titel"), [
    {
      label: t("ribbon.project"),
      knoppen: [
        knop("projectinfo", t("ribbon.projectInfo"), "project.properties", () => open("project-info"), { sprite: "standard" }),
        knop("zones-opp", t("lint.zonesUitOppervlakte"), "assistant.floorplan", () => setZonesOpen(true), { sprite: ui, titel: heeftOppervlakte ? t("lint.zonesUitOppervlakteUitleg") : t("zones.geenOppervlakte"), uitgeschakeld: !heeftOppervlakte }),
        knop("importeren", t("lint.importeren"), "file.import", () => void importeer(), { sprite: ui, titel: t("lint.importerenUitleg") }),
      ],
    },
    {
      label: t("ribbon.envelope"),
      knoppen: [
        knop("zone", t("lint.zone"), "assistant.floorplan", () => open("zone-editor"), { sprite: ui, klein: true, titel: t("ribbon.addZone") }),
        knop("constructie", t("lint.constructie"), "data.table", () => open("construction-editor"), { sprite: "standard", klein: true, titel: t("ribbon.addConstruction") }),
        knop("vlak", t("lint.vlak"), "draw.rectangle", () => open("surface-editor"), { sprite: "standard", klein: true, titel: t("ribbon.addSurface") }),
        knop("raam", t("lint.raam"), "window.restore", () => open("window-editor"), { sprite: "standard", klein: true, titel: t("ribbon.addWindow") }),
        knop("koudebrug", t("lint.koudebrug"), "measure.distance", () => open("thermal-bridge"), { sprite: "standard", klein: true, titel: t("ribbon.addThermalBridge") }),
        knop("luchtdicht", t("ribbon.airTightness"), "ventilation.balanced", () => open("air-tightness", state.selectedItemType === "zone" ? state.selectedItemId : null), { sprite: ui, klein: true }),
      ],
    },
    {
      label: t("ribbon.installations"),
      knoppen: [
        knop("verwarming", t("ribbon.heating"), "ventilation.supply", () => open("heating-system"), { sprite: ui, klein: true, titel: t("ribbon.addHeating") }),
        knop("ventilatie", t("ribbon.ventilation"), "ventilation.balanced", () => open("ventilation-system"), { sprite: ui, klein: true, titel: t("ribbon.addVentilation") }),
        knop("koeling", t("ribbon.cooling"), "ventilation.extract", () => open("cooling-system"), { sprite: ui, klein: true, titel: t("ribbon.addCooling") }),
        knop("warmwater", t("ribbon.hotWater"), "draw.circle", () => open("hot-water-system"), { sprite: "standard", klein: true, titel: t("ribbon.addHotWater") }),
      ],
    },
    {
      label: t("ribbon.renewables"),
      knoppen: [
        knop("pv", t("ribbon.solarPV"), "data.apply", () => open("solar-pv"), { sprite: ui, klein: true, titel: t("ribbon.addSolarPV") }),
        knop("zonthermisch", t("ribbon.solarThermal"), "status.info", () => open("solar-thermal"), { sprite: "standard", klein: true, titel: t("ribbon.addSolarThermal") }),
      ],
    },
    {
      label: t("lint.selectie"),
      knoppen: [
        knop("bewerken", t("lint.bewerken"), "edit.paste", () => gekozen && open(gekozen.dialoog, gekozen.editId), { sprite: "standard", uitgeschakeld: !gekozen, titel: gekozen ? undefined : t("lint.geenSelectie"), klein: true }),
        knop("verwijderen", t("lint.verwijderen"), "edit.delete", () => {
          if (!gekozen) return;
          dispatch(gekozen.weg);
          dispatch({ type: "DESELECT_ITEM" });
        }, { sprite: ui, uitgeschakeld: !gekozen, titel: gekozen ? undefined : t("lint.geenSelectie"), klein: true }),
      ],
    },
    {
      label: t("lint.weergave"),
      knoppen: [
        knop("v-project", t("ribbon.project"), "project.folder", () => toon("project"), { sprite: "standard", actief: state.viewMode === "project", klein: true }),
        knop("v-schil", t("ribbon.envelope"), "assistant.floorplan", () => toon("envelope"), { sprite: ui, actief: state.viewMode === "envelope", klein: true }),
        knop("v-resultaten", t("ribbon.results"), "data.chart", () => toon("results"), { sprite: "standard", actief: state.viewMode === "results", klein: true, titel: t("ribbon.bengResults") }),
        knop("v-rapport", t("ribbon.report"), "report.generate", () => toon("report"), { sprite: "standard", actief: state.viewMode === "report", klein: true }),
        knop("v-3d", t("lint.model3d"), "view.orbit", () => toon("model3d"), { sprite: "standard", actief: state.viewMode === "model3d", klein: true, titel: t("ribbon.model3d") }),
        knop("v-paneel", t("lint.paneel"), "panel.right", () => dispatch({ type: "TOGGLE_PREVIEW" }), { sprite: "standard", actief: state.previewVisible, klein: true, titel: t("ribbon.preview") }),
      ],
    },
    {
      label: t("ribbon.tools"),
      knoppen: [
        knop("u-waarde", t("lint.uwaarde"), "calc.quantities-visible", () => toon("uvalue-calc"), { sprite: ui, actief: state.viewMode === "uvalue-calc", klein: true, titel: t("ribbon.uvalueCalc") }),
        knop("psi", t("lint.psi"), "measure.distance", () => toon("thermal-bridge-calc"), { sprite: "standard", actief: state.viewMode === "thermal-bridge-calc", klein: true, titel: t("ribbon.thermalBridgeCalc") }),
        knop("warmtepomp", t("lint.warmtepomp"), "ventilation.supply", () => toon("heat-pump-sizing"), { sprite: ui, actief: state.viewMode === "heat-pump-sizing", klein: true, titel: t("ribbon.heatPumpSizing") }),
      ],
    },
    {
      label: t("lint.uitvoer"),
      knoppen: [
        knop("voorbeeld", t("lint.afdrukvoorbeeld"), "view.report-preview", () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen"), { sprite: "standard" }),
        knop("rapport-html", t("lint.rapportHtml"), "report.generate", () => result && bewaar(generateReportHTML(project, result), `BENG-rapport ${naam}`, "html", "text/html"), { sprite: "standard", uitgeschakeld: !result, titel: vereist, klein: true }),
        knop("ifc-beng", t("lint.ifcBeng"), "ifc.export", () => result && bewaar(exportBENGToIFCString(project, result), `BENG ${naam}`, "ifc", "application/x-step"), { sprite: "standard", uitgeschakeld: !result, titel: vereist, klein: true }),
        knop("ifc-model", t("lint.ifcModel"), "ifc.export", () => bewaar(exportModelToIFC(project), naam, "ifc", "application/x-step"), { sprite: ui, klein: true, titel: t("ribbon.exportModelIFC") }),
        knop("uitwisseling", t("lint.uitwisseling"), "file.export", () => result && bewaar(exportToEnergyExchange(project, result), naam, "oesx", "application/zip"), { sprite: ui, uitgeschakeld: !result, titel: vereist, klein: true }),
        knop("gebouwmodel", t("lint.gebouwmodel"), "file.export", () => bewaar(exportToBuildingModel(project), naam, "epa", "application/zip"), { sprite: ui, klein: true, titel: t("ribbon.exportBuildingModel") }),
      ],
    },
  ]);

  return (
    <div className="energie-blad">
      <header className="energie-kop">
        <h2>{ex.naam}</h2>
        <span className="energie-sub">{t(`function.${project.buildingFunction}`)}{project.city ? ` · ${project.city}` : ""}</span>
        <span className="energie-ruimte" />
        <span className="energie-sub">{t("blad.methode")}</span>
      </header>
      {melding && (
        <div className={`energie-melding${melding.fout ? " fout" : ""}`} role="status">
          <span>{melding.tekst}</span>
          <button className="oa-button oa-button--compact btn btn-sm" onClick={() => setMelding(null)}>{t("blad.sluiten")}</button>
        </div>
      )}
      <div className="energie-werkvlak">
        <ProjectBrowser />
        <MainView />
        {state.previewVisible ? <PreviewPanel /> : <PropertiesPanel />}
      </div>

      {dialog.type === "project-info" && <ProjectInfoDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "zone-editor" && <ZoneEditorDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "construction-editor" && <ConstructionEditorDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "surface-editor" && <SurfaceEditorDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "window-editor" && <WindowEditorDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "thermal-bridge" && <ThermalBridgeDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "air-tightness" && <AirTightnessDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "heating-system" && <HeatingSystemDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "ventilation-system" && <VentilationSystemDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "cooling-system" && <CoolingSystemDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "hot-water-system" && <HotWaterSystemDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "solar-pv" && <SolarPVDialog editId={dialog.editId} onClose={sluit} />}
      {dialog.type === "solar-thermal" && <SolarThermalDialog editId={dialog.editId} onClose={sluit} />}
      {zonesOpen && <ZonesUitOppervlakteDialoog bladId={ex.id} onClose={() => setZonesOpen(false)} onKlaar={(tekst) => setMelding({ tekst })} />}
    </div>
  );
}

export default function EnergieEditor({ ex }: { ex: Exemplaar }) {
  const { t } = useI18n();
  if (!ex.energie) return <div className="energie-blad"><p>{t("blad.geenModel")}</p></div>;
  return (
    <EnergyProvider bladId={ex.id}>
      <Werkblad ex={ex} />
    </EnergyProvider>
  );
}
