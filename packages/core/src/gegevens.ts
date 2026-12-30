/**
 * Gegevens als nodes, en verwijzingen ernaar in de tekst.
 *
 *   @node Adviseur "Architect en bouwkunde" : IfcOrganization
 *     naam = Bureau Voorbeeld
 *     adres = Havenkade 1, Voorbeeld
 *     telefoon = ? telefoonnummer
 *   @end
 *   @node Startdatum : IfcDate = 2027-03-01
 *   @node Looptijd : IfcDuration = 40 weken
 *   @node Einddatum : IfcDate = @Startdatum + @Looptijd
 *
 * In een tekstregel of kop geeft `@Adviseur` het eerste veld van de node en `@Adviseur.adres`
 * een ander veld. Een naam begint met een hoofdletter; zo botst hij niet met de opdrachten van
 * de rekentaal (`@fem`, `@tabel`) of met een e-mailadres. Een waarde die met `?` begint, is nog
 * open: wat erachter staat, is de vraag. De nodes gelden voor alle bladen van het project.
 */

export interface GegevenVeld { naam: string; waarde: string }

export interface GegevenNode {
  naam: string;
  /** De omschrijving tussen aanhalingstekens; leeg als die er niet is. */
  titel: string;
  /** De IFC-klasse, bijvoorbeeld IfcOrganization; leeg als die er niet is. */
  klasse: string;
  velden: GegevenVeld[];
}

/** Wat een verwijzing oplevert; `open` = nog niet ingevuld, met in `tekst` de vraag. */
export interface GegevenUitkomst { tekst: string; open: boolean }

const KOP = '@node\\s+([A-Z]\\w*)(?:\\s+"([^"]*)")?(?:\\s*:\\s*(Ifc\\w+))?';
export const NODE_BLOK_RE = new RegExp(`^${KOP}\\s*$`);
export const NODE_REGEL_RE = new RegExp(`^${KOP}\\s*=\\s*(.*?)\\s*$`);
const VELD_RE = /^([a-z]\w*)\s*=\s*(.*?)\s*$/;
/** Een verwijzing in de tekst: `@Naam` of `@Naam.veld`. */
const VERWIJZING = '(?<![\\w@.&/])@([A-Z]\\w*)(?:\\.([a-z]\\w*))?';

/** De nodes in de rekentekst van een blad, op volgorde. */
export function leesNodes(bron: string): GegevenNode[] {
  if (!bron.includes('@node')) return [];
  const uit: GegevenNode[] = [];
  let open: GegevenNode | null = null;
  for (const ruw of bron.split(/\r?\n/)) {
    const regel = ruw.trim();
    if (open) {
      if (/^@end\b/i.test(regel)) { open = null; continue; }
      const v = VELD_RE.exec(regel);
      if (v) open.velden.push({ naam: v[1], waarde: v[2] });
      continue;
    }
    const een = NODE_REGEL_RE.exec(regel);
    if (een) { uit.push({ naam: een[1], titel: een[2] ?? '', klasse: een[3] ?? '', velden: [{ naam: 'waarde', waarde: een[4] }] }); continue; }
    const blok = NODE_BLOK_RE.exec(regel);
    if (blok) uit.push((open = { naam: blok[1], titel: blok[2] ?? '', klasse: blok[3] ?? '', velden: [] }));
  }
  return uit;
}

/** De nodes van meer bladen samen; staat een naam er vaker, dan geldt de laatste. */
export function nodesVan(bronnen: readonly string[]): Map<string, GegevenNode> {
  const uit = new Map<string, GegevenNode>();
  for (const b of bronnen) for (const n of leesNodes(b)) uit.set(n.naam, n);
  return uit;
}

/** De verwijzingen in een tekst. */
export function nodeVerwijzingen(tekst: string): { naam: string; veld: string }[] {
  return [...tekst.matchAll(new RegExp(VERWIJZING, 'g'))].map((m) => ({ naam: m[1], veld: m[2] ?? '' }));
}

