/**
 * Tools voor de rapporttemplates van Requirements (docs/rapporttemplates.md): opsommen en
 * toepassen. Een template zet één of meer Requirements-bladen in het project, met dezelfde
 * regels als de bibliotheek in de app (requirements/templates/rapporttemplates.ts).
 */
import type { McpContext, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import { GROEPEN, INGEBOUWD, inTaal, isEigen, isSamengesteld, pasTemplateToe, type RapportTemplate } from "../../requirements/templates/rapporttemplates.ts";
import { LEZEN, NIEUW, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

const TALEN = ["nl", "en", "lt"];

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "Report templates are not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: McpRequirements | McpToolResultaat): x is McpToolResultaat => "ok" in x;

/** Ingebouwd en eigen; eigen alleen als de omgeving ze kent. */
function alleTemplates(ctx: McpContext): RapportTemplate[] {
  return [...INGEBOUWD, ...(ctx.omgeving.requirements?.eigenRapporttemplates?.() ?? [])];
}

const taalUit = (x: unknown) => (typeof x === "string" && TALEN.includes(x) ? x : "en");

function samenvatting(t: RapportTemplate, taal: string) {
  return {
    id: t.id,
    group: isEigen(t) ? "eigen" : t.groep,
    own: isEigen(t),
    kind: isSamengesteld(t) ? "composite" : "single",
    name: inTaal(t.naam, taal),
    description: inTaal(t.uitleg, taal),
    sheets: t.bladen.map((b) => ({
      kind: b.soort,
      ...(b.naam !== undefined ? { name: inTaal(b.naam, taal) } : {}),
      ...(b.bibliotheek ? { library: b.bibliotheek } : {}),
      ...(b.thema ? { theme: b.thema } : {}),
      ...(b.sjabloon ? { template: b.sjabloon } : {}),
      ...(b.gebouwfunctie ? { buildingFunction: b.gebouwfunctie } : {}),
      ownContent: b.document !== undefined,
    })),
  };
}

export const RAPPORTTEMPLATETOOLS: McpToolDef[] = [
  {
    name: "requirements_templates_list",
    kind: "read",
    description:
      "The report templates of the Requirements extension: ready-made starts for one Requirements sheet with presets (kind single, e.g. a design brief from the apartment template, a nitrogen quick scan for a renovation, BENG for an office) or several sheets at once (kind composite, e.g. a housing feasibility study, a building permit application, the five quick scans for excavation work, the BLVC and health and safety plans). Built-in templates plus the user's own (group eigen). Names and descriptions in the language asked (nl, en or lt; default en). Apply one with requirements_template_apply.",
    inputSchema: objectSchema({
      group: { type: "string", enum: [...GROEPEN, "eigen"] },
      language: { type: "string", enum: TALEN },
    }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/templates" }],
    // Lezen kan zonder de kern; de eigen templates komen uit de omgeving.
    handler: async (args, ctx) => {
      const taal = taalUit(args.language);
      const groep = typeof args.group === "string" ? args.group : null;
      const lijst = alleTemplates(ctx).filter((t) => !groep || (isEigen(t) ? "eigen" : t.groep) === groep);
      return ok({ templates: lijst.map((t) => samenvatting(t, taal)) });
    },
  },
  {
    name: "requirements_template_apply",
    kind: "mutate",
    description:
      "Apply a report template (see requirements_templates_list): its sheets are added at the end of the project, in the template's order, as one undo step, and the first one opens. Plans are composed from their library, a design brief from its template, quick scans get their work area around the project address (rd_x, rd_y) and the standard input of their theme; a design brief and a Bbl check in the same template are linked to the floor area calculation of that template. Nothing is added if any sheet cannot be made. Returns the new sheet ids; continue with the tools of each sheet kind (plan_read, program_read, quickscan_fetch and so on).",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      language: { type: "string", enum: TALEN },
    }, ["id"]),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/templates/{id}/apply" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const lijst = alleTemplates(ctx);
      const tpl = lijst.find((t) => t.id === args.id);
      if (!tpl) return fout("NOT_FOUND", `No report template with id "${String(args.id)}".`, { templateIds: lijst.map((t) => t.id) });
      const stand = ctx.omgeving.stand();
      const context = { gegevens: stand.gegevens, feiten: r.model().feiten ?? null };
      const taal = taalUit(args.language);
      let nieuw;
      try {
        const doe = () => pasTemplateToe(tpl, r, context, taal);
        nieuw = r.inEenStap ? r.inEenStap(doe) : doe();
      } catch (e) {
        return fout("VALIDATION", `The template could not be applied: ${melding(e)}`);
      }
      if (nieuw.length > 1) r.selecteer?.(nieuw[0].id);
      const na = ctx.omgeving.stand();
      return ok({
        template: tpl.id,
        sheets: nieuw.map((b) => ({ id: b.id, kind: b.soort, name: zoekBlad(na, b.id)?.naam ?? "" })),
      });
    },
  },
];
