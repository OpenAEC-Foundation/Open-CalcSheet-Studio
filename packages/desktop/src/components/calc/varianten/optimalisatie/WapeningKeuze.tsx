import { useTranslation } from "react-i18next";
import type { OptVariabele } from "../../../../rekenen/optimalisatie";
import { getalTekst } from "../grafiek";
import { wapeningVan, type Staafmaat } from "./modelHulp";
import Teken from "./Teken";

/** Eén maat van een wapeningslaag: de variabele, de waarden die meedoen en hoe ze veranderen. */
export interface Maat {
  v: OptVariabele;
  soort: Staafmaat;
  aan: readonly string[];
  zet: (keuzes: string[]) => void;
}

interface Props {
  naam: string;
  diameter?: Maat;
  afstand?: Maat;
  weg: () => void;
}

/** Een staaf op schaal ten opzichte van de andere diameters. */
export const Staaf = ({ d }: { d: number }) => (
  <svg viewBox="0 0 26 26" width={26} height={26} aria-hidden="true"><circle cx={13} cy={13} r={d * 0.5} fill="currentColor" /></svg>
);

/** Een stuk vloer van een halve meter met de staven op hun afstand, op schaal. */
export const Afstand = ({ s }: { s: number }) => {
  const stap = s * 0.08;
  const n = Math.floor(36 / stap) + 1;
  const rand = (40 - (n - 1) * stap) / 2;
  return (
    <svg viewBox="0 0 40 16" width={40} height={16} aria-hidden="true">
      <path d="M0 13H40" stroke="currentColor" strokeWidth={1} opacity={0.45} />
      {Array.from({ length: n }, (_, i) => <circle key={i} cx={rand + i * stap} cy={8} r={1.8} fill="currentColor" />)}
    </svg>
  );
};

/** Een strook vloer van een meter breed met deze staven; de staven twee keer zo dik als op schaal, anders zijn ze niet te zien. */
function Strook({ d, s, kop }: { d: number; s: number; kop: string }) {
  const { i18n } = useTranslation("werkruimte");
  const n = Math.floor(1000 / s);
  const rand = (1000 - (n - 1) * s) / 2;
  return (
    <div className="opt-strookje">
      <span>{kop}</span>
      <b>Ø{getalTekst(d, i18n.language, 0)}-{getalTekst(s, i18n.language, 0)}</b>
      <small>{`${getalTekst(wapeningVan(d, s), i18n.language, 0)} mm²/m`}</small>
      <svg viewBox="0 0 1000 72" aria-hidden="true">
        <rect x={1} y={1} width={998} height={70} className="beton" />
        {Array.from({ length: n }, (_, i) => <circle key={i} cx={rand + i * s} cy={36} r={d} className="staaf" />)}
      </svg>
    </div>
  );
}

/**
 * De wapening van één laag kiezen: de diameters en de afstanden die in de handel zijn, als
 * knoppen op schaal. Klikken zet er een aan of uit, slepen een hele reeks tegelijk. Eronder
 * de lichtste en de zwaarste wapening die zo meedoen.
 */
export default function WapeningKeuze({ naam, diameter, afstand, weg }: Props) {
  const { t, i18n } = useTranslation("werkruimte");
  const rij = (m: Maat, kop: string, soort: "diameter" | "afstand") => {
    const getallen = [...new Set([...m.soort.standaard, ...m.aan])].map(Number).sort((a, b) => a - b);
    const zet = (w: string, aan: boolean) => {
      if (m.aan.includes(w) === aan) return;
      const nieuw = getallen.map(String).filter((x) => (x === w ? aan : m.aan.includes(x)));
      // De laatste blijft aan: zonder waarde doet de variabele niet mee.
      if (nieuw.length) m.zet(nieuw);
    };
    return (
      <div className="opt-maatrij">
        <span className="opt-maatkop">{kop}</span>
        <div className={`opt-maten ${soort}`} role="group" aria-label={`${naam}, ${kop}`}>
          {getallen.map((g) => {
            const w = String(g);
            const aan = m.aan.includes(w);
            return (
              <button key={w} type="button" className={`opt-maat${aan ? " aan" : ""}`} aria-pressed={aan} aria-label={`${soort === "diameter" ? "Ø" : ""}${w} mm`}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  // Slepen gaat over de buren heen: zonder dit houdt een aanraakscherm de knop vast.
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                  (e.currentTarget.parentElement as HTMLElement).dataset.sleep = aan ? "uit" : "aan";
                  zet(w, !aan);
                }}
                onPointerEnter={(e) => {
                  if (e.buttons === 1) {
                    const sleep = (e.currentTarget.parentElement as HTMLElement).dataset.sleep;
                    if (sleep) zet(w, sleep === "aan");
                  }
                }}
                // Alleen het toetsenbord: de muis is bij pointerdown al verwerkt.
                onClick={(e) => { if (e.detail === 0) zet(w, !aan); }}>
                {soort === "diameter" ? <Staaf d={g} /> : <Afstand s={g} />}
                <span>{getalTekst(g, i18n.language, Number.isInteger(g) ? 0 : 1)}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };
  const d = diameter?.aan.map(Number) ?? [];
  const s = afstand?.aan.map(Number) ?? [];
  return (
    <div className="opt-var opt-laag" onPointerUp={(e) => e.currentTarget.querySelectorAll<HTMLElement>("[data-sleep]").forEach((x) => delete x.dataset.sleep)}>
      <div className="opt-rij">
        <span className="opt-var-naam kop">{naam}</span>
        <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.weg")} aria-label={t("optimalisatie.weg")} onClick={weg}><Teken naam="weg" /></button>
      </div>
      {diameter && rij(diameter, t("optimalisatie.staafdiameter"), "diameter")}
      {afstand && rij(afstand, t("optimalisatie.staafafstand"), "afstand")}
      {d.length > 0 && s.length > 0 && (
        <div className="opt-strookjes">
          <Strook d={Math.min(...d)} s={Math.max(...s)} kop={t("optimalisatie.lichtste")} />
          <Strook d={Math.max(...d)} s={Math.min(...s)} kop={t("optimalisatie.zwaarste")} />
        </div>
      )}
    </div>
  );
}
