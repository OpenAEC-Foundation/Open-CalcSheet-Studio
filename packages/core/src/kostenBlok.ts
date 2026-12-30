import { math } from './eenheden.js';
import { eenheidInBeeld, eenheidUitBeeld } from './eenheidstelsel.js';
import { weergaveNaam } from './latex.js';
import { verwijzingenInMelding } from './verwijzing.js';
import { computeKostprijsBreakdown, getKostprijs, recalculateItems } from './kostenkern/calculator.js';
import type { CostItem, ResourceType } from './kostenkern/costModel.js';
import { zoekArtikel, type PrijsArtikel } from './prijslijst.js';
import type { EvaluatedKosten, KostenBlok, KostenNode, KostenRegel, KostenRij, KostenSoort } from './types.js';

/**
 * De kosten van wat het blad uitrekent: het blok `@kosten`.
 *
 *   @kosten K "Vloer op palen, per m² vloer"
 *     "Beton C30/37"; h*1 m^2; m^3; 145
 *     "Wapening B500B"; m_s; kg; 1.35
 *     "Vlechten"; m_s; kg; 0.45; arbeid
 *     "Prefab paal"; 1/(L_x*L_y)*1 m^2; st; 950
 *   @end
 *   K_m2 = K
 *
 * De kop is `@kosten symbool "naam"`; de naam mag weg. Elke regel is een post, met de
 * delen gescheiden door `;`: de omschrijving tussen aanhalingstekens, de hoeveelheid, de
 * eenheid en de prijs per eenheid in euro. Een vijfde deel is de kostensoort: materiaal
 * (zonder iets), arbeid, materieel, onderaannemer of stelpost. Lege regels en regels die
 * met `//` beginnen tellen niet, ook niet in het regelnummer van een melding. `#if` en
 * `#for` werken in dit blok niet.
 *
 * De hoeveelheid is een uitdrukking uit het blad. Heeft ze een eenheid, dan rekent het
 * blok haar om naar de eenheid van de post (`0.25 m * 1 m^2` is 0,25 m³); past dat niet,
 * dan is het blok een fout. Een kaal getal geldt in de eenheid van de post. Een eenheid
 * die de rekenkern niet kent, zoals `st` of `post`, is een telling: daar hoort een kaal
 * getal bij. De prijs is een getal.
 *
 * Een regel `artikel code; hoeveelheid` haalt de omschrijving, de eenheid, de prijs en de
 * kostensoort uit de prijslijst van het project (prijslijst.ts). Staat het artikel er niet
 * in, of heeft het daar geen prijs, dan is het blok een fout. Zo'n blok in een eigen
 * bestand is een recept: een blad voegt het in met `#include`.
 *
 * Het blok rekent met de rekenkern van Open Calc Studio (kostenkern/): elke regel is
 * daar een post, het bedrag is hoeveelheid maal prijs, half omhoog afgerond op centen,
 * en het totaal is de som van de afgeronde bedragen. Een blad en een begroting met
 * dezelfde posten komen zo op hetzelfde bedrag.
 *
 * Na het blok staan in de scope, met S het symbool, als getallen in euro:
 *   S          het totaal
 *   S_1  S_2   het bedrag van elke post, in de volgorde van het blok; heeft S een liggend
 *              streepje, dan `S,1` (in de rekenkern `S_1` achter de index).
 * Bij een fout bestaat geen van de uitkomsten.
 */

/** De kopregel van het blok; `leesKostenKop` leest wat erachter staat. */
export const KOSTEN_START_RE = /^@kosten(?![\p{L}\p{N}_])/iu;

const EIND_RE = /^@end\s*$/;
const NAAM = '[\\p{L}_][\\p{L}\\p{N}_]*';
/** Een naam in de rekentaal; met een liggend streepje mag er een komma in de index (`K_v,1`). */
const SYMBOOL_RE = new RegExp(`^(?:${NAAM}|${NAAM}_[\\p{L}\\p{N}_]+(?:,[\\p{L}\\p{N}_]+)+)$`, 'u');
const TEKST_RE = /^"([^"]*)"$/;
/** `#if`, `#for`, `#hide`, …; een verwijzing naar een ander blad (`#2.A_vloer`) is het niet. */
const OPDRACHT_RE = /^#[A-Za-z]+(?=\s|$)/;

