import type { ReactNode } from "react";
import { drieDSvg, type DrieDScene } from "@ifc-calc/core";
import type { Rapportknoop } from "../../../rapport/opzet";
import { titelUitBron, uitwerkingInRapport } from "../../../rapport/uitBladen";
import { vulIn, type Invulwaarden } from "../../../rapport/invullen";
import type { Rapportbeeld } from "../../../rapport/model";
import { bladNormUit, normAfwijking } from "../../../rapport/normen/keuze";
import { bladNormTekst } from "../../calc/BladNorm";
import { samenvatting, ucTekst, type Resultaat } from "../../calc/bladResultaat";
import { laagVan, onder } from "../../../store/bladBoom";
import { MATEN } from "../../calc/paginering";
import { bladSoortVan } from "../../calc/bladSoorten";
import { UitwerkingHtml } from "../../calc/UitwerkingHtml";
import { heeftEenheden, isCanvasBlad } from "../../../store/canvasBlad";
import { CanvasVellen } from "../../calc/PrintBlad";
import type { RapportWeergave } from "./useRapportWeergave";
import { Cel, Leeg, PaginaCel, Rij, Tekst, Vlak } from "./raster";
import { Bestaand, Bouwwerk, Brand, Conservering, Factoren, Materialen, Vervormingen } from "./Uitgangspunten";
import { Groep, Sneeuw, Veranderlijk, Wind } from "./Belastingen";
import { LokaleAardbeving } from "./Lokaal";

/*
 * De hoofdstukken van het rapport: koppen met nummering, en per soort inhoud
 * de weergave.
 *
 * Uitkomst is een rij "stukken": één per knoop, met zijn kop en zijn eigen
 * inhoud. RapportAfdruk zet stukken die doorlopen in één sectie en begint een
 * nieuwe sectie waar een knoop op een nieuwe pagina hoort. Zo kan elk
 * hoofdstuk, elke paragraaf en ook het blok WANDEN op een vers vel beginnen,
 * zonder dat een kop en zijn inhoud van elkaar loskomen.
 *
 * Witregels volgen de referentie: een kop heeft een lege regel boven zich,
 * behalve direct onder de kop van zijn ouder; hoofdstuk-, paragraaf- en
 * blokkoppen hebben er ook een onder zich.
 */

/** Een stuk rapport: begint het op een nieuw vel, en wat staat erin. */
export interface Stuk {
  sleutel: string;
  nieuwePagina: boolean;
  inhoud: ReactNode;
}

/** Waar een knoop staat. */
interface Plaats {
  /** Begint een nieuwe sectie, en dus een nieuw vel. */
  begin: boolean;
  /** Staat direct onder de kop van zijn ouder, zonder iets ertussen. */
  direct: boolean;
  /** Inspringen van de inhoud, geërfd van het hoofdstuk. */
  inspringen: 0 | 1;
}

type Blad = NonNullable<Rapportknoop["blad"]>;

/** De kop van een knoop, met nummer. */
function Kop({ knoop, plaats }: { knoop: Rapportknoop; plaats: Plaats }) {
  const tekst = knoop.nummer ? `${knoop.nummer} ${knoop.titel}` : knoop.titel;
  const direct = plaats.direct ? " rpa-direct" : "";
  // `data-inhoud`: de plek voor de inhoudsopgave (paginaVanAnkers in paginering.ts).
  // Een blad dat een onderdeel invult, heeft de kop van dat onderdeel.
  if (knoop.blad && !knoop.blad.vult) return <h2 className="rpa-hb" data-inhoud={knoop.id}>{tekst}</h2>;
  // Een hoofdstuk dat binnen een sectie doorloopt krijgt een extra lege regel
  // boven zich; bovenaan een vel begint het blok van drie regels meteen.
  if (knoop.niveau === 1) return <h1 className={plaats.begin ? "rpa-h1" : "rpa-h1 rpa-vervolg"} data-inhoud={knoop.id}>{tekst}</h1>;
  if (knoop.niveau === 2) return <h2 className={`rpa-h2${direct}`} data-inhoud={knoop.id}>{tekst}</h2>;
  if (knoop.niveau === 3) return <h3 className={`rpa-h3${direct}`} data-inhoud={knoop.id}>{tekst}</h3>;
  return <h4 className={`rpa-h4${direct}`} data-inhoud={knoop.id}>{tekst}</h4>;
}

/**
 * De tekst van een onderdeel (rapport.teksten[id]). Met `w.bewerkTekst` alleen zijn plek: daar
 * zet het canvas de editor in (components/calc/PlekBewerker.tsx), zodat je in de tekst zelf typt.
 */
