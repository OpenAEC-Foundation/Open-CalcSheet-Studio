/**
 * De beelden van `@fembeeld`-blokken (core: femBeeldBlok.ts) ophalen bij Open FEM Studio en
 * bij het blad vastleggen. Zuiver, zonder React, Tauri of stores: de rekenworker en de
 * controle (scripts/check-blad-beelden.mjs, met een nagebootste FEM-brug) laden dit ook. De
 * app geeft de brug, de beelden van het blad en het vastleggen mee (femBeelden.ts).
 *
 * Zoals bij de antwoorden van `@fem` (femToetsing.ts): een blok in de werkruimte (modus
 * `vragen`) geeft per beeld een sleutel, de hash van het model, de combinaties en de view.
 * Heeft het blad onder die naam geen beeld met die sleutel, dan ontbreekt het of is het
 * verouderd, en gaat het mee in één aanroep van `gui_render_views` per blok. Eerst
 * `gui_start_app { render_only: true }`: `gui_render_views` werkt alleen in een draaiende
 * app van FEM Studio, en `render_only` start daarvoor een eigen, onzichtbare app naast
 * de FEM Studio die de gebruiker misschien open heeft. Kent een oudere server dat veld
 * niet, dan zonder (`startApp`).
 *
 * Een beeld dat deze sessie al ophaalde, komt uit de sessie terug (na ongedaan maken, of
 * bij een ander blad met hetzelfde model). Een fout blijft per sleutel staan tot de knop
 * "Beelden opnieuw ophalen": niet bij elke ronde opnieuw proberen.
 */
import { FEM_BEELD_TOOL, femBeeldArgumenten, maakBeeldData } from "@ifc-calc/core";
import type { BeeldMelding, BladBeeld, EvaluatedFemBeeld, EvaluatedNode, FemRekenmodel } from "@ifc-calc/core";

/** De weg naar FEM Studio: alleen de tools voor beelden (`fem_studio_beelden` in de app). */
export interface BeeldBrug {
  roep(tool: string, argumenten: Record<string, unknown>): Promise<unknown>;
}

/** De meldingen in de taal van de app. */
export interface BeeldTeksten {
  /** Buiten de desktop-app: geen FEM Studio. */
  geenDesktop: string;
  /** FEM Studio gaf voor een view geen (bruikbaar) beeld. */
  geenBeeld: (naam: string, reden: string) => string;
  /** De rekenmodellen van het `@fem`-blok zijn niet (meer) vastgelegd. */
  geenModel: (model: string) => string;
  /** FEM Studio draait al zonder stuurkanaal (APP_DRAAIT_ZONDER_KANAAL): wat de gebruiker kan doen. */
  zonderKanaal: string;
}

export interface BeeldOpdracht {
  /** De blokken uit één doorgerekend blad (`verzamelFemBeelden`). */
  blokken: readonly EvaluatedFemBeeld[];
  /** De beelden die het blad nu heeft. */
  huidige: Record<string, BladBeeld> | undefined;
  /** Het rekenmodel van een geval, op de hash van zijn invoer (het vastgelegde verzoek van `@fem`). */
  modelVan: (hash: string) => FemRekenmodel | undefined;
  brug: BeeldBrug;
  /** Legt nieuwe beelden bij het blad vast. */
  leg: (bij: Record<string, BladBeeld>) => void;
  teksten: BeeldTeksten;
  /**
   * De versie van FEM Studio, voor de herkomst van een beeld. Het antwoord van
   * `gui_render_views` noemt alleen de versie van zijn eigen vorm (`versie: 1`).
   */
  femVersie?: () => Promise<string | undefined>;
  /** Ook wat er al is en wat eerder misging: de knop "Beelden opnieuw ophalen". */
  opnieuw?: boolean;
}

const meldingen = new Map<string, BeeldMelding>();
const sessie = new Map<string, BladBeeld>();
const onderweg = new Set<string>();
let appGestart: Promise<unknown> | null = null;
let versie = 0;
const luisteraars = new Set<() => void>();

