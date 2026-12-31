/** Het lint van de module van het open blad (modules.ts) en het venster met de gegevens. */
import { useTranslation } from "react-i18next";
import { bouwBestekIfcx, leesBestekIfcx, leesNodes, leesObjecten } from "@ifc-calc/core";
import { useProjectStore } from "../store/projectStore";
import { useEditorViewStore } from "../store/editorViewStore";
import { useModuleLintVoor, type LintGroep } from "../store/moduleLint";
import { metEditor, vraagCode } from "../store/codeVerzoek";
import { actieveBron, artikelCatalogus, gekoppeld, leesModel, modelElementen, objectOpRegel, useObjectVenster } from "./artikelen";
import { bewaarBestek, BESTEK_EXTENSIES } from "./bestekBestand";
import { isOsf, naarOsf, uitOsf } from "./osf";
import { isSuf, leesBestandTekst, naarSuf, naarWindows1252, uitSuf } from "./suf";
import ObjectVenster from "./ObjectVenster";
import NodeAanvuller, { nodeOpties } from "./NodeAanvuller";
import { zetNodeBron } from "../components/calc/ifcCalcLanguage";

zetNodeBron(() => nodeOpties(document.documentElement.lang || "nl"));
import { voegIn } from "../components/ribbon/invoegen";
import { MODULES, moduleVan } from "./modules";
import { nodesNu, useGegevensVenster } from "./nodes";
import GegevensVenster from "./GegevensVenster";
import InvulplekVenster, { volgendeInvulplek } from "./Invulplek";
import RapportSamenstellen from "./RapportSamenstellen";
import RapportWizard from "./RapportWizard";
import { useWizard } from "./wizardStand";
import { blokInBeeld, useInhoudPaneel, voegInOpCanvas, type InhoudTab } from "./InhoudPaneel";
import { eenhedenVan } from "../store/canvasBlad";

export default function ModuleLaag() {
  const id = useProjectStore((s) => s.activeId);
  const module = useProjectStore((s) => {
    const ex = s.exemplaren.find((e) => e.id === s.activeId);
    return ex ? moduleVan(ex.source) : null;
  });
  return (
    <>
      {module && <ModuleLint id={id} module={module} />}
      <NodeAanvuller />
      <GegevensVenster />
      <InvulplekVenster />
      <RapportSamenstellen />
      <RapportWizard />
      <ObjectVenster />
    </>
  );
}

/** Het bestek als IFCX, met de gegevens waar het naar verwijst. */
export function bestekIfcxVan(id: string, taal: string): { naam: string; json: string } | null {
  const s = useProjectStore.getState();
  const ex = s.exemplaren.find((e) => e.id === id);
  if (!ex) return null;
  const project = s.gegevens.project_naam || s.projectNaam;
  return {
    naam: [s.gegevens.project_nummer, project, ex.naam].filter(Boolean).join(" "),
    json: JSON.stringify(bouwBestekIfcx({ naam: ex.naam, project, projectId: `${s.gegevens.project_nummer ?? ""}/${project}`, bron: ex.source, nodes: nodesNu(), taal, elementen: (k) => gekoppeld(k, modelElementen()) })),
  };
}

/** Kiest een bestekbestand; in de app met het venster van het systeem, anders met een bestandsveld. */
async function kiesBestekbestand(): Promise<{ naam: string; bytes: Uint8Array } | null> {
  if ("__TAURI_INTERNALS__" in window) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { readFile } = await import("@tauri-apps/plugin-fs");
    const pad = await open({ multiple: false, directory: false, filters: [{ name: "Specification", extensions: [...BESTEK_EXTENSIES] }] });
    if (!pad || typeof pad !== "string") return null;
    return { naam: pad.split(/[\\/]/).pop() ?? pad, bytes: await readFile(pad) };
  }
  return new Promise((klaar) => {
    const kies = document.createElement("input");
    kies.type = "file";
    kies.accept = BESTEK_EXTENSIES.map((e) => `.${e}`).join(",");
    kies.onchange = async () => {
      const f = kies.files?.[0];
      klaar(f ? { naam: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null);
    };
    kies.oncancel = () => klaar(null);
    kies.click();
  });
}

