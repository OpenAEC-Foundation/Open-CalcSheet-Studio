/**
 * `@aanzicht` — een blik op het 3D-model van het project, op deze plek in het blad.
 *
 * Een bewaard aanzicht uit het scherm Model, op zijn naam:
 *
 *   @aanzicht "Begane grond"
 *   @aanzicht Voorgevel breedte=120
 *   @view "Ground floor"
 *
 * Of een aanzicht dat het blad zelf beschrijft, met een soort en daaronder, ingesprongen, de
 * snede en wat er te zien is:
 *
 *   @aanzicht plattegrond breedte=160
 *     snede 1,2 m boven "00 begane grond"
 *     toon wanden, ramen, deuren, ruimten
 *     verberg bouwlaag "01 verdieping"
 *
 *   @aanzicht doorsnede
 *     snede door as 3 vanaf links diepte 2 m
 *     verberg ruimten
 *
 * De soort is `plattegrond`, `3d`, `doorsnede`, of een kant voor een aanzicht van opzij:
 * `voor`, `achter`, `links`, `rechts` (Engels: `plan`, `section`, `front`, `back`, `left`,
 * `right`). Een naam die zo heet, zet u tussen aanhalingstekens. De regels eronder mogen ook
 * onder een bewaard aanzicht staan: ze gaan dan over dat aanzicht heen.
 *
 *   snede <hoogte> boven "<bouwlaag>"     horizontaal, gemeten vanaf het peil van de bouwlaag
 *   snede z = <hoogte>                    horizontaal, op een hoogte in het model
 *   snede x = <maat> | snede y = <maat>   verticaal, loodrecht op die as
 *   snede door as <naam>                  verticaal, langs een stramienlijn van het model
 *       … vanaf <kant>                    van welke kant u kijkt (wat ervoor ligt, valt weg)
 *       … diepte <maat>                   hoe ver achter de snede het beeld reikt
 *   toon <soort>, <soort>, …              alleen deze soorten; `toon alles` zet alles weer aan
 *   verberg <soort>, …                    deze soorten niet
 *   maat stramien                         de maten tussen de stramienlijnen, met het totaal en de bollen
 *   maat as <naam> tot as <naam>          de maat tussen twee stramienlijnen
 *   maat totaal                           de buitenmaten van wat in beeld is
 *   maat peilen                           de peilen van de bouwlagen (aanzicht en doorsnede)
 *   maat (x; y) tot (x; y)                tussen twee punten in het model; in een aanzicht (langs; z)
 *   maat ruimten                          in elke ruimte haar breedte en diepte
 *   maat element "<naam>"                 de maten van het element met die naam
 *   label ruimten                         in elke ruimte haar naam, en in een plattegrond haar oppervlakte
 *   schaal 1:100                          de schaal van het beeld op papier
 *   weergave <stijl>                      hoe het beeld getekend wordt: `draadmodel`, `verborgen lijnen`,
 *                                         `geschaduwd` (de standaard) of `kleuren` (elk element in zijn
 *                                         eigen kleur); Engels: `wireframe`, `hidden line`, `shaded`, `colours`
 *
 * Een soort is een IFC-klasse (`IfcWall`) of een woord uit `SOORTWOORDEN` (`wanden`, `walls`),
 * of `bouwlaag "<naam>"` voor een hele bouwlaag. Maten zijn in m, of met `mm` of `cm` erachter.
 * `breedte` is de breedte van de figuur op papier in mm; zonder: de breedte van de tekst.
 *
 * De rekenkern kent het model niet. De regel wordt een lege figuur met de naam en de
 * beschrijving in data-attributen; de app tekent het beeld erin, op het scherm en op papier
 * (desktop: components/model/aanzichtBlok.ts en store/aanzichtDefinitie.ts).
 *
 * Uitvoer
 * -------
 *   <figure class="calc-aanzicht" data-aanzicht="Begane grond" data-breedte="120"></figure>
 *   <figure class="calc-aanzicht" data-aanzicht="" data-def="{…}"></figure>
 */

export const AANZICHT_RE = /^@(?:aanzicht|view)(?:\s+(.*))?$/i;

/** Een ingesprongen regel onder `@aanzicht`: snede, zichtbaarheid. Een toekenning (`toon = 3`) is het niet. */
export const AANZICHT_VERVOLG_RE = /^\s+(snede|toon|verberg|weergave|stijl|maat|schaal|label|labels|section|show|hide|style|display|dimension|scale)(?:\s+(?!=)(.*))?$/i;

