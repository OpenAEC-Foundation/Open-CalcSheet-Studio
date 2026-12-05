/**
 * De grafieken van de samenvatting van de varianten op papier (VariantenAfdruk.tsx,
 * docs/varianten.md):
 *
 *   - **kosten tegen UC**: elke doorgerekende combinatie van een zoektocht en elke variant,
 *     met de maatgevende UC naar rechts en het doel (de kosten) omhoog. Wat voldoet, is
 *     gevuld; wat niet voldoet, open. De grens van de UC is een streeplijn, en de
 *     goedkoopste die voldoet, het optimum, heeft een ring;
 *   - **verloop**: bij het genetisch algoritme per generatie het beste doel dat tot dan
 *     voldoet.
 *
 * Inline SVG zonder bibliotheek, als tekst: zo staat dezelfde grafiek op het scherm, in de
 * PDF en in de controle (scripts/check-varianten.mjs). Zwart en grijs met één accent, en
 * de vorm zegt wat de kleur zegt, zodat de grafiek ook zwart-wit leesbaar is. Alle tekst
 * komt van buiten, in de taal van de afdruk.
 *
 * Zuiver, zonder React: scripts/check-varianten.mjs laadt dit in Node.
 */
import type { Varianten } from "../../../store/varianten.ts";
import { voldoetAan } from "../../../rekenen/varianten.ts";
import type { Resultaat } from "../bladLezen.ts";

/** Een punt in de grafiek kosten tegen UC. */
export interface GrafiekPunt {
  uc: number;
  doel: number;
  voldoet: boolean;
  /** `zoek`: een combinatie van een zoektocht; `variant`: het blad of een variant, met naam. */
  soort: "zoek" | "variant";
  label?: string;
}

/** Wat een uitkomst van het blad of een variant voor de grafiek levert (`VariantUitkomst`). */
export interface KolomVoorGrafiek {
  resultaat: Pick<Resultaat, "uc" | "voldoet" | "nietGetoetst">;
  getallen: Record<string, number>;
  /** Een regel met een fout: dan voldoet de kolom niet. */
  fout?: string;
}

export interface GrafiekGegevens {
  doel: string;
  grens: number;
  punten: GrafiekPunt[];
  /** De index in `punten` van de goedkoopste die voldoet. */
  optimum?: number;
}

const eindig = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);

/**
 * Het doel van de samenvatting: dat van de laatste zoekopdracht, anders dat van een
 * zoektocht, anders de eerste uitkomst in de tabel die bij het blad een getal is.
 */
export function doelVan(vs: Varianten, blad?: Pick<KolomVoorGrafiek, "getallen"> | null): string | undefined {
  if (vs.zoek?.doel) return vs.zoek.doel;
  const uitZoektocht = vs.lijst.find((v) => v.zoektocht)?.zoektocht?.doel;
  if (uitZoektocht) return uitZoektocht;
  return vs.uitkomsten.find((n) => eindig(blad?.getallen[n]));
}

/**
 * De punten van de grafiek kosten tegen UC: eerst de combinaties van elke zoektocht op dit
 * doel, dan het blad (`bladNaam`) en de varianten met hun naam. Een punt zonder UC of
 * zonder doel valt weg. Het blad en een variant voldoen zoals bij optimaliseren
 * (`voldoetAan` bij de grens). Het optimum is de goedkoopste die voldoet; bij gelijke
 * kosten het blad of een variant boven een combinatie van een zoektocht.
 */
export function grafiekGegevens(
  vs: Varianten,
  kolommen: ReadonlyMap<string, KolomVoorGrafiek | null | undefined>,
  doel: string,
  bladNaam: string,
): GrafiekGegevens {
  const punten: GrafiekPunt[] = [];
  let grens = vs.zoek?.grens ?? 1;
  for (const v of vs.lijst) {
    const z = v.zoektocht;
    if (!z || z.doel !== doel) continue;
    grens = z.grens;
    for (const p of z.punten) if (eindig(p.uc) && eindig(p.doel)) punten.push({ uc: p.uc, doel: p.doel, voldoet: p.voldoet, soort: "zoek" });
  }
  const kolom = (id: string, label: string) => {
    const k = kolommen.get(id);
    const uc = k?.resultaat.uc;
    if (!k || !eindig(uc) || !eindig(k.getallen[doel])) return;
    punten.push({ uc, doel: k.getallen[doel], voldoet: !k.fout && voldoetAan(k.resultaat, grens), soort: "variant", label });
  };
  kolom("", bladNaam);
  for (const v of vs.lijst) kolom(v.id, v.naam);
  let optimum: number | undefined;
  punten.forEach((p, i) => {
    if (!p.voldoet) return;
    const o = optimum === undefined ? undefined : punten[optimum];
    if (!o || p.doel < o.doel || (p.doel === o.doel && p.soort === "variant" && o.soort === "zoek")) optimum = i;
  });
  return { doel, grens, punten, ...(optimum !== undefined ? { optimum } : {}) };
}

