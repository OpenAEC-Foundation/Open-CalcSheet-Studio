import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { score, type Dimensie, type Fase, type OptModel, type OptPunt, type OptStand, type OptStap, type OptUitkomst } from "../../../../rekenen/optimalisatie";
import { asVerdeling, getalTekst } from "../grafiek";
import { oorzaakVan, telStand } from "./zoekTelling";
import Teken from "./Teken";

interface Props {
  model: OptModel;
  dims: Dimensie[];
  ruimte: number;
  /** Tijdens het zoeken. */
  stand: OptStand | null;
  /** Na het zoeken. */
  uitkomst: OptUitkomst | null;
  start: Record<string, string>;
  /** Wat er nu apart gezocht wordt, zoals het paaltype; leeg bij gewoon zoeken. */
  naam: string;
  /** Sinds wanneer er gezocht wordt, en hoe lang de laatste keer duurde, in ms. */
  sinds: number | null;
  duur: number | null;
  gekozen: number | undefined;
  kies: (i: number) => void;
  onAfbreken: () => void;
  label: (naam: string) => string;
  toon: (naam: string) => string;
  waardeTekst: (veld: string, w: string) => string;
  eenheidVeld: (veld: string) => string;
  /** Een uitkomst met haar eenheid: "€ 171,40 /m²". */
  metEenheid: (naam: string, x: number | undefined) => string;
}

const FASEN: Fase[] = ["start", "spreiden", "richting", "sprong"];
const LEEG: readonly never[] = [];
const kort = (s: string) => (s.length > 18 ? `${s.slice(0, 17)}…` : s);
const num = (w: string | undefined) => (w === undefined ? NaN : Number(w.trim().replace(",", ".")));

/** Hoe lang het zoeken duurt, elke seconde bij. */
function Klok({ sinds }: { sinds: number }) {
  const [, tik] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tik((n) => n + 1), 1000);
    return () => clearInterval(i);
  }, []);
  return <>{tijd(Date.now() - sinds)}</>;
}
const tijd = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/**
 * Wat het zoeken doet, live en om terug te kijken: het schema van mogelijk naar beste met wat
 * er onderweg afvalt, de kaart met waar er gezocht wordt, hoe de beste daalt, per variabele waar
 * de beste ligt, en elke stap op een rij.
 */
