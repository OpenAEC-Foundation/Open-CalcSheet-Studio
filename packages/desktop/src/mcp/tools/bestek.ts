/**
 * Tools voor de bestekstool: de genummerde indeling van een bestek, de staat van
 * hoeveelheden uit het IFC-model, aantallen uit het model invullen en het bestek als
 * Markdown-blad. Een bestek is een plan met bibliotheek `bestek`; de paragrafen zelf zet de
 * assistent met plan_component_set. De regels staan in de Rust-kern (bestek.rs).
 */
import type { McpContext, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { Context, PlanDocument } from "../../requirements/typen.ts";
import { isPlanBlad } from "../../store/planBlad.ts";
import { LEZEN, NIEUW, WIJZIGEN, fout, objectSchema, ok, zoekBlad } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "The specification tool is not available in this environment.");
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
  return { gegevens: ctx.omgeving.stand().gegevens, feiten: r.model().feiten ?? null };
}

export const BESTEKTOOLS: McpToolDef[] = [
  {
    name: "specification_outline",
    kind: "read",
    description:
      "The numbered outline of a specification (bestek): chapters (00, 01, …) and the paragraphs that apply (e.g. 05.01), the bill of quantities from the IFC model per paragraph and IFC class (count, and length, area and volume only where the model provides quantities), warnings such as elements counted in two paragraphs, and proposals to fill empty count fields from the model.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/specification/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      const staat = r.kern.bestekHoeveelheden(b.plan, r.elementen());
      return ok({
        id: b.id,
        name: b.naam,
        status: b.plan.status,
        outline: r.kern.bestekIndeling(b.plan),
        quantities: staat.posten,
        hasModel: staat.heeftModel,
        warnings: staat.meldingen,
        countProposals: r.kern.bestekVoorstellen(b.plan, r.elementen()),
      });
    },
  },
  {
    name: "specification_counts_apply",
    kind: "mutate",
    description: "Fill the empty count fields of the applicable paragraphs (e.g. aantal_palen) with the number of elements in the IFC model. Filled fields are left alone. The paragraphs become proposals (origin ai) until the user checks them.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/specification/{id}/counts" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      const voorstellen = r.kern.bestekVoorstellen(b.plan, r.elementen());
      if (voorstellen.length === 0) return ok({ applied: [] });
      const plan: PlanDocument = {
        ...b.plan,
        componenten: b.plan.componenten.map((c) => {
          const hier = voorstellen.filter((v) => v.component === c.id);
          if (!hier.length) return c;
          const waarden = { ...c.waarden };
          for (const v of hier) waarden[v.veld] = v.waarde;
          return { ...c, waarden, herkomst: "ai" as const, status: "voorstel" as const };
        }),
      };
      r.zetPlan(b.id, plan);
      return ok({ applied: voorstellen });
    },
  },
  {
    name: "specification_export_markdown",
    kind: "mutate",
    description: "Add the specification as an editable Markdown sheet to the project: numbered chapters and paragraphs with their text, and the bill of quantities from the model. Returns the new sheet id.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, name: { type: "string" } }, ["id"]),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/specification/{id}/markdown" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = bestekVan(ctx, args.id);
      if (isFout(b)) return b;
      const tekst = r.kern.bestekMarkdown(b.plan, context(ctx, r), r.elementen(), b.naam);
      const naam = typeof args.name === "string" && args.name ? args.name : `${b.naam} (tekst)`;
      return ok({ sheet: r.voegMarkdownToe(naam, tekst), characters: tekst.length });
    },
  },
];