async function openIfcx(fout: string, gegevensNaam: string) {
  const bestand = await kiesBestekbestand();
  if (!bestand) return;
  try {
    const tekst = leesBestandTekst(bestand.bytes, bestand.naam);
    const osf = isOsf(tekst) ? uitOsf(tekst) : isSuf(tekst) ? uitSuf(tekst, (await artikelCatalogus()).koppen) : null;
    const b = osf ? { naam: bestand.naam.replace(/\.[^.]+$/, ""), bron: osf.bron, gegevens: "" } : leesBestekIfcx(JSON.parse(tekst));
    if (!b) throw new Error(fout);
    const s = useProjectStore.getState();
    // Een gegeven dat het project al heeft, blijft zoals het is.
    const nu = new Set(s.exemplaren.flatMap((e) => leesNodes(e.source).map((n) => n.naam)));
    const nieuw = leesNodes(b.gegevens).some((n) => !nu.has(n.naam));
    if (nieuw) s.voegToe("leeg", gegevensNaam, b.gegevens.split(/\n\n(?=@node)/).filter((x) => !nu.has(leesNodes(x)[0]?.naam)).join("\n\n"));
    useProjectStore.getState().voegToe("leeg", b.naam, b.bron);
  } catch (err) {
    window.alert(err instanceof SyntaxError ? fout : (err as Error).message || fout);
  }
}

/** Het bestek opslaan: als eigen bestekbestand, als IFCX of als OSF; de extensie kies je in het venster. */
async function bewaar(id: string, taal: string) {
  await leesModel().catch(() => undefined);
  const x = bestekIfcxVan(id, taal);
  const s = useProjectStore.getState();
  const ex = s.exemplaren.find((e) => e.id === id);
  if (!x || !ex) return;
  const project = s.gegevens.project_naam || s.projectNaam;
  await bewaarBestek(x.naam, (extensie) => extensie === "s01"
    ? naarWindows1252(naarSuf(ex.source, nodesNu(), { naam: project, nummer: s.gegevens.project_nummer ?? "", auteur: s.rapport.bureau?.naam ?? "" }, taal))
    : extensie === "osf"
    ? naarOsf(ex.source, nodesNu(), { naam: project, nummer: s.gegevens.project_nummer ?? "", opdrachtgever: s.gegevens.opdrachtgever ?? "", auteur: s.rapport.bureau?.naam ?? "" }, taal)
    : JSON.stringify(JSON.parse(x.json), null, 2));
}

/** Een klik op de code van een artikel in de uitwerking: het venster van dat artikel. */
export function klikOpArtikel(doel: EventTarget | null): boolean {
  const code = doel instanceof Element ? doel.closest(".calc-kopcode")?.textContent?.trim() : null;
  const bron = code && actieveBron()?.source;
  if (!bron || !leesObjecten(bron).some((o) => o.code === code)) return false;
  useObjectVenster.getState().toon(code);
  return true;
}

