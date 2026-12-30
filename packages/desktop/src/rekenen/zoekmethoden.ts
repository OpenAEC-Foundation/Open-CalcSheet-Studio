/**
 * Vier zoekmethoden van de optimalisatie (rekenen/optimalisatie.ts), naast het rooster,
 * verkennen, het genetisch algoritme, patroonzoeken en zoeken in twee lagen:
 *
 * - `afkoelen` (simulated annealing): willekeurige stappen, waarbij een slechtere stap in het
 *   begin vaak en later bijna nooit doorgaat. Zo komt het zoeken uit een plaatselijk dal.
 * - `gradient` (gradient descent): meet per variabele hoe het doel verandert en stapt in de
 *   richting van de sterkste daling, met een steeds kleinere stap.
 * - `convex`: benadert het doel en elke toets rond het beste punt met een machtsfunctie, lost
 *   dat convexe probleem op (op de rand van wat voldoet) en rekent de waarden eromheen na. Een
 *   keuzelijst past daar niet in: die loopt hij na als de maten niet verder komen.
 * - `exact`: rekent elke combinatie rond het beste punt door, één waarde lager en hoger per
 *   variabele. Is er geen betere, dan is het punt in zijn omgeving bewezen het beste.
 *
 * Alles werkt met de waarden die een variabele mag hebben, en elk punt rekent het blad echt
 * door: de benadering kiest alleen waar er gekeken wordt.
 */
import { vergelijkPunten, type Dimensie, type OptModel, type OptPunt } from "./optimalisatie.ts";

export interface ZoekOmgeving {
  model: OptModel;
  dims: readonly Dimensie[];
  start: number[];
  toeval: () => number;
  reken: (g: number[]) => Promise<OptPunt | null>;
  /** Deze combinaties komen eraan: ze mogen alvast rekenen. */
  alvast: (lijst: number[][]) => void;
}

const eindig = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const klem = (x: number, n: number) => Math.min(n - 1, Math.max(0, x));

/** Het hoofddoel, zo laag mogelijk; van een punt dat vooraf afviel de ondergrens. */
function doelVan(p: OptPunt, model: OptModel): number {
  const d = model.doelen[0];
  if (!d) return 0;
  const x = p.getallen[d.uitkomst] ?? p.ondergrenzen?.[`${d.uitkomst}_ogr`];
  return eindig(x) ? (d.richting === "max" ? -x : x) : Infinity;
}

/** Hoe ver een punt buiten wat voldoet ligt, als deel van de grens; 0 als het voldoet. */
export function overtreding(p: OptPunt, model: OptModel): number {
  if (p.geldig || p.reden === "duurder") return 0;
  let v = 0;
  const uc = p.uc ?? p.ondergrenzen?.UC_max_ogr;
  if (eindig(uc)) v = Math.max(v, uc / model.grens - 1);
  for (const c of model.voorwaarden) {
    const x = p.getallen[c.uitkomst];
    if (c.uit || !eindig(x)) continue;
    v = Math.max(v, (c.teken === "<=" ? x - c.grens : c.grens - x) / Math.max(1e-9, Math.abs(c.grens)));
  }
  return v > 0 ? v : 1;
}

/** Eén getal om stappen te wegen: het doel ten opzichte van `schaal`, met een toeslag voor wat niet voldoet. */
const gewicht = (p: OptPunt, model: OptModel, schaal: number) => {
  const v = overtreding(p, model);
  return doelVan(p, model) / schaal + (v > 0 ? 0.05 + 4 * v : 0);
};
const schaalVan = (p: OptPunt, model: OptModel) => {
  const x = Math.abs(doelVan(p, model));
  return Number.isFinite(x) && x > 0 ? x : 1;
};

