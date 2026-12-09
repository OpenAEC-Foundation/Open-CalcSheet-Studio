/**
 * De registry: alle tools van de app, voor MCP en REST tegelijk.
 *
 * Elke tool staat hier één keer. MCP (dispatcher.ts) toont ze in tools/list;
 * REST (rest.ts) maakt van de `rest`-routes van elke tool een route onder
 * /api/v1 en biedt elke tool ook aan als POST /api/v1/tools/{naam}. Beide
 * draaien de tool via voerToolUit (uitvoeren.ts). Een nieuwe tool komt dus
 * vanzelf in MCP, REST, GET /api/v1/tools en de OpenAPI-specificatie.
 *
 * Indeling: tools/project.ts (project, bestanden, rapport, ongedaan maken),
 * tools/bladen.ts (modules, bladen, doorrekenen), tools/overig.ts
 * (modulebibliotheek, formules, export, afdrukken, weergave, instellingen),
 * tools/eisen.ts (het eisenblad).
 * De tools van de extensie Requirements (docs/requirements.md) staan in
 * tools/plannen.ts, oppervlakte.ts, pve.ts, bbl.ts, energie.ts, oplevering.ts,
 * quickscan.ts, bestek.ts, bestekschrijver.ts, normen.ts en rapporttemplates.ts.
 */
import type { McpToolDef } from "./contracts.ts";
import { PROJECTTOOLS } from "./tools/project.ts";
import { BLADTOOLS } from "./tools/bladen.ts";
import { OVERIGE_TOOLS } from "./tools/overig.ts";
import { EISENTOOLS } from "./tools/eisen.ts";
import { PLANTOOLS } from "./tools/plannen.ts";
import { OPPERVLAKTETOOLS } from "./tools/oppervlakte.ts";
import { PVETOOLS } from "./tools/pve.ts";
import { BBLTOOLS } from "./tools/bbl.ts";
import { ENERGIETOOLS } from "./tools/energie.ts";
import { OPLEVERTOOLS } from "./tools/oplevering.ts";
import { QUICKSCANTOOLS } from "./tools/quickscan.ts";
import { BESTEKTOOLS } from "./tools/bestek.ts";
import { BESTEKSCHRIJVERTOOLS } from "./tools/bestekschrijver.ts";
import { NORMTOOLS } from "./tools/normen.ts";
import { RAPPORTTEMPLATETOOLS } from "./tools/rapporttemplates.ts";

export { vergeetUitkomsten } from "./tools/hulp.ts";

/** De tools van de extensie Requirements; ze werken alleen in de app (dienst/tools.ts). */
export const REQUIREMENTS_TOOLS: McpToolDef[] = [
  ...PLANTOOLS, ...OPPERVLAKTETOOLS, ...PVETOOLS, ...BBLTOOLS, ...ENERGIETOOLS, ...OPLEVERTOOLS,
  ...QUICKSCANTOOLS, ...BESTEKTOOLS, ...BESTEKSCHRIJVERTOOLS, ...NORMTOOLS, ...RAPPORTTEMPLATETOOLS,
];

export const MCP_TOOLS: McpToolDef[] = [...PROJECTTOOLS, ...BLADTOOLS, ...EISENTOOLS, ...REQUIREMENTS_TOOLS, ...OVERIGE_TOOLS];
