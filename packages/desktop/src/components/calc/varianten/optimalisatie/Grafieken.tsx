import { useTranslation } from "react-i18next";
import type { OptModel, OptUitkomst } from "../../../../rekenen/optimalisatie";
import { asVerdeling, getalTekst } from "../grafiek";

interface GrafiekProps {
  uitkomst: OptUitkomst;
  model: OptModel;
  gekozen: number | undefined;
  kies: (i: number) => void;
  toon: (naam: string) => string;
}

/**
 * Het Pareto-front: elke geldige combinatie op het hoofddoel (x) en het tweede doel (y),
 * het front als lijn, de gekozen combinatie omcirkeld. Een klik kiest.
 */
export function ParetoGrafiek({ uitkomst, model, gekozen, kies, toon }: GrafiekProps) {
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  const [d1, d2] = model.doelen;
  if (!d1 || !d2) return <p className="opt-uitleg">{t("optimalisatie.paretoTweeNodig")}</p>;
  const geldig = uitkomst.punten.map((p, i) => ({ p, i })).filter((x) => x.p.geldig && Number.isFinite(x.p.getallen[d1.uitkomst]) && Number.isFinite(x.p.getallen[d2.uitkomst]));
  if (!geldig.length) return <p className="opt-uitleg">{t("optimalisatie.geenGeldig")}</p>;
  const xs = geldig.map((x) => x.p.getallen[d1.uitkomst]);
  const ys = geldig.map((x) => x.p.getallen[d2.uitkomst]);
  const ax = asVerdeling(Math.min(...xs), Math.max(...xs), 5);
  const ay = asVerdeling(Math.min(...ys), Math.max(...ys), 5);
  const W = 420;
  const H = 240;
  const L = 50;
  const B = 34;
  const px = (v: number) => L + ((v - ax.van) / (ax.tot - ax.van || 1)) * (W - L - 10);
  const py = (v: number) => H - B - ((v - ay.van) / (ay.tot - ay.van || 1)) * (H - B - 10);
  const front = uitkomst.pareto.map((i) => uitkomst.punten[i]);
  const tikken = (a: { van: number; tot: number; stap: number }) => {
    const uit: number[] = [];
    for (let v = a.van; v <= a.tot + a.stap / 1e6; v += a.stap) uit.push(v);
    return uit;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="opt-svg" role="img" aria-label={t("optimalisatie.pareto")}>
      {tikken(ay).map((v) => (
        <g key={`y${v}`}>
          <line x1={L} x2={W - 10} y1={py(v)} y2={py(v)} className="opt-raster" />
          <text x={L - 5} y={py(v) + 3} className="opt-as-tekst" textAnchor="end">{getalTekst(v, taal, ay.decimalen)}</text>
        </g>
      ))}
      {tikken(ax).map((v) => (
        <g key={`x${v}`}>
          <line y1={10} y2={H - B} x1={px(v)} x2={px(v)} className="opt-raster" />
          <text x={px(v)} y={H - B + 13} className="opt-as-tekst" textAnchor="middle">{getalTekst(v, taal, ax.decimalen)}</text>
        </g>
      ))}
      {geldig.map(({ p, i }) => (
        <circle key={i} cx={px(p.getallen[d1.uitkomst])} cy={py(p.getallen[d2.uitkomst])} r={2.2} className="opt-punt" onClick={() => kies(i)} />
      ))}
      <polyline className="opt-front" points={front.map((p) => `${px(p.getallen[d1.uitkomst])},${py(p.getallen[d2.uitkomst])}`).join(" ")} />
      {uitkomst.pareto.map((i) => (
        <circle key={`f${i}`} cx={px(uitkomst.punten[i].getallen[d1.uitkomst])} cy={py(uitkomst.punten[i].getallen[d2.uitkomst])} r={4} className="opt-front-punt" onClick={() => kies(i)}>
          <title>{`${toon(d1.uitkomst)} ${getalTekst(uitkomst.punten[i].getallen[d1.uitkomst], taal, 2)} · ${toon(d2.uitkomst)} ${getalTekst(uitkomst.punten[i].getallen[d2.uitkomst], taal, 2)}`}</title>
        </circle>
      ))}
      {gekozen !== undefined && uitkomst.punten[gekozen]?.geldig && (
        <circle cx={px(uitkomst.punten[gekozen].getallen[d1.uitkomst])} cy={py(uitkomst.punten[gekozen].getallen[d2.uitkomst])} r={8} className="opt-gekozen-ring" />
      )}
      <line x1={L} y1={H - B} x2={W - 10} y2={H - B} className="opt-as" />
      <line x1={L} y1={10} x2={L} y2={H - B} className="opt-as" />
      <text x={(L + W) / 2} y={H - 4} className="opt-as-titel" textAnchor="middle">{`${toon(d1.uitkomst)} ${d1.richting === "min" ? "↓" : "↑"}`}</text>
      <text x={11} y={(H - B) / 2} className="opt-as-titel" textAnchor="middle" transform={`rotate(-90 11 ${(H - B) / 2})`}>{`${toon(d2.uitkomst)} ${d2.richting === "min" ? "↓" : "↑"}`}</text>
    </svg>
  );
}

/** Het verloop van één strategie: het beste hoofddoel na elke berekening, als lijntje. */
export function VerloopLijn({ verloop }: { verloop: (number | null)[] }) {
  const w = verloop.filter((x): x is number => x !== null);
  if (w.length < 2) return null;
  const [lo, hi] = [Math.min(...w), Math.max(...w)];
  const W = 120;
  const H = 26;
  const pts = verloop
    .map((x, i) => (x === null ? null : `${(i / Math.max(1, verloop.length - 1)) * W},${H - 2 - (hi > lo ? ((x - lo) / (hi - lo)) * (H - 4) : 0)}`))
    .filter(Boolean)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="opt-verloop-lijn" aria-hidden>
      <polyline points={pts} />
    </svg>
  );
}

