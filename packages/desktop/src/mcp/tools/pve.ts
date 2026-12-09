/**
 * Tools voor het programma van eisen: een programma uit een sjabloon maken, eisen per
 * ruimtesoort en algemene eisen zetten, en de toetsing aan de ruimten van de
 * oppervlakteberekening lezen. De regels staan in de Rust-kern; wat de assistent zet,
 * krijgt herkomst `ai` en status `voorstel` tot de gebruiker het controleert.
 */
import type { McpContext, McpProjectStand, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { Bereik, Oordeel, PlanStatus, PveDocument, PveEis, PveToets, RuimteCategorie, RuimteEis, Toetsmoment } from "../../requirements/typen.ts";
import { CATEGORIEEN, isOppervlakteBlad } from "../../store/oppervlakteBlad.ts";
import { OORDELEN, TOETSMOMENTEN, isPveBlad, leegPve, nieuweEis, nieuweRuimteEis } from "../../store/pveBlad.ts";
import { LEZEN, NIEUW, WEG, WIJZIGEN, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "Design briefs are not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

function blad(ctx: McpContext, id: unknown): { id: string; doc: PveDocument; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of a design brief sheet (see requirements_context or sheets_list).");
  const b = zoekBlad(ctx.omgeving.stand(), id);
  if (!b) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isPveBlad(b) || !b.pve) return fout("VALIDATION", `Sheet "${b.naam}" is not a design brief.`);
  return { id, doc: b.pve, naam: b.naam };
}

/** De toetsing van een programma aan zijn oppervlakteberekening (de gekozen, of de eerste). */
export function toetsVan(r: McpRequirements, stand: McpProjectStand, doc: PveDocument): PveToets {
  const bladen = stand.exemplaren.filter((e) => isOppervlakteBlad(e));
  const opp = (doc.oppervlakte ? bladen.find((e) => e.id === doc.oppervlakte) : undefined) ?? bladen[0];
  return r.kern.pveToets(doc, opp?.oppervlakte ?? null);
}

function samenvatting(t: PveToets) {
  return {
    checkedAgainstSpaces: t.ontwerp ? t.ruimten : 0,
    count: t.telling,
    generalCount: t.tellingAlgemeen,
    requirements: t.eisen.map((e) => ({ id: e.id, name: e.naam, verdict: e.oordeel, spaces: e.aantal, totalM2: e.totaalM2 })),
    unassignedSpaces: t.nietIngedeeld,
    warnings: t.meldingen,
  };
}

const BEREIK = {
  type: "object",
  properties: { min: { type: ["number", "null"], minimum: 0 }, max: { type: ["number", "null"], minimum: 0 } },
  additionalProperties: false,
};

function bereik(x: unknown): Bereik | undefined {
  if (!x || typeof x !== "object") return undefined;
  const b = x as { min?: unknown; max?: unknown };
  const uit: Bereik = {};
  if (typeof b.min === "number") uit.min = b.min;
  if (typeof b.max === "number") uit.max = b.max;
  return uit;
}

export const PVETOOLS: McpToolDef[] = [
  {
    name: "program_templates",
    kind: "read",
    description:
      "The built-in design brief templates (grondgebonden woning, appartement, kantoor) with their space types and general requirements. Their numbers are example values, not code values: adjust them to the client's brief. Pass id to get one template in full.",
    inputSchema: objectSchema({ id: { type: "string" } }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/program-templates" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      if (typeof args.id === "string" && args.id) {
        try {
          return ok({ template: r.kern.pveSjabloon(args.id) });
        } catch (e) {
          return fout("NOT_FOUND", melding(e));
        }
      }
      return ok({ templates: r.kern.pveSjablonen() });
    },
  },
  {
    name: "program_create",
    kind: "mutate",
    description:
      "Add a design brief (programma van eisen) sheet, empty or composed from a template (see program_templates). Requirements from a template start as proposals. Returns the sheet id and the check against the spaces of the project's area calculation.",
    inputSchema: objectSchema({ name: { type: "string" }, template: { type: "string" } }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/programs" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      let doc = leegPve();
      if (typeof args.template === "string" && args.template) {
        try {
          doc = r.kern.pveSamenstellen(args.template);
        } catch (e) {
          return fout("VALIDATION", melding(e));
        }
      }
      const id = r.voegPveToe(typeof args.name === "string" && args.name ? args.name : undefined, doc);
      return ok({ id, ...samenvatting(toetsVan(r, ctx.omgeving.stand(), doc)) });
    },
  },
  {
    name: "program_read",
    kind: "read",
    description:
      "A design brief: every space type (id, name, description, recognition by keywords/category/function, linked spaces, count, area per space, total area, minimum clear height, quality requirements, status, origin), the general requirements, and the check against the spaces of the area calculation per part (verdict voldoet / voldoet_niet / niet_te_bepalen) with the matched spaces and the spaces that belong to no requirement.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/programs/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const t = toetsVan(r, ctx.omgeving.stand(), b.doc);
      return ok({
        id: b.id,
        name: b.naam,
        status: b.doc.status,
        template: b.doc.sjabloon ?? null,
        areasSheet: b.doc.oppervlakte ?? null,
        marginPct: b.doc.margePct,
        ...samenvatting(t),
        requirements: b.doc.eisen,
        general: b.doc.algemeen,
        check: t.eisen,
        // Per ruimte het oordeel over oppervlakte en hoogte, met de GlobalId in het model (zoals de 3D-weergave kleurt).
        perSpace: t.perRuimte,
      });
    },
  },
  {
    name: "program_requirement_set",
    kind: "mutate",
    description:
      "Change a space type (by requirement id) or add one (without requirement id). keywords are matched against space names; category and function narrow the match; spaces links space ids from the area calculation explicitly (overrides recognition). count, areaM2 (per space) and totalM2 are {min, max}; pass null for a bound to remove it. The requirement becomes a proposal (origin ai) until the user checks it. Returns the new check.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1, description: "Design brief sheet id." },
      requirement: { type: "string", description: "Requirement id; omit to add a space type." },
      name: { type: "string" },
      description: { type: "string" },
      keywords: { type: "array", items: { type: "string" } },
      category: { type: ["string", "null"], enum: [...CATEGORIEEN.filter((c) => c !== "onbekend"), null] },
      function: { type: "string", description: "Part of the use function, e.g. woonfunctie or kantoor." },
      spaces: { type: "array", items: { type: "string" }, description: "Space ids from the area calculation." },
      count: BEREIK,
      areaM2: BEREIK,
      totalM2: BEREIK,
      minHeightM: { type: ["number", "null"], minimum: 0 },
      remark: { type: "string" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/programs/{id}/requirements" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const bestaand = typeof args.requirement === "string" && args.requirement ? b.doc.eisen.find((e) => e.id === args.requirement) : undefined;
      if (typeof args.requirement === "string" && args.requirement && !bestaand) return fout("NOT_FOUND", `No requirement "${args.requirement}" in this design brief.`);
      const e: RuimteEis = structuredClone(bestaand ?? nieuweRuimteEis(typeof args.name === "string" && args.name ? args.name : "Ruimtesoort"));
      if (typeof args.name === "string") e.naam = args.name;
      if (typeof args.description === "string") e.omschrijving = args.description;
      if (Array.isArray(args.keywords)) e.herkenning.woorden = args.keywords.filter((w): w is string => typeof w === "string");
      if (args.category === null) delete e.herkenning.categorie;
      else if (CATEGORIEEN.includes(args.category as RuimteCategorie)) e.herkenning.categorie = args.category as RuimteCategorie;
      if (typeof args.function === "string") e.herkenning.functie = args.function;
      if (Array.isArray(args.spaces)) e.ruimten = args.spaces.filter((s): s is string => typeof s === "string");
      const samen = (oud: Bereik, x: unknown): Bereik => {
        const nieuw = bereik(x);
        if (!nieuw) return oud;
        const y = x as { min?: unknown; max?: unknown };
        const uit: Bereik = { ...oud };
        for (const k of ["min", "max"] as const) {
          if (y[k] === null) delete uit[k];
          else if (nieuw[k] !== undefined) uit[k] = nieuw[k];
        }
        return uit;
      };
      e.aantal = samen(e.aantal, args.count);
      e.oppervlakte = samen(e.oppervlakte, args.areaM2);
      e.totaal = samen(e.totaal, args.totalM2);
      if (args.minHeightM === null) delete e.hoogteMinM;
      else if (typeof args.minHeightM === "number") e.hoogteMinM = args.minHeightM;
      if (typeof args.remark === "string") e.opmerking = args.remark;
      e.herkomst = "ai";
      e.status = "voorstel";
      const doc: PveDocument = { ...b.doc, eisen: bestaand ? b.doc.eisen.map((x) => (x.id === e.id ? e : x)) : [...b.doc.eisen, e] };
      r.zetPve(b.id, doc);
      const t = toetsVan(r, ctx.omgeving.stand(), doc);
      return ok({ requirement: e.id, check: t.eisen.find((x) => x.id === e.id), ...samenvatting(t) });
    },
  },
  {
    name: "program_quality_set",
    kind: "mutate",
    description:
      "Change or add a quality requirement of a space type (with requirement), or a general requirement of the project (without requirement). item is the id of an existing one; omit it to add. verification is when it can be checked (ontwerp, berekening, uitvoering, oplevering); assessment is the verdict once known (voldoet, voldoet_niet, niet_te_bepalen, niet_van_toepassing) with a note on how it was checked. It becomes a proposal (origin ai) until the user checks it.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      requirement: { type: "string", description: "Space type id; omit for a general requirement." },
      item: { type: "string", description: "Quality or general requirement id; omit to add one." },
      theme: { type: "string", description: "E.g. Daglicht, Binnenklimaat, Geluid, Duurzaamheid, Toegankelijkheid." },
      text: { type: "string" },
      verification: { type: "string", enum: [...TOETSMOMENTEN] },
      assessment: { type: "string", enum: [...OORDELEN] },
      note: { type: "string" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/programs/{id}/quality" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const eis = typeof args.requirement === "string" && args.requirement ? b.doc.eisen.find((e) => e.id === args.requirement) : undefined;
      if (typeof args.requirement === "string" && args.requirement && !eis) return fout("NOT_FOUND", `No requirement "${args.requirement}" in this design brief.`);
      const lijst = eis ? eis.kwaliteit : b.doc.algemeen;
      const bestaand = typeof args.item === "string" && args.item ? lijst.find((k) => k.id === args.item) : undefined;
      if (typeof args.item === "string" && args.item && !bestaand) return fout("NOT_FOUND", `No item "${args.item}" ${eis ? `in requirement "${eis.naam}"` : "among the general requirements"}.`);
      if (!bestaand && (typeof args.text !== "string" || !args.text.trim())) return fout("VALIDATION", "Pass the text of the new requirement.");
      const k: PveEis = { ...(bestaand ?? nieuweEis()) };
      if (typeof args.theme === "string") k.thema = args.theme;
      if (typeof args.text === "string") k.tekst = args.text;
      if (TOETSMOMENTEN.includes(args.verification as Toetsmoment)) k.toetsing = args.verification as Toetsmoment;
      if (OORDELEN.includes(args.assessment as Oordeel)) k.oordeel = args.assessment as Oordeel;
      if (typeof args.note === "string") k.toelichting = args.note;
      k.herkomst = "ai";
      k.status = "voorstel";
      const nieuw = bestaand ? lijst.map((x) => (x.id === k.id ? k : x)) : [...lijst, k];
      const doc: PveDocument = eis
        ? { ...b.doc, eisen: b.doc.eisen.map((e) => (e.id === eis.id ? { ...e, kwaliteit: nieuw } : e)) }
        : { ...b.doc, algemeen: nieuw };
      r.zetPve(b.id, doc);
      return ok({ item: k.id, ...samenvatting(toetsVan(r, ctx.omgeving.stand(), doc)) });
    },
  },
  {
    name: "program_remove",
    kind: "mutate",
    description: "Remove a space type (requirement), a quality requirement of a space type (requirement and item), or a general requirement (item only). Only remove what the user asked to remove.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, requirement: { type: "string" }, item: { type: "string" } }, ["id"]),
    annotations: WEG,
    rest: [{ method: "DELETE", path: "/requirements/programs/{id}/items" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const eisId = typeof args.requirement === "string" && args.requirement ? args.requirement : null;
      const item = typeof args.item === "string" && args.item ? args.item : null;
      if (!eisId && !item) return fout("VALIDATION", "Pass requirement, item, or both.");
      let doc: PveDocument;
      if (eisId) {
        const eis = b.doc.eisen.find((e) => e.id === eisId);
        if (!eis) return fout("NOT_FOUND", `No requirement "${eisId}".`);
        if (item && !eis.kwaliteit.some((k) => k.id === item)) return fout("NOT_FOUND", `No item "${item}" in requirement "${eis.naam}".`);
        doc = item
          ? { ...b.doc, eisen: b.doc.eisen.map((e) => (e.id === eisId ? { ...e, kwaliteit: e.kwaliteit.filter((k) => k.id !== item) } : e)) }
          : { ...b.doc, eisen: b.doc.eisen.filter((e) => e.id !== eisId) };
      } else {
        if (!b.doc.algemeen.some((a) => a.id === item)) return fout("NOT_FOUND", `No general requirement "${item}".`);
        doc = { ...b.doc, algemeen: b.doc.algemeen.filter((a) => a.id !== item) };
      }
      r.zetPve(b.id, doc);
      return ok({ removed: { requirement: eisId, item }, ...samenvatting(toetsVan(r, ctx.omgeving.stand(), doc)) });
    },
  },
  {
    name: "program_settings_set",
    kind: "mutate",
    description: "Choose the area calculation sheet the design brief is checked against (null: the first one in the project) and the allowed margin on areas in percent.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, areasSheet: { type: ["string", "null"] }, marginPct: { type: "number", minimum: 0, maximum: 50 } }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/programs/{id}/settings" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      const { oppervlakte: _oud, ...rest } = b.doc;
      let doc: PveDocument = { ...b.doc };
      if (args.areasSheet === null) doc = rest;
      else if (typeof args.areasSheet === "string") {
        const opp = zoekBlad(stand, args.areasSheet);
        if (!opp || !isOppervlakteBlad(opp)) return fout("VALIDATION", `Sheet "${args.areasSheet}" is not an area calculation.`);
        doc = { ...rest, oppervlakte: args.areasSheet };
      }
      if (typeof args.marginPct === "number") doc.margePct = args.marginPct;
      r.zetPve(b.id, doc);
      return ok({ areasSheet: doc.oppervlakte ?? null, marginPct: doc.margePct, ...samenvatting(toetsVan(r, stand, doc)) });
    },
  },
  {
    name: "program_status_set",
    kind: "mutate",
    description:
      "Set the status of a design brief. Definitief and ingediend mean the brief is agreed; they are refused while any part is not checked by the user or a space type has nothing to check. Only set them when the user asks.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, status: { type: "string", enum: ["concept", "ter_beoordeling", "definitief", "ingediend"] } }, ["id", "status"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/programs/{id}/status" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      try {
        const doc = r.kern.pveZetStatus(b.doc, args.status as PlanStatus);
        r.zetPve(b.id, doc);
        return ok({ status: doc.status });
      } catch (e) {
        return fout("CONFLICT", melding(e));
      }
    },
  },
];
