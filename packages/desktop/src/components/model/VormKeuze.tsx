/**
 * De hoofdkeuzes van een ontwerp als plaatjes: de vorm, de plek aan het huis en de fundering.
 * Een keuzelijst `vorm`, `plek` of `fundering` in het bovenste blad komt hier in plaats van in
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
