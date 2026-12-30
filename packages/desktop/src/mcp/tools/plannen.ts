/**
 * Tools voor plannen (BLVC, V&G, bestek), het IFC-model en de bouwplaats.
 *
 * Een AI-assistent stelt hiermee een plan samen, vult velden en teksten in, stelt de
 * open vragen aan de gebruiker en zet bouwplaatsobjecten neer. Alle regels (samenstellen,
 * vragen, statussen, de bouwplaatstoetsing) komen uit de Rust-kern. Wat de assistent
 * schrijft, krijgt herkomst `ai` en blijft een voorstel tot de gebruiker het controleert.
 */
import type { McpContext, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { BouwplaatsObject, Context, ComponentStatus, PlanComponent, PlanDocument, PlanStatus, Toepassing } from "../../requirements/typen.ts";
import { isPlanBlad } from "../../store/planBlad.ts";
import { isOppervlakteBlad } from "../../store/oppervlakteBlad.ts";
import { isPveBlad } from "../../store/pveBlad.ts";
import { isOpleverBlad } from "../../store/opleverBlad.ts";
import { isQuickscanBlad } from "../../store/quickscanBlad.ts";
import { toetsVan } from "./pve.ts";
import { isBblBlad } from "../../store/bblBlad.ts";
import { bblToetsVan } from "./bbl.ts";
import { isEnergieBlad } from "../../store/energieBlad.ts";
import { bengSamenvatting } from "./energie.ts";
import { OBJECTSOORTEN, soortVan } from "../../store/modelIfcx.ts";
import { LEZEN, NIEUW, WEG, WIJZIGEN, alsTekst, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

const BIBLIOTHEKEN = ["blvc", "vg", "bestek"];
const TOEPASSINGEN: Toepassing[] = ["ja", "nee", "onbekend"];
const STATUSSEN_AI: ComponentStatus[] = ["open", "voorstel", "concept"];
const PLANSTATUSSEN: PlanStatus[] = ["concept", "ter_beoordeling", "definitief", "ingediend"];

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "Plans and the site model are not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: McpRequirements | McpToolResultaat): x is McpToolResultaat => "ok" in x;

function context(ctx: McpContext, r: McpRequirements): Context {
  return { gegevens: ctx.omgeving.stand().gegevens, feiten: r.model().feiten ?? null };
}

function planVan(ctx: McpContext, id: unknown): { id: string; plan: PlanDocument; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of a plan sheet (see requirements_context).");
  const blad = zoekBlad(ctx.omgeving.stand(), id);
  if (!blad) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isPlanBlad(blad) || !blad.plan) return fout("VALIDATION", `Sheet "${blad.naam}" is not a plan.`);
  return { id, plan: blad.plan, naam: blad.naam };
}
const isPlanFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object);

function planSamenvatting(r: McpRequirements, ctx: McpContext, id: string, naam: string, plan: PlanDocument) {
  const c = context(ctx, r);
  const vragen = r.kern.vragen(plan, c);
  return {
    id,
    name: naam,
    library: plan.bibliotheek,
    status: plan.status,
    components: plan.componenten.length,
    applicable: plan.componenten.filter((x) => x.toepassing === "ja").length,
    undecided: plan.componenten.filter((x) => x.toepassing === "onbekend").length,
    toReview: plan.componenten.filter((x) => x.toepassing === "ja" && (x.status === "open" || x.status === "voorstel")).length,
    openQuestions: vragen.length,
  };
}