const VORM = '@kosten symbool "naam", bijvoorbeeld @kosten K "Vloer op palen"';
const REGEL = '"omschrijving"; hoeveelheid; eenheid; prijs';
const ARTIKEL_RE = /^artikel(?=[\s;]|$)/i;
const ARTIKELREGEL = 'artikel code; hoeveelheid';
const ZONDER_EIND = '@kosten-blok zonder @end';

/** De kostensoorten zoals het blad ze schrijft, en wat de rekenkern ervan maakt. */
const SOORTEN: Record<KostenSoort, ResourceType> = {
  materiaal: 'materiaal',
  arbeid: 'arbeid',
  materieel: 'materieel',
  onderaannemer: 'onderaannemer',
  stelpost: 'overig',
};
/** De kostensoorten in de volgorde van de tabel. */
export const KOSTENSOORTEN = Object.keys(SOORTEN) as KostenSoort[];

/** Bedragen op centen, zoals een begroting ze afrondt. */
const AFRONDING = { line: 2, unitPrice: 2, total: 2 } as const;

// ── Lezen ────────────────────────────────────────────────────────────────────

/** De kop van een `@kosten`-blok. */
export interface KostenKop {
  symbool: string;
  naam: string;
  fouten: string[];
}

/** Leest de kopregel `@kosten symbool "naam"`. Wat niet klopt, staat in `fouten`. */
export function leesKostenKop(regel: string): KostenKop {
  const fouten: string[] = [];
  let rest = regel.trim().replace(KOSTEN_START_RE, '').trim();
  const symbool = rest.match(/^[^\s"]+/)?.[0] ?? '';
  rest = rest.slice(symbool.length).trim();
  let naam = '';
  const tekst = rest.match(/^"([^"]*)"/);
  if (tekst) {
    naam = tekst[1].trim();
    rest = rest.slice(tekst[0].length).trim();
  }
  if (!symbool) fouten.push(`kop: het symbool ontbreekt; schrijf ${VORM}`);
  else if (!SYMBOOL_RE.test(symbool)) fouten.push(`kop: "${symbool}" is geen naam in de rekentaal; schrijf ${VORM}`);
  if (rest.startsWith('"')) fouten.push('kop: de naam tussen aanhalingstekens is niet afgesloten');
  else if (rest) fouten.push(`kop: "${rest}" hoort er niet; schrijf ${VORM}`);
  return { symbool, naam, fouten };
}

/** Splitst op `;` buiten haakjes en aanhalingstekens. */
function splits(tekst: string): string[] {
  const uit: string[] = [];
  let diepte = 0;
  let tekenreeks = false;
  let begin = 0;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (c === '"') tekenreeks = !tekenreeks;
    else if (tekenreeks) continue;
    else if ('([{'.includes(c)) diepte++;
    else if (')]}'.includes(c)) diepte = Math.max(0, diepte - 1);
    else if (c === ';' && diepte === 0) {
      uit.push(tekst.slice(begin, i).trim());
      begin = i + 1;
    }
  }
  uit.push(tekst.slice(begin).trim());
  return uit;
}