export default function Zoekbeeld(p: Props) {
  const { model, dims, stand, uitkomst, kies, gekozen } = p;
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  const punten = stand?.punten ?? uitkomst?.punten ?? (LEEG as readonly OptPunt[]);
  const stappen = stand?.stappen ?? uitkomst?.stappen ?? (LEEG as readonly OptStap[]);
  const bezig = stand !== null;
  // Terugkijken tot en met deze stap; null: alles, en tijdens het zoeken live.
  const [tot, setTot] = useState<number | null>(null);
  const [speelt, setSpeelt] = useState(false);
  useEffect(() => { if (bezig) { setTot(null); setSpeelt(false); } }, [bezig]);
  const n = Math.min(tot ?? stappen.length, stappen.length);
  useEffect(() => {
    if (!speelt) return;
    const i = setInterval(() => setTot((x) => {
      const v = (x ?? 0) + Math.max(1, Math.round(stappen.length / 150));
      if (v >= stappen.length) { setSpeelt(false); return null; }
      return v;
    }), 90);
    return () => clearInterval(i);
  }, [speelt, stappen.length]);

  const tel = useMemo(() => telStand(punten, stappen, n, model), [punten, stappen, n, model]);
  const doel = model.doelen[0];
  const laatste = n > 0 ? stappen[n - 1] : undefined;
  const beste = laatste?.beste;
  const fase: Fase | undefined = bezig && tot === null ? stand!.fase : laatste?.fase;
  const klaarFase = !bezig && n === stappen.length && n > 0;
  const nu = bezig && tot === null ? stand!.nu : laatste ? punten[laatste.p]?.waarden : undefined;
  const aantal = (x: number) => getalTekst(x, taal, 0);
  const heeftSpreiden = stappen.some((s) => s.fase === "spreiden") || !stappen.length;
  const fasen = heeftSpreiden ? FASEN : [...new Set(stappen.map((s) => s.fase))].filter((f) => f !== "binnen").slice(0, 4);
  /** De laatste buitenste fase: tijdens het zoeken naar de wapening blijft die staan. */
  let buitenFase: Fase | undefined = fase;
  for (let i = n - 1; buitenFase === "binnen" && i >= 0; i--) if (stappen[i].fase !== "binnen") buitenFase = stappen[i].fase;

  const tekstNu = !stappen.length && !bezig
    ? t("optimalisatie.zoek.klaarVoorStart")
    : klaarFase
      ? t(uitkomst?.afgebroken ? "optimalisatie.afgebroken" : "optimalisatie.afgerond")
      : fase ? t(`optimalisatie.zoek.uitleg.${fase}`) : t("optimalisatie.zoek.uitleg.start");

  return (
    <section className={`opt-kaart opt-zoekbeeld${bezig ? " bezig" : ""}`} aria-label={t("optimalisatie.zoekverloop")}>
      <div className="opt-kaart-kop">
        <h3>
          {bezig && <span className="opt-draaier" aria-hidden />}
          {t("optimalisatie.zoekverloop")}
          <small role="status" aria-live="polite">{bezig && p.naam ? <><b>{p.naam}</b>: </> : null}{tekstNu}</small>
        </h3>
        {(p.sinds !== null || p.duur !== null) && <span className="opt-stil-tekst">{t("optimalisatie.zoek.tijd")} <b>{p.sinds !== null ? <Klok sinds={p.sinds} /> : tijd(p.duur!)}</b></span>}
        {bezig && <button className="oa-button opt-knop" onClick={p.onAfbreken}><Teken naam="stop" /> {t("optimalisatie.afbreken")}</button>}
      </div>

      {/* Het schema: van mogelijk naar beste, met wat er onderweg afvalt. */}
      <ol className="opt-schema">
        <li>
          <b title={aantal(p.ruimte)}>{p.ruimte < 100000 ? aantal(p.ruimte) : new Intl.NumberFormat(taal, { notation: "compact", maximumFractionDigits: 1 }).format(p.ruimte)}</b><span>{t("optimalisatie.zoek.mogelijk")}</span>
        </li>
        <li className={bezig && fase !== undefined && fase !== "binnen" ? "actief" : ""}>
          <b>{aantal(tel.bekeken)}</b><span>{t("optimalisatie.zoek.bekeken")}</span>
          {tel.duurder + tel.zeker > 0 && (
            <em className="af">− {aantal(tel.duurder + tel.zeker)} {t(tel.duurder >= tel.zeker ? "optimalisatie.zoek.duurder" : "optimalisatie.zoek.zeker")}</em>
          )}
        </li>
        <li className={bezig && fase === "binnen" ? "actief" : ""}>
          <b>{aantal(tel.gerekend)}</b><span>{t("optimalisatie.zoek.gerekend")}</span>
          {tel.nietGeldig > 0 && (
            <em className="af">− {aantal(tel.nietGeldig)} {t("optimalisatie.zoek.voldoetNiet")}{tel.oorzaak ? `: ${p.toon(tel.oorzaak)}` : ""}</em>
          )}
        </li>
        <li>
          <b>{aantal(tel.geldig)}</b><span>{t("optimalisatie.zoek.voldoen")}</span>
        </li>
        <li className={`beste${beste !== undefined ? " er" : ""}`}>
          <b>{beste !== undefined && doel ? p.metEenheid(doel.uitkomst, punten[beste].getallen[doel.uitkomst]) : "–"}</b>
          <span>{t("optimalisatie.zoek.besteTotNu")}</span>
          {tel.winst > 0.0005 && <em className="winst">{doel?.richting === "max" ? "+" : "−"} {getalTekst(tel.winst * 100, taal, 1)} % {t("optimalisatie.zoek.sindsStart")}</em>}
        </li>
      </ol>

      <ol className="opt-fasen">
        {fasen.map((f) => {
          const i = fasen.indexOf(f);
          const h = klaarFase ? fasen.length : buitenFase ? fasen.indexOf(buitenFase) : -1;
          const aantalF = tel.perFase[f] ?? 0;
          return (
            <li key={f} className={i === h ? "actief" : aantalF ? "klaar" : ""} title={t(`optimalisatie.zoek.uitleg.${f}`)}>
              <span>{t(`optimalisatie.zoek.fase.${f}`)}</span>
              {aantalF > 0 && <small>{aantal(aantalF)}</small>}
            </li>
          );
        })}
        {dims.some((d) => d.binnen) && (
          <li className={`opt-lus${fase === "binnen" && !klaarFase ? " actief" : ""}`} title={t("optimalisatie.zoek.uitleg.binnen")}>
            <span><Teken naam="lus" /> {t("optimalisatie.zoek.fase.binnen")}</span>
            {!!tel.perFase.binnen && <small>{aantal(tel.perFase.binnen)}</small>}
          </li>
        )}
      </ol>

      <div className="opt-zoek-beelden">
        <Kaart {...p} punten={punten} stappen={stappen} n={n} nu={nu} beste={beste} bezig={bezig} />
        <Convergentie {...p} punten={punten} stappen={stappen} n={n} beste={beste} />
      </div>

      <Stroken {...p} punten={punten} stappen={stappen} n={n} nu={bezig || tot !== null ? nu : undefined} beste={beste} />

      {stappen.length > 1 && (
        <div className="opt-speelbalk">
          <button className="oa-icon-button oa-icon-button--small opt-icoonknop" disabled={bezig} title={t(speelt ? "optimalisatie.zoek.pauze" : "optimalisatie.zoek.afspelen")}
            onClick={() => { if (!speelt && tot === null) setTot(0); setSpeelt(!speelt); }}><Teken naam={speelt ? "pauze" : "start"} /></button>
          <input type="range" min={1} max={stappen.length} value={Math.max(1, n)} aria-label={t("optimalisatie.zoek.stap")}
            onChange={(e) => { setSpeelt(false); const v = Number(e.target.value); setTot(v >= stappen.length ? null : v); }} />
          <span>{t("optimalisatie.zoek.stapVan", { nr: aantal(n), totaal: aantal(stappen.length) })}</span>
          {bezig && tot !== null && <button className="oa-button opt-knop" onClick={() => setTot(null)}>{t("optimalisatie.zoek.live")}</button>}
        </div>
      )}

      {n > 0 && <Logboek {...p} punten={punten} stappen={stappen} n={n} beste={beste} gekozen={gekozen} kies={kies} />}
      {uitkomst?.ondergrensFout && !bezig && <p className="opt-fout">{t("optimalisatie.zoek.ondergrensFout")}</p>}
    </section>
  );
}

