import { beeldPlekHtml, BLAD_BEELD_NAAM } from './bladBeeld.js';
import { femArgumenten } from './femNet.js';
import { splitsArgumenten } from './femBlok.js';
import { FemModel } from './femResultaat.js';
import { toetsHash } from './toetsBlok.js';
import type { EvaluatedFemBeeld, FemBeeldAanzicht, FemRekenmodel, FemBeeldNode, FemBeeldRegel, FemBeeldView, FemBeeldWat } from './types.js';

/**
 * `@fembeeld` — beelden van een `@fem`-plaatmodel, gemaakt door Open FEM Studio, voor de
 * beelden van het blad (bladBeeld.ts).
 *
 *   @fembeeld vloer
 *     vl_last_EG: lasten; EG
 *     vl_mxx_max: mxx; max:UGT_vol|UGT_sb1|UGT_sb2
 *     vl_vx: vx; concat("absmax:"; kc_U); boven
 *     vl_w: vervorming; BGT; iso; "Vervorming BGT"
 *   @end
 *
 * Per regel één beeld: `naam: wat; bron [; aanzicht] [; "titel"]`.
 *   naam      de naam van het beeld in het blad; `beeld("naam")` zet het elders neer
 *   wat       lasten, vervorming, reacties, of een uitkomst van de plaat: w, mxx, myy, mxy,
 *             vx of vy (mx en my mogen ook)
 *   bron      een geval of combinatie, of een omhullende over combinaties: `max:`, `min:`
 *             of `absmax:` met de namen, gescheiden door `|` (een komma wordt in de
 *             rekentaal een liggend streepje). Ook een uitdrukking die zo'n tekst geeft,
 *             zoals `concat("max:"; kc_U)`
 *   aanzicht  iso, boven, voor of zij (Engels: top, front, side); zonder: iso bij lasten,
 *             vervorming en reacties, boven bij een uitkomst van de plaat
 *   titel     het onderschrift tussen aanhalingstekens; zonder: een onderschrift in de
 *             taal van het blad
 *
 * Het blok rekent niets. Het gebruikt het model zoals het `@fem`-blok het in de scope zet:
 * de gevallen met de hash van hun invoer en de factoren van de combinaties. Elk beeld
 * krijgt een sleutel, de hash van die gevallen, de combinaties die het gebruikt en de view.
 * Verandert het model, dan verandert de sleutel en is het bewaarde beeld verouderd.
 *
 * In de werkruimte (modus `vragen`) haalt de app de beelden die ontbreken of verouderd zijn
 * op met `gui_render_views` van FEM Studio en legt ze bij het blad vast (desktop:
 * rekenen/femBeelden.ts). Die tool werkt alleen in de draaiende app van FEM Studio, daarom
 * gaat dat buiten de rekenbladen om (een eigen opdracht van de FEM-brug). Elders toont het
 * blok de bewaarde beelden, of de melding dat een beeld ontbreekt.
 *
 * Een regel mag in een `#if … #else … #end if` staan, net als in een `@fem`-blok: zo
 * horen de beelden van een geval dat er alleen soms is, in hetzelfde blok.
 *
 * Op het blad: de beelden onder elkaar, elk met zijn onderschrift. Achter `#hide` toont het
 * blok niets en zet `beeld("naam")` ze neer waar ze moeten staan.
 */

export const FEM_BEELD_START_RE = /^@(?:fembeeld|femimage)\s+([\p{L}_][\p{L}\p{N}_]*)\s*$/iu;
/** De tool van FEM Studio die de beelden maakt. */
export const FEM_BEELD_TOOL = 'gui_render_views';
/**
 * De tools die de app voor de beelden mag aanroepen, en geen andere: de status van de app
 * van FEM Studio, die app starten, en de beelden maken. Dezelfde lijst staat in de FEM-brug
 * (`BEELD_TOOLS`, packages/desktop/src-tauri/fem-brug/src/lib.rs); scripts/check-blad-beelden.mjs
 * vergelijkt ze.
 */
export const FEM_BEELD_TOOLS = ['gui_status', 'gui_start_app', FEM_BEELD_TOOL] as const;
/** De maat van een beeld in pixels. */
export const FEM_BEELD_PX = { breedte: 1600, hoogte: 1000 } as const;