export type AanzichtKant = 'voor' | 'achter' | 'links' | 'rechts';
export type AanzichtSoortWoord = 'plattegrond' | '3d' | 'doorsnede' | 'aanzicht';

/**
 * Hoe het beeld getekend wordt: alleen de randen (`draad`), de randen met wat erachter ligt
 * verborgen (`verborgen`), grijs geschaduwd met randen (`geschaduwd`), of elk element in de
 * kleur die het in het model heeft (`kleuren`).
 */
export type AanzichtWeergave = 'draad' | 'verborgen' | 'geschaduwd' | 'kleuren';

const WEERGAVEN: Readonly<Record<string, AanzichtWeergave>> = {
  draadmodel: 'draad', draad: 'draad', wireframe: 'draad',
  verborgenlijnen: 'verborgen', verborgenlijn: 'verborgen', hiddenline: 'verborgen', hiddenlines: 'verborgen',
  geschaduwd: 'geschaduwd', shaded: 'geschaduwd',
  kleuren: 'kleuren', egalekleuren: 'kleuren', materiaalkleuren: 'kleuren', colours: 'kleuren', colors: 'kleuren', consistentcolours: 'kleuren', consistentcolors: 'kleuren',
};

/** Leest een stijl achter `weergave`; spaties, streepjes en hoofdletters maken niet uit. Null als het geen stijl is. */
export function leesWeergave(tekst: string): AanzichtWeergave | null {
  return WEERGAVEN[tekst.toLowerCase().replace(/[\s_-]+/g, '')] ?? null;
}

/** Wat er te zien is: een IFC-klasse of een bouwlaag op naam. */
export type AanzichtFilter = { klasse: string } | { bouwlaag: string };

export type AanzichtSnede =
  /** Horizontaal: `hoogte` in m, vanaf het peil van `boven` of, zonder, in de coördinaten van het model. */
  | { vlak: 'z'; hoogte: number; boven: string | null; diepte: number | null }
  /** Verticaal, loodrecht op x of y, op `op` m. */
  | { vlak: 'x' | 'y'; op: number; vanaf: AanzichtKant | null; diepte: number | null }
  /** Verticaal, langs de stramienlijn met deze naam. */
  | { vlak: 'as'; as: string; vanaf: AanzichtKant | null; diepte: number | null };

/** Een naam: tussen aanhalingstekens, of één woord. */
const NAAM = String.raw`(?:"([^"]*)"|(\S+))`;

/** Een maat op het aanzicht; de app rekent hem uit het model (desktop: store/aanzichtMaten.ts). */
export type AanzichtMaat =
  | { soort: 'stramien' }
  | { soort: 'assen'; van: string; naar: string }
  | { soort: 'totaal' }
  | { soort: 'peilen' }
  /** In elke ruimte (IfcSpace) haar breedte en diepte. */
  | { soort: 'ruimten' }
  /** De maten van de elementen met deze naam of deze GlobalId. */
  | { soort: 'element'; naam: string }
  /** Twee punten in het model, in m: twee of drie getallen elk. */
  | { soort: 'punten'; van: number[]; naar: number[] };

/** Leest wat na `maat` staat; null als het geen maat is. */
export function leesMaatregel(tekst: string): AanzichtMaat | null {
  const s = tekst.trim();
  if (/^(stramien|grid)$/i.test(s)) return { soort: 'stramien' };
  if (/^(totaal|buitenmaat|buitenmaten|overall|total)$/i.test(s)) return { soort: 'totaal' };
  if (/^(peil|peilen|level|levels)$/i.test(s)) return { soort: 'peilen' };
  if (/^(ruimte|ruimten|ruimtes|space|spaces|rooms?)$/i.test(s)) return { soort: 'ruimten' };
  const element = new RegExp(String.raw`^(?:element|elementen|elements?)\s+${NAAM}$`, 'i').exec(s);
  if (element) return { soort: 'element', naam: element[1] ?? element[2] };
  const assen = new RegExp(String.raw`^(?:van\s+|from\s+)?(?:as|axis)\s+${NAAM}\s+(?:tot|to)\s+(?:(?:as|axis)\s+)?${NAAM}$`, 'i').exec(s);
  if (assen) return { soort: 'assen', van: assen[1] ?? assen[2], naar: assen[3] ?? assen[4] };
  const punten = /^(?:van\s+|from\s+)?\(([^)]*)\)\s*(?:tot|to)\s*\(([^)]*)\)$/i.exec(s);
  if (punten) {
    const lees = (p: string) => p.split(';').map((c) => leesMaat(c));
    const van = lees(punten[1]);
    const naar = lees(punten[2]);
    const goed = (p: (number | null)[]): p is number[] => (p.length === 2 || p.length === 3) && p.every((c) => c !== null);
    if (goed(van) && goed(naar) && van.length === naar.length) return { soort: 'punten', van, naar };
  }
  return null;
}

