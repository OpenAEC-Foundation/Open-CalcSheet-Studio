/**
 * Open Geotechniek Studio, live in CalcSheet: een rekenblad leest een berekening uit de
 * Geotechniek Studio die open staat, met `@kern naam = studio_get_calculation`
 * (src-tauri/src/geo_studio.rs start de live server van die app en geeft de vraag door).
 *
 * Alleen lezen (`GEO_TOOLS` in de rekenkern). Het antwoord is een momentopname: het
 * wordt bij het blad bewaard, en *Opnieuw ophalen* in het blad haalt de stand van nu.
 *
 * Welke berekening: het veld `id` van het blok is het id uit Geotechniek Studio, de naam
 * van de berekening daar, of `actief`: de berekening die daar open staat als dat een
 * paaldraagvermogen is, en anders het paaldraagvermogen dat het laatst gewijzigd is.
 *
 * Buiten de desktop-app is er geen Geotechniek Studio: dan gooit een aanroep een `FemFout`.
 */
import { FemFout } from "./femStudio.ts";

/** De module van Geotechniek Studio waar `actief` naar zoekt. */
export const PAALMODULE = "pile-bearing-capacity";

/** Een lijst langer dan dit gaat niet mee in het antwoord: krommen en profielen horen in Geotechniek Studio. */
export const MAX_LIJST = 40;

export interface GeoBerekening {
  id: string;
  name?: string;
  moduleId?: string;
  updatedAt?: string;
}
export interface GeoStand {
  activeCalculationId?: string | null;
  calculations?: GeoBerekening[];
}

/**
 * Het id van de berekening die het blad bedoelt, of de reden waarom die er niet is.
 * `vraag`: een id, een naam, of `actief` (ook leeg). Puur: de controles laden dit in Node.
 */
export function kiesBerekening(stand: GeoStand, vraag: string): { id: string } | { fout: string } {
  const lijst = stand.calculations ?? [];
  const kaal = vraag.trim();
  if (kaal === "" || kaal.toLowerCase() === "actief" || kaal.toLowerCase() === "active") {
    const palen = lijst.filter((c) => c.moduleId === PAALMODULE);
    const open = palen.find((c) => c.id === stand.activeCalculationId);
    if (open) return { id: open.id };
    if (palen.length === 0) return { fout: "In Open Geotechniek Studio staat geen berekening van het paaldraagvermogen open." };
    return { id: [...palen].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))[0].id };
  }
  const opId = lijst.find((c) => c.id === kaal);
  if (opId) return { id: opId.id };
  const opNaam = lijst.filter((c) => (c.name ?? "").trim().toLowerCase() === kaal.toLowerCase());
  if (opNaam.length === 1) return { id: opNaam[0].id };
  if (opNaam.length > 1) return { fout: `In Open Geotechniek Studio heten ${opNaam.length} berekeningen "${kaal}": geef het id.` };
  const namen = lijst.map((c) => c.name).filter(Boolean).join(", ");
  return { fout: `Open Geotechniek Studio heeft geen berekening "${kaal}"${namen ? `; wel: ${namen}` : ""}.` };
}

/** Het antwoord zonder de lange lijsten (de sondeerkromme, de last-zakkingslijn): het blad rekent met de getallen. */
export function zonderLangeLijsten(x: unknown): unknown {
  if (Array.isArray(x)) return x.length > MAX_LIJST ? undefined : x.map(zonderLangeLijsten).filter((v) => v !== undefined);
  if (x && typeof x === "object") {
    const uit: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) {
      const w = zonderLangeLijsten(v);
      if (w !== undefined) uit[k] = w;
    }
    return uit;
  }
  return x;
}

function inDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function roep(tool: string, argumenten: unknown): Promise<unknown> {
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    return await invoke<unknown>("geo_studio_aanroep", { tool, argumenten });
  } catch (e) {
    const fout = e as { melding?: unknown } | string;
    throw new FemFout(typeof fout === "string" ? fout : typeof fout?.melding === "string" ? fout.melding : String(e));
  }
}

/** Eén leesvraag aan de Geotechniek Studio die open staat. Zoekt eerst de berekening op als het blok een naam of `actief` geeft. */
export async function geoStudioAanroep(tool: string, argumenten: unknown): Promise<unknown> {
  if (!inDesktop()) throw new FemFout("no desktop app", undefined, "geenDesktop");
  let args = (argumenten ?? {}) as Record<string, unknown>;
  if (tool !== "studio_get_state" && typeof args.id === "string") {
    const stand = (await roep("studio_get_state", {})) as GeoStand;
    const keuze = kiesBerekening(stand, args.id);
    if ("fout" in keuze) throw new FemFout(keuze.fout);
    args = { ...args, id: keuze.id };
  }
  return zonderLangeLijsten(await roep(tool, args));
}