const WAT: Readonly<Record<string, FemBeeldWat>> = {
  lasten: 'lasten', belastingen: 'lasten', loads: 'lasten',
  vervorming: 'vervorming', deformation: 'vervorming',
  reacties: 'reacties', reactions: 'reacties',
  w: 'w', mxx: 'mxx', mx: 'mxx', myy: 'myy', my: 'myy', mxy: 'mxy', vx: 'vx', vy: 'vy',
};
const AANZICHT: Readonly<Record<string, FemBeeldAanzicht>> = {
  iso: 'iso', boven: 'top', top: 'top', voor: 'front', front: 'front', zij: 'side', side: 'side',
};
const PLAAT: readonly FemBeeldWat[] = ['w', 'mxx', 'myy', 'mxy', 'vx', 'vy'];
const VORM = 'naam: wat; bron [; aanzicht] [; "titel"], met wat lasten, vervorming, reacties, w, mxx, myy, mxy, vx of vy';

/** De regels tussen `@fembeeld model` en `@end`. Fouten worden meldingen met het regelnummer. */
export function leesFemBeeldBlok(model: string, bron: string[], normaliseer: (expr: string) => string): Omit<FemBeeldNode, 'type'> {
  const fouten: string[] = [];
  const regels: FemBeeldRegel[] = [];
  const namen = new Set<string>();
  /** De open `#if`-takken: per tak de voorwaarde zoals hij nu geldt. */
  const takken: { expr: string; anders: boolean; regel: number }[] = [];
  bron.forEach((ruw, i) => {
    const nr = i + 1;
    // `max:G` leest de parser als een formaataanduiding (`:G`) en zet er een merkteken
    // voor (parser.ts, FORMAAT_MARK); hier is het de dubbele punt van een omhullende.
    const t = ruw.replace(/\u0002/g, ':').trim();
    if (t === '' || t.startsWith('//')) return;
    const als = /^#if\s+(.+)$/i.exec(t);
    if (als) return void takken.push({ expr: normaliseer(als[1].trim()), anders: false, regel: nr });
    if (/^#else\s*$/i.test(t)) {
      const tak = takken[takken.length - 1];
      if (!tak || tak.anders) return void fouten.push(`regel ${nr}: #else zonder #if`);
      return void (tak.anders = true);
    }
    if (/^#end\s+if\b/i.test(t)) {
      if (!takken.pop()) fouten.push(`regel ${nr}: #end if zonder #if`);
      return;
    }
    if (t.startsWith('#')) return void fouten.push(`regel ${nr}: in een @fembeeld-blok alleen #if, #else en #end if`);
    const m = /^([\p{L}_][\p{L}\p{N}_]*)\s*:(?!=)\s*(.*)$/u.exec(t);
    if (!m) return void fouten.push(`regel ${nr}: schrijf ${VORM}`);
    const naam = m[1];
    if (!BLAD_BEELD_NAAM.test(naam)) return void fouten.push(`regel ${nr}: de naam ${naam} is te lang (ten hoogste 64 tekens)`);
    // Dezelfde naam mag in twee takken van een #if; de voorwaarden kiezen er één.
    if (namen.has(naam) && !takken.length) return void fouten.push(`regel ${nr}: het beeld ${naam} staat er al`);
    const [eerste, ...rest] = splitsArgumenten(m[2]);
    const wat = WAT[(eerste ?? '').toLowerCase()];
    if (!wat) return void fouten.push(`regel ${nr}: onbekend "${eerste ?? ''}" (bekend: lasten, vervorming, reacties, w, mxx, myy, mxy, vx, vy)`);
    const r: FemBeeldRegel = { regel: nr, naam, wat };
    if (takken.length) r.als = takken.map((k) => (k.anders ? `not(${k.expr})` : `(${k.expr})`));
    for (const veld of rest) {
      const titel = /^"(.*)"$/.exec(veld);
      const aanzicht = AANZICHT[veld.toLowerCase()];
      if (titel) {
        if (r.titel !== undefined) return void fouten.push(`regel ${nr}: twee titels`);
        r.titel = titel[1];
      } else if (aanzicht) {
        if (r.aanzicht) return void fouten.push(`regel ${nr}: twee aanzichten`);
        r.aanzicht = aanzicht;
      } else if (veld) {
        if (r.bron !== undefined) return void fouten.push(`regel ${nr}: twee bronnen ("${r.bron}" en "${veld}"); schrijf ${VORM}`);
        // Een naam of omhullende staat er letterlijk; de rest is een uitdrukking.
        r.bron = /^(max|min|absmax):/i.test(veld) || /^[\p{L}_][\p{L}\p{N}_]*$/u.test(veld) ? veld : `=${normaliseer(veld)}`;
      }
    }
    if (r.bron === undefined) return void fouten.push(`regel ${nr}: ${naam} noemt geen geval, combinatie of omhullende`);
    namen.add(naam);
    regels.push(r);
  });
  for (const k of takken) fouten.push(`regel ${k.regel}: #if zonder #end if`);
  if (!regels.length && !fouten.length) fouten.push('het blok noemt geen beeld');
  return { model, regels, fouten };
}

