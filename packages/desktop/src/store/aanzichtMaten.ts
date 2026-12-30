/**
 * De maatvoering op een aanzicht (`maat` onder `@aanzicht`, core: aanzichtBlok.ts): van wat het
 * blad vraagt naar lijnen en teksten op papier.
 *
 * Een plattegrond, een aanzicht van opzij en een doorsnede zijn evenwijdige projecties: een punt
 * in het model heeft een vaste plek op het vel, en een afstand op het vel is een afstand in het
 * model. Daarmee zijn maten te tekenen als lijnen over het beeld heen, los van de afbeelding
 * zelf. In een 3D-beeld kan dat niet, en daar komt een melding.
 *
 * De maten hangen aan het model: het stramien, twee stramienlijnen, de peilen van de bouwlagen
 * of de buitenmaat van wat in beeld is. Verandert het model, dan verandert de maat mee. Twee
 * losse punten kunnen ook.
 *
 * Alle uitkomsten zijn in mm op papier, met de oorsprong linksboven in het beeld. De waarden in
 * de maatteksten zijn mm in het model, zoals op een bouwtekening.
 *
 * Puur en zonder imports van waarde: de controlescripts laden dit bestand in Node.
 */
import type { AanzichtMaat } from "@ifc-calc/core";
import type { Doos, Punt3, Stand } from "./aanzichten.ts";
import type { ModelAs, ModelPeil } from "./modellen.ts";

export type MaatMelding =
  | { soort: "maat3d" }
  | { soort: "as"; naam: string }
  | { soort: "assenKruisen"; van: string; naar: string }
  | { soort: "geenStramien" }
  | { soort: "peilenInPlattegrond" }
  | { soort: "geenPeilen" }
  | { soort: "punt" }
  | { soort: "geenRuimten" }
  | { soort: "element"; naam: string }
  | { soort: "pastNiet" };

/** Een ruimte of een element om te bematen of te benoemen: de naam en de omhullende doos. */
export interface MaatVorm {
  /** De GlobalId, of het pad in een IFCX-document. */
  id: string;
  naam: string;
  doos: Doos;
  /** Bij een ruimte: de tweede regel van het label, zoals `34,5 m²`. */
  onder?: string;
}

/** De omhullende doos van een vorm; null zonder punten. */
export function doosVan(posities: ArrayLike<number>): Doos | null {
  if (posities.length < 3) return null;
  const min: Punt3 = [Infinity, Infinity, Infinity];
  const max: Punt3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < posities.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], posities[i + k]);
      max[k] = Math.max(max[k], posities[i + k]);
    }
  }
  return { min, max };
}

/** Het vloeroppervlak van een ruimte in m²: de driehoeken die op haar onderkant liggen. */
export function vloerOppervlak(posities: ArrayLike<number>, indices: ArrayLike<number>): number {
  const doos = doosVan(posities);
  if (!doos) return 0;
  const onder = doos.min[2] + 0.001;
  let som = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    if (posities[a + 2] > onder || posities[b + 2] > onder || posities[c + 2] > onder) continue;
    som += Math.abs((posities[b] - posities[a]) * (posities[c + 1] - posities[a + 1]) - (posities[c] - posities[a]) * (posities[b + 1] - posities[a + 1])) / 2;
  }
  return som;
}

export interface MaatTekst {
  x: number;
  y: number;
  tekst: string;
  /** Graden, tegen de klok in; een verticale maat staat op −90. */
  hoek: number;
  anker: "start" | "middle" | "end";
}

export interface Maattekening {
  /** Maatlijnen, hulplijnen en maatstreepjes: x1, y1, x2, y2. */
  lijnen: [number, number, number, number][];
  /** Stramienlijnen over het beeld, streep-stip. */
  assen: [number, number, number, number][];
  teksten: MaatTekst[];
  /** De bol met de naam van een stramienlijn. */
  bollen: { x: number; y: number; r: number; tekst: string }[];
  meldingen: MaatMelding[];
}