type Deel = Props & { punten: readonly OptPunt[]; stappen: readonly OptStap[]; n: number; beste: number | undefined };

/** De kaart: twee variabelen tegen elkaar. Een cel toont het beste wat daar gevonden is, welke waarden de andere ook hadden. */
function Kaart({ model, dims, punten, stappen, n, nu, beste, bezig, kies, label, waardeTekst, eenheidVeld, metEenheid }: Deel & { nu: Record<string, string> | undefined; bezig: boolean }) {
  const { t } = useTranslation("werkruimte");
  // Begin met twee buitenste getallen: daar is een richting in te zien.
  const voorkeur = useMemo(() => {
    const op = dims.map((d, k) => ({ d, k })).sort((a, b) =>
      Number(!!a.d.binnen) - Number(!!b.d.binnen) || Number(!!a.d.voorwaarde) - Number(!!b.d.voorwaarde) || Number(!a.d.geordend) - Number(!b.d.geordend) || b.d.waarden.length - a.d.waarden.length);
    return op.slice(0, 2).map((x) => x.d.veld);
  }, [dims]);
  const [as, setAs] = useState<[string, string] | null>(null);
  const [vx, vy] = as && as.every((v) => dims.some((d) => d.veld === v)) ? as : voorkeur;
  const X = dims.find((d) => d.veld === vx);
  const Y = dims.find((d) => d.veld === vy);
  const doel = model.doelen[0];
  const cellen = useMemo(() => {
    const m = new Map<string, { p: number; soort: "geldig" | "ongeldig" | "duurder" }>();
    for (let i = 0; i < n; i++) {
      const p = punten[stappen[i].p];
      const x = X?.waarden.indexOf(p.waarden[vx] ?? "") ?? -1;
      const y = Y?.waarden.indexOf(p.waarden[vy] ?? "") ?? -1;
      if (x < 0 || y < 0) continue;
      const k = `${x},${y}`;
      const soort = p.geldig ? "geldig" : p.reden === "duurder" ? "duurder" : "ongeldig";
      const al = m.get(k);
      if (!al || (soort === "geldig" && (al.soort !== "geldig" || score(p, doel) < score(punten[al.p], doel))) || (soort === "ongeldig" && al.soort === "duurder")) m.set(k, { p: stappen[i].p, soort });
    }
    return m;
  }, [punten, stappen, n, X, Y, vx, vy, doel]);
  if (!X || !Y) return <p className="opt-uitleg">{t("optimalisatie.ruimteTweeNodig")}</p>;

  const langsteY = Math.max(...Y.waarden.map((w) => kort(waardeTekst(Y.veld, w)).length));
  const W = 440, H = 290, L = Math.max(48, 30 + langsteY * 6.1), B = 40, T = 8, R = 8;
  const cw = (W - L - R) / X.waarden.length;
  const ch = (H - B - T) / Y.waarden.length;
  const mx = (k: number) => L + (k + 0.5) * cw;
  const my = (k: number) => H - B - (k + 0.5) * ch;
  const ss = [...cellen.values()].filter((c) => c.soort === "geldig").map((c) => score(punten[c.p], doel));
  const [lo, hi] = ss.length ? [Math.min(...ss), Math.max(...ss)] : [0, 1];
  /** Eén kleur, van licht (duur) naar vol (goedkoop). */
  const kleur = (s: number) => `color-mix(in oklab, var(--oa-accent) ${Math.round(88 - (hi > lo ? (s - lo) / (hi - lo) : 0) * 70)}%, var(--oa-panel))`;
  // De weg van de beste: elke verbetering één punt.
  const weg: { x: number; y: number }[] = [];
  let vorige: number | undefined;
  for (let i = 0; i < n; i++) {
    const b = stappen[i].beste;
    if (b === undefined || b === vorige) continue;
    vorige = b;
    const w = punten[b].waarden;
    const q = { x: X.waarden.indexOf(w[vx] ?? ""), y: Y.waarden.indexOf(w[vy] ?? "") };
    const laatst = weg[weg.length - 1];
    if (q.x >= 0 && q.y >= 0 && (laatst?.x !== q.x || laatst?.y !== q.y)) weg.push(q);
  }
  const bp = beste !== undefined ? punten[beste].waarden : undefined;
  const hier = nu ? { x: X.waarden.indexOf(nu[vx] ?? ""), y: Y.waarden.indexOf(nu[vy] ?? "") } : undefined;
  const top = bp ? { x: X.waarden.indexOf(bp[vx] ?? ""), y: Y.waarden.indexOf(bp[vy] ?? "") } : undefined;
  const tik = (d: Dimensie, ruimte: number, breed: boolean) => {
    const langste = Math.max(...d.waarden.map((w) => kort(waardeTekst(d.veld, w)).length));
    const past = Math.max(1, Math.floor(ruimte / (breed ? langste * 6 + 8 : 14)));
    const stap = Math.ceil(d.waarden.length / past);
    return d.waarden.map((w, k) => ({ tekst: kort(waardeTekst(d.veld, w)), k })).filter((x) => x.k % stap === 0);
  };
  const titel = (d: Dimensie) => `${label(d.veld)}${eenheidVeld(d.veld) ? ` (${eenheidVeld(d.veld)})` : ""}`;
  const kiezer = (waarde: string, zet: (v: string) => void, naam: string) => (
    <label>{naam}
      <select value={waarde} onChange={(e) => zet(e.target.value)}>
        {dims.map((d) => <option key={d.veld} value={d.veld}>{label(d.veld)}</option>)}
      </select>
    </label>
  );
  return (
    <div className="opt-zoek-deel">
      <div className="opt-zoek-kop">
        <h4>{t("optimalisatie.zoek.kaart")}</h4>
        {kiezer(vx, (v) => setAs([v, v === vy ? vx : vy]), "x")}
        {kiezer(vy, (v) => setAs([v === vx ? vy : vx, v]), "y")}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="opt-svg" role="img" aria-label={`${t("optimalisatie.zoek.kaart")}: ${titel(X)}, ${titel(Y)}`}>
        <defs>
          <pattern id="opt-duurder" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--oa-border-strong)" strokeWidth="1.2" />
          </pattern>
        </defs>
        {X.waarden.map((_, a) => Y.waarden.map((__, b) => {
          const c = cellen.get(`${a},${b}`);
          const x = L + a * cw + 1;
          const y = H - B - (b + 1) * ch + 1;
          const [w, h] = [Math.max(1, cw - 2), Math.max(1, ch - 2)];
          const p = c && punten[c.p];
          const r = Math.min(7, w / 4, h / 4);
          return (
            <g key={`${a},${b}`} className={c ? "opt-cel" : undefined} onClick={() => c && kies(c.p)}>
              <rect x={x} y={y} width={w} height={h} rx={2} className={c ? undefined : "opt-cel-leeg"}
                fill={!c ? undefined : c.soort === "geldig" ? kleur(score(p!, doel)) : c.soort === "duurder" ? "url(#opt-duurder)" : "transparent"}
                stroke={c && c.soort !== "geldig" ? "var(--oa-border)" : undefined} />
              {c?.soort === "ongeldig" && <path d={`M${x + w / 2 - r} ${y + h / 2 - r}l${2 * r} ${2 * r}m0 ${-2 * r}l${-2 * r} ${2 * r}`} className="opt-kruis" />}
              {c && <title>{`${titel(X)}: ${waardeTekst(X.veld, X.waarden[a])}\n${titel(Y)}: ${waardeTekst(Y.veld, Y.waarden[b])}\n${c.soort === "geldig" ? metEenheid(doel?.uitkomst ?? "", p!.getallen[doel?.uitkomst ?? ""]) : t(c.soort === "duurder" ? "optimalisatie.zoek.duurder" : "optimalisatie.voldoetNiet")}`}</title>}
            </g>
          );
        }))}
        {weg.length > 1 && <polyline className="opt-weg" points={weg.map((q) => `${mx(q.x)},${my(q.y)}`).join(" ")} />}
        {weg.map((q, i) => <circle key={i} cx={mx(q.x)} cy={my(q.y)} r={2.6} className="opt-weg-punt" />)}
        {top && top.x >= 0 && top.y >= 0 && <rect x={L + top.x * cw} y={H - B - (top.y + 1) * ch} width={cw} height={ch} rx={3} className="opt-beste-cel" />}
        {hier && hier.x >= 0 && hier.y >= 0 && <circle cx={mx(hier.x)} cy={my(hier.y)} r={Math.max(5, Math.min(11, cw / 3, ch / 3))} className={`opt-hier${bezig ? " leeft" : ""}`} />}
        {tik(X, W - L - R, true).map(({ tekst, k }) => <text key={k} x={mx(k)} y={H - B + 14} className="opt-as-tekst" textAnchor="middle">{tekst}</text>)}
        {tik(Y, H - B - T, false).map(({ tekst, k }) => <text key={k} x={L - 6} y={my(k) + 3.5} className="opt-as-tekst" textAnchor="end">{tekst}</text>)}
        <text x={(L + W) / 2} y={H - 6} className="opt-as-titel" textAnchor="middle">{titel(X)}</text>
        <text x={11} y={(H - B) / 2} className="opt-as-titel" textAnchor="middle" transform={`rotate(-90 11 ${(H - B) / 2})`}>{titel(Y)}</text>
      </svg>
      <div className="opt-legenda">
        {ss.length > 0 && <span className="opt-kleurbalk">{metEenheid(doel?.uitkomst ?? "", doel?.richting === "max" ? -lo : lo)}<i />{metEenheid(doel?.uitkomst ?? "", doel?.richting === "max" ? -hi : hi)}</span>}
        <span><i className="opt-stip hier" /> {t("optimalisatie.zoek.hier")}</span>
        <span><i className="opt-stip topcel" /> {t("optimalisatie.zoek.beste")}</span>
        <span className="opt-legenda-fout"><Teken naam="fout" /> {t("optimalisatie.voldoetNiet")}</span>
        <span><i className="opt-stip arcering" /> {t("optimalisatie.zoek.duurder")}</span>
      </div>
    </div>
  );
}