/** Wat het blok nodig heeft van de rekenkern (evaluator.ts). */
export interface FemBeeldRekenaar {
  reken(expr: string): unknown;
  scope: Record<string, unknown>;
  opties: { toetsModus?: 'vragen' | 'lezen'; taal?: string };
}

const WOORDEN = {
  nl: {
    kop: 'Beelden uit Open FEM Studio', model: 'model',
    geenModel: (m: string) => `Het model ${m} is (nog) niet gerekend: de beelden wachten daarop.`,
    geenPlaat: (m: string) => `${m} is geen plaatmodel van een @fem-blok; @fembeeld maakt alleen beelden van een plaatmodel.`,
    ophalen: 'Beelden opnieuw ophalen',
    wat: { lasten: 'Belastingen', vervorming: 'Vervorming', reacties: 'Reacties', w: 'Doorbuiging w [mm]', mxx: 'Moment m_xx [kNm/m]', myy: 'Moment m_yy [kNm/m]', mxy: 'Wringend moment m_xy [kNm/m]', vx: 'Dwarskracht v_x [kN/m]', vy: 'Dwarskracht v_y [kN/m]' },
    geval: 'geval', combinatie: 'combinatie',
    omhullende: (soort: string, namen: string) => `omhullende (${soort}) over ${namen}`,
    alleCombinaties: 'alle combinaties',
    aanzicht: { iso: '', top: 'bovenaanzicht', front: 'vooraanzicht', side: 'zijaanzicht' },
  },
  en: {
    kop: 'Images from Open FEM Studio', model: 'model',
    geenModel: (m: string) => `The model ${m} has not been calculated (yet): the images wait for it.`,
    geenPlaat: (m: string) => `${m} is not a plate model of an @fem block; @fembeeld only makes images of a plate model.`,
    ophalen: 'Fetch images again',
    wat: { lasten: 'Loads', vervorming: 'Deformation', reacties: 'Reactions', w: 'Deflection w [mm]', mxx: 'Moment m_xx [kNm/m]', myy: 'Moment m_yy [kNm/m]', mxy: 'Twisting moment m_xy [kNm/m]', vx: 'Shear force v_x [kN/m]', vy: 'Shear force v_y [kN/m]' },
    geval: 'load case', combinatie: 'combination',
    omhullende: (soort: string, namen: string) => `envelope (${soort}) over ${namen}`,
    alleCombinaties: 'all combinations',
    aanzicht: { iso: '', top: 'top view', front: 'front view', side: 'side view' },
  },
} as const;

/** Een voorwaarde van `#if`: waar als hij niet 0 is. */
function waar(w: unknown): boolean {
  if (typeof w === 'boolean') return w;
  if (typeof w === 'number') return w !== 0;
  const n = Number(w);
  if (Number.isFinite(n)) return n !== 0;
  throw new Error('de voorwaarde is geen getal');
}

const melding = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error:\s*/, '');

