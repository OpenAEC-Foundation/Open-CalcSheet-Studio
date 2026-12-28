import { useMemo } from "react";
import i18next, { type TFunction } from "i18next";
import { useProjectStore, type Exemplaar } from "../../../store/projectStore";
import { useBureauStore } from "../../../store/bureauProfiel";
import { projectScope, type ProjectGegevens } from "../../../store/projectGegevens";
import { evalOptiesVan } from "../../../store/projectEenheden";
import { projectBladVan } from "../../../store/projectBlad";
import { gebruikteSymbolen } from "../../../rapport/belastingBronnen";
import type { BeeldEenheden } from "../../calc/beeldEenheden";
import { useBeeldEenheden } from "../../calc/useBeeldEenheden";
import { useHuisstijl } from "../../../store/huisstijlen";
import { bureauMetPakket, type Huisstijlpakket } from "../../../rapport/huisstijlPakket";
import { pakketVanBureau, vulPakketAan } from "../../../rapport/standaardPakket";
import { OPENAEC_BUREAU, type BureauProfiel, type LokaleInvoer, type Rapport } from "../../../rapport/model";
import { lokaalVan, normkeuzeVan, type Normkeuze } from "../../../rapport/normen/keuze";
import { fmt, notatie } from "../../../rapport/normwaarden";
import {
  bijlageRegels,
  bijlagen as bijlagenVan,
  bladenInBijlage,
  bouwOpzet,
  inhoudsopgave,
  type Bijlage,
  type Blad,
  type Inhoudsregel,
  type Rapportknoop,
} from "../../../rapport/opzet";
import type { Invulwaarden } from "../../../rapport/invullen";
import { rekenBladDoor, zorgVoorKernstijlen } from "../../calc/bladDoorrekenen";
import { bladVoorOpzet } from "../../calc/bladSoorten";
import type { CanvasUitwerking } from "../../calc/canvasRekenen";
import type { Resultaat } from "../../calc/bladResultaat";
import { metToetsingen } from "../../../rekenen/toetsCache";
import { useToetsVersie } from "../../../rekenen/femToetsing";

/*
 * Alles wat de afdruk van het rapport nodig heeft, op één plek verzameld.
 *
 * De taal van de afdruk is rapport.taal, niet de taal van de app: de vaste woorden
 * (`t`), de getallen (`f`, `n`) en de rekenbladen volgen het rapport.
 *
 * Het afdrukvoorbeeld rendert <RapportAfdruk />, en die leest alleen via deze hook. Wat naar
 * de printer gaat, is een kopie van de vellen van dat voorbeeld (drukvellen.ts).
 */

/** Eén blad van het project, doorgerekend. */
export interface RapportBlad {
  ex: Exemplaar;
  html: string;
  resultaat: Resultaat;
  /** Bij een canvas-blad: de uitwerking per eenheid, met zijn positie. */
  eenheden?: CanvasUitwerking[];
}

export interface RapportWeergave {
  /** De taal van dit rapport op papier. */
  taal: string;
  /** Vaste woorden in rapport.taal: namespace "rapport". */
  t: TFunction<"rapport">;
  /** Een uitgerekend getal in de notatie van rapport.taal. */
  f: (v: number, dec: number, trim?: boolean) => string;
  /** Een getypt getal in de notatie van rapport.taal (notatie in normwaarden.ts). */
  n: (s: string) => string;
  /** Het eenhedenstelsel van het project (beeldEenheden.ts). */
  eenheden: BeeldEenheden;
  /**
   * Als `f`, voor een waarde in de eenheid `bron` ("kN/m2", "m"): in het eenhedenstelsel van
   * het project, met evenveel nauwkeurigheid. Zonder stelsel precies `f`.
   */
  fe: (v: number, bron: string, dec: number, trim?: boolean) => string;
  /** Als `n`, voor een getypte waarde in de eenheid `bron`: in het stelsel; zonder stelsel precies `n`. */
  ne: (s: string, bron: string) => string;
  rapport: Rapport;
  /** De teksten niet zelf tonen maar hun plek (`data-tekst`): het canvas zet daar de editor in. */
  bewerkTekst?: boolean;
  gegevens: ProjectGegevens;
  /** Het land en de generatie van het project, en of de Nederlandse tabellen gelden. */
  normkeuze: Normkeuze;
  /** De invoer voor dit land, voor wat buiten de Nederlandse tabellen staat. */
  lokaal: LokaleInvoer;
  projectNaam: string;
  /** Het bureau dat op het rapport staat (zie useRapportBureau). */
  bureau: BureauProfiel;
  /** Alle bladen van het project in de volgorde van de projectboom, los van een afdrukselectie. */
  bladen: RapportBlad[];
  /** De hoofdstukindeling van dit rapport: genummerd, zonder wat wegvalt. */
  knopen: Rapportknoop[];
  inhoud: Inhoudsregel[];
  /** De bladen in bijlage A voor in de inhoudsopgave; leeg zonder opmaak.bladenInInhoud. */
  inhoudBijlage: Inhoudsregel[];
  /** De bladen in bijlage A met hun nummer. Zonder hoofdstuk Berekeningen zijn dat ze allemaal. */
  bijlageBladen: { blad: Blad; nummer: string }[];
  bijlagen: Bijlage[];
  /** Waarden voor de invulvelden in de teksten. */
  invul: Invulwaarden;
  /** De symbolen van hoofdstuk 5 die een blad gebruikt: alleen die staan achter de naam (belastingBronnen.ts). */
  symbolen: ReadonlySet<string>;
}