/** Eén regel: `"omschrijving"; hoeveelheid; eenheid; prijs[; soort]`. De regel blijft, ook met een fout. */
function leesRegel(tekst: string, nr: number, fouten: string[]): KostenRegel {
  const meld = (wat: string) => fouten.push(`regel ${nr}: ${wat}`);
  if (ARTIKEL_RE.test(tekst)) {
    const [ruw = '', hoeveelheid = '', ...teveel] = splits(tekst.replace(ARTIKEL_RE, ''));
    const artikel = (ruw.match(TEKST_RE)?.[1] ?? ruw).trim();
    if (!artikel || artikel.includes('"')) meld(`de code van het artikel ontbreekt; schrijf ${ARTIKELREGEL}`);
    else if (hoeveelheid === '') meld(`de hoeveelheid ontbreekt; schrijf ${ARTIKELREGEL}`);
    else if (teveel.length) meld(`te veel delen; schrijf ${ARTIKELREGEL}: de eenheid en de prijs komen uit de prijslijst`);
    return { omschrijving: '', hoeveelheid, eenheid: '', prijs: '', soort: 'materiaal', artikel };
  }
  const delen = splits(tekst);
  const eerste = delen[0]?.match(TEKST_RE);
  const omschrijving = eerste ? eerste[1].trim() : '';
  const [hoeveelheid = '', eenheid = '', prijs = '', soortTekst = '', ...teveel] = eerste ? delen.slice(1) : delen;
  let soort: KostenSoort = 'materiaal';
  const opdracht = tekst.match(OPDRACHT_RE);
  if (opdracht) meld(`${opdracht[0]} werkt niet in een @kosten-blok`);
  else if (!eerste) meld(`de omschrijving tussen aanhalingstekens ontbreekt; schrijf ${REGEL}`);
  else if (hoeveelheid === '' || eenheid === '' || prijs === '') meld(`een post heeft een hoeveelheid, een eenheid en een prijs; schrijf ${REGEL}`);
  else if (teveel.length) meld(`te veel delen; schrijf ${REGEL}, met daarachter hooguit de kostensoort`);
  else if ([hoeveelheid, eenheid, prijs, soortTekst].some((d) => d.includes('"'))) meld('alleen de omschrijving staat tussen aanhalingstekens, vooraan de regel');
  else if (soortTekst) {
    const woord = soortTekst.toLowerCase() as KostenSoort;
    if (woord in SOORTEN) soort = woord;
    else meld(`de kostensoort is ${KOSTENSOORTEN.join(', ')}, niet "${soortTekst}"`);
  }
  return { omschrijving, hoeveelheid, eenheid, prijs, soort };
}

/** De regels tussen de kop en `@end`; lege regels en commentaar tellen niet. */
function leesRegels(bron: readonly string[], fouten: string[]): KostenRegel[] {
  const uit: KostenRegel[] = [];
  for (const ruw of bron) {
    const t = ruw.trim();
    if (t === '' || t.startsWith('//')) continue;
    uit.push(leesRegel(t, uit.length + 1, fouten));
  }
  return uit;
}

/**
 * Leest een heel blok, van `@kosten …` tot en met `@end`, als structuur: de tekst van het
 * blok of zijn regels. Zuiver: er wordt niets gerekend. Wat na `@end` staat, telt niet.
 */
export function leesKostenBlok(bron: string | readonly string[]): KostenBlok {
  const regels = typeof bron === 'string' ? bron.split(/\r?\n/) : [...bron];
  const begin = regels.findIndex((r) => r.trim() !== '');
  if (begin === -1 || !KOSTEN_START_RE.test(regels[begin].trim())) {
    return { symbool: '', naam: '', regels: [], fouten: [`het blok begint met ${VORM}`] };
  }
  const kop = leesKostenKop(regels[begin]);
  const rest = regels.slice(begin + 1);
  const eind = rest.findIndex((r) => EIND_RE.test(r.trim()));
  const fouten = [...kop.fouten];
  const gelezen = leesRegels(eind === -1 ? rest : rest.slice(0, eind), fouten);
  if (eind === -1) fouten.push(ZONDER_EIND);
  return { symbool: kop.symbool, naam: kop.naam, regels: gelezen, fouten };
}