/** Het geval, de combinatie of de omhullende van een regel, als tekst. */
function bronTekst(r: FemBeeldRegel, rekenaar: FemBeeldRekenaar): string {
  if (!r.bron!.startsWith('=')) return r.bron!;
  const w = rekenaar.reken(r.bron!.slice(1));
  if (typeof w !== 'string') throw new Error(`de bron moet een tekst zijn, zoals "UGT" of "max:UGT_1|UGT_2"`);
  return w.trim();
}

type Keuze =
  | { soort: 'geval' | 'combinatie'; naam: string }
  | { soort: 'omhullende'; kind: 'max' | 'min' | 'absmax'; namen: string[] };

function kies(tekst: string, gevallen: string[], combinaties: string[]): Keuze {
  const om = /^(max|min|absmax):(.*)$/i.exec(tekst);
  if (om) {
    // Zoals fem_svg: zonder namen alle combinaties; | of een komma tussen de namen.
    const namen = om[2].split(/[,|]/).map((n) => n.trim()).filter(Boolean);
    for (const n of namen) if (!combinaties.includes(n)) throw new Error(`${n} is geen combinatie van het model (een omhullende gaat over combinaties)`);
    const lijst = namen.length ? namen : combinaties;
    if (!lijst.length) throw new Error('het model heeft geen combinaties voor een omhullende');
    return { soort: 'omhullende', kind: om[1].toLowerCase() as 'max' | 'min' | 'absmax', namen: lijst };
  }
  if (gevallen.includes(tekst)) return { soort: 'geval', naam: tekst };
  if (combinaties.includes(tekst)) return { soort: 'combinatie', naam: tekst };
  throw new Error(`het model heeft geen geval of combinatie "${tekst}" (wel: ${[...gevallen, ...combinaties].join(', ')})`);
}

/** De view voor `gui_render_views`, zonder titel. */
function maakView(r: FemBeeldRegel, k: Keuze): Record<string, unknown> {
  const plaat = PLAAT.includes(r.wat);
  const view: Record<string, unknown> = {
    name: r.naam,
    view: r.aanzicht ?? (plaat ? 'top' : 'iso'),
    legend: true,
    width_px: FEM_BEELD_PX.breedte,
    height_px: FEM_BEELD_PX.hoogte,
  };
  const welke = k.soort === 'omhullende' ? { envelope: { kind: k.kind, combinations: k.namen } } : k.soort === 'geval' ? { case: k.naam } : { combination: k.naam };
  if (plaat) {
    view.show = { supports: true, plates: true };
    view.plate_result = { quantity: r.wat, ...welke };
  } else {
    if (k.soort === 'omhullende') throw new Error(`${r.wat} gaat over één geval of combinatie, niet over een omhullende`);
    view.show = { supports: true, plates: true, ...(r.wat === 'lasten' ? { loads: true } : r.wat === 'vervorming' ? { deformation: true } : { reactions: true }) };
    Object.assign(view, welke);
  }
  return view;
}

function titelVan(r: FemBeeldRegel, k: Keuze, taal: 'nl' | 'en'): string {
  const w = WOORDEN[taal];
  const welke = k.soort === 'omhullende' ? w.omhullende(k.kind, k.namen.join(', ')) : `${k.soort === 'geval' ? w.geval : w.combinatie} ${k.naam}`;
  const aanzicht = w.aanzicht[(r.aanzicht ?? (PLAAT.includes(r.wat) ? 'top' : 'iso'))];
  return `${w.wat[r.wat]} — ${welke}${aanzicht ? `, ${aanzicht}` : ''}`;
}