function KnoopTekst({ id, w }: { id: string; w: RapportWeergave }) {
  if (w.bewerkTekst) return <div data-tekst={id} />;
  return <Tekst tekst={w.rapport.teksten[id]} invul={w.invul} subkoppen={w.rapport.opmaak.subkoppen} />;
}

/** 2.2 Rol binnen het project: de openingszin, dan de rol, de architect en de datum van de onderlegger. */
function RolInhoud({ w }: { w: RapportWeergave }) {
  const { rol } = w.rapport;
  return (
    <>
      <KnoopTekst id="rol" w={w} />
      <Rij>
        <Cel k={1} n={5}>{vulIn(w.t("afdruk.rol.rolVan"), w.invul)}</Cel>
        <Cel k={6} n={5}>{rol.rol}</Cel>
      </Rij>
      <Rij>
        <Cel k={2} n={4}>{w.t("afdruk.rol.architect")}</Cel>
        <Cel k={6} n={5}>{rol.architect}</Cel>
      </Rij>
      <Rij>
        <Cel k={2} n={4}>{w.t("afdruk.rol.datumOnderlegger")}</Cel>
        <Cel k={6} n={5}>{rol.datumOnderlegger}</Cel>
      </Rij>
    </>
  );
}

/**
 * Heeft het project onderdelen in lagen (store/bladBoom.ts), zoals een aanbouw uit de wizard? Dan
 * begint hoofdstuk Berekeningen met een overzicht van de uitkomsten. Een project zonder lagen houdt
 * de afdruk die het had.
 */
const inLagen = (w: RapportWeergave) => w.bladen.some((b) => b.ex.ouder);

/**
 * De uitkomst van een blad. Een blad dat zelf niets toetst maar onderdelen onder zich heeft (een
 * ligger met zijn staaltoets), heeft die van het onderdeel met de hoogste UC, met de naam daarvan.
 */
function uitkomstVan(w: RapportWeergave, id: string): Resultaat | undefined {
  const b = w.bladen.find((x) => x.ex.id === id);
  if (!b || b.resultaat.uc !== null || b.resultaat.voldoet !== null || b.resultaat.nietGetoetst) return b?.resultaat;
  const ids = new Set(onder(w.bladen.map((x) => x.ex), b.ex).map((e) => e.id));
  const delen = w.bladen.filter((x) => ids.has(x.ex.id) && (x.resultaat.uc !== null || x.resultaat.nietGetoetst));
  if (!delen.length) return b.resultaat;
  const hoogste = delen.reduce((m, x) => ((x.resultaat.uc ?? -1) > (m.resultaat.uc ?? -1) ? x : m));
  const open = delen.some((x) => x.resultaat.nietGetoetst);
  return {
    // Zolang er een toets openstaat, is de hoogste UC tot nu toe niet de maatgevende.
    ...b.resultaat, titel: open ? b.resultaat.titel : hoogste.ex.naam, uc: open ? null : hoogste.resultaat.uc,
    voldoet: delen.some((x) => x.resultaat.voldoet === false) ? false : open ? null : hoogste.resultaat.voldoet,
    nietGetoetst: open,
  };
}