export interface MaatInvoer {
  maten: readonly AanzichtMaat[];
  /** De stand van de camera waarmee het beeld getekend is. */
  stand: Stand;
  /** Breedte gedeeld door hoogte van het beeld. */
  verhouding: number;
  /** De breedte van het beeld op papier, in mm. */
  breedteMm: number;
  /** Wat er in beeld is: de omhullende doos van de zichtbare elementen, binnen de doorsnededoos. */
  inhoud: Doos;
  peilen: readonly ModelPeil[];
  stramien: readonly ModelAs[];
  /** De ruimten in beeld, voor `maat ruimten` en `label ruimten`. */
  ruimten?: readonly MaatVorm[];
  /** De elementen in beeld, voor `maat element "naam"`. */
  elementen?: readonly MaatVorm[];
  /** Wat er een label krijgt. */
  labels?: readonly "ruimten"[];
}

/** Afstanden op papier, in mm. */
export const MAAT = {
  /** Van de tekening tot de eerste maatlijn, en van maatlijn tot maatlijn. */
  eerste: 7,
  rij: 6,
  /** Hoe ver een hulplijn voorbij de maatlijn doorloopt, en de halve lengte van een maatstreepje. */
  over: 1.5,
  streep: 1.1,
  /** De tekst staat dit stuk los van zijn maatlijn. */
  tekst: 0.9,
  /** De straal van een stramienbol. */
  bol: 2.6,
  /** Een maat in een ruimte ligt dit stuk binnen haar rand; een ruimte die kleiner is dan `kleinste` krijgt er geen. */
  binnen: 4,
  kleinste: 12,
  /** Hoeveel elementen met dezelfde naam hooguit een maat krijgen. */
  meeste: 6,
  /** Twee plekken die dichter bij elkaar liggen, zijn dezelfde plek. */
  gelijk: 0.2,
} as const;

/** Hoeveel ruimer het beeld moet zijn om de maatlijnen om de tekening heen kwijt te kunnen. */
export const RUIMTE_VOOR_MATEN = 1.45;

const min = (a: Punt3, b: Punt3): Punt3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const inp = (a: Punt3, b: Punt3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const uit = (a: Punt3, b: Punt3): Punt3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v: Punt3): Punt3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Een maat in het model (m) als tekst op de tekening: hele mm, zonder scheidingsteken. */
export const maatTekst = (meter: number) => String(Math.round(Math.abs(meter) * 1000));

/** Een peil (m) als tekst: `0`, `+2800`, `−300`. */
export const peilTekst = (meter: number) => {
  const mm = Math.round(meter * 1000);
  return mm === 0 ? "0" : `${mm > 0 ? "+" : "−"}${Math.abs(mm)}`;
};

/**
 * De projectie van het model op het vel, voor een evenwijdige stand: geeft de plek van een
 * punt in mm, en hoeveel mm op papier één meter in het model is.
 */
export function projectie(stand: Stand, verhouding: number, breedteMm: number): { naarVel: (p: Punt3) => [number, number]; mmPerMeter: number; rechts: Punt3; boven: Punt3 } {
  const hoogteMm = breedteMm / verhouding;
  const kijk = norm(min(stand.doel, stand.positie));
  const rechts = norm(uit(kijk, stand.op));
  const boven = uit(rechts, kijk);
  const mmPerMeter = hoogteMm / (2 * stand.halveHoogte);
  return {
    mmPerMeter, rechts, boven,
    naarVel: (p) => {
      const d = min(p, stand.doel);
      return [breedteMm / 2 + inp(d, rechts) * mmPerMeter, hoogteMm / 2 - inp(d, boven) * mmPerMeter];
    },
  };
}

/** De schaal van het beeld: 1 op hoeveel. */
export function schaalVan(stand: Stand, verhouding: number, breedteMm: number): number {
  return (2 * stand.halveHoogte * verhouding * 1000) / breedteMm;
}