function meld() {
  versie++;
  for (const l of luisteraars) l();
}

/** Telt op bij elke wijziging in de meldingen: de uitwerking vult de beelden dan opnieuw. */
export function beeldVersie(): number {
  return versie;
}

export function abonneerBeelden(l: () => void): () => void {
  luisteraars.add(l);
  return () => {
    luisteraars.delete(l);
  };
}

/** Per sleutel: onderweg, of wat er misging (core: vulBladBeelden). */
export function beeldMeldingen(): Record<string, BeeldMelding> {
  return Object.fromEntries(meldingen);
}

/** Een ander project: wat deze sessie ophaalde, geldt daar niet vanzelf. */
export function wisBeeldSessie(): void {
  appGestart = null;
  if (!meldingen.size && !sessie.size) return;
  meldingen.clear();
  sessie.clear();
  meld();
}

/** De `@fembeeld`-blokken in een doorgerekend blad die beelden mogen vragen, ook in de takken van een `#if`. */
export function verzamelFemBeelden(nodes: readonly EvaluatedNode[]): EvaluatedFemBeeld[] {
  const uit: EvaluatedFemBeeld[] = [];
  const loop = (lijst: readonly EvaluatedNode[]) => {
    for (const n of lijst) {
      if (n.type === "fembeeld" && n.status === "klaar" && n.vragen) uit.push(n);
      const kinderen = (n as { children?: EvaluatedNode[] }).children;
      if (Array.isArray(kinderen)) loop(kinderen);
    }
  };
  loop(nodes);
  return uit;
}

/** De beelden van een blok die er niet zijn of verouderd zijn, en nu niet onderweg. */
export function nodigeBeelden(blok: EvaluatedFemBeeld, huidige: Record<string, BladBeeld> | undefined, opnieuw = false): string[] {
  return blok.beelden
    .filter((b) => b.sleutel && b.view && !b.fout)
    .filter((b) => !onderweg.has(b.sleutel!))
    .filter((b) => opnieuw || (huidige?.[b.naam]?.sleutel !== b.sleutel && meldingen.get(b.sleutel!)?.soort !== "fout"))
    .map((b) => b.naam);
}

/** De knop: vergeet wat er misging voor deze sleutels, zodat ze opnieuw gevraagd worden. */
export function vergeetMeldingen(sleutels: readonly string[]): void {
  let iets = false;
  for (const s of sleutels) iets = meldingen.delete(s) || iets;
  if (iets) meld();
}

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const geheel = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x > 0 ? x : undefined);

/** De melding en de gestructureerde fout van FEM Studio samen, om een code in te zoeken. */
function foutInhoud(e: unknown): string {
  const melding = e instanceof Error ? e.message : String(e);
  const extra = isObject(e) && e.gestructureerd !== undefined ? JSON.stringify(e.gestructureerd) : "";
  return `${melding} ${extra}`;
}

function foutTekst(e: unknown, t: BeeldTeksten): string {
  if (isObject(e) && e.code === "geenDesktop") return t.geenDesktop;
  if (/APP_DRAAIT_ZONDER_KANAAL/.test(foutInhoud(e))) return t.zonderKanaal;
  return e instanceof Error ? e.message : String(e);
}

/**
 * Weigert de server het veld `render_only` (een oudere FEM Studio): een fout in de
 * argumenten die het veld noemt, of die zegt dat er een onbekend veld is.
 */
const kentRenderOnlyNiet = (e: unknown) =>
  /render_only|additional ?propert|unknown (field|argument|propert)|unexpected (field|argument|propert)|unrecognized/i.test(foutInhoud(e));

/** Start de app voor de beelden: eerst als eigen onzichtbare app, bij een oudere server zonder. */
async function startApp(brug: BeeldBrug): Promise<unknown> {
  try {
    return await brug.roep("gui_start_app", { render_only: true });
  } catch (e) {
    if (!kentRenderOnlyNiet(e)) throw e;
    return brug.roep("gui_start_app", {});
  }
}