/** Leest `1:100` achter `schaal`; null als het geen schaal is. */
export function leesSchaal(tekst: string): number | null {
  const m = /^1\s*[:/]\s*(\d+(?:[.,]\d+)?)$/.exec(tekst.trim());
  const n = m ? Number(m[1].replace(',', '.')) : NaN;
  return Number.isFinite(n) && n >= 1 ? n : null;
}

/** Wat het blad zelf over het aanzicht zegt; null of leeg waar het niets zegt. */
export interface AanzichtDefinitie {
  soort: AanzichtSoortWoord | null;
  /** Bij een aanzicht van opzij: de kant. */
  kant: AanzichtKant | null;
  snede: AanzichtSnede | null;
  /** Alleen deze; null: geen beperking. */
  toon: AanzichtFilter[] | null;
  verberg: AanzichtFilter[];
  /** De stijl van het beeld; null: die van het bewaarde aanzicht, of geschaduwd. */
  weergave: AanzichtWeergave | null;
  /** De maten op het aanzicht, in de volgorde van het blad. */
  maten: AanzichtMaat[];
  /** 1 op hoeveel; null: het beeld past zich aan de figuur aan. */
  schaal: number | null;
  /** Wat er een label krijgt; nu alleen de ruimten. */
  labels: 'ruimten'[];
  /** Regels of woorden die niet te lezen waren, letterlijk. */
  onbekend: string[];
}

export interface AanzichtRegel {
  /** De naam van een bewaard aanzicht; leeg als de regel er geen noemt. */
  naam: string;
  /** De breedte op papier in mm, of null voor de breedte van de tekst. */
  breedte: number | null;
  /** Wat het blad zelf beschrijft; ontbreekt bij alleen een naam. */
  definitie?: AanzichtDefinitie;
}

/** De kleinste en grootste breedte van een figuur op papier, in mm. */
export const AANZICHT_BREEDTE = { min: 30, max: 180 } as const;

const KANTEN: Readonly<Record<string, AanzichtKant>> = {
  voor: 'voor', front: 'voor', achter: 'achter', back: 'achter', links: 'links', left: 'links', rechts: 'rechts', right: 'rechts',
};
const SOORTEN: Readonly<Record<string, AanzichtSoortWoord>> = {
  plattegrond: 'plattegrond', plan: 'plattegrond', '3d': '3d', doorsnede: 'doorsnede', section: 'doorsnede',
};

/**
 * Gewone woorden voor de soorten bouwdelen, enkelvoud en meervoud, Nederlands en Engels.
 * De waarde is de categorie van de klasse zoals het scherm Model haar kent.
 */
export const SOORTWOORDEN: Readonly<Record<string, string>> = {
  wand: 'IfcWall', wanden: 'IfcWall', muur: 'IfcWall', muren: 'IfcWall', wall: 'IfcWall', walls: 'IfcWall',
  vloer: 'IfcSlab', vloeren: 'IfcSlab', slab: 'IfcSlab', slabs: 'IfcSlab', floor: 'IfcSlab', floors: 'IfcSlab',
  dak: 'IfcRoof', daken: 'IfcRoof', roof: 'IfcRoof', roofs: 'IfcRoof',
  raam: 'IfcWindow', ramen: 'IfcWindow', window: 'IfcWindow', windows: 'IfcWindow',
  deur: 'IfcDoor', deuren: 'IfcDoor', door: 'IfcDoor', doors: 'IfcDoor',
  kolom: 'IfcColumn', kolommen: 'IfcColumn', column: 'IfcColumn', columns: 'IfcColumn',
  balk: 'IfcBeam', balken: 'IfcBeam', ligger: 'IfcBeam', liggers: 'IfcBeam', beam: 'IfcBeam', beams: 'IfcBeam',
  staaf: 'IfcMember', staven: 'IfcMember', member: 'IfcMember', members: 'IfcMember',
  plaat: 'IfcPlate', platen: 'IfcPlate', plate: 'IfcPlate', plates: 'IfcPlate',
  trap: 'IfcStair', trappen: 'IfcStair', stair: 'IfcStair', stairs: 'IfcStair',
  helling: 'IfcRamp', hellingen: 'IfcRamp', ramp: 'IfcRamp', ramps: 'IfcRamp',
  leuning: 'IfcRailing', leuningen: 'IfcRailing', railing: 'IfcRailing', railings: 'IfcRailing',
  ruimte: 'IfcSpace', ruimten: 'IfcSpace', ruimtes: 'IfcSpace', space: 'IfcSpace', spaces: 'IfcSpace',
  fundering: 'IfcFooting', funderingen: 'IfcFooting', footing: 'IfcFooting', footings: 'IfcFooting',
  paal: 'IfcPile', palen: 'IfcPile', pile: 'IfcPile', piles: 'IfcPile',
  wapening: 'IfcReinforcingBar', reinforcement: 'IfcReinforcingBar',
  gevel: 'IfcCurtainWall', gevels: 'IfcCurtainWall', vliesgevel: 'IfcCurtainWall', curtainwall: 'IfcCurtainWall',
  bekleding: 'IfcCovering', bekledingen: 'IfcCovering', afwerking: 'IfcCovering', covering: 'IfcCovering', coverings: 'IfcCovering',
  meubel: 'IfcFurniture', meubels: 'IfcFurniture', meubilair: 'IfcFurniture', furniture: 'IfcFurniture',
  opening: 'IfcOpeningElement', openingen: 'IfcOpeningElement', sparing: 'IfcOpeningElement', sparingen: 'IfcOpeningElement',
};

