/**
 * Een plan op papier: per sectie de onderdelen die van toepassing zijn, bij een
 * risicosectie als risico-inventarisatie, en bij een BLVC-plan de bouwplaatstekening.
 *
 * Wat nog open staat, staat er altijd zichtbaar in: een plan dat niet af is, mag op
 * papier niet af lijken.
 */
import { useMemo, type ReactElement } from "react";
import type { Exemplaar } from "../../store/projectStore";
import { useProjectStore } from "../../store/projectStore";
import type { Maten } from "../../components/calc/paginering";
import { kernApi, useKern } from "../kern";
import { usePlanContext, PLANSTATUS_TEKST } from "./PlanEditor";
import { vulGegevens } from "../bestek/BestekEditor";
import { useBouwplaatsAnalyse } from "../model/ModelPanel";
import Bovenaanzicht from "../model/Bovenaanzicht";
import { inleidingBlokken } from "../rapport/InleidingBlokken";
import { useModelBlokken } from "../model/ModelBeelden";
import "./PlanAfdruk.css";

export function PlanPapier({ ex, maten }: { ex: Exemplaar; maten: Maten }) {
  const klaar = useKern((s) => s.klaar);
  const ctx = usePlanContext();
  const model = useProjectStore((s) => s.bouwmodel);
  const analyse = useBouwplaatsAnalyse(model);
  const plan = ex.plan;
  const modelBlokken = useModelBlokken(["voor", "achter", "boven"]);
  const gegevens = useMemo(() => {
    if (!klaar || !plan) return null;
    return {
      teksten: new Map(kernApi.teksten(plan, ctx).map((t) => [t.id, t.tekst])),
      vragen: kernApi.vragen(plan, ctx),
    };
  }, [klaar, plan, ctx]);

  if (!plan) return <p className="print-pdf-melding">Dit blad bevat geen plan.</p>;
  if (!gegevens) return <p className="print-pdf-melding" data-afdruk-laadt="">Het plan wordt opgebouwd…</p>;

  const ja = plan.componenten.filter((c) => c.toepassing === "ja");
  const onbekend = plan.componenten.filter((c) => c.toepassing === "onbekend");
  const definitief = plan.status === "definitief" || plan.status === "ingediend";
  const blokken: ReactElement[] = [];

  blokken.push(
    <div key="status" className={`plan-papier-status${definitief ? "" : " concept"}`}>
      Status: {PLANSTATUS_TEKST[plan.status]}
      {plan.revisies.length > 0 && ` · revisie ${plan.revisies[plan.revisies.length - 1].versie} van ${plan.revisies[plan.revisies.length - 1].datum}`}
      {!definitief && " · concept, niet vastgesteld"}
    </div>,
  );
  if (onbekend.length > 0 || gegevens.vragen.length > 0) {
    blokken.push(
      <div key="open" className="plan-papier-open">
        <strong>Openstaande punten</strong>
        {onbekend.length > 0 && <p>Nog te beoordelen: {onbekend.map((c) => c.titel).join("; ")}.</p>}
        {gegevens.vragen.length > 0 && <p>{gegevens.vragen.length} gegevens ontbreken nog, onder meer: {gegevens.vragen.slice(0, 6).map((v) => v.tekst).join(" ")}</p>}
      </div>,
    );
  }

  if (plan.bibliotheek === "vg" || plan.bibliotheek === "blvc") blokken.push(...inleidingBlokken(plan.bibliotheek, ctx.gegevens));
  blokken.push(...modelBlokken);

  for (const s of plan.secties) {
    const comps = ja.filter((c) => c.sectie === s.id);
    if (comps.length === 0) continue;
    blokken.push(<h3 key={`k-${s.id}`} className="plan-papier-kop">{s.titel}</h3>);
    if (s.inleiding) blokken.push(<p key={`i-${s.id}`} className="plan-papier-inleiding">{vulGegevens(s.inleiding, ctx.gegevens)}</p>);
    if (s.tabel === "risico") {
      blokken.push(
        <table key={`t-${s.id}`} className="plan-papier-risico">
          <thead>
            <tr><th>Risico</th><th>Fase</th><th>Maatregel in het ontwerp</th><th>Restrisico en maatregel uitvoering</th><th>Verantwoordelijk</th></tr>
          </thead>
          <tbody>
            {comps.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.titel}</strong><br />{c.risico?.gevaar}</td>
                <td>{c.risico?.fase}</td>
                <td>{c.risico?.maatregel_ontwerp}</td>
                <td>{gegevens.teksten.get(c.id) || c.risico?.restrisico}</td>
                <td>{c.verantwoordelijke || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    for (const c of comps) {
      blokken.push(
        <div key={c.id} className="plan-papier-comp">
          <strong>{c.titel}</strong>
          {c.status !== "gecontroleerd" && c.status !== "definitief" && <span className="plan-papier-label"> ({c.status})</span>}
          <p>{gegevens.teksten.get(c.id)}</p>
          {c.verantwoordelijke && <p className="plan-papier-wie">Verantwoordelijk: {c.verantwoordelijke}</p>}
        </div>,
      );
    }
  }

  const nvt = plan.componenten.filter((c) => c.toepassing === "nee");
  if (nvt.length > 0) blokken.push(<p key="nvt" className="plan-papier-nvt">Niet van toepassing: {nvt.map((c) => c.titel).join("; ")}.</p>);

  if (plan.bibliotheek === "blvc" && (model.bouwplaats.objecten.length > 0 || (analyse?.contour.length ?? 0) > 2)) {
    const breedte = maten.inhoud.breedte;
    blokken.push(<h3 key="tek-kop" className="plan-papier-kop">Bouwplaatsinrichting</h3>);
    blokken.push(
      <div key="tek" className="plan-papier-tekening">
        <Bovenaanzicht model={model} analyse={analyse} breedte={breedte} hoogte={Math.min(breedte * 0.75, maten.inhoud.hoogte * 0.7)} papier />
      </div>,
    );
    if (analyse && analyse.kranen.length > 0) {
      blokken.push(
        <table key="kranen" className="plan-papier-risico">
          <thead><tr><th>Kraan</th><th>Bereik</th><th>Hijshoogte</th><th>Hijszone</th><th>Hijsgebied</th><th>Valgebied</th></tr></thead>
          <tbody>
            {analyse.kranen.map((k) => {
              const o = model.bouwplaats.objecten.find((x) => x.id === k.id);
              const m = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} m`);
              return <tr key={k.id}><td>{o?.naam}</td><td>{m(k.straalM)}</td><td>{m(k.hijshoogteM)}</td><td>{m(k.hijszoneM)}</td><td>{m(k.hijsgebiedM)}</td><td>{m(k.omhullendeM)}</td></tr>;
            })}
          </tbody>
        </table>,
      );
    }
    if (analyse) blokken.push(<p key="bron" className="plan-papier-nvt">Bouwveiligheidszone {analyse.bvzM?.toLocaleString("nl-NL") ?? "—"} m bij een bouwhoogte van {analyse.bouwhoogteM?.toLocaleString("nl-NL") ?? "—"} m; {analyse.bron}.</p>);
  }
  return <>{blokken}</>;
}
