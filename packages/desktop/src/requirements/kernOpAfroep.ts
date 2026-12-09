/**
 * De Requirements-kern (Rust als WebAssembly, kern.ts) laadt pas als het project hem nodig
 * heeft: zodra er een blad van de extensie in staat, of het bouwmodel opengaat. Een project
 * zonder Requirements laadt hem dus nooit. De editors en afdrukken wachten op `useKern`.
 */
import { useProjectStore } from "../store/projectStore";
import { isRequirementsBlad } from "../store/spreadsheetBlad";
import { BOUWMODEL_ID } from "../store/bouwmodel";
import { laadKern } from "./kern";

let gevraagd = false;

function kijk(s: { exemplaren: { templateId?: string }[]; activeId: string }) {
  if (gevraagd) return;
  if (s.activeId !== BOUWMODEL_ID && !s.exemplaren.some(isRequirementsBlad)) return;
  gevraagd = true;
  laadKern().catch((err) => {
    gevraagd = false;
    console.error("Requirements-kern laden mislukt:", err);
  });
}

/** Volgt het project en laadt de kern zodra hij nodig is. */
export function laadKernOpAfroep() {
  kijk(useProjectStore.getState());
  useProjectStore.subscribe(kijk);
}
