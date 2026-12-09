/**
 * Tools voor het eisenblad (store/eisenBlad.ts): een lijst toevoegen, lezen met het oordeel
 * per eis, en eisen toevoegen, wijzigen, weghalen of de hele lijst vervangen.
 *
 * De namen in de API zijn Engels; binnen de app heten de velden zoals in het bestand.
 */
import type { JsonSchema, McpBlad, McpContext, McpProjectStand, McpToolDef, McpToolResultaat } from "../contracts.ts";
import {
  isEisenBlad, leesEisenLijst, lijstOordeel, nieuwEisId, telOordelen,
  type Eis, type EisenLijst, type EisOordeel, type EisReden, type EisUitkomst, type Vergelijking,
} from "../../store/eisenBlad.ts";
import { isLosBlad } from "../../store/spreadsheetBlad.ts";
import { eisenBijBlad, toetsLijst } from "../../rekenen/eisUitkomsten.ts";
import { jsonGetal } from "../rekenen.ts";
import { LEZEN, NIEUW, WEG, WIJZIGEN, bladUit, fout, idOptioneel, idVerplicht, objectSchema, ok, zoekBlad } from "./hulp.ts";

const STANDAARD_NAAM = "Requirements";
const MAX_EISEN = 2000;

const VERGELIJKING_API = ["<=", ">=", "=", "passes"] as const;
const naarVergelijking = (v: string): Vergelijking => (v === "passes" ? "voldoet" : (v as Vergelijking));
const vanVergelijking = (v: Vergelijking): string => (v === "voldoet" ? "passes" : v);

const OORDEEL: Record<EisOordeel, string> = { voldoet: "met", voldoetNiet: "notMet", nietGetoetst: "notChecked", open: "open" };
const REDEN: Record<EisReden, string> = {
  geenBlad: "noSheet",
  bladWeg: "sheetRemoved",
  rekenfout: "sheetError",
  geenGrootheid: "noResult",
  onbekend: "unknownResult",
  geenGrens: "noLimit",
  geenOordeel: "noVerdict",
  bladNietGetoetst: "sheetNotChecked",
  eenheid: "unitMismatch",
};

/** De velden van één eis zoals de API ze noemt. */
const eisVelden: Record<string, JsonSchema> = {
  code: { type: "string", description: "The number of the requirement as its source names it, e.g. E-012 or 4.3.2." },
  text: { type: "string", description: "The requirement in words." },
  source: { type: "string", description: "Where the requirement comes from: document and clause." },
  sheetId: { type: "string", description: "Id of the calculation sheet that proves the requirement (from sheets_list). Empty: not linked yet." },
  result: { type: "string", description: "Name of the result in that sheet (a name from the calculation text, see the values of sheet_evaluate), or UC for the governing unity check. Not used with comparison passes." },
  comparison: { type: "string", enum: [...VERGELIJKING_API], description: "<=, >= or = against limit, or passes: the sheet's own verdict." },
  limit: { type: ["string", "number"], description: "The limit as a number, in unit. Not used with comparison passes." },
  unit: { type: "string", description: "Unit of the limit, e.g. kN, mm, kN m or N/mm^2. The value from the sheet is converted to it. Empty: the limit is in the unit the sheet gives the result in (valueUnit in requirements_get)." },
};

const requirementId: JsonSchema = { type: "string", minLength: 1, description: "Id of the requirement within its list (from requirements_get)." };

/** Het eisenblad uit de argumenten; een ander blad is een fout. */
function lijstUit(args: Record<string, unknown>, ctx: McpContext): { blad: McpBlad; lijst: EisenLijst; stand: McpProjectStand } | { fout: McpToolResultaat } {
  const gevonden = bladUit(args, ctx, true);
  if ("fout" in gevonden) return gevonden;
  if (!isEisenBlad(gevonden.blad)) return { fout: fout("VALIDATION", `Sheet "${gevonden.blad.naam}" is not a requirements sheet (see sheets_list, kind requirements).`) };
  return { blad: gevonden.blad, lijst: gevonden.blad.eisen ?? { eisen: [] }, stand: gevonden.stand };
}

