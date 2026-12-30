import { Fragment, createContext, useContext, type ReactNode } from "react";
import { useBeeldEenheden } from "../../calc/useBeeldEenheden";
import type { BeeldEenheden } from "../../calc/beeldEenheden";
import { tekstRegels, vulIn, type Invulwaarden } from "../../../rapport/invullen";
import { isOpmaak, rijenVan, voorloop, type Deel } from "../../../rapport/opmaaktekst";

/*
 * Bouwstenen van het rapport, op het raster van de referentie-spreadsheet:
 * regels van 6,6 mm en kolommen van 18,98 mm (RapportAfdruk.css).
 *
 * Alles wat hier uit komt is een los blok per regel. Het afdrukvoorbeeld
 * verdeelt het rapport per blok over de vellen; een tabel als één geheel zou
 * niet over twee vellen kunnen lopen en onderaan worden afgeknipt. Groeperen
 * gebeurt daarom met `Vlak`: een wikkel die het voorbeeld weer uitvlakt.
 */

/** Groepeert regels. Het afdrukvoorbeeld pelt deze wikkel af en zet zijn klasse per vel terug. */
/**
 * Een getal dat het rapport uitrekent. Op papier is het gewoon het getal; een blad dat uit
 * dit hoofdstuk is gemaakt (rapport/hoofdstukkenAlsBladen.ts) rekent het weer uit onder
 * `naam`, met de opmaak `format` (F2: twee decimalen; zonder: zo kort mogelijk).
 */
export function R({ naam, format, children }: { naam: string; format?: string; children: ReactNode }) {
  return <span data-reken={naam} data-format={format}>{children}</span>;
}

export function Vlak({ klasse, stuk, van, children }: {
  klasse?: string;
  /** De sleutel van het stuk van een hoofdstuk (Knopen.tsx): een blok van een canvasblad wijst ermee naar zijn stuk. */
  stuk?: string;
  /** De uitwerking van dit blad staat hier, in hoofdstuk Berekeningen: dan niet nog eens in bijlage A. */
  van?: string;
  children?: ReactNode;
}) {
  return <div className={klasse ? `rpa-vlak ${klasse}` : "rpa-vlak"} data-stuk={stuk} data-uitwerking-van={van}>{children}</div>;
}

/**
 * Eén regel van het raster, met cellen op vaste kolommen. `houd` houdt de
 * regel bij de volgende: de kopregel van een tabel blijft niet alleen
 * onderaan een vel staan.
 */
export function Rij({ klasse, houd, children }: { klasse?: string; houd?: boolean; children?: ReactNode }) {
  const klassen = ["rpa-rij"];
  if (houd) klassen.push("rpa-houd");
  if (klasse) klassen.push(klasse);
  return <div className={klassen.join(" ")}>{children}</div>;
}

export interface CelProps {
  /** Eerste kolom, vanaf 1: de linkerkant van het vlak waar de rij in staat. */
  k: number;
  /** Aantal kolommen. Tekst mag er, net als in een spreadsheet, overheen lopen. */
  n?: number;
  /** Lijn onder. */
  o?: boolean;
  /** Lijn boven. */
  b?: boolean;
  /** Lijn links. */
  l?: boolean;
  /** Lijn rechts. */
  r?: boolean;
  klasse?: string;
  children?: ReactNode;
}

/** Eén cel van een rij. */
export function Cel({ k, n = 1, o, b, l, r, klasse, children }: CelProps) {
  const klassen = ["rpa-cel"];
  if (o) klassen.push("rpa-o");
  if (b) klassen.push("rpa-b");
  if (l) klassen.push("rpa-l");
  if (r) klassen.push("rpa-r");
  if (klasse) klassen.push(klasse);
  return (
    <span className={klassen.join(" ")} style={{ gridColumn: `${k} / span ${n}` }}>
      {children}
    </span>
  );
}

/**
 * Het paginanummer van een regel in een inhoudsopgave, rechts in de laatste kolom.
 * Het getal komt er op de vellen in, als de verdeling bekend is (AfdrukVoorbeeld):
 * het neemt geen ruimte die er niet al is, dus de verdeling verandert er niet door.
 */
export function PaginaCel({ anker }: { anker: string }) {
  return (
    <Cel k={10} klasse="rpa-io-pagina">
      <span data-inhoud-doel={anker} />
    </Cel>
  );
}

/** Lege regels. */
export function Leeg({ n = 1 }: { n?: number }) {
  return <div className="rpa-leeg" style={n === 1 ? undefined : { height: `calc(${n} * var(--rpa-rij))` }} />;
}

