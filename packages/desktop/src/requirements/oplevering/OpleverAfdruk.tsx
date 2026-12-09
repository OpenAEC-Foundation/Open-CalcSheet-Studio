/**
 * Een opleverdossier op papier: de stand, de aandachtspunten, het overzicht per bouwdeel en
 * per bouwdeel de stukken met status, uitslag en bewijs. Stukken die niet nodig zijn, staan
 * er niet op; stukken waarvan dat nog niet beslist is, wel.
 */
import type { ReactElement } from "react";
import type { Exemplaar } from "../../store/projectStore";
import { useProjectStore } from "../../store/projectStore";
import type { Maten } from "../../components/calc/paginering";
import { PLANSTATUS_TEKST } from "../plan/PlanEditor";
import { ONTVANGER_TEKST, SOORT_TEKST, STUKSTATUS_TEKST, UITSLAG_TEKST, useDossierOverzicht } from "./OpleverEditor";
import "../oppervlakte/OppervlakteEditor.css";
import "../plan/PlanAfdruk.css";

export function OpleverPapier({ ex }: { ex: Exemplaar; maten: Maten }) {
  const doc = ex.oplevering;
  const o = useDossierOverzicht(doc);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  if (!doc) return <p className="print-pdf-melding">Dit blad bevat geen opleverdossier.</p>;
  if (!o) return <p className="print-pdf-melding" data-afdruk-laadt="">Het opleverdossier wordt opgebouwd…</p>;
  const vast = doc.status === "definitief" || doc.status === "ingediend";
  const t = o.telling;
  const blokken: ReactElement[] = [];
  blokken.push(
    <div key="status" className={`plan-papier-status${vast ? "" : " concept"}`}>
      Status: {PLANSTATUS_TEKST[doc.status]}{!vast && " · concept, niet vastgesteld"}
      {doc.opleverdatum && ` · oplevering ${new Date(doc.opleverdatum).toLocaleDateString("nl-NL")}`}
      {` · ${t.gecontroleerd} van ${t.stukken} stukken gecontroleerd`}
    </div>,
  );
  const aandacht = o.meldingen.filter((m) => m.niveau !== "info");
  if (aandacht.length > 0 || t.onbekend > 0) {
    blokken.push(
      <div key="open" className="plan-papier-open">
        <strong>Aandachtspunten</strong>
        {aandacht.map((m, i) => <p key={i}>{m.tekst}</p>)}
        {t.onbekend > 0 && <p>Van {t.onbekend} stukken is nog niet beslist of ze nodig zijn.</p>}
      </div>,
    );
  }
  blokken.push(<h3 key="k-overzicht" className="plan-papier-kop">Overzicht</h3>);
  blokken.push(
    <table key="t-overzicht" className="plan-papier-risico">
      <thead><tr><th>Bouwdeel</th><th>Stukken</th><th>Gecontroleerd</th><th>Ontbreekt</th></tr></thead>
      <tbody>
        {o.perBouwdeel.map((b) => <tr key={b.id}><td>{b.titel}</td><td>{b.stukken}</td><td>{b.gecontroleerd}</td><td>{b.ontbreekt}</td></tr>)}
        <tr><td><strong>Totaal</strong></td><td><strong>{t.stukken}</strong></td><td><strong>{t.gecontroleerd}</strong></td><td><strong>{t.ontbreekt}</strong></td></tr>
      </tbody>
    </table>,
  );
  const bladNaam = (id: string | null | undefined) => (id ? exemplaren.find((e) => e.id === id)?.naam : undefined);
  for (const b of doc.bouwdelen) {
    const stukken = doc.stukken.filter((s) => s.bouwdeel === b.id && s.toepassing !== "nee");
    if (stukken.length === 0) continue;
    blokken.push(<h3 key={`k-${b.id}`} className="plan-papier-kop">{b.titel}</h3>);
    blokken.push(
      <table key={`t-${b.id}`} className="plan-papier-risico">
        <thead><tr><th>Stuk</th><th>Soort</th><th>Voor</th><th>Status</th><th>Uitslag</th><th>Bewijs</th></tr></thead>
        <tbody>
          {stukken.map((s) => (
            <tr key={s.id}>
              <td>
                {s.titel}{s.verplicht && " *"}
                {s.toepassing === "onbekend" && <><br /><em>nog te beslissen of dit nodig is</em></>}
                {s.opmerking && <><br /><em>{s.opmerking}</em></>}
              </td>
              <td>{SOORT_TEKST[s.soort]}</td>
              <td>{s.voor.map((v) => ONTVANGER_TEKST[v]).join(", ")}</td>
              <td>{STUKSTATUS_TEKST[s.status]}{s.datum && <><br />{new Date(s.datum).toLocaleDateString("nl-NL")}</>}</td>
              <td>{s.uitslag ? UITSLAG_TEKST[s.uitslag] : "—"}</td>
              <td>{s.bewijs.map((x) => bladNaam(x.blad) || x.verwijzing || x.naam).join("; ") || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
  }
  blokken.push(<p key="voet" className="plan-papier-nvt">* verplicht stuk. {o.meldingen.filter((m) => m.niveau === "info").map((m) => m.tekst).join(" ")}</p>);
  return <>{blokken}</>;
}
