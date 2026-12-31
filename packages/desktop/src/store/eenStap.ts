import { useProjectStore } from "./projectStore";

/**
 * Voert `doe` uit als één stap in de geschiedenis: elke store-actie zet een eigen stap, maar een
 * samengestelde wijziging (een template, de maten van een heel onderdeel) hoort in één keer
 * ongedaan te maken. Alleen de eerste nieuwe stap (de stand van ervoor) blijft.
 */
export function inEenStap<T>(doe: () => T): T {
  const voor = new Set(useProjectStore.getState().verleden);
  try {
    return doe();
  } finally {
    useProjectStore.setState((s) => {
      const eerste = s.verleden.findIndex((p) => !voor.has(p));
      return eerste < 0 ? {} : { verleden: s.verleden.filter((p, i) => voor.has(p) || i === eerste) };
    });
  }
}

/**
 * Als `inEenStap`, voor een handeling die langer duurt (slepen): roep het resultaat aan als zij
 * klaar is. Alle stappen van ertussen worden er dan één.
 */
export function beginEenStap(): () => void {
  const voor = new Set(useProjectStore.getState().verleden);
  return () => useProjectStore.setState((s) => {
    const eerste = s.verleden.findIndex((p) => !voor.has(p));
    return eerste < 0 ? {} : { verleden: s.verleden.filter((p, i) => voor.has(p) || i === eerste) };
  });
}
