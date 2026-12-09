import { useId, useState } from 'react';
import { useI18n } from '../../../i18n/i18n';
import { useEnergy } from '../../../context/EnergyContext';
import { VentilationControl, VentilationType } from '@openaec/energie';
import { normalizeVentilationSystem } from '@openaec/energie';
import {
  VENTILATION_DESIGN_FLOW_RATE,
  VENTILATION_TYPE_DEFAULTS,
} from '@openaec/energie';
import { DialogShell } from '../DialogShell';

interface VentilationSystemDialogProps {
  editId?: string | null;
  onClose: () => void;
}

// The four NTA 8800 system types. Type A has no fan at all, so it has neither
// a control strategy nor a specific fan power; only type D has a heat
// exchanger and therefore a heat recovery efficiency and a summer bypass.
const ventilationTypes: VentilationType[] = ['natural', 'type_b', 'type_c', 'type_d'];

const ventilationTypeLabels: Record<VentilationType, string> = {
  natural: 'dialog.ventilation.typeA',
  type_b: 'dialog.ventilation.typeB',
  type_c: 'dialog.ventilation.typeC',
  type_d: 'dialog.ventilation.typeD',
};

const ventilationControls: VentilationControl[] = ['none', 'time', 'co2', 'zone'];

const ventilationControlLabels: Record<VentilationControl, string> = {
  none: 'dialog.ventilation.controlNone',
  time: 'dialog.ventilation.controlTime',
  co2: 'dialog.ventilation.controlCo2',
  zone: 'dialog.ventilation.controlZone',
};

/** Heat recovery efficiency (%) a type D system falls back to when the user has none. */
const DEFAULT_HEAT_RECOVERY_PERCENT = 85;

