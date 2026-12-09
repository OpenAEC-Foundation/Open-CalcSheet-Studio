/**
 * Een tekstbestand opslaan: in de desktop-app via de bewaardialoog, in de browser via de
 * bestandskiezer of als download.
 */
import { bewaarAls } from "../../store/ifcInhoud";

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Geeft false als de gebruiker annuleert. */
export async function bewaarTekst(inhoud: string, naam: string, extensie: string, type: string): Promise<boolean> {
  const bestand = naam.replace(/[\\/:*?"<>|]+/g, "-");
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeTextFile } = await import("@tauri-apps/plugin-fs");
    const pad = await save({ title: "Opslaan", defaultPath: bestand, filters: [{ name: extensie.toUpperCase(), extensions: [extensie] }] });
    if (!pad) return false;
    await writeTextFile(pad, inhoud);
    return true;
  }
  bewaarAls(inhoud, bestand, type);
  return true;
}
