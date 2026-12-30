/**
 * Tools voor de bestekschrijver: de stand van het schrijven per paragraaf (wat nog open
 * staat, met de vraag erbij), aanvullende bepalingen aan- en uitzetten, referentieproducten
 * en voorstellen uit het model en de regelgeving overnemen. Velden van een paragraaf zet de
 * assistent met plan_component_set. Wat de assistent doet, wordt een voorstel (herkomst ai)
 * tot de gebruiker het controleert. De regels staan in de Rust-kern (bestekschrijver.rs).
 */
import type { McpContext, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { Context, PlanDocument, Product } from "../../requirements/typen.ts";
import { isPlanBlad } from "../../store/planBlad.ts";
import { LEZEN, WIJZIGEN, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "The specification writer is not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

function bestekVan(ctx: McpContext, id: unknown): { id: string; plan: PlanDocument; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of a specification sheet (a plan with library bestek, see requirements_context).");
  const b = zoekBlad(ctx.omgeving.stand(), id);
  if (!b) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isPlanBlad(b) || b.plan?.bibliotheek !== "bestek") return fout("VALIDATION", `Sheet "${b.naam}" is not a specification (bestek).`);
  return { id, plan: b.plan, naam: b.naam };
}

function context(ctx: McpContext, r: McpRequirements): Context {
  const gegevens = Object.fromEntries(Object.entries(ctx.omgeving.stand().gegevens).filter((e): e is [string, string] => typeof e[1] === "string"));
  return { gegevens, feiten: r.model().feiten ?? null };
}

function kortStand(r: McpRequirements, ctx: McpContext, plan: PlanDocument, alleenOpen: boolean) {
  const s = r.kern.bestekSchrijfstand(plan, context(ctx, r), r.elementen());
  const paragrafen = s.paragrafen.filter((p) => !alleenOpen || p.stand === "leeg" || p.stand === "deels");
  return {
    progress: s.voortgang,
    count: s.telling,
    next: s.volgende ?? null,
    warnings: s.meldingen,
    paragraphs: paragrafen.map((p) => ({
      paragraph: p.component, number: p.nummer, title: p.titel, state: p.stand, status: p.status,
      open: p.open.map((o) => ({ kind: o.soort, name: o.naam, label: o.label, ...(o.bepaling ? { clause: o.bepaling } : {}), ...(o.vraag ? { question: o.vraag } : {}) })),
      clauses: p.bepalingen, products: p.producten, ownText: p.eigenTekst,
    })),
    proposals: s.voorstellen.map((v) => ({ paragraph: v.component, field: v.veld, value: v.waarde, source: v.bron, reason: v.uitleg })),
  };
}

export const BESTEKSCHRIJVERTOOLS: McpToolDef[] = [
  {
    name: "specification_writer_status",
    kind: "read",
    description:
      "Where writing a specification (bestek) stands: per applicable paragraph its number, state (leeg, deels, ingevuld, gecontroleerd) and the open places in its text (fields, project data, model facts, clause fields, products) with the question to ask; the progress, the next paragraph to work on, consistency warnings (e.g. an Rc below the Bbl minimum) and proposals for empty fields from the IFC model (materials, FireRating, counts) and from regulations. Work paragraph by paragraph: fill fields with plan_component_set, clauses with specification_clause_set, products with specification_product_set. Pass openOnly to list only paragraphs that still need work.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, openOnly: { type: "boolean" } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/specification/{id}/writer" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      return ok({ id: b.id, name: b.naam, ...kortStand(r, ctx, b.plan, args.openOnly === true) });
    },
  },
  {
    name: "specification_clauses",
    kind: "read",
    description:
      "The additional clauses (aanvullende bepalingen) of the specification writer: standard sentences on equivalent products, certificates, samples, shop drawings, tolerances, fire resistance, guarantees, maintenance instructions, inspections, provisional sums and more. Each has an id, title, the line it is added to (omschrijving, materialen, uitvoering, oplevering), its text with {field} placeholders and its fields. With paragraph: only the clauses that fit that paragraph, and which are on.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, paragraph: { type: "string" } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/specification/{id}/clauses" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      const par = typeof args.paragraph === "string" && args.paragraph ? args.paragraph : undefined;
      try {
        const lijst = r.kern.bestekBepalingen(b.plan, par);
        const aan = par ? b.plan.componenten.find((c) => c.id === par)?.bepalingen ?? [] : [];
        return ok({ clauses: lijst.map((x) => ({ id: x.id, title: x.titel, line: x.regel, text: x.tekst, fields: x.velden.map((v) => ({ id: v.id, label: v.label, kind: v.soort, unit: v.eenheid ?? null, options: v.opties ?? [], question: v.vraag })), ...(par ? { on: aan.some((g) => g.id === x.id), values: aan.find((g) => g.id === x.id)?.waarden ?? {} } : {}) })) });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "specification_clause_set",
    kind: "mutate",
    description: "Turn an additional clause on or off for a paragraph of the specification, and set the values of its fields (an empty value clears a field). The clause sentence is added to its line of the paragraph text. The paragraph becomes a proposal (origin ai) until the user checks it.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      paragraph: { type: "string", minLength: 1 },
      clause: { type: "string", minLength: 1 },
      on: { type: "boolean" },
      values: { type: "object", additionalProperties: { type: "string" } },
    }, ["id", "paragraph", "clause"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/specification/{id}/clauses" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      const waarden = args.values && typeof args.values === "object" ? Object.fromEntries(Object.entries(args.values as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")])) : {};
      try {
        const plan = r.kern.bestekBepalingZet(b.plan, String(args.paragraph), String(args.clause), args.on !== false, waarden, "ai");
        r.zetPlan(b.id, plan);
        const tekst = r.kern.teksten(plan, context(ctx, r)).find((t) => t.id === args.paragraph)?.tekst ?? "";
        return ok({ paragraph: args.paragraph, text: tekst });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "specification_product_set",
    kind: "mutate",
    description: "Add or change a reference product of a paragraph (part, manufacturer, type, properties, and whether 'or equivalent' follows), or remove one with remove: item. It is added to the Materialen line as 'Part: fabrikaat …, type …, properties, of gelijkwaardig.' Only name products the user or the project documents give; do not invent brands.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      paragraph: { type: "string", minLength: 1 },
      item: { type: "string", description: "Product id; omit to add a product." },
      part: { type: "string" },
      manufacturer: { type: "string" },
      type: { type: "string" },
      properties: { type: "string" },
      equivalent: { type: "boolean" },
      remove: { type: "string", description: "Product id to remove." },
    }, ["id", "paragraph"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/specification/{id}/products" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      const c = b.plan.componenten.find((x) => x.id === args.paragraph);
      if (!c) return fout("NOT_FOUND", `No paragraph "${String(args.paragraph)}" in this specification.`);
      const weg = typeof args.remove === "string" && args.remove ? args.remove : null;
      let product: Product | null = null;
      if (!weg) {
        const oud = typeof args.item === "string" && args.item ? c.producten?.find((p) => p.id === args.item) : undefined;
        if (typeof args.item === "string" && args.item && !oud) return fout("NOT_FOUND", `No product "${args.item}" in this paragraph.`);
        const s = (x: unknown, w: string) => (typeof x === "string" ? x : w);
        product = {
          id: oud?.id ?? "",
          onderdeel: s(args.part, oud?.onderdeel ?? ""),
          fabrikaat: s(args.manufacturer, oud?.fabrikaat ?? ""),
          type: s(args.type, oud?.type ?? ""),
          eigenschappen: s(args.properties, oud?.eigenschappen ?? ""),
          gelijkwaardig: typeof args.equivalent === "boolean" ? args.equivalent : oud?.gelijkwaardig ?? true,
        };
      }
      try {
        const plan = r.kern.bestekProductZet(b.plan, c.id, product, weg, "ai");
        r.zetPlan(b.id, plan);
        return ok({ products: plan.componenten.find((x) => x.id === c.id)?.producten ?? [], text: r.kern.teksten(plan, context(ctx, r)).find((t) => t.id === c.id)?.tekst ?? "" });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "specification_proposals_apply",
    kind: "mutate",
    description: "Fill empty fields of the applicable paragraphs with the proposals from specification_writer_status: counts and materials from the IFC model, FireRating, and minimum values from regulations (e.g. Rc of facade and roof for new buildings). Pass only (a list of 'paragraph:field') to apply some; filled fields are never overwritten. The paragraphs become proposals (origin ai) until the user checks them.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, only: { type: "array", items: { type: "string" } } }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/specification/{id}/proposals" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      const kies = Array.isArray(args.only) ? args.only.filter((x): x is string => typeof x === "string") : undefined;
      const uit = r.kern.bestekVoorstellenOvernemen(b.plan, context(ctx, r), r.elementen(), kies, "ai");
      r.zetPlan(b.id, uit.plan);
      return ok({ applied: uit.overgenomen, ...kortStand(r, ctx, uit.plan, true) });
    },
  },
];