function objectUit(args: Record<string, unknown>, bestaand?: BouwplaatsObject): BouwplaatsObject | string {
  const soort = typeof args.kind === "string" ? args.kind : bestaand?.soort;
  if (!soort || !soortVan(soort)) return `Unknown site object kind. Use one of: ${OBJECTSOORTEN.map((s) => s.id).join(", ")}.`;
  const getal = (x: unknown, w: number) => (typeof x === "number" && Number.isFinite(x) ? x : w);
  const eigenschappen = { ...(bestaand?.eigenschappen ?? {}) };
  if (args.properties && typeof args.properties === "object") {
    for (const [k, w] of Object.entries(args.properties as Record<string, unknown>)) {
      if (!soortVan(soort)!.eigenschappen.some((e) => e.id === k)) return `Unknown property "${k}" for ${soort}. Known: ${soortVan(soort)!.eigenschappen.map((e) => e.id).join(", ") || "none"}.`;
      if (typeof w === "number" && Number.isFinite(w)) eigenschappen[k] = w;
    }
  }
  const punten = Array.isArray(args.points)
    ? (args.points as unknown[]).filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2 && p.every((v) => typeof v === "number" && Number.isFinite(v))).map((p) => [p[0], p[1]] as [number, number])
    : bestaand?.punten ?? [];
  return {
    id: bestaand?.id ?? `bp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    soort,
    naam: typeof args.name === "string" ? args.name : bestaand?.naam ?? soortVan(soort)!.naam,
    x: getal(args.x, bestaand?.x ?? punten[0]?.[0] ?? 0),
    y: getal(args.y, bestaand?.y ?? punten[0]?.[1] ?? 0),
    z: getal(args.z, bestaand?.z ?? 0),
    rotatie: getal(args.rotation, bestaand?.rotatie ?? 0),
    fase: typeof args.phase === "string" ? args.phase : bestaand?.fase ?? "",
    eigenschappen,
    punten,
  };
}

export const PLANTOOLS: McpToolDef[] = [
  {
    name: "requirements_context",
    kind: "read",
    description:
      "Everything a plan builds on: the project data used by plans (municipality, contractor, schedule, on_water…), the facts derived from the IFC model (height, storeys, footprint contour, basement, roof edges, floor openings, element counts per IFC class), the site layout with its check (construction safety zone from table 1 of the national construction safety guideline, crane reach, lifting areas, warnings), the available plan libraries and the plan sheets with their open questions, the area calculations, and the design briefs (programma van eisen) with their check and the available brief templates, and the handover files with their progress. " +
      "Call this first. Pass classes to also list IFC elements (GlobalId, class, storey, bounding box) of those classes, e.g. to link V&G risks to roof elements.",
    inputSchema: objectSchema({
      classes: { type: "array", items: { type: "string" }, description: "IFC classes to list elements of, e.g. [\"IfcRoof\", \"IfcSlab\"]." },
    }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const stand = ctx.omgeving.stand();
      const model = r.model();
      const analyse = r.kern.analyseer(model.bouwplaats, model.feiten, r.normpakket("bouwveiligheid"));
      const klassen = Array.isArray(args.classes) ? (args.classes as unknown[]).filter((k): k is string => typeof k === "string").map((k) => k.toLowerCase()) : [];
      const elementen = klassen.length ? r.elementen().filter((e) => klassen.includes(e.klasse.toLowerCase())).slice(0, 500) : undefined;
      return ok({
        projectName: stand.projectNaam,
        projectData: stand.gegevens,
        model: model.ifc ? { file: model.ifc.bestandsnaam, sizeBytes: model.ifc.grootte, facts: model.feiten ?? null } : null,
        site: { objects: model.bouwplaats.objecten, buildingHeightOverride: model.bouwplaats.bouwhoogteM ?? null, analysis: analyse },
        siteObjectKinds: OBJECTSOORTEN.map((s) => ({ kind: s.id, name: s.naam, shape: s.vorm, ifcClass: s.ifc_klasse, properties: s.eigenschappen })),
        libraries: r.kern.bibliotheken(),
        plans: stand.exemplaren.filter((e) => isPlanBlad(e) && e.plan).map((e) => planSamenvatting(r, ctx, e.id, e.naam, e.plan!)),
        areaCalculations: stand.exemplaren.filter((e) => isOppervlakteBlad(e) && e.oppervlakte).map((e) => ({ id: e.id, name: e.naam, spaces: e.oppervlakte!.ruimten.length, total: r.kern.oppervlakteBereken(e.oppervlakte!, { oppervlakte: r.normpakket("oppervlakte"), bbl: r.normpakket("bbl") }).totaal })),
        designBriefs: stand.exemplaren.filter((e) => isPveBlad(e) && e.pve).map((e) => ({ id: e.id, name: e.naam, status: e.pve!.status, spaceTypes: e.pve!.eisen.length, general: e.pve!.algemeen.length, check: toetsVan(r, stand, e.pve!).telling })),
        programTemplates: r.kern.pveSjablonen(),
        bblChecks: stand.exemplaren.filter((e) => isBblBlad(e) && e.bbl).map((e) => ({ id: e.id, name: e.naam, status: e.bbl!.status, spacesWithData: e.bbl!.ruimten.length, check: bblToetsVan(r, stand, e.bbl!).telling })),
        energySheets: stand.exemplaren.filter((e) => isEnergieBlad(e) && e.energie).map((e) => ({ id: e.id, name: e.naam, zones: e.energie!.zones.length, beng: bengSamenvatting(e.energie!) })),
        handoverFiles: stand.exemplaren.filter((e) => isOpleverBlad(e) && e.oplevering).map((e) => ({ id: e.id, name: e.naam, status: e.oplevering!.status, count: r.kern.opleverOverzicht(e.oplevering!).telling })),
        quickScans: stand.exemplaren.filter((e) => isQuickscanBlad(e) && e.quickscan).map((e) => ({ id: e.id, name: e.naam, theme: e.quickscan!.thema, status: e.quickscan!.status, fetched: e.quickscan!.opgehaald || null, conclusion: r.kern.quickscanToets(e.quickscan!, { gegevens: Object.fromEntries(Object.entries(stand.gegevens).filter((x): x is [string, string] => typeof x[1] === "string")), feiten: model.feiten ?? null }).conclusie })),
        modelSpaces: r.ruimten().length,
        ...(elementen ? { elements: elementen } : {}),
      });
    },
  },
  {
    name: "requirements_project_set",
    kind: "mutate",
    description:
      "Set several project data fields at once, e.g. after looking the project up in ERPNext: values {municipality fields by their names, e.g. gemeente, aannemer, start_bouw, op_water ('ja'/'nee')}. " +
      "Or pass erpnextProject: the raw ERPNext Project document ({data:{…}} or the document itself); the app maps it to project data (project_naam, project_nummer, opdrachtgever, start_bouw, einde_bouw, bouwkosten, erpnext_project).",
    inputSchema: objectSchema({
      values: { type: "object", additionalProperties: { type: ["string", "number"] }, description: "Project data {name: value}." },
      erpnextProject: { type: "object", description: "An ERPNext Project document." },
    }),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/project" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const g: Record<string, string> = {};
      if (args.erpnextProject && typeof args.erpnextProject === "object") Object.assign(g, r.kern.erpnext(args.erpnextProject));
      if (args.values && typeof args.values === "object") {
        for (const [k, w] of Object.entries(args.values as Record<string, unknown>)) {
          const t = alsTekst(w);
          if (t === null) return fout("VALIDATION", `Value of ${k} must be a string or a number.`);
          g[k] = t;
        }
      }
      if (!Object.keys(g).length) return fout("VALIDATION", "Pass values or erpnextProject.");
      r.zetGegevens(g);
      return ok({ set: g });
    },
  },
  {
    name: "site_object_set",
    kind: "mutate",
    description:
      "Add a site object, or change one when id is given: kind (torenkraan, mobiele-kraan, kraanschip, hekwerk, keet, laadplaats, route, opslag, …; see siteObjectKinds), name, x/y in metres in the model coordinates (z up, the building contour from requirements_context.model.facts.contour), rotation in degrees, phase, properties (e.g. giek_m, hoogte_m, last_afmeting_m for cranes), and points [[x,y],…] for lines (a closed fence hekwerk needs at least 3 points). " +
      "Returns the object and the new site check with its warnings (crane outside the fence, slewing circle over public area, cabin too close to the building, safety zone outside the fence).",
    inputSchema: objectSchema({
      id: { type: "string" },
      kind: { type: "string", enum: OBJECTSOORTEN.map((s) => s.id) },
      name: { type: "string" },
      x: { type: "number" },
      y: { type: "number" },
      z: { type: "number" },
      rotation: { type: "number" },
      phase: { type: "string" },
      properties: { type: "object", additionalProperties: { type: "number" } },
      points: { type: "array", items: { type: "array", items: { type: "number" } } },
    }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/site/objects" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const model = r.model();
      const bestaand = typeof args.id === "string" ? model.bouwplaats.objecten.find((o) => o.id === args.id) : undefined;
      if (typeof args.id === "string" && !bestaand) return fout("NOT_FOUND", `No site object with id "${args.id}".`);
      const o = objectUit(args, bestaand);
      if (typeof o === "string") return fout("VALIDATION", o);
      if (soortVan(o.soort)?.vorm === "lijn" && o.punten.length < 2) return fout("VALIDATION", `A ${o.soort} needs points [[x,y],…].`);
      const objecten = bestaand ? model.bouwplaats.objecten.map((x) => (x.id === o.id ? o : x)) : [...model.bouwplaats.objecten, o];
      const nieuw = { ...model, bouwplaats: { ...model.bouwplaats, objecten } };
      r.zetBouwmodel(nieuw);
      return ok({ object: o, analysis: r.kern.analyseer(nieuw.bouwplaats, nieuw.feiten, r.normpakket("bouwveiligheid")) });
    },
  },
  {
    name: "site_settings_set",
    kind: "mutate",
    description:
      "Set the building height (m) and/or the building contour [[x,y],…] used for the construction safety zone when there is no IFC model, or to override the model height. Pass null to clear a value. Returns the new site check.",
    inputSchema: objectSchema({
      buildingHeight: { type: ["number", "null"] },
      contour: { type: ["array", "null"], items: { type: "array", items: { type: "number" } } },
    }),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/site" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const model = r.model();
      const bp = { ...model.bouwplaats };
      if (args.buildingHeight === null) delete bp.bouwhoogteM;
      else if (typeof args.buildingHeight === "number") {
        if (!(args.buildingHeight > 0)) return fout("VALIDATION", "buildingHeight must be positive.");
        bp.bouwhoogteM = args.buildingHeight;
      }
      if (args.contour === null) delete bp.contour;
      else if (Array.isArray(args.contour)) {
        const punten = (args.contour as unknown[]).filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2 && p.every((v) => typeof v === "number" && Number.isFinite(v))).map((p) => [p[0], p[1]] as [number, number]);
        if (punten.length < 3) return fout("VALIDATION", "contour needs at least 3 points [[x,y],…].");
        bp.contour = punten;
      }
      const nieuw = { ...model, bouwplaats: bp };
      r.zetBouwmodel(nieuw);
      return ok({ analysis: r.kern.analyseer(nieuw.bouwplaats, nieuw.feiten, r.normpakket("bouwveiligheid")) });
    },
  },
  {
    name: "site_object_remove",
    kind: "mutate",
    description: "Remove a site object by id.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: WEG,
    rest: [{ method: "DELETE", path: "/requirements/site/objects/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const model = r.model();
      if (!model.bouwplaats.objecten.some((o) => o.id === args.id)) return fout("NOT_FOUND", `No site object with id "${String(args.id)}".`);
      r.zetBouwmodel({ ...model, bouwplaats: { ...model.bouwplaats, objecten: model.bouwplaats.objecten.filter((o) => o.id !== args.id) } });
      return ok({ removed: args.id });
    },
  },
  {
    name: "plan_library",
    kind: "read",
    description: "A plan library (blvc, vg or bestek): sections and components with their text template ({field}, {gegeven:name}, {feit:name}), fields with the question to ask, conditions, related site object kinds and IFC classes, and for V&G the risk (phase, hazard, design measure, residual risk).",
    inputSchema: objectSchema({ library: { type: "string", enum: BIBLIOTHEKEN } }, ["library"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/libraries/{library}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      try {
        return ok({ library: r.kern.bibliotheek(String(args.library)) });
      } catch (e) {
        return fout("NOT_FOUND", melding(e));
      }
    },
  },
  {
    name: "plan_create",
    kind: "mutate",
    description:
      "Add a plan sheet (library blvc = site logistics BLVC plan, vg = health and safety plan, bestek = specification) and compose it from its library: conditions on the model facts and project data decide per component yes/no/unknown. Returns the plan summary and its open questions. Then fill fields with plan_component_set and ask the user the questions you cannot answer from the context.",
    inputSchema: objectSchema({ library: { type: "string", enum: BIBLIOTHEKEN }, name: { type: "string" } }, ["library"]),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/plans" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const bib = String(args.library);
      const id = r.voegPlanToe(bib, typeof args.name === "string" && args.name ? args.name : undefined);
      const plan = r.kern.samenstellen(bib, context(ctx, r));
      r.zetPlan(id, plan);
      const naam = zoekBlad(ctx.omgeving.stand(), id)?.naam ?? bib;
      return ok({ plan: planSamenvatting(r, ctx, id, naam, plan), questions: r.kern.vragen(plan, context(ctx, r)) });
    },
  },
  {
    name: "plan_read",
    kind: "read",
    description: "A plan with every component: applicability and reason, status, origin (bibliotheek/regel/ai/gebruiker), field values, the rendered text, responsible party, links, and for V&G the risk; plus the open questions and the plan check warnings. Pass applicableOnly to leave out components that do not apply.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, applicableOnly: { type: "boolean" } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/plans/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const p = planVan(ctx, args.id);
      if (isPlanFout(p)) return p;
      const c = context(ctx, r);
      const teksten = new Map(r.kern.teksten(p.plan, c).map((t) => [t.id, t.tekst]));
      const comps = p.plan.componenten.filter((x) => !args.applicableOnly || x.toepassing === "ja");
      return ok({
        summary: planSamenvatting(r, ctx, p.id, p.naam, p.plan),
        sections: p.plan.secties,
        revisions: p.plan.revisies,
        components: comps.map((x) => ({
          id: x.id, section: x.sectie, title: x.titel, applicability: x.toepassing, reason: x.reden, status: x.status, origin: x.herkomst,
          values: x.waarden, fields: x.velden, text: teksten.get(x.id) ?? "", ownText: x.uitwerking ?? null, responsible: x.verantwoordelijke,
          links: x.koppelingen, siteKinds: x.bouwplaats, ifcClasses: x.ifc, risk: x.risico ?? null, source: x.bron ?? null,
        })),
        questions: r.kern.vragen(p.plan, c),
        warnings: r.kern.controleer(p.plan),
      });
    },
  },
  {
    name: "plan_component_set",
    kind: "mutate",
    description:
      "Change one plan component: applicability (ja/nee/onbekend), values {field: value}, text (own text replacing the library text; placeholders still work; pass null to restore the library text), responsible, links (GlobalIds of IFC elements or site object ids), status (open, voorstel or concept). " +
      "What you write is marked as written by the AI and stays a proposal (voorstel) until the user checks it; you cannot set gecontroleerd or definitief. Never overwrite a component the user wrote (origin gebruiker) unless the user asked you to.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1, description: "Plan sheet id." },
      component: { type: "string", minLength: 1 },
      applicability: { type: "string", enum: TOEPASSINGEN },
      values: { type: "object", additionalProperties: { type: ["string", "number"] } },
      text: { type: ["string", "null"] },
      responsible: { type: "string" },
      links: { type: "array", items: { type: "string" } },
      status: { type: "string", enum: STATUSSEN_AI },
    }, ["id", "component"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/plans/{id}/components/{component}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const p = planVan(ctx, args.id);
      if (isPlanFout(p)) return p;
      const c = p.plan.componenten.find((x) => x.id === args.component);
      if (!c) return fout("NOT_FOUND", `No component "${String(args.component)}" in this plan.`, { components: p.plan.componenten.map((x) => x.id) });
      const nieuw: PlanComponent = { ...c, herkomst: "ai" };
      if (typeof args.applicability === "string") {
        nieuw.toepassing = args.applicability as Toepassing;
        nieuw.handmatig = true;
        nieuw.reden = "Gekozen door de AI-assistent.";
      }
      if (args.values && typeof args.values === "object") {
        const waarden = { ...c.waarden };
        for (const [k, w] of Object.entries(args.values as Record<string, unknown>)) {
          if (!c.velden.some((v) => v.id === k)) return fout("VALIDATION", `Unknown field "${k}". Fields: ${c.velden.map((v) => v.id).join(", ") || "none"}.`);
          const t = alsTekst(w);
          if (t === null) return fout("VALIDATION", `Value of ${k} must be a string or a number.`);
          waarden[k] = t;
        }
        nieuw.waarden = waarden;
      }
      if (args.text === null) delete nieuw.uitwerking;
      else if (typeof args.text === "string") nieuw.uitwerking = args.text;
      if (typeof args.responsible === "string") nieuw.verantwoordelijke = args.responsible;
      if (Array.isArray(args.links)) nieuw.koppelingen = (args.links as unknown[]).filter((k): k is string => typeof k === "string");
      nieuw.status = typeof args.status === "string" ? (args.status as ComponentStatus) : c.status === "open" || c.status === "voorstel" ? "voorstel" : "concept";
      const plan = { ...p.plan, componenten: p.plan.componenten.map((x) => (x.id === c.id ? nieuw : x)) };
      r.zetPlan(p.id, plan);
      return ok({ component: { id: nieuw.id, applicability: nieuw.toepassing, status: nieuw.status, text: r.kern.teksten(plan, context(ctx, r)).find((t) => t.id === nieuw.id)?.tekst ?? "" } });
    },
  },
  {
    name: "plan_questions",
    kind: "read",
    description: "The open questions of a plan: whether an undecided component applies, missing field values and missing project data. Answer the ones the context answers with plan_answer; ask the user the rest, a few at a time.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/plans/{id}/questions" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const p = planVan(ctx, args.id);
      if (isPlanFout(p)) return p;
      return ok({ questions: r.kern.vragen(p.plan, context(ctx, r)) });
    },
  },
  {
    name: "plan_answer",
    kind: "mutate",
    description: "Answer an open question (questionId from plan_questions). A project data answer (gegeven:…) is stored on the project and re-evaluates every rule that uses it. Pass byUser true when you relay the user's own answer, so it counts as the user's choice.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, questionId: { type: "string", minLength: 1 }, answer: { type: ["string", "number"] }, byUser: { type: "boolean" } }, ["id", "questionId", "answer"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/plans/{id}/answers" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const p = planVan(ctx, args.id);
      if (isPlanFout(p)) return p;
      const antwoord = alsTekst(args.answer);
      if (antwoord === null) return fout("VALIDATION", "answer must be a string or a number.");
      try {
        const uit = r.kern.beantwoord(p.plan, context(ctx, r), String(args.questionId), antwoord, args.byUser === true ? "gebruiker" : "ai");
        if (Object.keys(uit.gegevens).length) r.zetGegevens(uit.gegevens);
        if (uit.plan) r.zetPlan(p.id, uit.plan);
        return ok({ projectDataSet: uit.gegevens, remainingQuestions: uit.plan ? r.kern.vragen(uit.plan, context(ctx, r)).length : null });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "plan_status_set",
    kind: "mutate",
    description: "Set the plan status (concept, ter_beoordeling, definitief, ingediend). Definitief and ingediend are refused while components are undecided, questions are open or applicable components are not checked by the user; only set them when the user asks.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, status: { type: "string", enum: PLANSTATUSSEN } }, ["id", "status"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/plans/{id}/status" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const p = planVan(ctx, args.id);
      if (isPlanFout(p)) return p;
      try {
        const plan = r.kern.zetStatus(p.plan, args.status as PlanStatus, context(ctx, r));
        r.zetPlan(p.id, plan);
        return ok({ status: plan.status });
      } catch (e) {
        return fout("CONFLICT", melding(e));
      }
    },
  },
  {
    name: "plan_recompose",
    kind: "mutate",
    description: "Re-apply the library to a plan after the model or project data changed: new library components are added and rule-based applicability is re-evaluated. Own text, field values, manual choices and checked components stay as they are.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/plans/{id}/recompose" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const p = planVan(ctx, args.id);
      if (isPlanFout(p)) return p;
      const plan = r.kern.samenstellen(p.plan.bibliotheek, context(ctx, r), p.plan);
      r.zetPlan(p.id, plan);
      return ok({ plan: planSamenvatting(r, ctx, p.id, p.naam, plan) });
    },
  },
];
