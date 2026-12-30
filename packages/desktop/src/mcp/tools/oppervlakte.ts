/**
 * Tools voor de oppervlakteberekening: ruimten uit het model overnemen, indelen naar
 * categorie, functie en verblijfsobject, en de totalen (BVO, GO, NVO, VVO) lezen. De
 * regels staan in de Rust-kern; wat de assistent zet, blijft staan als eigen invoer.
 */
import type { McpContext, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { OppervlakteDocument, PlanStatus, Ruimte, RuimteCategorie } from "../../requirements/typen.ts";
import { CATEGORIEEN, isOppervlakteBlad } from "../../store/oppervlakteBlad.ts";
import { LEZEN, NIEUW, WIJZIGEN, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "Area calculations are not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

function blad(ctx: McpContext, id: unknown): { id: string; doc: OppervlakteDocument; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of an area calculation sheet (see requirements_context or sheets_list).");
  const b = zoekBlad(ctx.omgeving.stand(), id);
  if (!b) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isOppervlakteBlad(b) || !b.oppervlakte) return fout("VALIDATION", `Sheet "${b.naam}" is not an area calculation.`);
  return { id, doc: b.oppervlakte, naam: b.naam };
}

function samenvatting(r: McpRequirements, doc: OppervlakteDocument) {
  const u = r.kern.oppervlakteBereken(doc, { oppervlakte: r.normpakket("oppervlakte"), bbl: r.normpakket("bbl") });
  return { total: u.totaal, perStorey: u.perBouwlaag, perFunction: u.perFunctie, perUnit: u.perObject, warnings: u.meldingen, source: u.bron };
}

export const OPPERVLAKTETOOLS: McpToolDef[] = [
  {
    name: "areas_create",
    kind: "mutate",
    description:
      "Add an area calculation sheet and fill it with the spaces (IfcSpace) of the project's IFC model, with a proposed category (verblijf, functioneel, verkeer, technisch, gemeenschappelijk, buitenruimte, externe_berging, schacht, liftschacht, vide) and function per space, and the gross floor area per storey from the floor slabs. Returns the totals (gross floor area BVO, usable floor area GO, NVO, VVO per storey, function and unit) and warnings.",
    inputSchema: objectSchema({ name: { type: "string" } }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/areas" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const id = r.voegOppervlakteToe(typeof args.name === "string" && args.name ? args.name : undefined);
      const leeg: OppervlakteDocument = { ruimten: [], bouwlagen: [], status: "concept", revisies: [] };
      const doc = r.ruimten().length ? r.kern.oppervlakteImporteer(leeg, r.ruimten(), r.vloeren(), r.model().feiten?.bouwlagen_lijst ?? []) : leeg;
      r.zetOppervlakte(id, doc);
      return ok({ id, spaces: doc.ruimten.length, fromModel: r.ruimten().length > 0, ...samenvatting(r, doc) });
    },
  },
  {
    name: "areas_read",
    kind: "read",
    description: "An area calculation: every space (id, name, storey, category, function, unit, area, part lower than 1.5 m, source, what counts for GO and why not) and the totals per storey, function and unit, with warnings and the indicative building-code checks.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/areas/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const u = r.kern.oppervlakteBereken(b.doc, { oppervlakte: r.normpakket("oppervlakte"), bbl: r.normpakket("bbl") });
      const per = new Map(u.ruimten.map((x) => [x.id, x]));
      return ok({
        id: b.id,
        name: b.naam,
        status: b.doc.status,
        storeys: b.doc.bouwlagen,
        spaces: b.doc.ruimten.map(({ vlak: _vlak, ...x }) => ({ ...x, goM2: per.get(x.id)?.goM2 ?? 0, excludedBecause: per.get(x.id)?.uitgesloten ?? null })),
        ...samenvatting(r, b.doc),
      });
    },
  },
  {
    name: "areas_import",
    kind: "mutate",
    description: "Update an area calculation from the current IFC model: new spaces are added with a proposal, measured values are refreshed, spaces no longer in the model are marked; everything the user set stays.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/areas/{id}/import" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      if (r.ruimten().length === 0) return fout("VALIDATION", "The project has no IFC model with spaces (IfcSpace). Ask the user to load one under Model and site.");
      const doc = r.kern.oppervlakteImporteer(b.doc, r.ruimten(), r.vloeren(), r.model().feiten?.bouwlagen_lijst ?? []);
      r.zetOppervlakte(b.id, doc);
      return ok({ spaces: doc.ruimten.length, ...samenvatting(r, doc) });
    },
  },
  {
    name: "areas_space_set",
    kind: "mutate",
    description:
      "Change a space (by space id) or add one (without space id): name, storey, category, function (e.g. woonfunctie, kantoorfunctie), unit (verblijfsobject), areaM2, lowM2 (part with clear height under 1.5 m). Changed fields are kept on later imports. Returns the new totals.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1, description: "Area calculation sheet id." },
      space: { type: "string", description: "Space id; omit to add a space." },
      name: { type: "string" },
      storey: { type: "string" },
      category: { type: "string", enum: [...CATEGORIEEN] },
      function: { type: "string" },
      unit: { type: "string" },
      areaM2: { type: "number", minimum: 0 },
      lowM2: { type: "number", minimum: 0 },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/areas/{id}/spaces" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const velden: [string, keyof Ruimte][] = [["name", "naam"], ["storey", "bouwlaag"], ["category", "categorie"], ["function", "functie"], ["unit", "object"], ["areaM2", "oppervlakteM2"], ["lowM2", "laagM2"]];
      const wijziging: Partial<Ruimte> = {};
      const eigen: string[] = [];
      for (const [arg, veld] of velden) {
        if (args[arg] === undefined) continue;
        (wijziging as Record<string, unknown>)[veld] = args[arg];
        eigen.push(veld);
      }
      let ruimten: Ruimte[];
      let spaceId: string;
      if (typeof args.space === "string" && args.space) {
        const bestaand = b.doc.ruimten.find((x) => x.id === args.space);
        if (!bestaand) return fout("NOT_FOUND", `No space "${args.space}" in this calculation.`);
        spaceId = bestaand.id;
        ruimten = b.doc.ruimten.map((x) => (x.id === spaceId ? { ...x, ...wijziging, eigen: [...new Set([...x.eigen, ...eigen])] } : x));
      } else {
        spaceId = `r-eigen-${Date.now().toString(36)}`;
        const voorstel = r.kern.ruimteVoorstel(String(args.name ?? ""));
        ruimten = [...b.doc.ruimten, {
          id: spaceId, naam: "Ruimte", bouwlaag: b.doc.bouwlagen[0]?.naam ?? "", functie: voorstel.functie, object: "", categorie: voorstel.categorie as RuimteCategorie,
          oppervlakteM2: 0, laagM2: 0, bron: "handmatig", eigen: [], ...wijziging,
        }];
      }
      const doc = { ...b.doc, ruimten };
      r.zetOppervlakte(b.id, doc);
      return ok({ space: spaceId, ...samenvatting(r, doc) });
    },
  },
  {
    name: "areas_storey_set",
    kind: "mutate",
    description: "Set the gross floor area (BVO, m²) of a storey by hand, or pass null to use the floor slabs of the model again.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, storey: { type: "string" }, grossM2: { type: ["number", "null"] } }, ["id", "storey", "grossM2"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/areas/{id}/storeys" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const naam = String(args.storey);
      const bvo = typeof args.grossM2 === "number" ? args.grossM2 : null;
      const bestaat = b.doc.bouwlagen.some((x) => x.naam === naam);
      const bouwlagen = bestaat
        ? b.doc.bouwlagen.map((x) => (x.naam === naam ? { ...x, bvoM2: bvo, bvoBron: bvo === null ? ("geen" as const) : ("handmatig" as const) } : x))
        : [...b.doc.bouwlagen, { naam, peil: null, bvoM2: bvo, bvoBron: "handmatig" as const }];
      const doc = { ...b.doc, bouwlagen };
      r.zetOppervlakte(b.id, doc);
      return ok({ ...samenvatting(r, doc) });
    },
  },
  {
    name: "areas_status_set",
    kind: "mutate",
    description: "Set the status of an area calculation. Definitief and ingediend are refused while spaces have no category or area, or a storey with spaces has no gross floor area; only set them when the user asks.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, status: { type: "string", enum: ["concept", "ter_beoordeling", "definitief", "ingediend"] } }, ["id", "status"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/areas/{id}/status" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      try {
        const doc = r.kern.oppervlakteZetStatus(b.doc, args.status as PlanStatus, r.normpakket("oppervlakte"));
        r.zetOppervlakte(b.id, doc);
        return ok({ status: doc.status });
      } catch (e) {
        return fout("CONFLICT", melding(e));
      }
    },
  },
];