/** Op één regel en zonder dubbele aanhalingstekens: zo past een tekst tussen aanhalingstekens. */
const alsTekst = (t: string) => t.replace(/"/g, "'").replace(/[\r\n]+/g, ' ').trim();
const opEenRegel = (t: string) => t.replace(/[\r\n]+/g, ' ').trim();

/**
 * De tekst van een blok, met `@kosten …` en `@end`. Lezen, schrijven en weer lezen geeft
 * dezelfde structuur. Een dubbel aanhalingsteken in een naam of omschrijving wordt een
 * enkel. De kostensoort staat er alleen als hij geen materiaal is.
 */
export function schrijfKostenBlok(blok: Pick<KostenBlok, 'symbool' | 'naam' | 'regels'>): string {
  const naam = alsTekst(blok.naam);
  const kop = ['@kosten', blok.symbool.replace(/[\s"]+/g, ''), naam ? `"${naam}"` : ''].filter(Boolean).join(' ');
  const regels = blok.regels.map((r) => {
    if (r.artikel !== undefined) return `  artikel ${opEenRegel(r.artikel).replace(/[";]+/g, '')}; ${opEenRegel(r.hoeveelheid)}`;
    const delen = [`"${alsTekst(r.omschrijving)}"`, opEenRegel(r.hoeveelheid), opEenRegel(r.eenheid), opEenRegel(r.prijs)];
    if (r.soort !== 'materiaal') delen.push(r.soort);
    return `  ${delen.join('; ')}`;
  });
  return [kop, ...regels, '@end'].join('\n');
}

/**
 * De namen van de uitkomsten in de rekentaal: het totaal `K` en per post `K_1`, `K_2`, of
 * met een liggend streepje in het symbool `K_v`, `K_v,1` en `K_v,2`.
 */
export function kostenNamen(symbool: string, posten: number): { totaal: string; posten: string[] } {
  const teken = symbool.includes('_') ? ',' : '_';
  return { totaal: symbool, posten: Array.from({ length: posten }, (_, i) => `${symbool}${teken}${i + 1}`) };
}

/** Een naam uit het blad zoals hij in de scope staat: een komma in de index is een liggend streepje. */
const inScope = (naam: string) => naam.replace(/,/g, '_');

/** Het blok voor de parser: de kop en de regels, met per regel de uitdrukkingen voor de rekenkern. */
export function leesKostenNode(kop: string, bron: readonly string[], normaliseer: (expr: string) => string): Omit<KostenNode, 'type'> {
  const k = leesKostenKop(kop);
  const fouten = [...k.fouten];
  const regels = leesRegels(bron, fouten).map((r) => ({ ...r, expr: { hoeveelheid: normaliseer(r.hoeveelheid), prijs: r.artikel !== undefined ? '' : normaliseer(r.prijs) } }));
  return { symbool: k.symbool, naam: k.naam, regels, fouten };
}

// ── Rekenen ──────────────────────────────────────────────────────────────────

/** Wat het blok nodig heeft van de rekenkern (evaluator.ts). */
export interface KostenRekenaar {
  reken(expr: string): unknown;
  scope: Record<string, unknown>;
  /** `prijzen`: de prijslijst van het project, voor een regel `artikel code; hoeveelheid`. */
  opties: { taal?: string; prijzen?: readonly PrijsArtikel[] };
  /** Een getal in de notatie van het blad: vier cijfers, of de decimalen van `#round`. */
  getal(n: number): string;
}

type MathUnit = { toNumber(eenheid: string): number; value: number | null };
const isUnit = (w: unknown): w is MathUnit => math.isUnit(w);

/** De melding van de rekenkern bij een deel van een regel; een onbekende naam in gewone woorden. */
function rekenfout(e: unknown, deel: string): string {
  const tekst = verwijzingenInMelding((e instanceof Error ? e.message : String(e)).replace(/^Error:\s*/, ''));
  const onbekend = tekst.match(/^Undefined symbol (\S+)$/);
  return onbekend ? `de naam ${onbekend[1]} is niet bekend` : `${deel}: ${tekst}`;
}

/** De eenheid van een post in de schrijfwijze van de rekenkern, of null als de kern hem niet kent (`st`). */
function kernEenheid(eenheid: string): string | null {
  const e = eenheidUitBeeld(eenheid);
  try {
    math.unit(1, e);
    return e;
  } catch {
    return null;
  }
}

/** Een post zoals de rekenkern van de begroting hem leest: hoeveelheid maal prijs per eenheid. */
function alsPost(nr: number, regel: KostenRegel, hoeveelheid: number, prijs: number): CostItem {
  return {
    id: `p${nr}`,
    parentId: null,
    sortOrder: nr,
    code: String(nr),
    description: regel.omschrijving,
    unit: regel.eenheid as CostItem['unit'],
    quantity: hoeveelheid,
    materialPrice: null,
    laborPrice: null,
    unitPrice: 0,
    total: 0,
    isCollapsed: false,
    depth: 0,
    notes: '',
    ifcGuid: '',
    rowType: 'begrotingspost',
    staartPercentage: null,
    nr: '',
    normQuantity: null,
    normFactor: null,
    normDivisor: null,
    normUnitPrice: prijs,
    resourceType: SOORTEN[regel.soort],
    resourceLibraryId: null,
    tariefGroep: null,
    verrekenbaar: null,
  } as CostItem;
}

/** Een bedrag op centen: `1234.5` is `1234.50`. */
const bedrag = (n: number) => n.toFixed(2);

export function bouwKosten(node: KostenNode, r: KostenRekenaar): EvaluatedKosten {
  const taal = r.opties.taal?.toLowerCase().startsWith('en') ? 'en' : 'nl';
  const basis = {
    type: 'kosten' as const,
    symbool: node.symbool,
    naam: node.naam,
    taal,
    ...(node.hidden ? { verborgen: true } : {}),
  };
  const namen = kostenNamen(node.symbool, node.regels.length);
  const plek = { totaal: inScope(namen.totaal), posten: namen.posten.map(inScope) };
  // Bij een fout bestaan de uitkomsten niet, ook niet die van een eerder blok met dit symbool.
  const fout = (melding: string): EvaluatedKosten => {
    if (SYMBOOL_RE.test(node.symbool)) for (const n of [plek.totaal, ...plek.posten]) delete r.scope[n];
    return { ...basis, status: 'fout', melding, rijen: [] };
  };
  if (node.fouten.length) return fout(node.fouten.join('; '));

  const fouten: string[] = [];
  const posten: CostItem[] = [];
  /** De regels zoals ze rekenen: een artikel met wat de prijslijst erover zegt. */
  const gelezen: KostenRegel[] = [];
  node.regels.forEach((bron, i) => {
    const meld = (wat: string) => fouten.push(`regel ${i + 1}: ${wat}`);
    let regel: KostenRegel = bron;
    let ruw: unknown;
    let prijs: unknown;
    if (bron.artikel !== undefined) {
      const a = zoekArtikel(r.opties.prijzen, bron.artikel);
      if (!a) return meld(`artikel ${bron.artikel} staat niet in de prijslijst van het project`);
      if (a.prijs === null) return meld(`artikel ${bron.artikel} (${a.omschrijving}) heeft geen prijs in de prijslijst van het project`);
      regel = { ...bron, omschrijving: a.omschrijving, eenheid: a.eenheid, prijs: String(a.prijs), soort: a.soort };
      prijs = a.prijs;
    }
    try {
      ruw = r.reken(bron.expr.hoeveelheid);
    } catch (e) {
      return meld(rekenfout(e, regel.hoeveelheid));
    }
    if (bron.artikel === undefined) {
      try {
        prijs = r.reken(bron.expr.prijs);
      } catch (e) {
        return meld(rekenfout(e, regel.prijs));
      }
    }
    if (typeof prijs !== 'number' || !Number.isFinite(prijs)) return meld(`de prijs ${regel.prijs} is geen getal; schrijf de prijs per ${regel.eenheid} in euro, zonder eenheid`);
    let hoeveelheid: number;
    if (isUnit(ruw)) {
      const doel = kernEenheid(regel.eenheid);
      if (doel === null) return meld(`${regel.hoeveelheid} heeft een eenheid, maar ${regel.eenheid} is een telling: daar hoort een kaal getal bij`);
      try {
        hoeveelheid = ruw.toNumber(doel);
      } catch {
        return meld(`${regel.hoeveelheid} is niet om te rekenen naar ${eenheidInBeeld(doel)}`);
      }
    } else if (typeof ruw === 'number') hoeveelheid = ruw;
    else return meld(`${regel.hoeveelheid} geeft geen getal`);
    if (!Number.isFinite(hoeveelheid)) return meld(`${regel.hoeveelheid} geeft geen eindig getal`);
    posten.push(alsPost(i + 1, regel, hoeveelheid, prijs));
    gelezen.push(regel);
  });
  if (fouten.length) return fout(fouten.slice(0, 5).join('; '));

  let gerekend: CostItem[];
  try {
    gerekend = recalculateItems(posten, undefined, AFRONDING);
  } catch (e) {
    return fout(rekenfout(e, 'de posten'));
  }
  const totaal = getKostprijs(gerekend);
  const verdeling = computeKostprijsBreakdown(gerekend);
  const rijen: KostenRij[] = gerekend.map((post, i) => {
    const regel = gelezen[i];
    r.scope[plek.posten[i]] = post.total;
    return {
      omschrijving: regel.omschrijving,
      soort: regel.soort,
      hoeveelheid: post.quantity ?? 0,
      hoeveelheidTekst: r.getal(post.quantity ?? 0),
      eenheid: regel.eenheid,
      prijs: post.normUnitPrice ?? 0,
      prijsTekst: bedrag(post.normUnitPrice ?? 0),
      bedrag: post.total,
      bedragTekst: bedrag(post.total),
      naam: namen.posten[i],
      scope: plek.posten[i],
      ...(regel.artikel !== undefined ? { artikel: regel.artikel } : {}),
    };
  });
  r.scope[plek.totaal] = totaal;
  return {
    ...basis,
    status: 'klaar',
    rijen,
    totaal: { naam: namen.totaal, scope: plek.totaal, waarde: totaal, tekst: bedrag(totaal) },
    perSoort: {
      materiaal: verdeling.materiaal,
      arbeid: verdeling.loon,
      materieel: verdeling.materieel,
      onderaannemer: verdeling.onderaanneming,
      stelpost: verdeling.stelpost,
    },
  };
}

// ── Tonen ────────────────────────────────────────────────────────────────────

const WOORDEN = {
  nl: {
    blok: 'Kosten', post: 'Post', hoeveelheid: 'Hoeveelheid', eenheid: 'Eenheid', prijs: 'Prijs', bedrag: 'Bedrag', totaal: 'Totaal', open: 'Kosten openen',
    nietGerekend: 'NIET GEREKEND',
    soort: { materiaal: 'materiaal', arbeid: 'arbeid', materieel: 'materieel', onderaannemer: 'onderaannemer', stelpost: 'stelpost' },
  },
  en: {
    blok: 'Costs', post: 'Item', hoeveelheid: 'Quantity', eenheid: 'Unit', prijs: 'Price', bedrag: 'Amount', totaal: 'Total', open: 'Open costs',
    nietGerekend: 'NOT CALCULATED',
    soort: { materiaal: 'material', arbeid: 'labour', materieel: 'equipment', onderaannemer: 'subcontractor', stelpost: 'provisional sum' },
  },
} as const;

function esc(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Een naam uit de rekenkern in beeld: `K_v_1` is K met de index v,1. Volgt de weergavenamen van het blad. */
function naamHtml(codeNaam: string): string {
  const naam = weergaveNaam(codeNaam);
  const i = naam.indexOf('_');
  if (i <= 0) return `<var>${esc(naam)}</var>`;
  return `<var>${esc(naam.slice(0, i))}<sub>${esc(naam.slice(i + 1).replace(/_/g, ','))}</sub></var>`;
}

/** Een getal met het decimaalteken van de taal op papier (`calc-waarde`, zie renderer.ts). */
const waarde = (t: string) => `<span class="calc-waarde">${esc(t)}</span>`;

/**
 * Het blok op het blad, ook op papier: een tabel met per post de omschrijving, de
 * hoeveelheid, de eenheid, de prijs en het bedrag, en onderaan het totaal. Een post die
 * geen materiaal is, noemt zijn kostensoort achter de omschrijving; een post uit de
 * prijslijst noemt de code van zijn artikel.
 */
export function renderKosten(node: EvaluatedKosten): string {
  if (node.verborgen) return '';
  const w = WOORDEN[node.taal === 'en' ? 'en' : 'nl'];
  const symbool = SYMBOOL_RE.test(node.symbool) ? naamHtml(inScope(node.symbool)) : esc(node.symbool);
  const kop = `<p class="calc-kosten-kop"><strong>${node.naam ? esc(node.naam) : symbool || esc(w.blok)}</strong>${node.naam && symbool ? ` — ${symbool}` : ''}</p>`;
  const merk = ` data-kosten="${esc(node.symbool)}"`;
  // Op het scherm is het blok één regel met het totaal en een knop: die opent het venster met het recept (KostenVenster.tsx).
  const knop = SYMBOOL_RE.test(node.symbool) ? `<button type="button" class="calc-kosten-open alleen-scherm" data-kosten-open="${esc(node.symbool)}">${esc(w.open)}</button>` : '';
  if (node.status !== 'klaar' || !node.totaal) {
    const tekst = `${w.nietGerekend}${node.melding ? `: ${node.melding}` : ''}`;
    return `<div class="calc-kosten calc-kosten-fout"${merk}>${kop}<p class="calc-kosten-melding">${esc(tekst)}</p>${knop ? `<p class="alleen-scherm">${knop}</p>` : ''}</div>`;
  }
  const rijen = node.rijen.map((rij) => {
    const soort = rij.soort === 'materiaal' ? '' : ` <span class="calc-kosten-soort">${esc(w.soort[rij.soort])}</span>`;
    const artikel = rij.artikel ? ` <span class="calc-kosten-artikel">${esc(rij.artikel)}</span>` : '';
    return `<tr><td>${esc(rij.omschrijving)}${artikel}${soort}</td><td class="getal">${waarde(rij.hoeveelheidTekst)}</td><td>${esc(eenheidInBeeld(eenheidUitBeeld(rij.eenheid)))}</td>`
      + `<td class="getal">${waarde(rij.prijsTekst)}</td><td class="getal" title="${esc(rij.naam)}">${waarde(rij.bedragTekst)}</td></tr>`;
  });
  const som = `<tr class="som"><td colspan="3"></td><td class="getal">${esc(w.totaal)}</td><td class="getal" title="${esc(node.totaal.naam)}">${waarde(node.totaal.tekst)}</td></tr>`;
  const regel = knop ? `<p class="calc-kosten-regel alleen-scherm"><span class="calc-kosten-som">€ ${waarde(node.totaal.tekst)}</span>${knop}</p>` : '';
  return `<div class="calc-kosten"${merk}>${kop}${regel}<table class="calc-kosten-tabel">`
    + `<thead><tr><th>${esc(w.post)}</th><th class="getal">${esc(w.hoeveelheid)}</th><th>${esc(w.eenheid)}</th><th class="getal">${esc(w.prijs)} [€]</th><th class="getal">${esc(w.bedrag)} [€]</th></tr></thead>`
    + `<tbody>${rijen.join('')}</tbody><tfoot>${som}</tfoot></table></div>`;
}

/** De opmaak, bij de andere blokken in renderer.ts. */
export const KOSTEN_CSS = `
.calc-kosten { margin: 6px 0 10px; break-inside: avoid; page-break-inside: avoid; }
.calc-kosten-kop { margin: 0 0 4px; }
.calc-kosten-tabel { border-collapse: collapse; font-size: 0.95em; margin: 4px 0; }
.calc-kosten-tabel th, .calc-kosten-tabel td { border: 1px solid #1f2937; padding: 2px 8px; text-align: left; vertical-align: baseline; }
.calc-kosten-tabel th { background: var(--calc-last-kop, #45b5aa); font-weight: 500; }
.calc-kosten-tabel th.getal, .calc-kosten-tabel td.getal { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; min-width: 3.2em; }
.calc-kosten var { font-family: KaTeX_Math, 'Times New Roman', serif; font-size: 1.08em; }
.calc-kosten var sub { font-family: KaTeX_Main, 'Times New Roman', serif; font-style: normal; font-size: 0.72em; }
.calc-kosten-soort, .calc-kosten-artikel { color: #6b7280; font-size: 0.9em; }
/* Het totaal staat onder het raster, zonder lijnen. */
.calc-kosten-tabel tr.som td { border: none; font-weight: 600; }
.calc-kosten-fout .calc-kosten-melding { color: #dc2626; font-weight: 600; }
.calc-kosten-regel { display: flex; align-items: center; gap: 12px; margin: 2px 0 6px; }
.calc-kosten-som { font-weight: 600; font-variant-numeric: tabular-nums; font-size: 1.1em; }
.calc-kosten-open { font: inherit; padding: 3px 12px; border: 1px solid #b45309; border-radius: 4px; background: #d97706; color: #fff; cursor: pointer; }
.calc-kosten-open:hover { background: #b45309; }
`;
