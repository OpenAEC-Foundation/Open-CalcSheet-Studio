/**
 * De beelden van `@fembeeld`-blokken in de app: ophalen bij Open FEM Studio via de eigen
 * opdracht van de FEM-brug (femStudio.ts, `fem_studio_beelden`), vastleggen bij het blad
 * (projectStore `zetFemBeelden`) en invullen in de uitwerking. Het ophalen zelf staat zuiver
 * in femBeeldenOphalen.ts.
 *
 * Wanneer: na elke doorrekening in de werkruimte (doorrekening.ts) en vóór het afdrukken
 * (femToetsing.ts, werkToetsingenBij), zodra het `@fem`-model gerekend is. Buiten de
 * desktop-app is er geen FEM Studio: dan staat bij elk beeld dat het niet beschikbaar is.
 */
import { useMemo, useSyncExternalStore } from "react";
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

/** Per blad de blokken van de laatste doorrekening: voor de knop "Beelden opnieuw ophalen". */
const laatste = new Map<string, EvaluatedFemBeeld[]>();

const teksten = () => ({
  geenDesktop: i18next.t("werkruimte:femBeeld.geenDesktop"),
  geenBeeld: (naam: string, reden: string) => i18next.t("werkruimte:femBeeld.geenBeeld", { naam, reden }),
  geenModel: (model: string) => i18next.t("werkruimte:femBeeld.geenModel", { model }),
});

/** Haalt de beelden op die de blokken van dit blad missen. */
export function vraagFemBeelden(blad: string, blokken: readonly EvaluatedFemBeeld[], opnieuw = false): Promise<void> {
  if (!blokken.length) return Promise.resolve();
  laatste.set(blad, [...blokken]);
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
  const model = knop.dataset.fembeeldOphalen;
  const blokken = (laatste.get(blad) ?? []).filter((b) => b.model === model);
  vergeetMeldingen(blokken.flatMap((b) => b.beelden.map((v) => v.sleutel ?? "")).filter(Boolean));
  void vraagFemBeelden(blad, blokken, true);
  return true;
}

/** De versie van de meldingen: verandert als een beeld onderweg is of het ophalen mislukte. */
export function useBeeldVersie(): number {
  return useSyncExternalStore(abonneerBeelden, beeldVersie);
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
  return useMemo(
    () => (html.includes("calc-blad-beeld") ? vulBladBeelden(html, beelden, { taal, meldingen: beeldMeldingen() }) : html),
    // versie: de meldingen veranderen buiten React om.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [html, beelden, taal, versie],
  );
}
