/**
 * Past een module bij deze app? Een module in de bibliotheek noemt de oudste app waarin hij
 * werkt (`minimaleAppVersie`, jaar.week.nummer). Het beleid:
 *
 *   • geen minimum (leeg of afwezig, zoals in oudere catalogi): de module past;
 *   • een minimum dat geen versie is: de module past niet, want de eis is onbekend;
 *   • de app kent zijn eigen versie niet (alleen in proeven): de module past.
 */

const VERSIE = /^\d+(\.\d+){0,2}$/;

/** Versies als jaar.week.nummer vergelijken, per deel als getal: negatief als a ouder is dan b. */
export function vergelijkVersie(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

let appVersie = "";

/** De versie van de app; main.tsx zet hem bij de start. */
export function zetAppVersie(versie: string): void {
  appVersie = versie;
}

export const huidigeAppVersie = (): string => appVersie;

/** Of een module met dit minimum in deze app werkt. */
export function pastBijApp(minimaleAppVersie: string | undefined | null, app: string = appVersie): boolean {
  const eis = (minimaleAppVersie ?? "").trim().replace(/^v/, "");
  if (!eis) return true;
  if (!VERSIE.test(eis)) return false;
  if (!VERSIE.test(app)) return true;
  return vergelijkVersie(app, eis) >= 0;
}

/** De melding bij een module die een nieuwere app vraagt; in het Engels, voor de API en het logboek. */
export function teOudMelding(minimaleAppVersie: string, app: string = appVersie): string {
  return `Needs Open CalcSheet Studio ${minimaleAppVersie} or newer; this is ${app || "an unknown version"}. Update the app first.`;
}