export async function afkoelen(max: number, o: ZoekOmgeving): Promise<void> {
  const { dims, model, toeval, reken } = o;
  const vrij = dims.flatMap((d, k) => (d.waarden.length > 1 ? [k] : []));
  let g = [...o.start];
  let p = await reken(g);
  if (!p || !vrij.length) return;
  const schaal = schaalVan(p, model);
  for (let n = 1; n < max; n++) {
    const deel = n / max;
    const temperatuur = 0.12 * (0.01 ** deel);
    const h = [...g];
    const aantal = toeval() < 0.5 ? 1 : 2;
    for (let i = 0; i < aantal; i++) {
      const k = vrij[Math.min(vrij.length - 1, Math.floor(toeval() * vrij.length))];
      const m = dims[k].waarden.length;
      if (!dims[k].geordend) { h[k] = Math.min(m - 1, Math.floor(toeval() * m)); continue; }
      const bereik = Math.max(1, Math.round((m / 3) * (1 - deel)));
      h[k] = klem(h[k] + (toeval() < 0.5 ? -1 : 1) * (1 + Math.min(bereik - 1, Math.floor(toeval() * bereik))), m);
    }
    if (h.every((x, k) => x === g[k])) continue;
    const q = await reken(h);
    if (!q) return;
    const verschil = gewicht(q, model, schaal) - gewicht(p, model, schaal);
    if (verschil <= 0 || toeval() < Math.exp(-verschil / temperatuur)) {
      g = h;
      p = q;
    }
  }
}

/** De buur een waarde hoger, of aan de rand een lager, per variabele met een volgorde. */
const meetpunten = (g: readonly number[], dims: readonly Dimensie[]) =>
  dims.flatMap((d, k) => {
    if (!d.geordend || d.waarden.length < 2) return [];
    const s = g[k] + 1 < d.waarden.length ? 1 : -1;
    return [{ k, s, g: g.map((x, j) => (j === k ? x + s : x)) }];
  });

export async function gradient(max: number, o: ZoekOmgeving): Promise<void> {
  const { dims, model, reken } = o;
  const doel = model.doelen[0];
  let teller = 1;
  let g = [...o.start];
  let p = await reken(g);
  if (!p) return;
  const schaal = schaalVan(p, model);
  while (teller < max) {
    const hier = gewicht(p, model, schaal);
    const helling = dims.map(() => 0);
    const punten = meetpunten(g, dims);
    for (let i = 0; i < punten.length && teller < max; i++) {
      o.alvast(punten.slice(i, i + max - teller).map((m) => m.g));
      const q = await reken(punten[i].g);
      if (!q) return;
      teller++;
      const w = gewicht(q, model, schaal);
      // Per volle breedte van de variabele, zodat een fijne en een grove lijst even zwaar tellen.
      if (Number.isFinite(w) && Number.isFinite(hier)) helling[punten[i].k] = ((w - hier) / punten[i].s) * (dims[punten[i].k].waarden.length - 1);
    }
    // Aan de rand telt alleen een helling die naar binnen wijst.
    const naar = helling.map((h, k) => ((h > 0 && g[k] === 0) || (h < 0 && g[k] === dims[k].waarden.length - 1) ? 0 : -h));
    const grootste = Math.max(...naar.map(Math.abs));
    if (!(grootste > 0)) return;
    let verder = false;
    for (let deel = 0.5; teller < max; deel /= 2) {
      const h = g.map((x, k) => klem(Math.round(x + (naar[k] / grootste) * deel * (dims[k].waarden.length - 1)), dims[k].waarden.length));
      if (h.every((x, k) => x === g[k])) break;
      const q = await reken(h);
      if (!q) return;
      teller++;
      if (vergelijkPunten(q, p, doel) < 0) {
        g = h;
        p = q;
        verder = true;
        break;
      }
    }
    if (!verder) return;
  }
}

/**
 * Lineair programma: het minimum van `c·x` met `a[i]·x <= b[i]` en `0 <= x <= boven`. Kan niet
 * aan alles voldaan worden, dan telt het kleinst mogelijke tekort eerst.
 */
