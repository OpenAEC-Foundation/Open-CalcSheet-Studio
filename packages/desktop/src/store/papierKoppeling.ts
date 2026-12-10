import { PAPIER, paginaRegels, zetPapier, type Papiersoort } from "../components/calc/paginering";
import { useProjectStore } from "./projectStore";
import { papierVan, type ProjectGegevens } from "./projectGegevens";

/**
 * Het papier van de uitdraai volgt de projectinstelling `papierformaat`
 * (store/projectGegevens.ts). Hier komt die keuze op alle plekken die haar nodig hebben:
 *
 *   paginering.ts        de maten waarmee de vellen worden verdeeld (`zetPapier`)
 *   --vel-breedte,
 *   --vel-hoogte         de maat van een vel in het voorbeeld en op papier (AfdrukVoorbeeld.css)
 *   @page                het papier voor de printer: een stijlblad dat de A4-regels uit de
 *                        opmaakbestanden overschrijft zodra het project op Letter staat
 *
 * A4 is de standaard en laat alles zoals het was: dan staat er geen stijlblad bij.
 */

const STIJL_ID = "papier-pagina";

function pasToe(papier: Papiersoort): void {
  zetPapier(papier);
  if (typeof document === "undefined") return;
  const wortel = document.documentElement.style;
  wortel.setProperty("--vel-breedte", `${PAPIER[papier].breedte}mm`);
  wortel.setProperty("--vel-hoogte", `${PAPIER[papier].hoogte}mm`);
  let stijl = document.getElementById(STIJL_ID);
  const regels = paginaRegels(papier);
  if (!regels) {
    stijl?.remove();
    return;
  }
  if (!stijl) {
    stijl = document.createElement("style");
    stijl.id = STIJL_ID;
    document.head.appendChild(stijl);
  }
  stijl.textContent = regels;
}

let vorige: Papiersoort | null = null;
const volg = (gegevens: ProjectGegevens) => {
  const papier = papierVan(gegevens);
  if (papier === vorige) return;
  vorige = papier;
  pasToe(papier);
};

volg(useProjectStore.getState().gegevens);
useProjectStore.subscribe((s) => volg(s.gegevens));