/**
 * Indices zoals de norm ze schrijft: "1,5ψ0" → 1,5ψ₀ en "0,004l_rep" →
 * 0,004l met "rep" als onderschrift. Alleen voor velden die zo zijn bedoeld
 * (belastingfactoren, vervormingseisen); een naam van een opbouw blijft zoals
 * hij is getypt.
 */
export function Index({ t }: { t: string }) {
  const delen = t.split(/(ψ\d|_[^\s_]+)/);
  return (
    <>
      {delen.map((d, i) => {
        if (/^ψ\d$/.test(d)) return <Fragment key={i}>ψ<sub>{d.slice(1)}</sub></Fragment>;
        if (d.startsWith("_") && d.length > 1) return <sub key={i}>{d.slice(1)}</sub>;
        return <Fragment key={i}>{d}</Fragment>;
      })}
    </>
  );
}

type Eenheidnaam = "kN/m2" | "kN/m1" | "kN/m3" | "kN" | "m" | "min";

/**
 * Het eenhedenstelsel voor een hoofdstuk dat buiten de app om tot html wordt gemaakt
 * (components/calc/HoofdstukBlad.tsx). Daar leest een haak op de store de beginstand, niet
 * het project; dit geeft het stelsel van het project door.
 */
export const VasteEenheden = createContext<BeeldEenheden | null>(null);

/**
 * Een eenheid tussen haken, met de macht als echte exponent: [kN/m²]. In het eenhedenstelsel
 * van het project de eenheid van het stelsel ([psf]); de waarde ernaast rekent mee om (`fe`, `ne`).
 */
export function Eenheid({ e }: { e: Eenheidnaam }) {
  const live = useBeeldEenheden();
  const eenheden = useContext(VasteEenheden) ?? live;
  if (eenheden.doel(e)) return <>[{eenheden.eenheid(e)}]</>;
  const [basis, macht] = e.split(/(?=\d$)/);
  return (
    <>
      [{basis}
      {macht && <sup>{macht}</sup>}]
    </>
  );
}

/** Een stuk tekst met zijn opmaak (rapport/opmaaktekst.ts); de invulvelden ingevuld. */
function DeelTekst({ deel, invul }: { deel: Deel; invul: Invulwaarden }) {
  let uit: ReactNode = vulIn(deel.tekst, invul);
  if (deel.positie === "sub") uit = <sub>{uit}</sub>;
  if (deel.positie === "sup") uit = <sup>{uit}</sup>;
  if (deel.onderstreept) uit = <u>{uit}</u>;
  if (deel.cursief) uit = <i>{uit}</i>;
  if (deel.vet) uit = <b>{uit}</b>;
  return <>{uit}</>;
}

/**
 * Een tekst uit het rapport, regel voor regel: een lege regel is een lege rij,
 * een regel die met "-" begint springt één kolom in, en met `subkoppen`
 * (rapport.opmaak.subkoppen) is een korte regel die op ":" eindigt een vette
 * subkop die niet los onderaan een vel blijft staan (rpa-houd). De
 * invulvelden ({projectnaam} en dergelijke) worden per regel ingevuld.
 *
 * Een tekst met opmaak (rapport/opmaaktekst.ts) komt in dezelfde rijen: een kop als subkop,
 * een punt of een nummer één kolom ingesprongen, en vet, cursief, onderstreept, hoog en laag
 * binnen de regel.
 */
export function Tekst({ tekst, invul, subkoppen }: {
  tekst: string | undefined;
  invul: Invulwaarden;
  subkoppen: boolean;
}) {
  if (isOpmaak(tekst)) {
    return (
      <>
        {rijenVan(tekst, subkoppen).map((r, i) => {
          if (r.soort === "leeg") return <Leeg key={i} />;
          const klassen = ["rpa-tekst"];
          if (r.soort === "punt" || r.soort === "nummer") klassen.push("rpa-streep");
          if (r.soort === "kop") klassen.push("rpa-subkop", "rpa-houd");
          return (
            <p key={i} className={klassen.join(" ")}>
              {voorloop(r)}
              {r.delen.map((d, j) => <DeelTekst key={j} deel={d} invul={invul} />)}
            </p>
          );
        })}
      </>
    );
  }
  return (
    <>
      {tekstRegels(tekst ?? "", subkoppen).map((r, i) => {
        if (r.leeg) return <Leeg key={i} />;
        const klassen = ["rpa-tekst"];
        if (r.inspringen) klassen.push("rpa-streep");
        if (r.kop) klassen.push("rpa-subkop", "rpa-houd");
        return (
          <p key={i} className={klassen.join(" ")}>
            {vulIn(r.tekst, invul)}
          </p>
        );
      })}
    </>
  );
}
