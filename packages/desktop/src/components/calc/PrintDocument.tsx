import { PapierUitkomsten, VervallenBladen } from "./vervallen";
import type { Resultaat } from "./bladLezen";
import { ADV_REKEN, adviesMaten } from "../rapport/advies/AdviesRapport";
import { useRapportPakket } from "../rapport/afdruk/useRapportWeergave";
import { useMemo } from "react";
import i18next from "i18next";
import { BIJLAGE_ANKER, bijlageBladen, heeftEigenVoorblad, isRapportBlad } from "../../rapport/inhoudVanBladen";
import { BIJLAGE_A } from "../../rapport/opzet";
import { inTaal } from "../../rapport/meertalig";
import { AfdrukTaal } from "./afdrukTaal";
import { bladSoortVan } from "./bladSoorten";
import { MATEN } from "./paginering";
import { landcode } from "../../i18n/talen";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { projectScope, projectWaarde } from "../../store/projectGegevens";
import { evalOptiesVan } from "../../store/projectEenheden";
import { vastgelegdeNormen, type ProjectNorm } from "../../store/projectNormen";
import { usePrintStore } from "../../store/printStore";
import { ucTekst } from "./bladResultaat";
import { rekenBladDoor, zorgVoorKernstijlen, type DoorgerekendBlad } from "./bladDoorrekenen";
import { inBerekeningen } from "./HoofdstukBlad";
import { Oordeel, PrintBlad } from "./PrintBlad";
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
  /** De bladen die bij de gemaakte keuzes niet voorkomen; ze staan niet in `bladen` en `alleBladen`. */
  vervallen: ReadonlySet<string>;
  /** De uitkomst van elk doorgerekend blad, ook van wat vervalt. */
  uitkomsten: ReadonlyMap<string, Resultaat>;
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

  const doorgerekendeBladen = useMemo(() => {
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

  // Een onderdeel dat bij de keuzes niet voorkomt, komt niet in de uitdraai van het project. Wie
  // zelf bladen kiest, krijgt precies die.
  const { bladen, alleBladen, vervallen } = useMemo(() => {
    const weg = new Set(selectie ? [] : doorgerekendeBladen.filter((b) => b.resultaat.vervalt).map((b) => b.ex.id));
    return weg.size
      ? { bladen: doorgerekendeBladen.filter((b) => !weg.has(b.ex.id)), alleBladen: exemplaren.filter((e) => !weg.has(e.id)), vervallen: weg }
      : { bladen: doorgerekendeBladen, alleBladen: exemplaren, vervallen: weg };
  }, [doorgerekendeBladen, exemplaren, selectie]);

  const uitkomsten = useMemo(() => new Map(doorgerekendeBladen.map((b) => [b.ex.id, b.resultaat])), [doorgerekendeBladen]);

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
    alleBladen,
    vervallen,
    uitkomsten,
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
 * De inhoud met de resultaten: per blad de norm, de maatgevende UC, het oordeel en de
 * pagina waar het blad begint. Het paginanummer vult het afdrukvoorbeeld in zodra de
 * vellen verdeeld zijn; de kolom staat er al, dus de verdeling verandert er niet door.
 * In het voorbeeld springt een klik op een regel naar het blad, in de PDF een klik op
 * het nummer (drukvellen.ts).
 */
function Resultaten({ uitdraai }: { uitdraai: Uitdraai }) {
  const { bladen } = uitdraai;
  const nietGoed = bladen.filter((b) => b.resultaat.voldoet === false).length;
  // Een blad dat niet is getoetst, mag niet onder "alle getoetste onderdelen voldoen" vallen.
  const nietGetoetst = bladen.filter((b) => b.resultaat.nietGetoetst).length;
  return (
    <>
      <p className="print-sectiekop">{op("inhoudResultaten")}</p>
      <div className="print-inhoud">
        <div className="print-inhoud-rij print-inhoud-kop">
          <span className="nr">#</span>
          <span>{op("onderdeel")}</span>
          <span>{op("grondslag")}</span>
          <span className="uc">UC</span>
          <span>{op("oordeel")}</span>
          <span className="pag">{op("paginaKolom")}</span>
        </div>
        {bladen.map(({ ex, resultaat }, i) => (
          <div key={ex.id} className="print-inhoud-rij" data-naar={bladAnker(ex.id)}>
            <span className="nr">{i + 1}</span>
            <span>{ex.naam}</span>
            <span className="norm">{resultaat.norm || "—"}</span>
            <span className="uc">{resultaat.uc !== null ? ucTekst(resultaat.uc) : "—"}</span>
            <span><Oordeel r={resultaat} /></span>
            <span className="pag" data-inhoud-doel={bladAnker(ex.id)} />
          </div>
        ))}
      </div>
      <p className="print-resultaten-noot">
        {nietGoed === 0 && nietGetoetst === 0 && op("alleVoldoen")}
        {nietGoed > 0 && op(nietGoed === 1 ? "nietGoedEen" : "nietGoedMeer", { n: nietGoed, totaal: bladen.length })}
        {nietGoed > 0 && nietGetoetst > 0 && " "}
        {nietGetoetst > 0 && op(nietGetoetst === 1 ? "nietGetoetstEen" : "nietGetoetstMeer", { n: nietGetoetst, totaal: bladen.length })}
        {" "}{op("ucNoot")}
      </p>
    </>
  );
}

/**
 * De normen van het project op het voorblad: aanduiding, editie en nationale bijlage, zoals
 * ze in de projectgegevens zijn vastgelegd. Zonder vastlegging staat dat er, zodat een
 * lezer weet dat de editie niet uit dit stuk blijkt.
 */
function VoorbladNormen({ normen }: { normen: ProjectNorm[] }) {
  const leeg = <i>{op("nietVastgelegd")}</i>;
  return (
    <>
      <p className="print-sectiekop">{op("normenKop")}</p>
      {normen.length === 0 ? (
        <p className="print-normen-leeg">{op("normenNiet")}</p>
      ) : (
        <table className="print-gegevens print-normen">
          <thead>
            <tr>
              <th>{op("normKolom")}</th>
              <th>{op("editieKolom")}</th>
              <th>{op("nbKolom")}</th>
            </tr>
          </thead>
          <tbody>
            {normen.map((n, i) => (
              <tr key={i}>
                <td>{n.norm}</td>
                <td>{n.editie.trim() || leeg}</td>
                <td>{n.nb.trim() || leeg}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/** Het voorblad: projectgegevens, de normen, en de inhoud met de resultaten. */
export function PrintVoorblad({ uitdraai }: { uitdraai: Uitdraai }) {
  const { projectNaam, kopregels, datum, onderdeel, projectNummer, constructeur } = uitdraai;
  return (
    <section className="print-voorblad">
      <div className="print-voorblad-band" />
      <p className="print-soort">{op("soort")}</p>
      <h1>{projectNaam || op("berekening")}</h1>
      {onderdeel && <p className="print-ondertitel">{onderdeel}</p>}
      {kopregels.length > 0 && (
        <table className="print-gegevens">
          <tbody>
            {kopregels.map(([label, waarde]) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{waarde}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <VoorbladNormen normen={uitdraai.normen} />
      <Resultaten uitdraai={uitdraai} />
      <div className="print-voorblad-voet">
        <span>{projectNummer ? op("project", { nummer: projectNummer }) : ""}</span>
        <span>{constructeur ? op("opgesteldDoor", { naam: constructeur }) : ""}</span>
        <span>{datum}</span>
      </div>
    </section>
  );
}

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
  const { bladen, enkel } = uitdraai;
  if (heeftEigenVoorblad(uitdraai.alleBladen)) return <EigenRapport uitdraai={uitdraai} />;
  return (
    <PapierUitkomsten.Provider value={uitdraai.uitkomsten}>
      {!enkel && <PrintVoorblad uitdraai={uitdraai} />}
      {bladen.map(({ ex, html, resultaat, eenheden }, i) => (
        <PrintBlad key={ex.id} ex={ex} html={html} nummer={i + 1} resultaat={resultaat} titelInKop eenheden={eenheden}
          anker={bladAnker(ex.id)} />
      ))}
    </PapierUitkomsten.Provider>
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
  const maten = pakket ? adviesMaten(pakket) : MATEN.rapport;
  const nummers = new Map(bijlageBladen(alleBladen, (b) => !!bladSoortVan(b), inBerekeningen(rapport, alleBladen)).map(({ blad, nummer }) => [blad.id, nummer]));
  const hoofdstukken = bladen.filter((b) => isRapportBlad(b.ex.source));
  const bijlage = bladen.filter((b) => nummers.has(b.ex.id));
  // Een los gekozen blad dat in een hoofdstuk staat: dan gewoon dat blad, zoals altijd.
  const los = bladen.length < alleBladen.length ? bladen.filter((b) => !isRapportBlad(b.ex.source) && !nummers.has(b.ex.id)) : [];
  const t = i18next.getFixedT(taal, "rapport");
  return (
    <PapierUitkomsten.Provider value={uitdraai.uitkomsten}>
    <VervallenBladen.Provider value={uitdraai.vervallen}>
    <AfdrukTaal taal={taal}>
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
          maten={maten} klasse={pakket ? ADV_REKEN : ""} anker={bladAnker(ex.id)} />
      ))}
      {los.map(({ ex, html, resultaat, eenheden }, i) => (
        <PrintBlad key={ex.id} ex={ex} html={html} nummer={i + 1} resultaat={resultaat} titelInKop eenheden={eenheden}
          maten={maten} klasse={pakket ? ADV_REKEN : ""} anker={bladAnker(ex.id)} />
      ))}
    </AfdrukTaal>
    </VervallenBladen.Provider>
    </PapierUitkomsten.Provider>
  );
}

/** Tekst voor de loopkop links: projectnummer en -naam. */
export const loopkopLinks = (u: Uitdraai) => (u.projectNummer ? `${u.projectNummer} · ` : "") + u.projectNaam;

