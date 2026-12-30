import { describe, expect, it } from 'vitest';
import { normalizeWindow } from '../window.js';
import { DEFAULT_FRAME_FRACTION, WINDOW_SHADING_DEFAULTS } from '../Constants.js';

describe('normalizeWindow', () => {
  it('defaults tilt to 90 for a wall window (any non-horizontal orientation)', () => {
    const window = normalizeWindow({ orientation: 'S' });
    expect(window.tilt).toBe(90);
  });

  it('defaults tilt to 0 for a horizontal window', () => {
    const window = normalizeWindow({ orientation: 'horizontal' });
    expect(window.tilt).toBe(0);
  });

  it('defaults frameFraction to DEFAULT_FRAME_FRACTION (0.9)', () => {
    const window = normalizeWindow({ orientation: 'S' });
    expect(window.frameFraction).toBe(DEFAULT_FRAME_FRACTION);
    expect(window.frameFraction).toBe(0.9);
  });

  it('defaults obstructionFactor to 1 (unobstructed)', () => {
    const window = normalizeWindow({ orientation: 'S' });
    expect(window.obstructionFactor).toBe(1);
  });

  it('defaults shading to none/1/1', () => {
    const window = normalizeWindow({ orientation: 'S' });
    expect(window.shading).toEqual({ type: 'none', fcSummer: 1, fcWinter: 1 });
  });

  it('keeps every explicit value untouched, including an explicit 0', () => {
    const window = normalizeWindow({
      orientation: 'S',
      tilt: 0,
      frameFraction: 0,
      obstructionFactor: 0,
      shading: { type: 'exterior_automatic', fcSummer: 0, fcWinter: 0 },
    });
    expect(window.tilt).toBe(0);
    expect(window.frameFraction).toBe(0);
    expect(window.obstructionFactor).toBe(0);
    expect(window.shading).toEqual({ type: 'exterior_automatic', fcSummer: 0, fcWinter: 0 });
  });

  it('keeps an explicit tilt of 90 on a horizontal window', () => {
    const window = normalizeWindow({ orientation: 'horizontal', tilt: 90 });
    expect(window.tilt).toBe(90);
  });

  it('fills the existing fields (id, name, area, uValue, gValue, surfaceId) with safe defaults', () => {
    const window = normalizeWindow({ orientation: 'S' });
    expect(window.id).toBeTruthy();
    expect(window.name).toBe('');
    expect(window.area).toBe(0);
    expect(window.uValue).toBe(0);
    expect(window.gValue).toBe(0);
    expect(window.surfaceId).toBe('');
  });

  it('leaves the existing fields untouched when supplied', () => {
    const window = normalizeWindow({
      id: 'w1',
      name: 'Living room window',
      area: 2.5,
      uValue: 1.1,
      gValue: 0.5,
      orientation: 'SE',
      surfaceId: 'surf-1',
    });
    expect(window).toMatchObject({
      id: 'w1',
      name: 'Living room window',
      area: 2.5,
      uValue: 1.1,
      gValue: 0.5,
      orientation: 'SE',
      surfaceId: 'surf-1',
    });
  });

  describe('shading forfait for a partial shading object', () => {
    it('fills fcSummer/fcWinter from WINDOW_SHADING_DEFAULTS of its own type', () => {
      const window = normalizeWindow({ orientation: 'S', shading: { type: 'exterior_manual' } });
      expect(window.shading).toEqual({
        type: 'exterior_manual',
        fcSummer: WINDOW_SHADING_DEFAULTS.exterior_manual.fcSummer,
        fcWinter: WINDOW_SHADING_DEFAULTS.exterior_manual.fcWinter,
      });
    });

    it('preserves an explicit fcSummer/fcWinter override alongside the forfait type', () => {
      const window = normalizeWindow({
        orientation: 'S',
        shading: { type: 'fixed_overhang', fcSummer: 0.5 },
      });
      expect(window.shading).toEqual({
        type: 'fixed_overhang',
        fcSummer: 0.5,
        fcWinter: WINDOW_SHADING_DEFAULTS.fixed_overhang.fcWinter,
      });
    });

    it('defaults to the "none" forfait when shading.type is absent', () => {
      const window = normalizeWindow({ orientation: 'S', shading: { fcWinter: 0.8 } });
      expect(window.shading).toEqual({ type: 'none', fcSummer: 1, fcWinter: 0.8 });
    });
  });

  it('throws a clear error for an unknown shading type', () => {
    expect(() =>
      normalizeWindow({ orientation: 'S', shading: { type: 'awning' as never, fcSummer: 0.5, fcWinter: 1 } })
    ).toThrow(/Unknown window shading type/);
  });

  it('throws a clear error for an unknown orientation', () => {
    // The old (pre-shading) engine fell back to South for an unrecognised
    // orientation; the per-window formula must fail loudly here instead of
    // reaching getSolarIrradiance and throwing an opaque TypeError there.
    expect(() =>
      normalizeWindow({ orientation: 'up' as never })
    ).toThrow(/Unknown window orientation: "up"/);
  });

  it('derives the tilt default from the surface type when one is given', () => {
    // A roof light lies at the pitch of the roof; every other surface holds
    // its windows upright.
    expect(normalizeWindow({ orientation: 'S' }, 'roof').tilt).toBe(45);
    expect(normalizeWindow({ orientation: 'S' }, 'wall').tilt).toBe(90);
    expect(normalizeWindow({ orientation: 'S' }, 'floor').tilt).toBe(90);
    expect(normalizeWindow({ orientation: 'S' }, 'internal').tilt).toBe(90);
    // A horizontal window faces straight up whatever it is mounted in.
    expect(normalizeWindow({ orientation: 'horizontal' }, 'wall').tilt).toBe(0);
  });

  it('defaults to the vertical tilt without a surfaceType, so migration stays bit-identical', () => {
    // The caller that migrates existing files (ProjectSerializer) passes no
    // surface type on purpose: the pre-shading engine used the same vertical
    // radiation table for every non-horizontal window, roof lights included.
    expect(normalizeWindow({ orientation: 'S' }).tilt).toBe(90);
    expect(normalizeWindow({ orientation: 'horizontal' }).tilt).toBe(0);
    // An explicit tilt always wins over any default.
    expect(normalizeWindow({ orientation: 'S', tilt: 30 }, 'roof').tilt).toBe(30);
  });
});
