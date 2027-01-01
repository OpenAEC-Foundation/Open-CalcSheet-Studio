import { kader, type Beeld } from "./beelden";
import "./KeuzePlaatjes.css";

/** Een keuzelijst als rij plaatjes: het beeld zegt wat het is, de tekst eronder hoe het heet. */
export function KeuzeBeeld({ beeld }: { beeld: Beeld }) {
  const [x, y, b, h] = kader(beeld);
  return (
    <svg className="kp-beeld" viewBox={`${x} ${y} ${b} ${h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {beeld.map((v, i) => {
        const punten = v.punten.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join(" ");
        if (v.r) return <circle key={i} className={`kp-${v.soort}`} cx={v.punten[0][0]} cy={v.punten[0][1]} r={v.r} />;
        return v.open ? <polyline key={i} className={`kp-${v.soort} kp-open`} points={punten} /> : <polygon key={i} className={`kp-${v.soort}`} points={punten} />;
      })}
    </svg>
  );
}

export interface Plaatjeskeuze { waarde: string; tekst: string }

export default function KeuzePlaatjes({ naam, label, keuzes, beelden, waarde, kies, uit }: {
  naam: string;
  label: string;
  keuzes: readonly Plaatjeskeuze[];
  beelden: Readonly<Record<string, Beeld>>;
  waarde: string;
  kies: (waarde: string) => void;
  uit?: boolean;
}) {
  const nu = Math.max(0, keuzes.findIndex((k) => k.waarde === waarde));
  return (
    <div className="kp" role="radiogroup" aria-label={label} data-keuze={naam}
      onKeyDown={(e) => {
        const stap = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!stap || uit) return;
        e.preventDefault();
        const i = (nu + stap + keuzes.length) % keuzes.length;
        kies(keuzes[i].waarde);
        e.currentTarget.querySelectorAll<HTMLElement>("button")[i]?.focus();
      }}>
      {keuzes.map((k, i) => (
        <button key={k.waarde} type="button" role="radio" aria-checked={k.waarde === waarde} tabIndex={i === nu ? 0 : -1} disabled={uit} title={k.tekst}
          onClick={() => { if (k.waarde !== waarde) kies(k.waarde); }}>
          {beelden[k.waarde] && <KeuzeBeeld beeld={beelden[k.waarde]} />}
          <small>{k.tekst}</small>
        </button>
      ))}
    </div>
  );
}
