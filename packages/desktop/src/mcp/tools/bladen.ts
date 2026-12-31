/**
 * Tools voor de bladen: modules, toevoegen, lezen, invoer, doorrekenen,
 * volgorde, PDF-bladen, formules invoegen en losse teksten doorrekenen.
 */
import type { JsonSchema, McpBlad, McpContext, McpToolDef } from "../contracts.ts";
import { BLAD_BEELD_MAX_AANTAL, BLAD_BEELD_NAAM, beeldInfo, maakBeeldData } from "@ifc-calc/core";
import { projectScope } from "../../store/projectGegevens.ts";
import { bibliotheek, moduleCatalogus, modulesPerTemplate, normLabels, type TreeNode } from "../../components/calc/projectTree.ts";
import { onder } from "../../store/bladBoom.ts";
import { isPdfBlad, base64Bytes, bladnaamVoor } from "../../store/pdfBijlage.ts";
import { isLosBlad, isSpreadsheetBlad } from "../../store/spreadsheetBlad.ts";
import { isMarkdownBlad } from "../../store/markdownBlad.ts";
import { isGraafBlad } from "../../store/graafBlad.ts";
import { isEisenBlad } from "../../store/eisenBlad.ts";
import { isTekenBlad } from "../../store/tekenBlad.ts";
import { isJupyterBlad } from "../../store/jupyterBlad.ts";
import { isMarimoBlad } from "../../store/marimoBlad.ts";
import { CANVAS_BLAD, klemOpVel, leesEenheden, opRaster, schrijfEenheden } from "../../store/canvasBlad.ts";
import { codeVan } from "../../components/ribbon/formules.ts";
import { alleFormules } from "../../store/library.ts";
import { jsonGetal, regels, prijzenVan, rekenDoor, ucWaarden, type Doorrekening } from "../rekenen.ts";
import { toetsHashes, toetsingenNu } from "../../rekenen/toetsCache.ts";
import {
  LEEG_BLAD, LEEG_BLAD_NAAM, LEEG_BLAD_TEKST, LEZEN, NIEUW, WEG, WIJZIGEN,
  alsTekst, bekendeUitkomst, bladSoort, bladUit, fout, geenBlad, geenPdfBlad, idOptioneel, idVerplicht, invoerJson,
  kiesKeuze, korteNaam, objectSchema, ok, pdfUit, rekenBlad, resultaatJson, ruimUitkomstenOp, tekstOfGetal,
  veldenVan, veldMetNaam, vergeetBlad, waardenVoorTekst, zoekBlad,
} from "./hulp.ts";

/** Het blad waarvan sheet_choose_sizes de uitslag nog moet geven. */
let matenLoopt: string | null = null;

/** `sheetId` mag ook, voor de beeldtools: dan is dat de id. */
const metId = (args: Record<string, unknown>) =>
  typeof args.id !== "string" && typeof args.sheetId === "string" ? { ...args, id: args.sheetId } : args;

/** Een blad in een lijst: id, naam, soort, en de UC als die bekend is. */
function bladRegel(b: McpBlad, actief: string, module: string | null, r: ReturnType<typeof bekendeUitkomst>, error?: string): Record<string, unknown> {
  return {
    id: b.id,
    ...(b.ref ? { ref: b.ref } : {}),
    ...(b.ouder ? { parent: b.ouder } : {}),
    name: b.naam,
    templateId: b.templateId,
    kind: bladSoort(b),
    module,
    active: b.id === actief,
    evaluated: r !== null,
    uc: r ? jsonGetal(r.uc) : null,
    passes: r ? r.voldoet : null,
    ...(error ? { error } : {}),
  };
}

const pdfBron: Record<string, JsonSchema> = {
  path: { type: "string", minLength: 1, description: "Path of a PDF file on this computer (desktop app only)." },
  base64: { type: "string", minLength: 1, description: "The PDF file as base64 (a data: prefix is allowed)." },
  fileName: { type: "string", description: "File name to store with the PDF. Default: the name in path, or document.pdf." },
  force: { type: "boolean", description: "Allow a PDF above 20 MB." },
};