export function lineair(c: number[], a: number[][], b: number[], boven: number[]): number[] {
  const n = c.length;
  const rijen = [...a.map((r) => [...r, -1]), ...boven.map((_, k) => c.map((_, j) => (j === k ? 1 : 0)).concat(0))];
  const rechts = [...b, ...boven];
  const m = rijen.length;
  const T = rijen.map((r, i) => [...r, ...rijen.map((_, j) => (i === j ? 1 : 0)), rechts[i]]);
  const basis = rijen.map((_, i) => n + 1 + i);
  const breed = n + 1 + m;
  const straf = 1e4 * Math.max(1, ...c.map(Math.abs));
  const z = [...c, straf, ...rijen.map(() => 0), 0];
  const draai = (r: number, k: number) => {
    const d = T[r][k];
    T[r] = T[r].map((x) => x / d);
    for (const rij of [...T.filter((_, i) => i !== r), z]) {
      const f = rij[k];
      if (f) for (let j = 0; j <= breed; j++) rij[j] -= f * T[r][j];
    }
    basis[r] = k;
  };
  // Het tekort eerst in de basis als x = 0 niet voldoet.
  let laagste = -1;
  for (let i = 0; i < a.length; i++) if (T[i][breed] < 0 && (laagste < 0 || T[i][breed] < T[laagste][breed])) laagste = i;
  if (laagste >= 0) draai(laagste, n);
  for (let stap = 0; stap < 500; stap++) {
    // De eerste die helpt (Bland): zo loopt het nooit rond.
    const k = z.findIndex((x, j) => j < breed && x < -1e-9);
    if (k < 0) break;
    let r = -1;
    for (let i = 0; i < m; i++) {
      if (T[i][k] <= 1e-9) continue;
      const d = r < 0 ? -1 : T[i][breed] / T[i][k] - T[r][breed] / T[r][k];
      if (r < 0 || d < -1e-12 || (Math.abs(d) <= 1e-12 && basis[i] < basis[r])) r = i;
    }
    if (r < 0) break;
    draai(r, k);
  }
  const x = c.map(() => 0);
  basis.forEach((k, i) => { if (k < n) x[k] = Math.min(boven[k], Math.max(0, T[i][breed])); });
  return x;
}

