/**
 * Tools voor het energieblad (BENG volgens NTA 8800, maandmethode): een blad maken, het
 * model lezen, het model geheel of deels zetten, berekenen met de BENG-uitkomst, en
 * rekenzones voorstellen uit een oppervlakteberekening van hetzelfde project. De rekenkern
 * is het werkruimtepakket `@openaec/energie`; het model gaat bij het zetten door dezelfde
 * lezer als een bestand, zodat ontbrekende velden hun standaard krijgen.
 */
import { BUILDING_FUNCTIONS, type BuildingFunction, type IProject } from "@openaec/energie";
import type { McpContext, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import { isOppervlakteBlad } from "../../store/oppervlakteBlad.ts";
import { berekenEnergie, energieLabel, energieModelUit, isEnergieBlad, leegEnergieModel, pasZonesToe, zonesUitOppervlakte } from "../../store/energieBlad.ts";
import { LEZEN, NIEUW, WIJZIGEN, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

function omgeving(ctx: McpContext): McpRequirements | McpToolResultaat {
  return ctx.omgeving.requirements ?? fout("NOT_AVAILABLE", "Energy sheets are not available in this environment.");
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

function blad(ctx: McpContext, id: unknown): { id: string; model: IProject; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of an energy sheet (see requirements_context or sheets_list).");
  const b = zoekBlad(ctx.omgeving.stand(), id);
  if (!b) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isEnergieBlad(b) || !b.energie) return fout("VALIDATION", `Sheet "${b.naam}" is not an energy sheet.`);
  return { id, model: b.energie, naam: b.naam };
}

const rond = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

/** BENG 1, 2 en 3 met grenswaarde en oordeel, TOjuli en het label; null als het model niet te berekenen is. */
export function bengSamenvatting(model: IProject) {
  const u = berekenEnergie(model);
  if (!u) return null;
  const label = energieLabel(model, u);
  return {
    applicable: u.bengApplicable,
    beng1: { value: rond(u.beng1, 1), limit: rond(u.beng1Limit, 1), unit: "kWh/m2.yr", pass: u.beng1Pass },
    beng2: { value: rond(u.beng2, 1), limit: rond(u.beng2Limit, 1), unit: "kWh/m2.yr", pass: u.beng2Pass },
    beng3: { value: rond(u.beng3, 1), limit: rond(u.beng3Limit, 1), unit: "%", pass: u.beng3Pass },
    pass: u.beng1Pass && u.beng2Pass && u.beng3Pass,
    toJuli: { value: u.toJuli.value, limit: u.toJuli.limit, applicable: u.toJuli.applicable, pass: u.toJuli.pass },
    energyLabel: label?.label ?? null,
    usableAreaM2: rond(u.totalFloorArea),
    formFactor: rond(u.formFactor, 3),
  };
}

/** De volledige uitkomst: samenvatting, energieverdeling en maandwaarden. */
function uitkomstVan(model: IProject) {
  const u = berekenEnergie(model);
  if (!u) return null;
  const b = u.breakdown;
  return {
    ...bengSamenvatting(model),
    breakdownKWh: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === "number" ? rond(v, 1) : v])),
    toJuliPerOrientation: u.toJuli.perOrientation,
    monthlyKWh: u.monthly.map((m, i) => ({
      month: i + 1,
      heatingDemand: rond(m.heatingDemand, 1),
      coolingDemand: rond(m.coolingDemand, 1),
      transmissionLoss: rond(m.transmissionLoss, 1),
      ventilationLoss: rond(m.ventilationLoss, 1),
      infiltrationLoss: rond(m.infiltrationLoss, 1),
      solarGain: rond(m.solarGain, 1),
      internalGain: rond(m.internalGain, 1),
      pvProduction: rond(u.monthlyPVProduction[i] ?? 0, 1),
    })),
  };
}

const LIJSTEN = ["zones", "constructions", "heatingSystems", "ventilationSystems", "coolingSystems", "hotWaterSystems", "solarPV", "solarThermal"] as const;
const TEKSTEN = ["name", "description", "address", "city"] as const;