/**
 * Haalt de beelden op die de blokken missen en legt ze bij het blad vast. Klaar als alle
 * aanroepen terug zijn; een fout wordt een melding per sleutel, geen uitzondering.
 */
export async function haalFemBeelden(o: BeeldOpdracht): Promise<void> {
  const taken: Promise<void>[] = [];
  for (const blok of o.blokken) {
    const namen = nodigeBeelden(blok, o.huidige, o.opnieuw);
    if (!namen.length) continue;
    const views = blok.beelden.filter((b) => namen.includes(b.naam));
    // Wat deze sessie al heeft (na ongedaan maken): zonder FEM Studio terug.
    const uitSessie: Record<string, BladBeeld> = {};
    const vragen = views.filter((b) => {
      const s = o.opnieuw ? undefined : sessie.get(b.sleutel!);
      if (s) uitSessie[b.naam] = { ...s, titel: b.titel };
      return !s;
    });
    if (Object.keys(uitSessie).length) o.leg(uitSessie);
    if (!vragen.length) continue;
    const modellen = (blok.gevallen ?? []).map((g) => o.modelVan(g.hash));
    if (!modellen.length || modellen.some((m) => !m)) {
      for (const b of vragen) meldingen.set(b.sleutel!, { soort: "fout", tekst: o.teksten.geenModel(blok.model) });
      meld();
      continue;
    }
    for (const b of vragen) {
      onderweg.add(b.sleutel!);
      meldingen.set(b.sleutel!, { soort: "wacht" });
    }
    meld();
    taken.push((async () => {
      try {
        const argumenten = femBeeldArgumenten(blok, modellen as FemRekenmodel[], vragen.map((b) => b.naam));
        appGestart ??= startApp(o.brug).catch((e) => {
          appGestart = null;
          throw e;
        });
        await appGestart;
        const ant = await o.brug.roep(FEM_BEELD_TOOL, argumenten);
        const r = isObject(ant) ? ant : {};
        const lijst = Array.isArray(r.images) ? r.images.filter(isObject) : [];
        const fem = Array.isArray(r.meldingen) ? r.meldingen.filter((m): m is string => typeof m === "string") : [];
        const femVersie = await o.femVersie?.().catch(() => undefined);
        const bij: Record<string, BladBeeld> = {};
        for (const b of vragen) {
          const img = lijst.find((i) => i.name === b.naam);
          const gemaakt = typeof img?.base64 === "string" ? maakBeeldData(img.base64) : { fout: fem.join(" ") || "—" };
          if ("fout" in gemaakt) {
            meldingen.set(b.sleutel!, { soort: "fout", tekst: o.teksten.geenBeeld(b.naam, gemaakt.fout) });
            continue;
          }
          const beeld: BladBeeld = {
            data: gemaakt.data,
            titel: b.titel,
            bron: "fem-studio",
            sleutel: b.sleutel,
            datum: new Date().toISOString(),
            ...(femVersie ? { versie: femVersie } : {}),
            ...(geheel(img!.width_px) ? { breedtePx: geheel(img!.width_px) } : {}),
            ...(geheel(img!.height_px) ? { hoogtePx: geheel(img!.height_px) } : {}),
          };
          bij[b.naam] = beeld;
          sessie.set(b.sleutel!, beeld);
          meldingen.delete(b.sleutel!);
        }
        if (Object.keys(bij).length) o.leg(bij);
      } catch (e) {
        // De volgende keer de app opnieuw starten: misschien is hij intussen gesloten.
        appGestart = null;
        const tekst = foutTekst(e, o.teksten);
        for (const b of vragen) meldingen.set(b.sleutel!, { soort: "fout", tekst });
      } finally {
        for (const b of vragen) onderweg.delete(b.sleutel!);
        meld();
      }
    })());
  }
  await Promise.all(taken);
}
