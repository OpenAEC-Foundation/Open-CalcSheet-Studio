/**
 * De hoofdkeuzes van een ontwerp als plaatjes: de vorm, de plek aan het huis, de fundering, de
 * constructie van een doorbraak, de kap en de zijkanten van een dakkapel. Een keuzelijst met een
 * naam uit PLAATJES in het bovenste blad komt hier in plaats van in
 * de lijst met velden. Een waarde zonder plaatje toont alleen haar tekst.
 */
import type { ModelVeld } from "../../model/rekenModel";
import { veldSleutel } from "./ModelVelden";

/** Het huis van boven gezien is grijs, de aanbouw krijgt de accentkleur. */
const huis = (d: string) => <path className="mv-huis" d={d} />;
const nieuw = (d: string) => <path className="mv-nieuw" d={d} />;
const PLAATJES: Record<string, Record<string, React.ReactNode>> = {
  vorm: {
    1: nieuw("M8 8h32v20H8z"),
    2: nieuw("M8 6h32v11H22v13H8z"),
    3: nieuw("M8 6h32v13H28v11H8z"),
  },
  plek: {
    1: <>{huis("M12 4h24v14H12z")}{nieuw("M14 19h20v12H14z")}</>,
    2: <>{huis("M6 6h20v24H6z")}{nieuw("M27 10h14v18H27z")}</>,
    3: <>{huis("M8 4h22v16H8z")}{nieuw("M31 8h11v24H12V21h19z")}</>,
  },
  fundering: {
    1: <>{nieuw("M20 4h8v18h8v7H12v-7h8z")}<path className="mv-lijn" d="M4 30h40" /></>,
    2: <>{nieuw("M8 6h32v8H8zM13 14h5v18h-5zM30 14h5v18h-5z")}<path className="mv-lijn" d="M4 14h4M18 14h12M35 14h9" /></>,
    3: <>{nieuw("M6 12h36v14h-7v-7H13v7H6z")}<path className="mv-lijn" d="M2 12h4M42 12h4" /></>,
  },
  // Van opzij gezien.
  dak: {
    1: <>{huis("M10 14h28v18H10z")}{nieuw("M7 9h34v5H7z")}</>,
    2: <>{huis("M10 18h28v14H10z")}{nieuw("M24 3 44 18H4z")}</>,
  },
  verd: {
    1: nieuw("M10 18h28v14H10z"),
    2: <>{nieuw("M10 4h28v13H10zM10 19h28v13H10z")}</>,
    3: <>{nieuw("M10 4h28v11H10zM10 21h28v11H10z")}{huis("M10 15h28v6H10z")}</>,
  },
  opening: {
    1: <>{huis("M4 6h40v8H4zM4 14h9v18H4zM35 14h9v18h-9z")}{nieuw("M10 12h28v4H10z")}</>,
    2: <>{huis("M4 6h40v6H4z")}{nieuw("M8 12h32v20h-4V16H12v16H8z")}</>,
  },
  // Een doorbraak van voren gezien.
  opzet: {
    1: <>{huis("M4 6h40v8H4zM4 14h9v18H4zM35 14h9v18h-9z")}{nieuw("M10 12h28v4H10z")}</>,
    2: <>{huis("M4 6h40v8H4zM35 14h9v18h-9z")}{nieuw("M8 12h30v4H8zM8 16h4v16H8z")}</>,
    3: <>{huis("M4 6h40v8H4zM4 14h9v18H4z")}{nieuw("M10 12h30v4H10zM36 16h4v16h-4z")}</>,
    4: <>{huis("M4 6h40v6H4z")}{nieuw("M8 12h32v4H8zM8 17h4v15H8zM36 17h4v15h-4z")}</>,
    5: <>{huis("M4 6h40v6H4z")}{nieuw("M8 12h32v20h-4V16H12v16H8z")}</>,
  },
  // De kap van opzij, en de dakkapel van voren op het dakvlak.
  kap: {
    1: <>{huis("M4 32 24 6l20 26h-5L24 13 9 32z")}{nieuw("M11 20h5v5h-5zM32 20h5v5h-5zM21 10h6v5h-6z")}</>,
    2: <>{huis("M4 32 24 6l20 26h-5L24 13 9 32z")}</>,
  },
  rand: {
    1: <>{huis("M4 6h40v24H4z")}{nieuw("M15 12h18v12H15z")}</>,
    2: <>{huis("M4 6h40v24H4z")}{nieuw("M4 12h20v12H4z")}</>,
    3: <>{huis("M4 6h40v24H4z")}{nieuw("M4 12h40v12H4z")}</>,
  },
};

export const isVormKeuze = (v: ModelVeld, topId: string) => v.bladId === topId && v.veld.soort === "keuze" && v.veld.naam in PLAATJES;

/** Om de hoek van het huis volgt de vorm uit de hoek: dan valt er geen vorm te kiezen. */
const doetNietMee = (v: ModelVeld, keuzes: readonly ModelVeld[]) => v.veld.naam === "vorm" && keuzes.some((k) => k.veld.naam === "plek" && k.waarde === "3");

export default function VormKeuze({ keuzes, zet }: { keuzes: readonly ModelVeld[]; zet: (v: ModelVeld, waarde: string) => void }) {
  return (
    <div className="mv">
      {keuzes.filter((v) => !doetNietMee(v, keuzes)).map((v) => (
        <div key={veldSleutel(v)} className="mv-rij" role="radiogroup" aria-label={v.veld.label || v.veld.toonNaam} data-vorm={v.veld.naam}>
          <span>{v.veld.label || v.veld.toonNaam}</span>
          <div>
            {v.veld.keuzes.map((k) => (
              <button key={k.value} type="button" role="radio" aria-checked={v.waarde === k.value} title={k.text}
                onClick={() => { if (v.waarde !== k.value) zet(v, k.value); }}>
                {PLAATJES[v.veld.naam][k.value] && <svg viewBox="0 0 48 36" aria-hidden="true">{PLAATJES[v.veld.naam][k.value]}</svg>}
                <small>{k.text}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
