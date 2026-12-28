/**
 * De beelden van `@fembeeld`-blokken in de app: ophalen bij Open FEM Studio via de eigen
 * opdracht van de FEM-brug (femStudio.ts, `fem_studio_beelden`), vastleggen bij het blad
 * (projectStore `zetFemBeelden`) en invullen in de uitwerking. Het ophalen zelf staat zuiver
 * in femBeeldenOphalen.ts.
 *
 * Wanneer: na elke doorrekening in de werkruimte (doorrekening.ts) en vóór het afdrukken
 * (femToetsing.ts, werkToetsingenBij), zodra het `@fem`-model gerekend is. In elke
 * weergave: `useFemBeeldenWacht` (in App.tsx) laat het actieve blad met een `@fembeeld`-
 * blok ook doorrekenen als alleen het afdrukvoorbeeld open is, dat in leesmodus rekent. Dat
 * is dezelfde doorrekening als die van de uitwerking en het beeld (zelfde sleutel), dus
 * geen extra rekenwerk, en de worker rekent bij snel typen alleen de laatste stand. Buiten de
 * desktop-app is er geen FEM Studio: dan staat bij elk beeld dat het niet beschikbaar is.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
import i18next from "i18next";
import { vulBladBeelden, type EvaluatedFemBeeld, type FemRekenmodel } from "@ifc-calc/core";
import { femStudioBeelden, femStudioStatus } from "./femStudio";
import { vastgelegdVerzoek } from "./toetsCache";
import {
  abonneerBeelden,
  beeldMeldingen,
  beeldVersie,
  haalFemBeelden,
  vergeetMeldingen,
} from "./femBeeldenOphalen";
import { useProjectStore } from "../store/projectStore";
import { useModelBladBeelden } from "../requirements/model/ModelBeelden";
import { useActiefExemplaar, useProjectScope } from "../store/actiefBlad";
import { useDoorrekening } from "./doorrekening";

/** Per blad de blokken van de laatste doorrekening: voor de knop "Beelden opnieuw ophalen". */
const laatste = new Map<string, EvaluatedFemBeeld[]>();
let laatsteVersie = 0;
const laatsteLuisteraars = new Set<() => void>();

function zetLaatste(blad: string, blokken: readonly EvaluatedFemBeeld[]) {
  const was = laatste.get(blad);
  if (was && was.length === blokken.length && was.every((b, i) => b === blokken[i])) return;
  laatste.set(blad, [...blokken]);
  laatsteVersie++;
  for (const l of laatsteLuisteraars) l();
}

const teksten = () => ({
  geenDesktop: i18next.t("werkruimte:femBeeld.geenDesktop"),
  geenBeeld: (naam: string, reden: string) => i18next.t("werkruimte:femBeeld.geenBeeld", { naam, reden }),
  geenModel: (model: string) => i18next.t("werkruimte:femBeeld.geenModel", { model }),
  zonderKanaal: i18next.t("werkruimte:femBeeld.zonderKanaal"),
});

/** Haalt de beelden op die de blokken van dit blad missen. */
export function vraagFemBeelden(blad: string, blokken: readonly EvaluatedFemBeeld[], opnieuw = false): Promise<void> {
  if (!blokken.length) return Promise.resolve();
  zetLaatste(blad, blokken);
  return haalFemBeelden({
    blokken,
    huidige: useProjectStore.getState().exemplaren.find((e) => e.id === blad)?.beelden,
    modelVan: (hash) => {
      const v = vastgelegdVerzoek(hash);
      return v && v.vorm === "fem-plaat/1" ? (v as unknown as FemRekenmodel) : undefined;
    },
    brug: { roep: femStudioBeelden },
    leg: (bij) => useProjectStore.getState().zetFemBeelden(blad, bij),
    teksten: teksten(),
    femVersie: async () => (await femStudioStatus()).versie ?? undefined,
    opnieuw,
  });
}

/** Een klik in de uitwerking: op "Beelden opnieuw ophalen" van een `@fembeeld`-blok? */
export function klikOpFemBeeldKnop(doel: EventTarget | null, blad: string | undefined): boolean {
  const knop = doel instanceof Element ? doel.closest<HTMLElement>("[data-fembeeld-ophalen]") : null;
  if (!knop || !blad) return false;
  haalBeeldenOpnieuw(blad, knop.dataset.fembeeldOphalen);
  return true;
}

