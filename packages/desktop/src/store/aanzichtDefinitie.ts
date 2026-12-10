/**
 * Van de beschrijving van een aanzicht in een blad (`@aanzicht plattegrond` met `snede`, `toon`
 * en `verberg` eronder, core: aanzichtBlok.ts) naar een aanzicht dat getekend kan worden
 * (store/aanzichten.ts): de soort, de doorsnededoos en wat er uit staat.
 *
 * De beschrijving noemt dingen uit het model op hun naam (een bouwlaag, een stramienlijn, een
 * soort bouwdeel); hier worden dat getallen, met wat het model erover weet. Wat niet te vinden
 * is, komt als melding terug en verandert het beeld niet: het aanzicht blijft dan zo ruim als
 * het zonder die regel was.
 *
 * Een snede is één vlak van de doos. Horizontaal: alles boven het vlak valt weg, en je kijkt
 * tot net onder de vloer van die bouwlaag. Verticaal: wat tussen de kijker en het vlak ligt,
 * valt weg; `diepte` zet het achterste vlak.
 *
 * Puur en zonder imports van waarde: de controlescripts laden dit bestand in Node.
 */
import type { AanzichtDefinitie, AanzichtFilter, AanzichtKant } from "@ifc-calc/core";
import type { Aanzicht, Doos, Punt3 } from "./aanzichten.ts";
import type { ModelAs, ModelPeil } from "./modellen.ts";

/** Wat het model weet, voor zover een beschrijving ernaar kan vragen. */
export interface ModelKennis {
  /** De omhullende doos van alle elementen; null bij een leeg model. */
  grenzen: Doos | null;
  peilen: readonly ModelPeil[];
  stramien: readonly ModelAs[];
  /** De categorieën van de elementen (model/categorie.ts), zoals `IfcWall`. */
  categorieen: readonly string[];
  /** De namen van de bouwlagen waar elementen in zitten; de lege naam is "zonder bouwlaag". */
  bouwlagen: readonly string[];
}

/** Iets uit de beschrijving dat niet uitgevoerd kon worden. */
export type AanzichtMelding =
  | { soort: "bouwlaag"; naam: string }
  | { soort: "as"; naam: string }
  | { soort: "schuineAs"; naam: string }
  | { soort: "kant"; kant: AanzichtKant }
  | { soort: "onbekend"; tekst: string };

/** Hoe ver onder het peil van de bouwlaag een plattegrond nog kijkt: de vloer zelf doet mee. */
export const ONDER_PEIL = 0.5;
/** Ruimte om het model heen, zodat een vlak van de doos niet precies op een element ligt. */
const MARGE = 0.1;

const gelijk = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function metMarge(d: Doos): Doos {
  return { min: d.min.map((v) => v - MARGE) as Punt3, max: d.max.map((v) => v + MARGE) as Punt3 };
}

/** Het snijvlak van een verticale snede: loodrecht op x of y, op een maat. */
type Vlak = { as: 0 | 1; op: number };

function vlakVanAs(lijn: ModelAs): Vlak | null {
  const dx = Math.abs(lijn.naar[0] - lijn.van[0]);
  const dy = Math.abs(lijn.naar[1] - lijn.van[1]);
  const lengte = Math.hypot(dx, dy);
  if (!(lengte > 0)) return null;
  // Een lijn langs y ligt op één x, en omgekeerd. Tot een halve graad scheef telt als recht.
  if (dx / lengte < 0.01) return { as: 0, op: (lijn.van[0] + lijn.naar[0]) / 2 };
  if (dy / lengte < 0.01) return { as: 1, op: (lijn.van[1] + lijn.naar[1]) / 2 };
  return null;
}

/** De kant waar de kijker staat bij een snede loodrecht op deze as, als de beschrijving niets of iets onmogelijks zegt. */
const STANDAARD_KANT: readonly [AanzichtKant, AanzichtKant] = ["links", "voor"];
const KANT_BIJ_AS: readonly [readonly AanzichtKant[], readonly AanzichtKant[]] = [["links", "rechts"], ["voor", "achter"]];

/**
 * Het aanzicht bij een beschrijving. `basis`: het bewaarde aanzicht waar de beschrijving
 * overheen gaat, als het blad er een noemt. Het id en de naam zijn die van de basis, of leeg.
 */