export async function convex(max: number, o: ZoekOmgeving): Promise<void> {
  const { dims, model, reken } = o;
  const doel = model.doelen[0];
  let teller = 1;
  let g = [...o.start];
  let p = await reken(g);
  if (!p) return;
  /** De waarden als getal, op een logaritmische schaal als dat kan: dan is een machtsfunctie een rechte. */
  const as = dims.map((d) => {
    const w = d.waarden.map((x) => Number(x.replace(",", ".")));
    return w.every((x) => x > 0) ? w.map(Math.log) : w;
  });
  const vrij = dims.flatMap((d, k) => (d.geordend && !d.keuze && d.waarden.length > 1 && as[k].every(Number.isFinite) ? [k] : []));
  if (!doel) return;
  const begin = Math.max(1, ...vrij.map((k) => dims[k].waarden.length - 1)) / 2;
  let straal = begin;
  type Plan = (vanaf: OptPunt, g: number[], straal: number, aantal: number) => number[][];
  /**
   * Loopt de keuzelijsten na, elk met al haar waarden, en zegt of dat een beter punt gaf. Bij een
   * andere keuze horen andere maten (een zwaardere balk mag verder uit elkaar): `plan` geeft het
   * optimum daarvan, met de hellingen van het punt hier.
   */
  const keuzes = async (plan?: Plan): Promise<boolean> => {
    let raak = false;
    for (let k = 0; k < dims.length; k++) {
      if (vrij.includes(k)) continue;
      const vast = g;
      const lijst = dims[k].waarden.flatMap((_, i) => (i === vast[k] ? [] : [vast.map((x, j) => (j === k ? i : x))]));
      for (let i = 0; i < lijst.length && teller < max; i++) {
        o.alvast(lijst.slice(i, i + max - teller));
        const q = await reken(lijst[i]);
        if (!q) return false;
        teller++;
        const reeks: [number[], OptPunt][] = [[lijst[i], q]];
        for (const h of plan?.(q, lijst[i], begin * 2, 2) ?? []) {
          if (teller >= max) break;
          const r = await reken(h);
          if (!r) return false;
          teller++;
          reeks.push([h, r]);
        }
        for (const [h, r] of reeks) {
          if (vergelijkPunten(r, p!, doel) >= 0) continue;
          g = h;
          p = r;
          raak = true;
        }
      }
    }
    return raak;
  };
  if (!vrij.length) {
    while (teller < max && (await keuzes()));
    return;
  }
  while (teller < max) {
    const metingen: { k: number; dz: number; p: OptPunt }[] = [];
    const punten = meetpunten(g, dims).filter((m) => vrij.includes(m.k));
    for (let i = 0; i < punten.length && teller < max; i++) {
      const { k, s } = punten[i];
      o.alvast(punten.slice(i, i + max - teller).map((m) => m.g));
      const q = await reken(punten[i].g);
      if (!q) return;
      teller++;
      if (eindig(q.getallen[doel.uitkomst])) metingen.push({ k, dz: as[k][g[k] + s] - as[k][g[k]], p: q });
    }
    const hier: OptPunt = p;
    if (!metingen.length || !eindig(hier.getallen[doel.uitkomst])) return;
    /** Waarde en helling van een uitkomst rond dit punt; logaritmisch als alles boven nul ligt. */
    const lijn = (lees: (q: OptPunt) => number | null | undefined) => {
      const y0 = lees(hier);
      const y = metingen.map((m) => lees(m.p));
      if (!eindig(y0) || !y.every(eindig)) return null;
      const log = y0 > 0 && (y as number[]).every((x) => x > 0);
      const f = log ? Math.log : (x: number) => x;
      return { log, y0: f(y0), helling: (y as number[]).map((x, i) => (f(x) - f(y0)) / metingen[i].dz) };
    };
    const kosten = lijn((q) => q.getallen[doel.uitkomst]);
    if (!kosten) return;
    const teken = doel.richting === "max" ? -1 : 1;
    const a: number[][] = [];
    /** De ruimte tot elke grens, gerekend vanaf een punt. */
    const ruimte: ((q: OptPunt) => number)[] = [];
    const eis = (lees: (q: OptPunt) => number | null | undefined, grens: number, omlaag = false) => {
      const l = lijn(lees);
      if (!l || (l.log && !(grens > 0))) return;
      a.push(l.helling.map((h) => (omlaag ? -h : h)));
      ruimte.push((q) => {
        const y = lees(q);
        const nu = q === hier || !eindig(y) || (l.log && !(y > 0)) ? l.y0 : l.log ? Math.log(y) : y;
        const r = (l.log ? Math.log(grens) : grens) - nu;
        return omlaag ? -r : r;
      });
    };
    eis((q) => q.uc, model.grens);
    // Elke UC apart: een toets die nu niet maatgevend is, kan het bij een andere maat worden. Een
    // UC boven de maatgevende telt in het oordeel van het blad niet mee, en hier dus ook niet.
    const gedekt = (naam: string) => [hier, ...metingen.map((m) => m.p)].every((q) => eindig(q.uc) && !(q.getallen[naam] > q.uc + 1e-6));
    for (const naam of Object.keys(hier.getallen)) {
      if (/(^|\.)UC(_|$)/.test(naam) && gedekt(naam)) eis((q) => q.getallen[naam], model.grens);
    }
    for (const c of model.voorwaarden) if (!c.uit) eis((q) => q.getallen[c.uitkomst], c.grens, c.teken === ">=");

    const plan: Plan = (vanaf, g, straal, aantal) => {
      const b = ruimte.map((r) => r(vanaf));
      // Het bereik per variabele: `straal` waarden naar beide kanten.
      const onder = metingen.map(({ k }) => as[k][klem(g[k] - Math.ceil(straal), as[k].length)] - as[k][g[k]]);
      const boven = metingen.map(({ k }) => as[k][klem(g[k] + Math.ceil(straal), as[k].length)] - as[k][g[k]]);
      const c = kosten.helling.map((h) => teken * h);
      const x = lineair(c, a, b.map((r, i) => r - a[i].reduce((s, h, j) => s + h * onder[j], 0)), onder.map((v, j) => boven[j] - v)).map((v, j) => v + onder[j]);

      // Het optimum ligt tussen twee waarden: elke combinatie van de waarde eronder en erboven,
      // eerst wat volgens de benadering voldoet, en daarvan het beste doel.
      let rond: { g: number[]; d: number[] }[] = [{ g: [...g], d: metingen.map(() => 0) }];
      metingen.forEach(({ k }, j) => {
        const z = as[k][g[k]] + x[j];
        let hoog = as[k].findIndex((w) => w >= z - 1e-9);
        if (hoog < 0) hoog = as[k].length - 1;
        const paar = Math.abs(as[k][hoog] - z) < 1e-9 || hoog === 0 ? [hoog] : [hoog - 1, hoog];
        const dichtst = paar.length > 1 && Math.abs(as[k][paar[0]] - z) < Math.abs(as[k][paar[1]] - z) ? paar[0] : paar[paar.length - 1];
        const keuze = rond.length * paar.length > 256 ? [dichtst] : paar;
        rond = rond.flatMap((r) => keuze.map((i) => ({ g: r.g.map((v, n) => (n === k ? i : v)), d: r.d.map((v, n) => (n === j ? as[k][i] - as[k][g[k]] : v)) })));
      });
      const inproduct = (u: number[], v: number[]) => u.reduce((s, w, i) => s + w * v[i], 0);
      return rond
        .map((r) => ({ g: r.g, tekort: Math.max(0, ...a.map((h, i) => inproduct(h, r.d) - b[i])), doel: inproduct(c, r.d) }))
        .filter((r) => r.g.some((v, k) => v !== g[k]))
        .sort((u, v) => (u.tekort > 1e-6 || v.tekort > 1e-6 ? u.tekort - v.tekort : 0) || u.doel - v.doel)
        .slice(0, aantal)
        .map((r) => r.g);
    };
    const lijst = plan(hier, g, straal, 6);
    let beter: { g: number[]; p: OptPunt } | undefined;
    for (let i = 0; i < lijst.length && teller < max; i++) {
      o.alvast(lijst.slice(i, i + max - teller));
      const q = await reken(lijst[i]);
      if (!q) return;
      teller++;
      if (vergelijkPunten(q, beter?.p ?? p, doel) < 0) beter = { g: lijst[i], p: q };
    }
    // Een meetpunt kan zelf al beter zijn dan het voorstel.
    for (const m of metingen) if (vergelijkPunten(m.p, beter?.p ?? p, doel) < 0) beter = { g: punten.find((q) => q.k === m.k)!.g, p: m.p };
    if (beter) {
      g = beter.g;
      p = beter.p;
    } else if (straal > 1) {
      straal /= 2;
    } else {
      if (!(await keuzes(plan))) return;
      straal = begin;
    }
  }
}

