/**
 * Modulecatalogus en naslagbibliotheek voor het zijpaneel.
 *
 * Dit bestand beschrijft WAT je kunt invoegen, niet wat er in je project zit.
 * De projectinhoud staat in `store/projectStore.ts`: een lijst exemplaren, elk
 * met een eigen kopie van de rekentekst en eigen invoerwaarden. Een module uit
 * deze catalogus kan dus meerdere keren in een project voorkomen.
 *
 *   - `moduleCatalogus` — rekenmodules, gegroepeerd per materiaal. Invoegen
 *     maakt er een exemplaar van.
 *   - `bibliotheek` — naslag, zoals de rekentaal-voorbeelden. Ook invoegbaar.
 *
 * `templateId` matcht een sleutel in `src/templates/index.ts`.
 *
 * De labels hier zijn Nederlands en geven een nieuw blad zijn naam. Wat de
 * gebruiker in de modulekiezer en de projectboom ziet, komt uit de
 * vertalingen: `catalogus.modules.<templateId>` en `catalogus.groepen.<id>`
 * in i18n/locales/{nl,en}/werkruimte.json. Voeg je hier een module of groep
 * toe, zet hem daar dan ook bij; anders staat het Nederlandse label in beeld.
 */

/**
 * Hoe ver de toetsing van een module is. De teksten die de gebruiker ziet
 * (kort en met uitleg) staan in de vertalingen: `bladVersie.status` en
 * `bladVersie.statusUitleg` in i18n/locales/{nl,en}/common.json.
 */
export type ModuleStatus =
  /** Toetsing uitgewerkt én nagerekend op referentiebladen. */
  | "gereed"
  /** Toetsing staat er, maar is nog niet tegen referentiebladen gecontroleerd. */
  | "controleren"
  /** Hoeveelheden geraamd en nagerekend; geen constructieve toetsing. */
  | "raming"
  /** Alleen invoer en parametrisch beeld — de toetsing moet nog worden gemaakt. */
  | "concept";

export type TreeNode =
  | { kind: "section"; id: string; label: string; children: TreeNode[] }
  | { kind: "category"; id: string; label: string; defaultExpanded?: boolean; children: TreeNode[]; count?: number; bronUrl?: string }
  | {
      kind: "item";
      id: string;
      label: string;
      templateId?: string;
      emphasis?: boolean;
      status?: ModuleStatus;
      /**
       * Nagekeken en vrijgegeven. Ontbreekt of `false` = nog niet.
       *
       * Publicatie staat los van `status`: de status zegt hoe ver de tóétsing
       * is, publicatie zegt of de module is nagekeken en vrijgegeven om mee te
       * werken. Een module kan gecalibreerd zijn en toch nog niet zijn
       * nagekeken — dan is hij wel bruikbaar maar niet vrijgegeven, en dat
       * hoort de gebruiker te zien. De teksten daarvoor staan in
       * werkruimte.json onder `kiezer.publicatie`.
       */
      gepubliceerd?: boolean;
      /**
       * De normen die de rekentekst van de module gebruikt, als labels in het scherm
       * "Module toevoegen" en in modules_list. Eén norm per label (`NEN-EN 1992-1-1`), en
       * `NB` als de module met de Nederlandse nationale bijlagen rekent. Volgorde: zoals
       * `NORM_VOLGORDE` hieronder.
       */
      normen?: readonly string[];
      /** Uit de online modulebibliotheek (store/moduleBibliotheek.ts): naam per taal, beeld en versie. */
      namen?: { nl: string; en: string };
      beeldUrl?: string | null;
      versie?: string;
    };

/** De nationale bijlage als eigen label. */
export const NB = "NB";

/**
 * De volgorde van de normlabels: de grondslag, de belastingen, dan de materialen naar
 * nummer, en de nationale bijlage achteraan. Een norm die hier niet staat, komt
 * alfabetisch na de bekende.
 */
const NORM_VOLGORDE = [
  "NEN-EN 1990", "NEN-EN 1991-1-1", "NEN-EN 1992-1-1", "NEN-EN 1992-3", "NEN-EN 1993-1-1",
  "NEN-EN 1993-1-8", "NEN-EN 1995-1-1", "NEN-EN 1997-1",
];

/**
 * De normen van een module als losse labels. De online bibliotheek schrijft de nationale
 * bijlage achter de norm (`NEN-EN 1992-1-1 + NB`); dat worden twee labels, en `NB` één keer.
 */
