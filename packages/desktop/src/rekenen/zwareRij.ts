/**
 * De wachtrij van de zware berekeningen bij Open FEM Studio (docs/varianten.md, "Narekenen").
 *
 * Een niet-lineaire berekening duurt minuten en vraagt ruim 1 GB. Een blad met zes varianten
 * vroeg er zes tegelijk, en met meer in één proces liep het geheugen vol. Hier rekent er een
 * begrensd aantal; de rest wacht. Wat optimaliseren vraagt gaat voor, en de bladen houden er
 * een plek voor vrij.
 *
 * Zuiver, zonder React of Tauri: scripts/check-optimalisatie.mjs laadt dit in Node.
 */
export interface ZwareRij {
  /** Rekent `werk` zodra er plek is. `voor`: gaat vóór wat zonder `voor` wacht. */
  doe<T>(groep: string, voor: boolean, werk: () => Promise<T>): Promise<T>;
  /** Wat van deze groep nog wacht, begint niet meer: `doe` gooit dan. Wat loopt, loopt door. */
  vervalt(groep: string): void;
}

/** De plekken voor de bladen zelf: is er meer dan één, dan blijft er een over voor optimaliseren. */
export const plekkenBlad = (totaal: number) => Math.max(1, Math.ceil(totaal / 2));

export function zwareRij(totaal: number): ZwareRij {
  interface Wacht { groep: string; voor: boolean; begin: () => void; weg: () => void }
  let rij: Wacht[] = [];
  let loopt = 0;
  let looptBlad = 0;
  const pomp = () => {
    while (loopt < totaal) {
      let i = rij.findIndex((w) => w.voor);
      if (i < 0 && looptBlad < plekkenBlad(totaal)) i = rij.findIndex((w) => !w.voor);
      if (i < 0) return;
      const [w] = rij.splice(i, 1);
      loopt++;
      if (!w.voor) looptBlad++;
      w.begin();
    }
  };
  return {
    doe<T>(groep: string, voor: boolean, werk: () => Promise<T>) {
      return new Promise<T>((ok, fout) => {
        const begin = () => {
          void Promise.resolve().then(werk).then(ok, fout).finally(() => {
            loopt--;
            if (!voor) looptBlad--;
            pomp();
          });
        };
        rij.push({ groep, voor, begin, weg: () => fout(new Error("afgebroken")) });
        pomp();
      });
    },
    vervalt(groep) {
      const weg = rij.filter((w) => w.groep === groep);
      rij = rij.filter((w) => w.groep !== groep);
      for (const w of weg) w.weg();
    },
  };
}
