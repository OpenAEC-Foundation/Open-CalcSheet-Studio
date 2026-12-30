/**
 * Een bestek op papier: de stand, een inhoud met de hoofdstukken, per hoofdstuk de genummerde
 * paragrafen met hun tekst, en de staat van hoeveelheden uit het model. Paragrafen die nog
 * beoordeeld moeten worden, staan onder de aandachtspunten.
 */
import { useMemo, type ReactElement } from "react";
import type { Exemplaar } from "../../store/projectStore";
import type { Maten } from "../../components/calc/paginering";
import { kernApi, useKern } from "../kern";
import { PLANSTATUS_TEKST, usePlanContext } from "../plan/PlanEditor";
import { PlanPapier } from "../plan/PlanAfdruk";
import { maat, useBestekStaat, vulGegevens } from "./BestekEditor";
import { inleidingBlokken } from "../rapport/InleidingBlokken";
import { useModelBlokken } from "../model/ModelBeelden";
import "../plan/PlanAfdruk.css";

/** Het papier van een planblad: een bestek krijgt zijn eigen opmaak, de andere plannen de gewone. */
export function PlanOfBestekPapier(props: { ex: Exemplaar; maten: Maten }) {
  return props.ex.plan?.bibliotheek === "bestek" ? <BestekPapier {...props} /> : <PlanPapier {...props} />;
}

export function BestekPapier({ ex }: { ex: Exemplaar; maten: Maten }) {
  const klaar = useKern((s) => s.klaar);
  const ctx = usePlanContext();
  const plan = ex.plan;
  const modelBlokken = useModelBlokken(["voor", "achter"]);
  const staat = useBestekStaat(plan);
  const indeling = useMemo(() => (klaar && plan ? kernApi.bestekIndeling(plan) : null), [klaar, plan]);
  const teksten = useMemo(() => (klaar && plan ? new Map(kernApi.teksten(plan, ctx).map((t) => [t.id, t.tekst])) : null), [klaar, plan, ctx]);
  if (!plan) return <p className="print-pdf-melding">Dit blad bevat geen bestek.</p>;
  if (!indeling || !teksten || !staat) return <p className="print-pdf-melding" data-afdruk-laadt="">Het bestek wordt opgebouwd…</p>;

  const vast = plan.status === "definitief" || plan.status === "ingediend";
  const open = plan.componenten.filter((c) => c.toepassing === "onbekend");
  const blokken: ReactElement[] = [];
  blokken.push(
    <div key="status" className={`plan-papier-status${vast ? "" : " concept"}`}>
      Status: {PLANSTATUS_TEKST[plan.status]}{!vast && " · concept, niet vastgesteld"}
      {plan.revisies.length > 0 && ` · revisie ${plan.revisies[plan.revisies.length - 1].versie}`}
    </div>,
  );
  if (open.length > 0) {
    blokken.push(
      <div key="open" className="plan-papier-open">
        <strong>Aandachtspunten</strong>
        <p>Nog te beoordelen of ze van toepassing zijn: {open.map((c) => c.titel).join(", ")}.</p>
      </div>,
    );
  }
  const gevuld = indeling.hoofdstukken.filter((h) => h.paragrafen > 0);
  blokken.push(<h3 key="k-inhoud" className="plan-papier-kop alleen-los">Inhoud</h3>);
  blokken.push(
    <table key="t-inhoud" className="plan-papier-risico alleen-los">
      <tbody>{gevuld.map((h) => <tr key={h.sectie}><td>{h.nummer}</td><td>{h.titel}</td><td>{h.paragrafen} paragrafen</td></tr>)}</tbody>
    </table>,
  );
  blokken.push(...inleidingBlokken("bestek", ctx.gegevens), ...modelBlokken);
  for (const h of gevuld) {
    const sectie = plan.secties.find((s) => s.id === h.sectie);
    blokken.push(<h3 key={`k-${h.sectie}`} className="plan-papier-kop">{h.nummer} {h.titel}</h3>);
    if (sectie?.inleiding) blokken.push(<p key={`i-${h.sectie}`} className="plan-papier-nvt">{vulGegevens(sectie.inleiding, ctx.gegevens)}</p>);
    for (const p of indeling.paragrafen.filter((x) => x.sectie === h.sectie)) {
      const regels = (teksten.get(p.component) ?? "").split("\n").map((r) => r.trim()).filter(Boolean);
      blokken.push(
        <div key={p.component} className="bestek-papier-paragraaf">
          <h4>{p.nummer} {p.titel}</h4>
          {regels.map((r, i) => {
            const [kop, ...rest] = r.split(": ");
            return rest.length && kop.length <= 24 && !kop.includes(" ") ? <p key={i}><strong>{kop}:</strong> {rest.join(": ")}</p> : <p key={i}>{r}</p>;
          })}
        </div>,
      );
    }
  }
  if (staat.posten.length > 0) {
    blokken.push(<h3 key="k-staat" className="plan-papier-kop">Staat van hoeveelheden</h3>);
    blokken.push(
      <table key="t-staat" className="plan-papier-risico">
        <thead><tr><th>Nr</th><th>Paragraaf</th><th>IFC-klasse</th><th>Aantal</th><th>Lengte</th><th>Oppervlakte</th><th>Volume</th></tr></thead>
        <tbody>
          {staat.posten.map((p) => (
            <tr key={`${p.component}-${p.klasse}`}>
              <td>{p.nummer}</td><td>{p.titel}</td><td>{p.klasse}</td><td>{p.aantal}</td><td>{maat(p.lengteM, "m")}</td><td>{maat(p.oppervlakteM2, "m²")}</td><td>{maat(p.volumeM3, "m³")}</td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
    blokken.push(<p key="staat-voet" className="plan-papier-nvt">Hoeveelheden uit het IFC-model; maten alleen waar het model ze meegeeft. {staat.meldingen.filter((m) => m.niveau !== "info").map((m) => m.tekst).join(" ")}</p>);
  }
  return <>{blokken}</>;
}
