import { useState } from "react";
import { useTranslation } from "react-i18next";
import { vergelijkPunten, type Dimensie, type OptModel, type OptPunt, type OptUitkomst } from "../../../../rekenen/optimalisatie";
import { getalTekst } from "../grafiek";
import { oorzaakVan } from "./zoekTelling";
import { opbouwSoorten } from "./modelHulp";
import { reeksenPer, type Zoekdeel } from "./reeksen";
import { OpbouwPer, VerloopPer } from "./PerKeuze";
import Teken from "./Teken";

interface Props {
  uitkomst: OptUitkomst;
  module: string | undefined;
  /** Het deel dat nu loopt, met de keuze die gezocht wordt. */
  live?: Zoekdeel & { w: string[] };
  model: OptModel;
  dims: Dimensie[];
  bezig: boolean;
  gekozen: number | undefined;
  kies: (i: number) => void;
  /** Zoekt voor elke keuze van dit veld apart het beste ontwerp. */
  zoekPer: (veld: string) => void;
  label: (naam: string) => string;
  toon: (naam: string) => string;
  waardeTekst: (veld: string, w: string) => string;
  eenheidVeld: (veld: string) => string;
  metEenheid: (naam: string, x: number | undefined) => string;
  afgeleid: (g: Record<string, number>) => { id: string; naam: string; tekst: string; eenheid: string }[];
}

/**
 * De ontwerpen naast elkaar: van elke keuze van één variabele, zoals het paaltype, het beste
 * ontwerp dat gevonden is. Voldoet er geen, dan staat er waar het op stukloopt.
 */