const leeg = (): AanzichtDefinitie => ({ soort: null, kant: null, snede: null, toon: null, verberg: [], weergave: null, maten: [], schaal: null, labels: [], onbekend: [] });

/** Een maat in meters: `1,2 m`, `1200 mm`, `120 cm`, of een kaal getal in m. Null als het geen maat is. */
export function leesMaat(s: string): number | null {
  const m = /^(-?\d+(?:[.,]\d+)?)\s*(mm|cm|m)?$/i.exec(s.trim());
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const eenheid = (m[2] ?? 'm').toLowerCase();
  return eenheid === 'mm' ? n / 1000 : eenheid === 'cm' ? n / 100 : n;
}

const MAAT = String.raw`(-?\d+(?:[.,]\d+)?\s*(?:mm|cm|m)?)`;

/** `… vanaf links` en `… diepte 2 m` aan het eind van een snede; geeft wat ervoor staat terug. */
function staart(s: string): { rest: string; vanaf: AanzichtKant | null; diepte: number | null } {
  let rest = s.trim();
  let vanaf: AanzichtKant | null = null;
  let diepte: number | null = null;
  for (let i = 0; i < 2; i++) {
    const d = new RegExp(String.raw`(?:^|\s)(?:diepte|depth)\s+${MAAT}$`, 'i').exec(rest);
    if (d && diepte === null) {
      diepte = leesMaat(d[1]);
      rest = rest.slice(0, d.index).trim();
    }
    const v = /(?:^|\s)(?:vanaf|from)\s+(\S+)$/i.exec(rest);
    if (v && vanaf === null && KANTEN[v[1].toLowerCase()]) {
      vanaf = KANTEN[v[1].toLowerCase()];
      rest = rest.slice(0, v.index).trim();
    }
  }
  return { rest, vanaf, diepte: diepte !== null && diepte > 0 ? diepte : null };
}

/** Leest wat na `snede` staat; null als het geen snede is. */
export function leesSnede(tekst: string): AanzichtSnede | null {
  const { rest, vanaf, diepte } = staart(tekst);
  const as = new RegExp(String.raw`^(?:door\s+|through\s+)?(?:as|axis)\s+${NAAM}$`, 'i').exec(rest);
  if (as) return { vlak: 'as', as: as[1] ?? as[2], vanaf, diepte };
  const op = new RegExp(String.raw`^(?:op\s+|at\s+)?([xyz])\s*=\s*${MAAT}$`, 'i').exec(rest);
  if (op) {
    const maat = leesMaat(op[2]);
    if (maat === null) return null;
    const vlak = op[1].toLowerCase() as 'x' | 'y' | 'z';
    return vlak === 'z' ? { vlak, hoogte: maat, boven: null, diepte } : { vlak, op: maat, vanaf, diepte };
  }
  const boven = new RegExp(String.raw`^(?:op\s+|at\s+)?${MAAT}\s+(?:boven|above)\s+${NAAM}$`, 'i').exec(rest);
  if (boven) {
    const maat = leesMaat(boven[1]);
    return maat === null ? null : { vlak: 'z', hoogte: maat, boven: boven[2] ?? boven[3], diepte };
  }
  return null;
}