function ModuleLint({ id, module }: { id: string; module: string }) {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const m = MODULES[module];
  const toon = useGegevensVenster((s) => s.toon);
  const wizard = useWizard((s) => s.toon);
  const paneel = useInhoudPaneel();
  const T = (n: string, e: string) => (nl ? n : e);
  // Op het canvas komt het na het blok dat in beeld is, in de code op de plek van de cursor.
  const invoegen = (tekst: string) => {
    if (voegInOpCanvas(tekst)) return;
    const view = useEditorViewStore.getState().view;
    if (view) voegIn(view, { tekst, regel: true } as Parameters<typeof voegIn>[1]);
    else vraagCode();
  };
  const ditArtikel = () => {
    const bron = actieveBron()?.source ?? "";
    const blok = blokInBeeld();
    const view = useEditorViewStore.getState().view;
    const inBeeld = blok ? eenhedenVan(bron).slice(eenhedenVan(bron).findIndex((e) => e.id === blok)).flatMap((e) => leesObjecten(e.tekst))[0] : undefined;
    const o = inBeeld ?? (view ? objectOpRegel(bron, view.state.doc.lineAt(view.state.selection.main.head).number - 1) : undefined);
    useObjectVenster.getState().toon(o ? o.code : "");
  };
  const toonPaneel = (tab: InhoudTab) => paneel.zet(paneel.open && paneel.tab === tab ? { open: false } : { open: true, tab });
  const groepen: LintGroep[] = [
    { label: T("Invullen", "Fill in"), knoppen: [
      { id: "wizard", label: "Wizard", titel: T("Het rapport stap voor stap invullen", "Fill in the report step by step"), icoon: "form.field-group", sprite: "rapport", doe: () => wizard([id], "vragen") },
      { id: "open", label: T("Volgende vraag", "Next question"), titel: T("Naar de volgende plek die nog ingevuld moet worden", "Go to the next place that still has to be filled in"), icoon: "nav.next-step", sprite: "rapport", doe: () => { if (!volgendeInvulplek()) toon("", true); } },
      { id: "gegevens", label: T("Gegevens", "Data"), titel: T("De gegevens waar de tekst naar verwijst, zoals @Opdrachtgever", "The data the text refers to, such as @Opdrachtgever"), icoon: "template.fields", sprite: "rapport", klein: true, doe: () => toon() },
      { id: "node", label: T("Nieuw gegeven", "New data item"), icoon: "form.field-add", sprite: "rapport", klein: true, doe: () => metEditor((v) => voegIn(v, { tekst: '@node ⟨Naam⟩ "Omschrijving" : IfcLabel\n  waarde = ?\n@end', regel: true } as Parameters<typeof voegIn>[1])) },
    ] },
    ...(module === "bestek" && /^@article\b/m.test(actieveBron()?.source ?? "") ? [{ label: T("Bestek", "Specification"), knoppen: [
      { id: "hoofdstukken", label: T("Hoofdstukken", "Chapters"), titel: T("Kiezen welke hoofdstukken in het bestek staan", "Choose which chapters are in the specification"), icoon: "report.chapter-add", sprite: "rapport", doe: () => wizard([id], "hoofdstukken") },
      { id: "artikel", label: T("Artikel toevoegen", "Add article"), titel: T("Een artikel uit de catalogus, of een eigen artikel", "An article from the catalogue, or your own"), icoon: "list.item-add", sprite: "rapport", doe: () => useObjectVenster.getState().toon() },
      { id: "artikel-nu", label: T("Artikel bewerken", "Edit article"), titel: T("Code, titel en modelkoppeling van het artikel in beeld", "Code, title and model link of the article in view"), icoon: "object.edit", sprite: "rapport", doe: ditArtikel },
    ] } as LintGroep] : []),
    ...m.groepen.map((g): LintGroep => ({ label: nl ? g.nl : g.en, knoppen: g.knoppen.map((k) => ({ id: k.id, label: nl ? k.nl : k.en, icoon: k.icoon, sprite: k.sprite, klein: k.klein, doe: () => invoegen(k.tekst) })) })),
    { label: T("Nakijken", "Review"), knoppen: [
      { id: "inhoud", label: T("Inhoud", "Contents"), titel: T("De hoofdstukken als boom naast de tekst", "The chapters as a tree next to the text"), icoon: "panel.model-tree", sprite: "standard", actief: paneel.open && paneel.tab === "inhoud", doe: () => toonPaneel("inhoud") },
      { id: "controle", label: T("Controle", "Check"), titel: T("Wat nog open staat en wat niet klopt", "What is still open and what is wrong"), icoon: "report.validate", sprite: "rapport", actief: paneel.open && paneel.tab === "controle", doe: () => toonPaneel("controle") },
    ] },
    ...(module === "bestek" ? [{ label: T("Bestand", "File"), knoppen: [
      { id: "ifcx-op", label: T("Bestek opslaan", "Save specification"), titel: "IFCX, .ifcspecification, OSF, SUF (.s01)", icoon: "file.save-as", klein: true, doe: () => void bewaar(id, i18n.language) },
      { id: "ifcx-in", label: T("Bestek openen", "Open specification"), titel: "IFCX, .ifcspecification, OSF, SUF (.s01)", icoon: "file.open", klein: true, doe: () => void openIfcx(nl ? "Dit is geen bestek als IFCX, OSF of SUF." : "This is not a specification as IFCX, OSF or SUF.", nl ? "Gegevens" : "Data") },
    ] } as LintGroep] : []),
  ];
  useModuleLintVoor(id, nl ? m.nl : m.en, groepen);
  return null;
}
