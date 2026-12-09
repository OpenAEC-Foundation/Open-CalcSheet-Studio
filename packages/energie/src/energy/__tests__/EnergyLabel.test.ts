import { describe, it, expect } from 'vitest';
import { calculateEnergyLabel } from '../EnergyLabel.js';

describe('calculateEnergyLabel', () => {
  describe('residential (residential_detached / residential_apartment)', () => {
    it.each(['residential_detached', 'residential_apartment'] as const)(
      '%s: classifies BENG2 against the residential table',
      (fn) => {
        expect(calculateEnergyLabel(27.5, fn)?.label).toBe('A+++');
        expect(calculateEnergyLabel(58, fn)?.label).toBe('A++');
        expect(calculateEnergyLabel(0, fn)?.label).toBe('A++++');
        expect(calculateEnergyLabel(381, fn)?.label).toBe('G');
      }
    );

    it('is exactly at the A+++/A++ breakpoint at 50', () => {
      expect(calculateEnergyLabel(50, 'residential_detached')?.label).toBe('A+++');
      expect(calculateEnergyLabel(50.01, 'residential_detached')?.label).toBe('A++');
    });

    it('classifies the full residential ladder', () => {
      expect(calculateEnergyLabel(-10, 'residential_detached')?.label).toBe('A++++');
      expect(calculateEnergyLabel(75, 'residential_detached')?.label).toBe('A++');
      expect(calculateEnergyLabel(105, 'residential_detached')?.label).toBe('A+');
      expect(calculateEnergyLabel(160, 'residential_detached')?.label).toBe('A');
      expect(calculateEnergyLabel(190, 'residential_detached')?.label).toBe('B');
      expect(calculateEnergyLabel(250, 'residential_detached')?.label).toBe('C');
      expect(calculateEnergyLabel(290, 'residential_detached')?.label).toBe('D');
      expect(calculateEnergyLabel(335, 'residential_detached')?.label).toBe('E');
      expect(calculateEnergyLabel(380, 'residential_detached')?.label).toBe('F');
      expect(calculateEnergyLabel(380.01, 'residential_detached')?.label).toBe('G');
    });
  });

  describe('office (kantoor)', () => {
    it('classifies BENG2 against the office table', () => {
      expect(calculateEnergyLabel(35, 'office')?.label).toBe('A++++');
      expect(calculateEnergyLabel(0, 'office')?.label).toBe('A+++++');
      expect(calculateEnergyLabel(190, 'office')?.label).toBe('B');
      expect(calculateEnergyLabel(301, 'office')?.label).toBe('G');
    });

    it('classifies the full office ladder', () => {
      expect(calculateEnergyLabel(40, 'office')?.label).toBe('A++++');
      expect(calculateEnergyLabel(80, 'office')?.label).toBe('A+++');
      expect(calculateEnergyLabel(120, 'office')?.label).toBe('A++');
      expect(calculateEnergyLabel(160, 'office')?.label).toBe('A+');
      expect(calculateEnergyLabel(180, 'office')?.label).toBe('A');
      expect(calculateEnergyLabel(200, 'office')?.label).toBe('B');
      expect(calculateEnergyLabel(225, 'office')?.label).toBe('C');
      expect(calculateEnergyLabel(250, 'office')?.label).toBe('D');
      expect(calculateEnergyLabel(275, 'office')?.label).toBe('E');
      expect(calculateEnergyLabel(300, 'office')?.label).toBe('F');
      expect(calculateEnergyLabel(300.01, 'office')?.label).toBe('G');
    });
  });

  describe('education (onderwijs)', () => {
    it('classifies the full education ladder', () => {
      expect(calculateEnergyLabel(0, 'education')?.label).toBe('A+++++');
      expect(calculateEnergyLabel(50, 'education')?.label).toBe('A++++');
      expect(calculateEnergyLabel(100, 'education')?.label).toBe('A+++');
      expect(calculateEnergyLabel(150, 'education')?.label).toBe('A++');
      expect(calculateEnergyLabel(200, 'education')?.label).toBe('A+');
      expect(calculateEnergyLabel(235, 'education')?.label).toBe('A');
      expect(calculateEnergyLabel(260, 'education')?.label).toBe('B');
      expect(calculateEnergyLabel(295, 'education')?.label).toBe('C');
      expect(calculateEnergyLabel(330, 'education')?.label).toBe('D');
      expect(calculateEnergyLabel(360, 'education')?.label).toBe('E');
      expect(calculateEnergyLabel(395, 'education')?.label).toBe('F');
      expect(calculateEnergyLabel(395.01, 'education')?.label).toBe('G');
    });
  });

  describe('assembly (bijeenkomst)', () => {
    it('classifies BENG2 56 as A+++ (reference project 2786)', () => {
      expect(calculateEnergyLabel(56, 'assembly')?.label).toBe('A+++');
    });

    it('classifies the full assembly ladder', () => {
      expect(calculateEnergyLabel(0, 'assembly')?.label).toBe('A+++++');
      expect(calculateEnergyLabel(50, 'assembly')?.label).toBe('A++++');
      expect(calculateEnergyLabel(100, 'assembly')?.label).toBe('A+++');
      expect(calculateEnergyLabel(150, 'assembly')?.label).toBe('A++');
      expect(calculateEnergyLabel(200, 'assembly')?.label).toBe('A+');
      expect(calculateEnergyLabel(230, 'assembly')?.label).toBe('A');
      expect(calculateEnergyLabel(255, 'assembly')?.label).toBe('B');
      expect(calculateEnergyLabel(285, 'assembly')?.label).toBe('C');
      expect(calculateEnergyLabel(320, 'assembly')?.label).toBe('D');
      expect(calculateEnergyLabel(355, 'assembly')?.label).toBe('E');
      expect(calculateEnergyLabel(385, 'assembly')?.label).toBe('F');
      expect(calculateEnergyLabel(385.01, 'assembly')?.label).toBe('G');
    });
  });

  describe('retail (winkel)', () => {
    it('classifies the full retail ladder', () => {
      expect(calculateEnergyLabel(0, 'retail')?.label).toBe('A+++++');
      expect(calculateEnergyLabel(60, 'retail')?.label).toBe('A++++');
      expect(calculateEnergyLabel(120, 'retail')?.label).toBe('A+++');
      expect(calculateEnergyLabel(180, 'retail')?.label).toBe('A++');
      expect(calculateEnergyLabel(240, 'retail')?.label).toBe('A+');
      expect(calculateEnergyLabel(285, 'retail')?.label).toBe('A');
      expect(calculateEnergyLabel(315, 'retail')?.label).toBe('B');
      expect(calculateEnergyLabel(355, 'retail')?.label).toBe('C');
      expect(calculateEnergyLabel(395, 'retail')?.label).toBe('D');
      expect(calculateEnergyLabel(435, 'retail')?.label).toBe('E');
      expect(calculateEnergyLabel(475, 'retail')?.label).toBe('F');
      expect(calculateEnergyLabel(475.01, 'retail')?.label).toBe('G');
    });
  });

  describe('healthcare without beds (zorg zonder bedgebied)', () => {
    it('classifies the full healthcare ladder', () => {
      expect(calculateEnergyLabel(0, 'healthcare')?.label).toBe('A+++++');
      expect(calculateEnergyLabel(45, 'healthcare')?.label).toBe('A++++');
      expect(calculateEnergyLabel(90, 'healthcare')?.label).toBe('A+++');
      expect(calculateEnergyLabel(135, 'healthcare')?.label).toBe('A++');
      expect(calculateEnergyLabel(180, 'healthcare')?.label).toBe('A+');
      expect(calculateEnergyLabel(210, 'healthcare')?.label).toBe('A');
      expect(calculateEnergyLabel(230, 'healthcare')?.label).toBe('B');
      expect(calculateEnergyLabel(260, 'healthcare')?.label).toBe('C');
      expect(calculateEnergyLabel(295, 'healthcare')?.label).toBe('D');
      expect(calculateEnergyLabel(325, 'healthcare')?.label).toBe('E');
      expect(calculateEnergyLabel(355, 'healthcare')?.label).toBe('F');
      expect(calculateEnergyLabel(355.01, 'healthcare')?.label).toBe('G');
    });
  });

  describe('functions that fall back to the assembly table (aanname)', () => {
    it.each(['healthcare_beds', 'sport', 'lodging', 'cell'] as const)(
      '%s: uses the assembly (bijeenkomst) table',
      (fn) => {
        expect(calculateEnergyLabel(56, fn)?.label).toBe('A+++');
        expect(calculateEnergyLabel(0, fn)?.label).toBe('A+++++');
        expect(calculateEnergyLabel(385.01, fn)?.label).toBe('G');
      }
    );
  });

  describe('functions without a label', () => {
    it.each(['industrial', 'other'] as const)('%s has no energy label', (fn) => {
      expect(calculateEnergyLabel(50, fn)).toBeNull();
    });
  });
});
