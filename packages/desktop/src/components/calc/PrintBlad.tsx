import GroepOverzicht from "./GroepOverzicht";
import { useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Exemplaar } from "../../store/projectStore";
import { ExemplaarContext, useBladNorm } from "../../store/actiefBlad";
import { BladNormRegel } from "./BladNorm";
import { designerVoor } from "./designerKeuze";
import { ucTekst, type Resultaat } from "./bladResultaat";
import { rekenversie } from "./bladVersie";
import { bladSoortVan, LosBladAfdruk } from "./bladSoorten";
import { heeftEenheden, isCanvasBlad, legOpVellen, maxBreedte, metPlekken } from "../../store/canvasBlad";
import { useEenheidMaten } from "./canvasMaten";
import type { CanvasUitwerking } from "./canvasRekenen";
import "./CanvasBladWeergave.css";
import { isJupyterBlad } from "../../store/jupyterBlad";
import "katex/dist/katex.min.css";
import "./JupyterBlad.css";
import { MATEN, type Maten } from "./paginering";
import { usePapier } from "../../store/papierKoppeling";
import { UitwerkingHtml } from "./UitwerkingHtml";
import { zonderKosten } from "./zonderKosten";
import { metDecimaalKomma, taalMetKomma } from "@ifc-calc/core";
import { useMemo } from "react";
import { useAfdrukTaal } from "./afdrukTaal";
import { useInhoudsopgave } from "./useInhoudsopgave";
import { schoonUitwerking } from "./uitwerkingOpschonen";
import { RAPPORTBLAD_SCHEIDING, sectiesVanRapportBlad } from "../../rapport/rapportBladSecties";
import VariantenAfdruk from "./varianten/VariantenAfdruk";
import { BladNormenRegel, NbKeuzesTabel } from "./BladNormen";
import Plekbeeld from "../model/Plekbeeld";
import Aanzichtbeeld from "../model/Aanzichtbeeld";
import "./PrintDocument.css";

/*
 * Eén rekenblad op papier. Staat los van PrintDocument omdat ook het
 * constructierapport het gebruikt (bijlage A); zo importeren het rapport en
 * PrintDocument elkaar niet over en weer.
 */

/*
 * Een losse uitdraai volgt de taal van de app, net als de uitwerking op het scherm. In
 * het rapport volgt alles de taal van het rapport (AfdrukTaal in afdrukTaal.tsx): daarom
 * hier `useTranslation` en niet de globale i18next.
 */

/**
 * Een canvas-blad op papier: de eenheden op hun positie, verdeeld over de vellen.
 * Elk vel is een blok met een eigen paginasprong, zo hoog als wat erop staat. De
 * maten worden hier gemeten: op papier is de letter anders dan op een los vel
 * zonder deze opmaak, en wat niet past, schuift (legOpVellen).
 */
