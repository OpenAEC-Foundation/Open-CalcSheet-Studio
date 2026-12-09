import type { EnergyLabelClass } from '@openaec/energie';
import { domainColor } from '../../theme-tokens';

const TOKEN_BY_LABEL: Record<EnergyLabelClass, string> = {
  'A+++++': 'label-aplus5',
  'A++++': 'label-app',
  'A+++': 'label-aplus3',
  'A++': 'label-aplus2',
  'A+': 'label-aplus1',
  'A': 'label-a',
  'B': 'label-b',
  'C': 'label-c',
  'D': 'label-d',
  'E': 'label-e',
  'F': 'label-f',
  'G': 'label-g',
};

/** Display colour for an energy label class, read from the `--domain-label-*` tokens. */
export function labelColor(label: EnergyLabelClass): string {
  return domainColor(TOKEN_BY_LABEL[label]);
}
