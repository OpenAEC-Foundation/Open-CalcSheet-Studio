/**
 * De hulpmiddelen: naslagtabellen en snelle rekenhulpen als klein rekenblad. Ze staan in
 * de modulekiezer onder "Naslag en rekenhulpen" (components/calc/projectTree.ts); de
 * vertalingen van de uitvoer staan in vertaling.ts. Zie docs/hulpmiddelen.md.
 */
import staalprofielen from "./staalprofielen.cpd?raw";

export const hulpmiddelen: Record<string, string> = {
  "hm-staalprofielen": staalprofielen,
};