/** Hoe de beste daalt: elke poging een punt, de beste tot dan de trap. Wat afvalt staat eronder. */
function Convergentie({ model, punten, stappen, n, kies, metEenheid, waardeTekst, label, toon }: Deel) {
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  const doel = model.doelen[0];
  const [aan, setAan] = useState<number | null>(null);
  const W = 440, H = 290, L = 58, B = 52, T = 10, R = 10;
  const waarde = (i: number) => punten[i].getallen[doel?.uitkomst ?? ""];
  const geldig = stappen.slice(0, n).map((s, i) => ({ s, i })).filter((x) => punten[x.s.p].geldig && Number.isFinite(waarde(x.s.p)));
  const ys = geldig.map((x) => waarde(x.s.p)).sort((a, b) => a - b);
  // Een enkele uitschieter mag de as niet platdrukken: tot en met 95 % van de pogingen, en altijd elke beste.
  const besten = stappen.slice(0, n).flatMap((s) => (s.beste !== undefined ? [waarde(s.beste)] : []));
  const [rand, ander] = doel?.richting === "max" ? [ys[Math.floor(ys.length * 0.05)], ys[ys.length - 1]] : [ys[0], ys[Math.min(ys.length - 1, Math.floor(ys.length * 0.95))]];
  const as = ys.length ? asVerdeling(Math.min(rand, ...besten), Math.max(ander, ...besten) || 1, 5) : asVerdeling(0, 1, 4);
  const totaal = Math.max(10, stappen.length);
  const px = (i: number) => L + (i / (totaal - 1)) * (W - L - R);
  const py = (v: number) => H - B - Math.min(1, Math.max(0, (v - as.van) / (as.tot - as.van || 1))) * (H - B - T);
  let trap = "";
  let vorig: number | undefined;
  for (let i = 0; i < n; i++) {
    const b = stappen[i].beste;
    if (b === undefined) continue;
    const y = py(waarde(b));
    if (vorig === undefined) trap = `M${px(i)} ${y}`;
    else if (b !== vorig) trap += `H${px(i)}V${y}`;
    vorig = b;
  }
  if (trap && n) trap += `H${px(n - 1)}`;
  const tikken: number[] = [];
  for (let v = as.van; v <= as.tot + as.stap / 1e6; v += as.stap) tikken.push(v);
  const xs = asVerdeling(0, totaal, 5);
  const stap = aan !== null && aan < n ? stappen[aan] : undefined;
  const pt = stap && punten[stap.p];
  return (
    <div className="opt-zoek-deel">
      <div className="opt-zoek-kop"><h4>{t("optimalisatie.zoek.convergentie")}</h4></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="opt-svg" role="img" aria-label={t("optimalisatie.zoek.convergentie")}
        onMouseLeave={() => setAan(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * (totaal - 1));
          setAan(i >= 0 && i < n ? i : null);
        }}
        onClick={() => stap && kies(stap.p)}>
        {ys.length > 0 && tikken.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={py(v)} y2={py(v)} className="opt-raster-lijn" />
            <text x={L - 6} y={py(v) + 3.5} className="opt-as-tekst" textAnchor="end">{getalTekst(v, taal, as.decimalen)}</text>
          </g>
        ))}
        {!ys.length && <text x={(L + W) / 2} y={(H - B) / 2} className="opt-as-titel" textAnchor="middle">{t(n ? "optimalisatie.zoektNogGeen" : "optimalisatie.zoek.nogLeeg")}</text>}
        {stappen.slice(0, n).map((s, i) => {
          const p = punten[s.p];
          if (p.geldig) return null;
          const x = px(i);
          return p.reden === "duurder" || p.reden === "zeker"
            ? <line key={i} x1={x} x2={x} y1={H - B + 14} y2={H - B + 21} className="opt-rail-af" />
            : <path key={i} d={`M${x - 2} ${H - B + 4}l4 4m0 -4l-4 4`} className="opt-kruis dun" />;
        })}
        {geldig.map(({ s, i }) => <circle key={i} cx={px(i)} cy={py(waarde(s.p))} r={2.4} className="opt-poging" />)}
        {trap && <path d={trap} className="opt-trap" />}
        {vorig !== undefined && n > 0 && <circle cx={px(n - 1)} cy={py(waarde(vorig))} r={4.5} className="opt-front-punt" />}
        {aan !== null && stap && <line x1={px(aan)} x2={px(aan)} y1={T} y2={H - B + 22} className="opt-haar" />}
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="opt-as" />
        {Array.from({ length: Math.floor(xs.tot / xs.stap) + 1 }, (_, k) => k * xs.stap).filter((v) => v < totaal).map((v) => (
          <text key={v} x={px(v)} y={H - B + 33} className="opt-as-tekst" textAnchor="middle">{getalTekst(v, taal, 0)}</text>
        ))}
        <text x={(L + W) / 2} y={H - 4} className="opt-as-titel" textAnchor="middle">{t("optimalisatie.zoek.stap")}</text>
        {doel && <text x={11} y={(H - B) / 2} className="opt-as-titel" textAnchor="middle" transform={`rotate(-90 11 ${(H - B) / 2})`}>{metEenheid(doel.uitkomst, undefined)}</text>}
      </svg>
      <div className="opt-legenda">
        {pt && stap ? (
          <span className="opt-lees">
            <b>{t("optimalisatie.zoek.stapNr", { nr: aan! + 1 })}</b>{" "}
            {pt.geldig ? metEenheid(doel?.uitkomst ?? "", waarde(stap.p)) : redenTekst(pt, model, t, toon, taal)}
            {" · "}{model.variabelen.filter((v) => !v.gelijk && !v.binnen && pt.waarden[v.veld] !== undefined).slice(0, 4).map((v) => `${label(v.veld)} ${waardeTekst(v.veld, pt.waarden[v.veld])}`).join(" · ")}
          </span>
        ) : (
          <>
            <span><i className="opt-stip lijn" /> {t("optimalisatie.zoek.besteTotNu")}</span>
            <span><i className="opt-stip poging" /> {t("optimalisatie.zoek.poging")}</span>
            <span className="opt-legenda-fout"><Teken naam="fout" /> {t("optimalisatie.voldoetNiet")}</span>
            <span><i className="opt-streepje" /> {t("optimalisatie.zoek.afgevallen")}</span>
          </>
        )}
      </div>
    </div>
  );
}

