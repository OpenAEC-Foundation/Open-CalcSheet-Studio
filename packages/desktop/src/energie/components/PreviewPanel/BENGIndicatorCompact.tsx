import { useI18n } from '../../i18n/i18n';

interface BENGIndicatorCompactProps {
  label: string;
  value: number;
  limit: number;
  unit: string;
  pass: boolean;
  higherIsBetter?: boolean;
  /** False when the building function has no BENG requirement (Bbl art. 4.149). */
  applicable?: boolean;
}

export function BENGIndicatorCompact({
  label,
  value,
  limit,
  unit,
  pass,
  higherIsBetter,
  applicable = true,
}: BENGIndicatorCompactProps) {
  const { t } = useI18n();

  const stateClass = !applicable ? 'none' : pass ? 'pass' : 'fail';

  return (
    <div className={`preview-beng-card ${stateClass}`}>
      <div className="preview-beng-header">
        <span className="preview-beng-label">{label}</span>
        <span className={`preview-beng-badge ${stateClass}`}>
          {!applicable ? t('results.noRequirement') : pass ? t('results.pass') : t('results.fail')}
        </span>
      </div>
      <div className="preview-beng-value">
        {value.toFixed(1)} <span className="preview-beng-unit">{unit}</span>
      </div>
      {applicable && (
        <div className="preview-beng-limit">
          {higherIsBetter ? '≥' : '≤'} {Number(limit.toFixed(1))} {unit}
        </div>
      )}
    </div>
  );
}
