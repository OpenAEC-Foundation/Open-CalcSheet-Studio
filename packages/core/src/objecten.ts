/**
 * Objecten in de rekentekst: een stuk tekst met een eigen code, dat aan het model hangt en in
 * het IFCX een eigen knoop krijgt. Een besteksartikel is er een:
 *
 *   @article 22.31.10-a BUITENBLAD BAKSTEEN
 *     model = IfcWall, name=*baksteen*, phase=new
 *   #### 0. BUITENBLAD BAKSTEEN
 *   'Steen: …
 *   @end
 *
 * `@article` is kort voor `@object article`. Andere soorten schrijf je met `@object soort`.
 * In de uitwerking wordt de eerste regel een kop van niveau 3; de tekst eronder blijft gewone
 * rekentekst. De eigenschappen (ingesprongen, `naam = waarde`) komen niet in de uitwerking.
 */

export interface BladObject {
  /** De soort: `article`, of wat er achter `@object` staat. */
  soort: string;
  code: string;
  titel: string;
  eigenschappen: Record<string, string>;
  /** De rekentekst van het object, zonder de eerste regel, de eigenschappen en `@end`. */
  tekst: string;
  /** De eerste regel van het object en de regel erna, geteld vanaf 0. */
  van: number;
  tot: number;
}

export const OBJECT_RE = /^@(?:object\s+([a-z][a-z-]*)|article)\s+(\S+)(?:\s+(.*?))?\s*$/i;
export const OBJECT_EIGENSCHAP_RE = /^\s+(model|quantity|unit|note)\s*=\s*(.*?)\s*$/i;
export const OBJECT_EIND_RE = /^@end\s*$/i;
/** Blokken die zelf met `@end` sluiten. */
const BLOK_RE = /^@(?:svg|select|3d|js|node\b(?!.*=)|project|kosten|last|fem|toets|kern|ifcx)\b/i;

/** De objecten in een rekentekst, op volgorde. */
export function leesObjecten(bron: string): BladObject[] {
  if (!/^\s*@(?:object|article)\s/im.test(bron)) return [];
  const regels = bron.split(/\r?\n/);
  const uit: BladObject[] = [];
  for (let i = 0; i < regels.length; i++) {
    const m = OBJECT_RE.exec(regels[i].trim());
    if (!m) continue;
    const o: BladObject = { soort: (m[1] ?? 'article').toLowerCase(), code: m[2], titel: m[3] ?? '', eigenschappen: {}, tekst: '', van: i, tot: regels.length };
    let k = i + 1;
    for (; k < regels.length; k++) {
      const e = OBJECT_EIGENSCHAP_RE.exec(regels[k]);
      if (!e) break;
      o.eigenschappen[e[1].toLowerCase()] = e[2];
    }
    const begin = k;
    let inBlok = false;
    for (; k < regels.length; k++) {
      const t = regels[k].trim();
      if (OBJECT_EIND_RE.test(t)) {
        if (!inBlok) { o.tot = k + 1; break; }
        inBlok = false;
      } else if (BLOK_RE.test(t)) inBlok = true;
      // Zonder `@end` loopt een object tot het volgende, of tot een kop van niveau 1 of 2.
      else if (!inBlok && (OBJECT_RE.test(t) || /^#{1,2}\s/.test(t))) { o.tot = k; break; }
    }
    o.tekst = regels.slice(begin, k).join('\n').trim();
    uit.push(o);
    i = o.tot - 1;
  }
  return uit;
}

/** Een object als rekentekst. */
export function schrijfObject(o: Pick<BladObject, 'soort' | 'code' | 'titel' | 'eigenschappen' | 'tekst'>): string {
  const kop = o.soort === 'article' ? '@article' : `@object ${o.soort}`;
  return [
    `${kop} ${o.code}${o.titel ? ` ${o.titel}` : ''}`,
    ...Object.entries(o.eigenschappen).filter(([, w]) => w !== '').map(([k, w]) => `  ${k} = ${w}`),
    ...(o.tekst ? [o.tekst] : []),
    '@end',
  ].join('\n');
}

/** Vervangt een object in de rekentekst; `oud` komt uit `leesObjecten` van dezelfde tekst. */
export function vervangObject(bron: string, oud: BladObject, nieuw: Pick<BladObject, 'soort' | 'code' | 'titel' | 'eigenschappen' | 'tekst'>): string {
  const regels = bron.split(/\r?\n/);
  regels.splice(oud.van, oud.tot - oud.van, ...schrijfObject(nieuw).split('\n'));
  return regels.join('\n');
}

/** Wat een koppeling van een element moet weten. */
export interface ElementGegevens { id: string; naam: string; klasse: string; bouwlaag?: string | null; fase?: string }

const alsPatroon = (p: string) => new RegExp(`^${p.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');

/**
 * De koppeling met het model als test op een element: `IfcWall|IfcSlab, name=*CLT*, storey=00*,
 * phase=new`, of losse elementen met `#GlobalId`. Alles moet kloppen; null als er niets staat.
 */
export function elementTest(koppeling: string | undefined): ((e: ElementGegevens) => boolean) | null {
  const delen = (koppeling ?? '').split(',').map((d) => d.trim()).filter(Boolean);
  if (!delen.length) return null;
  const ids = new Set(delen.filter((d) => d.startsWith('#')).map((d) => d.slice(1)));
  const tests: ((e: ElementGegevens) => boolean)[] = [];
  for (const d of delen) {
    if (d.startsWith('#')) continue;
    const m = /^(name|storey|phase)\s*=\s*(.+)$/i.exec(d);
    if (!m) {
      const klassen = d.split('|').map((k) => k.trim().toLowerCase());
      tests.push((e) => klassen.includes(e.klasse.toLowerCase()) || klassen.includes(`${e.klasse.toLowerCase()}standardcase`) || klassen.includes(e.klasse.toLowerCase().replace(/standardcase$/, '')));
      continue;
    }
    const wat = m[1].toLowerCase();
    const patronen = m[2].split('|').map(alsPatroon);
    const van = (e: ElementGegevens) => (wat === 'name' ? e.naam : wat === 'storey' ? e.bouwlaag : e.fase) ?? '';
    tests.push((e) => patronen.some((p) => p.test(van(e))));
  }
  return (e) => ids.has(e.id) || (tests.length > 0 && tests.every((t) => t(e)));
}