export const BLADTOOLS: McpToolDef[] = [
  {
    name: "modules_list",
    kind: "read",
    description:
      "List the calculation modules and library sheets that can be added with sheet_add (templateId and name), including modules installed from the online module library. " +
      "status: 'gereed' = checked against reference sheets, 'controleren' = verification present but not yet checked, 'raming' = quantity estimate only, 'concept' = input and drawing only. " +
      "standards: the standards the calculation text uses, one per entry (e.g. 'NEN-EN 1992-1-1'), with 'NB' when it uses the Dutch national annexes. " +
      "To start an empty sheet with your own calculation text, call sheet_add without templateId.",
    inputSchema: objectSchema({}),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/modules" }],
    handler: (_args, ctx) => {
      const geinstalleerd = ctx.omgeving.bibliotheek.geinstalleerd();
      const gezien = new Set<string>();
      const modules: Record<string, unknown>[] = [];
      const loop = (nodes: TreeNode[], categorie: string, soort: "module" | "library") => {
        for (const n of nodes) {
          if (n.kind === "item") {
            if (!n.templateId || gezien.has(n.templateId)) continue;
            gezien.add(n.templateId);
            modules.push({
              templateId: n.templateId,
              name: ctx.omgeving.moduleNaam(n.templateId) ?? n.label,
              category: categorie,
              kind: soort,
              ...(n.status ? { status: n.status } : {}),
              published: n.gepubliceerd === true,
              // Een module uit de online bibliotheek brengt haar eigen normen mee (moduleBibliotheek.ts).
              standards: normLabels(modulesPerTemplate[n.templateId]?.normen ?? n.normen),
              fromLibrary: n.templateId in geinstalleerd,
              available: ctx.omgeving.sjabloon(n.templateId) !== undefined,
            });
          } else {
            loop(n.children, n.kind === "category" ? ctx.omgeving.groepNaam(n.id, n.label) : categorie, soort);
          }
        }
      };
      loop(moduleCatalogus, "Algemeen", "module");
      loop(bibliotheek, "Bibliotheek", "library");
      // Uit de online bibliotheek geïnstalleerd en niet in de vaste catalogus.
      for (const [id, info] of Object.entries(modulesPerTemplate)) {
        if (gezien.has(id)) continue;
        modules.push({
          templateId: id,
          name: ctx.omgeving.moduleNaam(id) ?? info.label,
          category: info.categorie,
          kind: "module",
          ...(info.status ? { status: info.status } : {}),
          published: geinstalleerd[id]?.gepubliceerd === true,
          standards: normLabels(info.normen),
          fromLibrary: id in geinstalleerd,
          available: ctx.omgeving.sjabloon(id) !== undefined,
        });
      }
      return ok({ modules });
    },
  },

  {
    name: "sheets_list",
    kind: "read",
    description:
      "List the sheets of the project in order (id, ref, parent, name, kind calculation/pdf/spreadsheet/markdown/graph/drawing/jupyter/marimo/requirements, module, active, UC and verdict when known). parent is the ref of the sheet above it: a component such as a dormer is a tree of sheets. " +
      "UC is reported for sheets evaluated through this API with their current input; pass evaluate=true to compute every sheet now.",
    inputSchema: objectSchema({
      evaluate: { type: "boolean", description: "Compute every calculation sheet now (a large sheet can take a second or more). Default false." },
    }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/sheets" }],
    handler: (args, ctx) => ok({ sheets: lijstVan(ctx, args.evaluate === true) }),
  },

  {
    name: "sheet_add",
    kind: "mutate",
    description:
      "Add a calculation sheet to the project and open it. Either pass templateId (from modules_list) to insert that module, templateId \"canvas\" for a canvas sheet (formulas as free-standing units, see units), or omit it to add an empty sheet, optionally with your own calculation text in source. " +
      "name sets the sheet name (default: the module name with a number). A component module (a dormer, for example) adds several linked sheets at once: the top sheet is returned, the ones below it in children. Returns the new sheet id and its input fields.",
    inputSchema: objectSchema({
      templateId: { type: "string", minLength: 1, description: "Module to insert (see modules_list). Omit for an empty sheet." },
      name: { type: "string", minLength: 1, description: "Name of the new sheet." },
      source: { type: "string", description: "Calculation text of an empty sheet. Not allowed together with templateId, except with templateId \"canvas\"." },
      units: {
        type: "array",
        description:
          "Only with templateId \"canvas\": the units to place on the canvas sheet. Each unit is a piece of calculation text at a position in millimetres from the top-left corner of the sheet (snapped to a 5 mm grid). Units are calculated by position: top to bottom, then left to right; a variable exists for everything placed lower.",
        items: objectSchema({
          x: { type: "number", description: "Millimetres from the left edge." },
          y: { type: "number", description: "Millimetres from the top; a new page starts every 245 mm (the first after 220 mm)." },
          text: { type: "string", minLength: 1, description: "Calculation text of this unit." },
        }, ["x", "y", "text"]),
      },
    }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/sheets", status: 201 }],
    handler: (args, ctx) => {
      const templateId = typeof args.templateId === "string" ? args.templateId : null;
      const naam = typeof args.name === "string" ? args.name.trim() : "";
      let bron: string;
      let basis: string;
      let tid: string;
      const eenheden = Array.isArray(args.units) ? (args.units as { x: number; y: number; text: string }[]) : null;
      if (eenheden && templateId !== CANVAS_BLAD) return fout("VALIDATION", 'units is only allowed with templateId "canvas".');
      if (templateId === CANVAS_BLAD) {
        // Een canvas-blad: gewone rekentekst met per eenheid een merkteken voor de plek (store/canvasBlad.ts).
        if (eenheden && typeof args.source === "string") return fout("VALIDATION", "Pass either units or source, not both.");
        bron = eenheden
          ? schrijfEenheden(eenheden.map((e, i) => {
            const plek = klemOpVel(opRaster(e.x), opRaster(e.y));
            return { id: `e${i + 1}`, x: plek.x, y: plek.y, tekst: e.text };
          }))
          : typeof args.source === "string" ? args.source : "";
        basis = "Canvas";
        tid = CANVAS_BLAD;
      } else if (templateId !== null && templateId !== LEEG_BLAD) {
        if (typeof args.source === "string") return fout("VALIDATION", "Pass either templateId or source, not both. Use sheet_set_source afterwards to change the text.");
        const sjabloon = ctx.omgeving.sjabloon(templateId);
        if (sjabloon === undefined) {
          return fout("NOT_FOUND", `Unknown templateId "${templateId}". Call modules_list for the available modules.`);
        }
        bron = sjabloon;
        basis = korteNaam(ctx.omgeving.moduleNaam(templateId) ?? templateId);
        tid = templateId;
      } else {
        bron = typeof args.source === "string" ? args.source : LEEG_BLAD_TEKST;
        basis = LEEG_BLAD_NAAM;
        tid = LEEG_BLAD;
      }
      const id = ctx.omgeving.acties.voegToe(tid, basis, bron);
      let blad = zoekBlad(ctx.omgeving.stand(), id);
      if (naam && blad && blad.naam !== naam) {
        ctx.omgeving.acties.hernoem(id, naam);
        blad = zoekBlad(ctx.omgeving.stand(), id);
      }
      const { velden, fout: leesfout } = veldenVan(bron);
      const alle = ctx.omgeving.stand().exemplaren;
      const eronder = blad ? onder(alle, blad) : [];
      return ok({
        id,
        name: blad?.naam ?? naam,
        templateId: tid,
        ...(eronder.length ? { children: eronder.map((k) => ({ id: k.id, ref: k.ref, parent: k.ouder, name: k.naam })) } : {}),
        ...(tid === CANVAS_BLAD ? { units: leesEenheden(bron).map((e) => ({ id: e.id, x: e.x, y: e.y, text: e.tekst })) } : {}),
        inputs: velden.map((v) => invoerJson(v, blad?.waarden ?? {})),
        ...(leesfout ? { parseError: leesfout } : {}),
      });
    },
  },

  {
    name: "sheet_add_pdf",
    kind: "mutate",
    description:
      "Add a PDF sheet: a PDF file (e.g. a supplier calculation or a FEM report) that sits between the calculation sheets and goes into the structural report. " +
      "Pass path (a PDF on this computer) or base64. name defaults to the file name without .pdf.",
    inputSchema: objectSchema({ ...pdfBron, name: { type: "string", minLength: 1, description: "Name of the new sheet." } }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/sheets/pdf", status: 201 }],
    handler: async (args, ctx) => {
      const gelezen = await pdfUit(args, ctx);
      if ("fout" in gelezen) return gelezen.fout;
      const naam = typeof args.name === "string" && args.name.trim() ? args.name.trim() : bladnaamVoor(gelezen.pdf.bestandsnaam);
      const id = ctx.omgeving.acties.voegPdfToe(naam, gelezen.pdf);
      const blad = zoekBlad(ctx.omgeving.stand(), id);
      return ok({ id, name: blad?.naam ?? naam, fileName: gelezen.pdf.bestandsnaam, bytes: base64Bytes(gelezen.pdf.data) });
    },
  },

  {
    name: "sheet_get",
    kind: "read",
    description:
      "Read one sheet: its calculation text (source), its input fields (input fields and choice lists, with current value, unit and options) and, unless evaluate=false, the outcome: title, norm, governing UC (UC_max), verdict (passes) and every UC value. " +
      "For a PDF sheet: the file name and size.",
    inputSchema: objectSchema({
      id: idOptioneel,
      evaluate: { type: "boolean", description: "Compute the sheet to report the outcome (a large sheet can take a second). Default true." },
    }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/sheets/{id}" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, true);
      if ("fout" in gevonden) return gevonden.fout;
      const { blad, stand } = gevonden;
      const basis = {
        id: blad.id,
        name: blad.naam,
        templateId: blad.templateId,
        kind: bladSoort(blad),
        module: ctx.omgeving.moduleNaam(blad.templateId),
        active: blad.id === stand.activeId,
        position: stand.exemplaren.indexOf(blad),
      };
      if (isPdfBlad(blad)) {
        return ok({ ...basis, pdf: blad.pdf ? { fileName: blad.pdf.bestandsnaam, bytes: base64Bytes(blad.pdf.data) } : null });
      }
      if (isSpreadsheetBlad(blad)) {
        return ok({ ...basis, spreadsheet: blad.xlsx ? { fileName: blad.xlsx.bestandsnaam, bytes: base64Bytes(blad.xlsx.data) } : null });
      }
      if (isMarkdownBlad(blad)) {
        return ok({ ...basis, markdown: blad.md ? { fileName: blad.md.bestandsnaam, text: blad.md.tekst } : null });
      }
      if (isGraafBlad(blad)) {
        return ok({ ...basis, graph: blad.graaf ?? null });
      }
      if (isEisenBlad(blad)) {
        return ok({ ...basis, requirements: blad.eisen?.eisen ?? [] });
      }
      if (isTekenBlad(blad)) {
        const vel = blad.tekenvel;
        return ok({
          ...basis,
          drawing: vel ? { paper: vel.formaat, orientation: vel.ligging, views: vel.views.map((v) => ({ title: v.titel, scale: v.schaal, shapes: v.elementen.length })) } : null,
        });
      }
      if (isJupyterBlad(blad)) {
        return ok({ ...basis, jupyter: blad.jupyter ? { fileName: blad.jupyter.bestandsnaam, bytes: base64Bytes(blad.jupyter.data) } : null });
      }
      if (isMarimoBlad(blad)) {
        return ok({ ...basis, marimo: blad.marimo ? { fileName: blad.marimo.bestandsnaam, code: blad.marimo.code } : null });
      }
      const { velden, fout: leesfout } = veldenVan(blad.source);
      const veldnamen = new Set(velden.map((v) => v.naam));
      const data: Record<string, unknown> = {
        ...basis,
        source: blad.source,
        inputs: velden.map((v) => invoerJson(v, blad.waarden)),
        otherValues: Object.fromEntries(Object.entries(blad.waarden).filter(([k]) => !veldnamen.has(k))),
      };
      if (leesfout) data.parseError = leesfout;
      if (args.evaluate !== false) {
        const uitkomst = rekenBlad(blad, stand.gegevens, stand.exemplaren);
        data.result = uitkomst.ok
          ? { ...resultaatJson(uitkomst.d.resultaat), ucValues: ucWaarden(uitkomst.d.getallen) }
          : { error: uitkomst.fout };
      }
      return ok(data);
    },
  },

  {
    name: "sheet_set_source",
    kind: "mutate",
    description: "Replace the calculation text of a sheet. Input values already entered stay as they are. Undoable (undo). Returns the input fields of the new text.",
    inputSchema: objectSchema({ id: idVerplicht, source: { type: "string", description: "The new calculation text." } }, ["id", "source"]),
    annotations: WEG,
    rest: [{ method: "PUT", path: "/sheets/{id}/source" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const pdf = geenPdfBlad(gevonden.blad);
      if (pdf) return pdf;
      const source = String(args.source);
      ctx.omgeving.acties.zetBron(gevonden.blad.id, source);
      const { velden, fout: leesfout } = veldenVan(source);
      const blad = zoekBlad(ctx.omgeving.stand(), gevonden.blad.id) ?? gevonden.blad;
      return ok({
        id: blad.id,
        name: blad.naam,
        lines: source.split("\n").length,
        inputs: velden.map((v) => invoerJson(v, blad.waarden)),
        ...(leesfout ? { parseError: leesfout } : {}),
      });
    },
  },

  {
    name: "sheet_set_input",
    kind: "mutate",
    description:
      "Set input values of a sheet: an input field or a choice list (see inputs in sheet_get). Pass name and value for one value, or values as an object {name: value} for several. " +
      "For a choice list pass the option value (the option text is also accepted). Numbers may be given as number or text ('4.2' or '4,2'), in the unit of the field. Nothing is written if one value is invalid.",
    inputSchema: objectSchema(
      {
        id: idVerplicht,
        name: { type: "string", minLength: 1, description: "Input name." },
        value: { ...tekstOfGetal, description: "New value." },
        values: { type: "object", description: "Several values at once: {name: value}.", additionalProperties: tekstOfGetal },
      },
      ["id"],
    ),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/sheets/{id}/inputs" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const { blad } = gevonden;
      const pdf = geenPdfBlad(blad);
      if (pdf) return pdf;
      const gevraagd: [string, unknown][] = [];
      if (typeof args.name === "string") {
        if (args.value === undefined) return fout("VALIDATION", "Pass value together with name.");
        gevraagd.push([args.name, args.value]);
      } else if (args.value !== undefined) {
        return fout("VALIDATION", "Pass name together with value.");
      }
      if (args.values && typeof args.values === "object") gevraagd.push(...Object.entries(args.values as Record<string, unknown>));
      if (gevraagd.length === 0) return fout("VALIDATION", "Pass name and value, or values.");

      const { velden } = veldenVan(blad.source);
      // Eerst alles controleren, dan pas schrijven: geen half uitgevoerde reeks.
      const zetten: [string, string][] = [];
      for (const [naam, ruw] of gevraagd) {
        const tekst = alsTekst(ruw);
        if (tekst === null) return fout("VALIDATION", `Value of ${naam} must be a string or a number.`);
        const veld = veldMetNaam(velden, naam);
        if (!veld) {
          // Een beeld bewaart soms eigen instellingen in de invoer van het blad; die mogen ook.
          if (blad.waarden[naam] !== undefined) {
            zetten.push([naam, tekst]);
            continue;
          }
          return fout("VALIDATION", `Sheet "${blad.naam}" has no input "${naam}".`, { inputs: velden.map((v) => v.naam) });
        }
        if (veld.soort === "keuze") {
          const gekozen = kiesKeuze(veld, tekst);
          if (gekozen === null) {
            return fout("VALIDATION", `"${tekst}" is not an option of ${naam}.`, {
              options: veld.keuzes.map((k) => ({ value: k.value, text: k.text })),
            });
          }
          zetten.push([veld.naam, gekozen]);
        } else {
          zetten.push([veld.naam, tekst]);
        }
      }
      for (const [naam, waarde] of zetten) ctx.omgeving.acties.zetWaarde(blad.id, naam, waarde);
      return ok({ id: blad.id, name: blad.naam, set: Object.fromEntries(zetten) });
    },
  },

  {
    name: "sheet_set_pdf",
    kind: "mutate",
    description: "Replace the PDF file of a PDF sheet (path or base64); name and position stay.",
    inputSchema: objectSchema({ id: idVerplicht, ...pdfBron }, ["id"]),
    annotations: WEG,
    rest: [{ method: "PUT", path: "/sheets/{id}/pdf" }],
    handler: async (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      if (!isPdfBlad(gevonden.blad)) return fout("VALIDATION", `Sheet "${gevonden.blad.naam}" is not a PDF sheet.`);
      const gelezen = await pdfUit(args, ctx);
      if ("fout" in gelezen) return gelezen.fout;
      ctx.omgeving.acties.zetPdf(gevonden.blad.id, gelezen.pdf);
      return ok({ id: gevonden.blad.id, name: gevonden.blad.naam, fileName: gelezen.pdf.bestandsnaam, bytes: base64Bytes(gelezen.pdf.data) });
    },
  },

  {
    name: "sheet_set_image",
    kind: "mutate",
    description:
      "Put an image in the images of a sheet (PNG, JPEG or SVG, at most 8 MB, at most 64 images per sheet), under a name. " +
      "The calculation text shows it with the line beeld(\"name\") or beeld(\"name\"; 120) (width in mm on paper), with the title as caption. " +
      "Pass data (base64 or a data URL with base64) or path (an image file on this computer, desktop app only). An image with the same name is replaced. " +
      "Images from Open FEM Studio come from a @fembeeld block in the sheet; an image set here under such a name is replaced when the app fetches that view again.",
    inputSchema: objectSchema({
      id: idVerplicht,
      sheetId: { type: "string", minLength: 1, description: "Alias of id." },
      name: { type: "string", minLength: 1, description: "Name of the image (at most 64 characters): letters, digits and _, not starting with a digit (like a name in the calculation text)." },
      data: { type: "string", minLength: 1, description: "The image as base64, or a data URL with base64 (data:image/png;base64,…)." },
      path: { type: "string", minLength: 1, description: "Path of an image file on this computer (desktop app only)." },
      title: { type: "string", description: "Caption under the image." },
    }, ["name"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PUT", path: "/sheets/{id}/images/{name}" }],
    handler: async (args, ctx) => {
      const gevonden = bladUit(metId(args), ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const naam = String(args.name ?? "").trim();
      if (!BLAD_BEELD_NAAM.test(naam)) return fout("VALIDATION", `"${naam}" is not a valid image name: letters, digits and _, not starting with a digit, at most 64 characters.`);
      const pad = typeof args.path === "string" ? args.path : null;
      const data = typeof args.data === "string" ? args.data : null;
      if ((pad === null) === (data === null)) return fout("VALIDATION", "Pass either data or path.");
      let invoer: string;
      if (pad !== null) {
        if (!ctx.omgeving.bestanden.beschikbaar()) return fout("NOT_AVAILABLE", "Reading a file by path only works in the desktop app; pass data instead.");
        invoer = await ctx.omgeving.bestanden.leesBase64(pad);
      } else invoer = data!;
      const gemaakt = maakBeeldData(invoer);
      if ("fout" in gemaakt) return fout("VALIDATION", gemaakt.fout);
      const al = gevonden.blad.beelden ?? {};
      if (!al[naam] && Object.keys(al).length >= BLAD_BEELD_MAX_AANTAL) {
        return fout("VALIDATION", `Sheet "${gevonden.blad.naam}" already has ${BLAD_BEELD_MAX_AANTAL} images; remove one first (sheet_remove_image).`);
      }
      const titel = typeof args.title === "string" && args.title.trim() ? args.title.trim() : undefined;
      ctx.omgeving.acties.zetBeeld(gevonden.blad.id, naam, {
        data: gemaakt.data,
        bron: "api",
        datum: new Date().toISOString(),
        ...(titel ? { titel } : {}),
      });
      return ok({ id: gevonden.blad.id, name: naam, title: titel ?? null, mime: gemaakt.mime, bytes: gemaakt.bytes, replaced: !!al[naam] });
    },
  },

  {
    name: "sheet_get_images",
    kind: "read",
    description:
      "List the images of a sheet: name, title, type, size in bytes, source (fem-studio, api or user), the key of the model view it was made from, date and FEM Studio version. " +
      "Without the image data, unless includeData=true (then data is a data URL with base64). name limits the list to one image.",
    inputSchema: objectSchema({
      id: idVerplicht,
      sheetId: { type: "string", minLength: 1, description: "Alias of id." },
      name: { type: "string", minLength: 1, description: "Only this image." },
      includeData: { type: "boolean", description: "Also return the image itself as a data URL. Default false." },
    }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/sheets/{id}/images" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(metId(args), ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const beelden = gevonden.blad.beelden ?? {};
      const naam = typeof args.name === "string" ? args.name : null;
      if (naam !== null && !beelden[naam]) return fout("NOT_FOUND", `Sheet "${gevonden.blad.naam}" has no image "${naam}" (images: ${Object.keys(beelden).join(", ") || "none"}).`);
      const metData = args.includeData === true;
      const images = Object.keys(beelden).sort().filter((n) => naam === null || n === naam).map((n) => {
        const b = beelden[n];
        const info = beeldInfo(b.data);
        return {
          name: n,
          title: b.titel ?? null,
          mime: info.mime,
          bytes: info.bytes,
          source: b.bron === "gebruiker" ? "user" : b.bron,
          key: b.sleutel ?? null,
          date: b.datum || null,
          femVersion: b.versie ?? null,
          widthPx: b.breedtePx ?? null,
          heightPx: b.hoogtePx ?? null,
          ...(metData ? { data: b.data } : {}),
        };
      });
      return ok({ id: gevonden.blad.id, name: gevonden.blad.naam, images });
    },
  },

  {
    name: "sheet_remove_image",
    kind: "mutate",
    description: "Remove an image from the images of a sheet. A beeld(\"name\") line in the text then shows that the image is missing; a @fembeeld block fetches its own images again.",
    inputSchema: objectSchema({
      id: idVerplicht,
      sheetId: { type: "string", minLength: 1, description: "Alias of id." },
      name: { type: "string", minLength: 1, description: "Name of the image." },
    }, ["name"]),
    annotations: WEG,
    rest: [{ method: "DELETE", path: "/sheets/{id}/images/{name}" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(metId(args), ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const naam = String(args.name ?? "");
      if (!gevonden.blad.beelden?.[naam]) {
        return fout("NOT_FOUND", `Sheet "${gevonden.blad.naam}" has no image "${naam}" (images: ${Object.keys(gevonden.blad.beelden ?? {}).join(", ") || "none"}).`);
      }
      ctx.omgeving.acties.zetBeeld(gevonden.blad.id, naam, null);
      return ok({ id: gevonden.blad.id, name: naam, removed: true });
    },
  },

  {
    name: "sheet_rename",
    kind: "mutate",
    description: "Rename a sheet. The name shows in the project tree, the report and on the printout.",
    inputSchema: objectSchema({ id: idVerplicht, name: { type: "string", minLength: 1, description: "New name." } }, ["id", "name"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/sheets/{id}" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const naam = String(args.name).trim();
      if (!naam) return fout("VALIDATION", "name must not be empty.");
      ctx.omgeving.acties.hernoem(gevonden.blad.id, naam);
      return ok({ id: gevonden.blad.id, name: naam, previous: gevonden.blad.naam });
    },
  },

  {
    name: "sheet_duplicate",
    kind: "mutate",
    description: "Duplicate a sheet with its own copy of text and inputs, directly after the original, and open the copy. name sets the name of the copy.",
    inputSchema: objectSchema({ id: idVerplicht, name: { type: "string", minLength: 1, description: "Name of the copy." } }, ["id"]),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/sheets/{id}/duplicate", status: 201 }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const nieuw = ctx.omgeving.acties.dupliceer(gevonden.blad.id);
      if (!nieuw) return geenBlad(ctx.omgeving.stand(), gevonden.blad.id);
      const naam = typeof args.name === "string" ? args.name.trim() : "";
      if (naam) ctx.omgeving.acties.hernoem(nieuw, naam);
      const stand = ctx.omgeving.stand();
      const blad = zoekBlad(stand, nieuw);
      return ok({ id: nieuw, name: blad?.naam ?? naam, position: blad ? stand.exemplaren.indexOf(blad) : null, copyOf: gevonden.blad.id });
    },
  },

  {
    name: "sheet_move",
    kind: "mutate",
    description: "Move a sheet up or down in the project (and thus in the report and the printout). steps defaults to 1; the sheet stops at the top or bottom.",
    inputSchema: objectSchema(
      {
        id: idVerplicht,
        direction: { type: "string", enum: ["up", "down"], description: "up = towards the start of the project." },
        steps: { type: "integer", minimum: 1, maximum: 1000, description: "Number of places. Default 1." },
      },
      ["id", "direction"],
    ),
    annotations: { ...WIJZIGEN, idempotentHint: false },
    rest: [{ method: "POST", path: "/sheets/{id}/move" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const richting = args.direction === "up" ? -1 : 1;
      const stappen = typeof args.steps === "number" ? args.steps : 1;
      const id = gevonden.blad.id;
      for (let i = 0; i < stappen; i++) {
        const lijst = ctx.omgeving.stand().exemplaren;
        const plek = lijst.findIndex((e) => e.id === id);
        const doel = plek + richting;
        if (doel < 0 || doel >= lijst.length) break;
        ctx.omgeving.acties.verplaats(id, richting);
      }
      const lijst = ctx.omgeving.stand().exemplaren;
      return ok({ id, position: lijst.findIndex((e) => e.id === id), order: lijst.map((e) => e.id) });
    },
  },

  {
    name: "sheet_remove",
    kind: "mutate",
    description: "Remove a sheet from the project, with every sheet below it in the tree (see parent in sheets_list). removedCount says how many went. Undoable (undo).",
    inputSchema: objectSchema({ id: idVerplicht }, ["id"]),
    annotations: WEG,
    rest: [{ method: "DELETE", path: "/sheets/{id}" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const voor = ctx.omgeving.stand().exemplaren.length;
      ctx.omgeving.acties.verwijder(gevonden.blad.id);
      vergeetBlad(gevonden.blad.id);
      const stand = ctx.omgeving.stand();
      return ok({ removed: gevonden.blad.id, name: gevonden.blad.naam, removedCount: voor - stand.exemplaren.length, remainingSheets: stand.exemplaren.length });
    },
  },

  {
    name: "sheet_select",
    kind: "ui",
    description:
      "Open a sheet in the app so the user sees it. id is a sheet id, or 'project' for the project data form, or 'report' for the structural report. Does not change the project.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1, description: "Sheet id, 'project' or 'report'." } }, ["id"]),
    annotations: { ...LEZEN, readOnlyHint: false },
    rest: [{ method: "POST", path: "/sheets/{id}/select" }],
    handler: (args, ctx) => {
      const id = String(args.id);
      const { project, rapport } = ctx.omgeving.speciaal;
      const doel = id === "project" ? project : id === "report" || id === "rapport" ? rapport : id;
      const stand = ctx.omgeving.stand();
      if (doel !== project && doel !== rapport && !zoekBlad(stand, doel)) return geenBlad(stand, id);
      ctx.omgeving.acties.selecteer(doel);
      return ok({ selected: doel === project ? "project" : doel === rapport ? "report" : doel });
    },
  },

  {
    name: "sheet_evaluate",
    kind: "read",
    description:
      "Compute a sheet with its own inputs and the project data, and return the outcome: title, norm, governing UC (UC_max), verdict (passes), every UC value and the numbers the sheet shows (name → value in the sheet's unit). " +
      "Pass names to return only those numbers, or numbers=false to leave them out. femPending: true means checks by Open FEM Studio have no answer yet, so uc can be null; open the sheet with sheet_select and evaluate again after a few seconds.",
    inputSchema: objectSchema({
      id: idOptioneel,
      numbers: { type: "boolean", description: "Include the numbers of the sheet. Default true." },
      names: { type: "array", items: { type: "string" }, description: "Only these numbers (variable names)." },
    }),
    annotations: LEZEN,
    rest: [{ method: "POST", path: "/sheets/{id}/evaluate" }],
    handler: (args, ctx) => {
      const gevonden = bladUit(args, ctx, true);
      if ("fout" in gevonden) return gevonden.fout;
      const { blad, stand } = gevonden;
      const pdf = geenPdfBlad(blad);
      if (pdf) return pdf;
      const uitkomst = rekenBlad(blad, stand.gegevens, stand.exemplaren);
      if (!uitkomst.ok) return fout("CALC_ERROR", `Sheet "${blad.naam}" could not be computed: ${uitkomst.fout}`, { id: blad.id });
      const { nodes, resultaat, getallen } = uitkomst.d;
      const antwoorden = toetsingenNu();
      const wacht = toetsHashes(nodes).some((hash) => !(hash in antwoorden));
      const data: Record<string, unknown> = { id: blad.id, name: blad.naam, ...resultaatJson(resultaat), ...(wacht ? { femPending: true } : {}), ucValues: ucWaarden(getallen) };
      if (Array.isArray(args.names)) {
        const gevraagd = args.names.filter((n): n is string => typeof n === "string");
        data.numbers = Object.fromEntries(gevraagd.map((n) => [n, n in getallen ? jsonGetal(getallen[n]) : null]));
      } else if (args.numbers !== false) {
        data.numbers = Object.fromEntries(Object.entries(getallen).map(([n, w]) => [n, jsonGetal(w)]));
      }
      return ok(data);
    },
  },

  {
    name: "sheet_choose_sizes",
    kind: "mutate",
    description:
      "Choose the sizes of a group of sheets (e.g. a dormer or an extension with its joists, beams and foundation): for each part the lightest size that passes all checks, calculated with Open FEM Studio. Pass the top sheet of the group; a part takes part when its text has a //@maten line. " +
      "The sizes are put in the sheets as one undo step (apply=false only reports them). keep: ids of parts that keep their size. limit: the highest UC allowed (default 1). " +
      "A large group takes longer than one call: then running is true, and calling again with the same id waits for the rest. failing lists the checks that still do not pass; those need other dimensions or a choice by the engineer.",
    inputSchema: objectSchema({
      id: idOptioneel,
      limit: { type: "number", description: "Highest UC allowed. Default 1." },
      keep: { type: "array", items: { type: "string" }, description: "Ids of parts that keep their size." },
      apply: { type: "boolean", description: "Put the sizes in the sheets. Default true." },
    }),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/sheets/{id}/sizes" }],
    handler: async (args, ctx) => {
      const maten = ctx.omgeving.maten;
      if (!maten) return fout("NOT_AVAILABLE", "Choosing sizes needs the app window.");
      const gevonden = bladUit(args, ctx, true);
      if ("fout" in gevonden) return gevonden.fout;
      const { blad } = gevonden;
      const grens = typeof args.limit === "number" ? args.limit : 1;
      if (!(grens > 0)) return fout("VALIDATION", "limit must be greater than 0.");
      const delen = maten.kiesbaar(blad.id);
      if (!delen.length) return fout("VALIDATION", `Sheet "${blad.naam}" and the sheets below it have no //@maten line, so there is nothing to choose.`);
      const vast = new Set(Array.isArray(args.keep) ? args.keep.filter((x): x is string => typeof x === "string") : []);
      const onbekend = [...vast].find((x) => !delen.some((d) => d.id === x));
      if (onbekend) return fout("NOT_FOUND", `keep: "${onbekend}" is not a part with sizes to choose.`);
      if (maten.stand().bezig && maten.stand().topId !== blad.id) return fout("CONFLICT", "The app is choosing sizes for another sheet.");
      // Een vorige aanroep zei dat het nog liep: dan hoort de uitslag die er intussen is bij deze.
      const verder = matenLoopt === blad.id && maten.stand().topId === blad.id && !maten.stand().overgenomen && (maten.stand().bezig || maten.stand().uitslag);
      if (!verder) maten.start(blad.id, { grens, vast });
      // De brug geeft na 120 s een fout; ruim daarvoor zeggen dat het nog loopt.
      for (const eind = Date.now() + 80_000; maten.stand().bezig && Date.now() < eind; ) await new Promise((r) => setTimeout(r, 200));
      const stand = maten.stand();
      matenLoopt = stand.bezig ? blad.id : null;
      if (stand.bezig) return ok({ id: blad.id, running: true, ...(stand.stap ? { part: stand.stap.naam, size: stand.stap.nr, of: stand.stap.totaal } : {}) });
      if (!stand.uitslag) return fout("CALC_ERROR", stand.fout ?? "Choosing sizes gave no result.");
      if (args.apply !== false && !stand.uitslag.afgebroken) maten.neemOver();
      const status = { gekozen: "changed", gelijk: "unchanged", geen: "no size passes", vervalt: "not applicable", vast: "kept" } as const;
      return ok({
        id: blad.id,
        running: false,
        applied: maten.stand().overgenomen,
        stopped: stand.uitslag.afgebroken,
        passes: stand.uitslag.open.length === 0,
        uc: stand.uitslag.uc,
        parts: stand.uitslag.regels.map((r) => ({ id: r.id, name: r.naam, status: status[r.status], fields: r.velden, before: r.was, after: r.nu, uc: r.uc })),
        failing: stand.uitslag.open.map((o) => ({ id: o.id, name: o.naam, uc: o.uc, ...(o.uc === null ? { reason: "not verified: the sheet gives no result; check its inputs" } : {}) })),
      });
    },
  },

  {
    name: "sheet_insert_formula",
    kind: "mutate",
    description:
      "Insert a formula from the formula library (formulas_list) into a sheet's calculation text: its inputs with example values and the formula lines. " +
      "position: 'end' (default), 'start', or a line number to insert after (0 = before the first line). Returns the lines that were inserted.",
    inputSchema: objectSchema(
      {
        id: idVerplicht,
        formulaId: { type: "string", minLength: 1, description: "Formula id (from formulas_list)." },
        position: { type: ["string", "integer"], description: "'end', 'start' or a line number after which to insert." },
        language: { type: "string", enum: ["en", "nl"], description: "Language of the text lines of a worked example. Default: the language of the app." },
      },
      ["id", "formulaId"],
    ),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/sheets/{id}/formulas" }],
    handler: async (args, ctx) => {
      const gevonden = bladUit(args, ctx, false);
      if ("fout" in gevonden) return gevonden.fout;
      const pdf = geenPdfBlad(gevonden.blad);
      if (pdf) return pdf;
      const formule = alleFormules().find((f) => f.id === args.formulaId);
      if (!formule) return fout("NOT_FOUND", `Unknown formula "${String(args.formulaId)}". Call formulas_list.`);
      const regelsNu = gevonden.blad.source.split("\n");
      // Een lege slotregel telt niet mee als plek: "einde" is na de laatste echte regel.
      while (regelsNu.length > 0 && regelsNu[regelsNu.length - 1] === "") regelsNu.pop();
      const plekArg = args.position ?? "end";
      let na: number;
      if (plekArg === "end") na = regelsNu.length;
      else if (plekArg === "start") na = 0;
      else if (typeof plekArg === "number" && Number.isInteger(plekArg) && plekArg >= 0) na = Math.min(plekArg, regelsNu.length);
      else return fout("VALIDATION", "position must be 'end', 'start' or a line number >= 0.");
      // Alleen een fragment met tekst heeft twee talen; "auto" volgt het systeem, zoals de app.
      const ingesteld = formule.codeEn && typeof args.language !== "string" ? (await ctx.omgeving.instellingen.lees()).language : "";
      const taal = typeof args.language === "string" ? args.language : ingesteld === "auto" ? globalThis.navigator?.language : ingesteld;
      const tekst = codeVan(formule, taal);
      const fragment = tekst.split("\n");
      const nieuw = [...regelsNu.slice(0, na), ...fragment, ...regelsNu.slice(na)];
      ctx.omgeving.acties.zetBron(gevonden.blad.id, nieuw.join("\n") + "\n");
      return ok({
        id: gevonden.blad.id,
        formulaId: formule.id,
        fromLine: na + 1,
        toLine: na + fragment.length,
        inserted: tekst,
        ...(formule.projectvariabelen?.length ? { usesProjectData: formule.projectvariabelen } : {}),
      });
    },
  },

  {
    name: "calc_evaluate",
    kind: "read",
    description:
      "Compute a piece of calculation text without changing the project, and return the result line by line (headings, text, assignments with expression, result and unit, inputs, choices) plus the governing UC and verdict if the text has them. " +
      "The project data (CC, K_FI, windgebied, …) are available as variables unless useProjectData=false. values sets input fields and choice lists by name.",
    inputSchema: objectSchema(
      {
        source: { type: "string", description: "Calculation text." },
        values: { type: "object", description: "Input values {name: value}.", additionalProperties: tekstOfGetal },
        useProjectData: { type: "boolean", description: "Make the project data available as variables. Default true." },
        maxLines: { type: "integer", minimum: 1, maximum: 5000, description: "At most this many lines. Default 400." },
      },
      ["source"],
    ),
    annotations: LEZEN,
    rest: [{ method: "POST", path: "/evaluate" }],
    handler: (args, ctx) => {
      const source = String(args.source);
      const invoer = waardenVoorTekst(source, args.values);
      if ("fout" in invoer) return invoer.fout;
      const { waarden } = invoer;
      const metProject = args.useProjectData !== false;
      const scope = metProject ? projectScope(ctx.omgeving.stand().gegevens) : {};
      let d: Doorrekening;
      try {
        d = rekenDoor(source, waarden, scope, "", "lezen", metProject ? prijzenVan(ctx.omgeving.stand().gegevens) : []);
      } catch (e) {
        return fout("CALC_ERROR", `The text could not be computed: ${e instanceof Error ? e.message : String(e)}`);
      }
      const max = typeof args.maxLines === "number" ? args.maxLines : 400;
      const { regels: lijst, afgekapt } = regels(d.nodes, max);
      return ok({
        ...resultaatJson(d.resultaat),
        lines: lijst,
        truncated: afgekapt,
        errorLines: lijst.filter((r) => typeof r.error === "string").length,
        ucValues: ucWaarden(d.getallen),
      });
    },
  },
];

/** De bladen als lijst, met `nuRekenen` eerst doorgerekend; gedeeld met project_get. */
export function lijstVan(ctx: McpContext, nuRekenen: boolean): Record<string, unknown>[] {
  const stand = ctx.omgeving.stand();
  ruimUitkomstenOp(stand);
  return stand.exemplaren.map((b) => {
    const module = ctx.omgeving.moduleNaam(b.templateId);
    if (isLosBlad(b)) return bladRegel(b, stand.activeId, module, null);
    if (!nuRekenen) return bladRegel(b, stand.activeId, module, bekendeUitkomst(b, stand.gegevens, stand.exemplaren));
    const uitkomst = rekenBlad(b, stand.gegevens, stand.exemplaren);
    return uitkomst.ok ? bladRegel(b, stand.activeId, module, uitkomst.d.resultaat) : bladRegel(b, stand.activeId, module, null, uitkomst.fout);
  });
}
