/**
 * Het rapport als PDF wegschrijven zonder printdialoog (src-tauri/src/rapport_pdf.rs).
 *
 * De knop Rapport (PDF) vraagt eerst om een bestandsnaam. Daarna zet het afdrukken de
 * vellen klaar (App.tsx, rapport/afdruk/drukvellen.ts) en schrijft WebView2 ze weg. In
 * de browser en op een platform zonder die opdracht blijft de printdialoog over.
 */
import i18next from "../i18n/config";
import { papierNu } from "../components/calc/paginering";
import type { AfdrukSoort } from "../store/printStore";

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** Kan deze app het rapport zelf wegschrijven? Dat weet alleen de Rust-schil. */
export async function kanRapportPdfSchrijven(): Promise<boolean> {
  if (!isTauri()) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<boolean>("rapport_pdf_beschikbaar").catch(() => false);
}

/**
 * Vraagt waar de PDF moet komen; `null` als de gebruiker annuleert. Staat het project
 * al in een bestand, dan opent de dialoog in die map.
 */
export async function kiesRapportPdf(naam: string, projectPad: string | null): Promise<string | null> {
  const { save } = await import("@tauri-apps/plugin-dialog");
  const bestand = `${(naam.trim() || "rapport").replace(/[\\/:*?"<>|]/g, "_")}.pdf`;
  const scheiding = projectPad?.match(/[\\/]/)?.[0];
  const map = projectPad && scheiding ? projectPad.slice(0, projectPad.lastIndexOf(scheiding)) : null;
  const pad = await save({
    title: i18next.t("werkruimte:pdf.opslaanTitel"),
    defaultPath: map ? `${map}${scheiding}${bestand}` : bestand,
    filters: [{ name: i18next.t("werkruimte:pdf.filter"), extensions: ["pdf"] }],
  });
  if (!pad) return null;
  return /\.pdf$/i.test(pad) ? pad : `${pad}.pdf`;
}

/** Een bladwijzer in de PDF: de titel, het niveau (1 = hoofdstuk) en het id van de kop op de vellen. */
export interface PdfKop { titel: string; niveau: number; doel: string }

/**
 * Schrijft wat er op dit moment voor de afdruk klaarstaat naar `pad`. Met `koppen` krijgt
 * de PDF bladwijzers (src-tauri/src/bladwijzers.rs). Geeft het aantal geschreven bytes.
 */
export async function schrijfRapportPdf(pad: string, koppen: readonly PdfKop[] = []): Promise<number> {
  const { invoke } = await import("@tauri-apps/api/core");
  // Op macOS drukt de web view af zoals de dialoog dat doet: met dezelfde paginaregels
  // (zetPaginaStijl) en het papier van het project. Elders staat dat al in de opmaak.
  const mac = await invoke<boolean>("systeem_afdrukken_beschikbaar").catch(() => false);
  if (mac) zetPaginaStijl();
  try {
    return await invoke<number>("rapport_pdf_schrijven", { pad, koppen, papier: papierNu() });
  } finally {
    if (mac) haalPaginaStijlWeg();
  }
}

/**
 * Zegt waarom de PDF er niet is, en wacht tot dat gelezen is: `alert` wacht in de app
 * niet (de dialoogplugin vervangt hem), en de printdialoog komt hierna.
 */
export async function meldRapportPdfFout(pad: string, fout: unknown): Promise<void> {
  const { message } = await import("@tauri-apps/plugin-dialog");
  await message(i18next.t("werkruimte:pdf.schrijvenMislukt", { pad, fout: String(fout) }), { kind: "warning" })
    .catch((err) => console.warn("Melding niet getoond:", err));
}

/**
 * Het rapport als PDF, vanuit het lint (knop Rapport) of vanuit Bestand › Exporteren.
 * In de app op Windows vraagt het om een bestandsnaam en schrijft het zonder
 * printdialoog; anders, of als er iets misgaat bij het kiezen, neemt de printdialoog
 * het over ("Opslaan als PDF"). Een geannuleerde bestandskeuze doet niets.
 */
export async function rapportAlsPdf(): Promise<void> {
  const { usePrintStore } = await import("../store/printStore");
  const { useProjectStore } = await import("../store/projectStore");
  const { afdrukken, rapportNaarPdf } = usePrintStore.getState();
  try {
    if (await kanRapportPdfSchrijven()) {
      const { projectNaam, bestandspad } = useProjectStore.getState();
      const pad = await kiesRapportPdf(projectNaam, bestandspad);
      if (pad) rapportNaarPdf(pad);
      return;
    }
  } catch (err) {
    console.warn("Geen bestandsnaam gekozen; de printdialoog neemt het over:", err);
  }
  // Het hele project is het rapport: voorblad, hoofdstukken en bijlage A.
  afdrukken(null, "rapport");
}