/** Per variabele het bereik: welke waarden zijn geprobeerd, waar begon het blad en waar ligt de beste. */
function Stroken({ model, dims, punten, stappen, n, nu, beste, start, label, waardeTekst, eenheidVeld }: Deel & { nu: Record<string, string> | undefined }) {
  const { t } = useTranslation("werkruimte");
  const geprobeerd = useMemo(() => {
    const m = new Map<string, Map<string, boolean>>(dims.map((d) => [d.veld, new Map()]));
    for (let i = 0; i < n; i++) {
      const p = punten[stappen[i].p];
      for (const d of dims) {
        const w = p.waarden[d.veld];
        if (w !== undefined) m.get(d.veld)!.set(w, m.get(d.veld)!.get(w) || p.geldig);
      }
    }
    return m;
  }, [dims, punten, stappen, n]);
  const b = beste !== undefined ? punten[beste].waarden : undefined;
  return (
    <div className="opt-stroken">
      {dims.map((d) => {
        const plek = (w: string | undefined) => {
          if (w === undefined) return -1;
          const i = d.waarden.indexOf(w);
          if (i >= 0 || !d.geordend) return i;
          const x = num(w);
          return Number.isFinite(x) && x >= num(d.waarden[0]) && x <= num(d.waarden[d.waarden.length - 1]) ? d.waarden.filter((v) => num(v) <= x).length - 1 : -1;
        };
        const pct = (i: number) => (d.waarden.length > 1 ? (i / (d.waarden.length - 1)) * 100 : 50);
        const [ib, is, iN] = [plek(b?.[d.veld]), plek(start[d.veld]), plek(nu?.[d.veld])];
        const eenheid = eenheidVeld(d.veld);
        const gekoppeld = model.variabelen.filter((v) => v.gelijk === d.veld).map((v) => label(v.veld));
        return (
          <div key={d.veld} className="opt-strook">
            <span className="opt-strook-naam" title={label(d.veld)}>{label(d.veld)}{gekoppeld.length > 0 && <small> = {gekoppeld.join(", ")}</small>}</span>
            <div className="opt-strook-baan">
              <i className="opt-strook-lijn" />
              {is >= 0 && ib >= 0 && is !== ib && <i className="opt-strook-weg" style={{ left: `${Math.min(pct(is), pct(ib))}%`, width: `${Math.abs(pct(is) - pct(ib))}%` }} />}
              {d.waarden.map((w, i) => {
                const g = geprobeerd.get(d.veld)?.get(w);
                return <i key={w} className={`opt-strook-tik${g === undefined ? "" : g ? " goed" : " fout"}`} style={{ left: `${pct(i)}%` }} title={`${waardeTekst(d.veld, w)} ${eenheid}`} />;
              })}
              {is >= 0 && <i className="opt-strook-start" style={{ left: `${pct(is)}%` }} title={t("optimalisatie.zoek.start")} />}
              {iN >= 0 && <i className="opt-strook-nu" style={{ left: `${pct(iN)}%` }} />}
              {ib >= 0 && <i className="opt-strook-beste" style={{ left: `${pct(ib)}%` }} />}
            </div>
            <b>{b?.[d.veld] !== undefined ? <>{waardeTekst(d.veld, b[d.veld])} <em>{eenheid}</em></> : "–"}</b>
          </div>
        );
      })}
    </div>
  );
}

