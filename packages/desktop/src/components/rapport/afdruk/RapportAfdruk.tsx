import { Fragment, useMemo, type CSSProperties } from "react";
import { PapierUitkomsten } from "../../calc/vervallen";
import { huisstijlVariabelen, type BureauProfiel } from "../../../rapport/model";
import { inTaal } from "../../../rapport/meertalig";
import { AfdrukTaal } from "../../calc/afdrukTaal";
import { PrintBlad } from "../../calc/PrintBlad";
import { MATEN } from "../../calc/paginering";
import { BIJLAGE_A, bijlageAnker, bijlageBladAnker } from "../../../rapport/opzet";
import { ADV_REKEN, adviesMaten } from "../advies/AdviesRapport";
import { useRapportPakket, useRapportWeergave, type RapportBlad } from "./useRapportWeergave";
import { hoofdstukStukken, type Stuk } from "./Knopen";
import Voorblad from "./Voorblad";
import Situatie from "./Situatie";
import Inhoud from "./Inhoud";
import "./RapportAfdruk.css";

/** Stukken in secties: een stuk met `nieuwePagina` begint een nieuwe sectie, en daarmee een nieuw vel. */
function groepeer(stukken: Stuk[]): Stuk[][] {
  const secties: Stuk[][] = [];
  for (const s of stukken) {
    if (s.nieuwePagina || secties.length === 0) secties.push([s]);
    else secties[secties.length - 1].push(s);
  }
  return secties;
}

/**
 * De voet voor de echte afdruk: de voetafbeelding van het bureau over de
 * volle breedte in de ondermarge, of zonder afbeelding een dunne lijn met de
 * bureaunaam. Een vast element herhaalt de browser op elke afgedrukte pagina;
 * op het scherm is hij onzichtbaar (het afdrukvoorbeeld tekent zijn eigen
 * voet per vel).
 */
function Voet({ bureau }: { bureau: BureauProfiel }) {
  return (
    <div className="rpa-voet" aria-hidden="true">
      {bureau.voetafbeelding ? (
        <img className="rpa-voet-beeld" src={bureau.voetafbeelding} alt="" />
      ) : (
        <div className="rpa-voet-lijn">{bureau.naam}</div>
      )}
    </div>
  );
}

/** Een blad in bijlage A, met zijn bijlagenummer. */
type BijlageBlad = RapportBlad & { nummer: string };

/**
 * Het volledige constructierapport: voorblad, situatie (als die er is), inhoud, de hoofdstukken en
 * bijlage A. Elke `section` begint op een nieuw vel — in het afdrukvoorbeeld
 * omdat de verdeling dat zo doet, bij het printen via `break-before`. Alles staat in de
 * taal van het rapport, ook de beelden en de kop van een blad (AfdrukTaal).
 */
export default function RapportAfdruk() {
  const w = useRapportWeergave();
  const pakket = useRapportPakket();
  const secties = groepeer(hoofdstukStukken(w));
  const uitkomsten = useMemo(() => new Map(w.bladen.map((b) => [b.ex.id, b.resultaat])), [w.bladen]);

  // Bijlage A: de bladen waarvan de uitwerking niet in hoofdstuk Berekeningen staat,
  // met de nummers die dat hoofdstuk ook noemt. Is er geen hoofdstuk, dan alle bladen.
  const inBijlage = w.bijlageBladen.flatMap(({ blad, nummer }): BijlageBlad[] => {
    const b = w.bladen.find((x) => x.ex.id === blad.id);
    return b ? [{ ...b, nummer }] : [];
  });
  const titelA = w.bijlagen.find((b) => b.letter === "A")?.titel ?? inTaal(BIJLAGE_A, w.taal);

  return (
    <PapierUitkomsten.Provider value={uitkomsten}>
    <AfdrukTaal taal={w.taal}>
    <div className="rpa-wortel" style={huisstijlVariabelen(w.bureau.huisstijl) as CSSProperties}>
      <Voet bureau={w.bureau} />
      <Voorblad w={w} />
      <Situatie w={w} />
      <Inhoud w={w} />
      {secties.map((stukken) => (
        <section key={stukken[0].sleutel} className="rpa-sectie">
          {stukken.map((s) => (
            <Fragment key={s.sleutel}>{s.inhoud}</Fragment>
          ))}
        </section>
      ))}
      {inBijlage.length > 0 && (
        <section className="rpa-sectie rpa-bijlagekop">
          <h1 className="rpa-h1" data-inhoud={bijlageAnker("A")}>{w.t("afdruk.bijlageKop", { letter: "A", titel: titelA })}</h1>
        </section>
      )}
      {/* De kop (A.x) noemt naam en grondslag al; de titelkop van de uitwerking zou die herhalen.
          Een aangemelde soort tekent hier zijn eigen onderdeel, op de vellen van het rapport. */}
      {inBijlage.map((b) => (
        <PrintBlad key={b.ex.id} ex={b.ex} html={b.html} nummer={b.nummer} resultaat={b.resultaat} titelInKop
          maten={pakket ? adviesMaten(pakket) : MATEN.rapport} klasse={pakket ? ADV_REKEN : ""} anker={bijlageBladAnker(b.ex.id)} eenheden={b.eenheden} />
      ))}
    </div>
    </AfdrukTaal>
    </PapierUitkomsten.Provider>
  );
}