/** Geeft terug of de hele omgeving van het beste punt is doorgerekend. */
export async function exact(max: number, o: ZoekOmgeving): Promise<boolean> {
  const { dims, model, reken } = o;
  let teller = 1;
  let g = [...o.start];
  let p = await reken(g);
  if (!p) return false;
  for (;;) {
    // Eerst één variabele anders, dan twee, enzovoort; nooit meer combinaties dan er nog mogen.
    let laag: { g: number[]; vanaf: number }[] = [{ g, vanaf: 0 }];
    let beter = false;
    while (laag.length && !beter) {
      const volgende: { g: number[]; vanaf: number }[] = [];
      vul: for (const { g: h, vanaf } of laag) {
        for (let k = vanaf; k < dims.length; k++) {
          const waarden = dims[k].geordend ? [h[k] - 1, h[k] + 1] : dims[k].waarden.map((_, i) => i).filter((i) => i !== h[k]);
          for (const w of waarden) {
            if (w < 0 || w >= dims[k].waarden.length) continue;
            volgende.push({ g: h.map((x, j) => (j === k ? w : x)), vanaf: k + 1 });
            if (volgende.length > max) break vul;
          }
        }
      }
      for (let i = 0; i < volgende.length; i++) {
        if (teller >= max) return false;
        o.alvast(volgende.slice(i, i + max - teller).map((x) => x.g));
        const q = await reken(volgende[i].g);
        if (!q) return false;
        teller++;
        if (vergelijkPunten(q, p, model.doelen[0]) < 0) {
          g = volgende[i].g;
          p = q;
          beter = true;
          break;
        }
      }
      laag = volgende;
    }
    if (!beter) return true;
  }
}