export function normLabels(normen: readonly string[] | undefined): string[] {
  const uit = new Set<string>();
  let nb = false;
  for (const n of normen ?? []) {
    for (const deel of n.split("+").map((d) => d.trim()).filter(Boolean)) {
      if (deel === NB) nb = true;
      else uit.add(deel);
    }
  }
  const plek = (n: string) => {
    const i = NORM_VOLGORDE.indexOf(n);
    return i < 0 ? NORM_VOLGORDE.length : i;
  };
  const lijst = [...uit].sort((a, b) => plek(a) - plek(b) || a.localeCompare(b));
  return nb ? [...lijst, NB] : lijst;
}

/**
 * Calc-sheets binnen het huidige project, gegroepeerd per materiaal. Binnen een
 * categorie eerst de constructiedelen (kolom, ligger, wand), daarna de
 * verbindingen en tot slot de losse toetsen. Hoe ver een module is, staat in
 * `status` (zie `ModuleStatus`), niet in de indeling.
 */
export const moduleCatalogus: TreeNode[] = [
  // De hoofdstukken van het rapport (store/hoofdstukMaken.ts): een blad met dezelfde uitdraai
  // als dat hoofdstuk. H5 is een canvasblad.
  {
    kind: "category",
    id: "cat-rapport",
    label: "Rapport",
    defaultExpanded: true,
    count: 7,
    children: [
      { kind: "item", id: "sheet-rapport-voorblad", label: "Voorblad", templateId: "rapport-voorblad", status: "concept" },
      { kind: "item", id: "sheet-rapport-h1", label: "H1 Inleiding", templateId: "rapport-h1", status: "concept" },
      { kind: "item", id: "sheet-rapport-h2", label: "H2 Projectgegevens", templateId: "rapport-h2", status: "concept" },
      { kind: "item", id: "sheet-rapport-h3", label: "H3 Constructie", templateId: "rapport-h3", status: "concept" },
      { kind: "item", id: "sheet-rapport-h4", label: "H4 Uitgangspunten", templateId: "rapport-h4", status: "concept" },
      { kind: "item", id: "sheet-rapport-h5", label: "H5 Belastingen", templateId: "rapport-h5", status: "concept" },
      { kind: "item", id: "sheet-rapport-h6", label: "H6 Berekeningen", templateId: "rapport-h6", status: "concept" },
    ],
  },
  {
    kind: "category",
    id: "cat-algemeen",
    label: "Algemeen",
    defaultExpanded: true,
    count: 2,
    children: [
      { kind: "item", id: "sheet-ligger", label: "Ligger (hout of staal)", templateId: "ligger", normen: ["NEN-EN 1990", "NEN-EN 1993-1-1", "NEN-EN 1995-1-1", NB], status: "controleren" },
      { kind: "item", id: "sheet-doorsnede", label: "Spanningen in een doorsnede", templateId: "doorsnede-spanningen", status: "controleren" },
    ],
  },
  {
    kind: "category",
    id: "cat-hout",
    label: "Hout",
    defaultExpanded: true,
    count: 1,
    children: [
      { kind: "item", id: "sheet-balklaag", label: "Balklaag (houten vloerbalken)", templateId: "balklaag", normen: ["NEN-EN 1990", "NEN-EN 1991-1-1", "NEN-EN 1995-1-1", NB], status: "gereed", gepubliceerd: true },
    ],
  },
  {
    kind: "category",
    id: "cat-beton",
    label: "Beton",
    defaultExpanded: true,
    count: 5,
    children: [
      { kind: "item", id: "sheet-voorgespannen-heipaal", label: "Voorgespannen prefab betonpaal", templateId: "voorgespannen-heipaal", normen: ["NEN-EN 1992-1-1"], status: "concept" },
      // Gerekend door Open FEM Studio (@fem): de kern die de app meelevert.
      { kind: "item", id: "sheet-vloer-op-palen", label: "Bedrijfsvloer op palen (FEM)", templateId: "vloer-op-palen", normen: ["NEN-EN 1990", "NEN-EN 1991-1-1", "NEN-EN 1992-1-1", "NEN-EN 1992-3", NB], status: "controleren" },
      { kind: "item", id: "sheet-pons", label: "Pons (plaat op kolom of paal)", templateId: "pons", normen: ["NEN-EN 1992-1-1", NB], status: "controleren" },
      { kind: "item", id: "sheet-tweepaalspoer", label: "Tweepaalspoer (gewapend beton)", templateId: "tweepaalspoer", normen: ["NEN-EN 1990", "NEN-EN 1992-1-1", NB], status: "controleren" },
      { kind: "item", id: "sheet-meerpaalspoer", label: "Poer op drie of vier palen (gewapend beton)", templateId: "meerpaalspoer", normen: ["NEN-EN 1990", "NEN-EN 1992-1-1", NB], status: "controleren" },
      { kind: "item", id: "sheet-laplengte", label: "Verankerings- en overlappingslengte (betonstaal)", templateId: "laplengte", normen: ["NEN-EN 1992-1-1", NB], status: "controleren" },
    ],
  },
  // Staalverbindingen volgens NEN-EN 1993-1-8; de vergelijking met gepubliceerde
  // rekenvoorbeelden staat in docs/staalverbindingen.md.
  {
    kind: "category",
    id: "cat-staal",
    label: "Staal",
    defaultExpanded: true,
    count: 6,
    children: [
      { kind: "item", id: "sheet-staal-doorsnede", label: "Staaldoorsnede op spanningen (I- en H-profielen)", templateId: "staal-doorsnede", normen: ["NEN-EN 1993-1-1", NB], status: "controleren" },
      { kind: "item", id: "sheet-ligger-dwarskracht", label: "Liggeraansluiting op dwarskracht (kopplaat of hoekstalen)", templateId: "ligger-dwarskracht", normen: ["NEN-EN 1993-1-1", "NEN-EN 1993-1-8", NB], status: "controleren" },
      { kind: "item", id: "sheet-kolomvoetplaat", label: "Kolomvoetplaat (voetplaat met ankers)", templateId: "kolomvoetplaat", normen: ["NEN-EN 1992-1-1", "NEN-EN 1993-1-1", "NEN-EN 1993-1-8", NB], status: "controleren" },
      { kind: "item", id: "sheet-kopplaat-moment", label: "Kopplaatverbinding ligger-kolom (momentverbinding)", templateId: "kopplaat-moment", normen: ["NEN-EN 1993-1-1", "NEN-EN 1993-1-8", NB], status: "controleren" },
      { kind: "item", id: "sheet-trekstaaf-bouten", label: "Geboute trekverbinding (trekstaaf aan schetsplaat)", templateId: "trekstaaf-bouten", normen: ["NEN-EN 1993-1-1", "NEN-EN 1993-1-8", NB], status: "controleren" },
      { kind: "item", id: "sheet-hoeklassen", label: "Hoeklassen (gelaste verbinding)", templateId: "hoeklassen", normen: ["NEN-EN 1993-1-1", "NEN-EN 1993-1-8", NB], status: "controleren" },
    ],
  },
  // Naslag en snelle rekenhulpen (templates/hulpmiddelen): tabellen en korte normformules als
  // klein rekenblad. Geen status: een hulpmiddel toetst niets en geeft geen oordeel. Zie
  // docs/hulpmiddelen.md.
  {
    kind: "category",
    id: "cat-hulpmiddelen",
    label: "Naslag en rekenhulpen",
    defaultExpanded: true,
    count: 1,
    children: [
      { kind: "item", id: "sheet-hm-staalprofielen", label: "Staalprofielen", templateId: "hm-staalprofielen", normen: ["NEN-EN 1993-1-1"] },
    ],
  },
];

