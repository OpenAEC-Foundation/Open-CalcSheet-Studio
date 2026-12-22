/**
 * Wat het zoekbeeld telt: hoeveel er bekeken, afgevallen en doorgerekend is tot en met een stap.
 * Zuiver, zonder React: scripts/check-optimalisatie.mjs laadt dit in Node.
 */
import { score, type Fase, type OptModel, type OptPunt, type OptStap } from "../../../../rekenen/optimalisatie.ts";
import { toetsNamen } from "./modelHulp.ts";

export interface ZoekTelling {
  /** Verschillende combinaties, met wat op de ondergrens afviel erbij. */
  bekeken: number;
  duurder: number;
  zeker: number;
  gerekend: number;
  nietGeldig: number;
  geldig: number;
  /** De toets die het vaakst niet voldoet. */
  oorzaak?: string;
  perFase: Partial<Record<Fase, number>>;
  /** Hoeveel beter dan de eerste die voldeed, als deel daarvan. */
  winst: number;
}

/** De toets die bij een combinatie het verst over de grens gaat. */
export function oorzaakVan(p: OptPunt, model: OptModel): string | undefined {
  let naam: string | undefined;
  let meest = 0;
  for (const n of toetsNamen(p.getallen)) {
    if (n === "UC_max") continue;
    const grens = model.voorwaarden.find((c) => c.uitkomst === n && !c.uit)?.grens ?? model.grens;
    const over = p.getallen[n] / grens;
    if (over > 1 && over > meest) [naam, meest] = [n, over];
  }
  return naam;
}

export function telStand(punten: readonly OptPunt[], stappen: readonly OptStap[], n: number, model: OptModel): ZoekTelling {
  const gezien = new Set<number>();
  const oorzaken = new Map<string, number>();
  const uit: ZoekTelling = { bekeken: 0, duurder: 0, zeker: 0, gerekend: 0, nietGeldig: 0, geldig: 0, perFase: {}, winst: 0 };
  const doel = model.doelen[0];
  let eerste: number | undefined;
  for (let i = 0; i < Math.min(n, stappen.length); i++) {
    const s = stappen[i];
    if (gezien.has(s.p)) continue;
    gezien.add(s.p);
    uit.perFase[s.fase] = (uit.perFase[s.fase] ?? 0) + 1;
    const p = punten[s.p];
    uit.bekeken++;
    if (p.reden === "duurder") uit.duurder++;
    else if (p.reden === "zeker") uit.zeker++;
    else {
      uit.gerekend++;
      if (p.geldig) {
        uit.geldig++;
        eerste ??= s.p;
      } else {
        uit.nietGeldig++;
        const o = oorzaakVan(p, model);
        if (o) oorzaken.set(o, (oorzaken.get(o) ?? 0) + 1);
      }
    }
  }
  const beste = n > 0 ? stappen[Math.min(n, stappen.length) - 1]?.beste : undefined;
  if (beste !== undefined && eerste !== undefined && doel) {
    const [a, b] = [score(punten[eerste], doel), score(punten[beste], doel)];
    if (Math.abs(a) > 0 && Number.isFinite(a - b)) uit.winst = Math.abs(a - b) / Math.abs(a);
  }
  const vaakst = [...oorzaken].sort((a, b) => b[1] - a[1])[0];
  if (vaakst) uit.oorzaak = vaakst[0];
  return uit;
}
