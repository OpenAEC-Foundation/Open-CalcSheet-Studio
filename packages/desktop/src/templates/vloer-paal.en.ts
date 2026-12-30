import type { BladVertaling } from "../components/calc/uitvoerTaal";

/**
 * De paaltoets onder de bedrijfsvloer (vloer-paal.cpd) in het Engels. Wijzig je daar een tekst,
 * dan hoort die hier ook: scripts/check-uitvoer-taal.mjs somt op wat nog ontbreekt.
 */
export const vloerPaalEn: BladVertaling = {
  marker: "\"Paaltoets —",
  markerVertaald: "\"Pile check —",
  tekst: {
    "Paaltoets — funderingspaal onder de vloer": "Pile check — foundation pile under the floor",
    "De grootste paalreactie van de vloer tegen wat de grond draagt en wat de schacht draagt. De paal en zijn draagvermogen komen uit het funderingsadvies bij de vloer": "The largest pile reaction of the floor against what the soil carries and what the shaft carries. The pile and its bearing capacity come from the foundation advice at the floor",
    "Paal en belasting": "Pile and load",
    "grootste paalreactie, rekenwaarde": "largest pile reaction, design value",
    "draagvermogen van de paal in de grond, rekenwaarde": "bearing capacity of the pile in the soil, design value",
    "wat de schacht draagt, rekenwaarde": "what the shaft carries, design value",
    "Doorsnede van de paal": "Cross-section of the pile",
    "rond": "circular",
    "vierkant": "square",
    "maat van de schacht": "size of the shaft",
    "lengte van de paal": "length of the pile",
    "paalpuntniveau, NAP": "pile toe level, NAP",
    "schacht {{TK_5}} mm": "shaft {{TK_5}} mm",
    "lengte {{TK_6}} m": "length {{TK_6}} m",
    "punt NAP {{TK_7}} m": "toe NAP {{TK_7}} m",
    "Toets": "Check",
    "in de grond (NEN 9997-1, 2.4.7.3)": "in the soil (NEN 9997-1, 2.4.7.3)",
    "in de schacht": "in the shaft",
    "Samenvatting": "Summary",
    "Maatgevende UC": "Governing UC",
    "de paal voldoet": "the pile is OK",
    "de paal voldoet niet": "the pile is not OK",
    "Eindoordeel: niet getoetst": "Final verdict: not checked",
    "de paalreactie of het draagvermogen ontbreekt nog. Reken eerst de vloer, en koppel daar het funderingsadvies": "the pile reaction or the bearing capacity is still missing. Calculate the floor first, and link the foundation advice there",
  },
  namen: { UC_grond: "UC_soil", UC_schacht: "UC_shaft" },
};