/** De halve hoogte van het beeld (m) bij een schaal van 1 op `schaal`. */
export function halveHoogteBijSchaal(schaal: number, verhouding: number, breedteMm: number): number {
  return (breedteMm * schaal) / 1000 / verhouding / 2;
}

interface Plek {
  /** De plek langs de maatlijn, in mm op het vel. */
  op: number;
  naam: string;
}

/** Sorteert en haalt plekken die samenvallen weg. */
function geordend(plekken: Plek[]): Plek[] {
  const s = [...plekken].sort((a, b) => a.op - b.op);
  return s.filter((p, i) => i === 0 || p.op - s[i - 1].op > MAAT.gelijk);
}

export function maatTekening(inv: MaatInvoer): Maattekening {
  const t: Maattekening = { lijnen: [], assen: [], teksten: [], bollen: [], meldingen: [] };
  if (inv.maten.length === 0 && !inv.labels?.length) return t;
  if (!inv.stand.orthografisch || !(inv.stand.halveHoogte > 0)) {
    t.meldingen.push({ soort: "maat3d" });
    return t;
  }
  const { naarVel, mmPerMeter, boven } = projectie(inv.stand, inv.verhouding, inv.breedteMm);
  const isPlattegrond = Math.abs(boven[2]) < 0.5;
  const midden: Punt3 = [(inv.inhoud.min[0] + inv.inhoud.max[0]) / 2, (inv.inhoud.min[1] + inv.inhoud.max[1]) / 2, (inv.inhoud.min[2] + inv.inhoud.max[2]) / 2];

  // Het vak van de tekening op het vel: de acht hoeken van wat in beeld is.
  const vak = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const x of [inv.inhoud.min[0], inv.inhoud.max[0]]) for (const y of [inv.inhoud.min[1], inv.inhoud.max[1]]) for (const z of [inv.inhoud.min[2], inv.inhoud.max[2]]) {
    const [u, v] = naarVel([x, y, z]);
    vak.x0 = Math.min(vak.x0, u);
    vak.x1 = Math.max(vak.x1, u);
    vak.y0 = Math.min(vak.y0, v);
    vak.y1 = Math.max(vak.y1, v);
  }

  /** Het vak van een doos op het vel. */
  const opVel = (d: Doos) => {
    const r = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const x of [d.min[0], d.max[0]]) for (const y of [d.min[1], d.max[1]]) for (const z of [d.min[2], d.max[2]]) {
      const [u, v] = naarVel([x, y, z]);
      r.x0 = Math.min(r.x0, u);
      r.x1 = Math.max(r.x1, u);
      r.y0 = Math.min(r.y0, v);
      r.y1 = Math.max(r.y1, v);
    }
    return r;
  };
  // De ruimten die de kijker ziet: van voor naar achter, en een ruimte waarvan het midden achter
  // een nadere ruimte valt, doet niet mee. Zo krijgt in een doorsnede alleen de doorgesneden
  // ruimte een naam, en in een plattegrond niet ook de ruimte eronder.
  const kijk = norm(min(inv.stand.doel, inv.stand.positie));
  const hart = (d: Doos): Punt3 => [(d.min[0] + d.max[0]) / 2, (d.min[1] + d.max[1]) / 2, (d.min[2] + d.max[2]) / 2];
  const ruimtenInBeeld: { vorm: MaatVorm; v: ReturnType<typeof opVel> }[] = [];
  // De afstand tot de kijker op de mm, zodat ruimten op dezelfde diepte hun volgorde houden.
  const diepte = (d: Doos) => Math.round((inp(min(d.min, inv.stand.positie), kijk) + inp(min(d.max, inv.stand.positie), kijk)) * 500);
  const opDiepte = (inv.ruimten ?? []).map((vorm, nr) => ({ vorm, nr, d: diepte(vorm.doos) })).sort((a, b) => a.d - b.d || a.nr - b.nr);
  for (const { vorm } of opDiepte) {
    const v = opVel(vorm.doos);
    const [x, y] = naarVel(hart(vorm.doos));
    if (ruimtenInBeeld.some((r) => x > r.v.x0 && x < r.v.x1 && y > r.v.y0 && y < r.v.y1)) continue;
    ruimtenInBeeld.push({ vorm, v });
  }

  // De stramienbollen komen pas na alle maatrijen, zodat geen hulplijn erdoorheen loopt.
  const bollenOnder: Plek[] = [];
  const bollenLinks: Plek[] = [];

  // Maatlijnen onder de tekening (liggend) en links ervan (staand), elk in een eigen rij.
  let liggend = 0;
  let staand = 0;
  const rijOnder = () => vak.y1 + MAAT.eerste + MAAT.rij * liggend++;
  const rijLinks = () => vak.x0 - MAAT.eerste - MAAT.rij * staand++;

  const streepje = (x: number, y: number) => t.lijnen.push([x - MAAT.streep, y + MAAT.streep, x + MAAT.streep, y - MAAT.streep]);

  /** Een liggende ketting: maten tussen opeenvolgende plekken, op hoogte `y`. */
  const kettingLiggend = (plekken: Plek[], y: number) => {
    t.lijnen.push([plekken[0].op - MAAT.over, y, plekken[plekken.length - 1].op + MAAT.over, y]);
    for (const p of plekken) {
      t.lijnen.push([p.op, vak.y1 + 1, p.op, y + MAAT.over]);
      streepje(p.op, y);
    }
    for (let i = 1; i < plekken.length; i++) {
      t.teksten.push({ x: (plekken[i - 1].op + plekken[i].op) / 2, y: y - MAAT.tekst, tekst: maatTekst((plekken[i].op - plekken[i - 1].op) / mmPerMeter), hoek: 0, anker: "middle" });
    }
  };
  /** Een staande ketting, op `x`; de tekst leest van onder naar boven. */
  const kettingStaand = (plekken: Plek[], x: number) => {
    t.lijnen.push([x, plekken[0].op - MAAT.over, x, plekken[plekken.length - 1].op + MAAT.over]);
    for (const p of plekken) {
      t.lijnen.push([vak.x0 - 1, p.op, x - MAAT.over, p.op]);
      streepje(x, p.op);
    }
    for (let i = 1; i < plekken.length; i++) {
      t.teksten.push({ x: x - MAAT.tekst, y: (plekken[i - 1].op + plekken[i].op) / 2, tekst: maatTekst((plekken[i].op - plekken[i - 1].op) / mmPerMeter), hoek: -90, anker: "middle" });
    }
  };

  /** Waar een stramienlijn op het vel ligt: een staande lijn (plek langs x), een liggende (plek langs y), of geen van beide. */
  const asOpVel = (a: ModelAs): { richting: "staand" | "liggend"; op: number } | null => {
    const p = naarVel([a.van[0], a.van[1], midden[2]]);
    const q = naarVel([a.naar[0], a.naar[1], midden[2]]);
    const dx = Math.abs(p[0] - q[0]);
    const dy = Math.abs(p[1] - q[1]);
    // Recht in de kijkrichting: de lijn is op het vel een punt en staat daar als staande lijn.
    if (dx < MAAT.gelijk && (dy < MAAT.gelijk || !isPlattegrond)) return { richting: "staand", op: (p[0] + q[0]) / 2 };
    if (dx < MAAT.gelijk) return { richting: "staand", op: (p[0] + q[0]) / 2 };
    if (dy < MAAT.gelijk && isPlattegrond) return { richting: "liggend", op: (p[1] + q[1]) / 2 };
    return null;
  };
  const vindAs = (naam: string) => inv.stramien.find((a) => a.naam.trim().toLowerCase() === naam.trim().toLowerCase());

  for (const maat of inv.maten) {
    if (maat.soort === "stramien") {
      const staandeAssen: Plek[] = [];
      const liggendeAssen: Plek[] = [];
      for (const a of inv.stramien) {
        const plek = asOpVel(a);
        if (plek?.richting === "staand") staandeAssen.push({ op: plek.op, naam: a.naam });
        else if (plek?.richting === "liggend") liggendeAssen.push({ op: plek.op, naam: a.naam });
      }
      const s = geordend(staandeAssen);
      const l = geordend(liggendeAssen);
      if (s.length < 2 && l.length < 2) {
        t.meldingen.push({ soort: "geenStramien" });
        continue;
      }
      if (s.length >= 2) {
        const y = rijOnder();
        kettingLiggend(s, y);
        if (s.length > 2) kettingLiggend([s[0], s[s.length - 1]], rijOnder());
        for (const p of s) if (!bollenOnder.some((b) => Math.abs(b.op - p.op) < MAAT.gelijk)) bollenOnder.push(p);
      }
      if (l.length >= 2) {
        const x = rijLinks();
        kettingStaand(l, x);
        if (l.length > 2) kettingStaand([l[0], l[l.length - 1]], rijLinks());
        for (const p of l) if (!bollenLinks.some((b) => Math.abs(b.op - p.op) < MAAT.gelijk)) bollenLinks.push(p);
      }
    } else if (maat.soort === "assen") {
      const a = vindAs(maat.van);
      const b = vindAs(maat.naar);
      if (!a || !b) {
        t.meldingen.push({ soort: "as", naam: !a ? maat.van : maat.naar });
        continue;
      }
      const pa = asOpVel(a);
      const pb = asOpVel(b);
      if (!pa || !pb || pa.richting !== pb.richting) {
        t.meldingen.push({ soort: "assenKruisen", van: maat.van, naar: maat.naar });
        continue;
      }
      const plekken = geordend([{ op: pa.op, naam: a.naam }, { op: pb.op, naam: b.naam }]);
      if (plekken.length < 2) continue;
      if (pa.richting === "staand") kettingLiggend(plekken, rijOnder());
      else kettingStaand(plekken, rijLinks());
    } else if (maat.soort === "totaal") {
      if (vak.x1 - vak.x0 > MAAT.gelijk) kettingLiggend([{ op: vak.x0, naam: "" }, { op: vak.x1, naam: "" }], rijOnder());
      if (vak.y1 - vak.y0 > MAAT.gelijk) kettingStaand([{ op: vak.y0, naam: "" }, { op: vak.y1, naam: "" }], rijLinks());
    } else if (maat.soort === "peilen") {
      if (isPlattegrond) {
        t.meldingen.push({ soort: "peilenInPlattegrond" });
        continue;
      }
      const plekken = geordend(inv.peilen.map((p) => ({ op: naarVel([midden[0], midden[1], p.peil])[1], naam: peilTekst(p.peil) })));
      if (plekken.length === 0) {
        t.meldingen.push({ soort: "geenPeilen" });
        continue;
      }
      if (plekken.length >= 2) kettingStaand(plekken, rijLinks());
      // Rechts van de tekening: een streep op elk peil met de hoogte erbij.
      for (const p of plekken) {
        t.lijnen.push([vak.x1 + 1, p.op, vak.x1 + 6, p.op]);
        t.teksten.push({ x: vak.x1 + 7, y: p.op + 0.9, tekst: p.naam, hoek: 0, anker: "start" });
      }
    } else if (maat.soort === "ruimten") {
      if (ruimtenInBeeld.length === 0) {
        t.meldingen.push({ soort: "geenRuimten" });
        continue;
      }
      // In de ruimte zelf: de breedte langs haar onderrand, de diepte langs haar linkerrand.
      for (const { v } of ruimtenInBeeld) {
        if (v.x1 - v.x0 >= MAAT.kleinste) {
          const y = v.y1 - MAAT.binnen;
          t.lijnen.push([v.x0, y, v.x1, y]);
          streepje(v.x0, y);
          streepje(v.x1, y);
          t.teksten.push({ x: (v.x0 + v.x1) / 2, y: y - MAAT.tekst, tekst: maatTekst((v.x1 - v.x0) / mmPerMeter), hoek: 0, anker: "middle" });
        }
        if (v.y1 - v.y0 >= MAAT.kleinste) {
          const x = v.x0 + MAAT.binnen;
          t.lijnen.push([x, v.y0, x, v.y1]);
          streepje(x, v.y0);
          streepje(x, v.y1);
          t.teksten.push({ x: x - MAAT.tekst, y: (v.y0 + v.y1) / 2, tekst: maatTekst((v.y1 - v.y0) / mmPerMeter), hoek: -90, anker: "middle" });
        }
      }
    } else if (maat.soort === "element") {
      const zoek = maat.naam.trim().toLowerCase();
      const gevonden = (inv.elementen ?? []).filter((e) => e.naam.trim().toLowerCase() === zoek || e.id === maat.naam.trim());
      if (gevonden.length === 0) {
        t.meldingen.push({ soort: "element", naam: maat.naam });
        continue;
      }
      for (const e of gevonden.slice(0, MAAT.meeste)) {
        const v = opVel(e.doos);
        if (v.x1 - v.x0 > MAAT.gelijk) kettingLiggend([{ op: v.x0, naam: "" }, { op: v.x1, naam: "" }], rijOnder());
        if (v.y1 - v.y0 > MAAT.gelijk) kettingStaand([{ op: v.y0, naam: "" }, { op: v.y1, naam: "" }], rijLinks());
      }
    } else {
      // Twee punten: (x; y) in een plattegrond, (langs; z) in een aanzicht, of (x; y; z).
      const punt = (c: readonly number[]): Punt3 | null => {
        if (c.length === 3) return [c[0], c[1], c[2]];
        if (c.length !== 2) return null;
        if (isPlattegrond) return [c[0], c[1], midden[2]];
        // In een aanzicht loopt de eerste maat langs x of langs y, naar gelang de kijkrichting.
        return Math.abs(inv.stand.positie[1] - inv.stand.doel[1]) > Math.abs(inv.stand.positie[0] - inv.stand.doel[0]) ? [c[0], midden[1], c[1]] : [midden[0], c[0], c[1]];
      };
      const a = punt(maat.van);
      const b = punt(maat.naar);
      if (!a || !b) {
        t.meldingen.push({ soort: "punt" });
        continue;
      }
      const p = naarVel(a);
      const q = naarVel(b);
      const lengte = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (lengte < MAAT.gelijk) {
        t.meldingen.push({ soort: "punt" });
        continue;
      }
      // Een liggende of staande maat krijgt een eigen rij buiten de tekening, zoals de kettingen:
      // zo valt hij niet over een andere maatlijn heen.
      if (Math.abs(q[1] - p[1]) < MAAT.gelijk) {
        kettingLiggend(geordend([{ op: p[0], naam: "" }, { op: q[0], naam: "" }]), rijOnder());
        continue;
      }
      if (Math.abs(q[0] - p[0]) < MAAT.gelijk) {
        kettingStaand(geordend([{ op: p[1], naam: "" }, { op: q[1], naam: "" }]), rijLinks());
        continue;
      }
      // Een schuine maat ligt evenwijdig aan de twee punten, een rij ernaast.
      const langs: [number, number] = [(q[0] - p[0]) / lengte, (q[1] - p[1]) / lengte];
      let dwars: [number, number] = [-langs[1], langs[0]];
      if (dwars[1] < -1e-9 || (Math.abs(dwars[1]) <= 1e-9 && dwars[0] > 0)) dwars = [-dwars[0], -dwars[1]];
      const af = MAAT.rij;
      const p2: [number, number] = [p[0] + dwars[0] * af, p[1] + dwars[1] * af];
      const q2: [number, number] = [q[0] + dwars[0] * af, q[1] + dwars[1] * af];
      t.lijnen.push([p2[0] - langs[0] * MAAT.over, p2[1] - langs[1] * MAAT.over, q2[0] + langs[0] * MAAT.over, q2[1] + langs[1] * MAAT.over]);
      for (const [van, naar] of [[p, p2], [q, q2]] as const) {
        t.lijnen.push([van[0] + dwars[0], van[1] + dwars[1], naar[0] + dwars[0] * MAAT.over, naar[1] + dwars[1] * MAAT.over]);
        streepje(naar[0], naar[1]);
      }
      // De tekst leest van links naar rechts of van onder naar boven.
      let hoek = (-Math.atan2(langs[1], langs[0]) * 180) / Math.PI;
      if (hoek > 90) hoek -= 180;
      if (hoek <= -90) hoek += 180;
      const boven2: [number, number] = [-dwars[0], -dwars[1]];
      t.teksten.push({
        x: (p2[0] + q2[0]) / 2 + boven2[0] * MAAT.tekst, y: (p2[1] + q2[1]) / 2 + boven2[1] * MAAT.tekst,
        tekst: maatTekst(lengte / mmPerMeter), hoek, anker: "middle",
      });
    }
  }

  // De bollen, voorbij de laatste maatrij; de stramienlijn loopt er over de tekening heen naartoe.
  if (bollenOnder.length > 0) {
    const y = vak.y1 + MAAT.eerste + MAAT.rij * Math.max(liggend - 1, 0) + MAAT.over + MAAT.bol + 1;
    for (const p of bollenOnder) {
      t.assen.push([p.op, vak.y0 - 2, p.op, y - MAAT.bol]);
      t.bollen.push({ x: p.op, y, r: MAAT.bol, tekst: p.naam });
    }
  }
  if (bollenLinks.length > 0) {
    const x = vak.x0 - MAAT.eerste - MAAT.rij * Math.max(staand - 1, 0) - MAAT.over - MAAT.bol - 1;
    for (const p of bollenLinks) {
      t.assen.push([x + MAAT.bol, p.op, vak.x1 + 2, p.op]);
      t.bollen.push({ x, y: p.op, r: MAAT.bol, tekst: p.naam });
    }
  }

  // De labels: midden in de ruimte haar naam, en eronder wat de aanroeper meegeeft (de oppervlakte).
  if (inv.labels?.includes("ruimten")) {
    for (const { vorm: r, v } of ruimtenInBeeld) {
      if (v.x1 - v.x0 < MAAT.kleinste / 2 || v.y1 - v.y0 < MAAT.kleinste / 2) continue;
      const x = (v.x0 + v.x1) / 2;
      const y = (v.y0 + v.y1) / 2;
      t.teksten.push({ x, y: r.onder ? y - 0.4 : y + 0.9, tekst: r.naam, hoek: 0, anker: "middle" });
      if (r.onder) t.teksten.push({ x, y: y + 2.9, tekst: r.onder, hoek: 0, anker: "middle" });
    }
  }
  return t;
}

