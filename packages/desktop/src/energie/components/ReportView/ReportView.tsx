import { Fragment } from 'react';
import { useI18n } from '../../i18n/i18n';
import { toJuliReasonKey } from '../../i18n/toJuliReason';
import { windowShadingLabelKeys } from '../../i18n/windowShading';
import { useEnergy } from '../../context/EnergyContext';
import type { IBENGResultMonthly, VentilationControl, VentilationType } from '@openaec/energie';
import { VENTILATION_TYPE_DEFAULTS } from '@openaec/energie';
import { ventilationOperatingTimeFactor } from '@openaec/energie';
import './ReportView.css';

/** i18n keys shared with the ventilation dialog, so one label set is maintained. */
const ventilationTypeLabels: Record<VentilationType, string> = {
  natural: 'dialog.ventilation.typeA',
  type_b: 'dialog.ventilation.typeB',
  type_c: 'dialog.ventilation.typeC',
  type_d: 'dialog.ventilation.typeD',
};

const ventilationControlLabels: Record<VentilationControl, string> = {
  none: 'dialog.ventilation.controlNone',
  time: 'dialog.ventilation.controlTime',
  co2: 'dialog.ventilation.controlCo2',
  zone: 'dialog.ventilation.controlZone',
};

export function ReportView() {
  const { t } = useI18n();
  const { state } = useEnergy();
  const { project, result } = state;

  // Why the TOjuli requirement does not apply, if it does not.
  const toJuliReason = toJuliReasonKey(project);

  // Building functions without a BENG requirement (Bbl art. 4.149: industrial
  // and other) get a neutral cell instead of a pass/fail verdict.
  const bengApplicable = result?.bengApplicable ?? true;

  // Operating-time fraction f_time of the design flow rate, per NTA 8800 §11;
  // it depends on the building function only, so one value covers the project.
  const timeFraction = ventilationOperatingTimeFactor(project.buildingFunction);

  function verdictClass(pass: boolean): string {
    if (!bengApplicable) return 'report-no-requirement';
    return pass ? 'report-pass' : 'report-fail';
  }

  function verdictText(pass: boolean): string {
    if (!bengApplicable) return t('results.noRequirement');
    return pass ? t('results.pass') : t('results.fail');
  }

  return (
    <div className="report-view">
      <div className="report-content">
        <div className="report-header">
          <h1>{t('report.title')}</h1>
          <p className="report-date">{new Date().toLocaleDateString('nl-NL')}</p>
        </div>

        {/* Project info */}
        <div className="report-section">
          <h2>{t('report.projectInfo')}</h2>
          <table className="report-table">
            <tbody>
              <tr><td>{t('dialog.projectInfo.name')}</td><td>{project.name || '-'}</td></tr>
              <tr><td>{t('dialog.projectInfo.function')}</td><td>{t('function.' + project.buildingFunction)}</td></tr>
              <tr><td>{t('dialog.projectInfo.address')}</td><td>{project.address || '-'}</td></tr>
              <tr><td>{t('dialog.projectInfo.city')}</td><td>{project.city || '-'}</td></tr>
              {result && (
                <tr><td>{t('results.formFactor')}</td><td>{result.formFactor.toFixed(2)}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Building envelope */}
        <div className="report-section">
          <h2>{t('report.buildingEnvelope')}</h2>
          {project.zones.map(zone => (
            <div key={zone.id} className="report-subsection">
              <h3>{zone.name} — {zone.floorArea} m², {zone.volume} m³</h3>
              {zone.surfaces.length > 0 && (
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>{t('properties.name')}</th>
                      <th>{t('properties.type')}</th>
                      <th>{t('properties.area')}</th>
                      <th>{t('properties.orientation')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {zone.surfaces.map(s => (
                      <Fragment key={s.id}>
                        <tr>
                          <td>{s.name}</td>
                          <td>{t(`surfaceType.${s.type}`)}</td>
                          <td>{s.area} m²</td>
                          <td>{t(`orientation.${s.orientation}`)}</td>
                        </tr>
                        {/* Windows under the surface they sit in: the shading
                            device drives the summer solar gain, so it belongs
                            in the envelope table next to the area. */}
                        {s.windows.map(w => (
                          <tr key={w.id} className="report-window-row">
                            <td>{w.name}</td>
                            <td>
                              {t('properties.tilt')} {w.tilt}° — {t('report.windowShading')}: {t(windowShadingLabelKeys[w.shading.type])}
                              {w.shading.type !== 'none' &&
                                ` (${t('dialog.window.fcSummer')} ${w.shading.fcSummer} / ${t('dialog.window.fcWinter')} ${w.shading.fcWinter})`}
                            </td>
                            <td>{w.area} m²</td>
                            <td>{t(`orientation.${w.orientation}`)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>

        {/* Installations */}
        <div className="report-section">
          <h2>{t('report.installationSystems')}</h2>
          {project.heatingSystems.length > 0 && (
            <div className="report-subsection">
              <h3>{t('browser.heating')}</h3>
              {project.heatingSystems.map(h => (
                <p key={h.id}>{h.name} — {h.type}, COP: {h.cop}</p>
              ))}
            </div>
          )}
          {project.ventilationSystems.length > 0 && (
            <div className="report-subsection">
              <h3>{t('browser.ventilation')}</h3>
              {project.ventilationSystems.map(v => (
                <p key={v.id}>
                  {v.name} — {t(ventilationTypeLabels[v.type])},{' '}
                  {t('report.ventilationControl')}: {t(ventilationControlLabels[v.control] ?? ventilationControlLabels.none)}
                  {VENTILATION_TYPE_DEFAULTS[v.type].hasHeatRecovery &&
                    `, WTW: ${(v.heatRecoveryEfficiency * 100).toFixed(0)}%`}
                  , SFP: {v.sfp.toFixed(2)}
                </p>
              ))}
              <p>
                {t('report.ventilationTimeFraction')}: {timeFraction.toFixed(2)}
                {result && (
                  <>
                    {' '}| {t('report.ventilationHeatTransfer')}:{' '}
                    {(result.breakdown.ventilationHeatTransfer ?? 0).toFixed(1)} W/K
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        {/* Renewables */}
        <div className="report-section">
          <h2>{t('report.renewableEnergy')}</h2>
          {project.solarPV.map(pv => (
            <p key={pv.id}>{pv.name} — {pv.peakPower} kWp, {t(`orientation.${pv.orientation}`)}, {pv.tilt}°</p>
          ))}
          {project.solarThermal.map(st => (
            <p key={st.id}>{st.name} — {st.collectorArea} m², {st.type}</p>
          ))}
        </div>

        {/* BENG Results */}
        {result && (() => {
          const monthlyResult = 'monthly' in result ? result as IBENGResultMonthly : null;
          const monthKeys = [
            'month.jan', 'month.feb', 'month.mar', 'month.apr',
            'month.may', 'month.jun', 'month.jul', 'month.aug',
            'month.sep', 'month.oct', 'month.nov', 'month.dec',
          ];

          return (
            <>
              <div className="report-section">
                <h2>{t('report.bengResults')}</h2>
                <table className="report-table report-table-results">
                  <thead>
                    <tr>
                      <th>Indicator</th>
                      <th>{t('report.value')}</th>
                      <th>{t('results.limit')}</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{t('results.beng1.title')} — {t('results.beng1.subtitle')}</td>
                      <td>{result.beng1.toFixed(1)} {t('results.beng1.unit')}</td>
                      <td>{result.bengApplicable ? `≤ ${result.beng1Limit}` : '–'}</td>
                      <td className={verdictClass(result.beng1Pass)}>
                        {verdictText(result.beng1Pass)}
                      </td>
                    </tr>
                    <tr>
                      <td>{t('results.beng2.title')} — {t('results.beng2.subtitle')}</td>
                      <td>{result.beng2.toFixed(1)} {t('results.beng2.unit')}</td>
                      <td>{result.bengApplicable ? `≤ ${result.beng2Limit}` : '–'}</td>
                      <td className={verdictClass(result.beng2Pass)}>
                        {verdictText(result.beng2Pass)}
                      </td>
                    </tr>
                    <tr>
                      <td>{t('results.beng3.title')} — {t('results.beng3.subtitle')}</td>
                      <td>{result.beng3.toFixed(1)} {t('results.beng3.unit')}</td>
                      <td>{result.bengApplicable ? `≥ ${result.beng3Limit}%` : '–'}</td>
                      <td className={verdictClass(result.beng3Pass)}>
                        {verdictText(result.beng3Pass)}
                      </td>
                    </tr>
                    {monthlyResult && (
                      <tr>
                        <td>{t('results.toJuli')}</td>
                        <td>{monthlyResult.toJuli.value.toFixed(2)} {t('results.toJuliUnit')}</td>
                        <td>{monthlyResult.toJuli.applicable ? `≤ ${monthlyResult.toJuli.limit.toFixed(2)}` : '–'}</td>
                        <td
                          className={
                            !monthlyResult.toJuli.applicable
                              ? 'report-no-requirement'
                              : monthlyResult.toJuli.pass
                                ? 'report-pass'
                                : 'report-fail'
                          }
                        >
                          {!monthlyResult.toJuli.applicable
                            ? t('results.notApplicable')
                            : monthlyResult.toJuli.pass
                              ? t('results.pass')
                              : t('results.fail')}
                          {/* Why it does not apply, so the verdict is not a bare dash. */}
                          {!monthlyResult.toJuli.applicable && toJuliReason && (
                            <span className="report-no-requirement-reason">{t(toJuliReason)}</span>
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Monthly overview */}
              {monthlyResult && (
                <div className="report-section">
                  <h2>{t('report.monthlyOverview')}</h2>
                  <table className="report-table report-table-results">
                    <thead>
                      <tr>
                        <th>{t('preview.month')}</th>
                        <th>{t('results.heatingDemand')}</th>
                        <th>{t('results.coolingDemand')}</th>
                        <th>{t('results.solarGain')}</th>
                        <th>{t('results.transmissionLoss')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthlyResult.monthly.map((m, i) => (
                        <tr key={i}>
                          <td>{t(monthKeys[i])}</td>
                          <td>{m.heatingDemand.toFixed(0)} kWh</td>
                          <td>{m.coolingDemand.toFixed(0)} kWh</td>
                          <td>{m.solarGain.toFixed(0)} kWh</td>
                          <td>{m.transmissionLoss.toFixed(0)} kWh</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        })()}
      </div>
    </div>
  );
}