export function VentilationSystemDialog({ editId, onClose }: VentilationSystemDialogProps) {
  const { t } = useI18n();
  const { state, dispatch } = useEnergy();
  const fieldId = useId();

  const existing = editId
    ? state.project.ventilationSystems.find((s) => s.id === editId)
    : null;

  const initialType: VentilationType = existing?.type ?? 'natural';

  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<VentilationType>(initialType);
  const [heatRecoveryPercent, setHeatRecoveryPercent] = useState(
    (existing?.heatRecoveryEfficiency ?? VENTILATION_TYPE_DEFAULTS[initialType].defaultHeatRecovery) * 100
  );
  const [sfp, setSfp] = useState(existing?.sfp ?? VENTILATION_TYPE_DEFAULTS[initialType].defaultSfp);
  const [control, setControl] = useState<VentilationControl>(existing?.control ?? 'none');
  const [summerBypass, setSummerBypass] = useState(existing?.summerBypass ?? true);
  const [designFlow, setDesignFlow] = useState(
    existing?.designFlowRateOverride !== undefined ? String(existing.designFlowRateOverride) : ''
  );

  // The type's default SFP is only offered until the user takes the field
  // over; after that, switching type must not silently discard their number.
  // A system being edited already has a stored SFP the user chose (or kept)
  // at some earlier point, so treat it the same as a manual edit from the
  // start — only a brand-new system should follow the type default.
  const [sfpEdited, setSfpEdited] = useState(existing != null);

  const typeDefaults = VENTILATION_TYPE_DEFAULTS[type];
  const showHeatRecovery = typeDefaults.hasHeatRecovery;
  const showControl = typeDefaults.hasFan;
  const showSfp = typeDefaults.hasFan;

  const handleTypeChange = (next: VentilationType) => {
    setType(next);
    if (!sfpEdited) {
      setSfp(VENTILATION_TYPE_DEFAULTS[next].defaultSfp);
    }
    // Switching to balanced ventilation with no efficiency entered yet means
    // the user has not made a choice; the typical unit value is the offer.
    if (VENTILATION_TYPE_DEFAULTS[next].hasHeatRecovery) {
      if (heatRecoveryPercent === 0) setHeatRecoveryPercent(DEFAULT_HEAT_RECOVERY_PERCENT);
    }
  };

  const designFlowPlaceholder = String(
    VENTILATION_DESIGN_FLOW_RATE[state.project.buildingFunction] ??
      VENTILATION_DESIGN_FLOW_RATE.other
  );

  const handleSave = () => {
    const parsedFlow = parseFloat(designFlow);
    const system = normalizeVentilationSystem({
      id: existing?.id,
      name,
      type,
      // A type without a heat exchanger stores 0 rather than a value the
      // engine would ignore anyway; likewise a fanless type stores SFP 0.
      heatRecoveryEfficiency: showHeatRecovery ? heatRecoveryPercent / 100 : 0,
      sfp: showSfp ? sfp : 0,
      control: showControl ? control : 'none',
      summerBypass: showHeatRecovery ? summerBypass : true,
      designFlowRateOverride:
        designFlow.trim() === '' || Number.isNaN(parsedFlow) ? undefined : parsedFlow,
    });

    if (existing) {
      dispatch({
        type: 'UPDATE_VENTILATION_SYSTEM',
        payload: { id: existing.id, data: system },
      });
    } else {
      dispatch({ type: 'ADD_VENTILATION_SYSTEM', payload: system });
    }
    onClose();
  };

  return (
    <DialogShell
      title={t('dialog.ventilation.title')}
      onClose={onClose}
      onSubmit={handleSave}
      submitLabel={t('dialog.save')}
      cancelLabel={t('dialog.cancel')}
    >
        <div className="dialog-field">
          <label htmlFor={`${fieldId}-name`}>{t('dialog.ventilation.name')}</label>
          <input
            id={`${fieldId}-name`}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-type`}>{t('dialog.ventilation.type')}</label>
          <select
            id={`${fieldId}-type`}
            value={type}
            onChange={(e) => handleTypeChange(e.target.value as VentilationType)}
          >
            {ventilationTypes.map((vt) => (
              <option key={vt} value={vt}>
                {t(ventilationTypeLabels[vt])}
              </option>
            ))}
          </select>
        </div>

        {showControl && (
          <div className="dialog-field">
            <label htmlFor={`${fieldId}-control`}>{t('dialog.ventilation.control')}</label>
            <select
              id={`${fieldId}-control`}
              value={control}
              onChange={(e) => setControl(e.target.value as VentilationControl)}
            >
              {ventilationControls.map((c) => (
                <option key={c} value={c}>
                  {t(ventilationControlLabels[c])}
                </option>
              ))}
            </select>
          </div>
        )}

        {showHeatRecovery && (
          <div className="dialog-field">
            <label htmlFor={`${fieldId}-wtw`}>{t('dialog.ventilation.heatRecovery')}</label>
            <input
              id={`${fieldId}-wtw`}
              type="number"
              min={0}
              max={100}
              step={1}
              value={heatRecoveryPercent}
              onChange={(e) => setHeatRecoveryPercent(parseFloat(e.target.value) || 0)}
            />
          </div>
        )}

        {showHeatRecovery && (
          <div className="dialog-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={summerBypass}
                onChange={(e) => setSummerBypass(e.target.checked)}
                style={{ width: 'auto' }}
              />
              {t('dialog.ventilation.summerBypass')}
            </label>
          </div>
        )}

        {showSfp && (
          <div className="dialog-field">
            <label htmlFor={`${fieldId}-sfp`}>{t('dialog.ventilation.sfp')}</label>
            <input
              id={`${fieldId}-sfp`}
              type="number"
              min={0}
              step={0.1}
              value={sfp}
              onChange={(e) => {
                setSfpEdited(true);
                setSfp(parseFloat(e.target.value) || 0);
              }}
            />
          </div>
        )}

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-designflow`}>{t('dialog.ventilation.designFlow')}</label>
          <input
            id={`${fieldId}-designflow`}
            type="number"
            min={0}
            step={0.1}
            value={designFlow}
            placeholder={designFlowPlaceholder}
            onChange={(e) => setDesignFlow(e.target.value)}
          />
          <span className="dialog-field-hint">{t('dialog.ventilation.designFlowHint')}</span>
        </div>
    </DialogShell>
  );
}