/**
 * De velden uit de argumenten over een bestaande eis heen. Geeft een foutmelding als een veld
 * niet klopt: een blad dat niet bestaat of niet rekent, een onbekende vergelijking.
 */
function metVelden(basis: Eis, args: Record<string, unknown>, stand: McpProjectStand): Eis | string {
  const e = { ...basis };
  const tekst = (naam: string): string | undefined | null => (args[naam] === undefined ? undefined : typeof args[naam] === "string" ? (args[naam] as string) : null);
  for (const [api, veld] of [["code", "code"], ["text", "tekst"], ["source", "bron"], ["result", "grootheid"], ["unit", "eenheid"]] as const) {
    const w = tekst(api);
    if (w === null) return `${api} must be a string.`;
    if (w !== undefined) e[veld] = w;
  }
  if (args.limit !== undefined) {
    if (typeof args.limit !== "string" && typeof args.limit !== "number") return "limit must be a string or a number.";
    e.grens = String(args.limit);
  }
  if (args.comparison !== undefined) {
    if (!(VERGELIJKING_API as readonly unknown[]).includes(args.comparison)) return `comparison must be one of ${VERGELIJKING_API.join(", ")}.`;
    e.vergelijking = naarVergelijking(args.comparison as string);
  }
  const sheetId = tekst("sheetId");
  if (sheetId === null) return "sheetId must be a string.";
  if (sheetId !== undefined) {
    if (sheetId !== "") {
      const blad = zoekBlad(stand, sheetId);
      if (!blad) return `Unknown sheet id "${sheetId}" (see sheets_list).`;
      if (isLosBlad(blad)) return `Sheet "${blad.naam}" has no calculation: a requirement links to a calculation sheet.`;
    }
    e.blad = sheetId;
  }
  return e;
}

/** Eén eis met zijn oordeel, zoals de API hem geeft. */
function eisJson(e: Eis, u: EisUitkomst, stand: McpProjectStand): Record<string, unknown> {
  const blad = e.blad ? zoekBlad(stand, e.blad) : undefined;
  return {
    id: e.id,
    code: e.code,
    text: e.tekst,
    source: e.bron,
    sheetId: e.blad,
    sheetName: blad?.naam ?? null,
    result: e.grootheid,
    comparison: vanVergelijking(e.vergelijking),
    limit: e.grens,
    unit: e.eenheid,
    value: u.waarde === null ? null : jsonGetal(u.waarde),
    valueUnit: u.waarde === null ? null : (u.eenheid ?? ""),
    verdict: OORDEEL[u.oordeel],
    ...(u.reden ? { reason: REDEN[u.reden] } : {}),
  };
}

/** De hele lijst met het oordeel per eis en over het geheel. */
function lijstJson(blad: McpBlad, lijst: EisenLijst, stand: McpProjectStand): Record<string, unknown> {
  const uitkomsten = toetsLijst(lijst, stand.gegevens, stand.exemplaren);
  const tel = telOordelen(uitkomsten);
  const geheel = lijstOordeel(uitkomsten);
  return {
    id: blad.id,
    name: blad.naam,
    verdict: geheel ? OORDEEL[geheel] : null,
    counts: { total: uitkomsten.length, met: tel.voldoet, notMet: tel.voldoetNiet, notChecked: tel.nietGetoetst, open: tel.open },
    requirements: lijst.eisen.map((e, i) => eisJson(e, uitkomsten[i], stand)),
  };
}

/** De lijst na een wijziging, vers uit de stand: zo staat er wat de app nu heeft. */
function naWijziging(ctx: McpContext, id: string): McpToolResultaat {
  const stand = ctx.omgeving.stand();
  const blad = zoekBlad(stand, id);
  return blad ? ok(lijstJson(blad, blad.eisen ?? { eisen: [] }, stand)) : fout("INTERNAL", "The requirements sheet is gone.");
}

