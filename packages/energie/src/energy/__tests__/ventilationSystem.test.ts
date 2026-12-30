import { describe, expect, it } from 'vitest';
import { normalizeVentilationSystem } from '../ventilationSystem.js';
import { VENTILATION_TYPE_DEFAULTS } from '../Constants.js';

describe('normalizeVentilationSystem', () => {
  it('fills control, summerBypass and designFlowRateOverride defaults when missing', () => {
    const result = normalizeVentilationSystem({
      id: 'v1',
      name: 'WTW',
      type: 'type_d',
      heatRecoveryEfficiency: 0.85,
      sfp: 0.8,
    });

    expect(result.control).toBe('none');
    expect(result.summerBypass).toBe(true);
    expect(result.designFlowRateOverride).toBeUndefined();
  });

  it('preserves an explicit heatRecoveryEfficiency of 0 on a type D system', () => {
    const result = normalizeVentilationSystem({
      id: 'v1',
      name: 'WTW uit',
      type: 'type_d',
      heatRecoveryEfficiency: 0,
      sfp: 0.8,
    });

    expect(result.heatRecoveryEfficiency).toBe(0);
  });

  it('defaults heatRecoveryEfficiency to the type default (0.85 for type_d) when missing', () => {
    const result = normalizeVentilationSystem({ id: 'v1', name: 'WTW', type: 'type_d' });
    expect(result.heatRecoveryEfficiency).toBe(0.85);
  });

  it('defaults heatRecoveryEfficiency to 0 for type_c, type_b and natural when missing', () => {
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'type_c' }).heatRecoveryEfficiency).toBe(0);
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'type_b' }).heatRecoveryEfficiency).toBe(0);
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'natural' }).heatRecoveryEfficiency).toBe(0);
  });

  it('defaults sfp to the type default when missing', () => {
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'natural' }).sfp).toBe(0);
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'type_b' }).sfp)
      .toBe(VENTILATION_TYPE_DEFAULTS.type_b.defaultSfp);
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'type_c' }).sfp)
      .toBe(VENTILATION_TYPE_DEFAULTS.type_c.defaultSfp);
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'type_d' }).sfp)
      .toBe(VENTILATION_TYPE_DEFAULTS.type_d.defaultSfp);
  });

  it('leaves an explicitly provided sfp untouched', () => {
    expect(normalizeVentilationSystem({ id: 'v1', name: 'x', type: 'type_c', sfp: 1.23 }).sfp).toBe(1.23);
  });

  it('preserves explicit control, summerBypass and designFlowRateOverride values', () => {
    const result = normalizeVentilationSystem({
      id: 'v1',
      name: 'WTW',
      type: 'type_d',
      heatRecoveryEfficiency: 0.85,
      sfp: 0.8,
      control: 'co2',
      summerBypass: false,
      designFlowRateOverride: 1.1,
    });

    expect(result.control).toBe('co2');
    expect(result.summerBypass).toBe(false);
    expect(result.designFlowRateOverride).toBe(1.1);
  });

  it('generates an id when none is supplied', () => {
    const result = normalizeVentilationSystem({ name: 'x', type: 'natural' });
    expect(typeof result.id).toBe('string');
    expect(result.id.length).toBeGreaterThan(0);
  });

  it('defaults name to an empty string when missing', () => {
    const result = normalizeVentilationSystem({ type: 'natural' });
    expect(result.name).toBe('');
  });

  it('supports type_b with its own type defaults', () => {
    const result = normalizeVentilationSystem({ id: 'v1', name: 'Toevoer mech.', type: 'type_b' });
    expect(result.type).toBe('type_b');
    expect(result.sfp).toBe(VENTILATION_TYPE_DEFAULTS.type_b.defaultSfp);
    expect(result.heatRecoveryEfficiency).toBe(0);
  });
});
