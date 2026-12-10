/**
 * Een tabel uit het model in de tekst van een blad (`@tabel`, core: modelTabelBlok.ts). De
 * rekenkern schrijft een lege `<div class="calc-modeltabel" data-def="…">`; hier komt de tabel
 * erin, op het scherm (Preview.tsx) en op papier (UitwerkingHtml.tsx), uit de gelezen modellen
 * van het project (store/modelTabel.ts rekent hem uit).
 *
 * Zolang een model gelezen wordt, draagt de plek `data-afdruk-laadt`: het afdrukken wacht
 * daarop. Een project zonder model geeft een regel met die melding; wat van de beschrijving
 * niet te lezen was, staat als regel onder de tabel.
 */
import { useLayoutEffect, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { ModelTabel, TabelVeld } from "@ifc-calc/core";
import { useProjectStore } from "../../store/projectStore";
import { doosVan, vloerOppervlak } from "../../store/aanzichtMaten";
import { maakTabel, tabelHtml, type TabelBron, type TabelMelding, type TabelWoorden } from "../../store/modelTabel";
import { categorie } from "../../model/categorie";
import type { ModelElement } from "../../model/ifcLezen";
import { useGelezenModellen } from "./useGelezenModellen";
import "./Plekbeeld.css";

const VELDEN: readonly TabelVeld[] = ["naam", "bouwlaag", "klasse", "oppervlakte", "hoogte", "breedte", "lengte", "onderkant", "bovenkant", "peil"];

function leesDefinitie(blok: HTMLElement): ModelTabel | null {
  try {
    const d = JSON.parse(blok.dataset.def ?? "") as ModelTabel;
    return d && typeof d === "object" && Array.isArray(d.kolommen) && Array.isArray(d.onbekend) ? d : null;
  } catch {
    return null;
  }
}

/** Een element als rij van een tabel; null zonder vorm. */
export function alsTabelBron(e: ModelElement): TabelBron | null {
  const doos = doosVan(e.posities);
  return doos ? { id: e.id, naam: e.naam, bouwlaag: e.bouwlaag ?? "", klasse: e.klasse, doos, oppervlakte: vloerOppervlak(e.posities, e.indices) } : null;
}

function regel(tekst: string): HTMLElement {
  const p = document.createElement("p");
  p.className = "calc-aanzicht-melding calc-aanzicht-noot";
  p.textContent = tekst;
  return p;
}

/** Vult de tabellen uit het model in de uitwerking van een blad. */
export function useModelTabellen(ref: RefObject<HTMLElement | null>, html: string) {
  const heeft = html.includes("calc-modeltabel");
  const heeftModel = useProjectStore((s) => s.modellen.length > 0);
  const { laadt, klaar } = useGelezenModellen(heeft);
  const { t, i18n } = useTranslation("beelden");

  useLayoutEffect(() => {
    const wortel = ref.current;
    if (!wortel || !heeft) return;
    const taal = i18n.language;
    const woorden: TabelWoorden = {
      veld: Object.fromEntries(VELDEN.map((v) => [v, t(`afdruk.modelTabel.veld.${v}`)])) as Record<TabelVeld, string>,
      eis: t("afdruk.modelTabel.eis"),
      oordeel: t("afdruk.modelTabel.oordeel"),
      voldoet: t("afdruk.modelTabel.voldoet"),
      voldoetNiet: t("afdruk.modelTabel.voldoetNiet"),
      totaal: t("afdruk.modelTabel.totaal"),
      getal: (n, d) => n.toLocaleString(taal, { minimumFractionDigits: d, maximumFractionDigits: d }),
    };
    const noot = (m: TabelMelding) => (m.soort === "onbekend" ? t("afdruk.aanzichtNoot.onbekend", { tekst: m.tekst }) : t(`afdruk.modelTabel.${m.soort}`));
    for (const blok of wortel.querySelectorAll<HTMLElement>("div.calc-modeltabel[data-def]")) {
      const def = leesDefinitie(blok);
      if (!def) continue;
      const zet = (sleutel: string, inhoud: () => void, laden = false) => {
        if (laden) blok.setAttribute("data-afdruk-laadt", "");
        else blok.removeAttribute("data-afdruk-laadt");
        if (blok.dataset.sleutel === sleutel) return;
        blok.dataset.sleutel = sleutel;
        inhoud();
      };
      if (!heeftModel) {
        zet("geen", () => blok.replaceChildren(regel(t("afdruk.modelTabel.geenModel"))));
        continue;
      }
      if (laadt) {
        zet("laadt", () => blok.replaceChildren(regel(t("afdruk.modelTabel.laadt"))), true);
        continue;
      }
      // De rijen van het soort dat de tabel vraagt: de ruimten, of de bouwdelen van één klasse.
      const bron = def.bron;
      const elementen = !bron || bron.soort === "bouwlagen" ? []
        : bron.soort === "ruimten" ? klaar.flatMap((m) => m.model.ruimten ?? [])
          : klaar.flatMap((m) => m.model.elementen.filter((e) => categorie(e.klasse).toLowerCase() === bron.klasse.toLowerCase()));
      const sleutel = `${klaar.map((m) => m.hash).join(" ")}|${taal}|${blok.dataset.def}`;
      zet(sleutel, () => {
        const uit = maakTabel(def, elementen.flatMap((e) => alsTabelBron(e) ?? []), klaar.flatMap((m) => m.model.peilen), woorden);
        // De tabel bestaat uit getallen en uit namen die als tekst zijn gecodeerd (tabelHtml).
        blok.innerHTML = tabelHtml(uit);
        for (const m of uit.meldingen) blok.appendChild(regel(noot(m)));
      });
    }
    // Zonder lijst van afhankelijkheden, zoals bij de aanzichten: de uitwerking wordt ook om
    // andere redenen opnieuw neergezet, en dan is de plek weer leeg.
  });
}