export function aanzichtUitDefinitie(def: AanzichtDefinitie, basis: Aanzicht | undefined, model: ModelKennis): { aanzicht: Aanzicht; meldingen: AanzichtMelding[] } {
  const meldingen: AanzichtMelding[] = def.onbekend.map((tekst) => ({ soort: "onbekend", tekst }));
  const snede = def.snede;

  // ── De soort en de kijkrichting ──
  let soort: Aanzicht["soort"] = basis?.soort ?? "3d";
  let richting: Aanzicht["richting"] = basis?.richting;
  if (def.soort === "plattegrond") soort = "plattegrond";
  else if (def.soort === "3d") soort = "3d";
  else if (def.soort === "aanzicht") {
    soort = "aanzicht";
    richting = def.kant ?? "voor";
  } else if (def.soort === "doorsnede") soort = snede?.vlak === "z" ? "plattegrond" : "aanzicht";
  else if (!basis && snede) soort = snede.vlak === "z" ? "plattegrond" : "aanzicht";

  // ── De doos ──
  const grenzen = model.grenzen ? metMarge(model.grenzen) : null;
  const begin = basis?.doos ?? grenzen;
  let doos: Doos | undefined = begin ? { min: [...begin.min] as Punt3, max: [...begin.max] as Punt3 } : undefined;
  if (snede && doos) {
    if (snede.vlak === "z") {
      const laag = snede.boven === null ? null : model.peilen.find((p) => gelijk(p.naam, snede.boven!));
      if (snede.boven !== null && !laag) meldingen.push({ soort: "bouwlaag", naam: snede.boven });
      else {
        const peil = laag?.peil ?? 0;
        const boven = peil + snede.hoogte;
        doos.max[2] = boven;
        if (snede.diepte !== null) doos.min[2] = boven - snede.diepte;
        else if (laag) doos.min[2] = peil - ONDER_PEIL;
      }
    } else {
      let vlak: Vlak | null = null;
      if (snede.vlak === "as") {
        const lijn = model.stramien.find((a) => gelijk(a.naam, snede.as));
        if (!lijn) meldingen.push({ soort: "as", naam: snede.as });
        else {
          vlak = vlakVanAs(lijn);
          if (!vlak) meldingen.push({ soort: "schuineAs", naam: snede.as });
        }
      } else vlak = { as: snede.vlak === "x" ? 0 : 1, op: snede.op };
      if (vlak) {
        // Zonder `vanaf` geldt de kant van `@aanzicht links` als die bij het vlak past, anders de standaard.
        // In 3D staat de kijker rechtsvoor: daar is een snede loodrecht op x van rechts te zien.
        const standaard = soort === "3d" && def.soort !== "doorsnede" && vlak.as === 0 ? "rechts" : STANDAARD_KANT[vlak.as];
        let kant = snede.vanaf ?? (def.kant && KANT_BIJ_AS[vlak.as].includes(def.kant) ? def.kant : standaard);
        if (!KANT_BIJ_AS[vlak.as].includes(kant)) {
          meldingen.push({ soort: "kant", kant });
          kant = STANDAARD_KANT[vlak.as];
        }
        // De kijker staat aan de lage kant van de as bij links en voor, aan de hoge bij rechts en achter.
        const laag = kant === "links" || kant === "voor";
        if (laag) {
          doos.min[vlak.as] = vlak.op;
          if (snede.diepte !== null) doos.max[vlak.as] = vlak.op + snede.diepte;
        } else {
          doos.max[vlak.as] = vlak.op;
          if (snede.diepte !== null) doos.min[vlak.as] = vlak.op - snede.diepte;
        }
        // Een 3D-beeld met een snede blijft 3D: een opengesneden model.
        if (soort !== "3d" || def.soort === "doorsnede") {
          soort = "aanzicht";
          richting = kant;
        }
      }
    }
  }
  // Een snede buiten het model geeft een doos zonder inhoud: dan is er niets te snijden.
  if (doos && !doos.min.every((v, i) => v < doos!.max[i])) doos = begin ? { min: [...begin.min] as Punt3, max: [...begin.max] as Punt3 } : undefined;

  // ── Wat er te zien is ──
  const klassen = (lijst: readonly AanzichtFilter[]) => lijst.flatMap((f) => ("klasse" in f ? [f.klasse.toLowerCase()] : []));
  const lagen = (lijst: readonly AanzichtFilter[]) =>
    lijst.flatMap((f) => {
      if (!("bouwlaag" in f)) return [];
      const naam = model.bouwlagen.find((b) => gelijk(b, f.bouwlaag));
      if (naam === undefined) meldingen.push({ soort: "bouwlaag", naam: f.bouwlaag });
      return naam === undefined ? [] : [naam];
    });
  let soortenUit = new Set(basis?.soortenUit ?? []);
  let lagenUit = new Set(basis?.lagenUit ?? []);
  if (def.toon) {
    const wel = klassen(def.toon);
    // Staan er alleen ruimten in de lijst, dan blijven de bouwdelen zoals ze waren.
    const bouwdelen = wel.filter((k) => k !== "ifcspace");
    if (bouwdelen.length > 0) soortenUit = new Set(model.categorieen.filter((c) => c.toLowerCase() !== "ifcspace" && !bouwdelen.includes(c.toLowerCase())));
    const welLagen = lagen(def.toon);
    if (welLagen.length > 0) lagenUit = new Set(model.bouwlagen.filter((b) => !welLagen.includes(b)));
  }
  const niet = klassen(def.verberg);
  for (const c of model.categorieen) if (c.toLowerCase() !== "ifcspace" && niet.includes(c.toLowerCase())) soortenUit.add(c);
  for (const b of lagen(def.verberg)) lagenUit.add(b);

  const aanzicht: Aanzicht = { id: basis?.id ?? "", naam: basis?.naam ?? "", soort };
  if (soort === "aanzicht") aanzicht.richting = richting ?? "voor";
  if (soort === "3d" && basis?.camera) aanzicht.camera = basis.camera;
  if (doos) aanzicht.doos = doos;
  if (basis?.modellen) aanzicht.modellen = basis.modellen;
  // Ruimten zijn geen bouwdeel: ze komen alleen in beeld als het blad ze noemt.
  if (def.toon && klassen(def.toon).includes("ifcspace")) aanzicht.ruimten = true;
  else if (!def.toon && basis?.ruimten) aanzicht.ruimten = true;
  if (niet.includes("ifcspace")) delete aanzicht.ruimten;
  if (snede && doos) aanzicht.gevuld = true;
  // Geschaduwd is de standaard en staat er daarom niet bij.
  const weergave = def.weergave ?? basis?.weergave;
  if (weergave && weergave !== "geschaduwd") aanzicht.weergave = weergave;
  if (lagenUit.size > 0) aanzicht.lagenUit = [...lagenUit];
  if (soortenUit.size > 0) aanzicht.soortenUit = [...soortenUit];
  return { aanzicht, meldingen };
}