/** Het 3D-model van de constructie uit de bladen, zonder maten: die staan bij het blad zelf. */
function Constructiebeeld({ w }: { w: RapportWeergave }) {
  return w.bladen.map(({ ex, html }) => {
    const json = /<div class="calc-3d[^"]*"[^>]*\sdata-scene="([^"]*)"/.exec(html)?.[1];
    if (!json) return null;
    let svg = "";
    try {
      const scene = JSON.parse(json.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")) as DrieDScene;
      if (!scene.model) return null;
      svg = drieDSvg({ ...scene, hoogte: 400, elementen: scene.elementen.filter((e) => e.soort !== "maat") });
    } catch {
      return null;
    }
    return <figure key={ex.id} className="rpa-beeld rpa-constructie" dangerouslySetInnerHTML={{ __html: svg }} />;
  });
}

/**
 * Het begin van hoofdstuk Berekeningen: een eigen inhoudsopgave van de
 * paragrafen, met een lijn onder elke regel, het paginanummer van de paragraaf
 * rechts en twee lege regels erna. Zonder rekenbladen is er geen hoofdstuk
 * Berekeningen (bouwOpzet laat het weg).
 */
function BerekeningenInhoud({ knoop, w }: { knoop: Rapportknoop; w: RapportWeergave }) {
  const paragrafen = knoop.kinderen.filter((k) => k.blad && !k.blad.zonderParagraaf);
  // Een afbeelding bij het hoofdstuk (rapport.beelden.berekeningen), zoals het 3D-model van de
  // constructie: onder de inhoudsopgave van het hoofdstuk, vóór de eerste paragraaf.
  const beelden = <Beelden beelden={w.rapport.beelden[knoop.id]} invul={w.invul} />;
  if (paragrafen.length === 0) return beelden;
  // Met de bladen doorgerekend: per onderdeel ook de uitkomst en waar de uitwerking staat.
  const uitkomsten = new Map(paragrafen.map((k) => [k.id, k.blad && uitkomstVan(w, k.blad.id)]));
  if (inLagen(w)) {
    const bladen = w.bladen.map((b) => b.ex);
    return (
      <>
        <Rij houd klasse="rpa-tt">
          <Cel k={1} n={5} klasse="rpa-kop-donker">{w.t("beelden:afdruk.onderdeel")}</Cel>
          <Cel k={6} klasse="rpa-kop-donker rpa-rechts">UC</Cel>
          <Cel k={7} n={2} klasse="rpa-kop-donker rpa-oordeel">{w.t("beelden:afdruk.oordeel")}</Cel>
          <Cel k={9} klasse="rpa-kop-donker">{w.t("afdruk.inhoud.bijlage")}</Cel>
          <Cel k={10} klasse="rpa-kop-donker rpa-rechts">{w.t("beelden:afdruk.paginaKolom")}</Cel>
        </Rij>
        {paragrafen.map((k) => {
          const r = uitkomsten.get(k.id);
          const ex = bladen.find((e) => e.id === k.blad?.id);
          const oordeel = !r ? "" : r.nietGetoetst ? "beelden:kit.nietGetoetst" : r.voldoet === null ? "" : r.voldoet ? "beelden:afdruk.voldoet" : "beelden:afdruk.voldoetNiet";
          return (
            <Rij key={k.id} klasse="rpa-tt">
              <Cel k={1} n={5} o klasse="rpa-onderdeel"><span style={{ paddingLeft: `${ex ? laagVan(bladen, ex) * 3 : 0}mm` }}>{k.nummer} {k.titel}</span></Cel>
              <Cel k={6} o klasse="rpa-rechts">{r && r.uc !== null ? ucTekst(r.uc, w.taal) : ""}</Cel>
              <Cel k={7} n={2} o klasse={`rpa-oordeel${r?.voldoet === false ? " rpa-fout" : ""}`}>{oordeel && w.t(oordeel)}</Cel>
              <Cel k={9} o>{k.blad?.bijlage}</Cel>
              <Cel k={10} o klasse="rpa-io-pagina"><span data-inhoud-doel={k.id} /></Cel>
            </Rij>
          );
        })}
        <Leeg />
        <Constructiebeeld w={w} />
        {beelden}
      </>
    );
  }
  return (
    <>
      <h3 className="rpa-io-kop">{w.t("afdruk.inhoud.inhoudsopgave")}</h3>
      {paragrafen.map((k) => (
        <Rij key={k.id} klasse="rpa-tt">
          <Cel k={1} n={3} o>{k.nummer} {k.titel}</Cel>
          <PaginaCel anker={k.id} />
        </Rij>
      ))}
      <Leeg />
      {beelden}
    </>
  );
}

/**
 * Eén blad in hoofdstuk Berekeningen: de automatische samenvatting uit de
 * bladkop, daaronder de eigen toelichting als die er is; dan de verwijzing
 * naar bijlage A, of — als het blad in het hoofdstuk zelf hoort — de
 * uitwerking hier. Bij een aangemelde soort (bladSoorten.tsx) is die uitwerking zijn
 * eigen afdrukonderdeel, onder de paragraafkop.
 */
function Berekening({ blad, w }: { blad: Blad; w: RapportWeergave }) {
  const b = w.bladen.find((x) => x.ex.id === blad.id);
  const toelichting = w.rapport.toelichting[blad.id] ?? "";
  const inHoofdstuk = blad.bijlage === "";
  const soort = b && bladSoortVan(b.ex);
  const afwijking = b ? normAfwijking(w.normkeuze, bladNormUit(b.ex.source)) : null;
  // Een oordeel volgens een ander stelsel is hier geen oordeel: de veilige kant is "niet getoetst".
  const lagen = inLagen(w);
  const uitkomst = lagen ? uitkomstVan(w, blad.id) : b?.resultaat;
  const resultaat = uitkomst && afwijking?.soort === "eigen" ? { ...uitkomst, voldoet: null, nietGetoetst: true } : uitkomst;
  // Een blad dat een hoofdstuk of paragraaf is: zonder zijn titelregel, met zijn koppen genummerd.
  const html = b && blad.genummerd ? uitwerkingInRapport(b.html, titelUitBron(b.ex.source), blad.genummerd) : b?.html ?? "";
  return (
    <>
      {/* Boven de uitkomst: wat eronder staat, geldt volgens die norm. */}
      {afwijking && <p className="rpa-tekst rpa-normmelding">{bladNormTekst(w.t, afwijking, w.normkeuze, w.taal)}</p>}
      {lagen && toelichting.trim() && <Tekst tekst={toelichting} invul={w.invul} subkoppen={w.rapport.opmaak.subkoppen} />}
      {/* Zonder UC of oordeel zegt de samenvatting niets meer dan de kop. */}
      {resultaat && (resultaat.uc !== null || resultaat.voldoet !== null || (lagen && resultaat.nietGetoetst)) && (
        <p className="rpa-tekst">
          {samenvatting(lagen && resultaat.titel === b?.resultaat.titel ? { ...resultaat, titel: b.ex.naam } : resultaat, w.taal)}
          {lagen && !inHoofdstuk && blad.bijlage && ` ${w.t("afdruk.zieBijlage", { nummer: blad.bijlage })}`}
        </p>
      )}
      {!lagen && toelichting.trim() && <Tekst tekst={toelichting} invul={w.invul} subkoppen={w.rapport.opmaak.subkoppen} />}
      {inHoofdstuk && b && soort ? (
        <soort.Afdruk ex={b.ex} maten={MATEN.rapport} />
      ) : inHoofdstuk && !b ? (
        // Zonder doorgerekende bladen (de koppen voor de inhoudsopgave): alleen waar de uitwerking komt.
        <Vlak klasse="print-blad rpa-inline" van={blad.id} />
      ) : inHoofdstuk && b ? (
        // `print-blad` geeft de uitwerking dezelfde compacte opmaak als een
        // los blad; `rpa-inline` haalt de paginasprong van een los blad weg.
        <Vlak klasse="print-blad rpa-inline" van={blad.id}>
          {(isCanvasBlad(b.ex) || heeftEenheden(b.ex.source)) && b.eenheden
            ? <CanvasVellen eenheden={b.eenheden} bladId={b.ex.id} />
            : <UitwerkingHtml html={html} bladId={b.ex.id} />}
        </Vlak>
      ) : (
        blad.bijlage && !(lagen && resultaat && (resultaat.uc !== null || resultaat.voldoet !== null || resultaat.nietGetoetst))
          && <p className="rpa-tekst">{w.t("afdruk.zieBijlage", { nummer: blad.bijlage })}</p>
      )}
    </>
  );
}

/**
 * De afbeeldingen onder de tekst van een paragraaf, elk met zijn bijschrift. Een
 * afbeelding is één blok: past hij niet meer op het vel, dan gaat hij naar het volgende.
 */
function Beelden({ beelden, invul }: { beelden: Rapportbeeld[] | undefined; invul: Invulwaarden }) {
  if (!beelden?.length) return null;
  return (
    <>
      {beelden.map((b, i) => (
        <figure key={i} className="rpa-beeld" style={{ width: `${b.breedte}%` }}>
          <img src={b.data} alt={b.bijschrift} />
          {b.bijschrift.trim() && <figcaption>{vulIn(b.bijschrift, invul)}</figcaption>}
        </figure>
      ))}
    </>
  );
}

/** De eigen inhoud van een knoop, naar zijn soort. */
function InhoudVan({ knoop, w }: { knoop: Rapportknoop; w: RapportWeergave }) {
  switch (knoop.inhoud) {
    case "tekst":
      return (
        <>
          <KnoopTekst id={knoop.id} w={w} />
          <Beelden beelden={w.rapport.beelden[knoop.id]} invul={w.invul} />
        </>
      );
    case "rol":
      return <RolInhoud w={w} />;
    case "bouwwerk":
      return <Bouwwerk w={w} />;
    case "brand":
      return <Brand w={w} />;
    case "materialen":
      return <Materialen w={w} />;
    case "conservering":
      return <Conservering w={w} />;
    case "factoren":
      return <Factoren w={w} />;
    case "bestaand":
      return <Bestaand w={w} />;
    case "vervormingen":
      return <Vervormingen w={w} />;
    case "sneeuw":
      return <Sneeuw w={w} />;
    case "wind":
      return <Wind w={w} />;
    case "veranderlijk":
      return <Veranderlijk w={w} />;
    case "aardbeving":
      // In Nederland alleen de tekst, zoals een gewoon tekstblok.
      return w.normkeuze.nlTabellen
        ? <KnoopTekst id={knoop.id} w={w} />
        : <LokaleAardbeving w={w} />;
    case "berekeningen":
      return <BerekeningenInhoud knoop={knoop} w={w} />;
    default:
      // "blijvend" krijgt in voegToe een eigen behandeling; zonder inhoud is er niets.
      return null;
  }
}

/** Zet een knoop en daarna zijn kinderen als stukken in `uit`. */
function voegToe(knoop: Rapportknoop, w: RapportWeergave, plaats: Plaats, uit: Stuk[]): void {
  const inspringen = knoop.inspringen ?? plaats.inspringen;
  const kop = <Kop knoop={knoop} plaats={plaats} />;

  // 5.5 heeft twee groepen. WANDEN begint standaard op een nieuw vel — maar
  // alleen als er ook vloeren of daken zijn, anders bleef de kop 5.5 alleen
  // achter op het vorige vel.
  if (knoop.inhoud === "blijvend") {
    const { vloerenDaken, wanden } = w.rapport.belastingen;
    const wandenApart = vloerenDaken.length > 0 && wanden.length > 0;
    uit.push({
      sleutel: knoop.id,
      nieuwePagina: plaats.begin,
      inhoud: (
        <Vlak stuk={knoop.id}>
          {kop}
          {vloerenDaken.length > 0 && (
            <Groep titel={w.t("afdruk.belastingen.vloerDaken")} opbouwen={vloerenDaken} direct inspringen={inspringen} groep="v" w={w} />
          )}
          {wanden.length > 0 && !wandenApart && (
            <Groep titel={w.t("afdruk.belastingen.wanden")} opbouwen={wanden} direct={vloerenDaken.length === 0} inspringen={inspringen} groep="w" w={w} />
          )}
        </Vlak>
      ),
    });
    if (wandenApart) {
      uit.push({
        sleutel: `${knoop.id}-wanden`,
        nieuwePagina: true,
        inhoud: (
          <Vlak stuk={`${knoop.id}-wanden`}>
            <Groep titel={w.t("afdruk.belastingen.wanden")} opbouwen={wanden} direct={false} inspringen={inspringen} groep="w" w={w} />
          </Vlak>
        ),
      });
    }
    return;
  }

  const eigen = knoop.blad ? (
    <Berekening blad={knoop.blad} w={w} />
  ) : knoop.inhoud ? (
    <InhoudVan knoop={knoop} w={w} />
  ) : null;
  uit.push({
    sleutel: knoop.id,
    nieuwePagina: plaats.begin,
    inhoud: (
      <Vlak stuk={knoop.id}>
        {kop}
        {eigen && (inspringen ? <Vlak klasse="rpa-in">{eigen}</Vlak> : eigen)}
      </Vlak>
    ),
  });

  // Het eerste kind staat direct onder deze kop als deze knoop zelf niets
  // toont en het kind niet op een nieuw vel begint.
  const zonderEigen = !knoop.inhoud && !knoop.blad;
  // Een blad dat alleen in bijlage A staat, heeft hier geen paragraaf.
  knoop.kinderen.filter((kind) => !kind.blad?.zonderParagraaf).forEach((kind, i) =>
    voegToe(
      kind,
      w,
      { begin: kind.nieuwePagina, direct: i === 0 && zonderEigen && !kind.nieuwePagina, inspringen },
      uit,
    ),
  );
}

/** Alle hoofdstukken als stukken. Het eerste begint altijd op een vers vel: de inhoud gaat eraan vooraf. */
export function hoofdstukStukken(w: RapportWeergave): Stuk[] {
  const uit: Stuk[] = [];
  w.knopen.forEach((knoop, i) =>
    voegToe(knoop, w, { begin: i === 0 || knoop.nieuwePagina, direct: false, inspringen: 0 }, uit),
  );
  return uit;
}

/**
 * De stukken per hoofdstuk, op het anker van het hoofdstuk: dezelfde stukken als
 * hoofdstukStukken, met dezelfde plaats. Voor een blad met de plek van een hoofdstuk
 * (rapport/hoofdstukPlek.ts).
 */
export function stukkenPerHoofdstuk(w: RapportWeergave): Map<string, Stuk[]> {
  const uit = new Map<string, Stuk[]>();
  w.knopen.forEach((knoop, i) => {
    const stukken: Stuk[] = [];
    voegToe(knoop, w, { begin: i === 0 || knoop.nieuwePagina, direct: false, inspringen: 0 }, stukken);
    uit.set(knoop.id, stukken);
  });
  return uit;
}