/**
 * De knop "Beelden opnieuw ophalen": vergeet wat er misging en vraagt alle beelden van
 * het blad (of van één model) opnieuw, met de blokken van de laatste doorrekening.
 */
export function haalBeeldenOpnieuw(blad: string, model?: string): void {
  const blokken = (laatste.get(blad) ?? []).filter((b) => model === undefined || b.model === model);
  vergeetMeldingen(blokken.flatMap((b) => b.beelden.map((v) => v.sleutel ?? "")).filter(Boolean));
  void vraagFemBeelden(blad, blokken, true);
}

/** Heeft dit blad `@fembeeld`-blokken met een gerekend model? Voor de knop in het afdrukvoorbeeld. */
export function useHeeftFemBeelden(blad: string | undefined): boolean {
  useSyncExternalStore(
    (l) => {
      laatsteLuisteraars.add(l);
      return () => {
        laatsteLuisteraars.delete(l);
      };
    },
    () => laatsteVersie, () => laatsteVersie);
  return !!blad && (laatste.get(blad)?.length ?? 0) > 0;
}

/** Een `@fembeeld`-blok in de rekentekst. */
const HEEFT_FEM_BEELD = /^\s*@(fembeeld|femimage)\b/im;

/**
 * Houdt de beelden van het actieve blad bij, in elke weergave. Het afdrukvoorbeeld rekent in
 * leesmodus en vraagt niets; daarom rekent het actieve blad met een `@fembeeld`-blok hier ook
 * door in de werkruimte, met dezelfde argumenten als de uitwerking (Preview.tsx) en het beeld
 * (bladResultaat.ts). Is een van die twee er, dan is het dezelfde doorrekening; anders rekent
 * de worker één keer per stand. Elke doorrekening met blokken gaat naar `vraagFemBeelden`,
 * ook een die al bewaard was (dan vraagt hij alleen wat er nog mist).
 */
export function useFemBeeldenWacht(): void {
  const ex = useActiefExemplaar();
  const scope = useProjectScope();
  const source = ex?.source ?? "";
  const metBlok = HEEFT_FEM_BEELD.test(source);
  const { doorrekening, bezig } = useDoorrekening(ex?.id, metBlok ? source : "", ex?.waarden ?? GEEN, scope, ex?.naam ?? "");
  // Alleen de doorrekening van deze stand: de vorige (die blijft staan tot de nieuwe er is)
  // heeft de sleutels van het oude model, en zou beelden halen die meteen verouderd zijn.
  const blokken = metBlok && !bezig ? doorrekening?.femBeelden : undefined;
  const id = ex?.id;
  // Ook als de beelden van het blad veranderen (ongedaan maken): dan komt wat ontbreekt
  // uit de sessie terug; is alles er, dan vraagt dit niets.
  const beelden = ex?.beelden;
  useEffect(() => {
    if (id && blokken?.length) void vraagFemBeelden(id, blokken);
  }, [id, blokken, beelden]);
}

const GEEN: Record<string, string> = {};

/** De versie van de meldingen: verandert als een beeld onderweg is of het ophalen mislukte. */
export function useBeeldVersie(): number {
  return useSyncExternalStore(abonneerBeelden, beeldVersie, beeldVersie);
}

/**
 * Een blad van een variant heeft een eigen id (`<blad>~<variant>`, varianten.ts); de beelden
 * zijn die van het blad zelf.
 */
const bladVan = (id: string | undefined) => id?.split("~")[0];

/**
 * Vult de figuren van `beeld(…)` en `@fembeeld` in een opgeschoonde uitwerking met de
 * beelden van het blad (core: vulBladBeelden). `taal`: die van de uitvoer.
 */
export function useBladBeeldenInvullen(html: string, bladId: string | undefined, taal: string): string {
  const id = bladVan(bladId);
  const beelden = useProjectStore((s) => (id ? s.exemplaren.find((e) => e.id === id)?.beelden : undefined));
  const versie = useBeeldVersie();
  const model = useModelBladBeelden(html);
  return useMemo(
    () => (html.includes("calc-blad-beeld") ? vulBladBeelden(html, model ? { ...model, ...beelden } : beelden, { taal, meldingen: beeldMeldingen() }) : html),
    // versie: de meldingen veranderen buiten React om.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [html, beelden, model, taal, versie],
  );
}