const ISO = /^(\d{4})-(\d\d)-(\d\d)$/;
const datumTekst = (iso: string, taal: string) => {
  const m = ISO.exec(iso);
  if (!m) return iso;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString(taal, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/** Een datum plus een duur: dagen, werkdagen (maandag t/m vrijdag), weken, maanden of jaren. */
function datumPlus(iso: string, duur: string, teken: 1 | -1): string | null {
  const d = ISO.exec(iso);
  const m = /^(\d+)\s*(werkdag(?:en)?|working days?|dag(?:en)?|days?|we(?:e)?k(?:en|s)?|maand(?:en)?|months?|jaar|jaren|years?)$/i.exec(duur.trim());
  if (!d || !m) return null;
  const n = Number(m[1]) * teken;
  if (Math.abs(n) > 20000) return null;
  const e = m[2].toLowerCase();
  const t = new Date(Date.UTC(+d[1], +d[2] - 1, +d[3]));
  if (e.startsWith('werk') || e.startsWith('working')) {
    for (let k = Math.abs(n); k > 0;) {
      t.setUTCDate(t.getUTCDate() + teken);
      if (t.getUTCDay() % 6 !== 0) k--;
    }
  } else if (e.startsWith('we')) t.setUTCDate(t.getUTCDate() + 7 * n);
  else if (e.startsWith('m')) t.setUTCMonth(t.getUTCMonth() + n);
  else if (e.startsWith('j') || e.startsWith('y')) t.setUTCFullYear(t.getUTCFullYear() + n);
  else t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** De ruwe waarde (een datum blijft jjjj-mm-dd); verwijzingen in de waarde zijn ingevuld. */
function ruweWaarde(nodes: ReadonlyMap<string, GegevenNode>, naam: string, veld: string, pad: readonly string[], taal: string): GegevenUitkomst {
  const sleutel = veld ? `${naam}.${veld}` : naam;
  const node = nodes.get(naam);
  const v = node && (veld ? node.velden.find((x) => x.naam === veld) : node.velden[0]);
  if (!node || !v || pad.includes(sleutel) || pad.length > 8) return { tekst: sleutel, open: true };
  const w = v.waarde;
  if (w === '' || w.startsWith('?')) return { tekst: w.slice(1).trim() || (veld ? sleutel : node.titel || naam), open: true };
  const op = (n: string, f: string) => ruweWaarde(nodes, n, f, [...pad, sleutel], taal);
  const som = /^@([A-Z]\w*)(?:\.([a-z]\w*))?\s*([+-])\s*(?:@([A-Z]\w*)(?:\.([a-z]\w*))?|(\d+\s*\D+))$/.exec(w);
  if (som) {
    const a = op(som[1], som[2] ?? '');
    const b = som[6] ? { tekst: som[6], open: false } : op(som[4], som[5] ?? '');
    if (a.open) return a;
    if (b.open) return b;
    const datum = datumPlus(a.tekst, b.tekst, som[3] === '+' ? 1 : -1);
    if (datum) return { tekst: datum, open: false };
  }
  let open = false;
  let vraag = '';
  const tekst = w.replace(new RegExp(VERWIJZING, 'g'), (_m, n: string, f: string | undefined) => {
    const u = op(n, f ?? '');
    if (u.open) { open = true; vraag ||= u.tekst; }
    return /^@\S+$/.test(w) ? u.tekst : datumTekst(u.tekst, taal);
  });
  return open ? { tekst: vraag, open } : { tekst, open };
}

/** De tekst van `@Naam` of `@Naam.veld`, met een datum voluit in de taal van de uitvoer. */
export function gegevenTekst(nodes: ReadonlyMap<string, GegevenNode>, naam: string, veld = '', taal = 'nl'): GegevenUitkomst {
  const u = ruweWaarde(nodes, naam, veld, [], taal);
  return u.open ? u : { tekst: datumTekst(u.tekst, taal), open: false };
}

/** De verwijzingen in een tekst- of kopregel als plek in de html; de app vult ze in. */
export function metVerwijzingen(html: string): string {
  if (!html.includes('@')) return html;
  return html.replace(new RegExp(VERWIJZING, 'g'), (heel, naam: string, veld: string | undefined) =>
    `<span class="calc-node" data-node="${naam}${veld ? `.${veld}` : ''}">${heel}</span>`);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Vult de plekken van `metVerwijzingen` in. `openLabel`: "in te vullen". */
export function vulVerwijzingen(html: string, nodes: ReadonlyMap<string, GegevenNode>, taal: string, openLabel: string): string {
  if (!html.includes('calc-node')) return html;
  return html.replace(/<span class="calc-node[^"]*" data-node="([A-Z]\w*)(?:\.([a-z]\w*))?">[^<]*<\/span>/g, (_m, naam: string, veld: string | undefined) => {
    const u = gegevenTekst(nodes, naam, veld ?? '', taal);
    const data = `data-node="${naam}${veld ? `.${veld}` : ''}"`;
    return u.open
      ? `<span class="calc-node rb-merk rb-open" ${data}>${esc(`${openLabel}: ${u.tekst}`)}</span>`
      : `<span class="calc-node" ${data}>${esc(u.tekst)}</span>`;
  });
}

/** Zet een veld van een node in de rekentekst van een blad; null als de node er niet in staat. */
export function zetNodeVeld(bron: string, naam: string, veld: string, waarde: string): string | null {
  const regels = bron.split(/\r?\n/);
  const schoon = waarde.replace(/\s*\n\s*/g, ' ').trim();
  let uit: string | null = null;
  for (let i = 0; i < regels.length; i++) {
    const t = regels[i].trim();
    const een = NODE_REGEL_RE.exec(t);
    if (een?.[1] === naam) {
      if (veld !== 'waarde') return null;
      regels[i] = `${t.slice(0, t.indexOf('=')).trimEnd()} = ${schoon}`;
      uit = regels.join('\n');
      continue;
    }
    if (NODE_BLOK_RE.exec(t)?.[1] !== naam) continue;
    for (let k = i + 1; k < regels.length && !/^@end\b/i.test(regels[k].trim()); k++) {
      if (VELD_RE.exec(regels[k].trim())?.[1] === veld) { regels[k] = `  ${veld} = ${schoon}`; uit = regels.join('\n'); }
    }
  }
  return uit;
}