type T = ReturnType<typeof useTranslation>["t"];

/** Waarom een poging niet telt, in woorden: "voldoet niet: UC pons 1,12". */
function redenTekst(p: OptPunt, model: OptModel, t: T, toon: (n: string) => string, taal: string): string {
  if (p.reden === "duurder") return t("optimalisatie.zoek.duurder");
  if (p.reden === "zeker") return t("optimalisatie.zoek.zeker");
  if (p.reden === "fout") return t("optimalisatie.zoek.rekenfout");
  const o = oorzaakVan(p, model);
  return `${t("optimalisatie.zoek.voldoetNiet")}${o ? `: ${toon(o)} ${getalTekst(p.getallen[o], taal, 2)}` : ""}`;
}

/** De laatste stappen: wat er anders was dan de beste op dat moment, en wat eruit kwam. */
function Logboek({ model, punten, stappen, n, gekozen, kies, label, waardeTekst, eenheidVeld, metEenheid, toon }: Deel) {
  const { t, i18n } = useTranslation("werkruimte");
  const [alles, setAlles] = useState(false);
  const doel = model.doelen[0];
  const rijen = [];
  for (let i = n - 1; i >= 0 && rijen.length < (alles ? 200 : 6); i--) {
    const s = stappen[i];
    const p = punten[s.p];
    const voor = i > 0 ? stappen[i - 1].beste : undefined;
    const basis = voor !== undefined ? punten[voor].waarden : i > 0 ? punten[stappen[i - 1].p].waarden : undefined;
    const anders = model.variabelen.filter((v) => !v.gelijk && p.waarden[v.veld] !== undefined && basis?.[v.veld] !== p.waarden[v.veld]);
    const beter = s.beste !== undefined && s.beste !== voor;
    rijen.push(
      <tr key={i} className={`${beter ? "beter" : ""}${s.p === gekozen ? " gekozen" : ""}`} onClick={() => kies(s.p)}>
        <td>{i + 1}</td>
        <td>{t(`optimalisatie.zoek.fase.${s.fase}`)}</td>
        <td className="wijziging">
          {!anders.length ? t("optimalisatie.zoek.gelijkAanBeste") : anders.slice(0, 4).map((v) => {
            const [van, naar] = [basis?.[v.veld], p.waarden[v.veld]];
            return <span key={v.veld}>{label(v.veld)} {van !== undefined && <>{waardeTekst(v.veld, van)} → </>}<b>{waardeTekst(v.veld, naar)}</b> {eenheidVeld(v.veld)}</span>;
          })}
          {anders.length > 4 && <span>+{anders.length - 4}</span>}
        </td>
        <td>{p.geldig ? metEenheid(doel?.uitkomst ?? "", p.getallen[doel?.uitkomst ?? ""]) : "–"}</td>
        <td className={p.geldig ? "goed" : p.reden === "duurder" || p.reden === "zeker" ? "stil" : "fout"}>
          {beter ? t("optimalisatie.zoek.nieuweBeste") : p.geldig ? t("optimalisatie.voldoet") : redenTekst(p, model, t, toon, i18n.language)}
        </td>
      </tr>,
    );
  }
  return (
    <div className="opt-logboek">
      <table className="opt-tabel">
        <thead><tr><th>{t("optimalisatie.zoek.stap")}</th><th>{t("optimalisatie.zoek.bezigMet")}</th><th>{t("optimalisatie.zoek.andersDanBeste")}</th><th>{metEenheid(doel?.uitkomst ?? "", undefined)}</th><th>{t("optimalisatie.status")}</th></tr></thead>
        <tbody>{rijen}</tbody>
      </table>
      {n > 6 && <button className="opt-link" onClick={() => setAlles(!alles)}>{t(alles ? "optimalisatie.zoek.minderStappen" : "optimalisatie.zoek.meerStappen")}</button>}
    </div>
  );
}

