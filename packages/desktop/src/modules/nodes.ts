/**
 * De gegevens van het project als nodes (`@node`, core: gegevens.ts): één keer vastgelegd, en
 * in elke tekst te gebruiken als `@Adviseur` of `@Adviseur.adres`. De projectgegevens zelf zijn
 * ook nodes (Project, Opdrachtgever, …), zolang er geen eigen node met die naam is.
 */
import { useMemo } from "react";
import { create } from "zustand";
import i18next from "i18next";
import { leesNodes, vulVerwijzingen, zetNodeVeld, type GegevenNode } from "@ifc-calc/core";
import { useProjectStore, type Exemplaar } from "../store/projectStore";

const INGEBOUWD: [naam: string, gegeven: string, klasse: string][] = [
  ["Project", "project_naam", "IfcProject"], ["Projectnummer", "project_nummer", "IfcLabel"],
  ["Opdrachtgever", "opdrachtgever", "IfcOrganization"], ["Constructeur", "constructeur", "IfcOrganization"],
  ["Locatie", "locatie", "IfcPostalAddress"], ["Gemeente", "gemeente", "IfcLabel"], ["Provincie", "provincie", "IfcLabel"], ["Fase", "fase", "IfcLabel"],
];

/** Alleen de regels met nodes: zo verandert de sleutel niet bij het typen van gewone tekst. */
const nodeTekst = (bron: string) => {
  if (!bron.includes("@node")) return "";
  return JSON.stringify(leesNodes(bron));
};

function samen(lijsten: GegevenNode[], gegevens: Readonly<Record<string, string | undefined>>): Map<string, GegevenNode> {
  const uit = new Map<string, GegevenNode>();
  for (const [naam, sleutel, klasse] of INGEBOUWD) {
    const waarde = gegevens[sleutel];
    if (waarde) uit.set(naam, { naam, titel: "", klasse, velden: [{ naam: "waarde", waarde }] });
  }
  for (const n of lijsten) uit.set(n.naam, n);
  return uit;
}

export function nodesNu(): Map<string, GegevenNode> {
  volgNodes();
  werkNodesBij();
  return useNodeStand.getState().nodes;
}

/**
 * De nodes van het project, één keer afgeleid voor de hele app: op een vel met honderden blokken
 * vraagt elk blok ernaar, en de rekentekst opnieuw lezen per blok en per wijziging kostte
 * seconden. Per blad wordt de uitkomst onthouden zolang zijn rekentekst hetzelfde blijft.
 */
const perBron = new Map<string, string>();
function nodeTekstOnthouden(bron: string): string {
  if (!bron.includes("@node")) return "";
  let t = perBron.get(bron);
  if (t === undefined) {
    t = nodeTekst(bron);
    if (perBron.size > 40) perBron.clear();
    perBron.set(bron, t);
  }
  return t;
}

const useNodeStand = create<{ sleutel: string; nodes: Map<string, GegevenNode> }>(() => ({ sleutel: "\u0000", nodes: new Map() }));
let volgt = false;
function werkNodesBij(s = useProjectStore.getState()): void {
  const eigen = s.exemplaren.map((e) => nodeTekstOnthouden(e.source)).filter(Boolean);
  const gegevens = INGEBOUWD.map(([, k]) => (s.gegevens as Record<string, string | undefined>)[k] ?? "");
  const sleutel = `${eigen.join("\n")}\u0001${gegevens.join("\u0002")}`;
  if (sleutel === useNodeStand.getState().sleutel) return;
  useNodeStand.setState({ sleutel, nodes: samen(eigen.flatMap((x) => JSON.parse(x) as GegevenNode[]), Object.fromEntries(INGEBOUWD.map(([, k], n) => [k, gegevens[n]]))) });
}
function volgNodes(): void {
  if (volgt) return;
  volgt = true;
  werkNodesBij();
  useProjectStore.subscribe((s, vorig) => {
    if (s.exemplaren !== vorig.exemplaren || s.gegevens !== vorig.gegevens) werkNodesBij(s);
  });
}

/** De nodes van het project, hetzelfde object zolang er geen node verandert. */
export function useNodes(): Map<string, GegevenNode> {
  volgNodes();
  return useNodeStand((s) => s.nodes);
}

/** De verwijzingen in een uitwerking ingevuld, in de taal van de uitvoer. */
export function useNodesInvullen(html: string, taal?: string): string {
  const nodes = useNodes();
  return useMemo(() => {
    const t = taal ?? i18next.language;
    // Een merkteken met een vraag ("in te vullen: uren") valt op en is aan te klikken; een score ("wat") niet.
    return vulVerwijzingen(html, nodes, t, t.startsWith("nl") ? "in te vullen" : "to fill in").replace(/class="rb-merk rb-open">(?=[^:<>]{2,28}:\s*\S)/g, 'class="rb-merk rb-open rb-vraag">');
  }, [html, nodes, taal]);
}

/** Het blad waar een node in staat. */
export function bladVanNode(naam: string): Exemplaar | undefined {
  return [...useProjectStore.getState().exemplaren].reverse().find((e) => leesNodes(e.source).some((n) => n.naam === naam));
}

/** Zet de waarde van een veld in de rekentekst van het blad waar de node staat. */
export function zetNode(naam: string, veld: string, waarde: string): void {
  const blad = bladVanNode(naam);
  const nieuw = blad && zetNodeVeld(blad.source, naam, veld, waarde);
  if (blad && nieuw !== null && nieuw !== undefined && nieuw !== blad.source) useProjectStore.getState().zetBron(blad.id, nieuw);
}

/** Het venster met de gegevens; `zoek` is de node die vooraan staat. */
export const useGegevensVenster = create<{ open: boolean; zoek: string; alleenOpen: boolean; toon: (zoek?: string, alleenOpen?: boolean) => void; sluit: () => void }>((set) => ({
  open: false,
  zoek: "",
  alleenOpen: false,
  toon: (zoek = "", alleenOpen = false) => set({ open: true, zoek, alleenOpen }),
  sluit: () => set({ open: false }),
}));

/** Een klik op een verwijzing in de uitwerking: het venster met dat gegeven. */
export function klikOpNode(doel: EventTarget | null): boolean {
  const el = doel instanceof Element ? doel.closest<HTMLElement>(".calc-node") : null;
  if (!el?.dataset.node) return false;
  useGegevensVenster.getState().toon(el.dataset.node);
  return true;
}
