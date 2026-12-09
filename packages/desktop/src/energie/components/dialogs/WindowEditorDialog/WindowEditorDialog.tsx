import { useId, useState, useMemo } from 'react';
import { useI18n } from '../../../i18n/i18n';
import { useEnergy } from '../../../context/EnergyContext';
import { IWindow, Orientation, WindowShadingType } from '@openaec/energie';
import { defaultWindowTilt, normalizeWindow } from '@openaec/energie';
import {
  DEFAULT_FRAME_FRACTION,
  OBSTRUCTION_FACTORS,
  WINDOW_SHADING_DEFAULTS,
  type ObstructionLevel,
} from '@openaec/energie';
import { windowShadingLabelKeys } from '../../../i18n/windowShading';
import { DialogShell } from '../DialogShell';

interface WindowEditorDialogProps {
  editId?: string | null;
  onClose: () => void;
}

const orientations: Orientation[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'horizontal'];

/** The five shading device types of NTA 8800 §7, in the order the UI lists them. */
const shadingTypes: WindowShadingType[] = [
  'none',
  'interior_manual',
  'exterior_manual',
  'exterior_automatic',
  'fixed_overhang',
];

const obstructionLevels: ObstructionLevel[] = ['free', 'light', 'moderate', 'heavy'];

const obstructionLabels: Record<ObstructionLevel, string> = {
  free: 'dialog.window.obstructionFree',
  light: 'dialog.window.obstructionLight',
  moderate: 'dialog.window.obstructionModerate',
  heavy: 'dialog.window.obstructionHeavy',
};

/** The select value for an obstruction factor that matches no forfait. */
const CUSTOM_OBSTRUCTION = 'custom';

type ObstructionChoice = ObstructionLevel | typeof CUSTOM_OBSTRUCTION;

/**
 * The preset an obstruction factor came from, so reopening a window shows
 * the choice the user made rather than a bare number. A value that is no
 * forfait is a manual one.
 */
function obstructionChoiceOf(factor: number): ObstructionChoice {
  const level = obstructionLevels.find((l) => OBSTRUCTION_FACTORS[l] === factor);
  return level ?? CUSTOM_OBSTRUCTION;
}