export const bibliotheek: TreeNode[] = [
  {
    kind: "category",
    id: "rekentaal-samples",
    label: "Voorbeelden",
    defaultExpanded: false,
    count: 1,
    children: [
      { kind: "item", id: "cpd-rekentaal-demo", label: "Open CalcSheet Studio demo", templateId: "rekentaal-demo" },
    ],
  },
];

/** Wat de app van een sjabloon moet weten zodra het een exemplaar wordt. */
export interface ModuleInfo {
  templateId: string;
  label: string;
  status?: ModuleStatus;
  /** Categorie waaronder hij in de catalogus staat (Staal, Beton, ...). */
  categorie: string;
  /** De naam in beide talen, bij een module uit de online bibliotheek. */
  namen?: { nl: string; en: string };
  /** De normen als labels (`normLabels`). */
  normen?: readonly string[];
}

function verzamel(nodes: TreeNode[], categorie: string, uit: Record<string, ModuleInfo>) {
  for (const node of nodes) {
    if (node.kind === "item") {
      if (node.templateId && !uit[node.templateId]) {
        uit[node.templateId] = {
          templateId: node.templateId,
          label: node.label,
          status: node.status,
          categorie,
          ...(node.normen ? { normen: normLabels(node.normen) } : {}),
        };
      }
    } else {
      verzamel(node.children, node.kind === "category" ? node.label : categorie, uit);
    }
  }
}

/** Sjabloon-id naar label en status. De naam van een nieuw blad staat in moduleNaam.ts. */
export const modulesPerTemplate: Record<string, ModuleInfo> = (() => {
  const uit: Record<string, ModuleInfo> = {};
  verzamel(moduleCatalogus, "Algemeen", uit);
  verzamel(bibliotheek, "Bibliotheek", uit);
  return uit;
})();
