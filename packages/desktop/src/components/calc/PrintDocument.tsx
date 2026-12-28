import { ADV_REKEN, adviesMaten } from "../rapport/advies/AdviesRapport";
import { useRapportPakket } from "../rapport/afdruk/useRapportWeergave";
import { useMemo } from "react";
import i18next from "i18next";
import InhoudsRegels, { uitslagRegel, type Regel } from "../rapport/advies/InhoudsRegels";
import { BIJLAGE_ANKER, bijlageBladen, heeftEigenVoorblad, inhoudVanBladen, isRapportBlad } from "../../rapport/inhoudVanBladen";
import { BIJLAGE_A } from "../../rapport/opzet";
import { inTaal } from "../../rapport/meertalig";
import { AfdrukTaal } from "./afdrukTaal";
import { bladSoortVan } from "./bladSoorten";
import { landcode } from "../../i18n/talen";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { projectScope, projectWaarde } from "../../store/projectGegevens";
import { evalOptiesVan } from "../../store/projectEenheden";
import { vastgelegdeNormen, type ProjectNorm } from "../../store/projectNormen";
import { usePrintStore } from "../../store/printStore";
import { rekenBladDoor, zorgVoorKernstijlen, type DoorgerekendBlad } from "./bladDoorrekenen";
import { bladenMetHoofdstukken, inBerekeningen, useWeergaveInvoer } from "./HoofdstukBlad";
import { PrintBlad } from "./PrintBlad";
import "./PrintDocument.css";
import { metToetsingen } from "../../rekenen/toetsCache";
import { useToetsVersie } from "../../rekenen/femToetsing";

/** Een tekst op papier: de uitdraai volgt de taal van de app (beelden.json, onder `afdruk`). */
const op = (sleutel: string, opties?: Record<string, unknown>) => i18next.t(`beelden:afdruk.${sleutel}`, opties ?? {});

/** Wat er op het voorblad en in de uitdraai staat. */
export interface Uitdraai {
  projectNaam: string;
  bladen: ({ ex: Exemplaar } & DoorgerekendBlad)[];
  /** Alle bladen van het project, voor de keuze in het afdrukvoorbeeld. */
  alleBladen: Exemplaar[];
  /** Eén losse berekening: geen voorblad, wel een projectregel onder de bladkop. */
  enkel: boolean;
  /** De ingevulde projectgegevens, als label/waarde-paren. */
  kopregels: [string, string][];
  datum: string;
  onderdeel: string | undefined;
  projectNummer: string | undefined;
  constructeur: string | undefined;
  /** De normen met editie en nationale bijlage uit de projectgegevens (projectNormen.ts). */
  normen: ProjectNorm[];
}

/** De laatst doorgerekende uitwerking per blad, met waarmee hij is doorgerekend. */
const doorgerekend = new WeakMap<Exemplaar, { alle: readonly Exemplaar[]; gegevens: unknown; taal: string; toetsV: unknown; blad: DoorgerekendBlad }>();

/**
 * Bouwt de gekozen bladen één keer door en levert alles wat een uitdraai nodig heeft, voor
 * het afdrukvoorbeeld. Ook wat er naar de printer gaat, komt daarvandaan (drukvellen.ts).
 */