/** Een model uit de argumenten: het bestaande, met wat er is meegegeven erover. */
function samengesteld(basis: IProject, args: Record<string, unknown>): IProject | McpToolResultaat {
  const uit: Record<string, unknown> = { ...basis };
  for (const veld of TEKSTEN) if (typeof args[veld] === "string") uit[veld] = args[veld];
  if (args.buildingFunction !== undefined) {
    if (!BUILDING_FUNCTIONS.includes(args.buildingFunction as BuildingFunction)) return fout("VALIDATION", `buildingFunction must be one of ${BUILDING_FUNCTIONS.join(", ")}.`);
    uit.buildingFunction = args.buildingFunction;
  }
  for (const veld of LIJSTEN) {
    if (args[veld] === undefined) continue;
    if (!Array.isArray(args[veld])) return fout("VALIDATION", `${veld} must be an array.`);
    uit[veld] = args[veld];
  }
  try {
    return energieModelUit(uit);
  } catch (e) {
    return fout("VALIDATION", melding(e));
  }
}

const LIJST = { type: "array", items: { type: "object" } };
const MODEL_VELDEN = {
  name: { type: "string" },
  description: { type: "string" },
  buildingFunction: { type: "string", enum: [...BUILDING_FUNCTIONS] },
  address: { type: "string" },
  city: { type: "string" },
  zones: { ...LIJST, description: "Zones with floorArea (A_g, m2), volume (m3), height (m), surfaces (each with type wall/roof/floor/internal, area, orientation, constructionId, windows), thermalBridges and airTightness {qv10}." },
  constructions: { ...LIJST, description: "Constructions with id, name, layers, rcValue and uValue." },
  heatingSystems: LIJST,
  ventilationSystems: LIJST,
  coolingSystems: LIJST,
  hotWaterSystems: LIJST,
  solarPV: LIJST,
  solarThermal: LIJST,
};

