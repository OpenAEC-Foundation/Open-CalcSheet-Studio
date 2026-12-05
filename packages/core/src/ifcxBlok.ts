import { balklaagIfcxDocument, balklaagInvoerUitScope } from './balklaagIfcx.js';
import { drieDSvg } from './drieD.js';
import { ifcxNaarScene, leesIfcx } from './ifcxLezen.js';
import type { IfcxBestand } from './ifcx/typen.js';
import { jsonVoorAttribuut } from './jsAttribuut.js';
import type { EvaluatedIfcxBlok, IfcxBlokNode } from './types.js';
import { vloerOpPalenIfcxDocument, vloerOpPalenInvoerUitScope } from './vloerOpPalenIfcx.js';

/**
 * Het 3D-beeld van een module, uitgelezen uit een IFCX-document, en het IFC-stuk dat
 * het blad aan de IFC van het project levert: de regel `@ifcx`.
 *
 *   @ifcx balklaag hoogte=340 papier={{druk_3d}}
 *   @ifcx vloer-op-palen ifc=ja papier=nee
 *
 * Eerst de bron: de generator die uit de waarden van het blad het document maakt
 * (IFCX_BRONNEN hieronder). Opties:
 *   hoogte=340     hoogte van het beeld op het scherm in px (standaard 320)
 *   papier=ja|nee  ook op de uitdraai, of `{{…}}` (0 is nee); standaard ja
 *   taal=en        de taal van de namen in het document; standaard Nederlands
 *   ifc=ja|nee     de elementen gaan ook in de IFC van het project (ifcxStuk.ts),
 *                  of `{{…}}`; standaard nee
 *   beeld=ja|nee   het 3D-beeld in de uitwerking; standaard ja. Met beeld=nee, of in
 *                  een `#hide`-stuk, levert het blok alleen het IFC-stuk.
 *
 * De renderer schrijft `<div class="calc-ifcx" data-ifcx="…">` met het document
 * als JSON en daarin een stilstaande projectie van wat er uit dat document te
 * lezen is. De app zet er een draaibaar beeld overheen en maakt er de afbeelding
 * voor papier van (components/calc/ifcxBlok.ts). Zowel het beeld als de afbeelding
 * lezen alleen het document: een tweede route vanuit de module is er niet. De IFC van
 * het project leest hetzelfde document (store/projectIfcx.ts).
 */

/**
 * Een generator: uit de waarden van het blad op de plek van het blok een document, of
 * null met de reden in `zonder`. Een nieuwe module komt erbij met één regel hier en
 * haar eigen bestand, zoals balklaagIfcx.ts en vloerOpPalenIfcx.ts.
 */
export interface IfcxBron {
  maak(scope: Record<string, unknown>, opties: { taal?: string }): IfcxBestand | null;
  /** De melding als er niets te maken valt. */
  zonder: string;
}

export const IFCX_BRONNEN: Readonly<Record<string, IfcxBron>> = {
  balklaag: {
    maak: (scope, o) => {
      const invoer = balklaagInvoerUitScope(scope);
      return invoer ? balklaagIfcxDocument(invoer, { taal: o.taal }) : null;
    },
    zonder: 'dit blad heeft geen balk met een doorsnede (b_balk en h_balk)',
  },
  'vloer-op-palen': {
    maak: (scope, o) => {
      const invoer = vloerOpPalenInvoerUitScope(scope);
      return invoer ? vloerOpPalenIfcxDocument(invoer, { taal: o.taal }) : null;
    },
    zonder: 'dit blad heeft geen vloer op een paalraster (L_x, L_y, n_r, a_r en h)',
  },
};

export const IFCX_RE = /^@ifcx(?:\s+(.*))?$/i;

const INVULLING_RE = /\{\{([\s\S]*?)\}\}/g;

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Leest wat er achter `@ifcx` staat. Fouten worden meldingen. */
export function leesIfcxBlok(
  rest: string,
  normaliseer: (expr: string) => string,
): Pick<IfcxBlokNode, 'bron' | 'hoogte' | 'papier' | 'taal' | 'ifc' | 'beeld' | 'fouten'> {
  const uit: Pick<IfcxBlokNode, 'bron' | 'hoogte' | 'papier' | 'taal' | 'ifc' | 'beeld' | 'fouten'> = { bron: '', fouten: [] };
  const norm = (t: string) => t.replace(INVULLING_RE, (_m, e: string) => `{{${normaliseer(e.trim())}}}`);
  const delen = rest.match(/(?:\{\{[\s\S]*?\}\}|\S)+/g) ?? [];
  uit.bron = (delen.shift() ?? '').toLowerCase();
  if (!uit.bron) uit.fouten.push('IFCX-blok: geen bron; schrijf bijvoorbeeld @ifcx balklaag');
  for (const deel of delen) {
    const m = deel.match(/^(hoogte|papier|taal|ifc|beeld)=(.+)$/i);
    if (!m) uit.fouten.push(`IFCX-blok: onbekende optie "${deel}" (bekend: hoogte=…, papier=…, taal=…, ifc=…, beeld=…)`);
    else if (m[1].toLowerCase() === 'hoogte') uit.hoogte = norm(m[2]);
    else if (m[1].toLowerCase() === 'taal') uit.taal = m[2].toLowerCase();
    else if (m[1].toLowerCase() === 'ifc') uit.ifc = norm(m[2]);
    else if (m[1].toLowerCase() === 'beeld') uit.beeld = norm(m[2]);
    else uit.papier = norm(m[2]);
  }
  return uit;
}