/** De teksten in de grafiek, in de taal van de afdruk. */
export interface GrafiekTeksten {
  titel: string;
  xAs: string;
  yAs: string;
  voldoet: string;
  voldoetNiet: string;
  variant: string;
  optimum: string;
  /** Bij de streeplijn, met de grens erin: "UC = 1,00". */
  grens: string;
}

export interface VerloopTeksten {
  titel: string;
  xAs: string;
  yAs: string;
}

/** Tekst veilig in SVG. */
export function xml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Een getal zoals de taal het schrijft: 1 234,5 of 1,234.5. */
export function getalTekst(x: number, taal: string, decimalen: number): string {
  try {
    return new Intl.NumberFormat(taal || "en", { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen }).format(x);
  } catch {
    return x.toFixed(decimalen);
  }
}

/** Mooie verdeling van een as: stappen van 1, 2 of 5 maal een macht van tien, ongeveer `n` stuks. */
export function asVerdeling(min: number, max: number, n = 5): { van: number; tot: number; stap: number; decimalen: number } {
  if (!(max > min)) {
    const d = Math.abs(min) * 0.1 || 1;
    [min, max] = [min - d, max + d];
  }
  const ruw = (max - min) / n;
  const macht = 10 ** Math.floor(Math.log10(ruw));
  const f = ruw / macht;
  const stap = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * macht;
  const decimalen = Math.max(0, -Math.floor(Math.log10(stap) + 1e-9));
  return { van: Math.floor(min / stap + 1e-9) * stap, tot: Math.ceil(max / stap - 1e-9) * stap, stap, decimalen };
}

const B = 680;
const RAND = { links: 74, rechts: 22, boven: 34, onder: 46 };
const INKT = "#222";
const GRIJS = "#8a8a8a";
const LICHT = "#d9d9d9";
const ACCENT = "#c2410c";
const VOLDOET = "#2f6b4f";
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Het assenkruis met rasterlijnen, getallen en astitels; geeft de omrekening naar beeldpunten. */
function assen(
  h: number,
  x: ReturnType<typeof asVerdeling>,
  y: ReturnType<typeof asVerdeling>,
  taal: string,
  xAs: string,
  yAs: string,
  xTekst: (v: number) => string = (v) => getalTekst(v, taal, x.decimalen),
) {
  const [x0, x1, y0, y1] = [RAND.links, B - RAND.rechts, h - RAND.onder, RAND.boven];
  const px = (v: number) => r1(x0 + ((v - x.van) / (x.tot - x.van || 1)) * (x1 - x0));
  const py = (v: number) => r1(y0 - ((v - y.van) / (y.tot - y.van || 1)) * (y0 - y1));
  const delen: string[] = [];
  for (let v = y.van, i = 0; v <= y.tot + y.stap / 1e6 && i < 30; v += y.stap, i++) {
    delen.push(`<line x1="${x0}" y1="${py(v)}" x2="${x1}" y2="${py(v)}" stroke="${LICHT}" stroke-width="0.6"/>`);
    delen.push(`<text x="${x0 - 6}" y="${py(v) + 3.5}" text-anchor="end">${xml(getalTekst(v, taal, y.decimalen))}</text>`);
  }
  for (let v = x.van, i = 0; v <= x.tot + x.stap / 1e6 && i < 30; v += x.stap, i++) {
    delen.push(`<line x1="${px(v)}" y1="${y0}" x2="${px(v)}" y2="${y0 + 4}" stroke="${INKT}" stroke-width="0.8"/>`);
    delen.push(`<text x="${px(v)}" y="${y0 + 15}" text-anchor="middle">${xml(xTekst(v))}</text>`);
  }
  delen.push(`<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="${INKT}" stroke-width="1"/>`);
  delen.push(`<line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${INKT}" stroke-width="1"/>`);
  delen.push(`<text x="${(x0 + x1) / 2}" y="${h - 8}" text-anchor="middle">${xml(xAs)}</text>`);
  delen.push(`<text x="14" y="${(y0 + y1) / 2}" text-anchor="middle" transform="rotate(-90 14 ${(y0 + y1) / 2})">${xml(yAs)}</text>`);
  return { delen, px, py, x0, x1, y0, y1 };
}