export default function Ontwerpen({ uitkomst, module, live, model, dims, bezig, gekozen, kies, zoekPer, label, toon, waardeTekst, eenheidVeld, metEenheid, afgeleid }: Props) {
  const { t, i18n } = useTranslation("werkruimte");
  const [gekozenVeld, setVeld] = useState("");
  // Een veld met keuzes, en anders een getal met een paar waarden.
  const mogelijk = dims.filter((d) => !d.binnen && d.waarden.length > 1 && d.waarden.length <= 14);
  const keuze = model.variabelen.filter((v) => v.keuzes).map((v) => v.veld);
  const dim = mogelijk.find((d) => d.veld === gekozenVeld) ?? [...mogelijk].sort((a, b) => Number(keuze.includes(b.veld)) - Number(keuze.includes(a.veld)) || b.waarden.length - a.waarden.length)[0];
  if (!dim) return null;
  const doel = model.doelen[0];
  // Een ontwerp dat de niet-lineaire controle niet haalt, komt pas na een ontwerp waarvoor dat niet geldt.
  const gezakt = (p: OptPunt) => Number(p.geldig && p.nagerekend?.voldoet === false);
  const vergelijk = (a: OptPunt, b: OptPunt) => (a.geldig && b.geldig ? gezakt(a) - gezakt(b) : 0) || vergelijkPunten(a, b, doel);
  const rijen = dim.waarden.map((w) => {
    const lijst = uitkomst.punten.map((p, i) => ({ p, i })).filter((x) => x.p.waarden[dim.veld] === w);
    const beste = lijst.reduce<(typeof lijst)[number] | undefined>((b, x) => (!b || vergelijk(x.p, b.p) < 0 ? x : b), undefined);
    return { w, n: lijst.length, beste };
  }).sort((a, b) => (a.beste && b.beste ? vergelijk(a.beste.p, b.beste.p) : a.beste ? -1 : b.beste ? 1 : 0));
  const top = rijen[0]?.beste?.p.geldig ? rijen[0].beste.p.getallen[doel?.uitkomst ?? ""] : NaN;
  const velden = dims.filter((d) => d !== dim && !d.binnen);
  const af = rijen.map((r) => (r.beste ? afgeleid(r.beste.p.getallen) : []));
  const kolommen = [...new Map(af.flat().map((a) => [a.id, a])).values()];
  const reeksen = reeksenPer([live ?? uitkomst], dim.veld, dim.waarden, doel);
  const gekozenW = gekozen !== undefined ? uitkomst.punten[gekozen]?.waarden[dim.veld] : undefined;
  const kiesW = (w: string) => { const b = rijen.find((x) => x.w === w)?.beste; if (b) kies(b.i); };
  const tekst = (w: string) => { const x = `${waardeTekst(dim.veld, w)}${keuze.includes(dim.veld) || !eenheidVeld(dim.veld) ? "" : ` ${eenheidVeld(dim.veld)}`}`; return x.charAt(0).toUpperCase() + x.slice(1); };
  return (
    <section className="opt-kaart opt-ontwerpkaart">
      <div className="opt-kaart-kop">
        <h3>{t("optimalisatie.naastElkaar")}
          <select className="opt-per" value={dim.veld} aria-label={t("optimalisatie.per")} onChange={(e) => setVeld(e.target.value)}>
            {mogelijk.map((d) => <option key={d.veld} value={d.veld}>{t("optimalisatie.per")} {label(d.veld)}</option>)}
          </select>
        </h3>
        <button className="oa-button opt-knop" disabled={bezig || !keuze.includes(dim.veld)} onClick={() => zoekPer(dim.veld)} title={t("optimalisatie.zoekPerUitleg")}><Teken naam="start" /> {t("optimalisatie.zoekPer")}</button>
      </div>
      <div className="opt-tabel-wikkel">
        <table className="opt-tabel opt-ontwerpen">
          <thead>
            <tr>
              <th>{label(dim.veld)}</th>
              <th>{metEenheid(doel?.uitkomst ?? "", undefined)}</th>
              {kolommen.map((k) => <th key={k.id}>{k.naam} <em>{k.eenheid}</em></th>)}
              {velden.map((d) => <th key={d.veld}>{label(d.veld)} <em>{eenheidVeld(d.veld)}</em></th>)}
              <th>UC</th>
              <th>{t("optimalisatie.status")}</th>
            </tr>
          </thead>
          <tbody>
            {rijen.map(({ w, n, beste }, r) => {
              const p = beste?.p;
              const x = p?.geldig ? p.getallen[doel?.uitkomst ?? ""] : undefined;
              const oorzaak = p && !p.geldig ? oorzaakVan(p, model) : undefined;
              return (
                <tr key={w} className={beste && beste.i === gekozen ? "gekozen" : "keus"} onClick={() => beste && kies(beste.i)}>
                  <th>{tekst(w)}</th>
                  <td className={r === 0 && p?.geldig ? "beste" : ""}>
                    {x !== undefined ? <>{metEenheid(doel?.uitkomst ?? "", x)}{r > 0 && Number.isFinite(top) && <small> {x >= top ? "+" : "−"}{getalTekst(Math.abs(((x - top) / Math.abs(top)) * 100), i18n.language, 0)} %</small>}</> : "–"}
                  </td>
                  {kolommen.map((k) => <td key={k.id}>{af[r].find((a) => a.id === k.id)?.tekst ?? "–"}</td>)}
                  {velden.map((d) => <td key={d.veld}>{p?.waarden[d.veld] !== undefined ? waardeTekst(d.veld, p.waarden[d.veld]) : "–"}</td>)}
                  <td>{p?.uc != null && Number.isFinite(p.uc) ? getalTekst(p.uc, i18n.language, 2) : "–"}</td>
                  <td className={p?.geldig ? "goed" : p ? "fout" : ""}>
                    {!n ? t("optimalisatie.nietBekeken") : p!.geldig ? t(p!.nagerekend?.voldoet === false ? "optimalisatie.nareken.alleenLineair" : p!.nagerekend?.voldoet ? "optimalisatie.nareken.ookNa" : "optimalisatie.voldoet") : p!.reden === "duurder" ? t("optimalisatie.zoek.duurder") : p!.reden === "zeker" ? t("optimalisatie.zoek.zeker") : oorzaak ? `${toon(oorzaak)} ${getalTekst(p!.getallen[oorzaak], i18n.language, 2)}` : t("optimalisatie.voldoetNiet")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="opt-uitleg">{t("optimalisatie.naastElkaarUitleg")}</p>
      <div className="opt-per-beelden">
        <VerloopPer reeksen={reeksen} model={model} loopt={live?.w ?? []} gekozen={gekozenW} kies={kiesW} tekst={tekst} metEenheid={metEenheid} />
        <OpbouwPer rijen={rijen.flatMap((x) => (x.beste?.p.geldig ? [{ w: x.w, p: x.beste.p }] : []))} soorten={opbouwSoorten(module)} gekozen={gekozenW} kies={kiesW} tekst={tekst} metEenheid={metEenheid} />
      </div>
    </section>
  );
}
