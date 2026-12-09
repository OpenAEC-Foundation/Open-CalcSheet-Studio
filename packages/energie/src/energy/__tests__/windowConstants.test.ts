/**
 * Window shading and obstruction constants test
 *
 * These assertions pin the constants to literal values from the design spec
 * (docs/superpowers/specs/2026-09-16-window-shading-design.md, section "Datamodel").
 * An accidental edit to the constants will fail here immediately, preventing
 * silent mismatches between the table and the code.
 */

import { describe, it, expect } from 'vitest';
import {
  WINDOW_SHADING_DEFAULTS,
  OBSTRUCTION_FACTORS,
  SUMMER_MONTHS,
} from '../Constants.js';

describe('Window Shading Constants', () => {
  describe('WINDOW_SHADING_DEFAULTS', () => {
    it('should have exactly five shading types', () => {
      const keys = Object.keys(WINDOW_SHADING_DEFAULTS);
      expect(keys).toHaveLength(5);
      expect(keys).toEqual([
        'none',
        'interior_manual',
        'exterior_manual',
        'exterior_automatic',
        'fixed_overhang',
      ]);
    });

    it('none: 1.00 / 1.00', () => {
      expect(WINDOW_SHADING_DEFAULTS.none).toEqual({
        fcSummer: 1.00,
        fcWinter: 1.00,
      });
    });

    it('interior_manual: 0.75 / 1.00', () => {
      expect(WINDOW_SHADING_DEFAULTS.interior_manual).toEqual({
        fcSummer: 0.75,
        fcWinter: 1.00,
      });
    });

    it('exterior_manual: 0.45 / 1.00', () => {
      expect(WINDOW_SHADING_DEFAULTS.exterior_manual).toEqual({
        fcSummer: 0.45,
        fcWinter: 1.00,
      });
    });

    it('exterior_automatic: 0.30 / 1.00', () => {
      expect(WINDOW_SHADING_DEFAULTS.exterior_automatic).toEqual({
        fcSummer: 0.30,
        fcWinter: 1.00,
      });
    });

    it('fixed_overhang: 0.60 / 0.90', () => {
      expect(WINDOW_SHADING_DEFAULTS.fixed_overhang).toEqual({
        fcSummer: 0.60,
        fcWinter: 0.90,
      });
    });
  });

  describe('OBSTRUCTION_FACTORS', () => {
    it('should have exactly four obstruction levels', () => {
      const keys = Object.keys(OBSTRUCTION_FACTORS);
      expect(keys).toHaveLength(4);
      expect(keys).toEqual(['free', 'light', 'moderate', 'heavy']);
    });

    it('free: 1.00', () => {
      expect(OBSTRUCTION_FACTORS.free).toBe(1.00);
    });

    it('light: 0.95', () => {
      expect(OBSTRUCTION_FACTORS.light).toBe(0.95);
    });

    it('moderate: 0.85', () => {
      expect(OBSTRUCTION_FACTORS.moderate).toBe(0.85);
    });

    it('heavy: 0.75', () => {
      expect(OBSTRUCTION_FACTORS.heavy).toBe(0.75);
    });
  });

  describe('SUMMER_MONTHS', () => {
    it('should be exactly [3, 4, 5, 6, 7, 8] (April through September, 0-indexed)', () => {
      expect(SUMMER_MONTHS).toEqual([3, 4, 5, 6, 7, 8]);
    });
  });
});
