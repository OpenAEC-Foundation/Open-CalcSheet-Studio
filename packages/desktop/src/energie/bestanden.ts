/**
 * Bestanden van het energieblad: een model inlezen uit de losse energie-app (`.oes`,
 * `.oes.json`), uit een energie-uitwisselingsbestand (`.oesx`) of uit een
 * gebouwmodelbestand van een extern pakket (`.epa`, `.zip`, `.xml`), en de uitvoer
 * (rapport, IFC, uitwisselbestanden) opslaan.
 */
import i18next from "i18next";
import { strToU8, zipSync } from "fflate";
import { importFromBuildingModel, importFromEnergyExchange, type ImportResult } from "@openaec/energie";
import { leesEnergieBestand } from "../store/energieBlad";
import { useProjectStore } from "../store/projectStore";
import { kiesBestanden } from "../components/calc/jupyterBlad";

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** De extensies die het blad kan inlezen. */
export const IMPORT_EXTENSIES = ["oes", "json", "oesx", "epa", "zip", "xml"];

/** Een model uit een gekozen bestand; gooit een fout als het niet te lezen is. */
export function leesImport(naam: string, bytes: Uint8Array): ImportResult {
  const laag = naam.toLowerCase();
  if (laag.endsWith(".oesx")) return importFromEnergyExchange(bytes);
  const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (laag.endsWith(".epa") || laag.endsWith(".zip") || isZip) return importFromBuildingModel(bytes);
  const tekst = new TextDecoder("utf-8").decode(bytes);
  // Een los XML-bestand van het gebouwmodel: verpakt zoals het pakket het verwacht.
  if (laag.endsWith(".xml") || tekst.trimStart().startsWith("<")) return importFromBuildingModel(zipSync({ "project.xml": strToU8(tekst) }));
  return { project: leesEnergieBestand(tekst), warnings: [] };
}

/** Kiest één bestand om in te lezen; null als de gebruiker annuleert. */
export async function kiesImport(): Promise<{ naam: string; bytes: Uint8Array } | null> {
  const t = i18next.getFixedT(null, "energie");
  const [eerste] = await kiesBestanden(IMPORT_EXTENSIES, t("blad.bestandFilter"));
  return eerste ?? null;
}

/** De bestandsnaam zonder map en zonder de extensies van een energiemodel. */
export function bladnaamVoorBestand(naam: string): string {
  const los = naam.split(/[\\/]/).pop() ?? naam;
  return los.replace(/(\.oes)?\.json$/i, "").replace(/\.(oes|oesx|epa|zip|xml)$/i, "").trim();
}

/** Een gekozen bestand als nieuw energieblad (Toevoegen › uit een bestand). */
export async function voegEnergieBestandToe(): Promise<void> {
  const t = i18next.getFixedT(null, "energie");
  const gekozen = await kiesImport();
  if (!gekozen) return;
  try {
    const { project, warnings } = leesImport(gekozen.naam, gekozen.bytes);
    useProjectStore.getState().voegEnergieToe(project.name || bladnaamVoorBestand(gekozen.naam), project);
    const geraden = warnings.map((w) => t("import.functionAmbiguous", { fn: t(`function.${w.buildingFunction}`) }));
    if (geraden.length > 0) window.alert(geraden.join("\n"));
  } catch (err) {
    window.alert(t("blad.importMislukt", { fout: (err as Error).message }));
  }
}

/** Slaat uitvoer op: in de desktop-app via de bewaardialoog, in de browser als download. Geeft false bij annuleren. */
export async function bewaarUitvoer(inhoud: string | Uint8Array, naam: string, extensie: string, type: string): Promise<boolean> {
  const bestand = `${naam.replace(/[\\/:*?"<>|]+/g, "-") || "energie"}.${extensie}`;
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const fs = await import("@tauri-apps/plugin-fs");
    const t = i18next.getFixedT(null, "energie");
    const pad = await save({ title: t("blad.opslaan"), defaultPath: bestand, filters: [{ name: extensie.toUpperCase(), extensions: [extensie] }] });
    if (!pad) return false;
    if (typeof inhoud === "string") await fs.writeTextFile(pad, inhoud);
    else await fs.writeFile(pad, inhoud);
    return true;
  }
  const blob = new Blob([typeof inhoud === "string" ? inhoud : (inhoud.slice().buffer as ArrayBuffer)], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = bestand;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
