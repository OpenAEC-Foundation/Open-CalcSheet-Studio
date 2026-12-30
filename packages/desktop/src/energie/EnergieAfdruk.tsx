/**
 * Een energieblad op papier: projectgegevens, BENG 1, 2 en 3 met grenswaarde en oordeel,
 * TOjuli, het energielabel, de energieverdeling en de maandwaarden. De inhoud volgt het
 * rapportscherm van het blad (components/ReportView), in de opmaak van het projectrapport
 * (plan-papier-*). De teksten staan in de taal van de uitdraai.
 */
import { useMemo, type ReactElement } from "react";
import type { IBENGResultMonthly, IProject } from "@openaec/energie";
import type { Exemplaar } from "../store/projectStore";
import type { Maten } from "../components/calc/paginering";
import { berekenEnergie, energieLabel } from "../store/energieBlad";
import { useI18n } from "./i18n/i18n";
import { toJuliReasonKey } from "./i18n/toJuliReason";
import { useModelBlokken } from "../requirements/model/ModelBeelden";
import "../requirements/plan/PlanAfdruk.css";
import "./energie.css";

/** De kleur van een labelklasse op papier: vast, los van het thema. */
const LABELKLEUR: Record<string, string> = {
  "A+++++": "#004D2A", "A++++": "#006837", "A+++": "#1a9641", "A++": "#66bd63", "A+": "#a6d96a",
  A: "#d9ef8b", B: "#fee08b", C: "#fdae61", D: "#f46d43", E: "#d73027", F: "#a50026", G: "#67001f",
};
const LICHT_LABEL = new Set(["A+", "A", "B", "C"]);

/** De posten van de energieverdeling, met hun kleur op papier. */
const POSTEN: { sleutel: keyof IBENGResultMonthly["breakdown"]; tekst: string; kleur: string }[] = [
  { sleutel: "heatingEnergy", tekst: "results.heatingEnergy", kleur: "#EF4444" },
  { sleutel: "coolingEnergy", tekst: "results.coolingEnergy", kleur: "#3B82F6" },
  { sleutel: "hotWaterEnergy", tekst: "results.hotWaterEnergy", kleur: "#06B6D4" },
  { sleutel: "ventilationEnergy", tekst: "results.ventilationEnergy", kleur: "#8B5CF6" },
  { sleutel: "lightingEnergy", tekst: "results.lightingEnergy", kleur: "#F59E0B" },
  { sleutel: "auxiliaryEnergy", tekst: "results.auxiliaryEnergy", kleur: "#A855F7" },
];

const MAANDEN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function getal(x: number, d = 1): string {
  return Number.isFinite(x) ? x.toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";
}