export function useUitdraai(): Uitdraai {
  const projectNaam = useProjectStore((s) => s.projectNaam);
  const gegevens = useProjectStore((s) => s.gegevens);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const selectie = usePrintStore((s) => s.selectie);
  const soort = usePrintStore((s) => s.soort);
  const rapportTaal = useProjectStore((s) => s.rapport.taal);
  const toetsV = useToetsVersie();
  // Een project met een eigen Voorblad is zelf het rapport: dan volgt de uitdraai de taal van
  // het rapport, niet die van de app.
  const taal = heeftEigenVoorblad(exemplaren) ? rapportTaal : i18next.language;

  zorgVoorKernstijlen();

  const bladen = useMemo(() => {
    // Het rapport rekent zijn bladen zelf door: allemaal, los van de selectie
    // (useRapportWeergave). Het afdrukvoorbeeld roept deze hook ook in die
    // stand aan; alles hier nog eens doorrekenen zou dubbel werk zijn.
    if (soort === "rapport") return [];
    const scope = projectScope(gegevens);
    // Een selectie met alleen verdwenen bladen valt terug op het hele project.
    const gekozen = selectie ? exemplaren.filter((e) => selectie.includes(e.id)) : exemplaren;
    // In het eenhedenstelsel van het project, net als op het scherm.
    // Lezen: een @toets-blok zonder antwoord staat op papier als niet getoetst.
    const evalOpties = metToetsingen(evalOptiesVan(gegevens), "lezen", taal);
    // Per blad onthouden: een blad dat niet veranderde, in een project dat niet veranderde,
    // rekent bij een volgende keer openen niet opnieuw.
    return (gekozen.length ? gekozen : exemplaren).map((ex) => {
      const vorig = doorgerekend.get(ex);
      if (vorig && vorig.alle === exemplaren && vorig.gegevens === gegevens && vorig.taal === taal && vorig.toetsV === toetsV) {
        return { ex, ...vorig.blad };
      }
      const blad = rekenBladDoor(ex, scope, taal, evalOpties, exemplaren);
      doorgerekend.set(ex, { alle: exemplaren, gegevens, taal, toetsV, blad });
      return { ex, ...blad };
    });
    // De taal hoort erbij: de uitvoer volgt de taal van de app.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exemplaren, gegevens, selectie, soort, taal, toetsV]);

  const kop: Array<[string, string | undefined]> = [
    [op("projectnummer"), gegevens.project_nummer],
    [op("projectnaam"), gegevens.project_naam],
    [op("onderdeel"), gegevens.onderdeel],
    [op("opdrachtgever"), gegevens.opdrachtgever],
    [op("constructeur"), gegevens.constructeur],
    [op("locatie"), gegevens.locatie],
    [op("gevolgklasse"), gegevens.CC ? `CC${gegevens.CC}` : undefined],
    [op("betrouwbaarheidsklasse"), gegevens.RC ? `RC${gegevens.RC}` : undefined],
    [op("levensduur"), gegevens.DesignLife ? op("jaar", { n: projectWaarde(gegevens, "DesignLife") }) : undefined],
    // Op de splitspunten tussen de referentie-uitwerking en de norm rekent elk blad allebei en
    // kiest er één. Welke, moet op de afdruk staan: zonder die regel zijn twee
    // rapporten uit hetzelfde project niet met elkaar te vergelijken, en weet
    // een controleur niet welke lezing hij voor zich heeft.
    [
      op("rekenwijze"),
      gegevens.rekenwijze === "0" ? op("rekenwijzeNorm") : op("rekenwijzeReferentie"),
    ],
  ];

  return {
    projectNaam,
    bladen,
    alleBladen: exemplaren,
    enkel: bladen.length === 1,
    kopregels: kop.filter((r): r is [string, string] => !!r[1]),
    datum: new Date().toLocaleDateString(landcode(i18next.language), { day: "numeric", month: "long", year: "numeric" }),
    onderdeel: gegevens.onderdeel,
    projectNummer: gegevens.project_nummer,
    constructeur: gegevens.constructeur,
    normen: vastgelegdeNormen(gegevens),
  };
}

/** Het anker van de kop van een blad in de uitdraai, voor de inhoud op het voorblad. */
export const bladAnker = (id: string) => `blad-${id}`;

/**
 * De projectgegevens bij een losse berekening, als één compacte regel onder
 * de bladkop. Een apart titelblok kostte zoveel hoogte dat een groot
 * parametrisch beeld niet meer op de eerste pagina paste en die pagina
 * verder leeg bleef; het project staat bovendien al in de loopkop.
 *
 * `rekenversie` is de vingerafdruk van de bladtekst (bladVersie.ts): zo is
 * later na te gaan met welke versie van de rekenmodule er gerekend is.
 */
export function PrintProjectregel({ uitdraai, rekenversie }: { uitdraai: Uitdraai; rekenversie?: string }) {
  const { kopregels, datum } = uitdraai;
  // Naam en nummer staan al in de loopkop; hier de rest van de gegevens.
  const regels = kopregels.filter(([label]) => label !== op("projectnaam") && label !== op("projectnummer"));
  return (
    <p className="print-projectregel">
      <span className="print-soort">{op("soort")}</span>
      {regels.map(([label, waarde]) => (
        <span key={label}><b>{label}</b> {waarde}</span>
      ))}
      {rekenversie && <span><b>{op("rekenversie")}</b> {rekenversie}</span>}
      <span>{datum}</span>
    </p>
  );
}

/**
 * Voorblad plus bladen. Heeft het project een eigen Voorblad-blad (rapport/inhoudVanBladen.ts),
 * dan is het project zelf het rapport: zie EigenRapport. Elk blad krijgt zijn anker voor de
 * inhoudsopgave, ook een los blad.
 */
export function UitdraaiInhoud({ uitdraai }: { uitdraai: Uitdraai }) {
  const { bladen } = uitdraai;
  if (heeftEigenVoorblad(uitdraai.alleBladen)) return <EigenRapport uitdraai={uitdraai} />;
  return (
    <>
      {bladen.map(({ ex, html, resultaat, eenheden }, i) => (
        <PrintBlad key={ex.id} ex={ex} html={html} nummer={i + 1} resultaat={resultaat} titelInKop eenheden={eenheden}
          anker={bladAnker(ex.id)} />
      ))}
    </>
  );
}

/**
 * Het project als rapport: het Voorblad en de hoofdstukbladen in de opmaak van het rapport,
 * daarna bijlage A met de andere bladen (A.1, A.2, …), op de vellen van het rapport en in de
 * taal van het rapport. Een blad waarvan de uitwerking al in een hoofdstukblad staat (een
 * paragraaf van H6), komt niet nog eens in de bijlage. Zo is de uitdraai gelijk aan die van
 * het rapport waar de bladen uit zijn gemaakt (components/rapport/afdruk/RapportAfdruk.tsx).
 */
function EigenRapport({ uitdraai }: { uitdraai: Uitdraai }) {
  const taal = useProjectStore((s) => s.rapport.taal);
  const rapport = useProjectStore((s) => s.rapport);
  const { bladen, alleBladen } = uitdraai;
  const pakket = useRapportPakket();
  const maten = adviesMaten(pakket);
  const nummers = new Map(bijlageBladen(alleBladen, (b) => !!bladSoortVan(b), inBerekeningen(rapport, alleBladen)).map(({ blad, nummer }) => [blad.id, nummer]));
  const hoofdstukken = bladen.filter((b) => isRapportBlad(b.ex.source));
  const bijlage = bladen.filter((b) => nummers.has(b.ex.id));
  // Een los gekozen blad dat in een hoofdstuk staat: dan gewoon dat blad, zoals altijd.
  const los = bladen.length < alleBladen.length ? bladen.filter((b) => !isRapportBlad(b.ex.source) && !nummers.has(b.ex.id)) : [];
  const t = i18next.getFixedT(taal, "rapport");
  const invoer = useWeergaveInvoer(true);
  // De inhoudsopgave in de vorm van elk rapport; die in het blad Voorblad is voor op het scherm.
  const heel = bladen.length === alleBladen.length;
  const uitslag = new Map(bladen.map((b) => [bladAnker(b.ex.id), b.resultaat]));
  const inhoud = heel ? inhoudVanBladen(invoer ? bladenMetHoofdstukken(alleBladen, invoer) : alleBladen, inTaal(BIJLAGE_A, taal), bladAnker, undefined, (b) => !!bladSoortVan(b), inBerekeningen(rapport, alleBladen)).map((r): Regel => ({
    id: r.anker, nr: r.nummer, tekst: r.bijlage ? `${t("afdruk.inhoud.bijlage")} ${r.nummer}: ${r.titel}` : r.titel, diep: r.niveau > 1,
    ...uitslagRegel(uitslag.get(r.anker) ?? (r.niveau === 2 ? bladen.find((b) => b.ex.naam === r.titel)?.resultaat : undefined), taal),
  })) : [];
  return (
    <AfdrukTaal taal={taal}>
      {inhoud.length > 0 && (
        <section className="adv-blad adv-toc">
          <h1 className="adv-toc-titel">{t("afdruk.inhoud.titel")}</h1>
          <InhoudsRegels regels={inhoud} />
        </section>
      )}
      {hoofdstukken.map(({ ex, html, resultaat, eenheden }) => (
        <PrintBlad key={ex.id} ex={ex} html={html} nummer="" resultaat={resultaat} eenheden={eenheden} anker={bladAnker(ex.id)} />
      ))}
      {/* De kop van de bijlage op een eigen vel, alleen bij het hele project. */}
      {bijlage.length > 0 && hoofdstukken.length > 0 && (
        <div className="rpa-wortel">
          <section className="rpa-sectie rpa-bijlagekop">
            <h1 className="rpa-h1" data-inhoud={BIJLAGE_ANKER}>{t("afdruk.bijlageKop", { letter: "A", titel: inTaal(BIJLAGE_A, taal) })}</h1>
          </section>
        </div>
      )}
      {bijlage.map(({ ex, html, resultaat, eenheden }) => (
        <PrintBlad key={ex.id} ex={ex} html={html} nummer={nummers.get(ex.id) ?? ""} resultaat={resultaat} titelInKop eenheden={eenheden}
          maten={maten} klasse={ADV_REKEN} anker={bladAnker(ex.id)} />
      ))}
      {los.map(({ ex, html, resultaat, eenheden }, i) => (
        <PrintBlad key={ex.id} ex={ex} html={html} nummer={i + 1} resultaat={resultaat} titelInKop eenheden={eenheden}
          maten={maten} klasse={ADV_REKEN} anker={bladAnker(ex.id)} />
      ))}
    </AfdrukTaal>
  );
}

/** Tekst voor de loopkop links: projectnummer en -naam. */
export const loopkopLinks = (u: Uitdraai) => (u.projectNummer ? `${u.projectNummer} · ` : "") + u.projectNaam;

