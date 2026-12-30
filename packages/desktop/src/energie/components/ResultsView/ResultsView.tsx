import { useI18n } from '../../i18n/i18n';
import { toJuliReasonKey } from '../../i18n/toJuliReason';
import { useEnergy } from '../../context/EnergyContext';
import { BENGIndicator } from '../BENGIndicator/BENGIndicator';
import { EnergyBreakdownChart } from '../EnergyBreakdownChart/EnergyBreakdownChart';
import { MonthlyBreakdownChart } from '../MonthlyBreakdownChart/MonthlyBreakdownChart';
import type { IBENGResultMonthly } from '@openaec/energie';
import './ResultsView.css';

export function ResultsView() {
  const { t } = useI18n();
  const { state } = useEnergy();
  const { result, project } = state;

  if (!result) {
    return (
      <div className="results-view">
        <div className="results-empty">
          <h2>{t('results.title')}</h2>
          <p>{t('results.noResults')}</p>
        </div>
      </div>
    );
  }

  // Check if result has monthly data (IBENGResultMonthly)
  const monthlyResult = 'monthly' in result ? result as IBENGResultMonthly : null;

  return (
    <div className="results-view">
      <h2>{t('results.title')}</h2>

      <div className="results-form-factor">
        {t('results.formFactor')}: {result.formFactor.toFixed(2)}
      </div>

      <div className="beng-cards">
        <BENGIndicator
          title={t('results.beng1.title')}
          subtitle={t('results.beng1.subtitle')}
          value={result.beng1}
          limit={result.beng1Limit}
          unit={t('results.beng1.unit')}
          pass={result.beng1Pass}
          applicable={result.bengApplicable}
        />
        <BENGIndicator
          title={t('results.beng2.title')}
          subtitle={t('results.beng2.subtitle')}
          value={result.beng2}
          limit={result.beng2Limit}
          unit={t('results.beng2.unit')}
          pass={result.beng2Pass}
          applicable={result.bengApplicable}
        />
        <BENGIndicator
          title={t('results.beng3.title')}
          subtitle={t('results.beng3.subtitle')}
          value={result.beng3}
          limit={result.beng3Limit}
          unit={t('results.beng3.unit')}
          pass={result.beng3Pass}
          applicable={result.bengApplicable}
          higherIsBetter
        />
      </div>

      {/* TOjuli indicator (NTA 8800 h19, zomercomfort) */}
      {monthlyResult && (() => {
        const { toJuli } = monthlyResult;
        const stateClass = !toJuli.applicable ? 'to-juli-none' : toJuli.pass ? 'to-juli-pass' : 'to-juli-fail';
        const badgeClass = !toJuli.applicable ? 'none' : toJuli.pass ? 'pass' : 'fail';
        const sortedOrientations = [...toJuli.perOrientation].sort((a, b) => b.value - a.value);
        const reasonKey = toJuliReasonKey(project);

        return (
          <div className={`to-juli-card ${stateClass}`}>
            <div className="to-juli-header">
              <h3>{t('results.toJuli')}</h3>
              <span className={`to-juli-badge ${badgeClass}`}>
                {!toJuli.applicable ? t('results.notApplicable') : toJuli.pass ? t('results.pass') : t('results.fail')}
              </span>
            </div>
            <div className="to-juli-value">
              <span>{toJuli.value.toFixed(2)} {t('results.toJuliUnit')}</span>
              <span className="to-juli-limit">
                {' '}/ {t('results.limit')}: {'\u2264'} {toJuli.limit.toFixed(2)}
              </span>
            </div>
            {!toJuli.applicable && reasonKey && (
              <div className="to-juli-reason">{t(reasonKey)}</div>
            )}

            {toJuli.allocationKey === 'window' && (
              <div className="to-juli-note">{t('results.toJuliWindowKey')}</div>
            )}

            {toJuli.allocationKey === 'none' && (
              <div className="to-juli-no-windows">{t('results.toJuliNoWindows')}</div>
            )}

            {sortedOrientations.length > 0 && (
              <table className="to-juli-table">
                <thead>
                  <tr>
                    <th>{t('results.toJuliOrientation')}</th>
                    <th>{t('results.toJuliCoolingDemandJuly')}</th>
                    <th>{t('results.toJuliHeatTransfer')}</th>
                    <th>{t('results.toJuliValue')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedOrientations.map((row, i) => (
                    <tr key={row.orientation} className={i === 0 ? 'to-juli-row-governing' : undefined}>
                      <td>{t(`orientation.${row.orientation}`)}</td>
                      <td>{row.coolingDemandJuly.toFixed(0)}</td>
                      <td>{row.heatTransfer.toFixed(1)}</td>
                      <td>{row.value.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* What the model does not cover yet, so the number is read right. */}
            <div className="to-juli-caveat">{t('results.toJuliCaveat')}</div>
          </div>
        );
      })()}

      <EnergyBreakdownChart breakdown={result.breakdown} />

      {/* Monthly breakdown chart */}
      {monthlyResult && (
        <MonthlyBreakdownChart monthly={monthlyResult.monthly} />
      )}
    </div>
  );
}