export function WindowEditorDialog({ editId, onClose }: WindowEditorDialogProps) {
  const { t } = useI18n();
  const { state, dispatch } = useEnergy();
  const { project } = state;
  const fieldId = useId();

  // Find existing window across all zones/surfaces
  let existingWindow: IWindow | null = null;
  let existingZoneId: string | null = null;
  let existingSurfaceId: string | null = null;
  if (editId) {
    for (const zone of project.zones) {
      for (const surface of zone.surfaces) {
        const found = surface.windows.find((w) => w.id === editId);
        if (found) {
          existingWindow = found;
          existingZoneId = zone.id;
          existingSurfaceId = surface.id;
          break;
        }
      }
      if (existingWindow) break;
    }
  }

  const [name, setName] = useState(existingWindow?.name ?? '');
  const [area, setArea] = useState(existingWindow?.area ?? 0);
  const [uValue, setUValue] = useState(existingWindow?.uValue ?? 1.0);
  const [gValue, setGValue] = useState(existingWindow?.gValue ?? 0.5);
  const [orientation, setOrientation] = useState<Orientation>(existingWindow?.orientation ?? 'S');
  const [zoneId, setZoneId] = useState(existingZoneId ?? (project.zones[0]?.id ?? ''));
  const [surfaceId, setSurfaceId] = useState(existingSurfaceId ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // ── NTA 8800 §7 solar-gain inputs ──
  const [tilt, setTilt] = useState(
    existingWindow?.tilt ?? defaultWindowTilt(existingWindow?.orientation ?? 'S')
  );
  // A window being edited already has the tilt someone chose (or accepted)
  // earlier; only a new window follows the surface it is put in.
  const [tiltEdited, setTiltEdited] = useState(existingWindow != null);
  const [frameFraction, setFrameFraction] = useState(
    existingWindow?.frameFraction ?? DEFAULT_FRAME_FRACTION
  );
  const [obstructionFactor, setObstructionFactor] = useState(
    existingWindow?.obstructionFactor ?? OBSTRUCTION_FACTORS.free
  );
  const [obstructionChoice, setObstructionChoice] = useState<ObstructionChoice>(
    obstructionChoiceOf(existingWindow?.obstructionFactor ?? OBSTRUCTION_FACTORS.free)
  );

  const initialShading = existingWindow?.shading ?? WINDOW_SHADING_DEFAULTS.none;
  const [shadingType, setShadingType] = useState<WindowShadingType>(
    existingWindow?.shading.type ?? 'none'
  );
  const [fcSummer, setFcSummer] = useState(initialShading.fcSummer);
  const [fcWinter, setFcWinter] = useState(initialShading.fcWinter);
  // The forfait is only offered until the user takes the Fc fields over;
  // after that, switching type must not silently discard their numbers. A
  // stored window whose Fc already differs from its type's forfait carries
  // such an override, so treat it as edited from the start.
  const [fcEdited, setFcEdited] = useState(() => {
    const type = existingWindow?.shading.type;
    if (!existingWindow || !type) return false;
    const forfait = WINDOW_SHADING_DEFAULTS[type];
    return (
      existingWindow.shading.fcSummer !== forfait.fcSummer ||
      existingWindow.shading.fcWinter !== forfait.fcWinter
    );
  });

  // Filter surfaces by selected zone
  const availableSurfaces = useMemo(() => {
    const zone = project.zones.find((z) => z.id === zoneId);
    return zone?.surfaces ?? [];
  }, [project.zones, zoneId]);

  const selectedSurface = availableSurfaces.find((s) => s.id === surfaceId);

  /** Re-derive the offered tilt from surface and orientation, unless edited. */
  const offerTilt = (nextOrientation: Orientation, nextSurfaceId: string) => {
    if (tiltEdited) return;
    const surface = availableSurfaces.find((s) => s.id === nextSurfaceId);
    setTilt(defaultWindowTilt(nextOrientation, surface?.type));
  };

  // Reset surface when zone changes (unless editing)
  const handleZoneChange = (newZoneId: string) => {
    setZoneId(newZoneId);
    if (!existingWindow) {
      setSurfaceId('');
      offerTilt(orientation, '');
    }
  };

  const handleSurfaceChange = (newSurfaceId: string) => {
    setSurfaceId(newSurfaceId);
    offerTilt(orientation, newSurfaceId);
  };

  const handleOrientationChange = (newOrientation: Orientation) => {
    setOrientation(newOrientation);
    offerTilt(newOrientation, surfaceId);
  };

  const handleObstructionChange = (choice: ObstructionChoice) => {
    setObstructionChoice(choice);
    if (choice !== CUSTOM_OBSTRUCTION) setObstructionFactor(OBSTRUCTION_FACTORS[choice]);
    setErrors((prev) => ({ ...prev, obstructionFactor: '' }));
  };

  const handleShadingTypeChange = (next: WindowShadingType) => {
    setShadingType(next);
    setErrors((prev) => ({ ...prev, fcSummer: '', fcWinter: '' }));
    if (next === 'none') {
      // No device means no reduction at all, and the numbers the user may
      // have typed for the previous device are gone with it.
      setFcSummer(1);
      setFcWinter(1);
      setFcEdited(false);
      return;
    }
    if (!fcEdited) {
      setFcSummer(WINDOW_SHADING_DEFAULTS[next].fcSummer);
      setFcWinter(WINDOW_SHADING_DEFAULTS[next].fcWinter);
    }
  };

  const showFc = shadingType !== 'none';
  const showObstructionValue = obstructionChoice === CUSTOM_OBSTRUCTION;

  const handleSave = () => {
    const newErrors: Record<string, string> = {};
    if (!name.trim()) newErrors.name = t('dialog.validation.required');
    if (!zoneId) newErrors.zoneId = t('dialog.validation.required');
    if (!surfaceId) newErrors.surfaceId = t('dialog.validation.required');
    if (!(tilt >= 0 && tilt <= 90)) newErrors.tilt = t('dialog.validation.tiltRange');
    const fraction = (value: number) => value >= 0 && value <= 1;
    if (!fraction(frameFraction)) newErrors.frameFraction = t('dialog.validation.fraction');
    if (!fraction(obstructionFactor)) newErrors.obstructionFactor = t('dialog.validation.fraction');
    if (showFc) {
      if (!fraction(fcSummer)) newErrors.fcSummer = t('dialog.validation.fraction');
      if (!fraction(fcWinter)) newErrors.fcWinter = t('dialog.validation.fraction');
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    setErrors({});

    // A shading type of "none" must not carry leftover Fc values: the
    // calculation multiplies with them regardless of the label.
    const shading = showFc
      ? { type: shadingType, fcSummer, fcWinter }
      : { type: 'none' as const, fcSummer: 1, fcWinter: 1 };

    if (existingWindow && existingZoneId && existingSurfaceId) {
      dispatch({
        type: 'UPDATE_WINDOW',
        payload: {
          zoneId: existingZoneId,
          surfaceId: existingSurfaceId,
          windowId: existingWindow.id,
          data: {
            name,
            area,
            uValue,
            gValue,
            orientation,
            tilt,
            frameFraction,
            obstructionFactor,
            shading,
          },
        },
      });
    } else {
      const window: IWindow = normalizeWindow(
        {
          id: crypto.randomUUID(),
          name,
          area,
          uValue,
          gValue,
          orientation,
          surfaceId,
          tilt,
          frameFraction,
          obstructionFactor,
          shading,
        },
        selectedSurface?.type
      );
      dispatch({ type: 'ADD_WINDOW', payload: { zoneId, surfaceId, window } });
    }
    onClose();
  };

  return (
    <DialogShell
      title={t('dialog.window.title')}
      onClose={onClose}
      onSubmit={handleSave}
      submitLabel={t('dialog.save')}
      cancelLabel={t('dialog.cancel')}
    >
        <div className="dialog-field">
          <label htmlFor={`${fieldId}-name`}>{t('dialog.window.name')}</label>
          <input
            id={`${fieldId}-name`}
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setErrors(prev => ({ ...prev, name: '' })); }}
            className={errors.name ? 'field-error' : ''}
          />
          {errors.name && <span className="field-error-text">{errors.name}</span>}
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-area`}>{t('dialog.window.area')}</label>
          <input
            id={`${fieldId}-area`}
            type="number"
            min={0}
            step={0.01}
            value={area}
            onChange={(e) => setArea(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-uvalue`}>{t('dialog.window.uValue')}</label>
          <input
            id={`${fieldId}-uvalue`}
            type="number"
            min={0}
            step={0.01}
            value={uValue}
            onChange={(e) => setUValue(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-gvalue`}>{t('dialog.window.gValue')}</label>
          <input
            id={`${fieldId}-gvalue`}
            type="number"
            min={0}
            max={1}
            step={0.01}
            value={gValue}
            onChange={(e) => setGValue(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-orientation`}>{t('dialog.window.orientation')}</label>
          <select
            id={`${fieldId}-orientation`}
            value={orientation}
            onChange={(e) => handleOrientationChange(e.target.value as Orientation)}
          >
            {orientations.map((o) => (
              <option key={o} value={o}>
                {t(`orientation.${o}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-tilt`}>{t('dialog.window.tilt')}</label>
          <input
            id={`${fieldId}-tilt`}
            type="number"
            min={0}
            max={90}
            step={1}
            value={tilt}
            onChange={(e) => {
              setTiltEdited(true);
              setTilt(parseFloat(e.target.value) || 0);
              setErrors(prev => ({ ...prev, tilt: '' }));
            }}
            className={errors.tilt ? 'field-error' : ''}
          />
          <span className="dialog-field-hint">{t('dialog.window.tiltHint')}</span>
          {selectedSurface?.type === 'roof' && (
            <span className="dialog-field-hint">{t('dialog.window.tiltHintRoof')}</span>
          )}
          {errors.tilt && <span className="field-error-text">{errors.tilt}</span>}
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-framefraction`}>{t('dialog.window.frameFraction')}</label>
          <input
            id={`${fieldId}-framefraction`}
            type="number"
            min={0}
            max={1}
            step={0.01}
            value={frameFraction}
            onChange={(e) => {
              setFrameFraction(parseFloat(e.target.value) || 0);
              setErrors(prev => ({ ...prev, frameFraction: '' }));
            }}
            className={errors.frameFraction ? 'field-error' : ''}
          />
          {errors.frameFraction && <span className="field-error-text">{errors.frameFraction}</span>}
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-obstruction`}>{t('dialog.window.obstruction')}</label>
          <select
            id={`${fieldId}-obstruction`}
            value={obstructionChoice}
            onChange={(e) => handleObstructionChange(e.target.value as ObstructionChoice)}
          >
            {obstructionLevels.map((level) => (
              <option key={level} value={level}>
                {t(obstructionLabels[level])}
              </option>
            ))}
            <option value={CUSTOM_OBSTRUCTION}>{t('dialog.window.obstructionCustom')}</option>
          </select>
        </div>

        {showObstructionValue && (
          <div className="dialog-field">
            <label htmlFor={`${fieldId}-obstructionvalue`}>{t('dialog.window.obstructionValue')}</label>
            <input
              id={`${fieldId}-obstructionvalue`}
              type="number"
              min={0}
              max={1}
              step={0.01}
              value={obstructionFactor}
              onChange={(e) => {
                setObstructionFactor(parseFloat(e.target.value) || 0);
                setErrors(prev => ({ ...prev, obstructionFactor: '' }));
              }}
              className={errors.obstructionFactor ? 'field-error' : ''}
            />
            {errors.obstructionFactor && (
              <span className="field-error-text">{errors.obstructionFactor}</span>
            )}
          </div>
        )}

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-shading`}>{t('dialog.window.shading')}</label>
          <select
            id={`${fieldId}-shading`}
            value={shadingType}
            onChange={(e) => handleShadingTypeChange(e.target.value as WindowShadingType)}
          >
            {shadingTypes.map((st) => (
              <option key={st} value={st}>
                {t(windowShadingLabelKeys[st])}
              </option>
            ))}
          </select>
        </div>

        {showFc && (
          <>
            <div className="dialog-field">
              <label htmlFor={`${fieldId}-fcsummer`}>{t('dialog.window.fcSummer')}</label>
              <input
                id={`${fieldId}-fcsummer`}
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={fcSummer}
                onChange={(e) => {
                  setFcEdited(true);
                  setFcSummer(parseFloat(e.target.value) || 0);
                  setErrors(prev => ({ ...prev, fcSummer: '' }));
                }}
                className={errors.fcSummer ? 'field-error' : ''}
              />
              {errors.fcSummer && <span className="field-error-text">{errors.fcSummer}</span>}
            </div>

            <div className="dialog-field">
              <label htmlFor={`${fieldId}-fcwinter`}>{t('dialog.window.fcWinter')}</label>
              <input
                id={`${fieldId}-fcwinter`}
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={fcWinter}
                onChange={(e) => {
                  setFcEdited(true);
                  setFcWinter(parseFloat(e.target.value) || 0);
                  setErrors(prev => ({ ...prev, fcWinter: '' }));
                }}
                className={errors.fcWinter ? 'field-error' : ''}
              />
              <span className="dialog-field-hint">{t('dialog.window.fcHint')}</span>
              {errors.fcWinter && <span className="field-error-text">{errors.fcWinter}</span>}
            </div>
          </>
        )}

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-zone`}>{t('dialog.surface.zone')}</label>
          <select
            id={`${fieldId}-zone`}
            value={zoneId}
            onChange={(e) => { handleZoneChange(e.target.value); setErrors(prev => ({ ...prev, zoneId: '' })); }}
            disabled={!!existingWindow}
            className={errors.zoneId ? 'field-error' : ''}
          >
            <option value="">--</option>
            {project.zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
          {errors.zoneId && <span className="field-error-text">{errors.zoneId}</span>}
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-surface`}>{t('dialog.window.surface')}</label>
          <select
            id={`${fieldId}-surface`}
            value={surfaceId}
            onChange={(e) => { handleSurfaceChange(e.target.value); setErrors(prev => ({ ...prev, surfaceId: '' })); }}
            disabled={!!existingWindow}
            className={errors.surfaceId ? 'field-error' : ''}
          >
            <option value="">--</option>
            {availableSurfaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {errors.surfaceId && <span className="field-error-text">{errors.surfaceId}</span>}
        </div>
    </DialogShell>
  );
}
