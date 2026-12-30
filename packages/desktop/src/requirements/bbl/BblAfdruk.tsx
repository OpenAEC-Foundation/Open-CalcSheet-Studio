/**
 * Een Bbl-toets op ruimten op papier: status en normpakket, per gebruiksfunctie de delen
 * en het daglicht per verblijfsgebied, en per ruimte de opgegeven gegevens met de delen.
 */
import type { ReactElement } from "react";
import type { Exemplaar } from "../../store/projectStore";
import type { Maten } from "../../components/calc/paginering";
import { PLANSTATUS_TEKST, usePlanContext } from "../plan/PlanEditor";
import { OORDEEL_TEKST, OordeelLabel } from "../pve/PveEditor";
import { datumKort, deelNaam, useBblToets } from "./BblEditor";
import "../oppervlakte/OppervlakteEditor.css";
import "../pve/PveEditor.css";
import { inleidingBlokken } from "../rapport/InleidingBlokken";
import { useModelBlokken } from "../model/ModelBeelden";
import "../plan/PlanAfdruk.css";

const fmt = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toLocaleString("nl-NL", { maximumFractionDigits: d }));

export function BblPapier({ ex }: { ex: Exemplaar; maten: Maten }) {
  const doc = ex.bbl;
  const u = useBblToets(doc);
  const ctx = usePlanContext();
  const modelBlokken = useModelBlokken(["voor", "plattegrond"]);
  if (!doc) return <p className="print-pdf-melding">Dit blad bevat geen Bbl-toets.</p>;
  if (!u) return <p className="print-pdf-melding" data-afdruk-laadt="">De Bbl-toets wordt opgebouwd…</p>;
  const vast = doc.status === "definitief" || doc.status === "ingediend";
  const blokken: ReactElement[] = [];
  blokken.push(
    <div key="status" className={`plan-papier-status${vast ? "" : " concept"}`}>
      Status: {PLANSTATUS_TEKST[doc.status]}{!vast && " · concept, niet vastgesteld"} · {u.bron}
      {doc.model && <> · gegenereerd uit {doc.model.bestandsnaam} ({datumKort(doc.model.op)})</>}
    </div>,
  );
  const aandacht = u.meldingen.filter((m) => m.niveau !== "info");
  if (aandacht.length > 0) {
    blokken.push(
      <div key="open" className="plan-papier-open">
        <strong>Aandachtspunten</strong>
        {aandacht.map((m, i) => <p key={i}>{m.tekst}</p>)}
      </div>,
    );
  }

  blokken.push(...inleidingBlokken("bbl", ctx.gegevens), ...modelBlokken);

  if (u.ontwerp) {
    for (const f of u.functies) {
      const k = `${f.object}-${f.functie}`;
      blokken.push(<h3 key={`k-${k}`} className="plan-papier-kop">{f.object} · {f.functie}: {OORDEEL_TEKST[f.oordeel]}</h3>);
      blokken.push(
        <table key={`t-${k}`} className="plan-papier-risico">
          <thead><tr><th>Eis</th><th>Gevraagd</th><th>Ontwerp</th><th>Oordeel</th><th>Toelichting</th></tr></thead>
          <tbody>
            {f.delen.map((d, i) => (
              <tr key={i}><td>{deelNaam(d)}</td><td>{d.gevraagd}</td><td>{d.gevonden}</td><td><OordeelLabel o={d.oordeel} /></td><td>{d.toelichting}</td></tr>
            ))}
            {f.gebieden.map((g) => (
              <tr key={`g-${g.naam}`}>
                <td>Daglicht {g.naam}</td>
                <td>{g.delen.map((d) => d.gevraagd).join("; ")}</td>
                <td>{fmt(g.daglichtM2)} m²</td>
                <td><OordeelLabel o={g.oordeel} /></td>
                <td>{g.delen.map((d) => d.toelichting).filter(Boolean).join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>,
      );
    }

    blokken.push(<h3 key="k-ruimten" className="plan-papier-kop">Toetsing per ruimte</h3>);
    blokken.push(
      <table key="t-ruimten" className="plan-papier-risico">
        <thead><tr><th>Ruimte</th><th>Rol</th><th>Eis</th><th>Gevraagd</th><th>Ontwerp</th><th>Oordeel</th><th>Toelichting</th></tr></thead>
        <tbody>
          {u.ruimten.filter((r) => r.delen.length > 0).flatMap((r) => r.delen.map((d, i) => (
            <tr key={`${r.ruimte}-${i}`}>
              <td>{i === 0 ? <><strong>{r.naam}</strong>{r.bouwlaag && <><br />{r.bouwlaag}</>}</> : ""}</td>
              <td>{i === 0 ? r.rol : ""}</td>
              <td>{deelNaam(d)}</td>
              <td>{d.gevraagd}</td>
              <td>{d.gevonden}</td>
              <td><OordeelLabel o={d.oordeel} /></td>
              <td>{d.toelichting}</td>
            </tr>
          )))}
        </tbody>
      </table>,
    );
    const zonder = u.ruimten.filter((r) => r.delen.length === 0);
    if (zonder.length > 0) blokken.push(<p key="zonder" className="plan-papier-nvt">Zonder eis: {zonder.map((r) => r.naam).join(", ")}.</p>);

    const opmerkingen = doc.ruimten.filter((r) => r.opmerking.trim());
    if (opmerkingen.length > 0) {
      const naam = new Map(u.ruimten.map((r) => [r.ruimte, r.naam]));
      blokken.push(<h3 key="k-opm" className="plan-papier-kop">Opmerkingen</h3>);
      for (const r of opmerkingen) blokken.push(<p key={`o-${r.ruimte}`}><strong>{naam.get(r.ruimte) ?? r.ruimte}:</strong> {r.opmerking}</p>);
    }
  }
  blokken.push(
    <p key="info" className="plan-papier-nvt">
      {u.meldingen.filter((m) => m.niveau === "info").map((m) => m.tekst).join(" ")} Het equivalent daglichtoppervlak is door de gebruiker bepaald volgens NEN 2057.
    </p>,
  );
  return <>{blokken}</>;
}