/** Wat het blok nodig heeft van de rekenkern (evaluator.ts). */
export interface IfcxBlokRekenaar {
  reken(expr: string): unknown;
  /** De waarden van het blad op deze plek. */
  scope: Record<string, unknown>;
}

function waardeVan(tekst: string, r: IfcxBlokRekenaar): unknown {
  const f = tekst.match(/^\{\{([\s\S]+)\}\}$/);
  return f ? r.reken(f[1]) : tekst;
}

/** Rekent een `@ifcx`-regel door. Gooit niet: wat misgaat, wordt een melding. */
export function bouwIfcxBlok(node: IfcxBlokNode, r: IfcxBlokRekenaar): EvaluatedIfcxBlok {
  const meldingen = [...node.fouten];

  let hoogte = 320;
  if (node.hoogte) {
    try {
      const n = Number(waardeVan(node.hoogte, r));
      if (!Number.isFinite(n)) throw new Error('is geen getal');
      hoogte = Math.round(Math.min(1200, Math.max(120, n)));
    } catch (err) {
      meldingen.push(`IFCX-blok: hoogte ${node.hoogte}: ${(err as Error).message}`);
    }
  }

  /** Een ja/nee-optie: `nee`, `uit` en 0 zijn nee, de rest ja. */
  const jaNee = (optie: 'papier' | 'ifc' | 'beeld', standaard: boolean): boolean => {
    const tekst = node[optie];
    if (!tekst) return standaard;
    try {
      const v = waardeVan(tekst, r);
      return typeof v === 'string' ? !/^(nee|uit|0)$/i.test(v) : Number(v) !== 0;
    } catch (err) {
      meldingen.push(`IFCX-blok: ${optie} ${tekst}: ${(err as Error).message}`);
      return standaard;
    }
  };
  const papier = jaNee('papier', true);
  const ifc = jaNee('ifc', false);
  // In een #hide-stuk is er geen beeld: dan levert het blok alleen het IFC-stuk.
  const beeld = !node.hidden && jaNee('beeld', true);

  let document: EvaluatedIfcxBlok['document'] = null;
  const bron = IFCX_BRONNEN[node.bron];
  if (bron) {
    try {
      document = bron.maak(r.scope, { taal: node.taal });
      if (!document) meldingen.push(`IFCX-blok: ${bron.zonder}`);
    } catch (err) {
      meldingen.push(`IFCX-blok: ${node.bron}: ${(err as Error).message}`);
    }
  } else if (node.bron) {
    meldingen.push(`IFCX-blok: onbekende bron "${node.bron}" (bekend: ${Object.keys(IFCX_BRONNEN).join(', ')})`);
  }
  return { type: 'ifcx', document, hoogte, papier, ifc, beeld, meldingen };
}

/** Het blok in de uitwerking: de meldingen, dan het beeld met het document als JSON. */
export function renderIfcxBlok(node: EvaluatedIfcxBlok): string {
  const meldingen = node.meldingen.map((m) => `<p class="calc-3d-melding">${escapeHtml(m)}</p>`).join('');
  // Zonder beeld (alleen het IFC-stuk): hooguit de meldingen, op het scherm.
  if (node.beeld === false) return meldingen ? `<div class="calc-ifcx calc-ifcx-leeg alleen-scherm">${meldingen}</div>` : '';
  if (!node.document) return `<div class="calc-ifcx calc-ifcx-leeg">${meldingen}</div>`;
  const gelezen = leesIfcx(node.document);
  const wortel = gelezen.elementen.length ? node.document.data.find((k) => typeof k.attributes?.['bsi::ifc::prop::Description'] === 'string') : undefined;
  const bijschrift = wortel?.attributes?.['bsi::ifc::prop::Description'] as string | undefined;
  return `<div class="calc-ifcx${node.papier ? '' : ' alleen-scherm'}" data-ifcx="${escapeHtml(jsonVoorAttribuut(node.document))}">${meldingen}`
    + `<div class="calc-ifcx-beeld" style="height:${node.hoogte}px">${drieDSvg(ifcxNaarScene(gelezen, node.hoogte))}</div>`
    + (bijschrift ? `<p class="calc-ifcx-bijschrift">${escapeHtml(bijschrift)}</p>` : '')
    + '</div>';
}
