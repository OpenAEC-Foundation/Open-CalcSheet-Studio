/**
 * Tools voor de normenbibliotheek: de normpakketten bekijken, per onderwerp kiezen welk
 * pakket in het project geldt, en een eigen pakket inlezen.
 */
import type { McpContext, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import { LEZEN, WIJZIGEN, NIEUW, fout, melding, objectSchema, ok } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "The norm library is not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

export const NORMTOOLS: McpToolDef[] = [
  {
    name: "norms_list",
    kind: "read",
    description:
      "The norm library: per topic (oppervlakte = area measurement rules, bouwveiligheid = construction safety zone table and site values, bbl = building-code values for dwellings) the available norm packages (built-in public ones and the user's own, with version, licence and values) and which one the project uses. Calculations use the chosen package; without a choice the built-in one.",
    inputSchema: objectSchema({}),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/norms" }],
    handler: async (_args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const pakketten = r.normpakketten();
      return ok({
        topics: r.kern.normonderwerpen(),
        packages: pakketten.map((p) => ({ id: p.id, title: p.titel, topic: p.onderwerp, version: p.versie, licence: p.licentie, builtIn: p.ingebouwd, values: p.waarden.map((w) => ({ id: w.id, value: w.waarde, unit: w.eenheid, source: w.bron ?? null })), tables: p.tabellen.map((t) => ({ id: t.id, rows: t.rijen.length })) })),
        projectChoice: r.normkeuze(),
      });
    },
  },
  {
    name: "norms_set",
    kind: "mutate",
    description: "Choose the norm package for a topic in this project (package id from norms_list), or pass null to use the built-in one. Only change this when the user asks.",
    inputSchema: objectSchema({ topic: { type: "string" }, package: { type: ["string", "null"] } }, ["topic", "package"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/norms" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const topic = String(args.topic);
      if (!r.kern.normonderwerpen().some((o) => o.id === topic)) return fout("VALIDATION", `Unknown topic "${topic}".`);
      if (args.package === null) {
        r.kiesNormpakket(topic, null);
        return ok({ topic, package: null });
      }
      const p = r.normpakketten().find((x) => x.id === args.package && x.onderwerp === topic);
      if (!p) return fout("NOT_FOUND", `No package "${String(args.package)}" for topic "${topic}" (see norms_list).`);
      r.kiesNormpakket(topic, p.ingebouwd ? null : p);
      return ok({ topic, package: p.id, version: p.versie });
    },
  },
  {
    name: "norms_import",
    kind: "mutate",
    description:
      "Add the user's own norm package to the local library from its text (TOML or JSON in the format of docs/normen.md: id, titel, onderwerp, versie, licentie, waarden with the required ids per topic, tabellen). The package stays on this computer; it is checked for completeness first. Only import what the user gives you; never write values from a paid standard yourself.",
    inputSchema: objectSchema({ text: { type: "string", minLength: 1 } }, ["text"]),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/norms" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      try {
        const p = r.kern.normpakketLees(String(args.text));
        await r.bewaarNormpakket(p);
        return ok({ id: p.id, topic: p.onderwerp, version: p.versie });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
];
