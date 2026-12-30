/**
 * Besteksartikelen als objecten op een blad: de lijst met codes om uit te kiezen, een artikel
 * op zijn plek zetten, en de elementen van het model waar het bij hoort.
 */
import { create } from "zustand";
import { elementTest, leesObjecten, schrijfObject, type BladObject, type ElementGegevens } from "@ifc-calc/core";
import { useIfcGeheugen, zorgVoorIfc } from "../requirements/model/ifcGeheugen";
import { faseVan } from "../requirements/model/modelFase";
import { laadModellen, useModelStand } from "../model/modelLader";
import { useProjectStore } from "../store/projectStore";

/** Het venster van een object; `code` leeg = een nieuw artikel. */
export const useObjectVenster = create<{ open: boolean; code: string; toon: (code?: string) => void; sluit: () => void }>((set) => ({
  open: false,
  code: "",
  toon: (code = "") => set({ open: true, code }),
  sluit: () => set({ open: false }),
}));

export interface ArtikelKeuze { code: string; titel: string; tekst: string }
/** De rekentekst van het ingebouwde bestek: de catalogus van hoofdstukken en artikelen. */
export const artikelCatalogusTekst = () =>
  import("../requirements/templates/ingebouwd/bestek.json").then((m) => String((m.default as unknown as { bladen: { bron: string }[] }).bladen[0].bron));

let catalogus: Promise<{ artikelen: ArtikelKeuze[]; koppen: Map<string, string> }> | null = null;

/** De artikelen en de koppen van het ingebouwde bestek, om uit te kiezen. */
export function artikelCatalogus() {
  catalogus ??= artikelCatalogusTekst().then((bron) => {
    const koppen = new Map<string, string>();
    for (const k of bron.matchAll(/^#{1,2} (\d\d(?:\.\d\d)?) (.+)$/gm)) koppen.set(k[1], k[2]);
    return { artikelen: leesObjecten(bron).map(({ code, titel, tekst }) => ({ code, titel, tekst })), koppen };
  });
  return catalogus;
}

/** Zet een nieuw artikel in de rekentekst, op volgorde van code, met de koppen die nog ontbreken. */
export function voegArtikelIn(bron: string, o: Pick<BladObject, "soort" | "code" | "titel" | "eigenschappen" | "tekst">, koppen: ReadonlyMap<string, string>): string {
  const regels = bron.replace(/\r\n/g, "\n").split("\n");
  const [h, p] = o.code.split(".");
  const codes = regels.map((r) => /^(?:#{1,3}|@article|@object article) (\d\d(?:\.\d\d(?:\.\d{2,3}(?:-[a-z])?)?)?)(?= |$)/.exec(r.trim())?.[1] ?? "");
  const heeft = (c: string) => codes.includes(c);
  let plek = codes.findIndex((c) => c !== "" && c.localeCompare(o.code, "nl", { numeric: true }) > 0);
  // Vóór een bijlage, en anders achteraan.
  if (plek < 0) plek = regels.findIndex((r) => /^# (?:Bijlage|Annex|Appendix) /.test(r));
  if (plek < 0) plek = regels.length;
  const nieuw = [
    ...(h && !heeft(h) ? [`# ${h} ${koppen.get(h) ?? "HOOFDSTUK"}`, ""] : []),
    ...(p && !heeft(`${h}.${p}`) ? [`## ${h}.${p} ${koppen.get(`${h}.${p}`) ?? "PARAGRAAF"}`, ""] : []),
    ...schrijfObject(o).split("\n"),
  ];
  regels.splice(plek, 0, ...(plek > 0 && regels[plek - 1]?.trim() ? [""] : []), ...nieuw, "");
  return regels.join("\n");
}

/** De elementen van het model, voor de koppeling. */
export function modelElementen(elementen = useIfcGeheugen.getState().elementen): ElementGegevens[] {
  if (elementen.length) {
    const fase = { nieuw: "new", bestaand: "existing", gesloopt: "demolished", onbekend: "" } as const;
    return elementen.map((e) => ({ id: e.globalId, naam: e.naam, klasse: e.klasse, bouwlaag: e.bouwlaag, fase: fase[faseVan(e)] }));
  }
  return Object.values(useModelStand.getState().geladen).flatMap((s) => (s.stand === "klaar" ? s.model.elementen : [])).map((e) => ({ id: e.id, naam: e.naam, klasse: e.klasse, bouwlaag: e.bouwlaag, fase: e.fase }));
}

/** Zorgt dat het model gelezen is als het project er een heeft. */
export async function leesModel(): Promise<void> {
  await zorgVoorIfc();
  // Een groot model staat niet in het project zelf, maar is gekoppeld aan zijn bestand.
  if (!useIfcGeheugen.getState().elementen.length) await laadModellen();
}

export function gekoppeld(koppeling: string | undefined, elementen: readonly ElementGegevens[]): ElementGegevens[] {
  const test = elementTest(koppeling);
  return test ? elementen.filter(test) : [];
}

/** Het artikel in de rekentekst van een blad waar deze regel in valt. */
export function objectOpRegel(bron: string, regel: number): BladObject | undefined {
  return leesObjecten(bron).find((o) => regel >= o.van && regel < o.tot);
}

export const actieveBron = () => {
  const s = useProjectStore.getState();
  return s.exemplaren.find((e) => e.id === s.activeId);
};
