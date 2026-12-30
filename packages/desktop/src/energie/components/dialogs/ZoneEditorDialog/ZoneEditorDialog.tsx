import { useId, useState } from 'react';
import { useI18n } from '../../../i18n/i18n';
import { useEnergy } from '../../../context/EnergyContext';
import { IZone } from '@openaec/energie';
import { DialogShell } from '../DialogShell';

interface ZoneEditorDialogProps {
  editId?: string | null;
  onClose: () => void;
}

export function ZoneEditorDialog({ editId, onClose }: ZoneEditorDialogProps) {
  const { t } = useI18n();
  const { state, dispatch } = useEnergy();

  const existingZone = editId
    ? state.project.zones.find((z) => z.id === editId)
    : null;

  const [name, setName] = useState(existingZone?.name ?? '');
  const [floorArea, setFloorArea] = useState(existingZone?.floorArea ?? 0);
  const [volume, setVolume] = useState(existingZone?.volume ?? 0);
  const [height, setHeight] = useState(existingZone?.height ?? 2.6);

  const fieldId = useId();
  const ventilationSystems = state.project.ventilationSystems;

  // Empty string = "use the first system", the documented default for a zone
  // that has not been assigned a ventilation system of its own. A stored id
  // that no longer matches any system (its system was deleted) is treated
  // the same way, so a stale reference never gets re-saved unchanged.
  const storedVentilationSystemId = existingZone?.ventilationSystemId;
  const initialVentilationSystemId =
    storedVentilationSystemId !== undefined &&
    ventilationSystems.some((v) => v.id === storedVentilationSystemId)
      ? storedVentilationSystemId
      : '';
  const [ventilationSystemId, setVentilationSystemId] = useState(initialVentilationSystemId);
  // With zero or one system there is nothing to choose: every zone is served
  // by that single system (or by natural ventilation when there is none).
  const showVentilationSelect = ventilationSystems.length >= 2;

  const handleSave = () => {
    const assignedSystemId = ventilationSystemId === '' ? undefined : ventilationSystemId;

    if (existingZone) {
      dispatch({
        type: 'UPDATE_ZONE',
        payload: {
          id: existingZone.id,
          data: { name, floorArea, volume, height, ventilationSystemId: assignedSystemId },
        },
      });
    } else {
      const newZone: IZone = {
        id: crypto.randomUUID(),
        name,
        floorArea,
        volume,
        height,
        surfaces: [],
        thermalBridges: [],
        airTightness: { qv10: 0.4 },
        ventilationSystemId: assignedSystemId,
      };
      dispatch({ type: 'ADD_ZONE', payload: newZone });
    }
    onClose();
  };

  return (
    <DialogShell
      title={t('dialog.zone.title')}
      onClose={onClose}
      onSubmit={handleSave}
      submitLabel={t('dialog.save')}
      cancelLabel={t('dialog.cancel')}
    >
        <div className="dialog-field">
          <label htmlFor={`${fieldId}-name`}>{t('dialog.zone.name')}</label>
          <input
            id={`${fieldId}-name`}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-floorarea`}>{t('dialog.zone.floorArea')}</label>
          <input
            id={`${fieldId}-floorarea`}
            type="number"
            min={0}
            step={0.1}
            value={floorArea}
            onChange={(e) => setFloorArea(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-volume`}>{t('dialog.zone.volume')}</label>
          <input
            id={`${fieldId}-volume`}
            type="number"
            min={0}
            step={0.1}
            value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="dialog-field">
          <label htmlFor={`${fieldId}-height`}>{t('dialog.zone.height')}</label>
          <input
            id={`${fieldId}-height`}
            type="number"
            min={0}
            step={0.01}
            value={height}
            onChange={(e) => setHeight(parseFloat(e.target.value) || 0)}
          />
        </div>

        {showVentilationSelect && (
          <div className="dialog-field">
            <label htmlFor={`${fieldId}-ventilation`}>{t('dialog.zone.ventilationSystem')}</label>
            <select
              id={`${fieldId}-ventilation`}
              value={ventilationSystemId}
              onChange={(e) => setVentilationSystemId(e.target.value)}
            >
              <option value="">{t('dialog.zone.ventilationSystemDefault')}</option>
              {ventilationSystems.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
        )}
    </DialogShell>
  );
}
