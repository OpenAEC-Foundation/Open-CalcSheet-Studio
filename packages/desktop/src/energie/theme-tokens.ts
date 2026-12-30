/**
 * Een vaste kleur van de energieschermen (`--domain-*` in energie.css): grafiekreeksen,
 * de schaal van het energielabel, de vlakken in 3D en de materialen. Die kleuren zijn in
 * elk thema dezelfde. Lees ze bij het tekenen, dan is de stijl er zeker.
 */
export function domainColor(name: string): string {
  if (typeof document === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(`--domain-${name}`).trim();
}
