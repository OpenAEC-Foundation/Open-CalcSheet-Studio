// ============================================================
// Open Energy Studio – the TOjuli exemption reason as a translation key
// ============================================================
//
// The engine decides WHY a project is exempt from the TOjuli requirement
// (`toJuliExemptionReason`); this maps that reason onto the translation key
// the views show next to the "not applicable" badge, so the results view,
// the preview panel and the report all name the same reason.

import type { IProject } from '@openaec/energie';
import { toJuliExemptionReason } from '@openaec/energie';

export type ToJuliReasonKey =
  | 'results.toJuliNonResidential'
  | 'results.toJuliCooling';

/**
 * The translation key for the reason TOjuli does not apply, or `null` when
 * the requirement does apply and there is no reason to show.
 */
export function toJuliReasonKey(project: IProject): ToJuliReasonKey | null {
  const reason = toJuliExemptionReason(project);
  if (reason === null) return null;
  return reason === 'nonResidential'
    ? 'results.toJuliNonResidential'
    : 'results.toJuliCooling';
}
