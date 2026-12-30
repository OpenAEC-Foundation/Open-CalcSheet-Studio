/**
 * Het blad uit het adres laden (insluiten.ts, docs/insluiten.md): een lesblad, een module
 * of een projectbestand van een webadres. Het vervangt het lege project waarmee de
 * webversie start.
 */
import i18next from "i18next";
import { useProjectStore } from "../store/projectStore";
import { leesProjectBestand } from "../store/projectBestand";
import { templates } from "../templates";
import { moduleNaam } from "../components/calc/moduleNaam";
import { rekenversie } from "../components/calc/bladVersie";
import { ADRES, voorbeeldVoor } from "./insluiten";

/** Wat er mis ging, in de taal van de app; `null` als het blad er staat. */
export async function laadUitAdres(): Promise<string | null> {
  const a = ADRES;
  if (!a) return null;
  const store = useProjectStore.getState();
  const taal = i18next.language?.split("-")[0] ?? "en";

  if (a.voorbeeld) {
    const v = voorbeeldVoor(a.voorbeeld, taal);
    if (!v) return i18next.t("werkruimte:insluiten.onbekend", { naam: a.voorbeeld });
    store.laadProject({ projectNaam: v.naam, exemplaren: [enkelBlad(v.naam, "leeg", v.bron)] });
    return null;
  }

  if (a.module) {
    const bron = templates[a.module];
    if (!bron) return i18next.t("werkruimte:insluiten.onbekend", { naam: a.module });
    const naam = (moduleNaam(a.module) ?? a.module).replace(/\s*\([^)]*\)\s*$/, "").trim();
    store.laadProject({ projectNaam: naam, exemplaren: [enkelBlad(naam, a.module, bron)] });
    return null;
  }

  if (a.project) {
    try {
      const antwoord = await fetch(a.project);
      if (!antwoord.ok) throw new Error(`HTTP ${antwoord.status}`);
      const naam = decodeURIComponent(new URL(a.project, window.location.href).pathname.split("/").pop() ?? "project").replace(/\.[^.]+$/, "");
      store.laadProject(leesProjectBestand(await antwoord.text(), naam));
    } catch (err) {
      return i18next.t("werkruimte:insluiten.projectMislukt", { fout: (err as Error).message });
    }
    if (a.blad) {
      const gezocht = a.blad.trim().toLowerCase();
      const blad = useProjectStore.getState().exemplaren.find((e) => e.naam.trim().toLowerCase() === gezocht);
      if (blad) useProjectStore.getState().selecteer(blad.id);
    }
    return null;
  }
  return null;
}

/** Het ene blad van een project uit het adres; zonder volgnummer achter de naam. */
function enkelBlad(naam: string, templateId: string, source: string) {
  return { id: "ex-adres-1", ref: "1", naam, templateId, source, bronVersie: rekenversie(source), waarden: {} };
}
