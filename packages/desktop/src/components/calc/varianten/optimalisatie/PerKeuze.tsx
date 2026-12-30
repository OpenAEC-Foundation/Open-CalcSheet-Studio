import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { OptModel, OptPunt } from "../../../../rekenen/optimalisatie";
import { asVerdeling, getalTekst } from "../grafiek";
import { opbouwVan, type Opbouwdeel, type Reeks } from "./reeksen";

/** De breedte van een vak, zodat een grafiek op ware grootte tekent en de letters niet meeschalen. */
function useBreedte(begin: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [b, setB] = useState(begin);
  useEffect(() => {
    if (!ref.current) return;
    const o = new ResizeObserver(([e]) => setB(Math.max(320, Math.round(e.contentRect.width))));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, b] as const;
}

interface VerloopProps {
  reeksen: Reeks[];
  model: OptModel;
  /** De keuzes die nu gezocht worden. */
  loopt: readonly string[];
  gekozen?: string;
  kies: (w: string) => void;
  tekst: (w: string) => string;
  metEenheid: (naam: string, x: number | undefined) => string;
}

/** Per keuze een lijn: het beste ontwerp tot dan toe, tegen het aantal bekeken combinaties. */
export function VerloopPer({ reeksen, model, loopt, gekozen, kies, tekst, metEenheid }: VerloopProps) {
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  const [vak, W] = useBreedte(720);
  const [soort, setSoort] = useState<"doel" | "rest">("doel");
  const [aan, setAan] = useState<number | null>(null);
  const doel = model.doelen[0];
  const lijnen = reeksen.map((r, k) => ({ ...r, kleur: `var(--opt-reeks-${(k % 7) + 1})` })).filter((r) => r.eind !== undefined);
  if (!doel) return null;
  /** De waarde op de as: het doel zelf, of hoeveel procent die van de eigen beste afligt. */
  const y = (r: Reeks, v: number) => (soort === "doel" ? v : (Math.abs(v - r.eind!) / Math.abs(r.eind! || 1)) * 100);
  const op = (r: Reeks, i: number) => r.verloop[Math.min(i, r.verloop.length - 1)];
  const H = 300, L = 48, B = 44, T = 12, R = Math.min(210, W * 0.32);
  const n = Math.max(10, ...lijnen.map((r) => r.verloop.length));
  const alle = lijnen.flatMap((r) => r.verloop.filter((v): v is number => v !== null).map((v) => y(r, v)));
  const as = alle.length ? asVerdeling(soort === "rest" ? 0 : Math.min(...alle), Math.max(...alle), 5) : asVerdeling(0, 1, 4);
  const px = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const py = (v: number) => H - B - ((v - as.van) / (as.tot - as.van || 1)) * (H - B - T);
  const tikken: number[] = [];
  for (let v = as.van; v <= as.tot + as.stap / 1e6; v += as.stap) tikken.push(v);
  const xs = asVerdeling(0, n, 5);
  const pad = (r: Reeks) => {
    let d = "";
    let vorig: number | undefined;
    r.verloop.forEach((v, i) => {
      if (v === null || v === vorig) return;
      d += vorig === undefined ? `M${px(i)} ${py(y(r, v))}` : `H${px(i)}V${py(y(r, v))}`;
      vorig = v;
    });
    return `${d}H${px(r.verloop.length - 1)}`;
  };
  // De namen rechts, op de hoogte van hun lijn maar nooit over elkaar heen.
  const namen = lijnen.map((r) => ({ r, y: py(y(r, r.eind!)) })).sort((a, b) => a.y - b.y || a.r.eind! - b.r.eind!);
  namen.forEach((x, i) => { if (i) x.y = Math.max(x.y, namen[i - 1].y + 17); });
  for (let i = namen.length - 1; i >= 0; i--) namen[i].y = Math.min(namen[i].y, i === namen.length - 1 ? H - B : namen[i + 1].y - 17);
  return (
    <div className="opt-zoek-deel">
      <div className="opt-zoek-kop">
        <h4>{t("optimalisatie.verloopPer")}</h4>
        <div className="opt-schakel" role="group">
          <button aria-pressed={soort === "doel"} className={soort === "doel" ? "aan" : ""} onClick={() => setSoort("doel")}>{metEenheid(doel.uitkomst, undefined)}</button>
          <button aria-pressed={soort === "rest"} className={soort === "rest" ? "aan" : ""} onClick={() => setSoort("rest")}>{t("optimalisatie.bovenBeste")}</button>
        </div>
      </div>
      <div className="opt-grafiekvak" ref={vak}>
        {!lijnen.length ? <p className="opt-uitleg">{t("optimalisatie.zoektNogGeen")}</p> : (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="opt-svg echt" role="img" aria-label={t("optimalisatie.verloopPer")}
            onMouseLeave={() => setAan(null)}
            onMouseMove={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              const i = Math.round(((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (n - 1));
              setAan(i >= 0 && i < n ? i : null);
            }}>
            {tikken.map((v) => (
              <g key={v}>
                <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} className="opt-raster-lijn" />
                <text x={L - 8} y={py(v) + 4} className="opt-as-tekst" textAnchor="end">{getalTekst(v, taal, as.decimalen)}</text>
              </g>
            ))}
            {Array.from({ length: Math.floor(xs.tot / xs.stap) + 1 }, (_, k) => k * xs.stap).filter((v) => v < n).map((v) => (
              <text key={v} x={px(v)} y={H - B + 17} className="opt-as-tekst" textAnchor="middle">{getalTekst(v, taal, 0)}</text>
            ))}
            <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="opt-as" />
            <text x={(L + W - R) / 2} y={H - 6} className="opt-as-titel" textAnchor="middle">{t("optimalisatie.bekekenAs")}</text>
            {lijnen.map((r) => {
              const eind = { x: px(r.verloop.length - 1), y: py(y(r, r.eind!)) };
              return (
                <g key={r.w} className={`opt-reeks${gekozen && gekozen !== r.w ? " zacht" : ""}`} onClick={() => kies(r.w)}>
                  <path d={pad(r)} stroke={r.kleur} />
                  <line x1={eind.x} x2={W - R} y1={eind.y} y2={eind.y} stroke={r.kleur} className="rust" />
                  <circle cx={eind.x} cy={eind.y} r={4.5} fill={r.kleur} className={loopt.includes(r.w) ? "leeft" : undefined} />
                </g>
              );
            })}
            {namen.map(({ r, y: ny }) => (
              <g key={r.w} className="opt-reeks-naam" onClick={() => kies(r.w)}>
                <path d={`M${W - R + 2} ${py(y(r, r.eind!))}L${W - R + 12} ${ny}`} stroke={r.kleur} />
                <text x={W - R + 16} y={ny + 4}>{tekst(r.w)}<tspan dx={6}>{getalTekst(r.eind!, taal, 0)}</tspan></text>
              </g>
            ))}
            {aan !== null && <line x1={px(aan)} x2={px(aan)} y1={T} y2={H - B} className="opt-haar" />}
            {aan !== null && lijnen.map((r) => {
              const v = op(r, aan);
              return v === null || v === undefined ? null : <circle key={r.w} cx={px(aan)} cy={py(y(r, v))} r={4} fill={r.kleur} className="opt-meet" />;
            })}
          </svg>
        )}
        {aan !== null && lijnen.length > 0 && (
          <div className="opt-wenk" style={px(aan) > (W - R) / 2 ? { right: W - px(aan) + 12 } : { left: px(aan) + 12 }}>
            <b>{t("optimalisatie.naCombinaties", { count: aan + 1 })}</b>
            {[...lijnen].map((r) => ({ r, v: op(r, aan) })).sort((a, b) => (a.v ?? Infinity) - (b.v ?? Infinity)).map(({ r, v }) => (
              <div key={r.w}><i style={{ background: r.kleur }} /><span>{tekst(r.w)}</span><em>{v == null ? "–" : soort === "doel" ? metEenheid(doel.uitkomst, v) : `+${getalTekst(y(r, v), taal, 1)} %`}</em></div>
            ))}
          </div>
        )}
      </div>
      <p className="opt-uitleg">{t("optimalisatie.verloopPerUitleg")}</p>
    </div>
  );
}

interface OpbouwProps {
  rijen: { w: string; p: OptPunt }[];
  /** Per soort (kosten, CO₂) de delen met de namen uit het blad, en de uitkomst waar ze samen op uitkomen. */
  soorten: readonly { id: string; uitkomst: string; delen: readonly Opbouwdeel[] }[];
  gekozen?: string;
  kies: (w: string) => void;
  tekst: (w: string) => string;
  metEenheid: (naam: string, x: number | undefined) => string;
}

/** Per keuze een balk: waaruit de kosten, of de CO₂-uitstoot, van het beste ontwerp bestaan. */
export function OpbouwPer({ rijen, soorten, gekozen, kies, tekst, metEenheid }: OpbouwProps) {
  const { t, i18n } = useTranslation("werkruimte");
  const [kiesSoort, setSoort] = useState("");
  const [tabel, setTabel] = useState(false);
  const mogelijk = soorten.filter((s) => rijen.some((r) => opbouwVan(r.p.getallen, s.delen).length));
  const soort = mogelijk.find((s) => s.id === kiesSoort) ?? mogelijk[0];
  if (!soort) return null;
  const balken = rijen.map((r) => {
    const delen = opbouwVan(r.p.getallen, soort.delen);
    return { ...r, delen, som: delen.reduce((s, d) => s + d.bedrag, 0) };
  }).filter((r) => r.som > 0).sort((a, b) => a.som - b.som);
  const max = Math.max(...balken.map((r) => r.som));
  const delen = soort.delen.filter((d) => balken.some((r) => r.delen.find((x) => x.id === d.id)!.bedrag > 0));
  const naam = (id: string) => t(`optimalisatie.opbouw.${id}`);
  const getal = (x: number) => getalTekst(x, i18n.language, soort.id === "co2" ? 0 : 2);
  return (
    <div className="opt-zoek-deel">
      <div className="opt-zoek-kop">
        <h4>{t("optimalisatie.opbouw.titel")}</h4>
        <div className="opt-schakel" role="group">
          {mogelijk.map((s) => <button key={s.id} aria-pressed={s === soort} className={s === soort ? "aan" : ""} onClick={() => setSoort(s.id)}>{t(`optimalisatie.opbouw.soort.${s.id}`)}</button>)}
        </div>
      </div>
      <div className="opt-legenda">
        {delen.map((d) => <span key={d.id}><i className={`opt-vlak ${d.id}`} /> {naam(d.id)}</span>)}
        <button className="opt-link opt-rechts" aria-expanded={tabel} onClick={() => setTabel(!tabel)}>{t(tabel ? "optimalisatie.opbouw.balken" : "optimalisatie.opbouw.tabel")}</button>
      </div>
      {tabel ? (
        <div className="opt-tabel-wikkel">
          <table className="opt-tabel">
            <thead><tr><th>{metEenheid(soort.uitkomst, undefined)}</th>{delen.map((d) => <th key={d.id}>{naam(d.id)}</th>)}<th>{t("optimalisatie.opbouw.samen")}</th></tr></thead>
            <tbody>
              {balken.map((r) => (
                <tr key={r.w} className={r.w === gekozen ? "gekozen" : "keus"} onClick={() => kies(r.w)}>
                  <th>{tekst(r.w)}</th>
                  {delen.map((d) => <td key={d.id}>{getal(r.delen.find((x) => x.id === d.id)!.bedrag)}</td>)}
                  <td><b>{getal(r.som)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="opt-stapels">
          {balken.map((r) => (
            <button key={r.w} className={`opt-stapel${r.w === gekozen ? " gekozen" : ""}`} onClick={() => kies(r.w)}>
              <span>{tekst(r.w)}</span>
              <span className="opt-stapel-baan">
                {r.delen.filter((d) => d.bedrag > 0).map((d) => (
                  <i key={d.id} className={`opt-vlak ${d.id}`} style={{ width: `${(d.bedrag / max) * 100}%` }} title={`${naam(d.id)}: ${metEenheid(soort.uitkomst, d.bedrag)} (${getalTekst((d.bedrag / r.som) * 100, i18n.language, 0)} %)`} />
                ))}
              </span>
              <b>{metEenheid(soort.uitkomst, r.som)}</b>
            </button>
          ))}
        </div>
      )}
      <p className="opt-uitleg">{t(`optimalisatie.opbouw.uitleg.${soort.id}`)}</p>
    </div>
  );
}
