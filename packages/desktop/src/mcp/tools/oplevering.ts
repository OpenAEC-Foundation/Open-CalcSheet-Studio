/**
 * Tools voor het opleverdossier: een dossier samenstellen uit projectgegevens, model, bestek
 * en programma van eisen, de stand lezen, stukken bijwerken en de vragen beantwoorden die
 * bepalen welke stukken nodig zijn. De regels staan in de Rust-kern. Wat de assistent zet,
 * krijgt herkomst `ai`; "gecontroleerd" is aan de gebruiker.
 */
import type { McpContext, McpProjectStand, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { Context, DossierStuk, Ontvanger, OpleverDossier, PlanStatus, StukSoort, StukStatus, Toepassing, Uitslag } from "../../requirements/typen.ts";
import { isPlanBlad } from "../../store/planBlad.ts";
import { isPveBlad } from "../../store/pveBlad.ts";
import { ONTVANGERS, STUKSOORTEN, UITSLAGEN, isOpleverBlad, nieuwStuk } from "../../store/opleverBlad.ts";
import { LEZEN, NIEUW, WIJZIGEN, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "Handover files are not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

function blad(ctx: McpContext, id: unknown): { id: string; doc: OpleverDossier; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of a handover file sheet (see requirements_context or sheets_list).");
  const b = zoekBlad(ctx.omgeving.stand(), id);
  if (!b) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isOpleverBlad(b) || !b.oplevering) return fout("VALIDATION", `Sheet "${b.naam}" is not a handover file.`);
  return { id, doc: b.oplevering, naam: b.naam };
}

function context(r: McpRequirements, stand: McpProjectStand): Context {
  const gegevens = Object.fromEntries(Object.entries(stand.gegevens).filter((e): e is [string, string] => typeof e[1] === "string"));
  return { gegevens, feiten: r.model().feiten ?? null };
}

/** Samenstellen met alles wat het project heeft: gegevens, feiten, bestek, programma van eisen en modelelementen. */
export function dossierUitProject(r: McpRequirements, stand: McpProjectStand, bestaand: OpleverDossier | null): OpleverDossier {
  const bestek = stand.exemplaren.find((e) => isPlanBlad(e) && e.plan?.bibliotheek === "bestek")?.plan ?? null;
  const pve = stand.exemplaren.find((e) => isPveBlad(e))?.pve ?? null;
  return r.kern.opleverSamenstellen({ context: context(r, stand), bestek, pve, elementen: r.elementen(), bestaand });
}

function samenvatting(r: McpRequirements, stand: McpProjectStand, doc: OpleverDossier) {
  const o = r.kern.opleverOverzicht(doc);
  return {
    count: o.telling,
    progress: o.voortgang,
    complete: o.compleet,
    perPart: o.perBouwdeel,
    perRecipient: o.perOntvanger,
    warnings: o.meldingen,
    questions: r.kern.opleverVragen(doc, context(r, stand)),
  };
}

const kortStuk = (s: DossierStuk) => ({
  id: s.id, part: s.bouwdeel, title: s.titel, description: s.omschrijving, kind: s.soort, for: s.voor, required: s.verplicht,
  applies: s.toepassing, reason: s.reden, status: s.status, result: s.uitslag ?? null, responsible: s.verantwoordelijke, date: s.datum,
  evidence: s.bewijs, note: s.opmerking, specification: s.bestek, designBrief: s.pve, modelElements: s.koppelingen.length, origin: s.herkomst, own: s.eigen,
});

export const OPLEVERTOOLS: McpToolDef[] = [
  {
    name: "handover_create",
    kind: "mutate",
    description:
      "Add a handover file (opleverdossier) sheet, composed from the library of handover documents (with conditions on project data and the IFC model), the applicable specification paragraphs and the design brief requirements checked at handover. Returns the sheet id, the state per building part and recipient, and the questions that decide which documents are needed (e.g. gegeven:wkb_gevolgklasse, gegeven:opdrachtgever_consument).",
    inputSchema: objectSchema({ name: { type: "string" } }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/handover" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const stand = ctx.omgeving.stand();
      const doc = dossierUitProject(r, stand, null);
      const id = r.voegOpleveringToe(typeof args.name === "string" && args.name ? args.name : undefined, doc);
      return ok({ id, items: doc.stukken.filter((s) => s.toepassing !== "nee").length, ...samenvatting(r, stand, doc) });
    },
  },
  {
    name: "handover_read",
    kind: "read",
    description:
      "A handover file: per item the building part, title, kind, recipients (opdrachtgever, bevoegd_gezag, beheerder), whether it is required, whether it applies and why, its status (ontbreekt, aangevraagd, ontvangen, gecontroleerd), the inspection result, the evidence, and its links to the specification, the design brief and the model; with the totals, warnings and open questions. Pass openOnly to list only items that apply and are not checked yet.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, openOnly: { type: "boolean" } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/handover/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stukken = args.openOnly === true ? b.doc.stukken.filter((s) => s.toepassing !== "nee" && s.status !== "gecontroleerd") : b.doc.stukken;
      return ok({ id: b.id, name: b.naam, status: b.doc.status, handoverDate: b.doc.opleverdatum, parts: b.doc.bouwdelen, items: stukken.map(kortStuk), ...samenvatting(r, ctx.omgeving.stand(), b.doc) });
    },
  },
  {
    name: "handover_item_set",
    kind: "mutate",
    description:
      "Change a handover item (by item id) or add one (without item id, then title and part are needed). Set what you know for sure: status (ontbreekt, aangevraagd, ontvangen; only the user marks an item gecontroleerd), the inspection result (goedgekeurd, met_voorbehoud, afgekeurd, or null), who is responsible, the date, a note, evidence as a reference (file path, link or document number), and whether the item applies (ja, nee, onbekend) when the user says so.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1, description: "Handover file sheet id." },
      item: { type: "string", description: "Item id; omit to add an item." },
      title: { type: "string" },
      description: { type: "string" },
      part: { type: "string", description: "Building part id, e.g. algemeen, fundering, installaties-e (see handover_read parts)." },
      kind: { type: "string", enum: [...STUKSOORTEN] },
      for: { type: "array", items: { type: "string", enum: [...ONTVANGERS] } },
      required: { type: "boolean" },
      applies: { type: "string", enum: ["ja", "nee", "onbekend"] },
      status: { type: "string", enum: ["ontbreekt", "aangevraagd", "ontvangen"] },
      result: { type: ["string", "null"], enum: [...UITSLAGEN, null] },
      responsible: { type: "string" },
      date: { type: "string", description: "YYYY-MM-DD" },
      note: { type: "string" },
      evidence: { type: "string", description: "A reference to add as evidence: file path, link or document number." },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/handover/{id}/items" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const bestaand = typeof args.item === "string" && args.item ? b.doc.stukken.find((s) => s.id === args.item) : undefined;
      if (typeof args.item === "string" && args.item && !bestaand) return fout("NOT_FOUND", `No item "${args.item}" in this handover file.`);
      if (!bestaand && (typeof args.title !== "string" || !args.title.trim())) return fout("VALIDATION", "Pass a title for the new item.");
      const deel = typeof args.part === "string" ? args.part : undefined;
      if (deel && !b.doc.bouwdelen.some((x) => x.id === deel)) return fout("VALIDATION", `Unknown building part "${deel}". Parts: ${b.doc.bouwdelen.map((x) => x.id).join(", ")}.`);
      const s: DossierStuk = structuredClone(bestaand ?? { ...nieuwStuk(deel ?? "algemeen", String(args.title)), herkomst: "ai" as const });
      const aangepast = new Set(s.aangepast);
      const zet = <K extends keyof DossierStuk>(veld: K, waarde: DossierStuk[K], bron = true) => {
        s[veld] = waarde;
        if (bron && bestaand) aangepast.add(veld);
      };
      if (typeof args.title === "string") zet("titel", args.title);
      if (typeof args.description === "string") zet("omschrijving", args.description);
      if (deel) zet("bouwdeel", deel);
      if (STUKSOORTEN.includes(args.kind as StukSoort)) zet("soort", args.kind as StukSoort);
      if (Array.isArray(args.for)) zet("voor", args.for.filter((v): v is Ontvanger => ONTVANGERS.includes(v as Ontvanger)));
      if (typeof args.required === "boolean") zet("verplicht", args.required);
      if (typeof args.applies === "string") {
        s.toepassing = args.applies as Toepassing;
        s.handmatig = true;
        s.reden = "Gekozen via de assistent.";
      }
      if (typeof args.status === "string") s.status = args.status as StukStatus;
      if (args.result === null) delete s.uitslag;
      else if (UITSLAGEN.includes(args.result as Uitslag)) s.uitslag = args.result as Uitslag;
      if (typeof args.responsible === "string") s.verantwoordelijke = args.responsible;
      if (typeof args.date === "string") s.datum = args.date;
      if (typeof args.note === "string") s.opmerking = args.note;
      if (typeof args.evidence === "string" && args.evidence.trim()) {
        const w = args.evidence.trim();
        s.bewijs = [...s.bewijs, { naam: w.split(/[\\/]/).pop() || w, verwijzing: w }];
      }
      s.aangepast = [...aangepast];
      const doc: OpleverDossier = { ...b.doc, stukken: bestaand ? b.doc.stukken.map((x) => (x.id === s.id ? s : x)) : [...b.doc.stukken, s] };
      r.zetOplevering(b.id, doc);
      return ok({ item: kortStuk(s), ...samenvatting(r, ctx.omgeving.stand(), doc) });
    },
  },
  {
    name: "handover_recompose",
    kind: "mutate",
    description:
      "Compose the handover file again from the current project data, model, specification and design brief: new items are added and applicability is updated; status, results, evidence, notes, own items and chosen applicability stay. Use it after answering a question with requirements_project_set.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/handover/{id}/recompose" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      const doc = dossierUitProject(r, stand, b.doc);
      r.zetOplevering(b.id, doc);
      return ok({ items: doc.stukken.filter((s) => s.toepassing !== "nee").length, ...samenvatting(r, stand, doc) });
    },
  },
  {
    name: "handover_status_set",
    kind: "mutate",
    description: "Set the status of a handover file. Definitief and ingediend are refused while it is undecided whether items are needed, a required item is not checked, or an inspection failed; only set them when the user asks.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, status: { type: "string", enum: ["concept", "ter_beoordeling", "definitief", "ingediend"] } }, ["id", "status"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/handover/{id}/status" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      try {
        const doc = r.kern.opleverZetStatus(b.doc, args.status as PlanStatus);
        r.zetOplevering(b.id, doc);
        return ok({ status: doc.status });
      } catch (e) {
        return fout("CONFLICT", melding(e));
      }
    },
  },
];
