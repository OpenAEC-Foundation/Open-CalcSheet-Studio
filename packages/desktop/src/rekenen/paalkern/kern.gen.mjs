/**
 * De paalkern van Open Geotechniek Studio, gebundeld door scripts/bouw-paalkern.mjs. Niet met de hand wijzigen.
 * Bron: https://github.com/OpenAEC-Foundation/open-geotechniek-studio, commit a15075b2c4a63f860cbedf6e509ae011cddeb991.
 *
 * MIT License
 *
 * Copyright (c) 2026 OpenAEC Foundation contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
export const PAALKERN_COMMIT = "a15075b2c4a63f860cbedf6e509ae011cddeb991";

var i18next_default = {
  language: "nl",
  resolvedLanguage: "nl",
  t(_sleutel, o = {}) {
    return String(o.defaultValue ?? "").replace(/\{\{(\w+)\}\}/g, (_, k) => String(o[k] ?? ""));
  }
};
function ct(ns, key, nl, vars) {
  return i18next_default.t(`${ns}:${key}`, { defaultValue: nl, ...vars });
}
function numberLocale() {
  return i18next_default.resolvedLanguage || i18next_default.language || "nl";
}
function fmtNumber(value, digits = 2) {
  return value.toLocaleString(numberLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
var FACTORS_2025 = {
  // Prefab betonpaal, geheid (vierkant / rond)
  "concrete-prefab-prestressed-driven": {},
  "concrete-prefab-round": {},
  // Stalen buispaal, gesloten punt, geheid
  "steel-pipe-driven-closed-2017": {},
  // Stalen buispaal, open punt, geheid
  "steel-pipe-driven-open": {},
  // Vibropaal: mantelbuis terugheiend / trillend getrokken
  "concrete-driven-casing-hammered": {},
  "concrete-driven-casing-vibrated": {},
  // Schroefpaal met verloren punt: getrokken buis / blijvende stalen buis
  "concrete-screw-displacement": {},
  "steel-screw-permanent-casing": {},
  // Schroefinjectiepaal
  "steel-screw-grout": {},
  // Grondverdringende schroefpaal en verbuisde avegaarpaal (DPA)
  "concrete-screw-soil-displacing": {},
  "concrete-auger-cased": {},
  // Avegaarpaal en boorpaal
  "concrete-auger": {},
  "concrete-bored": {},
  // Houten paal
  "timber-uniform": {},
  "timber-square": {}
};
var NUMERIC = ["alphaP", "alphaS", "alphaT", "beta", "s"];
function factors2025(pileTypeId, table = FACTORS_2025) {
  const f = table[pileTypeId];
  if (!f) return void 0;
  if (!NUMERIC.every((k) => typeof f[k] === "number" && Number.isFinite(f[k]))) return void 0;
  if (!(f.alphaP > 0) || f.alphaS < 0 || f.alphaT < 0 || !(f.beta > 0) || f.beta > 1 || !(f.s > 0)) return void 0;
  if (f.settlementLine !== 1 && f.settlementLine !== 2 && f.settlementLine !== 3) return void 0;
  if (!f.source?.trim()) return void 0;
  return f;
}
var PILE_STANDARDS = [
  { id: "nen-6743-1991", label: "NEN 6743:1991 — historisch referentieprofiel", edition: "1991", gammaM: 1.25, xi: 0.75 },
  { id: "nen-6743-2006", label: "NEN 6743-1:2006 — historisch", edition: "2006", gammaM: 1.2, xi: 0.72 },
  { id: "nen-9997-2012", label: "NEN 9997-1:2011 + C1:2012 — oorspronkelijke factoren", edition: "2012", gammaM: 1.2 },
  { id: "nen-9997-2017", label: "NEN 9997-1:2016 + C2:2017 — bestaand rekenmodel", edition: "2017", gammaM: 1.2 },
  // γm is voor 2025 niet opnieuw vastgesteld; de waarde blijft invoer van de berekening.
  { id: "nen-9997-2025", label: "NEN 9997-1:2025 + C1:2025 — paalklassefactoren 2025", edition: "2025", gammaM: 1.2 }
];
var SOURCE_2025 = "NEN 9997-1:2025+C1:2025, tabel 7.c";
var editionFreeName = (name) => name.replace(" (tabel 2017)", "").replace(" (bestaand projectmodel)", "");
function getStandard(id) {
  return PILE_STANDARDS.find((s) => s.id === (id ?? "nen-9997-2017"));
}
var HISTORICAL_TEXT = {
  source1991: { key: "historical.source1991", nl: "NEN 6743:1991 / NEN 6740:1991; openbare referentie 05290 p.31–32 (alleenstaande prefab paal)" },
  source2006: { key: "historical.source2006", nl: "NEN 6743-1:2006 tabel 2; NEN 6740:2006 tabel 3" },
  source2012: { key: "historical.source2012", nl: "NEN 9997-1:2011+C1:2012 tabel 7.c; oorspronkelijke factoren vóór verlaging" },
  conditions: { key: "historical.conditions", nl: "Historisch drukpaalmodel: zand; geen paalgroep, OCR-, korrelgrootte- of ontgravingscorrectie. Schachtpieken conservatief begrensd op 12 MPa. Zakking niet geverifieerd." }
};
function isHistorical(id) {
  return id === "nen-6743-1991" || id === "nen-6743-2006";
}
function usesHistoricalProcedure(id) {
  return isHistorical(id) || id === "nen-9997-2012";
}
function historicalXi(id) {
  return id === "nen-6743-1991" ? 0.75 : id === "nen-6743-2006" ? 0.72 : void 0;
}
var HISTORICAL_FACTORS = {
  "concrete-prefab-prestressed-driven": [1, 0.01],
  "concrete-prefab-round": [1, 0.01],
  "steel-pipe-driven-closed": [1, 0.01],
  "steel-pipe-driven-closed-2017": [1, 0.01],
  "concrete-driven-casing-hammered": [1, 0.014],
  "concrete-driven-casing-vibrated": [1, 0.012],
  "concrete-screw-displacement": [0.9, 9e-3],
  "steel-screw-grout": [0.9, 9e-3],
  "concrete-auger": [0.8, 6e-3],
  "concrete-bored": [0.5, 6e-3],
  "timber-uniform": [1, 0.01],
  "timber-square": [1, 0.01]
};
function applyTable2025(type, table = FACTORS_2025) {
  const base = {
    ...type,
    name: editionFreeName(type.name),
    edition: "2025",
    source: SOURCE_2025,
    conditions: void 0,
    qcIIIStartCapMpa: void 0
  };
  const f = factors2025(type.id, table);
  if (!f) return { ...base, alphaP: 0, alphaS: 0, alphaT: 0, factorsMissing: true };
  return {
    ...base,
    alphaP: f.alphaP,
    alphaS: f.alphaS,
    alphaT: f.alphaT,
    beta: f.beta,
    s: f.s,
    settlementLine: f.settlementLine,
    source: `${SOURCE_2025}; ${f.source}`,
    factorsMissing: false
  };
}
function applyStandard(type, standard) {
  if (standard === "nen-9997-2025") return applyTable2025(type);
  if (!usesHistoricalProcedure(standard)) return type;
  if (standard === "nen-6743-1991" && type.id !== "concrete-prefab-prestressed-driven") return void 0;
  const factors = HISTORICAL_FACTORS[type.id];
  if (!factors) return void 0;
  const spec = getStandard(standard);
  return {
    ...type,
    name: type.name.replace(" (tabel 2017)", "").replace(" (bestaand projectmodel)", ""),
    alphaP: factors[0],
    alphaS: factors[1],
    alphaT: isHistorical(standard) ? 0 : type.alphaT,
    edition: spec.edition,
    source: standard === "nen-6743-1991" ? HISTORICAL_TEXT.source1991.nl : standard === "nen-6743-2006" ? HISTORICAL_TEXT.source2006.nl : HISTORICAL_TEXT.source2012.nl,
    conditions: HISTORICAL_TEXT.conditions.nl
  };
}
var SOURCE_2017 = "NEN 9997-1:2016+C2:2017, tabel 7.c (zand/zand-grind)";
var NO_TABLE_ROW = "Geen rij in NEN 9997-1:2016+C2:2017, tabel 7.c";
var NO_ROW_CONDITIONS = "Geen eigen rij in tabel 7.c van de editie 2017: reken met de paalklassefactoren uit de zelfverklaring van het paalsysteem of uit een proefbelasting.";
var normativeType = (spec) => ({
  material: "concrete",
  settlementLine: 1,
  edition: "2017",
  source: SOURCE_2017,
  ...spec
});
var PILE_TYPE_CATALOG = [
  {
    id: "steel-pipe-driven-closed",
    name: "Stalen buispaal — geheid (bestaand projectmodel)",
    alphaP: 0.7,
    alphaS: 8e-3,
    alphaT: 6e-3,
    beta: 1,
    s: 1,
    isCircular: true,
    material: "steel",
    edition: "2017/2019 — bestaand projectmodel",
    source: "Bestaand rekenmodel en referentie-rapport 984.pdf",
    conditions: "Bestaande factorenset behouden; wijkt af van tabel 7.c:2017 voor gesloten stalen buispalen."
  },
  {
    id: "concrete-prefab-prestressed-driven",
    name: "Prefab voorgespannen betonpaal — geheid",
    alphaP: 0.7,
    alphaS: 0.01,
    // Tabel 7.c — voorgespannen geheide betonpaal
    alphaT: 7e-3,
    beta: 1,
    // s=β=1 voor zowel rond als vierkant met a=b
    s: 1,
    isCircular: false,
    // vierkante doorsnede — diameterMm = zijlengte a
    material: "concrete",
    edition: "2017",
    source: SOURCE_2017
  },
  normativeType({ id: "concrete-prefab-round", name: "Prefab betonpaal — rond, geheid", alphaP: 0.7, alphaS: 0.01, alphaT: 7e-3, beta: 1, s: 1, isCircular: true }),
  normativeType({ id: "steel-pipe-driven-closed-2017", name: "Stalen buispaal — gesloten punt (tabel 2017)", alphaP: 0.7, alphaS: 0.01, alphaT: 7e-3, beta: 1, s: 1, isCircular: true, material: "steel", conditions: "Voetplaat steekt maximaal 10 mm buiten de buis uit; betongevulde buis." }),
  // Tabel 7.c:2017, rij stalen paal, constante dwarsafmeting, open buis, geheid: αp 0,70, αs 0,006, αt 0,004, lastzakkingslijn 1.
  normativeType({ id: "steel-pipe-driven-open", name: "Stalen buispaal — open punt (tabel 2017)", alphaP: 0.7, alphaS: 6e-3, alphaT: 4e-3, beta: 1, s: 1, isCircular: true, material: "steel", openEnd: true, conditions: "Open buis zonder voetplaat. Punt: staalring, of met prop de staalring plus een door u onderbouwd deel van de binnendoorsnede (art. 7.6.2.3(d) en 7.6.2.1(13)). Schachtwrijving alleen aan de buitenzijde; de stijfheid EA rekent alleen met de staalring." }),
  normativeType({ id: "concrete-driven-casing-hammered", name: "Betonpaal — mantelbuis terugheiend getrokken", alphaP: 0.7, alphaS: 0.014, alphaT: 0.012, beta: 1, s: 1, isCircular: true, requiresEA: true, conditions: "Beton drukt direct tegen de grond; mantelbuis terugheiend en statisch getrokken." }),
  normativeType({ id: "concrete-driven-casing-vibrated", name: "Betonpaal — mantelbuis trillend getrokken", alphaP: 0.7, alphaS: 0.012, alphaT: 0.01, beta: 1, s: 1, isCircular: true, requiresEA: true, conditions: "Beton drukt direct tegen de grond; mantelbuis trillend en statisch getrokken." }),
  normativeType({ id: "concrete-screw-displacement", name: "Betonschroefpaal — verloren punt", alphaP: 0.63, alphaS: 9e-3, alphaT: 9e-3, beta: 1, s: 1, isCircular: true, requiresEA: true, conditions: "Gladde mantelbuis teruggetrokken; beton drukt direct tegen de grond." }),
  normativeType({ id: "steel-screw-grout", name: "Stalen schroefpaal — groutinjectie", alphaP: 0.63, alphaS: 9e-3, alphaT: 9e-3, beta: 1, s: 1, isCircular: true, material: "steel", requiresEA: true, conditions: "Groutschacht ≥ 300 mm; tijdens aanbrengen niet op en neer halen. EA betreft staal/kern, niet het grout-schachtoppervlak." }),
  normativeType({ id: "concrete-auger", name: "Avegaarpaal — beton", alphaP: 0.56, alphaS: 6e-3, alphaT: 45e-4, beta: 1, s: 1, isCircular: true, requiresEA: true, settlementLine: 2, qcIIIStartCapMpa: 2, conditions: "Editie 2017: start qc;III begrensd op 2 MPa; geen vrijstelling op basis van nasonderingen toegepast." }),
  normativeType({ id: "concrete-bored", name: "Boorpaal — met steunvloeistof", alphaP: 0.35, alphaS: 6e-3, alphaT: 45e-4, beta: 1, s: 1, isCircular: true, requiresEA: true, settlementLine: 3 }),
  normativeType({ id: "steel-screw-permanent-casing", name: "Schroefpaal — verloren punt, blijvende stalen buis", alphaP: 0.56, alphaS: 6e-3, alphaT: 45e-4, beta: 1, s: 1, isCircular: true, material: "steel", conditions: "Tabelrij stalen paal, geschroefd, met constante dwarsafmeting boven de schroefpunt (zonder groutinjectie). De buismaat bepaalt de schachtomtrek; geef de schroefpunt op als puntafmeting. Betongevulde buis." }),
  // Geen eigen rij in tabel 7.c:2017: alleen te rekenen met projectfactoren (zelfverklaring of proefbelasting).
  normativeType({ id: "concrete-screw-soil-displacing", name: "Grondverdringende schroefpaal — in de grond gevormd", alphaP: 0, alphaS: 0, alphaT: 0, beta: 1, s: 1, isCircular: true, requiresEA: true, factorsMissing: true, source: NO_TABLE_ROW, conditions: NO_ROW_CONDITIONS }),
  normativeType({ id: "concrete-auger-cased", name: "DPA-paal — verbuisde avegaarpaal", alphaP: 0, alphaS: 0, alphaT: 0, beta: 1, s: 1, isCircular: true, requiresEA: true, factorsMissing: true, source: NO_TABLE_ROW, conditions: NO_ROW_CONDITIONS }),
  normativeType({ id: "timber-uniform", name: "Houten heipaal — rond, met of zonder betonopzetter", alphaP: 0.7, alphaS: 0.01, alphaT: 7e-3, beta: 1, s: 1, isCircular: true, material: "wood", requiresEA: true, conditions: "Ronde houten doorsnede, constant of lineair taps vanaf de bovenkant van het hout; optioneel met betonopzetter tot de las. Geen verhoging van paalfactoren wegens coniciteit." }),
  // Gezaagd hout: dezelfde tabelrij als de ronde houten paal, met een vierkante of rechthoekige doorsnede a × b.
  normativeType({ id: "timber-square", name: "Houten heipaal — vierkant of rechthoekig, met of zonder betonopzetter", alphaP: 0.7, alphaS: 0.01, alphaT: 7e-3, beta: 1, s: 1, isCircular: false, material: "wood", requiresEA: true, conditions: "Gezaagde houten doorsnede a × b, constant over de lengte; optioneel met betonopzetter tot de las. Paalklassefactoren als de ronde houten paal. De vormfactor s voor een rechthoekige paalvoet (a ≠ b) bepaalt het programma niet." })
];
function getPileType(id) {
  return PILE_TYPE_CATALOG.find((p) => p.id === id);
}
var catalogKeys;
function catalogTextKeys() {
  if (catalogKeys) return catalogKeys;
  const keys = /* @__PURE__ */ new Map([[SOURCE_2017, "sources.table2017"], [SOURCE_2025, "sources.table2025"], [NO_TABLE_ROW, "sources.noTableRow2017"], [NO_ROW_CONDITIONS, "sources.noTableRowConditions"]]);
  for (const t2 of PILE_TYPE_CATALOG) {
    keys.set(t2.name, `pileTypes.${t2.id}.name`);
    const short = t2.name.replace(" (tabel 2017)", "").replace(" (bestaand projectmodel)", "");
    if (short !== t2.name) keys.set(short, `pileTypes.${t2.id}.shortName`);
    if (t2.conditions && !keys.has(t2.conditions)) keys.set(t2.conditions, `pileTypes.${t2.id}.conditions`);
    if (t2.source && !keys.has(t2.source)) keys.set(t2.source, `pileTypes.${t2.id}.source`);
    if (t2.edition && !/^\d{4}$/.test(t2.edition)) keys.set(t2.edition, `pileTypes.${t2.id}.edition`);
  }
  for (const h of Object.values(HISTORICAL_TEXT)) keys.set(h.nl, h.key);
  return catalogKeys = keys;
}
function catalogText(nl) {
  if (nl === void 0) return void 0;
  const key = catalogTextKeys().get(nl);
  return key ? ct("calcPileCore", key, nl) : nl;
}
function resolvePileType(input) {
  const catalogType = getPileType(input.pileTypeId);
  if (!catalogType) return void 0;
  const type = applyStandard(catalogType, input.standard);
  if (!type) return void 0;
  if (!input.projectFactors) return type;
  return {
    ...type,
    ...input.projectFactors,
    factorsMissing: false,
    // Zonder tabelregel is er geen lastzakkingslijn uit de tabel; projectfactoren zeggen daar niets over.
    settlementLineUnknown: !!type.factorsMissing,
    qcIIIStartCapMpa: input.projectFactors.edition === "2025" ? void 0 : type.qcIIIStartCapMpa
  };
}
var SOIL_DEFAULTS = {
  "sand-dry": { gammaK: 18, gammaW: 0, phi: 32.5, label: "Zand droog" },
  "sand-wet": { gammaK: 20, gammaW: 10, phi: 32.5, label: "Zand nat" },
  "clay": { gammaK: 18, gammaW: 10, phi: 22.5, label: "Klei nat" },
  "peat": { gammaK: 13, gammaW: 10, phi: 15, label: "Veen nat" }
};
var QS_MAX_PER_SOIL = {
  "sand-dry": 0.15,
  "sand-wet": 0.15,
  "clay": 0.1,
  "peat": 0.02
};
function pileGeometry(diameterMm, isCircular, sideBMm) {
  const rect = !isCircular && sideBMm !== void 0;
  if (!Number.isFinite(diameterMm) || diameterMm <= 0 || rect && (!Number.isFinite(sideBMm) || sideBMm <= 0)) {
    throw new RangeError(ct("calcPileCore", "errors.pileSizeInvalid", "De paalafmeting moet eindig en groter dan nul zijn"));
  }
  const areaMm2 = isCircular ? Math.PI / 4 * diameterMm ** 2 : rect ? diameterMm * sideBMm : diameterMm ** 2;
  return {
    areaMm2,
    perimeterM: rect ? 2 * (diameterMm + sideBMm) / 1e3 : (isCircular ? Math.PI : 4) * diameterMm / 1e3,
    equivalentDiameterMm: isCircular ? diameterMm : Math.sqrt(4 * areaMm2 / Math.PI)
  };
}
function woodTopNap(input) {
  return input.concreteExtension?.jointNap ?? input.pileTopNap;
}
function shaftDiameterAtNap(input, nap) {
  const taper = input.timberTaper;
  if (!taper) return input.diameterMm;
  const fraction = Math.max(0, Math.min(1, (woodTopNap(input) - nap) / taper.lengthM));
  return input.diameterMm + (taper.toeDiameterMm - input.diameterMm) * fraction;
}
function perimeterAt(input, isCircular, nap, inExtension) {
  const ext = input.concreteExtension;
  if (ext && inExtension) return (ext.isCircular ? Math.PI : 4) * ext.sizeMm / 1e3;
  if (!isCircular && input.sideBMm !== void 0) return 2 * (shaftDiameterAtNap(input, nap) + input.sideBMm) / 1e3;
  return (isCircular ? Math.PI : 4) * shaftDiameterAtNap(input, nap) / 1e3;
}
function meanShaftPerimeter(input, isCircular, topNap, bottomNap) {
  const ext = input.concreteExtension;
  if (!input.timberTaper && !ext) return pileGeometry(input.diameterMm, isCircular, input.sideBMm).perimeterM;
  if (topNap <= bottomNap) return perimeterAt(input, isCircular, topNap, !!ext && topNap > ext.jointNap);
  const splits = [
    ...ext ? [ext.jointNap] : [],
    ...input.timberTaper ? [woodTopNap(input) - input.timberTaper.lengthM] : []
  ].filter((nap) => nap < topNap && nap > bottomNap);
  const knots = [topNap, ...[...new Set(splits)].sort((a, b) => b - a), bottomNap];
  let integral = 0;
  for (let i = 1; i < knots.length; i++) {
    const top = knots[i - 1], bot = knots[i];
    const inExtension = !!ext && (top + bot) / 2 > ext.jointNap;
    integral += (top - bot) * (perimeterAt(input, isCircular, top, inExtension) + perimeterAt(input, isCircular, bot, inExtension)) / 2;
  }
  return integral / (topNap - bottomNap);
}
var PI = Math.PI;
var toRad = (deg) => deg * PI / 180;
function computeNegKleef(input) {
  const type = getPileType(input.pileTypeId);
  const isCircular = type?.isCircular ?? true;
  const Os = meanShaftPerimeter(input, isCircular, input.pileTopNap, input.negKleefBottomNap);
  const deltaFactor = usesHistoricalProcedure(input.standard) && type?.material === "concrete" && type.requiresEA ? 1 : 0.75;
  const zoneTop = input.pileTopNap;
  const zoneBot = input.negKleefBottomNap;
  const inZone = input.soilProfile.filter(
    (l) => l.endNap < zoneTop && l.startNap > zoneBot
  );
  let sigmaCum = 0;
  if (input.excavationNap > zoneTop && input.soilProfile.length > 0) {
    let nap = input.excavationNap;
    while (nap > zoneTop + 1e-9) {
      const step = Math.min(0.05, nap - zoneTop);
      const mid = nap - step / 2;
      const lay = input.soilProfile.find((l) => l.startNap >= mid && mid > l.endNap) ?? input.soilProfile[0];
      sigmaCum += (lay.gammaK - lay.gammaW) * step;
      nap -= step;
    }
  }
  const layers = inZone.map((l) => {
    const layerTop = Math.min(l.startNap, zoneTop);
    const layerBot = Math.max(l.endNap, zoneBot);
    const thickness = Math.max(0, layerTop - layerBot);
    const sigmaTop = sigmaCum;
    const dSigma = thickness * (l.gammaK - l.gammaW);
    const sigmaBot = sigmaTop + dSigma;
    const sigmaGemRep = (sigmaTop + sigmaBot) / 2 * thickness;
    const phiRad = toRad(l.phi);
    const k0 = 1 - Math.sin(phiRad);
    const delta = deltaFactor * phiRad;
    const tanDelta = Math.tan(delta);
    const k0TanDeltaRaw = k0 * tanDelta;
    const k0TanDelta = Math.max(k0TanDeltaRaw, input.ksMinFactor);
    const perimeterM = thickness > 0 ? meanShaftPerimeter(input, isCircular, layerTop, layerBot) : Os;
    const fsNkRep = sigmaGemRep * perimeterM * k0TanDelta;
    sigmaCum = sigmaBot;
    return {
      layer: l,
      thickness,
      sigmaRepTop: sigmaTop,
      sigmaRepBottom: sigmaBot,
      sigmaGemRep,
      k0,
      delta,
      k0TanDelta,
      perimeterM,
      fsNkRep
    };
  });
  const fnkRep = layers.reduce((s, l) => s + l.fsNkRep, 0);
  const fnkD = input.gammaFnk * fnkRep;
  return {
    meanPerimeterM: Os,
    layers,
    fnkRep,
    fnkD,
    bottomNap: zoneBot,
    deltaLnk: zoneTop - zoneBot
  };
}
function cappedArea(a, b, width, cap) {
  if (a <= cap && b <= cap) return (a + b) / 2 * width;
  if (a >= cap && b >= cap) return cap * width;
  const fraction = (cap - a) / (b - a);
  return a < cap ? width * (fraction * (a + cap) / 2 + (1 - fraction) * cap) : width * (fraction * cap + (1 - fraction) * (cap + b) / 2);
}
var QcProfile = class {
  depths;
  qc;
  area;
  constructor(cpt) {
    this.depths = cpt.points.map((p) => p.depth);
    this.qc = cpt.points.map((p) => p.qc ?? 0);
    this.area = [0];
    for (let i = 1; i < this.depths.length; i++) {
      this.area.push(this.area[i - 1] + (this.depths[i] - this.depths[i - 1]) * (this.qc[i] + this.qc[i - 1]) / 2);
    }
  }
  lowerBound(depth) {
    let lo = 0, hi = this.depths.length;
    while (lo < hi) {
      const mid = lo + hi >>> 1;
      if (this.depths[mid] < depth) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  at(depth) {
    const j = this.lowerBound(depth);
    if (j === 0) return this.qc[0];
    if (j === this.depths.length) return this.qc[j - 1];
    const t2 = (depth - this.depths[j - 1]) / (this.depths[j] - this.depths[j - 1]);
    return this.qc[j - 1] + t2 * (this.qc[j] - this.qc[j - 1]);
  }
  integral(depth) {
    const j = this.lowerBound(depth);
    if (j === 0) return 0;
    if (j === this.depths.length) return this.area[j - 1];
    return this.area[j - 1] + (depth - this.depths[j - 1]) * (this.qc[j - 1] + this.at(depth)) / 2;
  }
  average(top, bottom) {
    top = Math.max(top, this.depths[0]);
    bottom = Math.min(bottom, this.depths[this.depths.length - 1]);
    if (this.depths.length < 2 || bottom <= top) return 0;
    return (this.integral(bottom) - this.integral(top)) / (bottom - top);
  }
  averageCapped(top, bottom, cap) {
    top = Math.max(top, this.depths[0]);
    bottom = Math.min(bottom, this.depths[this.depths.length - 1]);
    if (this.depths.length < 2 || bottom <= top) return 0;
    let depth = top, qc = this.at(top), area = 0;
    const sample = (d, q) => {
      area += cappedArea(qc, q, d - depth, cap);
      depth = d;
      qc = q;
    };
    for (let i = this.lowerBound(top); i < this.depths.length && this.depths[i] < bottom; i++) {
      if (this.depths[i] > top) sample(this.depths[i], this.qc[i]);
    }
    sample(bottom, this.at(bottom));
    return area / (bottom - top);
  }
  walkUp(bottom, top, initialMin = Infinity, capture = false) {
    let depth = bottom, qc = this.at(bottom), min = Math.min(initialMin, qc), area = 0;
    const clippedPoints = [];
    if (capture) clippedPoints.push({ depth, qcClipped: min });
    const sample = (d, q) => {
      const width = depth - d;
      area += q >= qc ? min * width : cappedArea(qc, q, width, min);
      if (capture && qc > min && q < min) {
        clippedPoints.push({ depth: depth - width * (min - qc) / (q - qc), qcClipped: min });
      }
      min = Math.min(min, q);
      if (capture) clippedPoints.push({ depth: d, qcClipped: min });
      depth = d;
      qc = q;
    };
    for (let i = this.lowerBound(bottom) - 1; i >= 0 && this.depths[i] > top; i--) sample(this.depths[i], this.qc[i]);
    sample(top, this.at(top));
    clippedPoints.reverse();
    return { avg: bottom > top ? area / (bottom - top) : 0, finalMin: min, clippedPoints };
  }
};
function clippedAvgQcUpward(cpt, depthBottom, depthTop, initialMin) {
  if (depthBottom <= depthTop) {
    return { avg: 0, finalMin: initialMin, clippedPoints: [] };
  }
  const qcAt = (d) => {
    for (let i = 0; i < cpt.points.length - 1; i++) {
      const a = cpt.points[i], b = cpt.points[i + 1];
      if (a.qc == null || b.qc == null) continue;
      if (a.depth <= d && d <= b.depth) {
        const span = b.depth - a.depth;
        if (span <= 0) return a.qc;
        const t2 = (d - a.depth) / span;
        return a.qc + t2 * (b.qc - a.qc);
      }
    }
    return null;
  };
  const samples = [];
  const EPS = 1e-6;
  const qcBoundaryTop = qcAt(depthTop);
  if (qcBoundaryTop !== null) {
    samples.push({ depth: depthTop, qc: qcBoundaryTop });
  }
  const qcBoundaryBot = qcAt(depthBottom);
  if (qcBoundaryBot !== null) {
    samples.push({ depth: depthBottom, qc: qcBoundaryBot });
  }
  for (const p of cpt.points) {
    if (p.qc == null) continue;
    if (p.depth > depthTop + EPS && p.depth < depthBottom - EPS) {
      samples.push({ depth: p.depth, qc: p.qc });
    }
  }
  if (samples.length < 2) {
    return { avg: 0, finalMin: initialMin, clippedPoints: [] };
  }
  samples.sort((a, b) => b.depth - a.depth);
  let runMin = initialMin;
  const clippedDesc = samples.map((s) => {
    runMin = Math.min(runMin, s.qc);
    return { depth: s.depth, qcRaw: s.qc, qcClipped: runMin };
  });
  const clippedAsc = [...clippedDesc].sort((a, b) => a.depth - b.depth);
  let sumQ = 0;
  let sumW = 0;
  for (let i = 0; i < clippedAsc.length - 1; i++) {
    const w = clippedAsc[i + 1].depth - clippedAsc[i].depth;
    if (w <= 0) continue;
    sumQ += (clippedAsc[i].qcClipped + clippedAsc[i + 1].qcClipped) / 2 * w;
    sumW += w;
  }
  const avg = sumW > 0 ? sumQ / sumW : 0;
  return { avg, finalMin: runMin, clippedPoints: clippedAsc };
}
function computeBaseResistanceFromAverages(args) {
  const geometry = pileGeometry(args.diameterMm, args.pileType.isCircular, args.sideBMm);
  const { alphaP, beta, s } = args.pileType;
  const qbMaxMpaRaw = 0.5 * alphaP * beta * s * ((args.qcIGemMpa + args.qcIIGemMpa) / 2 + args.qcIIIGemMpa);
  const qbMaxMpa = Math.min(qbMaxMpaRaw, 15);
  return {
    deqMm: geometry.equivalentDiameterMm,
    abMm2: geometry.areaMm2,
    qbMaxMpaRaw,
    qbMaxMpa,
    rbCalMax: geometry.areaMm2 * qbMaxMpa / 1e3
  };
}
function computeBaseResistance(cpt, args) {
  if (args.method === "minimum-qb") return computeMinimumBaseResistance(cpt, args);
  const geometry = pileGeometry(args.diameterMm, args.pileType.isCircular, args.sideBMm);
  const DeqMm = geometry.equivalentDiameterMm;
  const Deq = DeqMm / 1e3;
  const profile = new QcProfile(cpt);
  const avgQc = (d1, d2) => profile.average(d1, d2);
  let bestDc = 0.7 * Deq;
  let bestQc1 = avgQc(args.pileToeDepth, args.pileToeDepth + bestDc);
  for (let dc = 0.7 * Deq; dc <= 4 * Deq; dc += 0.01 * Deq) {
    const q = avgQc(args.pileToeDepth, args.pileToeDepth + dc);
    if (q < bestQc1) {
      bestQc1 = q;
      bestDc = dc;
    }
  }
  const qcIGemMpa = bestQc1;
  const qcIIWalk = clippedAvgQcUpward(
    cpt,
    args.pileToeDepth + bestDc,
    args.pileToeDepth,
    qcIGemMpa
  );
  const qcIIGemMpa = qcIIWalk.avg;
  const zoneIIITopDepthM = Math.max(0, args.pileToeDepth - 8 * Deq);
  const qcIIIWalk = clippedAvgQcUpward(
    cpt,
    args.pileToeDepth,
    zoneIIITopDepthM,
    Math.min(qcIIWalk.finalMin, args.pileType.qcIIIStartCapMpa ?? Infinity)
  );
  const qcIIIGemMpa = qcIIIWalk.avg;
  const clippedQcCurve = [...qcIIIWalk.clippedPoints, ...qcIIWalk.clippedPoints].map((p) => ({ depth: p.depth, qcClipped: p.qcClipped })).sort((a, b) => a.depth - b.depth);
  return {
    ...computeBaseResistanceFromAverages({ ...args, qcIGemMpa, qcIIGemMpa, qcIIIGemMpa }),
    qcIGemMpa,
    qcIIGemMpa,
    qcIIIGemMpa,
    criticalDepthM: bestDc,
    zoneIIITopDepthM,
    clippedQcCurve
  };
}
function computeMinimumBaseResistance(cpt, args) {
  const profile = new QcProfile(cpt);
  const deq = pileGeometry(args.diameterMm, args.pileType.isCircular, args.sideBMm).equivalentDiameterMm / 1e3;
  const toe = args.pileToeDepth;
  const top = Math.max(0, toe - 8 * deq);
  const evaluate = (dc, capture = false) => {
    const qcIGemMpa = profile.average(toe, toe + dc);
    const ii = profile.walkUp(toe + dc, toe, Infinity, capture);
    const iii = profile.walkUp(toe, top, Math.min(ii.finalMin, args.pileType.qcIIIStartCapMpa ?? Infinity), capture);
    const averages = { qcIGemMpa, qcIIGemMpa: ii.avg, qcIIIGemMpa: iii.avg };
    return {
      ...computeBaseResistanceFromAverages({ ...args, ...averages }),
      ...averages,
      criticalDepthM: dc,
      zoneIIITopDepthM: top,
      clippedQcCurve: capture ? [...iii.clippedPoints, ...ii.clippedPoints] : void 0
    };
  };
  const lower = 0.7 * deq, upper = 4 * deq;
  const candidates = /* @__PURE__ */ new Set([lower, upper]);
  for (let i = 1; i < 330; i++) candidates.add((0.7 + i * 0.01) * deq);
  for (const depth of profile.depths) if (depth > toe + lower && depth < toe + upper) candidates.add(depth - toe);
  let best = evaluate(lower);
  for (const dc of [...candidates].sort((a, b) => a - b)) {
    const value = evaluate(dc);
    if (value.qbMaxMpaRaw < best.qbMaxMpaRaw - 1e-12) best = value;
  }
  return evaluate(best.criticalDepthM, true);
}
var QC_CAP_SHAFT_MPA = 15;
function computeShaftFriction(cpt, args, soilProfile) {
  const Os = pileGeometry(args.diameterMm, args.pileType.isCircular, args.shaftGeometry?.sideBMm).perimeterM;
  const zoneTop = args.negKleefBottomNap;
  const zoneBot = args.pileToeNap;
  const layersInZone = soilProfile.filter(
    (l) => l.endNap < zoneTop && l.startNap > zoneBot
  );
  const groundNap = cpt.metadata.ground_level_nap ?? 0;
  const profile = new QcProfile(cpt);
  const perLayer = layersInZone.map((l) => {
    const layerTop = Math.min(l.startNap, zoneTop);
    const layerBot = Math.max(l.endNap, zoneBot);
    const thickness = layerTop - layerBot;
    const layerOs = args.shaftGeometry ? meanShaftPerimeter(args.shaftGeometry, args.pileType.isCircular, layerTop, layerBot) : Os;
    const topDepth = groundNap - layerTop, bottomDepth = groundNap - layerBot;
    const qcGemMpa = args.qcCapMpa === void 0 ? Math.min(profile.average(topDepth, bottomDepth), QC_CAP_SHAFT_MPA) : profile.averageCapped(topDepth, bottomDepth, args.qcCapMpa);
    const qsRaw = args.pileType.alphaS * qcGemMpa;
    const qsCap = args.useSoilStressCap === false ? Infinity : QS_MAX_PER_SOIL[l.kind];
    const qsMpa = Math.min(qsRaw, qsCap);
    const rsLayer = layerOs * qsMpa * thickness * 1e3;
    return { layer: l, qcGemMpa, qsMpa, rsLayer, perimeterM: layerOs };
  });
  const rsCalMax = perLayer.reduce((s, l) => s + l.rsLayer, 0);
  return { perLayer, rsCalMax };
}
var FIG_7N = [
  { x: 0, y: 0 },
  { x: 0.5, y: 33.5 },
  { x: 1, y: 46 },
  { x: 1.5, y: 55 },
  { x: 2, y: 62 },
  { x: 2.5, y: 68 },
  { x: 3, y: 73 },
  { x: 4, y: 82 },
  { x: 5, y: 89 },
  { x: 7.5, y: 97 },
  { x: 10, y: 100 }
];
var FIG_7O = [
  { x: 0, y: 0 },
  { x: 0.5, y: 24 },
  { x: 1, y: 43 },
  { x: 1.5, y: 52 },
  { x: 2, y: 59 },
  { x: 2.5, y: 65 },
  { x: 3, y: 72.5 },
  { x: 3.5, y: 77.5 },
  { x: 4, y: 82 },
  { x: 5, y: 89 },
  { x: 6, y: 94 },
  { x: 7, y: 97.5 },
  { x: 8, y: 100 },
  { x: 20, y: 100 }
];
function interp(table, x) {
  if (x <= table[0].x) return table[0].y;
  if (x >= table[table.length - 1].x) return table[table.length - 1].y;
  for (let i = 0; i < table.length - 1; i++) {
    const a = table[i], b = table[i + 1];
    if (x >= a.x && x <= b.x) {
      const t2 = (x - a.x) / (b.x - a.x);
      return a.y + (b.y - a.y) * t2;
    }
  }
  return 0;
}
function mobBase(sbOverDeqPct) {
  return interp(FIG_7N, sbOverDeqPct) / 100;
}
function mobShaft(sbMm) {
  return interp(FIG_7O, sbMm) / 100;
}
function solveSb(fcTot, rbMax, rsMax, deqMm) {
  let lo = 0;
  let hi = 0.05 * deqMm;
  while (mobBase(hi / deqMm * 100) * rbMax + mobShaft(hi) * rsMax < fcTot && hi < 0.3 * deqMm) {
    hi *= 2;
  }
  for (let i = 0; i < 50; i++) {
    const sb = (lo + hi) / 2;
    const tot = mobBase(sb / deqMm * 100) * rbMax + mobShaft(sb) * rsMax;
    if (tot > fcTot) hi = sb;
    else lo = sb;
    if (hi - lo < 1e-4) break;
  }
  return (lo + hi) / 2;
}
function computeWorkpoint(fcTot, args) {
  const sbMm = solveSb(fcTot, args.rbCalMax, args.rsCalMax, args.deqMm);
  const rbMobil = mobBase(sbMm / args.deqMm * 100) * args.rbCalMax;
  const rsMobil = mobShaft(sbMm) * args.rsCalMax;
  const fgem = (args.ellM * fcTot + 0.5 * args.deltaL_m * (fcTot - rbMobil)) / args.L_m;
  const selMm = args.L_m * fgem * 1e6 / args.EA_N;
  const s1Mm = sbMm + selMm;
  return { fcTot, sbMm, rbMobil, rsMobil, fgem, selMm, s1Mm };
}
function computeSettlement(args) {
  const sls = computeWorkpoint(args.fcTotSls, args);
  const uls = computeWorkpoint(args.fcTotUls, args);
  const curve = [];
  const maxSb = 0.1 * args.deqMm;
  for (let i = 0; i <= 50; i++) {
    const sb = i / 50 * maxSb;
    const rb = mobBase(sb / args.deqMm * 100) * args.rbCalMax;
    const rs = mobShaft(sb) * args.rsCalMax;
    curve.push({ sbMm: sb, rbKn: rb, rsKn: rs, totalKn: rb + rs });
  }
  return {
    sls,
    uls,
    curve,
    // Geometrie-echo voor rapport/ResultPanel (EA in N → kN).
    eaKn: args.EA_N / 1e3,
    lM: args.L_m,
    ellM: args.ellM,
    deltaLM: args.deltaL_m
  };
}
function computeSpringStiffness(s) {
  const kSls = s.sls.s1Mm > 0 ? s.sls.fcTot / s.sls.s1Mm * 1e3 : 0;
  const kUls = s.uls.s1Mm > 0 ? s.uls.fcTot / s.uls.s1Mm * 1e3 : 0;
  return {
    kSlsKnPerM: kSls,
    kUlsKnPerM: kUls,
    kMinKnPerM: kSls / Math.SQRT2,
    kMaxKnPerM: kSls * Math.SQRT2
  };
}
function computeSummary(args) {
  const xi3 = 1.39;
  const xi4 = 1.39;
  const rcCal = args.rbCalMax + args.rsCalMax;
  const xi = historicalXi(args.standard);
  const rcK = xi === void 0 ? rcCal / xi3 : xi * rcCal;
  const rcD = rcK / args.gammaM;
  const rcNetD = rcD - args.fnkD;
  const unityCheck = rcNetD > 0 ? args.nEd / rcNetD : Infinity;
  return {
    historicalXi: xi,
    xi3,
    xi4,
    rcCal,
    rcK,
    rcD,
    rcNetD,
    unityCheck,
    passes: unityCheck <= 1
  };
}
var EDGE_M = 1e-4;
var MIN_RANGE_M = 0.01;
var SAME_M = 1e-9;
var qcOf = (p) => p.qc ?? 0;
function valueAt(points, depth) {
  const hi = points.findIndex((p) => p.depth >= depth);
  if (hi === 0) return qcOf(points[0]);
  if (hi < 0) return qcOf(points[points.length - 1]);
  const a = points[hi - 1], b = points[hi];
  return qcOf(a) + (depth - a.depth) / (b.depth - a.depth) * (qcOf(b) - qcOf(a));
}
function ensurePoint(points, depth, qc) {
  const hi = points.findIndex((p) => p.depth >= depth - SAME_M);
  if (hi < 0) return;
  if (Math.abs(points[hi].depth - depth) <= SAME_M || hi === 0) return;
  const a = points[hi - 1], b = points[hi];
  const point = { depth, qc };
  if (a.depth_nap !== void 0 && b.depth_nap !== void 0) {
    point.depth_nap = a.depth_nap + (depth - a.depth) / (b.depth - a.depth) * (b.depth_nap - a.depth_nap);
  }
  points.splice(hi, 0, point);
}
function applyQcOverride(points, topDepth, bottomDepth, qc) {
  const out = [...points];
  const first = out[0].depth, last = out[out.length - 1].depth;
  const qTop = valueAt(out, topDepth), qBottom = valueAt(out, bottomDepth);
  ensurePoint(out, topDepth, qTop);
  ensurePoint(out, bottomDepth, qBottom);
  const fixed = qc.mode === "fixed" ? qc.valueMpa : null;
  if (fixed !== null) {
    if (topDepth > first + SAME_M && !out.some((p) => p.depth > topDepth + SAME_M && p.depth <= topDepth + EDGE_M)) ensurePoint(out, topDepth + EDGE_M, fixed);
    if (bottomDepth < last - SAME_M && !out.some((p) => p.depth < bottomDepth - SAME_M && p.depth >= bottomDepth - EDGE_M)) ensurePoint(out, bottomDepth - EDGE_M, fixed);
  }
  for (let i = 0; i < out.length; i++) {
    const d = out[i].depth;
    const inside = d > topDepth + SAME_M && d < bottomDepth - SAME_M;
    const atEnd = fixed !== null && (Math.abs(d - topDepth) <= SAME_M && topDepth <= first + SAME_M || Math.abs(d - bottomDepth) <= SAME_M && bottomDepth >= last - SAME_M);
    if (!inside && !atEnd) continue;
    out[i] = { ...out[i], qc: fixed ?? qTop + (d - topDepth) / (bottomDepth - topDepth) * (qBottom - qTop) };
  }
  return out;
}
function measuredStats(points, topDepth, bottomDepth) {
  const samples = [
    { depth: topDepth, qc: valueAt(points, topDepth) },
    ...points.filter((p) => p.depth > topDepth && p.depth < bottomDepth).map((p) => ({ depth: p.depth, qc: qcOf(p) })),
    { depth: bottomDepth, qc: valueAt(points, bottomDepth) }
  ];
  let area = 0;
  for (let i = 1; i < samples.length; i++) area += (samples[i].depth - samples[i - 1].depth) * (samples[i].qc + samples[i - 1].qc) / 2;
  const values = samples.map((s) => s.qc);
  return { measuredMinMpa: Math.min(...values), measuredMaxMpa: Math.max(...values), measuredMeanMpa: area / (bottomDepth - topDepth) };
}
function isValid(o, isKind) {
  if (![o.topNap, o.bottomNap].every(Number.isFinite) || o.topNap === o.bottomNap) return false;
  if (!o.qc && !o.soilKind) return false;
  if (o.qc?.mode === "fixed" && !(Number.isFinite(o.qc.valueMpa) && o.qc.valueMpa >= 0)) return false;
  if (o.soilKind && !isKind(o.soilKind)) return false;
  return true;
}
function applyOverridesWith(cpt, layers, overrides, soil) {
  const own = cpt ? overrides?.filter((o) => o.cptId === cpt.id) ?? [] : [];
  if (!cpt || !own.length) return { cpt: cpt ?? null, layers, applied: [] };
  const groundNap = cpt.metadata.ground_level_nap ?? 0;
  const measured = cpt.points;
  const usable = measured.length >= 2 && measured.every((p, i) => Number.isFinite(p.depth) && (i === 0 || p.depth > measured[i - 1].depth));
  let points = measured, outLayers = layers;
  const applied = [];
  for (const override of own) {
    const top = Math.max(override.topNap, override.bottomNap), bottom = Math.min(override.topNap, override.bottomNap);
    if (!isValid(override, soil.isKind)) {
      applied.push({ override, status: "invalid", topNap: top, bottomNap: bottom });
      continue;
    }
    const topNap = usable ? Math.min(top, groundNap - measured[0].depth) : top;
    const bottomNap = usable ? Math.max(bottom, groundNap - measured[measured.length - 1].depth) : bottom;
    if (!usable || topNap - bottomNap < MIN_RANGE_M) {
      applied.push({ override, status: "outsideRange", topNap: top, bottomNap: bottom });
      continue;
    }
    const entry = { override, status: "applied", topNap, bottomNap };
    if (override.qc) {
      const topDepth = groundNap - topNap, bottomDepth = groundNap - bottomNap;
      points = applyQcOverride(points, topDepth, bottomDepth, override.qc);
      entry.qc = {
        ...measuredStats(measured, topDepth, bottomDepth),
        topMpa: override.qc.mode === "fixed" ? override.qc.valueMpa : valueAt(points, topDepth),
        bottomMpa: override.qc.mode === "fixed" ? override.qc.valueMpa : valueAt(points, bottomDepth)
      };
    }
    if (override.soilKind) {
      entry.soil = { before: soil.kindsIn(outLayers, topNap, bottomNap), after: override.soilKind };
      outLayers = soil.apply(outLayers, topNap, bottomNap, override.soilKind);
    }
    applied.push(entry);
  }
  return { cpt: points === measured ? cpt : { ...cpt, points }, layers: outLayers, applied };
}
var SAME_M2 = 1e-9;
function applySoilOverride(layers, topNap, bottomNap, kind) {
  const out = [];
  for (const layer of layers) {
    if (layer.endNap >= topNap - SAME_M2 || layer.startNap <= bottomNap + SAME_M2) {
      out.push(layer);
      continue;
    }
    if (layer.startNap > topNap + SAME_M2) out.push({ ...layer, endNap: topNap });
    if (layer.endNap < bottomNap - SAME_M2) out.push({ ...layer, startNap: bottomNap });
  }
  const { gammaK, gammaW, phi } = SOIL_DEFAULTS[kind];
  out.push({ kind, startNap: topNap, endNap: bottomNap, gammaK, gammaW, phi });
  return out.sort((a, b) => b.startNap - a.startNap);
}
function kindsIn(layers, topNap, bottomNap) {
  const kinds = [];
  for (const layer of [...layers].sort((a, b) => b.startNap - a.startNap)) {
    if (layer.endNap >= topNap - SAME_M2 || layer.startNap <= bottomNap + SAME_M2) continue;
    if (!kinds.includes(layer.kind)) kinds.push(layer.kind);
  }
  return kinds;
}
var pileSoil = { isKind: (kind) => kind in SOIL_DEFAULTS, kindsIn, apply: applySoilOverride };
var cache = /* @__PURE__ */ new WeakMap();
function applyOverrides(cpt, layers, overrides) {
  if (!cpt || !overrides?.some((o) => o.cptId === cpt.id)) return { cpt: cpt ?? null, layers, applied: [] };
  const hit = cache.get(cpt);
  if (hit && hit.layers === layers && hit.overrides === overrides) return hit.result;
  const result = applyOverridesWith(cpt, layers, overrides, pileSoil);
  cache.set(cpt, { layers, overrides, result });
  return result;
}
var DIGITIZED_KEY = "ogs:digitized";
var isPx = (p) => !!p && typeof p === "object" && Number.isFinite(p.x) && Number.isFinite(p.y);
var isAxis = (a) => {
  const v = a;
  return !!v && isPx(v.a) && isPx(v.b) && Number.isFinite(v.va) && Number.isFinite(v.vb);
};
var isSeries = (s) => {
  const v = s;
  return !!v && !!v.calibration && isAxis(v.calibration.depth) && isAxis(v.calibration.value) && Array.isArray(v.points) && v.points.every(isPx) && (v.trace === void 0 || !!v.trace && Number.isFinite(v.trace.top) && Array.isArray(v.trace.x));
};
var cache2 = /* @__PURE__ */ new WeakMap();
function digitizedOf(cpt) {
  const raw = cpt?.metadata.extra?.[DIGITIZED_KEY];
  if (!cpt || !raw) return null;
  if (cache2.has(cpt)) return cache2.get(cpt);
  let record = null;
  try {
    const v = JSON.parse(raw);
    if (v && v.version === 1 && typeof v.id === "string" && typeof v.origin === "string" && isSeries(v.qc) && (v.second === void 0 || isSeries(v.second)) && (Number.isFinite(v.groundLevelNap) || v.groundLevelNap === null) && Number.isFinite(v.step) && v.image && Number.isFinite(v.image.width) && Number.isFinite(v.image.height)) {
      record = {
        ...v,
        // Een ontbrekend maaiveld staat in JSON als null; het moet bij het bijwerken worden ingevuld.
        groundLevelNap: v.groundLevelNap ?? NaN,
        coneKind: v.coneKind === "electrical" || v.coneKind === "unknown" ? v.coneKind : "mechanical",
        depthMode: v.depthMode === "nap" ? "nap" : "depth",
        interpolation: v.interpolation === "step" ? "step" : "linear",
        second: v.second ? { ...v.second, kind: v.second.kind === "rf" ? "rf" : "fs" } : void 0
      };
    }
  } catch {
  }
  cache2.set(cpt, record);
  return record;
}
var t = (key, nl, vars) => i18next_default.t(`digitaliseren:${key}`, { defaultValue: nl, ...vars });
var coneKindLabel = (kind) => kind === "mechanical" ? t("cone.mechanical", "mechanisch") : kind === "electrical" ? t("cone.electrical", "elektrisch") : t("cone.unknown", "onbekend");
function digitizedNote(cpt) {
  const r = digitizedOf(cpt);
  return r ? t("label.note", "Sondering {{id}} is gedigitaliseerd van papier of scan (soort: {{cone}}; herkomst: {{origin}}). De nauwkeurigheid is lager dan die van een gemeten bestand.", { id: r.id, cone: coneKindLabel(r.coneKind), origin: r.origin }) : null;
}
var GAMMA_C = 1.5;
var ALPHA_CC = 1;
var GAMMA_M0 = 1;
var CONCRETE_CLASSES = [
  { id: "C12/15", fckMpa: 12 },
  { id: "C16/20", fckMpa: 16 },
  { id: "C20/25", fckMpa: 20 },
  { id: "C25/30", fckMpa: 25 },
  { id: "C30/37", fckMpa: 30 },
  { id: "C35/45", fckMpa: 35 },
  { id: "C40/50", fckMpa: 40 },
  { id: "C45/55", fckMpa: 45 },
  { id: "C50/60", fckMpa: 50 }
];
var designConcrete = (fckMpa) => Math.round(100 * ALPHA_CC * fckMpa / GAMMA_C) / 100;
var STEEL_GRADES = [
  { id: "S235", fyMpa: 235 },
  { id: "S275", fyMpa: 275 },
  { id: "S355", fyMpa: 355 },
  { id: "S420", fyMpa: 420 },
  { id: "S460", fyMpa: 460 }
];
var ucOf = (demand, resistance) => resistance > 1e-9 ? demand / resistance : demand > 1e-9 ? Infinity : 0;
function check(id, label, article, demand, resistance, steps, extra = {}) {
  const uc = ucOf(Math.abs(demand.v), resistance.v);
  return { id, label, article, demand, resistance, uc, status: uc <= 1 ? "ok" : "fail", steps, ...extra };
}
var noCheck = (id, label, article, status, note) => ({ id, label, article, uc: null, status, steps: [], note });
var sheet_piles_default = { profiles: [], sources: [], sections: [] };
var lib = sheet_piles_default;
var SHEET_PILES = lib.profiles;
var SHEET_PILE_GRADES = lib.grades;
var SHEET_PILE_SOURCES = lib.sources;
function tubeProps(D, t2, fy) {
  const di = D - 2 * t2, area = Math.PI * (D * D - di * di) / 4, eps2 = 235 / fy, dt = D / t2;
  const wel = Math.PI * (D ** 4 - di ** 4) / (32 * D), wpl = (D ** 3 - di ** 3) / 6, av = 2 * area / Math.PI;
  const cls = dt <= 50 * eps2 ? 1 : dt <= 70 * eps2 ? 2 : dt <= 90 * eps2 ? 3 : 4;
  return {
    di,
    area,
    eps2,
    dt,
    cls,
    wel,
    wpl,
    av,
    nRdKn: area * fy / GAMMA_M0 / 1e3,
    mElRdKnM: wel * fy / GAMMA_M0 / 1e6,
    mPlRdKnM: wpl * fy / GAMMA_M0 / 1e6,
    vplRdKn: av * fy / Math.sqrt(3) / GAMMA_M0 / 1e3
  };
}
var TIMBER_SPECIES_SOURCE = "Centrum Hout, Houtwijzer Sterktegegevens van hout (2007)";
var nen5466 = [{ id: "AB", label: "A/B (NEN 5466)", strengthClass: "C24" }];
var npr5493 = (strengthClass) => [{ id: "NPR5493", label: "tropisch (NPR 5493)", strengthClass }];
var TIMBER_SPECIES = [
  { id: "vuren", name: "vuren", botanical: "Picea abies", group: "softwood", grades: nen5466 },
  { id: "grenen", name: "grenen", botanical: "Pinus sylvestris", group: "softwood", grades: nen5466 },
  { id: "lariks", name: "lariks", botanical: "Larix spp.", group: "softwood", grades: nen5466 },
  { id: "douglas", name: "douglas", botanical: "Pseudotsuga menziesii", group: "softwood", grades: [] },
  { id: "eiken", name: "eiken, Midden-Europees", botanical: "Quercus petraea", group: "hardwood", grades: [{ id: "AB", label: "A/B (NEN 5477)", strengthClass: "C20" }] },
  { id: "azobe", name: "azobé", botanical: "Lophira alata", group: "tropical", grades: npr5493("D70") },
  { id: "bangkirai", name: "bangkirai", botanical: "Shorea spp.", group: "tropical", grades: npr5493("D50") },
  { id: "basralocus", name: "basralocus", botanical: "Dicorynia spp.", group: "tropical", grades: npr5493("C22") }
];
var getTimberSpecies = (id) => TIMBER_SPECIES.find((s) => s.id === id);
function resolveTimber(sel) {
  const species = getTimberSpecies(sel?.id);
  if (!species) return null;
  const grade = species.grades.find((g) => g.id === sel?.gradeId) ?? species.grades[0] ?? null;
  return { species, grade };
}
var TIMBER_CLASSES = [
  { id: "C14", fc0kMpa: 16 },
  { id: "C16", fc0kMpa: 17 },
  { id: "C18", fc0kMpa: 18 },
  { id: "C20", fc0kMpa: 19 },
  { id: "C22", fc0kMpa: 20 },
  { id: "C24", fc0kMpa: 21 },
  { id: "C27", fc0kMpa: 22 },
  { id: "C30", fc0kMpa: 24 },
  { id: "D24", fc0kMpa: 21 },
  { id: "D30", fc0kMpa: 24 },
  { id: "D40", fc0kMpa: 27 },
  { id: "D50", fc0kMpa: 30 },
  { id: "D60", fc0kMpa: 33 },
  { id: "D70", fc0kMpa: 36 }
];
var STRENGTH_DEFAULTS = { steelGrade: "S235", timberClass: "C18", kMod: 0.5, gammaMTimber: 1.3, concreteClass: "C35/45", concreteClassInSitu: "C20/25" };
var EN2 = "NEN-EN 1992-1-1";
var EN3 = "NEN-EN 1993-1-1";
var EN5 = "NEN-EN 1995-1-1";
var positive = (v, fallback) => v !== void 0 && Number.isFinite(v) && v > 0 ? v : fallback;
var inSitu = (type) => type.material === "concrete" && !!type.requiresEA;
function defaultConcreteClass(type) {
  return inSitu(type) ? STRENGTH_DEFAULTS.concreteClassInSitu : STRENGTH_DEFAULTS.concreteClass;
}
function concreteRow(id, label, areaMm2, classId, nEdKn, zM, note) {
  const fck = CONCRETE_CLASSES.find((c) => c.id === classId)?.fckMpa;
  if (fck === void 0) return noCheck(id, label, `${EN2} art. 6.1`, "na", { key: "concreteClassUnknown", nl: "Onbekende betonsterkteklasse {{cls}}.", vars: { cls: classId } });
  const fcd = designConcrete(fck), nRd = areaMm2 * fcd / 1e3;
  return check(id, label, `${EN2} art. 6.1, 3.1.6`, { s: "N_Ed;max", v: nEdKn, u: "kN" }, { s: "N_Rd", v: nRd, u: "kN" }, [
    { s: "A_c", v: areaMm2, u: "mm²", d: 0 },
    { s: "f_ck", v: fck, u: "MPa", d: 0 },
    { s: "f_cd", f: `α_cc f_ck / γ_c, γ_c = ${String(GAMMA_C).replace(".", ",")}`, v: fcd, u: "MPa", d: 2 },
    { s: "N_Rd", f: "A_c f_cd", v: nRd, u: "kN" }
  ], { ...zM === void 0 ? {} : { zM }, ...note ? { note } : {} });
}
function strengthCheck(input, type, fnkDKn) {
  const s = input.strengthCheck ?? { enabled: true };
  const nEd = input.nEd + Math.max(0, fnkDKn);
  const material = type.material ?? "steel", rows = [], notes = [];
  const standards = [];
  const loadSteps = [{ s: "N_Ed;max", f: "N_Ed + F_nk;d", v: nEd, u: "kN" }];
  const governingNap = fnkDKn > 0 ? Math.max(input.pileToeNap, Math.min(input.pileTopNap, input.negKleefBottomNap)) : input.pileTopNap;
  notes.push({ key: "load", nl: "N_Ed;max = N_Ed + F_nk;d, aangehouden van de paalkop tot de onderkant van de negatieve kleef. Daaronder neemt de normaalkracht af door positieve schachtwrijving; dat deel is niet getoetst." });
  if (material === "steel") {
    standards.push(`${EN3} met Nederlandse bijlage`);
    if (type.requiresEA) {
      rows.push(noCheck("steelAxial", "Normaalkracht staal", `${EN3} art. 6.2.4`, "na", { key: "steelNoSection", nl: "Niet getoetst: de stalen doorsnede (kernbuis, wanddikte) zit voor dit paalsysteem niet in de invoer." }));
    } else {
      const grade = STEEL_GRADES.find((g) => g.id === (s.steelGrade ?? STRENGTH_DEFAULTS.steelGrade)) ?? STEEL_GRADES[0];
      const p = tubeProps(input.diameterMm, input.wallThicknessMm, grade.fyMpa);
      const classRow = check("steelClass", "Doorsnedeklasse buis", `${EN3} tabel 5.2`, { s: "D/t", v: p.dt, u: "", d: 1 }, { s: "90 ε²", v: 90 * p.eps2, u: "", d: 1 }, [
        { s: "ε", f: "√(235 / f_y)", v: Math.sqrt(p.eps2), u: "", d: 3 },
        { s: "50 ε²", v: 50 * p.eps2, u: "", d: 1 },
        { s: "70 ε²", v: 70 * p.eps2, u: "", d: 1 },
        { s: "90 ε²", v: 90 * p.eps2, u: "", d: 1 }
      ]);
      if (p.cls === 4) {
        rows.push({ ...classRow, status: "outside", note: { key: "class4", nl: "Doorsnedeklasse 4: lokale plooi is maatgevend. Dat valt buiten deze toetsing (NEN-EN 1993-1-6); de weerstand is niet berekend." } });
        rows.push(noCheck("steelAxial", "Normaalkracht stalen buis", `${EN3} art. 6.2.4`, "outside", { key: "class4Short", nl: "Valt buiten deze toetsing (doorsnedeklasse 4)." }));
      } else {
        rows.push({ ...classRow, status: "info", note: { key: "classIs", nl: "Doorsnedeklasse {{cls}}.", vars: { cls: p.cls } } });
        rows.push(check("steelAxial", "Normaalkracht stalen buis", `${EN3} art. 6.2.4`, { s: "N_Ed;max", v: nEd, u: "kN" }, { s: "N_c,Rd", v: p.nRdKn, u: "kN" }, [
          ...loadSteps,
          { s: "A", f: "π (D² − d²) / 4", v: p.area, u: "mm²", d: 0 },
          { s: "f_y", v: grade.fyMpa, u: "MPa", d: 0 },
          { s: "N_c,Rd", f: `A f_y / γ_M0, γ_M0 = ${String(GAMMA_M0).replace(".", ",")}`, v: p.nRdKn, u: "kN" }
        ], { zM: input.pileTopNap - governingNap }));
      }
      notes.push({ key: "steel", nl: "Staal: alleen de buis met de ingevoerde wanddikte en f_y voor t ≤ 40 mm; een betonvulling is niet meegerekend. Niet getoetst: knik (art. 6.3; de module kent geen vrije of slap gesteunde lengte), corrosie (vul de restwanddikte in), lassen en koppelingen, en de heispanningen." });
    }
  }
  if (material === "wood") {
    standards.push(`${EN5} met Nederlandse bijlage`);
    const timber = resolveTimber(input.timberSpecies);
    const fixed = timber?.grade ? TIMBER_CLASSES.find((c) => c.id === timber.grade.strengthClass) : void 0;
    const cls = fixed ?? TIMBER_CLASSES.find((c) => c.id === (s.timberClass ?? STRENGTH_DEFAULTS.timberClass)) ?? TIMBER_CLASSES[2];
    const own = !fixed && s.timberFc0kMpa !== void 0 && Number.isFinite(s.timberFc0kMpa) && s.timberFc0kMpa > 0;
    if (timber) {
      const species = `${timber.species.name} (${timber.species.botanical})`;
      notes.push(fixed ? {
        key: "timberSpecies",
        nl: "Houtsoort {{species}}, sorteerklasse {{grade}} → {{cls}} volgens {{source}}. De houtsoort bepaalt alleen de sterkteklasse; paalklassefactoren en draagvermogen volgen uit het paaltype.",
        vars: { species, grade: timber.grade.label, cls: fixed.id, source: TIMBER_SPECIES_SOURCE }
      } : { key: "timberSpeciesOwn", nl: "Houtsoort {{species}}: de bron geeft geen eenduidige sterkteklasse; de klasse is door de gebruiker gekozen.", vars: { species } });
    }
    const fc0k = own ? s.timberFc0kMpa : cls.fc0kMpa;
    const kMod = positive(s.kMod, STRENGTH_DEFAULTS.kMod), gammaM = positive(s.gammaMTimber, STRENGTH_DEFAULTS.gammaMTimber);
    const fc0d = kMod * fc0k / gammaM, top2 = woodTopNap(input);
    const section = (nap) => pileGeometry(shaftDiameterAtNap(input, nap), type.isCircular, input.sideBMm).areaMm2;
    const timberRow = (id, label, nap, extra) => {
      const area = section(nap), sigma = nEd * 1e3 / area;
      return check(id, label, `${EN5} art. 6.1.4, 2.4.1`, { s: "σ_c,0,d", v: sigma, u: "MPa", d: 2 }, { s: "f_c,0,d", v: fc0d, u: "MPa", d: 2 }, [
        ...loadSteps,
        { s: "A", v: area, u: "mm²", d: 0 },
        { s: "σ_c,0,d", f: "N_Ed;max / A", v: sigma, u: "MPa", d: 2 },
        { s: "f_c,0,k", v: fc0k, u: "MPa", d: 1 },
        { s: "k_mod", v: kMod, u: "", d: 2 },
        { s: "γ_M", v: gammaM, u: "", d: 2 },
        { s: "f_c,0,d", f: "k_mod f_c,0,k / γ_M", v: fc0d, u: "MPa", d: 2 }
      ], { zM: input.pileTopNap - nap, ...extra });
    };
    const woodNap = Math.min(top2, governingNap);
    rows.push(timberRow("timberAxial", "Hout: druk evenwijdig aan de vezel", woodNap, {}));
    if (input.timberTaper && shaftDiameterAtNap(input, input.pileToeNap) < shaftDiameterAtNap(input, woodNap) - 1e-9) {
      rows.push(timberRow("timberToe", "Hout: kleinste doorsnede bij de punt", input.pileToeNap, {
        status: "info",
        note: { key: "timberToe", nl: "Ter informatie: bovengrens met de volle N_Ed;max op de puntdoorsnede. De positieve schachtwrijving boven de punt is niet afgetrokken; de werkelijke kracht bij de punt is kleiner." }
      }));
    }
    notes.push({
      key: "timber",
      nl: "Hout: sterkteklasse {{cls}} met f_c,0,k = {{fc}} MPa (NEN-EN 338); k_mod en γ_M zijn invoer, standaard voor permanent nat hout en blijvende belasting. Niet getoetst: knik (art. 6.3.2), de las met een opzetter, aantasting van het hout en de heispanningen.",
      vars: { cls: own ? "eigen waarde" : cls.id, fc: String(fc0k).replace(".", ",") }
    });
  }
  const ext = input.concreteExtension;
  if (material === "concrete" || ext) {
    standards.push(`${EN2} met Nederlandse bijlage`);
    const classId = s.concreteClass ?? defaultConcreteClass(type);
    if (ext) rows.push(concreteRow("extensionAxial", "Betonopzetter: normaalkracht", pileGeometry(ext.sizeMm, ext.isCircular).areaMm2, classId, nEd, input.pileTopNap - Math.max(ext.jointNap, governingNap)));
    else rows.push(concreteRow("concreteAxial", "Normaalkracht betondoorsnede", pileGeometry(input.diameterMm, type.isCircular).areaMm2, classId, nEd, input.pileTopNap - governingNap));
    notes.push({ key: "concrete", nl: "Beton: N_Rd = A_c · f_cd van de schachtdoorsnede, zonder wapening (die zit niet in de invoer). Niet getoetst: de minimale excentriciteit (art. 6.1 (4)), knik, de wapening en de heispanningen." });
    if (!ext && inSitu(type)) notes.push({ key: "concreteInSitu", nl: "In de grond gevormde paal: de verkleinde rekendiameter (art. 2.3.4.2) en de verhoging van γ_c (art. 2.4.2.5) voor palen zonder blijvende buis zijn niet toegepast; reken de weerstand daarvoor zelf om." });
  }
  const counted = rows.filter((r) => (r.status === "ok" || r.status === "fail") && r.uc !== null);
  const top = counted.reduce((a, r) => !a || r.uc > a.uc ? r : a, null);
  const outside = rows.some((r) => r.status === "outside");
  return {
    nEdMaxKn: nEd,
    standard: standards.join("; "),
    rows,
    notes,
    outside,
    governing: top ? { id: top.id, label: top.label, uc: top.uc } : null,
    ok: outside ? false : counted.length ? counted.every((r) => r.status === "ok") : null
  };
}
function openTubeAreas(diameterMm, wallMm) {
  const inner = Math.max(0, diameterMm - 2 * wallMm);
  const fullMm2 = Math.PI / 4 * diameterMm ** 2, innerMm2 = Math.PI / 4 * inner ** 2;
  return { ringMm2: fullMm2 - innerMm2, innerMm2, fullMm2 };
}
var validPlugFactor = (f) => typeof f === "number" && Number.isFinite(f) && f > 0 && f <= 1;
function openTubeBaseArea(areas, open) {
  if (!open?.plug) return areas.ringMm2;
  if (!validPlugFactor(open.plugFactor)) return void 0;
  return areas.ringMm2 + open.plugFactor * areas.innerMm2;
}
function applyOpenTube(base, areas, open) {
  const abMm2 = openTubeBaseArea(areas, open);
  if (abMm2 === void 0) throw new RangeError("plug factor missing");
  const plug = !!open?.plug;
  return {
    ...base,
    abMm2,
    rbCalMax: abMm2 * base.qbMaxMpa / 1e3,
    openTube: { plug, ...plug ? { plugFactor: open.plugFactor } : {}, ...areas }
  };
}
var E_STEEL = 21e4;
var E_CONCRETE_FILL = 7500;
var E_CONCRETE_PREFAB = 36e3;
function computeEA_N(diameterMm, wallMm, material, isCircular, sideBMm, openEnd = false) {
  const D = diameterMm;
  if (material === "concrete") {
    const A_mm2 = isCircular ? Math.PI / 4 * D * D : D * (sideBMm ?? D);
    return E_CONCRETE_PREFAB * A_mm2;
  }
  const innerD = Math.max(0, D - 2 * wallMm);
  const aRing_mm2 = Math.PI / 4 * (D * D - innerD * innerD);
  const aCore_mm2 = Math.PI / 4 * innerD * innerD;
  if (openEnd) return E_STEEL * aRing_mm2;
  return E_STEEL * aRing_mm2 + E_CONCRETE_FILL * aCore_mm2;
}
var msg = (key, nl, vars) => ct("calcPileCore", key, nl, vars);
function emptyResult(error, errorCode) {
  return {
    ok: false,
    error,
    ...errorCode ? { errorCode } : {},
    warnings: [],
    negKleef: { layers: [], fnkRep: 0, fnkD: 0, bottomNap: 0, deltaLnk: 0 },
    base: { deqMm: 0, qcIGemMpa: 0, qcIIGemMpa: 0, qcIIIGemMpa: 0, criticalDepthM: 0, qbMaxMpaRaw: 0, qbMaxMpa: 0, abMm2: 0, rbCalMax: 0 },
    shaft: { perLayer: [], rsCalMax: 0 },
    settlement: { sls: anyZero(), uls: anyZero(), curve: [] },
    spring: { kSlsKnPerM: 0, kUlsKnPerM: 0, kMinKnPerM: 0, kMaxKnPerM: 0 },
    summary: { xi3: 1.39, xi4: 1.39, rcCal: 0, rcK: 0, rcD: 0, rcNetD: 0, unityCheck: 0, passes: false }
  };
}
function anyZero() {
  return { fcTot: 0, sbMm: 0, rbMobil: 0, rsMobil: 0, fgem: 0, selMm: 0, s1Mm: 0 };
}
var napText = (v) => `NAP ${fmtNumber(v, 2)} m`;
function computePile(input, cpt) {
  const r = computePileInterpreted(input, cpt);
  const note = r.ok ? digitizedNote(cpt) : null;
  return note ? { ...r, warnings: [note, ...r.warnings] } : r;
}
function computePileInterpreted(input, cpt) {
  const eff = applyOverrides(cpt, input.soilProfile, input.interpretationOverrides);
  if (!eff.applied.length) return computePileClamped(input, cpt);
  const r = computePileClamped({ ...input, soilProfile: eff.layers }, eff.cpt);
  const used = eff.applied.filter((a) => a.status === "applied").length, skipped = eff.applied.length - used;
  const notes = [];
  if (used) notes.push(ct("calcPile", "interp.warning.applied", "Grondlaaginterpretatie aangepast: {{n}} traject(en) van sondering {{cpt}} wijken af van de meting.", { n: used, cpt: cpt?.id }));
  if (skipped) notes.push(ct("calcPile", "interp.warning.skipped", "{{n}} aanpassing(en) van de grondlaaginterpretatie zijn niet toegepast: het traject valt buiten de sondering of is ongeldig.", { n: skipped }));
  return { ...r, interpretation: eff.applied, warnings: [...notes, ...r.warnings] };
}
function computePileClamped(input, cpt) {
  const top = input.pileTopNap, toe = input.pileToeNap;
  if ([top, toe, input.negKleefBottomNap].every(Number.isFinite) && top > toe) {
    const neg = Math.min(top, Math.max(toe, input.negKleefBottomNap));
    const posRaw = input.posKleefTopNap ?? input.negKleefBottomNap;
    const pos = Math.min(neg, Math.max(toe, posRaw));
    const notes = [];
    if (neg !== input.negKleefBottomNap) notes.push(msg("notes.negKleefClamped", "Onderkant negatieve kleef ({{given}}) ligt buiten de paal; gerekend met {{used}}.", { given: napText(input.negKleefBottomNap), used: napText(neg) }));
    if (input.posKleefTopNap !== void 0 && Number.isFinite(input.posKleefTopNap) && pos !== input.posKleefTopNap) notes.push(msg("notes.posKleefClamped", "Bovenkant positieve kleef ({{given}}) ligt buiten het schachttraject; gerekend met {{used}}.", { given: napText(input.posKleefTopNap), used: napText(pos) }));
    if (notes.length) {
      const r = computePileChecked({ ...input, negKleefBottomNap: neg, posKleefTopNap: input.posKleefTopNap === void 0 ? void 0 : pos }, cpt);
      return { ...r, warnings: [...notes, ...r.warnings] };
    }
  }
  return computePileChecked(input, cpt);
}
function computePileChecked(input, cpt) {
  if (!cpt) return emptyResult(msg("errors.noCpt", "Geen actieve sondering"));
  if (!getStandard(input.standard)) return emptyResult(msg("errors.unknownStandard", "Onbekende normversie"));
  const historical = usesHistoricalProcedure(input.standard);
  const pileType = resolvePileType(input);
  if (!pileType) return emptyResult(msg("errors.pileTypeNotSupported", "Paaltype niet ondersteund voor deze normversie: {{id}}", { id: input.pileTypeId }));
  if (pileType.factorsMissing) return emptyResult(input.standard === "nen-9997-2025" ? msg("errors.factorsMissing2025", "Voor dit paaltype zijn de paalklassefactoren van NEN 9997-1:2025 nog niet in de tabel opgenomen. Kies de editie 2017 of vul projectfactoren in (zelfverklaring of proefbelasting).") : msg("errors.factorsMissingNoRow", "Dit paalsysteem heeft geen eigen rij in tabel 7.c van deze editie. Vul projectfactoren in (zelfverklaring of proefbelasting)."), "factorsMissing");
  const taper = input.timberTaper;
  const ext = input.concreteExtension;
  if (ext && (pileType.material !== "wood" || ![ext.jointNap, ext.sizeMm].every(Number.isFinite) || ext.sizeMm <= 0 || ext.jointNap >= input.pileTopNap || ext.jointNap <= input.pileToeNap || input.baseDiameterMm !== void 0)) {
    return emptyResult(msg("errors.extensionInvalid", "Een betonopzetter vereist een houten paal, een positieve opzettermaat en een las tussen paalkop en paalpunt, zonder losse voetmaat"));
  }
  if (taper && (pileType.material !== "wood" || ![taper.toeDiameterMm, taper.lengthM].every(Number.isFinite) || taper.toeDiameterMm <= 0 || taper.toeDiameterMm > input.diameterMm || taper.lengthM <= 0 || taper.lengthM > woodTopNap(input) - input.pileToeNap || input.baseDiameterMm !== void 0)) {
    return emptyResult(ext ? msg("errors.taperInvalidWithExtension", "Houttapsheid vereist een positieve puntdiameter ≤ houtdiameter bij de las en een tapse lengte binnen het houten deel onder de las") : msg("errors.taperInvalid", "Houttapsheid vereist een positieve puntdiameter ≤ kopdiameter en een tapse lengte binnen de paallengte, zonder losse voetmaat"));
  }
  const sideB = input.sideBMm;
  if (sideB !== void 0 && (pileType.material !== "wood" || pileType.isCircular || !Number.isFinite(sideB) || sideB <= 0 || !!taper || input.baseDiameterMm !== void 0)) {
    return emptyResult(msg("errors.rectInvalid", "Een rechthoekige doorsnede a × b vereist een gezaagde houten paal met positieve zijden, zonder tapsheid of losse voetmaat"));
  }
  const baseDiameterMm = taper?.toeDiameterMm ?? input.baseDiameterMm ?? input.diameterMm;
  if (!Number.isFinite(baseDiameterMm) || baseDiameterMm <= 0) return emptyResult(msg("errors.toeSizeInvalid", "Puntafmeting moet positief en eindig zijn"));
  if (pileType.id === "steel-pipe-driven-closed-2017" && baseDiameterMm - input.diameterMm > 20) return emptyResult(msg("errors.footPlateTooWide", "De voetplaat mag voor dit paaltype maximaal 10 mm per zijde uitsteken"));
  if (pileType.openEnd && baseDiameterMm !== input.diameterMm) return emptyResult(msg("errors.openTubeNoBase", "Een open buis heeft geen voetplaat of afwijkende puntmaat"));
  if (pileType.openEnd && input.openTube?.plug && !validPlugFactor(input.openTube.plugFactor)) return emptyResult(msg("errors.openTubePlugFactor", "Open buis met prop: vul de propfactor η in (groter dan 0, ten hoogste 1) en onderbouw hem. Zonder factor wordt er niet gerekend."));
  if (pileType.id === "steel-screw-grout" && input.diameterMm < 300) return emptyResult(msg("errors.groutScrewMinDiameter", "Deze groutschroefpreset vereist een schachtdiameter van ten minste 300 mm"));
  if (pileType.material === "wood" && !taper && baseDiameterMm !== input.diameterMm) return emptyResult(msg("errors.timberConstantSection", "Dit houten paaltype vereist een constante doorsnede zonder oplanger"));
  if (input.axialStiffnessKn !== void 0 && (!Number.isFinite(input.axialStiffnessKn) || input.axialStiffnessKn <= 0)) return emptyResult(msg("errors.eaInvalid", "EA moet positief en eindig zijn"));
  if (pileType.requiresEA && !taper && !ext && input.axialStiffnessKn === void 0) return emptyResult(msg("errors.eaRequired", "Geef de projectspecifieke axiale stijfheid EA voor dit paaltype op"), "eaMissing");
  if (input.projectFactors) {
    const f = input.projectFactors;
    if (![f.alphaP, f.alphaS, f.alphaT, f.beta, f.s].every(Number.isFinite) || f.alphaP <= 0 || f.alphaS < 0 || f.alphaT < 0 || f.beta <= 0 || f.beta > 1 || f.s <= 0 || !f.source?.trim() || !(historical ? [getStandard(input.standard).edition] : input.standard === "nen-9997-2025" ? ["2025"] : ["2017", "2025"]).includes(f.edition)) {
      return emptyResult(msg("errors.projectFactorsInvalid", "Projectfactoren vereisen geldige waarden, een bron en een editie die bij de gekozen norm past"));
    }
  }
  const numericFields = [
    input.diameterMm,
    input.wallThicknessMm,
    input.pileTopNap,
    input.pileToeNap,
    input.waterNap,
    input.excavationNap,
    input.nEd,
    input.nEk,
    input.gammaM,
    input.gammaFnk,
    input.negKleefBottomNap,
    input.ksMinFactor,
    input.posKleefTopNap ?? input.negKleefBottomNap
  ];
  if (!numericFields.every(Number.isFinite)) return emptyResult(msg("errors.nonFiniteInput", "Alle invoerwaarden moeten eindige getallen zijn"));
  if (input.diameterMm <= 0) return emptyResult(msg("errors.diameterNotPositive", "Diameter of zijlengte moet groter dan nul zijn"));
  if ((pileType.material ?? "steel") === "steel" && !pileType.requiresEA && (input.wallThicknessMm <= 0 || 2 * input.wallThicknessMm >= input.diameterMm)) {
    return emptyResult(msg("errors.wallThicknessInvalid", "Wanddikte moet groter dan nul en kleiner dan de halve diameter zijn"));
  }
  if (input.pileToeNap >= input.pileTopNap) return emptyResult(msg("errors.toeAboveHead", "Paalpunt moet lager liggen dan de paalkop"));
  if (input.gammaM <= 0 || input.gammaFnk < 0 || input.ksMinFactor < 0) {
    return emptyResult(msg("errors.factorsInvalid", "γm moet groter dan nul zijn; γf,nk en K0·tan(δ) minimum mogen niet negatief zijn"));
  }
  if (input.nEd < 0 || input.nEk < 0) return emptyResult(msg("errors.negativeLoads", "Drukbelastingen mogen niet negatief zijn"));
  const posTop = input.posKleefTopNap ?? input.negKleefBottomNap;
  if (input.negKleefBottomNap < input.pileToeNap || input.negKleefBottomNap > input.pileTopNap || posTop < input.pileToeNap || posTop > input.negKleefBottomNap) {
    return emptyResult(msg("errors.kleefLevels", "Kleefniveaus moeten tussen paalkop en paalpunt liggen; positieve kleef mag niet overlappen met negatieve kleef"), "kleefLevels");
  }
  for (const [index, layer] of input.soilProfile.entries()) {
    if (![layer.startNap, layer.endNap, layer.gammaK, layer.gammaW, layer.phi].every(Number.isFinite) || layer.startNap <= layer.endNap || layer.gammaK <= 0 || layer.gammaW < 0 || layer.gammaW > layer.gammaK || layer.phi < 0 || layer.phi >= 90) {
      return emptyResult(msg("errors.soilLayerInvalid", "Grondlagen vereisen geldige niveaus, volumegewichten en een wrijvingshoek tussen 0 en 90 graden"));
    }
    if (index > 0 && layer.startNap > input.soilProfile[index - 1].endNap + 1e-9) {
      return emptyResult(msg("errors.soilLayerOrder", "Grondlagen moeten van boven naar beneden lopen zonder overlap"));
    }
  }
  const groundNap = cpt.metadata.ground_level_nap ?? 0;
  const pileToeDepth = groundNap - input.pileToeNap;
  const lastDepth = cpt.points[cpt.points.length - 1]?.depth ?? 0;
  const Deq = pileGeometry(baseDiameterMm, pileType.isCircular, sideB).equivalentDiameterMm / 1e3;
  if (historical) {
    if (cpt.points.some((p, i) => !Number.isFinite(p.depth) || !Number.isFinite(p.qc) || p.qc < 0 || i > 0 && p.depth <= cpt.points[i - 1].depth)) {
      return emptyResult(msg("errors.historicalCptData", "Historische berekening vereist oplopende diepten met volledige, niet-negatieve qc-waarden"));
    }
    if (lastDepth < pileToeDepth + 4 * Deq || (cpt.points[0]?.depth ?? Infinity) > Math.max(0, pileToeDepth - 8 * Deq)) {
      return emptyResult(msg("errors.historicalCptRange", "Historische berekening vereist het volledige traject van 8 Deq boven tot 4 Deq onder de paalpunt"));
    }
    if (input.soilProfile.some((l) => l.endNap < posTop && l.startNap > input.pileToeNap && l.kind !== "sand-dry" && l.kind !== "sand-wet")) {
      return emptyResult(msg("errors.historicalSandOnly", "Historische positieve schachtwrijving is alleen geverifieerd voor zand; pas het schachttraject en grondprofiel aan"));
    }
    if (!taper && baseDiameterMm !== input.diameterMm) return emptyResult(msg("errors.historicalConstantSection", "Historisch profiel ondersteunt alleen een constante paaldoorsnede of expliciete houttapsheid"));
  }
  if (lastDepth < pileToeDepth + 0.7 * Deq) {
    return emptyResult(
      msg("errors.cptTooShallow", "Sondering te ondiep (reikt tot {{reach}} m, vereist ≥ {{required}} m)", { reach: lastDepth.toFixed(1), required: (pileToeDepth + 0.7 * Deq).toFixed(1) }),
      "cptTooShort"
    );
  }
  const negKleef = computeNegKleef(input);
  const closedBase = computeBaseResistance(cpt, {
    method: historical ? "minimum-qb" : "legacy-qci",
    pileToeDepth,
    diameterMm: baseDiameterMm,
    sideBMm: sideB,
    pileType
  });
  const base = pileType.openEnd ? applyOpenTube(closedBase, openTubeAreas(input.diameterMm, input.wallThicknessMm), input.openTube) : closedBase;
  const posKleefTopNap = input.posKleefTopNap ?? input.negKleefBottomNap;
  const shaft = computeShaftFriction(cpt, {
    shaftGeometry: input,
    qcCapMpa: historical ? 12 : void 0,
    useSoilStressCap: !historical,
    pileType,
    diameterMm: input.diameterMm,
    negKleefBottomNap: posKleefTopNap,
    // = top van shaft-friction-zone
    pileToeNap: input.pileToeNap
  }, input.soilProfile);
  const fcTotSls = input.nEk + negKleef.fnkD;
  const fcTotUls = input.nEd + negKleef.fnkD;
  const EA = input.axialStiffnessKn !== void 0 ? input.axialStiffnessKn * 1e3 : computeEA_N(
    input.diameterMm,
    input.wallThicknessMm,
    pileType.material === "concrete" ? "concrete" : "steel",
    pileType.isCircular,
    sideB,
    !!pileType.openEnd
  );
  const L = input.pileTopNap - input.pileToeNap;
  const deltaL = posKleefTopNap - input.pileToeNap;
  const ell = input.pileTopNap - posKleefTopNap;
  const settlement = computeSettlement({
    fcTotSls,
    fcTotUls,
    rbCalMax: base.rbCalMax,
    rsCalMax: shaft.rsCalMax,
    deqMm: base.deqMm,
    EA_N: EA,
    ellM: ell,
    L_m: L,
    deltaL_m: deltaL
  });
  settlement.available = !taper && !ext && !historical && !pileType.settlementLineUnknown && (pileType.settlementLine ?? 1) === 1;
  if (!settlement.available) {
    settlement.sls = anyZero();
    settlement.uls = anyZero();
    settlement.curve = [];
    if (taper || ext) settlement.eaKn = void 0;
  }
  const spring = settlement.available ? computeSpringStiffness(settlement) : { kSlsKnPerM: 0, kUlsKnPerM: 0, kMinKnPerM: 0, kMaxKnPerM: 0 };
  const summary = computeSummary({
    standard: input.standard,
    rbCalMax: base.rbCalMax,
    rsCalMax: shaft.rsCalMax,
    fnkD: negKleef.fnkD,
    nEd: input.nEd,
    gammaM: input.gammaM
  });
  const warnings = [];
  warnings.push(msg("warnings.factors", "Factoren: {{edition}}; {{source}}.", {
    edition: catalogText(pileType.edition) ?? msg("warnings.existingModel", "bestaand model"),
    source: catalogText(pileType.source) ?? msg("warnings.existingCatalog", "bestaande catalogus")
  }));
  if (pileType.conditions) warnings.push(catalogText(pileType.conditions));
  if (input.projectFactors?.edition === "2025") warnings.push(msg("warnings.projectFactors2025", "Projectfactoren 2025 toegepast; dit is geen volledige omzetting van de rekenmethode naar NEN 9997:2025."));
  if (!settlement.available) warnings.push(ext ? msg("warnings.settlementExtension", "Houten paal met betonopzetter: zakking en veerwaarden met verschillende EA voor beton en hout zijn niet geverifieerd en worden niet bepaald.") : taper ? msg("warnings.settlementTaper", "Tapse houten paal: zakking en veerwaarden met variabele EA zijn niet geverifieerd en worden niet bepaald.") : historical ? msg("warnings.settlementHistorical", "Historische zakking en veerwaarden zijn niet geverifieerd en worden niet bepaald.") : pileType.settlementLineUnknown ? msg("warnings.settlementLineUnknown", "Voor dit paaltype is geen lastzakkingslijn uit de tabel bekend: zakking en veerwaarden worden niet bepaald.") : msg("warnings.settlementLineUnsupported", "Lastzakkingslijn {{line}} nog niet ondersteund: zakking en veerwaarden worden niet bepaald.", { line: pileType.settlementLine }));
  if (ext) warnings.push(msg("warnings.extension", "Betonopzetter {{size}} mm tot de las op NAP {{joint}} m: boven de las rekent de omtrek van de opzetter, eronder die van het hout; negatieve en positieve kleef rekenen per laag met de omtrek van die laag.", {
    size: `${ext.isCircular ? "Ø" : `${ext.sizeMm}×`}${ext.sizeMm}`,
    joint: ext.jointNap.toFixed(2)
  }));
  if (taper) warnings.push(ext ? msg("warnings.taperWithExtension", "Houttapsheid vanaf de las: positieve kleef met gemiddelde omtrek per laag. Geen verhoging van paalfactoren door coniciteit.") : msg("warnings.taper", "Houttapsheid: negatieve en positieve kleef met de gemiddelde omtrek per laag. Zonder betonoplanger of verhoging door coniciteit."));
  if (sideB !== void 0 && sideB !== input.diameterMm) warnings.push(msg("warnings.rectShape", "Rechthoekige doorsnede {{a}} × {{b}} mm: gerekend met A = a · b, omtrek 2 (a + b) en Deq = √(4 · a · b / π). De factor s voor de vorm van een rechthoekige paalvoet (a ≠ b) bepaalt het programma niet; gerekend is met s = {{s}}. Bepaal s volgens de norm en vul hem zo nodig in als projectfactor.", {
    a: fmtNumber(Math.min(input.diameterMm, sideB), 0),
    b: fmtNumber(Math.max(input.diameterMm, sideB), 0),
    s: fmtNumber(pileType.s, 2)
  }));
  if (!taper && baseDiameterMm !== input.diameterMm) warnings.push(msg("warnings.deviatingToeSize", "Afwijkende puntmaat: controleer paalvoetvormfactor β en het toegestane schachtwrijvingstraject voor deze uitvoering."));
  if (base.openTube) {
    const o = base.openTube, mm2 = (v) => fmtNumber(v, 0);
    warnings.push(o.plug ? msg("warnings.openTubePlug", "Open buis met prop: punt over de staalring ({{ring}} mm²) plus η = {{factor}} × de binnendoorsnede ({{inner}} mm²), samen {{area}} mm². De propfactor η is uw aanname: toon aan dat de prop zich vormt, dus dat de wrijving binnen in de buis ten minste de puntweerstand over de binnendoorsnede haalt (NEN 9997-1 art. 7.6.2.3(d)). De binnenwrijving rekent het programma niet.", { ring: mm2(o.ringMm2), factor: fmtNumber(o.plugFactor ?? 0, 2), inner: mm2(o.innerMm2), area: mm2(base.abMm2) }) : msg("warnings.openTubeNoPlug", "Open buis zonder prop: punt alleen over de staalring ({{ring}} mm²); de wrijving binnen in de buis is niet meegenomen. Volgens NEN 9997-1 art. 7.6.2.3(d) mag die wel tellen, begrensd op de puntweerstand met een vaste prop; dit is dus een ondergrens.", { ring: mm2(o.ringMm2) }));
    if (o.plug && input.diameterMm > 500) warnings.push(msg("warnings.openTubeLarge", "Buis groter dan 500 mm: zonder voorzieningen voor propvorming is de puntweerstand begrensd op de kleinste van de binnenwrijving tegen de prop en de puntweerstand over de volle doorsnede (NEN 9997-1 art. 7.6.2.1(13)). Onderbouw η daarop, of reken zonder prop."));
    warnings.push(msg("warnings.openTubeCoarse", "Open buis in grof zand (d50 ≥ 600 μm) of grind (d50 ≥ 2 mm): de conusweerstand voor de schachtwrijving moet vóór het afsnuiten worden verlaagd tot 80 % (zand) of 70 % (grind); bij intrillen 70 % of 50 % (NEN 9997-1 art. 7.6.2.3(i)). Het programma past dit niet toe; controleer de korrelgrootte."));
  }
  if (base.qbMaxMpaRaw > 15) {
    warnings.push(msg("warnings.qbMaxCapped", "qb;max gecapt op 15 MPa (ruwe waarde {{raw}} MPa)", { raw: base.qbMaxMpaRaw.toFixed(2) }));
  }
  return {
    ok: true,
    warnings,
    negKleef,
    base,
    shaft,
    settlement,
    spring,
    summary,
    // Optionele sterktetoets van de paal; uit = het resultaat blijft zoals het was.
    ...input.strengthCheck?.enabled ? { strength: strengthCheck(input, pileType, negKleef.fnkD) } : {}
  };
}
var STEEL_TUBE_OD = [168.3, 193.7, 219.1, 244.5, 273, 323.9, 355.6, 406.4, 457, 508, 559, 610];
var CASING_OD = STEEL_TUBE_OD.filter((d) => d > 300);
var PREFAB_SQUARE = [180, 220, 250, 290, 320, 350, 400, 450];
var TIMBER_HEAD = [160, 180, 200, 220, 240, 260];
var TIMBER_TOE_MM = 150;
var DEFAULT_SIZES = {
  "concrete-prefab-prestressed-driven": PREFAB_SQUARE,
  "timber-uniform": TIMBER_HEAD,
  "steel-pipe-driven-closed": STEEL_TUBE_OD,
  "steel-pipe-driven-closed-2017": STEEL_TUBE_OD,
  "steel-pipe-driven-open": STEEL_TUBE_OD,
  "steel-screw-permanent-casing": STEEL_TUBE_OD,
  // In de grond gevormd met een stalen mantelbuis: de buisreeks vanaf Ø323,9.
  "concrete-driven-casing-hammered": CASING_OD,
  "concrete-driven-casing-vibrated": CASING_OD,
  "concrete-screw-displacement": CASING_OD,
  "concrete-screw-soil-displacing": CASING_OD
};
export {
  DEFAULT_SIZES,
  PILE_TYPE_CATALOG,
  SOIL_DEFAULTS,
  TIMBER_TOE_MM,
  computePile,
  getPileType
};