/** Het huisstijlpakket dat de gebruiker koos; null zonder keuze, of als het rapport de OpenAEC-stijl kiest. */
export function useGekozenPakket(): Huisstijlpakket | null {
  const bron = useProjectStore((s) => s.rapport.huisstijlBron);
  const pakket = useHuisstijl();
  return bron === "openaec" ? null : pakket;
}

/** Het bureau zonder pakket: het vastgelegde of dat uit de instellingen, of de stijl van de app. */
function useBasisBureau(): BureauProfiel {
  const bron = useProjectStore((s) => s.rapport.huisstijlBron);
  const vastgelegd = useProjectStore((s) => s.rapport.bureau);
  const profiel = useBureauStore((s) => s.profiel);
  // Een huisstijl uit het template gaat voor, ook bij een rapport zonder vastgelegd bureau.
  const huisstijl = useProjectStore((s) => s.rapport.huisstijl);
  const bureau = vastgelegd.naam ? vastgelegd : profiel;
  return useMemo(() => {
    // De huisstijl uit de app: kop, voet, voorblad en kleuren van OpenAEC; de constructeurs blijven die van het bureau.
    if (bron === "openaec") return { ...OPENAEC_BUREAU, constructeurs: bureau.constructeurs };
    if (huisstijl) return { ...bureau, huisstijl };
    // Nog niets ingevuld: de kleuren en de letter van de app, zonder een naam die niet van de gebruiker is.
    return bureau.naam || bureau.logo ? bureau : { ...bureau, huisstijl: OPENAEC_BUREAU.huisstijl };
  }, [bron, bureau, huisstijl]);
}

/**
 * De opmaak waarin alles op papier komt. Er is er altijd een: het gekozen pakket, aangevuld waar het
 * iets mist, en anders de standaardopmaak in de stijl van het bureau (rapport/standaardPakket.ts).
 */
export function useRapportPakket(): Huisstijlpakket {
  const gekozen = useGekozenPakket();
  const basis = useBasisBureau();
  return useMemo(() => (gekozen ? vulPakketAan(gekozen, basis) : pakketVanBureau(basis)), [gekozen, basis]);
}

/**
 * Het bureau op papier: in het rapport en op losse bladen.
 *
 * Een rapport draagt een vastgelegde kopie van het bureauprofiel, zodat een
 * opgeleverd rapport niet verandert als het profiel later wijzigt. Zolang die
 * kopie nog leeg is (een nieuw rapport), geldt het profiel uit de
 * instellingen — anders zou een vers rapport zonder bureaunaam en huisstijl
 * op papier komen.
 */
export function useRapportBureau(): BureauProfiel {
  const gekozen = useGekozenPakket();
  const basis = useBasisBureau();
  return useMemo(() => (gekozen ? bureauMetPakket(basis, gekozen) : basis), [gekozen, basis]);
}

/** Wat de weergave zonder de doorgerekende bladen nodig heeft: de stand van het project. */
export interface WeergaveInvoer {
  rapport: Rapport;
  gegevens: ProjectGegevens;
  projectNaam: string;
  exemplaren: readonly Exemplaar[];
  bureau: BureauProfiel;
  eenheden: BeeldEenheden;
}

