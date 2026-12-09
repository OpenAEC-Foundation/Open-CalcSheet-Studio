/**
 * Een oppervlakteberekening op papier: status, totalen per bouwlaag en per object,
 * de ruimtestaat per bouwlaag met de oppervlaktetekening, en de aandachtspunten.
 */
import type { ReactElement } from "react";
import type { Exemplaar } from "../../store/projectStore";
import type { Maten } from "../../components/calc/paginering";
import { PLANSTATUS_TEKST } from "../plan/PlanEditor";
import { GroepTabel, m2, useOppervlakte } from "./OppervlakteEditor";
import Oppervlaktetekening, { CATEGORIE_TEKST } from "./Oppervlaktetekening";
import "./OppervlakteEditor.css";
import "../plan/PlanAfdruk.css";

export function OppervlaktePapier({ ex, maten }: { ex: Exemplaar; maten: Maten }) {
  const doc = ex.oppervlakte;
  const u = useOppervlakte(doc);
  if (!doc) return <p className="print-pdf-melding">Dit blad bevat geen oppervlakteberekening.</p>;
  if (!u) return <p className="print-pdf-melding" data-afdruk-laadt="">De oppervlakteberekening wordt opgebouwd…</p>;
  const definitief = doc.status === "definitief" || doc.status === "ingediend";
  const blokken: ReactElement[] = [];
  blokken.push(
    <div key="status" className={`plan-papier-status${definitief ? "" : " concept"}`}>
      Status: {PLANSTATUS_TEKST[doc.status]}{!definitief && " · concept, niet vastgesteld"}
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
  blokken.push(<h3 key="k-laag" className="plan-papier-kop">Oppervlakten per bouwlaag</h3>);
  blokken.push(<div key="t-laag" className="opp-papier"><GroepTabel groepen={u.perBouwlaag} totaal={u.totaal} /></div>);
  if (u.perObject.length > 0) {
    blokken.push(<h3 key="k-obj" className="plan-papier-kop">Oppervlakten per verblijfsobject</h3>);
    blokken.push(<div key="t-obj" className="opp-papier"><GroepTabel groepen={u.perObject} bag /></div>);
  }
  const perRuimte = new Map(u.ruimten.map((r) => [r.id, r]));
  for (const laag of u.perBouwlaag) {
    const ruimten = doc.ruimten.filter((r) => r.bouwlaag === laag.naam && !r.vervallen);
    if (ruimten.length === 0) continue;
    blokken.push(<h3 key={`k-${laag.naam}`} className="plan-papier-kop">Ruimtestaat {laag.naam || "zonder bouwlaag"}</h3>);
    if (ruimten.some((r) => r.vlak?.length)) {
      blokken.push(
        <div key={`tek-${laag.naam}`} className="plan-papier-tekening">
          <Oppervlaktetekening ruimten={ruimten} breedte={maten.inhoud.breedte} hoogte={Math.min(maten.inhoud.breedte * 0.6, maten.inhoud.hoogte * 0.5)} papier />
        </div>,
      );
    }
    blokken.push(
      <table key={`t-${laag.naam}`} className="plan-papier-risico">
        <thead><tr><th>Ruimte</th><th>Categorie</th><th>Functie</th><th>Object</th><th>Oppervlakte</th><th>GO</th><th>Opmerking</th></tr></thead>
        <tbody>
          {ruimten.map((r) => (
            <tr key={r.id}>
              <td>{r.naam}</td>
              <td>{CATEGORIE_TEKST[r.categorie]}</td>
              <td>{r.functie}</td>
              <td>{r.object}</td>
              <td>{m2(r.oppervlakteM2)} m²</td>
              <td>{m2(perRuimte.get(r.id)?.goM2 ?? 0)} m²</td>
              <td>{perRuimte.get(r.id)?.uitgesloten ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
  }
  blokken.push(<p key="bron" className="plan-papier-nvt">{u.bron} {u.meldingen.filter((m) => m.niveau === "info").map((m) => m.tekst).join(" ")}</p>);
  return <>{blokken}</>;
}
