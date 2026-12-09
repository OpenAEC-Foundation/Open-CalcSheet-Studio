/**
 * Tools voor de Bbl-toets op ruimten: een toets aanmaken, de gegevens per ruimte zetten
 * (verblijfsruimte, verblijfsgebied, sanitair, kooktoestel, breedte, lager deel, daglicht,
 * luchtverversing, doorgang), de toetsing lezen en de status zetten. De regels en het
 * normpakket `bbl-ruimten` zitten in de Rust-kern; ontbrekende gegevens zijn "niet te
 * bepalen", nooit "voldoet".
 */
import type { McpContext, McpProjectStand, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { BblDocument, BblRuimte, BblToets, PlanStatus, Raam, Sanitair } from "../../requirements/typen.ts";
import { isOppervlakteBlad } from "../../store/oppervlakteBlad.ts";
import { SANITAIR, isBblBlad, leegBbl, zetBblRuimte } from "../../store/bblBlad.ts";
import { LEZEN, NIEUW, WIJZIGEN, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "Building code checks are not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

function blad(ctx: McpContext, id: unknown): { id: string; doc: BblDocument; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of a building code check sheet (see requirements_context or sheets_list).");
  const b = zoekBlad(ctx.omgeving.stand(), id);
  if (!b) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isBblBlad(b) || !b.bbl) return fout("VALIDATION", `Sheet "${b.naam}" is not a building code check of spaces.`);
  return { id, doc: b.bbl, naam: b.naam };
}

/** De oppervlakteberekening van een toets: de gekozen, of de eerste van het project. */
function oppervlakteVan(stand: McpProjectStand, doc: BblDocument) {
  const bladen = stand.exemplaren.filter((e) => isOppervlakteBlad(e));
  return ((doc.oppervlakte ? bladen.find((e) => e.id === doc.oppervlakte) : undefined) ?? bladen[0])?.oppervlakte ?? null;
}

/** De Bbl-toets van een document met het normpakket van het project. */
export function bblToetsVan(r: McpRequirements, stand: McpProjectStand, doc: BblDocument): BblToets {
  return r.kern.bblToets(doc, oppervlakteVan(stand, doc), r.normpakket("bbl-ruimten") ?? null);
}

function samenvatting(t: BblToets) {
  return {
    checkedAgainstSpaces: t.ontwerp ? t.ruimten.length : 0,
    count: t.telling,
    source: t.bron,
    functions: t.functies.map((f) => ({ unit: f.object, function: f.functie, checked: f.getoetst, verdict: f.oordeel, usableAreaM2: f.goM2, habitableAreaM2: f.verblijfsgebiedM2 })),
    warnings: t.meldingen,
  };
}

const GETAL_OF_NULL = { type: ["number", "null"], minimum: 0 };
const JA_NEE_AUTO = { type: ["boolean", "null"], description: "null: derive it (category verblijf, or a kitchen by name)." };

export const BBLTOOLS: McpToolDef[] = [
  {
    name: "bbl_create",
    kind: "mutate",
    description:
      "Add a building code check of spaces (Bbl-toets op ruimten) sheet. It checks the spaces of an area calculation (areasSheet, default the first one in the project) for habitable area, habitable rooms, daylight, ventilation and clear passage, with the norm package for topic bbl-ruimten (built in: new dwellings only). Returns the sheet id and the check; missing data gives niet_te_bepalen, never voldoet.",
    inputSchema: objectSchema({ name: { type: "string" }, areasSheet: { type: "string" } }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/bbl-checks" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const doc = leegBbl();
      if (typeof args.areasSheet === "string" && args.areasSheet) {
        const opp = zoekBlad(ctx.omgeving.stand(), args.areasSheet);
        if (!opp || !isOppervlakteBlad(opp)) return fout("VALIDATION", `Sheet "${args.areasSheet}" is not an area calculation.`);
        doc.oppervlakte = args.areasSheet;
      }
      const id = r.voegBblToe(typeof args.name === "string" && args.name ? args.name : undefined, doc);
      return ok({ id, ...samenvatting(bblToetsVan(r, ctx.omgeving.stand(), doc)) });
    },
  },
  {
    name: "bbl_read",
    kind: "read",
    description:
      "A building code check of spaces: the data entered per space, and the check per use function (share of habitable area in the usable area, minimum habitable area, one large habitable room, daylight per habitable area) and per space (area, width, clear height, daylight, ventilation, passage) with requested and found values and the verdict voldoet / voldoet_niet / niet_te_bepalen / niet_van_toepassing. perSpace has the GlobalId in the IFC model, as the 3D view colours it.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/bbl-checks/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const t = bblToetsVan(r, ctx.omgeving.stand(), b.doc);
      return ok({
        id: b.id,
        name: b.naam,
        status: b.doc.status,
        areasSheet: b.doc.oppervlakte ?? null,
        ...samenvatting(t),
        data: b.doc.ruimten,
        checkFunctions: t.functies,
        checkSpaces: t.ruimten,
        perSpace: t.perRuimte,
      });
    },
  },
  {
    name: "bbl_space_set",
    kind: "mutate",
    description:
      "Set the building code data of one space (space id from the area calculation, see areas_read). Only the fields you pass change; pass null to clear a field (then it is derived or unknown). habitable and cooking null means derived. habitableArea groups habitable rooms into one habitable area (verblijfsgebied) by name; empty: the room is its own area. lowerAreaM2 is the floor part below the required clear height (e.g. under a sloping roof). Daylight: daylightAreaM2 is the equivalent daylight area determined by the user according to NEN 2057; or pass windows with glassM2 (above 0.6 m), cb and cu factors. Do not guess daylight or ventilation values: ask the user. Returns the new check of that space.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1, description: "Building code check sheet id." },
      space: { type: "string", minLength: 1, description: "Space id from the area calculation." },
      habitable: JA_NEE_AUTO,
      habitableArea: { type: "string" },
      sanitary: { type: "string", enum: [...SANITAIR] },
      cooking: JA_NEE_AUTO,
      widthM: GETAL_OF_NULL,
      lowerAreaM2: GETAL_OF_NULL,
      daylightAreaM2: GETAL_OF_NULL,
      windows: {
        type: "array",
        items: { type: "object", properties: { name: { type: "string" }, glassM2: { type: "number", minimum: 0 }, cb: { type: ["number", "null"], minimum: 0, maximum: 1 }, cu: { type: ["number", "null"], minimum: 0, maximum: 1 } }, required: ["glassM2"], additionalProperties: false },
      },
      ventilationDm3s: GETAL_OF_NULL,
      passageWidthM: GETAL_OF_NULL,
      passageHeightM: GETAL_OF_NULL,
      remark: { type: "string" },
    }, ["id", "space"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/bbl-checks/{id}/spaces/{space}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      const ruimte = String(args.space ?? "");
      const opp = oppervlakteVan(stand, b.doc);
      if (!opp?.ruimten.some((x) => x.id === ruimte && !x.vervallen)) return fout("NOT_FOUND", `No space "${ruimte}" in the area calculation of this check.`);
      const w: Partial<BblRuimte> = {};
      const jaNee = (x: unknown) => (x === null ? null : typeof x === "boolean" ? x : undefined);
      const getal = (x: unknown) => (x === null ? null : typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : undefined);
      const zet = <K extends keyof BblRuimte>(veld: K, waarde: BblRuimte[K] | undefined) => {
        if (waarde !== undefined) w[veld] = waarde;
      };
      zet("verblijfsruimte", jaNee(args.habitable));
      zet("kooktoestel", jaNee(args.cooking));
      if (typeof args.habitableArea === "string") w.verblijfsgebied = args.habitableArea;
      if (SANITAIR.includes(args.sanitary as Sanitair)) w.sanitair = args.sanitary as Sanitair;
      zet("breedteM", getal(args.widthM));
      const lager = getal(args.lowerAreaM2);
      if (lager !== undefined) w.lagerM2 = lager ?? 0;
      zet("aeM2", getal(args.daylightAreaM2));
      zet("ventilatieDm3s", getal(args.ventilationDm3s));
      zet("doorgangBreedteM", getal(args.passageWidthM));
      zet("doorgangHoogteM", getal(args.passageHeightM));
      if (typeof args.remark === "string") w.opmerking = args.remark;
      if (Array.isArray(args.windows)) {
        w.ramen = args.windows.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").map((x) => {
          const raam: Raam = { naam: typeof x.name === "string" ? x.name : "", glasM2: typeof x.glassM2 === "number" ? Math.max(0, x.glassM2) : 0 };
          if (typeof x.cb === "number") raam.cb = x.cb;
          if (typeof x.cu === "number") raam.cu = x.cu;
          return raam;
        });
      }
      const doc = zetBblRuimte(b.doc, ruimte, w);
      r.zetBbl(b.id, doc);
      const t = bblToetsVan(r, stand, doc);
      return ok({ space: ruimte, data: doc.ruimten.find((x) => x.ruimte === ruimte) ?? null, check: t.ruimten.find((x) => x.ruimte === ruimte) ?? null, ...samenvatting(t) });
    },
  },
  {
    name: "bbl_status_set",
    kind: "mutate",
    description:
      "Set the status of a building code check of spaces, and optionally the area calculation it checks (areasSheet; null: the first in the project). Definitief and ingediend are refused while any verdict is niet_te_bepalen: that says the check is complete, not that the design complies. Only set them when the user asks.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      status: { type: "string", enum: ["concept", "ter_beoordeling", "definitief", "ingediend"] },
      areasSheet: { type: ["string", "null"] },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/bbl-checks/{id}/status" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      let doc: BblDocument = b.doc;
      if (args.areasSheet !== undefined) {
        const { oppervlakte: _oud, ...rest } = b.doc;
        if (args.areasSheet === null || args.areasSheet === "") doc = rest;
        else {
          const opp = typeof args.areasSheet === "string" ? zoekBlad(stand, args.areasSheet) : undefined;
          if (!opp || !isOppervlakteBlad(opp)) return fout("VALIDATION", `Sheet "${String(args.areasSheet)}" is not an area calculation.`);
          doc = { ...rest, oppervlakte: opp.id };
        }
      }
      if (typeof args.status === "string") {
        try {
          doc = r.kern.bblZetStatus(doc, args.status as PlanStatus, oppervlakteVan(stand, doc), r.normpakket("bbl-ruimten") ?? null);
        } catch (e) {
          return fout("CONFLICT", melding(e));
        }
      }
      r.zetBbl(b.id, doc);
      return ok({ status: doc.status, areasSheet: doc.oppervlakte ?? null, ...samenvatting(bblToetsVan(r, stand, doc)) });
    },
  },
];