const kop = (h: number, label: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${B} ${h}" width="100%" role="img" aria-label="${xml(label)}" font-size="11" fill="${INKT}" class="print-varianten-svg">`;

/** Een merkteken: rondje voor een combinatie, vierkantje voor het blad of een variant; gevuld als het voldoet. */
function merk(p: GrafiekPunt, x: number, y: number): string {
  const data = `data-punt="${p.soort}" data-voldoet="${p.voldoet ? "ja" : "nee"}"${p.label ? ` data-label="${xml(p.label)}"` : ""}`;
  if (p.soort === "zoek") {
    return p.voldoet
      ? `<circle ${data} cx="${x}" cy="${y}" r="2.8" fill="${VOLDOET}" fill-opacity="0.75"/>`
      : `<circle ${data} cx="${x}" cy="${y}" r="2.8" fill="none" stroke="${GRIJS}" stroke-width="0.9"/>`;
  }
  const s = 4;
  return `<rect ${data} x="${r1(x - s)}" y="${r1(y - s)}" width="${2 * s}" height="${2 * s}" fill="${p.voldoet ? INKT : "#fff"}" stroke="${INKT}" stroke-width="1.2"/>`
    + `<text x="${r1(x + 7)}" y="${r1(y - 6)}" font-size="10">${xml(p.label ?? "")}</text>`;
}

/**
 * De grafiek kosten tegen UC als SVG-tekst. Een UC boven drie keer de grens staat op de
 * rand, zodat een paar slechte combinaties de rest niet in een hoek drukken. Zonder punten:
 * een lege tekst.
 */
export function spreidingSvg(g: GrafiekGegevens, teksten: GrafiekTeksten, taal: string): string {
  if (g.punten.length === 0) return "";
  const h = 300;
  const plafond = Math.max(3 * g.grens, 1);
  const ucMax = Math.min(plafond, Math.max(g.grens * 1.1, ...g.punten.map((p) => p.uc)));
  const x = asVerdeling(0, ucMax, 6);
  const doelen = g.punten.map((p) => p.doel);
  const [dMin, dMax] = [Math.min(...doelen), Math.max(...doelen)];
  const marge = (dMax - dMin) * 0.06 || Math.abs(dMax) * 0.05 || 1;
  const y = asVerdeling(dMin - marge, dMax + marge, 5);
  const a = assen(h, x, y, taal, teksten.xAs, teksten.yAs);
  const delen = [kop(h, teksten.titel)];
  // Het gebied waarin de UC binnen de grens blijft, licht getint.
  const gx = a.px(Math.min(g.grens, x.tot));
  delen.push(`<rect x="${a.x0}" y="${a.y1}" width="${r1(gx - a.x0)}" height="${r1(a.y0 - a.y1)}" fill="${VOLDOET}" fill-opacity="0.06"/>`);
  delen.push(...a.delen);
  delen.push(`<line data-grens="${g.grens}" x1="${gx}" y1="${a.y0}" x2="${gx}" y2="${a.y1}" stroke="${INKT}" stroke-width="1" stroke-dasharray="5 3"/>`);
  delen.push(`<text x="${r1(gx + 4)}" y="${a.y1 + 11}" font-size="10">${xml(teksten.grens)}</text>`);
  const plek = (p: GrafiekPunt) => [a.px(Math.min(p.uc, x.tot)), a.py(p.doel)] as const;
  // Eerst de combinaties, dan het blad en de varianten erbovenop.
  for (const soort of ["zoek", "variant"] as const) {
    for (const p of g.punten) if (p.soort === soort) delen.push(merk(p, ...plek(p)));
  }
  if (g.optimum !== undefined) {
    const p = g.punten[g.optimum];
    const [ox, oy] = plek(p);
    const tekst = `${teksten.optimum}: ${getalTekst(p.doel, taal, 2)}`;
    const links = ox > (a.x0 + a.x1) / 2;
    delen.push(`<circle data-optimum="ja" data-doel="${p.doel}" data-uc="${p.uc}" cx="${ox}" cy="${oy}" r="8" fill="none" stroke="${ACCENT}" stroke-width="2"/>`);
    delen.push(`<text x="${r1(ox + (links ? -12 : 12))}" y="${r1(oy + 16)}" text-anchor="${links ? "end" : "start"}" fill="${ACCENT}" font-weight="700">${xml(tekst)}</text>`);
  }
  // De legenda boven de grafiek.
  const legenda: [string, string][] = [
    [`<circle cx="0" cy="-4" r="2.8" fill="${VOLDOET}" fill-opacity="0.75"/>`, teksten.voldoet],
    [`<circle cx="0" cy="-4" r="2.8" fill="none" stroke="${GRIJS}" stroke-width="0.9"/>`, teksten.voldoetNiet],
    [`<rect x="-4" y="-8" width="8" height="8" fill="${INKT}"/>`, teksten.variant],
    [`<circle cx="0" cy="-4" r="6" fill="none" stroke="${ACCENT}" stroke-width="2"/>`, teksten.optimum],
  ];
  let lx = a.x0 + 6;
  for (const [teken, tekst] of legenda) {
    delen.push(`<g transform="translate(${r1(lx)} 18)">${teken}<text x="10" y="0">${xml(tekst)}</text></g>`);
    lx += 26 + tekst.length * 5.6;
  }
  delen.push("</svg>");
  return delen.join("");
}

/**
 * Het verloop van het genetisch algoritme als SVG-tekst: per generatie het beste doel dat
 * tot dan voldoet, als trap. Een generatie zonder combinatie die voldoet, staat er niet in.
 * Zonder zo'n generatie: een lege tekst.
 */
export function verloopSvg(generaties: readonly { beste: number | null; berekeningen: number }[], teksten: VerloopTeksten, taal: string): string {
  const met = generaties.map((g, i) => ({ i, beste: g.beste })).filter((g): g is { i: number; beste: number } => eindig(g.beste));
  if (met.length === 0) return "";
  const h = 220;
  // De generaties zijn hele getallen: hoogstens tien streepjes op de as.
  const laatsteGen = Math.max(1, generaties.length - 1);
  const stap = Math.max(1, Math.ceil(laatsteGen / 10));
  const xg = { van: 0, tot: Math.ceil(laatsteGen / stap) * stap, stap, decimalen: 0 };
  const waarden = met.map((g) => g.beste);
  const [wMin, wMax] = [Math.min(...waarden), Math.max(...waarden)];
  const marge = (wMax - wMin) * 0.08 || Math.abs(wMax) * 0.05 || 1;
  const y = asVerdeling(wMin - marge, wMax + marge, 4);
  const a = assen(h, xg, y, taal, teksten.xAs, teksten.yAs);
  const delen = [kop(h, teksten.titel), ...a.delen];
  let pad = "";
  met.forEach((g, n) => {
    const [px, py] = [a.px(g.i), a.py(g.beste)];
    pad += n === 0 ? `M${px} ${py}` : `H${px}V${py}`;
  });
  const laatste = met[met.length - 1];
  if (laatste.i < generaties.length - 1) pad += `H${a.px(generaties.length - 1)}`;
  delen.push(`<path data-verloop="ja" d="${pad}" fill="none" stroke="${ACCENT}" stroke-width="1.8"/>`);
  for (const g of met) delen.push(`<circle data-generatie="${g.i}" cx="${a.px(g.i)}" cy="${a.py(g.beste)}" r="2.6" fill="${ACCENT}"/>`);
  delen.push(`<text x="${a.x1}" y="${r1(a.py(laatste.beste) - 8)}" text-anchor="end" fill="${ACCENT}" font-weight="700">${xml(getalTekst(laatste.beste, taal, 2))}</text>`);
  delen.push("</svg>");
  return delen.join("");
}