export function bouwFemBeeld(node: FemBeeldNode, r: FemBeeldRekenaar): EvaluatedFemBeeld {
  const taal = r.opties.taal?.toLowerCase().startsWith('en') ? 'en' : 'nl';
  const w = WOORDEN[taal];
  const basis = {
    type: 'fembeeld' as const,
    model: node.model,
    taal,
    ...(node.hidden ? { verborgen: true } : {}),
    ...(node.scherm ? { scherm: true } : {}),
  };
  if (node.fouten.length) return { ...basis, status: 'fout', melding: node.fouten.join('; '), beelden: [] };
  // De regels waarvan de #if-takken gelden; een voorwaarde die niet rekent, is een fout.
  let regels: FemBeeldRegel[];
  try {
    regels = node.regels.filter((g) => (g.als ?? []).every((v) => waar(r.reken(v))));
  } catch (e) {
    return { ...basis, status: 'fout', melding: `#if: ${melding(e)}`, beelden: [] };
  }
  const dubbel = regels.find((g, i) => regels.findIndex((h) => h.naam === g.naam) !== i);
  if (dubbel) return { ...basis, status: 'fout', melding: `regel ${dubbel.regel}: het beeld ${dubbel.naam} staat er al`, beelden: [] };
  // Zonder model: de bewaarde beelden staan er wel, zonder sleutel.
  const zonder = (): FemBeeldView[] => regels.map((g) => ({ naam: g.naam, titel: g.titel ?? g.naam }));
  const model = r.scope[node.model];
  if (model !== undefined && !(model instanceof FemModel)) return { ...basis, status: 'fout', melding: w.geenPlaat(node.model), beelden: zonder() };
  const bron = model instanceof FemModel ? model.beeldBron : undefined;
  if (!bron) return { ...basis, status: 'geen-model', melding: w.geenModel(node.model), beelden: zonder() };

  const factoren = new Map(bron.combinaties.map((c) => [c.naam, Object.fromEntries(c.factoren.map((f, i) => [bron.gevallen[i], f]).filter(([, f]) => f !== 0))]));
  const combinatieNamen = bron.combinaties.map((c) => c.naam);
  const gebruikt = new Set<string>();
  const beelden: FemBeeldView[] = regels.map((g) => {
    try {
      const k = kies(bronTekst(g, r), bron.gevallen, combinatieNamen);
      const view = maakView(g, k);
      const eigen = k.soort === 'combinatie' ? [k.naam] : k.soort === 'omhullende' ? k.namen : [];
      // Een combinatie met alleen factoren 0 (een geval dat er nu niet is) heeft niets te tekenen.
      for (const c of eigen) if (!Object.keys(factoren.get(c) ?? {}).length) throw new Error(`de combinatie ${c} is nu overal 0`);
      for (const c of eigen) gebruikt.add(c);
      // Een beeld met lasten tekent de lasten van de gevallen als vlakken en punten: die
      // horen in de sleutel, zodat een ouder beeld met losse knooplasten verouderd is.
      const metLasten = (view.show as Record<string, unknown>).loads === true;
      const sleutel = toetsHash(FEM_BEELD_TOOL, {
        gevallen: bron.gevallen.map((n, i) => [n, bron.hashes[i]]),
        combinaties: eigen.map((c) => [c, factoren.get(c)]),
        view,
        ...(metLasten ? { displayLoads: bron.gevallen.map((n, i) => [n, bron.weergave?.[i] ?? []]) } : {}),
      });
      return { naam: g.naam, titel: g.titel ?? titelVan(g, k, taal), sleutel, view };
    } catch (e) {
      return { naam: g.naam, titel: g.titel ?? g.naam, fout: `regel ${g.regel}: ${melding(e)}` };
    }
  });
  return {
    ...basis,
    status: 'klaar',
    beelden,
    gevallen: bron.gevallen.map((naam, i) => ({
      naam,
      hash: bron.hashes[i],
      ...(bron.weergave?.[i]?.length ? { displayLoads: bron.weergave[i] as unknown as Record<string, unknown>[] } : {}),
    })),
    combinaties: combinatieNamen.filter((c) => gebruikt.has(c)).map((c) => ({ name: c, factors: factoren.get(c)! })),
    ...(r.opties.toetsModus === 'vragen' ? { vragen: true } : {}),
  };
}

/**
 * De argumenten van `gui_render_views` voor een doorgerekend blok: het gedeelde model
 * (`request`, de invoer van `solve_open_fem_3d` zonder lasten), per geval de lasten
 * (`cases`), de combinaties en de views. `modellen`: per geval van het blok het
 * rekenmodel, zoals het `@fem`-blok het met zijn antwoord bewaarde (femNet.ts). `namen`:
 * alleen deze beelden; zonder: alle beelden die een sleutel hebben.
 */