/** Leest een lijst soorten achter `toon` of `verberg`; wat geen soort is, komt in `onbekend`. */
export function leesFilters(tekst: string, onbekend: string[]): AanzichtFilter[] {
  const uit: AanzichtFilter[] = [];
  // Een komma binnen aanhalingstekens hoort bij de naam van de bouwlaag.
  for (const deel of tekst.match(/(?:"[^"]*"|[^,])+/g) ?? []) {
    const s = deel.trim();
    if (!s) continue;
    const laag = new RegExp(String.raw`^(?:bouwlaag|bouwlagen|storey|story|level)\s+${NAAM}$`, 'i').exec(s);
    if (laag) {
      uit.push({ bouwlaag: laag[1] ?? laag[2] });
      continue;
    }
    const woord = SOORTWOORDEN[s.toLowerCase()];
    if (woord) uit.push({ klasse: woord });
    else if (/^Ifc[A-Za-z]+$/i.test(s)) uit.push({ klasse: `Ifc${s.slice(3)}` });
    else onbekend.push(s);
  }
  return uit;
}

/** Leest wat na `@aanzicht` staat, met de ingesprongen regels eronder. */
export function leesAanzicht(rest: string, vervolg: readonly string[] = []): AanzichtRegel {
  let s = rest.trim();
  let breedte: number | null = null;
  const b = /(?:^|\s)(?:breedte|width)\s*=\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*$/i.exec(s);
  if (b) {
    const mm = Number(b[1].replace(',', '.'));
    if (Number.isFinite(mm)) breedte = Math.min(AANZICHT_BREEDTE.max, Math.max(AANZICHT_BREEDTE.min, mm));
    s = s.slice(0, b.index).trim();
  }
  const gequoot = /^"([^"]*)"$/.exec(s);
  const def = leeg();
  let naam = (gequoot ? gequoot[1] : s).trim();
  // Zonder aanhalingstekens is een soortwoord de soort, geen naam.
  if (!gequoot) {
    const woord = s.toLowerCase();
    if (SOORTEN[woord]) {
      def.soort = SOORTEN[woord];
      naam = '';
    } else if (KANTEN[woord]) {
      def.soort = 'aanzicht';
      def.kant = KANTEN[woord];
      naam = '';
    }
  }
  for (const regel of vervolg) {
    const m = AANZICHT_VERVOLG_RE.exec(regel);
    if (!m) continue;
    const woord = m[1].toLowerCase();
    const tekst = (m[2] ?? '').trim();
    if (woord === 'snede' || woord === 'section') {
      const snede = leesSnede(tekst);
      if (snede) def.snede = snede;
      else def.onbekend.push(regel.trim());
    } else if (woord === 'maat' || woord === 'dimension') {
      const maat = leesMaatregel(tekst);
      if (maat) def.maten.push(maat);
      else def.onbekend.push(regel.trim());
    } else if (woord === 'label' || woord === 'labels') {
      if (/^(ruimte|ruimten|ruimtes|space|spaces|rooms?)$/i.test(tekst)) {
        if (!def.labels.includes('ruimten')) def.labels.push('ruimten');
      } else def.onbekend.push(regel.trim());
    } else if (woord === 'schaal' || woord === 'scale') {
      const schaal = leesSchaal(tekst);
      if (schaal !== null) def.schaal = schaal;
      else def.onbekend.push(regel.trim());
    } else if (woord === 'weergave' || woord === 'stijl' || woord === 'style' || woord === 'display') {
      const weergave = leesWeergave(tekst);
      if (weergave) def.weergave = weergave;
      else def.onbekend.push(regel.trim());
    } else if (woord === 'toon' || woord === 'show') {
      if (/^(alles|all|everything)$/i.test(tekst)) def.toon = null;
      else def.toon = [...(def.toon ?? []), ...leesFilters(tekst, def.onbekend)];
    } else {
      def.verberg.push(...leesFilters(tekst, def.onbekend));
    }
  }
  const zegtIets = def.soort !== null || vervolg.length > 0;
  return zegtIets ? { naam, breedte, definitie: def } : { naam, breedte };
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** De lege figuur waar de app het beeld in tekent. */
export function aanzichtHtml(a: AanzichtRegel): string {
  const def = a.definitie ? ` data-def="${attr(JSON.stringify(a.definitie))}"` : '';
  return `<figure class="calc-aanzicht" data-aanzicht="${attr(a.naam)}"${a.breedte !== null ? ` data-breedte="${a.breedte}"` : ''}${def}></figure>`;
}