/**
 * De vellen van het voorbeeld (het hele project, één blad of het rapport) als PDF, met een
 * bestandsnaam uit het project (en het blad): de knop "Opslaan als PDF". Kan de app dat niet, of lukt het kiezen niet, dan
 * neemt de printdialoog het over; een geannuleerde bestandskeuze doet niets.
 */
export async function afdrukAlsPdf(selectie?: string[] | null, soort?: AfdrukSoort): Promise<void> {
  const { usePrintStore } = await import("../store/printStore");
  const { useProjectStore } = await import("../store/projectStore");
  const { afdrukken, afdrukkenNaarPdf } = usePrintStore.getState();
  try {
    if (await kanRapportPdfSchrijven()) {
      const { projectNaam, bestandspad, exemplaren } = useProjectStore.getState();
      // Eén blad los: de bestandsnaam is dan "project - blad". Geen selectie of een ander soort
      // (het rapport) houdt de naam van het project.
      const huidig = usePrintStore.getState();
      const welke = selectie === undefined ? huidig.selectie : selectie;
      const alleenBlad = (soort ?? huidig.soort) === "bladen" && welke?.length === 1
        ? exemplaren.find((ex) => ex.id === welke[0])?.naam.trim()
        : "";
      const pad = await kiesRapportPdf(alleenBlad ? `${projectNaam} - ${alleenBlad}` : projectNaam, bestandspad);
      if (pad) afdrukkenNaarPdf(pad, selectie, soort);
      return;
    }
  } catch (err) {
    console.warn("Geen bestandsnaam gekozen; de printdialoog neemt het over:", err);
  }
  afdrukken(selectie, soort);
}

const PAGINA_STIJL = "data-afdruk-pagina";

/**
 * De web view van macOS kent geen benoemde pagina's: elk vel valt onder de algemene `@page`
 * (PrintDocument.css, marges van 24 en 20 mm). Dan past een vel niet op zijn pagina en komt
 * er na elk vel een lege pagina. Zolang de dialoog open is, geldt daarom een algemene
 * `@page` zonder marges en op het papier van de dialoog. De vellen dragen hun eigen marges.
 * De vellen zijn daarbij een halve millimeter lager dan het papier, zodat afronding ze niet
 * over de rand duwt.
 */
function zetPaginaStijl(): void {
  const stijl = document.createElement("style");
  stijl.setAttribute(PAGINA_STIJL, "");
  stijl.textContent =
    "@page { size: auto; margin: 0; }" +
    // Een tekenvel heeft zijn eigen hoogte in de stijl van het vel: dat blijft zoals het is.
    "html.rapportdruk .rpa-drukvellen .av-pagina:not([style*=\"height\"]) { height: calc(var(--vel-hoogte, 297mm) - 0.5mm) !important; }";
  document.head.appendChild(stijl);
}

function haalPaginaStijlWeg(): void {
  document.querySelectorAll(`style[${PAGINA_STIJL}]`).forEach((el) => el.remove());
}

/**
 * Opent de afdrukdialoog van macOS (src-tauri/src/rapport_pdf.rs). `false` als dat niet
 * kan: dan is `window.print()` aan de beurt. De dialoog meldt niet wanneer hij sluit.
 */
export async function systeemAfdrukken(papier: "letter" | "a4"): Promise<boolean> {
  if (!isTauri()) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    if (!(await invoke<boolean>("systeem_afdrukken_beschikbaar"))) return false;
    zetPaginaStijl();
    await invoke("systeem_afdrukken", { papier });
    return true;
  } catch (err) {
    haalPaginaStijlWeg();
    console.warn("De afdrukdialoog van het systeem opende niet:", err);
    return false;
  }
}

/**
 * Wacht tot de gebruiker weer in het venster werkt na een dialoog die niet meldt dat hij
 * sluit: de eerste klik of toets, ruim na het openen, en dan nog even voor het wegschrijven.
 * Zo blijven de vellen staan zolang de dialoog ze nodig heeft.
 */
export function naSysteemDialoog(klaar: () => void): void {
  const NA_OPENEN_MS = 1500;
  const NA_KLIK_MS = 3000;
  const MAX_MS = 10 * 60 * 1000;
  const begin = Date.now();
  let gedaan = false;
  const stop = () => {
    if (gedaan) return;
    gedaan = true;
    window.removeEventListener("pointerdown", bijInvoer, true);
    window.removeEventListener("keydown", bijInvoer, true);
    haalPaginaStijlWeg();
    klaar();
  };
  const bijInvoer = () => {
    if (Date.now() - begin < NA_OPENEN_MS) return;
    window.setTimeout(stop, NA_KLIK_MS);
  };
  window.addEventListener("pointerdown", bijInvoer, true);
  window.addEventListener("keydown", bijInvoer, true);
  window.setTimeout(stop, MAX_MS);
}