export function femBeeldArgumenten(node: EvaluatedFemBeeld, modellen: readonly FemRekenmodel[], namen?: readonly string[]): Record<string, unknown> {
  const gevallen = node.gevallen ?? [];
  if (!gevallen.length || modellen.length !== gevallen.length) throw new Error(`het model ${node.model} is niet compleet gerekend`);
  const views = node.beelden.filter((b) => b.view && b.sleutel && (!namen || namen.includes(b.naam)));
  const perGeval = modellen.map((m) => femArgumenten(m));
  const { surfaceLoads: _s, nodalLoads: _n, ...request } = perGeval[0];
  // Een beeld met lasten tekent de vlakken en punten (`displayLoads`) in plaats van de
  // knooplasten waarin een vlaklast op een rechthoek en een puntlast gerekend worden.
  const metLasten = views.some((v) => (v.view!.show as Record<string, unknown> | undefined)?.loads === true);
  const cases = perGeval.map((a, i) => ({
    name: gevallen[i].naam,
    surfaceLoads: (a.surfaceLoads as unknown[] | undefined) ?? [],
    nodalLoads: (a.nodalLoads as unknown[] | undefined) ?? [],
    ...(metLasten && gevallen[i].displayLoads?.length ? { displayLoads: gevallen[i].displayLoads } : {}),
  }));
  const nodig = new Set<string>();
  for (const v of views) {
    const welke = (v.view!.plate_result as Record<string, unknown> | undefined) ?? v.view!;
    if (typeof welke.combination === 'string') nodig.add(welke.combination);
    const om = welke.envelope as { combinations?: string[] } | undefined;
    for (const c of om?.combinations ?? []) nodig.add(c);
  }
  return {
    request,
    cases,
    combinations: (node.combinaties ?? []).filter((c) => nodig.has(c.name)),
    views: views.map((v) => v.view),
    timeout_s: 300,
  };
}

// ── Tonen ────────────────────────────────────────────────────────────────────

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** De sleutels van nu, ook achter `#hide`: daarmee ziet `beeld("naam")` elders of een beeld verouderd is. */
function sleutelsHtml(node: EvaluatedFemBeeld): string {
  const paren = node.beelden.filter((b) => b.sleutel).map((b) => `${b.naam}=${b.sleutel}`);
  return paren.length ? `<span class="calc-fembeeld-sleutels" data-sleutels="${esc(paren.join(' '))}"></span>` : '';
}

/** Het blok op het blad: de beelden onder elkaar, elk met zijn onderschrift. */
export function renderFemBeeld(node: EvaluatedFemBeeld): string {
  const sleutels = sleutelsHtml(node);
  if (node.verborgen) return sleutels;
  const w = WOORDEN[node.taal === 'en' ? 'en' : 'nl'];
  const scherm = node.scherm ? ' alleen-scherm' : '';
  const kop = `<p class="calc-fembeeld-kop alleen-scherm"><strong>${esc(w.kop)}</strong> — ${esc(w.model)} ${esc(node.model)}</p>`;
  const status = node.melding ? `<p class="calc-blad-beeld-melding${node.status === 'geen-model' ? ' alleen-scherm' : ''}">${esc(node.melding)}</p>` : '';
  const figuren = node.beelden
    .map((b) => (b.fout ? `<p class="calc-blad-beeld-melding">${esc(b.naam)}: ${esc(b.fout)}</p>` : '') + beeldPlekHtml({ naam: b.naam, sleutel: b.sleutel, titel: b.titel }, node.taal))
    .join('');
  const knop = node.vragen && node.status === 'klaar'
    ? `<p class="alleen-scherm"><button type="button" class="calc-toets-opnieuw" data-fembeeld-ophalen="${esc(node.model)}">${esc(w.ophalen)}</button></p>`
    : '';
  return `<div class="calc-fembeeld${scherm}" data-fembeeld="${esc(node.model)}">${kop}${status}${figuren}${knop}${sleutels}</div>`;
}

/** De opmaak, bij de andere blokken in renderer.ts. */
export const FEM_BEELD_CSS = `
.calc-fembeeld { margin: 6px 0 10px; }
.calc-fembeeld-kop { margin: 0 0 4px; }
`;