/**
 * Alles van de weergave behalve de doorgerekende bladen (`bladen` is leeg): genoeg voor de
 * hoofdstukken buiten Berekeningen. Zonder React, zodat een blad met de plek van een
 * hoofdstuk (components/calc/HoofdstukBlad.tsx) het buiten de afdruk om kan maken.
 */
export function weergaveZonderBladen({ rapport, gegevens, projectNaam, exemplaren, bureau, eenheden }: WeergaveInvoer): RapportWeergave {
  const { taal } = rapport;
  // Een blad in de opmaak van het rapport (Voorblad, H1 … H6) is zelf een stuk van het rapport,
  // geen berekening: niet in hoofdstuk Berekeningen en niet in bijlage A.
  const lijst = exemplaren.filter((ex) => !ex.source?.includes("rpa-in-blad")).map(bladVoorOpzet);
  const knopen = bouwOpzet(rapport, lijst);
  const metBladen = rapport.opmaak.bladenInInhoud;
  const normkeuze = normkeuzeVan(gegevens);
  return {
    taal,
    t: i18next.getFixedT(taal, "rapport"),
    f: (v: number, dec: number, trim = false) => fmt(v, dec, trim, taal),
    n: (s: string) => notatie(s, taal),
    eenheden,
    fe: (v: number, bron: string, dec: number, trim = false) =>
      fmt(eenheden.waarde(v, bron), eenheden.decimalen(dec, bron), trim, taal),
    ne: (s: string, bron: string) => eenheden.getypt(s, bron, (v, dec) => fmt(v, dec, false, taal)) ?? notatie(s, taal),
    rapport,
    gegevens,
    normkeuze,
    lokaal: lokaalVan(rapport, normkeuze),
    projectNaam,
    bureau,
    bladen: [],
    knopen,
    inhoud: inhoudsopgave(knopen, metBladen),
    inhoudBijlage: metBladen ? bijlageRegels(rapport, lijst) : [],
    bijlageBladen: bladenInBijlage(rapport, lijst),
    bijlagen: bijlagenVan(rapport, lijst),
    invul: {
      adviseur: bureau.naam,
      projectnummer: gegevens.project_nummer || "",
      projectnaam: gegevens.project_naam || projectNaam,
      opdrachtgever: gegevens.opdrachtgever || "",
      locatie: gegevens.locatie || "",
      verantwoordelijk: rapport.verantwoordelijk,
      uitvoerend: rapport.uitvoerend,
    },
    // Een kopie van H5 van vóór de plek noemt de symbolen in zijn eigen `#global`; dat is geen
    // gebruik door een blad, en in het rapport waar hij uit is gemaakt stond hij nog niet.
    symbolen: gebruikteSymbolen(rapport.belastingen, [
      ...exemplaren.map((ex) => (ex.source?.includes("rpa-in-blad") ? ex.source.replace(/^#global\b[\s\S]*?^#end global\b/gm, "") : ex.source)),
      projectBladVan(gegevens),
    ]),
  };
}

export function useRapportWeergave(): RapportWeergave {
  const rapport = useProjectStore((s) => s.rapport);
  const gegevens = useProjectStore((s) => s.gegevens);
  const projectNaam = useProjectStore((s) => s.projectNaam);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const bureau = useRapportBureau();
  const eenheden = useBeeldEenheden();
  const { taal } = rapport;
  const toetsV = useToetsVersie();

  zorgVoorKernstijlen();

  // Alle bladen: het rapport kent geen selectie. Een blad dat in het
  // hoofdstuk zelf staat, telt net zo goed mee als een blad in bijlage A.
  const bladen = useMemo(() => {
    const scope = projectScope(gegevens);
    // In het eenhedenstelsel van het project, net als op het scherm.
    // Lezen: een @toets-blok zonder antwoord staat in het rapport als niet getoetst.
    const evalOpties = metToetsingen(evalOptiesVan(gegevens), "lezen", taal);
    return exemplaren.map((ex) => ({ ex, ...rekenBladDoor(ex, scope, taal, evalOpties, exemplaren) }));
    // De versie van de antwoorden van FEM Studio hoort erbij.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exemplaren, gegevens, taal, toetsV]);

  const basis = useMemo(
    () => weergaveZonderBladen({ rapport, gegevens, projectNaam, exemplaren, bureau, eenheden }),
    [rapport, gegevens, projectNaam, exemplaren, bureau, eenheden],
  );
  return useMemo(() => ({ ...basis, bladen }), [basis, bladen]);
}
