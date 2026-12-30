/**
 * De 3D-modellen van het project in de app: een modelbestand kiezen en koppelen, en de
 * geometrie van elk gekoppeld model uit zijn bestand lezen. Wat een model in het project
 * ís, staat in store/modellen.ts; het lezen zelf in model/ifcLezen.ts (in een worker).
 *
 * De geometrie staat alleen in het geheugen (`useModelStand`). In de app (Tauri) wordt een
 * model bij het openen van het scherm Model uit zijn bestand gelezen: eerst op de plek
 * naast het projectbestand, dan op het absolute pad. Bij focus van het venster wordt de
 * wijzigingstijd bekeken; een gewijzigd bestand wordt opnieuw gelezen. In de browser is er
 * geen bestandstoegang: daar moet het bestand na het openen van het project opnieuw
 * gekozen worden.
 */
import { create } from "zustand";
import i18next from "../i18n/config";
import { useProjectStore } from "../store/projectStore";
import { inhoudHash, losOp, mapVan, naamVan, relatiefPad } from "../store/koppeling";
import { modelSoort, type ModelSoort, type ProjectModel } from "../store/modellen";
import type { GelezenModel } from "./ifcLezen";
import type { LeesAntwoord, LeesVraag } from "./ifcWorker";

export type ModelStand =
  | { stand: "laden" }
  | { stand: "klaar"; model: GelezenModel; hash: string }
  /** Het bestand staat niet meer op zijn plek, of er is geen bestandstoegang (browser). */
  | { stand: "geenBron" }
  | { stand: "fout"; melding: string };

/** De gelezen modellen, op het id van het model in het project. */
export const useModelStand = create<{ geladen: Record<string, ModelStand> }>(() => ({ geladen: {} }));

const zet = (id: string, stand: ModelStand) => useModelStand.setState((s) => ({ geladen: { ...s.geladen, [id]: stand } }));

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

// ── Lezen in de worker ────────────────────────────────────────────────────────

let worker: Worker | null = null;
let volgnummer = 0;
const wachtend = new Map<number, { klaar: (m: GelezenModel) => void; mis: (e: Error) => void }>();

