import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useI18n } from '../../i18n/i18n';
import { toJuliReasonKey } from '../../i18n/toJuliReason';
import { useEnergy } from '../../context/EnergyContext';
import { calculateBENGMonthly } from '@openaec/energie';
import { calculateEnergyLabel } from '@openaec/energie';
import { labelColor } from '../BENGIndicator/labelColor';
import { BENGIndicatorCompact } from './BENGIndicatorCompact';
import { MonthlyBarChart } from './MonthlyBarChart';
import { PanelRightClose } from '../../iconen';
import './PreviewPanel.css';

export function PreviewPanel() {
  const { t } = useI18n();
  const { state } = useEnergy();
  const { project } = state;

  // Auto-recalculate when project changes
  const result = useMemo(() => {
    const hasZones = project.zones.length > 0;
    if (!hasZones) return null;
    return calculateBENGMonthly(project);
  }, [project]);

  // Why TOjuli does not apply, if it does not: the badge's tooltip.
  const toJuliReason = toJuliReasonKey(project);

  const [collapsed, setCollapsed] = useState(false);
  const [width, setWidth] = useState(320);
  const resizing = useRef(false);
  const startX = useRef(0);
  const startWidth = useRef(0);

  const onResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    resizing.current = true;
    startX.current = e.clientX;
    startWidth.current = width;
  }, [width]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!resizing.current) return;
      const newWidth = Math.min(500, Math.max(160, startWidth.current - (e.clientX - startX.current)));
      setWidth(newWidth);
    };
    const onMouseUp = () => { resizing.current = false; };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  if (collapsed) {
    return (
      <div className="preview-panel collapsed" onClick={() => setCollapsed(false)}>
        <div className="panel-collapsed-label-right">
          <span>{t('preview.title')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="preview-panel" style={{ width }}>
      <div className="panel-resize-handle panel-resize-handle-left" onMouseDown={onResizeStart} />
      <div className="preview-panel-header">
        <button className="panel-collapse-btn-right" onClick={() => setCollapsed(true)}><PanelRightClose size={14} /></button>
        <span>{t('preview.title')}</span>
      </div>
      <div className="preview-panel-content">
        {!result ? (
          <div className="preview-empty">{t('preview.noData')}</div>
        ) : (
          <>
            {/* Energy label */}
            {(() => {
              const labelResult = calculateEnergyLabel(result.beng2, project.buildingFunction);
              if (!labelResult) {
                return <div className="preview-energy-label-none">{t('results.noLabel')}</div>;
              }
              return (
                <div className="preview-energy-label">
                  <div className="preview-energy-label-arrow" style={{ backgroundColor: labelColor(labelResult.label) }}>
                    <span className="preview-energy-label-text">{labelResult.label}</span>
                  </div>
                </div>
              );
            })()}

            {/* BENG indicators */}
            <div className="preview-section-title">BENG</div>
            <BENGIndicatorCompact
              label={`${t('results.beng1.title')} \u2014 ${t('results.beng1.subtitle')}`}
              value={result.beng1}
              limit={result.beng1Limit}
              unit={t('results.beng1.unit')}
              pass={result.beng1Pass}
              applicable={result.bengApplicable}
            />
            <BENGIndicatorCompact
              label={`${t('results.beng2.title')} \u2014 ${t('results.beng2.subtitle')}`}
              value={result.beng2}
              limit={result.beng2Limit}
              unit={t('results.beng2.unit')}
              pass={result.beng2Pass}
              applicable={result.bengApplicable}
            />
            <BENGIndicatorCompact
              label={`${t('results.beng3.title')} \u2014 ${t('results.beng3.subtitle')}`}
              value={result.beng3}
              limit={result.beng3Limit}
              unit={t('results.beng3.unit')}
              pass={result.beng3Pass}
              applicable={result.bengApplicable}
              higherIsBetter
            />

            {/* TOjuli */}
            <div
              className={`preview-to-juli ${
                !result.toJuli.applicable ? 'none' : result.toJuli.pass ? 'pass' : 'fail'
              }`}
            >
              <div className="preview-to-juli-header">
                <span className="preview-to-juli-label">{t('preview.toJuli')}</span>
                <span
                  className={`preview-beng-badge ${
                    !result.toJuli.applicable ? 'none' : result.toJuli.pass ? 'pass' : 'fail'
                  }`}
                  // The panel has no room for the reason, so it is the badge's tooltip.
                  title={!result.toJuli.applicable && toJuliReason ? t(toJuliReason) : undefined}
                >
                  {!result.toJuli.applicable
                    ? t('results.notApplicable')
                    : result.toJuli.pass
                      ? t('results.pass')
                      : t('results.fail')}
                </span>
              </div>
              <div className="preview-to-juli-value">
                {/* No requirement, no limit to show it against — the report does the same. */}
                {result.toJuli.value.toFixed(2)} {t('results.toJuliUnit')}{' '}
                {result.toJuli.applicable ? `≤ ${result.toJuli.limit.toFixed(2)}` : '–'}
              </div>
            </div>

            {/* Monthly chart */}
            <div className="preview-section-title">{t('preview.monthlyDemand')}</div>
            <MonthlyBarChart monthly={result.monthly} />

            {/* Key figures */}
            <div className="preview-section-title">{t('preview.keyFigures')}</div>
            <div className="preview-key-figures">
              <div className="preview-key-row">
                <span className="preview-key-label">{t('results.transmissionLoss')}</span>
                <span className="preview-key-value">{result.breakdown.transmissionLoss.toFixed(0)} kWh</span>
              </div>
              <div className="preview-key-row">
                <span className="preview-key-label">{t('results.ventilationLoss')}</span>
                <span className="preview-key-value">{result.breakdown.ventilationLoss.toFixed(0)} kWh</span>
              </div>
              <div className="preview-key-row">
                <span className="preview-key-label">{t('results.solarGain')}</span>
                <span className="preview-key-value">{result.breakdown.solarGain.toFixed(0)} kWh</span>
              </div>
              <div className="preview-key-row">
                <span className="preview-key-label">{t('results.heatingDemand')}</span>
                <span className="preview-key-value">{result.breakdown.heatingDemand.toFixed(0)} kWh</span>
              </div>
              <div className="preview-key-row">
                <span className="preview-key-label">{t('results.coolingDemand')}</span>
                <span className="preview-key-value">{result.breakdown.coolingDemand.toFixed(0)} kWh</span>
              </div>
              <div className="preview-key-row">
                <span className="preview-key-label">{t('results.pvProduction')}</span>
                <span className="preview-key-value">{result.breakdown.pvProduction.toFixed(0)} kWh</span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
