/**
 * De paalkern in de app (`@kern … = pile_options`, rekenen/paalOpties.ts), zonder scherm:
 *   1. elke maat op elk puntniveau in het zand, met een draagvermogen dat met de maat en de diepte klopt;
 *   2. zeven paaltypes, ook de HSP-paal als getrilde mantelbuis;
 *   3. negatieve kleef maakt het draagvermogen kleiner;
 *   4. zonder zand of met een onbekend paaltype: geen paal, met de reden;
 *   5. sonderingen uit een berekening waarvan de grondopbouw boven het zand stopt: de niveaus uit haar tabel.
 *
 * Draaien:  node scripts/check-paalkern.mjs
 */
import { grondprofiel, paalOpties, sonderingUitLagen } from "../packages/desktop/src/rekenen/paalOpties.ts";
let fouten = 0, getest = 0;
const meld = (ok, wat, detail = "") => { getest++; if (!ok) fouten++; console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : ` -> ${detail}`}`); };
const layers = { topNap: [0, -3, -9, -14], bottomNap: [-3, -9, -14, -22], soil: [1, 2, 3, 1], qc: [6, 0.8, 0.4, 16] };
const basis = { headNap: -0.3, waterNap: -1.5, layers, negativeFriction: 1 };
const reken = (extra) => paalOpties({ ...basis, ...extra });

const prefab = reken({ pileTypeId: "concrete-prefab-prestressed-driven", sizesMm: [220, 290, 400] });
meld(prefab.count === prefab.options.length && prefab.count > 10, "prefab: veel combinaties van maat en puntniveau", String(prefab.count));
meld(prefab.options.every((o) => o.toeNap < -14 && o.toeNap >= -22), "elke punt staat in het zandpakket onderin");
meld(prefab.options.every((o) => Math.abs(o.lengthM - (o.headNap - o.toeNap)) < 1e-6), "de lengte is kop min punt");
const op = (r, maat, z) => r.options.find((o) => o.sizeMm === maat && Math.abs(o.toeNap - z) < 1e-6);
const z = prefab.options.filter((o) => o.sizeMm === 220).map((o) => o.toeNap).find((n) => op(prefab, 290, n) && op(prefab, 400, n));
meld(z !== undefined && op(prefab, 220, z).rcNetD < op(prefab, 290, z).rcNetD && op(prefab, 290, z).rcNetD < op(prefab, 400, z).rcNetD, "op hetzelfde niveau draagt een dikkere paal meer");
const p290 = prefab.options.filter((o) => o.sizeMm === 290).sort((a, b) => b.toeNap - a.toeNap);
meld(p290.every((o, i) => i === 0 || o.rcNetD > p290[i - 1].rcNetD), "een paal die dieper staat, draagt meer; anders doet hij niet mee");

const zonder = reken({ pileTypeId: "concrete-prefab-prestressed-driven", sizesMm: [290], negativeFriction: 0 });
const n = p290.map((o) => op(zonder, 290, o.toeNap)).find(Boolean);
meld(n && n.fnkD === 0 && n.rcNetD > op(prefab, 290, n.toeNap).rcNetD, "zonder negatieve kleef blijft er meer over");

for (const [id, maat] of [["concrete-driven-casing-vibrated", 180], ["concrete-screw-displacement", 400], ["concrete-auger", 400], ["steel-pipe-driven-closed-2017", 273], ["timber-uniform", 200]]) {
  const r = reken({ pileTypeId: id, sizesMm: [maat], wallThicknessMm: 8, timberClass: "C24", headSizeMm: 280, negativeFriction: 0 });
  meld(r.count > 0 && r.options.every((o) => o.rcNetD > 0), `${id} Ø${maat}: rekent`, r.message);
}
const klei = reken({ pileTypeId: "concrete-prefab-prestressed-driven", sizesMm: [290], layers: { topNap: [0], bottomNap: [-20], soil: [2], qc: [0.8] } });
meld(klei.count === 0 && klei.message.length > 5, "alleen klei: geen paal, met de reden", JSON.stringify(klei).slice(0, 150));
const onbekend = (() => { try { return reken({ pileTypeId: "bestaat-niet", sizesMm: [290] }); } catch (e) { return { count: 0, message: String(e.message) }; } })();
meld(onbekend.count === 0 && !!onbekend.message, "een onbekend paaltype: geen paal, met de reden", JSON.stringify(onbekend).slice(0, 150));

// Een berekening uit Geotechniek Studio: het profiel houdt op bij de klei, de sondering gaat dieper.
{
  const lagen = layers.topNap.map((topNap, i) => ({ topNap, bottomNap: layers.bottomNap[i], soil: layers.soil[i], qc: layers.qc[i] }));
  const type = "concrete-prefab-prestressed-driven";
  const uitStudio = (capacityTable) => paalOpties({ pileTypeId: type, sizesMm: [290], negativeFriction: 1 }, {
    naam: "proef", sonderingen: [sonderingUitLagen(lagen, "S1")],
    basis: { pileTopNap: -0.3, waterNap: -1.5, excavationNap: -0.3, gammaM: 1.2, gammaFnk: 1, ksMinFactor: 0.25, negKleefBottomNap: -14, posKleefTopNap: -14, soilProfile: grondprofiel(lagen.slice(0, 3), -1.5), ...(capacityTable ? { capacityTable } : {}) },
  });
  const met = uitStudio({ cptIds: ["S1"], toeNaps: [-16, -18, -21.5] });
  meld(met.options.length > 0 && met.options.every((o) => o.rcNetD > 0 && [-16, -18].includes(o.toeNap)), "de niveaus uit de draagvermogentabel, zonder het niveau dat te dicht op het einde van de sondering ligt", JSON.stringify(met.options.map((o) => o.toeNap)) + met.message);
  meld(uitStudio(null).count === 0, "zonder tabel en zonder zand in het profiel: geen paal, met de reden");
}

console.log(`\nPaalkern: ${getest} controles, ${fouten} fout(en).`);
process.exit(fouten ? 1 : 0);