function lees(bytes: Uint8Array, soort: ModelSoort): Promise<GelezenModel> {
  if (!worker) {
    worker = new Worker(new URL("./ifcWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<LeesAntwoord>) => {
      const wacht = wachtend.get(e.data.nr);
      wachtend.delete(e.data.nr);
      if (!wacht) return;
      if ("fout" in e.data) wacht.mis(new Error(e.data.fout));
      else wacht.klaar(e.data.model);
    };
    worker.onerror = (e) => {
      for (const w of wachtend.values()) w.mis(new Error(e.message || "worker"));
      wachtend.clear();
      worker?.terminate();
      worker = null;
    };
  }
  const nr = ++volgnummer;
  return new Promise((klaar, mis) => {
    wachtend.set(nr, { klaar, mis });
    // Een kopie: de bytes zijn hierna nog nodig voor de hash.
    worker!.postMessage({ nr, soort, bytes } satisfies LeesVraag);
  });
}

// ── Het bestand ───────────────────────────────────────────────────────────────

export interface Bron {
  pad: string;
  bytes: Uint8Array;
}

async function kiesBestand(): Promise<Bron | null> {
  const t = i18next.getFixedT(null, "werkruimte");
  if (isTauri()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { readFile } = await import("@tauri-apps/plugin-fs");
    const pad = await open({ title: t("model.kies"), multiple: false, directory: false, filters: [{ name: t("model.filter"), extensions: ["ifc", "ifcx"] }] });
    if (!pad || typeof pad !== "string") return null;
    return { pad, bytes: await readFile(pad) };
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".ifc,.ifcx";
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      f.arrayBuffer().then((buf) => resolve({ pad: f.name, bytes: new Uint8Array(buf) })).catch(reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

// ── Eén model voor het hele project (model/modelEnBouwplaats.ts) ───────────────

/** In de browser is er geen pad om opnieuw te lezen: de bytes van een gekozen bestand blijven hier. */
const browserBron = new Map<string, Uint8Array>();

type Luisteraar = (id: string, bron: Bron, soort: ModelSoort) => void;
const luisteraars: Luisteraar[] = [];
/** Meeluisteren met elk model dat gelezen is, met de bytes van zijn bestand. */
export function bijGelezen(fn: Luisteraar): void {
  luisteraars.push(fn);
}

let noodbron: ((m: ProjectModel) => Uint8Array | null) | null = null;
/** Waar de bytes vandaan komen als het bestand van een model niet te lezen is (een kopie in het project). */
export function zetNoodbron(fn: (m: ProjectModel) => Uint8Array | null): void {
  noodbron = fn;
}

/** De bytes van het bestand van een model: van schijf, uit de browser of uit de noodbron. */
export async function bronBytes(id: string): Promise<Uint8Array | null> {
  const m = useProjectStore.getState().modellen.find((x) => x.id === id);
  if (!m) return null;
  if (isTauri()) {
    const { readFile } = await import("@tauri-apps/plugin-fs");
    for (const pad of kandidaten(m)) {
      if ((await wijzigingstijd(pad)) === null) continue;
      try {
        return await readFile(pad);
      } catch {
        // De volgende plek proberen.
      }
    }
  }
  return browserBron.get(id) ?? noodbron?.(m) ?? null;
}

/** Wijzigingstijd per model bij de laatste lezing; alleen in de app. */
const gelezenTijd = new Map<string, number>();

async function wijzigingstijd(pad: string): Promise<number | null> {
  const { stat } = await import("@tauri-apps/plugin-fs");
  try {
    const info = await stat(pad);
    if (!info.isFile) return null;
    return info.mtime ? info.mtime.getTime() : info.size;
  } catch {
    return null;
  }
}

/** Waar het bestand kan staan: eerst naast het project, dan het absolute pad. */
function kandidaten(m: ProjectModel): string[] {
  const projectPad = useProjectStore.getState().bestandspad;
  const paden: string[] = [];
  if (projectPad && m.relatief && /[\\/]/.test(projectPad)) paden.push(losOp(mapVan(projectPad), m.relatief));
  if (!paden.some((p) => p.toLowerCase() === m.pad.toLowerCase())) paden.push(m.pad);
  return paden;
}

function plek(pad: string): { pad: string; relatief?: string } {
  const projectPad = useProjectStore.getState().bestandspad;
  const relatief = isTauri() && projectPad && /[\\/]/.test(projectPad) ? relatiefPad(mapVan(projectPad), pad) : undefined;
  return relatief ? { pad, relatief } : { pad };
}

/** Leest de bron en zet het model klaar; werkt het project bij met wat er in het bestand stond. */
async function verwerk(id: string, bron: Bron, soort: ModelSoort): Promise<void> {
  const hash = inhoudHash(bron.bytes);
  zet(id, { stand: "laden" });
  try {
    const model = await lees(bron.bytes, soort);
    for (const m of model.meldingen) console.warn(`Model ${naamVan(bron.pad)}: ${m}`);
    useProjectStore.getState().werkModelBij(id, {
      ...plek(bron.pad), soort, hash, gelezenOp: new Date().toISOString(), peilen: model.peilen, stramien: model.stramien,
    });
    zet(id, { stand: "klaar", model, hash });
    if (!isTauri()) browserBron.set(id, bron.bytes);
    for (const fn of luisteraars) {
      try {
        fn(id, bron, soort);
      } catch (err) {
        console.warn("Model: een luisteraar faalde:", err);
      }
    }
  } catch (err) {
    console.error("Model lezen mislukt:", err);
    zet(id, { stand: "fout", melding: (err as Error)?.message ?? String(err) });
  }
}

// ── Wat het scherm vraagt ─────────────────────────────────────────────────────

/** Een modelbestand kiezen en aan het project koppelen. Geeft het id, of null bij afbreken. */
export async function koppelModel(): Promise<string | null> {
  const bron = await kiesBestand();
  return bron ? koppelBron(bron) : null;
}

/** Een gelezen bestand als model aan het project koppelen. */
export async function koppelBron(bron: Bron): Promise<string | null> {
  const soort = modelSoort(bron.pad);
  if (!soort) {
    alert(i18next.t("werkruimte:model.geenModel", { naam: naamVan(bron.pad) }));
    return null;
  }
  const id = useProjectStore.getState().voegModelToe({
    naam: naamVan(bron.pad).replace(/\.ifcx?$/i, ""), soort, ...plek(bron.pad), zichtbaar: true,
    gelezenOp: new Date().toISOString(), hash: inhoudHash(bron.bytes), peilen: [], stramien: [],
  });
  if (isTauri()) gelezenTijd.set(id, (await wijzigingstijd(bron.pad)) ?? 0);
  await verwerk(id, bron, soort);
  return id;
}

/** Een ander bestand voor een model kiezen: de bron is verplaatst, of het project is in de browser geopend. */
export async function kiesBronOpnieuw(id: string): Promise<void> {
  const bron = await kiesBestand();
  if (!bron) return;
  const soort = modelSoort(bron.pad);
  if (!soort) {
    alert(i18next.t("werkruimte:model.geenModel", { naam: naamVan(bron.pad) }));
    return;
  }
  if (isTauri()) gelezenTijd.set(id, (await wijzigingstijd(bron.pad)) ?? 0);
  await verwerk(id, bron, soort);
}

async function leesVanSchijf(m: ProjectModel): Promise<void> {
  const { readFile } = await import("@tauri-apps/plugin-fs");
  for (const pad of kandidaten(m)) {
    const tijd = await wijzigingstijd(pad);
    if (tijd === null) continue;
    gelezenTijd.set(m.id, tijd);
    try {
      await verwerk(m.id, { pad, bytes: await readFile(pad) }, modelSoort(pad) ?? m.soort);
    } catch (err) {
      zet(m.id, { stand: "fout", melding: (err as Error)?.message ?? String(err) });
    }
    return;
  }
  if (!(await leesUitNoodbron(m))) zet(m.id, { stand: "geenBron" });
}

/** Het bestand staat nergens meer: lees de kopie in het project, als die er is. */
async function leesUitNoodbron(m: ProjectModel): Promise<boolean> {
  const bytes = noodbron?.(m);
  if (!bytes) return false;
  await verwerk(m.id, { pad: m.pad, bytes }, m.soort);
  return true;
}

/**
 * Zorgt dat elk model van het project gelezen is. Met `controleer` wordt ook de
 * wijzigingstijd van de al gelezen modellen bekeken.
 */
export async function laadModellen(controleer = false): Promise<void> {
  const { modellen } = useProjectStore.getState();
  const { geladen } = useModelStand.getState();
  // Wat niet meer in het project staat, hoeft niet in het geheugen te blijven.
  const over = Object.keys(geladen).filter((id) => !modellen.some((m) => m.id === id));
  if (over.length) useModelStand.setState((s) => ({ geladen: Object.fromEntries(Object.entries(s.geladen).filter(([id]) => !over.includes(id))) }));
  for (const m of modellen) {
    const nu = useModelStand.getState().geladen[m.id];
    if (nu?.stand === "laden") continue;
    // Een lezing van een ander bestand (een ander project met hetzelfde id) telt niet.
    const geldig = nu?.stand === "klaar" && nu.hash === m.hash;
    if (!isTauri()) {
      if (!geldig && nu?.stand !== "fout" && !(await leesUitNoodbron(m))) zet(m.id, { stand: "geenBron" });
      continue;
    }
    if (geldig && !controleer) continue;
    if (geldig) {
      const paden = kandidaten(m);
      let zelfde = false;
      for (const pad of paden) {
        const tijd = await wijzigingstijd(pad);
        if (tijd === null) continue;
        zelfde = tijd === gelezenTijd.get(m.id);
        break;
      }
      if (zelfde) continue;
    }
    await leesVanSchijf(m);
  }
}
