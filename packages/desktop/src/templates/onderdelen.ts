import type { Component, ComponentDeel } from "../store/bladBoom";
import type { ModuleRapport } from "../store/moduleRapport";
import vloerOpPalen from "./vloer-op-palen.cpd?raw";
import vloerPons from "./vloer-pons.cpd?raw";
import vloerPaal from "./vloer-paal.cpd?raw";

/**
 * De ingebouwde modules die als groep in het project komen: het blad van de module zelf, met de
 * toetsen als eigen bladen eronder. Een toets neemt zijn invoer over van het blad erboven
 * (`@vloer.V_bi`, store/bladBoom.ts), dus er hoeft niets te worden overgetypt.
 */

const ponstoets = (sleutel: string, nl: string, en: string, ligging: string, reactie: string, wapening: string): ComponentDeel => ({
  sleutel,
  ouder: "vloer",
  naam: { nl, en },
  blad: vloerPons,
  waarden: {
    ligging,
    V_Ed: `@vloer.${reactie}`,
    d_kop: "@vloer.c_dr",
    a_r: "@vloer.a_r",
    h: "@vloer.h",
    d: "@vloer.d_1",
    ρ_l: `@vloer.${wapening}`,
    betonklasse: "@vloer.betonklasse",
    kop: "@vloer.kop",
    b_k: "@vloer.b_k",
    h_p: "@vloer.t_p",
    d_p: "@vloer.d_0",
    ponswap: "@vloer.ponswap",
    ø_pw: "@vloer.ø_pw",
    n_p: "@vloer.n_p1",
    n_r: "@vloer.n_rr",
  },
});

export const ingebouwdeComponenten: Readonly<Record<string, Component>> = {
  "vloer-op-palen": {
    delen: [
      { sleutel: "vloer", naam: { nl: "Bedrijfsvloer op palen", en: "Pile-supported floor" }, blad: vloerOpPalen },
      ponstoets("pons_bi", "Ponstoets binnenpaal", "Punching check, inner pile", "1", "V_bi", "ρ_bi"),
      ponstoets("pons_ra", "Ponstoets randpaal", "Punching check, edge pile", "2", "V_ra", "ρ_ra"),
      ponstoets("pons_ho", "Ponstoets hoekpaal", "Punching check, corner pile", "3", "V_ho", "ρ_ho"),
      {
        sleutel: "paal",
        ouder: "vloer",
        naam: { nl: "Paaltoets", en: "Pile check" },
        blad: vloerPaal,
        waarden: {
          F_c_d: "@vloer.R_paal",
          R_c_d: "@vloer.R_ptd",
          R_s_d: "@vloer.S_ptd",
          vorm: "@vloer.pt_vorm",
          b_s: "@vloer.pt_maat",
          L_p: "@vloer.L_pt",
          z_p: "@vloer.z_pt",
        },
      },
    ],
  },
};

/** Het complete rapport bij een ingebouwde module: Rapport toevoegen, Complete rapporten. */
export const ingebouwdeRapporten: Readonly<Record<string, ModuleRapport>> = {
  "vloer-op-palen": {
    titel: { nl: "Bedrijfsvloer op palen", en: "Pile-supported floor" },
    teksten: {
      projectomschrijving: {
        nl: "Het project omvat het realiseren van een bedrijfsvloer op palen.",
        en: "The project comprises the construction of a pile-supported floor.",
      },
      wijziging: {
        nl: "De vloer is een betonvloer op een regelmatig raster van palen.\nDe vloer draagt de belasting in twee richtingen af naar de palen; de grond onder de vloer draagt niet mee.",
        en: "The floor is a concrete slab on a regular grid of piles.\nThe slab carries the load in two directions to the piles; the soil below the slab does not contribute.",
      },
      "uitvoering-nieuwbouw": {
        nl: "-Kalenderstaten en paalafwijkingen naar de constructeur sturen.\n-Wapeningscontroles van de vloer en van de paalkoppen voor elke stort.",
        en: "-Send the pile driving records and pile deviations to the structural engineer.\n-Inspect the reinforcement of the slab and of the pile heads before every pour.",
      },
    },
    klassen: [{ categorie: "E", symbool: "q_k1", qk: "@q_k" }],
    gevolgklasse: "1",
    soortBouwwerk: { nl: "Bedrijfshal", en: "Industrial hall" },
    opbouwen: [{
      groep: "vloerenDaken", naam: { nl: "Betonvloer", en: "Concrete slab" },
      lagen: [
        { naam: { nl: "gewapend beton", en: "reinforced concrete" }, d: "@h", rho: "25,0" },
        { naam: { nl: "afwerking en installaties", en: "finishes and services" }, p: "@g_afw" },
      ],
    }],
  },
};
