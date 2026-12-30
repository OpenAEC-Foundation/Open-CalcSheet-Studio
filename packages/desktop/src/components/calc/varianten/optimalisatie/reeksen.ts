/**
 * Rekenwerk achter de grafieken per keuze (zoals het paaltype): hoe de beste van elke keuze
 * verbetert, en waaruit het bedrag bestaat. Zuiver, zonder React: scripts/check-optimalisatie.mjs
 * laadt dit in Node.
 */
import { vergelijkPunten, type OptDoel, type OptPunt, type OptStand, type OptStap } from "../../../../rekenen/optimalisatie.ts";

export interface Zoekdeel { punten: readonly OptPunt[]; stappen: readonly OptStap[] }

export interface Reeks {
  /** De keuze, zoals "5" bij het paaltype. */
  w: string;
  /** Het beste hoofddoel na elke bekeken combinatie van deze keuze; null zolang er niets voldoet. */
  verloop: (number | null)[];
  /** Het beste hoofddoel tot nu toe. */
  eind?: number;
  /** Zoveel combinaties geleden kwam de laatste verbetering. */
  stil: number;
}

/** Per keuze van `veld` het verloop van de beste, over alle delen van het zoeken achter elkaar. */
export function reeksenPer(delen: readonly Zoekdeel[], veld: string, keuzes: readonly string[], doel: OptDoel | undefined): Reeks[] {
  const per = new Map(keuzes.map((w) => [w, { gezien: new Set<OptPunt>(), beste: undefined as OptPunt | undefined, verloop: [] as (number | null)[], laatst: 0 }]));
  if (!doel) return [];
  for (const { punten, stappen } of delen) {
    for (const s of stappen) {
      const p = punten[s.p];
      const r = per.get(p.waarden[veld] ?? "");
      if (!r || r.gezien.has(p)) continue;
      r.gezien.add(p);
      if (p.geldig && (!r.beste || vergelijkPunten(p, r.beste, doel) < 0)) {
        r.beste = p;
        r.laatst = r.verloop.length;
      }
      r.verloop.push(r.beste ? r.beste.getallen[doel.uitkomst] : null);
    }
  }
  return keuzes.map((w) => {
    const r = per.get(w)!;
    return { w, verloop: r.verloop, ...(r.beste ? { eind: r.beste.getallen[doel.uitkomst] } : {}), stil: r.verloop.length ? r.verloop.length - 1 - r.laatst : 0 };
  });
}

export interface Opbouwdeel { id: string; namen: readonly string[] }

/** De delen van een bedrag opgeteld; leeg als het blad ze niet noemt. */
export function opbouwVan(getallen: Record<string, number>, delen: readonly Opbouwdeel[]): { id: string; bedrag: number }[] {
  if (!delen.some((d) => d.namen.some((n) => Number.isFinite(getallen[n])))) return [];
  return delen.map((d) => ({ id: d.id, bedrag: d.namen.reduce((s, n) => s + (Number.isFinite(getallen[n]) ? getallen[n] : 0), 0) }));
}

/**
 * Zoektochten die tegelijk lopen in één beeld: elke nieuwe stap komt achteraan, met de beste over
 * alle zoektochten tot dan. `eerder` is wat er al gevonden was.
 */
export class Samenloop {
  punten: OptPunt[] = [];
  stappen: OptStap[] = [];
  private beste: number | undefined;
  private gelezen = new Map<string, { stappen: number; plek: Map<number, number> }>();
  private doel: OptDoel | undefined;
  constructor(doel: OptDoel | undefined, eerder?: Zoekdeel) {
    this.doel = doel;
    if (!eerder) return;
    this.punten = [...eerder.punten];
    this.stappen = [...eerder.stappen];
    this.beste = eerder.stappen[eerder.stappen.length - 1]?.beste;
  }
  neem(naam: string, stand: Pick<OptStand, "punten" | "stappen">): void {
    if (!this.gelezen.has(naam)) this.gelezen.set(naam, { stappen: 0, plek: new Map() });
    const l = this.gelezen.get(naam)!;
    const [punten, stappen] = [stand.punten ?? [], stand.stappen ?? []];
    for (; l.stappen < stappen.length; l.stappen++) {
      const { beste: _eigen, ...s } = stappen[l.stappen];
      let i = l.plek.get(s.p);
      if (i === undefined) {
        i = this.punten.push(punten[s.p]) - 1;
        l.plek.set(s.p, i);
      }
      const p = this.punten[i];
      if (p.geldig && (this.beste === undefined || vergelijkPunten(p, this.punten[this.beste], this.doel) < 0)) this.beste = i;
      this.stappen.push({ ...s, p: i, ...(this.beste !== undefined ? { beste: this.beste } : {}) });
    }
  }
}