export const ENERGIETOOLS: McpToolDef[] = [
  {
    name: "energy_create",
    kind: "mutate",
    description:
      "Add an energy sheet: the BENG calculation under NTA 8800 (monthly method) with BENG 1, 2 and 3, TOjuli and the energy label. Optionally pass a whole model (the same fields as energy_set, or the JSON of an energy model file). Returns the sheet id and the BENG result if the model can be calculated.",
    inputSchema: objectSchema({ sheetName: { type: "string" }, ...MODEL_VELDEN }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/energy" }],
    handler: async (args, ctx) => {
      const r = omgeving(ctx);
      if (isFout(r)) return r;
      const model = samengesteld(leegEnergieModel(typeof args.name === "string" ? args.name : ""), args);
      if (isFout(model)) return model;
      const naam = typeof args.sheetName === "string" && args.sheetName ? args.sheetName : undefined;
      const id = r.voegEnergieToe(naam, model);
      return ok({ id, zones: model.zones.length, beng: bengSamenvatting(model) });
    },
  },
  {
    name: "energy_read",
    kind: "read",
    description: "An energy sheet: the whole model (zones, surfaces, windows, thermal bridges, constructions, installations, renewables) and the BENG summary.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/energy/{id}" }],
    handler: async (args, ctx) => {
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      return ok({ id: b.id, name: b.naam, model: b.model, beng: bengSamenvatting(b.model) });
    },
  },
  {
    name: "energy_set",
    kind: "mutate",
    description:
      "Set the model of an energy sheet, wholly or in part: the project fields you pass (name, description, buildingFunction, address, city) change, and every list you pass (zones, constructions, heatingSystems, ventilationSystems, coolingSystems, hotWaterSystems, solarPV, solarThermal) replaces that list. Read the model first with energy_read and send back a list with your change. Missing fields get their defaults. Returns the new BENG summary.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, ...MODEL_VELDEN }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/energy/{id}" }],
    handler: async (args, ctx) => {
      const r = omgeving(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const model = samengesteld(b.model, args);
      if (isFout(model)) return model;
      r.zetEnergie(b.id, model);
      return ok({ id: b.id, zones: model.zones.length, beng: bengSamenvatting(model) });
    },
  },
  {
    name: "energy_calculate",
    kind: "read",
    description:
      "Calculate an energy sheet: BENG 1 (energy demand, kWh/m2.yr), BENG 2 (primary fossil energy, kWh/m2.yr) and BENG 3 (renewable share, %) with their limits and verdicts, TOjuli (overheating risk, K) with its limit and whether it applies, the energy label, the energy breakdown and the monthly values. applicable false: the use has no BENG requirement. null when the model cannot be calculated yet.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "POST", path: "/requirements/energy/{id}/calculate" }],
    handler: async (args, ctx) => {
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const u = uitkomstVan(b.model);
      if (!u) return fout("VALIDATION", "The model cannot be calculated yet: add zones with surfaces and installations.");
      return ok({ id: b.id, name: b.naam, ...u });
    },
  },
  {
    name: "energy_zones_from_areas",
    kind: "mutate",
    description:
      "Propose calculation zones from an area calculation of the same project (areasSheet, default the first): one zone per unit (object) and use function, with the usable floor area and the volume (area x height). Spaces without a height use defaultHeightM (default 2.6; say so to the user). New zones are added; an existing zone with the same name is only updated (area, volume, height) when its name is in update. Surfaces, windows and other input are never touched. dryRun: only return the proposal.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      areasSheet: { type: "string" },
      defaultHeightM: { type: "number", minimum: 0.5, maximum: 20 },
      update: { type: "array", items: { type: "string" } },
      dryRun: { type: "boolean" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/energy/{id}/zones-from-areas" }],
    handler: async (args, ctx) => {
      const r = omgeving(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      const bladen = stand.exemplaren.filter((e) => isOppervlakteBlad(e) && e.oppervlakte);
      const opp = typeof args.areasSheet === "string" && args.areasSheet ? bladen.find((e) => e.id === args.areasSheet) : bladen[0];
      if (!opp?.oppervlakte) return fout(typeof args.areasSheet === "string" ? "NOT_FOUND" : "VALIDATION", typeof args.areasSheet === "string" ? `Sheet "${args.areasSheet}" is not an area calculation.` : "The project has no area calculation.");
      let go: Map<string, number> | undefined;
      try {
        await r.laad();
        go = new Map(r.kern.oppervlakteBereken(opp.oppervlakte, { oppervlakte: r.normpakket("oppervlakte"), bbl: r.normpakket("bbl") }).ruimten.map((x) => [x.id, x.goM2]));
      } catch {
        go = undefined;
      }
      const hoogte = typeof args.defaultHeightM === "number" ? args.defaultHeightM : undefined;
      const voorstel = zonesUitOppervlakte(opp.oppervlakte, b.model, { go, standaardHoogteM: hoogte });
      const waarschuwingen = voorstel.zonderHoogte > 0 ? [`${voorstel.zonderHoogte} spaces have no height; they were taken as ${voorstel.standaardHoogteM} m. Ask the user for the real height or confirm the default.`] : [];
      const voorstellen = voorstel.voorstellen.map((v) => ({ name: v.naam, unit: v.object, function: v.functie, floorAreaM2: v.floorArea, volumeM3: v.volume, heightM: v.height, spaces: v.ruimten, spacesWithoutHeight: v.zonderHoogte, existingZone: v.bestaand }));
      if (args.dryRun === true) return ok({ areasSheet: opp.id, proposal: voorstellen, warnings: waarschuwingen });
      const bijwerken = Array.isArray(args.update) ? args.update.filter((x): x is string => typeof x === "string") : [];
      const uit = pasZonesToe(b.model, voorstel.voorstellen, bijwerken);
      if (uit.project !== b.model) r.zetEnergie(b.id, uit.project);
      return ok({ areasSheet: opp.id, added: uit.toegevoegd, updated: uit.bijgewerkt, unchanged: uit.ongemoeid, proposal: voorstellen, warnings: waarschuwingen, beng: bengSamenvatting(uit.project) });
    },
  },
];
