import { useSyncExternalStore } from "react";
import { PAPIER, paginaRegels, papierNu, zetPapier, type Papiersoort } from "../components/calc/paginering";
import { useHuisstijlen } from "./huisstijlen";
import { useProjectStore } from "./projectStore";
import { papierVan } from "./projectGegevens";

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
 *
 * Met een huisstijl is het papier altijd A4: het briefpapier, de omslag en de plek van elke
 * tekst daarin zijn op A4 gemaakt (rapport/huisstijlPakket.ts), en op Letter vallen ze af.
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

/** Het papier van de uitdraai: dat van het project, of A4 zolang een huisstijl geldt. */
function geldendPapier(): Papiersoort {
  const project = useProjectStore.getState();
  const { pakketten, gekozen } = useHuisstijlen.getState();
  // Dezelfde regel als useRapportPakket (components/rapport/afdruk/useRapportWeergave.ts).
  const huisstijl = project.rapport.huisstijlBron !== "openaec" && pakketten.some((p) => p.slug === gekozen);
  return huisstijl ? "a4" : papierVan(project.gegevens);
}

const luisteraars = new Set<() => void>();
let vorige: Papiersoort | null = null;
const volg = () => {
  const papier = geldendPapier();
  if (papier === vorige) return;
  vorige = papier;
  pasToe(papier);
  luisteraars.forEach((l) => l());
};

volg();
useProjectStore.subscribe(volg);
useHuisstijlen.subscribe(volg);

const abonneer = (l: () => void) => {
  luisteraars.add(l);
  return () => void luisteraars.delete(l);
};

/** Het papier van de uitdraai, voor een component dat bij een wijziging opnieuw moet tekenen. */
export const usePapier = (): Papiersoort => useSyncExternalStore(abonneer, papierNu);