export function CanvasVellen({ eenheden, bladId }: { eenheden: CanvasUitwerking[]; bladId?: string }) {
  const wortel = useRef<HTMLDivElement>(null);
  const maten = useEenheidMaten(wortel);
  // De vouwen volgen het papier (legOpVellen).
  usePapier();
  const maatVan = (id: string) => maten[id] ?? { b: 0, h: 0 };
  // Vergrendelde eenheden hebben geen eigen plek: die komen onder elkaar.
  const gestapeld = metPlekken(eenheden.map((e) => ({ id: e.id, x: e.x, y: e.y, tekst: "", vast: e.vast })), (e) => maatVan(e.id).h);
  const plekken = legOpVellen(gestapeld.map((e) => ({ x: e.x, y: e.y, ...maatVan(e.id) })));
  const vellen: { eenheid: CanvasUitwerking; x: number; y: number }[][] = [];
  eenheden.forEach((eenheid, i) => {
    const { vel, x, y } = plekken[i];
    for (let v = vellen.length; v <= vel; v++) vellen.push([]);
    vellen[vel].push({ eenheid, x, y });
  });
  return (
    <div ref={wortel} className="print-canvas">
      {vellen.map((vel, i) => (
        <div
          key={i}
          className={i > 0 ? "print-canvas-vel print-nieuw-vel" : "print-canvas-vel"}
          style={{ height: `${Math.max(0, ...vel.map(({ eenheid, y }) => y + maatVan(eenheid.id).h)).toFixed(2)}mm` }}
        >
          {vel.map(({ eenheid, x, y }) => (
            <div
              key={eenheid.id}
              className="print-canvas-eenheid"
              data-eenheid={eenheid.id}
              style={{ left: `${x}mm`, top: `${y}mm`, maxWidth: `${maxBreedte(eenheid.x)}mm` }}
            >
              <UitwerkingHtml html={eenheid.html} bladId={bladId} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Een blad in de opmaak van het rapport (Voorblad, H1 … H6) op papier: zijn secties staan
 * rechtstreeks in een wortel van het rapport, net als in het rapport zelf
 * (RapportAfdruk.tsx). Zo gelden dezelfde opmaak en dezelfde verdeling over de vellen: elke
 * sectie begint op een nieuw vel. De wikkels van een rekenblad (`.ifc-calc`) vervallen; die
 * zouden de koppen en de marges van de rekenkern meebrengen.
 */
function RapportBladAfdruk({ htmls, anker }: { htmls: string[]; anker?: string }) {
  const komma = taalMetKomma(useAfdrukTaal());
  // Alleen de getallen die het blad uitrekent krijgen het decimaalteken van de taal: de tekst
  // staat al zoals het rapport hem schreef. Vóór de inhoudsopgave, die er daarna in komt.
  const bron = useMemo(() => htmls.map((h) => (komma ? metDecimaalKomma(h, { alleenWaarden: true }) : h)).join(RAPPORTBLAD_SCHEIDING), [htmls, komma]);
  const metOpgave = useInhoudsopgave(bron);
  const inhoud = useMemo(
    () => ({ __html: sectiesVanRapportBlad(metOpgave.split(RAPPORTBLAD_SCHEIDING).map(schoonUitwerking)) }),
    [metOpgave],
  );
  return <div className="rpa-wortel rpa-blad-wortel" data-inhoud={anker} dangerouslySetInnerHTML={inhoud} />;
}

/** Het oordeel als klein label: groen, rood of neutraal. */
export function Oordeel({ r }: { r: Resultaat }) {
  const { t } = useTranslation("beelden");
  if (r.nietGetoetst) return <span className="print-oordeel neutraal">{t("kit.nietGetoetst")}</span>;
  if (r.voldoet === null) return <span className="print-oordeel neutraal">—</span>;
  return (
    <span className={`print-oordeel ${r.voldoet ? "goed" : "fout"}`}>
      {t(r.voldoet ? "afdruk.voldoet" : "afdruk.voldoetNiet")}
    </span>
  );
}

/**
 * Het oordeel in de kop van een blad. Rust het blad op een ander stelsel dan dat van het land van
 * het project, dan is een oordeel daar niets waard: dan staat er "niet getoetst".
 */
function KopOordeel({ ex, r }: { ex: Exemplaar; r: Resultaat }) {
  const afwijking = useBladNorm(ex.source);
  return <Oordeel r={afwijking?.soort === "eigen" ? { ...r, voldoet: null, nietGetoetst: true } : r} />;
}

/**
 * Eén rekenblad in de uitdraai: de kop, het parametrische beeld, dan de
 * uitwerking. `nummer` is het volgnummer bij de losse bladen en het
 * bijlagenummer ("A.2") in het rapport.
 *
 * De rekenversie van het blad (bladVersie.ts) staat één keer op papier: in de
 * projectregel als die er is (een losse berekening), anders achter de
 * grondslag in de kop.
 *
 * `titelInKop`: de titelkop bovenaan de uitwerking vervalt, omdat de kop al
 * naam en grondslag noemt (bijlage A van het rapport). Alleen als er een
 * grondslag is: zonder staat de titel van de module nergens anders.
 *
 * Een blad van een aangemelde soort (bladSoorten.tsx, zoals een PDF of werkmap)
 * tekent zijn eigen onderdeel, binnen de bladspiegel van `maten` (de losse bladen
 * of het rapport). Een projectregel heeft het niet; er is niets mee gerekend.
 *
 * Een canvas-blad heeft dezelfde kop, met onder de kop zijn eenheden op hun
 * positie (`eenheden`, uit rekenBladDoor).
 *
 * `anker`: de plek van de kop voor de inhoudsopgave van het rapport.
 */
export function PrintBlad({ ex, html, nummer, resultaat, projectregel, titelInKop = false, maten = MATEN.bladen, anker, eenheden, klasse = "" }: {
  ex: Exemplaar; html: string; nummer: number | string; resultaat: Resultaat; projectregel?: ReactNode;
  titelInKop?: boolean; maten?: Maten; anker?: string; eenheden?: CanvasUitwerking[];
  /** Extra klassen op de sectie: de opmaak van het huisstijlpakket. */
  klasse?: string;
}) {
  const { t, i18n } = useTranslation("beelden");
  // In bijlage A ("A.2") van een rapport staat bij een toets geen begroting.
  const inRapport = typeof nummer === "string" && resultaat.uc !== null;
  const uitwerking = useMemo(() => (inRapport ? zonderKosten(html) : html), [html, inRapport]);
  const soort = bladSoortVan(ex);
  if (soort?.HeelBlad) return <soort.HeelBlad ex={ex} nummer={nummer} anker={anker} />;
  if (soort) return <LosBladAfdruk soort={soort} ex={ex} nummer={nummer} maten={maten} anker={anker} />;
  // Een Jupyter-blad heeft geen rekenversie, projectregel en oordeel, wel een uitwerking.
  if (isJupyterBlad(ex)) {
    return (
      <section className="print-blad print-jupyter">
        <header className="print-blad-kop" data-inhoud={anker}>
          <span className="print-blad-nr">{nummer}</span>
          <span className="print-blad-titel">
            <span className="print-blad-naam">{ex.naam}</span>
            <span className="print-blad-norm">{resultaat.norm}</span>
          </span>
        </header>
        <UitwerkingHtml html={html} bladId={ex.id} />
      </section>
    );
  }
  // Een blad in de opmaak van het rapport (Voorblad, H1 … H6: rapport/hoofdstukkenAlsBladen.ts)
  // heeft zijn eigen kop: geen bladkop met nummer, naam en projectregel erboven.
  // Zonder `print-blad`: de compacte opmaak van een rekenblad (kleinere letter, eigen
  // kopmarges) zou de opmaak van het rapport overschrijven.
  const canvas = (isCanvasBlad(ex) || heeftEenheden(ex.source)) && !!eenheden;
  if (canvas ? eenheden!.some((e) => e.html.includes("rpa-in-blad")) : html.includes("rpa-in-blad")) {
    // Een canvasblad waarvan de blokken nog onder elkaar staan (H5), loopt door zoals het
    // hoofdstuk in het rapport. Staat er een blok naast een ander, dan gelden de plekken.
    const delen = canvas ? eenheden!.filter((e) => e.html.includes("rpa-in-blad")) : [];
    if (!canvas || delen.every((e) => e.x === 0)) {
      const htmls = canvas ? [...delen].sort((a, b) => a.y - b.y).map((e) => e.html) : [html];
      return <RapportBladAfdruk htmls={htmls} anker={anker} />;
    }
    return (
      <section className="rpa-blad" data-inhoud={anker}>
        <CanvasVellen eenheden={eenheden!} bladId={ex.id} />
      </section>
    );
  }
  // Het beeld tekent zichzelf uit de waarden van dít exemplaar, niet uit het
  // blad dat toevallig openstaat. `alleenLezen` houdt tegen dat het afdrukken
  // standaardwaarden aanvult of iets anders aan het project verandert.
  const beeld = designerVoor(ex.source);
  const onderkop = [resultaat.norm, projectregel ? "" : `${t("afdruk.rekenversieKlein")} ${rekenversie(ex.source)}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className={["print-blad", titelInKop && resultaat.norm ? "print-titel-in-kop" : "", klasse].filter(Boolean).join(" ")}>
      <header className="print-blad-kop" data-inhoud={anker}>
        <span className="print-blad-nr">{nummer}</span>
        <span className="print-blad-titel">
          <span className="print-blad-naam">{ex.naam}</span>
          {onderkop && <span className="print-blad-norm">{onderkop}</span>}
          <BladNormenRegel source={ex.source} />
        </span>
        <span className="print-blad-uitkomst">
          {resultaat.uc !== null && <span className="print-blad-uc">UC {ucTekst(resultaat.uc, i18n.language)}</span>}
          <KopOordeel ex={ex} r={resultaat} />
        </span>
      </header>
      <BladNormRegel ex={ex} />
      {projectregel}
      {/* Een component (store/bladBoom.ts): zijn onderdelen met hun UC. */}
      <GroepOverzicht ex={ex} papier />
      {/* Waar in het model het blad over gaat, als er elementen aan gekoppeld zijn. */}
      <Plekbeeld ex={ex} />
      {/* De aanzichten op het model die bij het blad horen: 3D, plattegrond of van opzij. */}
      <Aanzichtbeeld ex={ex} />
      {beeld && (
        <div className="print-beeld">
          <ExemplaarContext.Provider value={{ exemplaar: ex, alleenLezen: true }}>
            {beeld}
          </ExemplaarContext.Provider>
        </div>
      )}
      {/* Ook een gewoon rekenblad dat op het canvas is geschikt (merktekens), komt zo op papier. */}
      {(isCanvasBlad(ex) || heeftEenheden(ex.source)) && eenheden ? <CanvasVellen eenheden={eenheden} bladId={ex.id} /> : <UitwerkingHtml html={uitwerking} bladId={ex.id} />}
      {/* De gekozen waarden uit de nationale bijlage (nbKeuzes.ts), als het blad ze merkt of gebruikt. */}
      <NbKeuzesTabel source={ex.source} nb={resultaat.nb} papier />
      {/* De varianten van het blad, als het vinkje aan staat (docs/varianten.md). */}
      {ex.varianten?.opPapier && <VariantenAfdruk ex={ex} />}
    </section>
  );
}