export function EnergiePapier({ ex }: { ex: Exemplaar; maten: Maten }) {
  const { t } = useI18n();
  const modelBlokken = useModelBlokken(["voor"]);
  const project: IProject | undefined = ex.energie;
  const uitkomst = useMemo(() => (project ? berekenEnergie(project) : null), [project]);
  if (!project) return <p className="print-pdf-melding">{t("blad.geenModel")}</p>;
  const label = energieLabel(project, uitkomst);
  const blokken: ReactElement[] = [];
  const ag = project.zones.reduce((s, z) => s + (z.floorArea || 0), 0);

  blokken.push(<h3 key="k-project" className="plan-papier-kop">{t("report.projectInfo")}</h3>);
  blokken.push(
    <table key="t-project" className="plan-papier-risico">
      <tbody>
        <tr><th>{t("dialog.projectInfo.name")}</th><td>{project.name || ex.naam}</td></tr>
        {project.description && <tr><th>{t("dialog.projectInfo.description")}</th><td>{project.description}</td></tr>}
        <tr><th>{t("dialog.projectInfo.function")}</th><td>{t(`function.${project.buildingFunction}`)}</td></tr>
        <tr><th>{t("dialog.projectInfo.address")}</th><td>{[project.address, project.city].filter(Boolean).join(", ") || "—"}</td></tr>
        <tr><th>{t("afdruk.zones")}</th><td>{project.zones.length} · A<sub>g</sub> {getal(ag, 2)} m²</td></tr>
        {uitkomst && <tr><th>{t("results.formFactor")}</th><td>{getal(uitkomst.formFactor, 2)}</td></tr>}
      </tbody>
    </table>,
  );

  blokken.push(...modelBlokken);
  if (!uitkomst) {
    blokken.push(<p key="geen" className="plan-papier-open">{t("afdruk.geenUitkomst")}</p>);
    return <>{blokken}</>;
  }

  const eis = uitkomst.bengApplicable;
  const oordeel = (voldoet: boolean) => (!eis ? t("results.noRequirement") : voldoet ? t("results.pass") : t("results.fail"));
  const alles = uitkomst.beng1Pass && uitkomst.beng2Pass && uitkomst.beng3Pass;
  blokken.push(
    <div key="status" className={`plan-papier-status${eis && !alles ? " concept" : ""}`}>
      {!eis ? t("afdruk.geenEis") : alles ? t("afdruk.voldoet") : t("afdruk.voldoetNiet")} · {t("blad.methode")}
    </div>,
  );

  const toJuli = uitkomst.toJuli;
  const reden = toJuliReasonKey(project);
  blokken.push(<h3 key="k-beng" className="plan-papier-kop">{t("report.bengResults")}</h3>);
  blokken.push(
    <table key="t-beng" className="plan-papier-risico">
      <thead><tr><th>{t("afdruk.indicator")}</th><th>{t("report.value")}</th><th>{t("results.limit")}</th><th>{t("afdruk.oordeel")}</th></tr></thead>
      <tbody>
        <tr><td>{t("results.beng1.title")} — {t("results.beng1.subtitle")}</td><td>{getal(uitkomst.beng1)} {t("results.beng1.unit")}</td><td>{eis ? `≤ ${getal(uitkomst.beng1Limit)}` : "—"}</td><td>{oordeel(uitkomst.beng1Pass)}</td></tr>
        <tr><td>{t("results.beng2.title")} — {t("results.beng2.subtitle")}</td><td>{getal(uitkomst.beng2)} {t("results.beng2.unit")}</td><td>{eis ? `≤ ${getal(uitkomst.beng2Limit)}` : "—"}</td><td>{oordeel(uitkomst.beng2Pass)}</td></tr>
        <tr><td>{t("results.beng3.title")} — {t("results.beng3.subtitle")}</td><td>{getal(uitkomst.beng3)} {t("results.beng3.unit")}</td><td>{eis ? `≥ ${getal(uitkomst.beng3Limit)} %` : "—"}</td><td>{oordeel(uitkomst.beng3Pass)}</td></tr>
        <tr>
          <td>{t("results.toJuli")}</td>
          <td>{getal(toJuli.value, 2)} {t("results.toJuliUnit")}</td>
          <td>{toJuli.applicable ? `≤ ${getal(toJuli.limit, 2)}` : "—"}</td>
          <td>{!toJuli.applicable ? `${t("results.notApplicable")}${reden ? `: ${t(reden)}` : ""}` : toJuli.pass ? t("results.pass") : t("results.fail")}</td>
        </tr>
        <tr>
          <td>{t("afdruk.label")}</td>
          <td colSpan={3}>
            {label ? (
              <span className="energie-papier-label" style={{ background: LABELKLEUR[label.label] ?? "#888", color: LICHT_LABEL.has(label.label) ? "#222" : "#fff" }}>{label.label}</span>
            ) : t("afdruk.geenLabel")}
          </td>
        </tr>
      </tbody>
    </table>,
  );

  const b = uitkomst.breakdown;
  const totaal = POSTEN.reduce((s, p) => s + Math.max(0, b[p.sleutel] as number), 0);
  blokken.push(<h3 key="k-verdeling" className="plan-papier-kop">{t("afdruk.verdeling")}</h3>);
  if (totaal > 0) {
    blokken.push(
      <div key="balk" className="energie-papier-balk">
        {POSTEN.map((p) => <span key={p.sleutel} style={{ width: `${(Math.max(0, b[p.sleutel] as number) / totaal) * 100}%`, background: p.kleur }} />)}
      </div>,
    );
  }
  blokken.push(
    <table key="t-verdeling" className="plan-papier-risico">
      <thead><tr><th>{t("afdruk.post")}</th><th>{t("afdruk.perJaar")}</th><th>{t("afdruk.perM2")}</th><th>{t("afdruk.aandeel")}</th></tr></thead>
      <tbody>
        {POSTEN.map((p) => {
          const w = b[p.sleutel] as number;
          return (
            <tr key={p.sleutel}>
              <td><i style={{ display: "inline-block", width: "3mm", height: "3mm", background: p.kleur, marginRight: "2mm" }} />{t(p.tekst)}</td>
              <td>{getal(w, 0)} kWh</td>
              <td>{uitkomst.totalFloorArea > 0 ? getal(w / uitkomst.totalFloorArea) : "—"} kWh/m²</td>
              <td>{totaal > 0 ? getal((Math.max(0, w) / totaal) * 100, 0) : "—"} %</td>
            </tr>
          );
        })}
        <tr><td>{t("results.pvProduction")}</td><td>{getal(b.pvProduction, 0)} kWh</td><td>{uitkomst.totalFloorArea > 0 ? getal(b.pvProduction / uitkomst.totalFloorArea) : "—"} kWh/m²</td><td /></tr>
        <tr><td>{t("afdruk.primair")}</td><td>{getal(b.totalPrimaryEnergy, 0)} kWh</td><td>{getal(uitkomst.beng2)} kWh/m²</td><td /></tr>
      </tbody>
    </table>,
  );

  blokken.push(<h3 key="k-maand" className="plan-papier-kop">{t("report.monthlyOverview")}</h3>);
  blokken.push(
    <table key="t-maand" className="plan-papier-risico">
      <thead>
        <tr>
          <th>{t("preview.month")}</th>
          <th>{t("results.heatingDemand")}</th>
          <th>{t("results.coolingDemand")}</th>
          <th>{t("results.transmissionLoss")}</th>
          <th>{t("afdruk.ventilatieverlies")}</th>
          <th>{t("results.solarGain")}</th>
          <th>{t("afdruk.internWinst")}</th>
          <th>{t("afdruk.pv")}</th>
        </tr>
      </thead>
      <tbody>
        {uitkomst.monthly.map((m, i) => (
          <tr key={i}>
            <td>{t(`month.${MAANDEN[i]}`)}</td>
            <td>{getal(m.heatingDemand, 0)}</td>
            <td>{getal(m.coolingDemand, 0)}</td>
            <td>{getal(m.transmissionLoss, 0)}</td>
            <td>{getal(m.ventilationLoss + m.infiltrationLoss, 0)}</td>
            <td>{getal(m.solarGain, 0)}</td>
            <td>{getal(m.internalGain, 0)}</td>
            <td>{getal(uitkomst.monthlyPVProduction[i] ?? 0, 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>,
  );
  blokken.push(<p key="eenheid" className="plan-papier-nvt">{t("afdruk.eenheidMaand")} {t("afdruk.beperking")}</p>);
  return <>{blokken}</>;
}
