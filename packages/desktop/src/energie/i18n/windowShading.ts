import type { WindowShadingType } from '@openaec/energie';

/**
 * The i18n key that labels a window shading type. Used by the window
 * editor, the properties panel and the on-screen report (`ReportView`), so
 * a type reads the same in all three. The printed report
 * (`src/core/report/ReportTemplate.ts`) is the deliberate exception: it
 * builds its HTML from its own hardcoded Dutch strings rather than i18n, so
 * it keeps a separate `windowShadingLabels` map there. The two lists must
 * stay in step — a shading type added here needs a matching entry there.
 */
export const windowShadingLabelKeys: Record<WindowShadingType, string> = {
  none: 'dialog.window.shadingNone',
  interior_manual: 'dialog.window.shadingInteriorManual',
  exterior_manual: 'dialog.window.shadingExteriorManual',
  exterior_automatic: 'dialog.window.shadingExteriorAutomatic',
  fixed_overhang: 'dialog.window.shadingFixedOverhang',
};
