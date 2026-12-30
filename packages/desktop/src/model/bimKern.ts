/**
 * De 3D-kern van Open BIM Suite in het scherm Model: de webversie van die kern in een iframe
 * (src-tauri: `bimviewer`), zonder zijn eigen vensterrand. Het lint van CalcSheet stuurt hem aan
 * met berichten: `{open, bytes}`, `{command}`, `{language}` en `{dark}`. De kern meldt zelf welke
 * opdrachten aan staan en welke nu niet kunnen: `{state: {on, off}}`.
 *
 * Er is één iframe voor de hele app, en hij blijft bestaan als het scherm dichtgaat: een groot
 * model hoeft zo maar één keer gelezen te worden. Hij hangt aan de body en ligt precies over de
 * plek die het scherm aanwijst; in de DOM verplaatsen zou hem opnieuw laten beginnen.
 */
import { create } from "zustand";
import i18next from "i18next";
import { MODEL_ID, useProjectStore } from "../store/projectStore";
import { bronBytes, isTauri } from "./modelLader";

// `aan` en `kanNiet`: welke opdrachten van de kern aan staan of nu niet kunnen, voor de knoppen in het lint.
export type KernStand = "uit" | "laden" | "klaar" | "fout";
export const useBimKern = create<{ stand: KernStand; melding: string; aanwezig: boolean | null; aan: string[]; kanNiet: string[] }>(() => ({ stand: "uit", melding: "", aanwezig: null, aan: [], kanNiet: [] }));

let frame: HTMLIFrameElement | null = null;
let open = "";

/** Of de kern bij deze app zit; alleen in de desktop-app. */
export async function kijkBimKern(): Promise<void> {
  if (useBimKern.getState().aanwezig !== null) return;
  let aanwezig = false;
  try {
    if (isTauri()) aanwezig = await (await import("@tauri-apps/api/core")).invoke<boolean>("bimviewer_aanwezig");
  } catch {
    // Een app zonder de kern: het scherm gebruikt de eigen weergave.
  }
  useBimKern.setState({ aanwezig });
}

/** Op Windows en Android heeft een eigen schema een http-adres, elders niet. */
const adres = () => (/Windows|Android/i.test(navigator.userAgent) ? "http://bimviewer.localhost/" : "bimviewer://localhost/");

const stuur = (bericht: object, over: Transferable[] = []) => frame?.contentWindow?.postMessage(bericht, "*", over);

export const bimOpdracht = (id: string) => {
  stuur({ command: id });
  frame?.focus();
};

const donker = () => ["dark", "blueprint", "high-contrast-dark"].includes(document.documentElement.dataset.oaTheme ?? "light");

/** Opent de modellen van het project die aan staan; nu het eerste, want de kern opent elk model in een eigen tab. */
export async function bimOpenModel(): Promise<void> {
  if (useBimKern.getState().stand !== "klaar") return;
  const m = useProjectStore.getState().modellen.find((x) => x.zichtbaar);
  const sleutel = m ? `${m.id}:${m.hash}` : "";
  if (!m || sleutel === open) return;
  open = sleutel;
  const bytes = await bronBytes(m.id);
  if (!bytes) {
    open = "";
    return;
  }
  const naam = m.pad.split(/[\\/]/).pop() || `${m.naam}.ifc`;
  // Een kopie: de kern krijgt de bytes in handen.
  const kopie = bytes.slice().buffer;
  stuur({ open: naam, bytes: kopie }, [kopie]);
  setTimeout(stuurTonen, 8000);
}

/** Laat in de 3D-kern alleen deze elementen zien (op GlobalId); leeg = alles. */
let teTonen: string[] | null = null;
export function toonInKern(ids: string[]): void {
  teTonen = ids;
  useProjectStore.getState().selecteer(MODEL_ID);
  stuurTonen();
}
function stuurTonen(): void {
  // Het model moet eerst gelezen zijn; de kern handelt berichten op volgorde af.
  if (teTonen && open && useBimKern.getState().stand === "klaar") {
    stuur({ show: teTonen });
    teTonen = null;
  }
}

function maak(): void {
  if (frame) return;
  useBimKern.setState({ stand: "laden", melding: "" });
  const f = document.createElement("iframe");
  f.className = "bim-kern";
  f.title = "Open BIM Suite";
  f.src = `${adres()}?embed=1&product=viewer`;
  Object.assign(f.style, { position: "fixed", border: "0", zIndex: "1", visibility: "hidden" });
  window.addEventListener("message", (e) => {
    if (e.source !== f.contentWindow || typeof e.data !== "object" || !e.data) return;
    if (e.data.viewer === "ready") {
      useBimKern.setState({ stand: "klaar" });
      stuur({ language: i18next.language });
      stuur({ dark: donker() });
      void bimOpenModel();
    } else if (e.data.state) {
      useBimKern.setState({ aan: e.data.state.on ?? [], kanNiet: e.data.state.off ?? [] });
    } else if (e.data.viewer === "fout" && useBimKern.getState().stand !== "klaar") {
      useBimKern.setState({ stand: "fout", melding: String(e.data.melding ?? "") });
    }
  });
  i18next.on("languageChanged", (taal) => stuur({ language: taal }));
  new MutationObserver(() => stuur({ dark: donker() })).observe(document.documentElement, { attributes: true, attributeFilter: ["data-oa-theme"] });
  document.body.append(f);
  frame = f;
}

/** Toont de kern over `plek`, tot de teruggegeven functie wordt aangeroepen. */
export function toonBimKern(plek: HTMLElement): () => void {
  maak();
  const f = frame!;
  let bezig = 0;
  const leg = () => {
    const r = plek.getBoundingClientRect();
    const stijl = { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` };
    for (const [k, w] of Object.entries(stijl)) if (f.style.getPropertyValue(k) !== w) f.style.setProperty(k, w);
    // Ligt er iets over de plek (het Bestand-scherm, een venster), dan gaat de kern even uit beeld.
    const boven = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const vrij = r.width > 1 && (boven === f || (boven !== null && plek.contains(boven)));
    const zicht = vrij ? "visible" : "hidden";
    if (f.style.visibility !== zicht) f.style.visibility = zicht;
    bezig = requestAnimationFrame(leg);
  };
  leg();
  void bimOpenModel();
  stuurTonen();
  return () => {
    cancelAnimationFrame(bezig);
    f.style.visibility = "hidden";
  };
}