/** Het vak op het vel dat de maattekening beslaat, met de tekening zelf erbij; null zonder inhoud. */
export function omvang(t: Maattekening, inv: Pick<MaatInvoer, "stand" | "verhouding" | "breedteMm" | "inhoud">): { x0: number; x1: number; y0: number; y1: number } {
  const { naarVel } = projectie(inv.stand, inv.verhouding, inv.breedteMm);
  const v = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  const neem = (x: number, y: number, r = 0) => {
    v.x0 = Math.min(v.x0, x - r);
    v.x1 = Math.max(v.x1, x + r);
    v.y0 = Math.min(v.y0, y - r);
    v.y1 = Math.max(v.y1, y + r);
  };
  for (const x of [inv.inhoud.min[0], inv.inhoud.max[0]]) for (const y of [inv.inhoud.min[1], inv.inhoud.max[1]]) for (const z of [inv.inhoud.min[2], inv.inhoud.max[2]]) neem(...naarVel([x, y, z]));
  for (const l of [...t.lijnen, ...t.assen]) {
    neem(l[0], l[1]);
    neem(l[2], l[3]);
  }
  for (const b of t.bollen) neem(b.x, b.y, b.r + 0.3);
  // Een tekst is ongeveer 1,5 mm per teken breed en 2,5 mm hoog; staand andersom.
  for (const x of t.teksten) {
    const lang = x.tekst.length * 1.5;
    const [halfB, halfH] = x.hoek === 0 ? [x.anker === "middle" ? lang / 2 : lang, 2.5] : [2.5, lang / 2];
    neem(x.anker === "start" && x.hoek === 0 ? x.x + lang / 2 : x.x, x.y - (x.hoek === 0 ? 1 : 0), Math.max(halfB, halfH));
  }
  return v;
}