export const EISENTOOLS: McpToolDef[] = [
  {
    name: "requirements_add",
    kind: "mutate",
    description:
      "Add a requirements sheet to the project and open it: a list of requirements (from a brief, a specification or a code), each tied to a result of a calculation sheet. " +
      "Fill it with requirement_add or requirements_set; requirements_get gives the verdict per requirement.",
    inputSchema: objectSchema({ name: { type: "string", minLength: 1, description: `Name of the sheet. Default: ${STANDAARD_NAAM}.` } }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements", status: 201 }],
    handler: (args, ctx) => {
      const naam = typeof args.name === "string" && args.name.trim() ? args.name.trim() : STANDAARD_NAAM;
      const id = ctx.omgeving.acties.voegEisenToe(naam, { eisen: [] });
      return naWijziging(ctx, id);
    },
  },

  {
    name: "requirements_get",
    kind: "read",
    description:
      "Read a requirements sheet: every requirement with the sheet and result it is checked against, the current value from that sheet (in valueUnit) and the verdict " +
      "(met, notMet, notChecked, open; reason says why a requirement is open or not checked), plus the verdict and counts of the whole list. The verdicts follow the calculation sheets as they are now.",
    inputSchema: objectSchema({ id: idOptioneel }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/sheets/{id}/requirements" }],
    handler: (args, ctx) => {
      const g = lijstUit(args, ctx);
      return "fout" in g ? g.fout : ok(lijstJson(g.blad, g.lijst, g.stand));
    },
  },

  {
    name: "requirements_for_sheet",
    kind: "read",
    description: "List the requirements, from all requirements sheets of the project, that a calculation sheet proves, each with its verdict.",
    inputSchema: objectSchema({ id: idOptioneel }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/sheets/{id}/proves" }],
    handler: (args, ctx) => {
      const g = bladUit(args, ctx, true);
      if ("fout" in g) return g.fout;
      const eisen = eisenBijBlad(g.blad.id, g.stand.gegevens, g.stand.exemplaren);
      return ok({
        id: g.blad.id,
        name: g.blad.naam,
        requirements: eisen.map((b) => ({ listId: b.lijstId, listName: b.lijstNaam, ...eisJson(b.eis, b.uitkomst, g.stand) })),
      });
    },
  },

  {
    name: "requirement_add",
    kind: "mutate",
    description:
      "Add one requirement to a requirements sheet. Link it with sheetId and result (a name from the sheet, or UC) and give comparison and limit; " +
      "or use comparison passes to take the sheet's own verdict. Fields left out stay empty and the requirement stays open. Returns the list with the verdicts.",
    inputSchema: objectSchema({ id: idVerplicht, ...eisVelden }, ["id"]),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/sheets/{id}/requirements", status: 201 }],
    handler: (args, ctx) => {
      const g = lijstUit(args, ctx);
      if ("fout" in g) return g.fout;
      if (g.lijst.eisen.length >= MAX_EISEN) return fout("VALIDATION", `A requirements sheet holds at most ${MAX_EISEN} requirements.`);
      const leeg: Eis = { id: nieuwEisId(new Set(g.lijst.eisen.map((e) => e.id))), code: "", tekst: "", bron: "", blad: "", grootheid: "", vergelijking: "<=", grens: "", eenheid: "" };
      const eis = metVelden(leeg, args, g.stand);
      if (typeof eis === "string") return fout("VALIDATION", eis);
      const lijst = leesEisenLijst({ eisen: [...g.lijst.eisen, eis] })!;
      ctx.omgeving.acties.zetEisen(g.blad.id, lijst);
      const r = naWijziging(ctx, g.blad.id);
      return r.ok ? ok({ requirementId: eis.id, ...r.data }) : r;
    },
  },

  {
    name: "requirement_update",
    kind: "mutate",
    description: "Change fields of one requirement; fields left out keep their value. Returns the list with the verdicts.",
    inputSchema: objectSchema({ id: idVerplicht, requirementId, ...eisVelden }, ["id", "requirementId"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/sheets/{id}/requirements/{requirementId}" }],
    handler: (args, ctx) => {
      const g = lijstUit(args, ctx);
      if ("fout" in g) return g.fout;
      const oud = g.lijst.eisen.find((e) => e.id === args.requirementId);
      if (!oud) return fout("NOT_FOUND", `Unknown requirement id "${String(args.requirementId)}" (see requirements_get).`);
      const eis = metVelden(oud, args, g.stand);
      if (typeof eis === "string") return fout("VALIDATION", eis);
      const lijst = leesEisenLijst({ eisen: g.lijst.eisen.map((e) => (e.id === oud.id ? eis : e)) })!;
      ctx.omgeving.acties.zetEisen(g.blad.id, lijst);
      return naWijziging(ctx, g.blad.id);
    },
  },

  {
    name: "requirement_remove",
    kind: "mutate",
    description: "Remove one requirement from a requirements sheet. Returns the list with the verdicts.",
    inputSchema: objectSchema({ id: idVerplicht, requirementId }, ["id", "requirementId"]),
    annotations: WEG,
    rest: [{ method: "DELETE", path: "/sheets/{id}/requirements/{requirementId}" }],
    handler: (args, ctx) => {
      const g = lijstUit(args, ctx);
      if ("fout" in g) return g.fout;
      if (!g.lijst.eisen.some((e) => e.id === args.requirementId)) return fout("NOT_FOUND", `Unknown requirement id "${String(args.requirementId)}" (see requirements_get).`);
      ctx.omgeving.acties.zetEisen(g.blad.id, { eisen: g.lijst.eisen.filter((e) => e.id !== args.requirementId) });
      return naWijziging(ctx, g.blad.id);
    },
  },

  {
    name: "requirements_set",
    kind: "mutate",
    description:
      "Replace the whole list of a requirements sheet, in the order given. A requirement with the id of an existing one keeps that id; without id it gets a new one. " +
      "Use this to load many requirements at once. Returns the list with the verdicts.",
    inputSchema: objectSchema(
      {
        id: idVerplicht,
        requirements: {
          type: "array",
          description: "The requirements, in order.",
          items: objectSchema({ id: { type: "string", description: "Id of an existing requirement to keep; leave out for a new one." }, ...eisVelden }),
        },
      },
      ["id", "requirements"],
    ),
    annotations: WEG,
    rest: [{ method: "PUT", path: "/sheets/{id}/requirements" }],
    handler: (args, ctx) => {
      const g = lijstUit(args, ctx);
      if ("fout" in g) return g.fout;
      if (!Array.isArray(args.requirements)) return fout("VALIDATION", "requirements must be an array.");
      if (args.requirements.length > MAX_EISEN) return fout("VALIDATION", `A requirements sheet holds at most ${MAX_EISEN} requirements.`);
      const bezet = new Set<string>();
      const eisen: Eis[] = [];
      for (const [i, ruw] of args.requirements.entries()) {
        if (!ruw || typeof ruw !== "object" || Array.isArray(ruw)) return fout("VALIDATION", `requirements[${i}] must be an object.`);
        const r = ruw as Record<string, unknown>;
        const oud = typeof r.id === "string" ? g.lijst.eisen.find((e) => e.id === r.id) : undefined;
        const id = typeof r.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(r.id) && !bezet.has(r.id) ? r.id : "";
        const basis: Eis = oud && id ? oud : { id, code: "", tekst: "", bron: "", blad: "", grootheid: "", vergelijking: "<=", grens: "", eenheid: "" };
        const eis = metVelden(basis, r, g.stand);
        if (typeof eis === "string") return fout("VALIDATION", `requirements[${i}]: ${eis}`);
        if (eis.id) bezet.add(eis.id);
        eisen.push(eis);
      }
      // Wie nog geen id heeft, krijgt er een dat geen ander heeft.
      for (const e of eisen) {
        if (!e.id) {
          e.id = nieuwEisId(bezet);
          bezet.add(e.id);
        }
      }
      ctx.omgeving.acties.zetEisen(g.blad.id, leesEisenLijst({ eisen })!);
      return naWijziging(ctx, g.blad.id);
    },
  },
];
