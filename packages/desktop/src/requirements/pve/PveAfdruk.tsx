/**
 * Een programma van eisen op papier: status, de ruimtestaat met het gevraagde per
 * ruimtesoort, de kwaliteitseisen, de toetsing aan het ontwerp en de algemene eisen.
 */
import type { ReactElement } from "react";
import type { Exemplaar } from "../../store/projectStore";
import type { Maten } from "../../components/calc/paginering";
import { PLANSTATUS_TEKST } from "../plan/PlanEditor";
import { DEEL_TEKST, OORDEEL_TEKST, OordeelLabel, TOETSMOMENT_TEKST, bereikTekst, usePveToets } from "./PveEditor";
import "../oppervlakte/OppervlakteEditor.css";
import "./PveEditor.css";
import "../plan/PlanAfdruk.css";

export function PvePapier({ ex }: { ex: Exemplaar; maten: Maten }) {
  const doc = ex.pve;
  const u = usePveToets(doc);
  if (!doc) return <p className="print-pdf-melding">Dit blad bevat geen programma van eisen.</p>;
  if (!u) return <p className="print-pdf-melding" data-afdruk-laadt="">Het programma van eisen wordt opgebouwd…</p>;
  const vast = doc.status === "definitief" || doc.status === "ingediend";
  const blokken: ReactElement[] = [];
  blokken.push(
    <div key="status" className={`plan-papier-status${vast ? "" : " concept"}`}>
      Status: {PLANSTATUS_TEKST[doc.status]}{!vast && " · concept, niet vastgesteld"}
      {doc.margePct > 0 && ` · marge op oppervlakten ${doc.margePct}%`}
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

  const perEis = new Map(u.eisen.map((t) => [t.id, t]));
  blokken.push(<h3 key="k-staat" className="plan-papier-kop">Ruimtestaat</h3>);
  blokken.push(
    <table key="t-staat" className="plan-papier-risico">
      <thead><tr><th>Ruimtesoort</th><th>Aantal</th><th>Per ruimte</th><th>Samen</th><th>Vrije hoogte</th><th>Ontwerp</th><th>Oordeel</th></tr></thead>
      <tbody>
        {doc.eisen.map((e) => {
          const t = perEis.get(e.id);
          return (
            <tr key={e.id}>
              <td><strong>{e.naam}</strong>{e.omschrijving && <><br />{e.omschrijving}</>}</td>
              <td>{bereikTekst(e.aantal)}</td>
              <td>{bereikTekst(e.oppervlakte, "m²")}</td>
              <td>{bereikTekst(e.totaal, "m²")}</td>
              <td>{e.hoogteMinM ? `≥ ${e.hoogteMinM.toLocaleString("nl-NL")} m` : "—"}</td>
              <td>{u.ontwerp && t ? `${t.aantal} × · ${t.totaalM2.toLocaleString("nl-NL")} m²` : "—"}</td>
              <td>{t ? OORDEEL_TEKST[t.oordeel] : "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>,
  );

  const metKwaliteit = doc.eisen.filter((e) => e.kwaliteit.length > 0);
  if (metKwaliteit.length > 0) {
    blokken.push(<h3 key="k-kwal" className="plan-papier-kop">Kwaliteitseisen per ruimtesoort</h3>);
    blokken.push(
      <table key="t-kwal" className="plan-papier-risico">
        <thead><tr><th>Ruimtesoort</th><th>Thema</th><th>Eis</th><th>Toetsen bij</th><th>Oordeel</th></tr></thead>
        <tbody>
          {metKwaliteit.flatMap((e) => e.kwaliteit.map((k, i) => (
            <tr key={k.id}>
              <td>{i === 0 ? e.naam : ""}</td>
              <td>{k.thema}</td>
              <td>{k.tekst}{k.toelichting && <><br /><em>{k.toelichting}</em></>}</td>
              <td>{TOETSMOMENT_TEKST[k.toetsing]}</td>
              <td>{OORDEEL_TEKST[k.oordeel]}</td>
            </tr>
          )))}
        </tbody>
      </table>,
    );
  }

  if (u.ontwerp) {
    blokken.push(<h3 key="k-toets" className="plan-papier-kop">Toetsing aan het ontwerp</h3>);
    blokken.push(
      <table key="t-toets" className="plan-papier-risico">
        <thead><tr><th>Ruimtesoort</th><th>Eis</th><th>Gevraagd</th><th>Ontwerp</th><th>Oordeel</th><th>Toelichting</th></tr></thead>
        <tbody>
          {u.eisen.flatMap((t) => t.delen.filter((d) => d.soort !== "kwaliteit").map((d, i) => (
            <tr key={`${t.id}-${d.soort}`}>
              <td>{i === 0 ? t.naam : ""}</td>
              <td>{DEEL_TEKST[d.soort] ?? d.soort}</td>
              <td>{d.gevraagd}</td>
              <td>{d.gevonden}</td>
              <td><OordeelLabel o={d.oordeel} /></td>
              <td>{d.toelichting}</td>
            </tr>
          )))}
        </tbody>
      </table>,
    );
    if (u.nietIngedeeld.length > 0) {
      blokken.push(
        <p key="los" className="plan-papier-nvt">
          Niet in het programma: {u.nietIngedeeld.map((r) => `${r.naam} (${r.oppervlakteM2.toLocaleString("nl-NL")} m²)`).join(", ")}.
        </p>,
      );
    }
  }

  if (doc.algemeen.length > 0) {
    blokken.push(<h3 key="k-alg" className="plan-papier-kop">Algemene eisen</h3>);
    blokken.push(
      <table key="t-alg" className="plan-papier-risico">
        <thead><tr><th>Thema</th><th>Eis</th><th>Toetsen bij</th><th>Oordeel</th></tr></thead>
        <tbody>
          {doc.algemeen.map((a) => (
            <tr key={a.id}>
              <td>{a.thema}</td>
              <td>{a.tekst}{a.toelichting && <><br /><em>{a.toelichting}</em></>}</td>
              <td>{TOETSMOMENT_TEKST[a.toetsing]}</td>
              <td>{OORDEEL_TEKST[a.oordeel]}</td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
  }
  blokken.push(<p key="info" className="plan-papier-nvt">{u.meldingen.filter((m) => m.niveau === "info").map((m) => m.tekst).join(" ")}</p>);
  return <>{blokken}</>;
}