/**
 * De maattekening, met de tekening zo verschoven dat zij samen met haar maatlijnen midden in het
 * beeld staat. Geeft het punt van het model dat dan in het midden hoort (`Aanzicht.midden`), en
 * of het geheel binnen het beeld past.
 */
export function ingepast(inv: MaatInvoer): { tekening: Maattekening; midden: Punt3; past: boolean } {
  const eerste = maatTekening(inv);
  if (!inv.stand.orthografisch || (inv.maten.length === 0 && !inv.labels?.length)) return { tekening: eerste, midden: inv.stand.doel, past: true };
  const hoogteMm = inv.breedteMm / inv.verhouding;
  const v = omvang(eerste, inv);
  const { mmPerMeter, rechts, boven } = projectie(inv.stand, inv.verhouding, inv.breedteMm);
  // Zoveel moet alles op het vel naar rechts en naar beneden om in het midden te staan.
  const dx = (inv.breedteMm - (v.x0 + v.x1)) / 2 / mmPerMeter;
  const dy = (hoogteMm - (v.y0 + v.y1)) / 2 / mmPerMeter;
  const schuif = (p: Punt3): Punt3 => [p[0] - rechts[0] * dx + boven[0] * dy, p[1] - rechts[1] * dx + boven[1] * dy, p[2] - rechts[2] * dx + boven[2] * dy];
  const stand: Stand = { ...inv.stand, doel: schuif(inv.stand.doel), positie: schuif(inv.stand.positie) };
  const marge = 0.5;
  return {
    tekening: maatTekening({ ...inv, stand }),
    midden: stand.doel,
    past: v.x1 - v.x0 <= inv.breedteMm - 2 * marge && v.y1 - v.y0 <= hoogteMm - 2 * marge,
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const veilig = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** De maattekening als SVG over het beeld heen; de maten van het SVG zijn die van het beeld in mm. */
export function maatSvg(t: Maattekening, breedteMm: number, verhouding: number): string {
  const hoogteMm = breedteMm / verhouding;
  const lijn = (l: readonly number[]) => `x1="${r2(l[0])}" y1="${r2(l[1])}" x2="${r2(l[2])}" y2="${r2(l[3])}"`;
  const delen = [
    ...t.assen.map((l) => `<line ${lijn(l)} stroke="#57534e" stroke-width="0.13" stroke-dasharray="3 0.8 0.4 0.8"/>`),
    ...t.lijnen.map((l) => `<line ${lijn(l)} stroke="#1c1917" stroke-width="0.18"/>`),
    ...t.bollen.map((b) => `<circle cx="${r2(b.x)}" cy="${r2(b.y)}" r="${b.r}" fill="#ffffff" stroke="#1c1917" stroke-width="0.18"/><text x="${r2(b.x)}" y="${r2(b.y + 0.95)}" text-anchor="middle" font-size="2.6">${veilig(b.tekst)}</text>`),
    ...t.teksten.map((x) => `<text x="${r2(x.x)}" y="${r2(x.y)}" text-anchor="${x.anker}" font-size="2.5"${x.hoek ? ` transform="rotate(${r2(-x.hoek)} ${r2(x.x)} ${r2(x.y)})"` : ""}>${veilig(x.tekst)}</text>`),
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" class="calc-aanzicht-maten" viewBox="0 0 ${r2(breedteMm)} ${r2(hoogteMm)}" font-family="Arial, Helvetica, sans-serif" fill="#1c1917">${delen.join("")}</svg>`;
}
