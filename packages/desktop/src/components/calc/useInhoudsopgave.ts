import { useContext, useMemo } from "react";
import i18next from "i18next";
import { INHOUD_PLEK, inhoudHtml, inhoudVanBladen } from "../../rapport/inhoudVanBladen";
import { BIJLAGE_A } from "../../rapport/opzet";
import { inTaal } from "../../rapport/meertalig";
import { useProjectStore } from "../../store/projectStore";
import { koppenUitBron } from "../../rapport/uitBladen";
import { bladSoortVan } from "./bladSoorten";
import { useBladResultaten } from "../../rekenen/doorrekening";
import { VervallenBladen } from "./vervallen";
import { useVoorbladPlek } from "./VoorbladBlad";
import { bladenMetHoofdstukken, inBerekeningen, useHoofdstukPlekken, useWeergaveInvoer } from "./HoofdstukBlad";

/**
 * De uitwerking van een blad met de inhoudsopgave erin, als het blad de plek ervoor heeft
 * (`<div data-inhoudsopgave></div>`, het Voorblad): gemaakt uit de bladen van het project
 * (rapport/inhoudVanBladen.ts), in de taal van het rapport. Op het scherm (Preview.tsx) en
 * op papier (UitwerkingHtml.tsx) hetzelfde.
 */
export function useInhoudsopgave(bron: string): string {
  // Het voorblad op zijn plek (VoorbladBlad.tsx), uit de gegevens van het project.
  const metVoorblad = useVoorbladPlek(bron);
  // Een hoofdstuk op zijn plek (HoofdstukBlad.tsx), uit de gegevens van het rapport.
  const html = useHoofdstukPlekken(metVoorblad);
  const metInhoud = html.includes(INHOUD_PLEK);
  const exemplaren = useProjectStore((s) => (metInhoud ? s.exemplaren : null));
  const taal = useProjectStore((s) => s.rapport.taal);
  const rapport = useProjectStore((s) => s.rapport);
  // De koppen van een blad met de plek van een hoofdstuk staan niet in zijn rekentekst.
  const invoer = useWeergaveInvoer(metInhoud);
  // Een onderdeel dat bij de keuzes niet voorkomt, staat niet in de inhoud (vervallen.ts).
  const papier = useContext(VervallenBladen);
  const ids = useMemo(() => (papier || !exemplaren ? [] : exemplaren.map((e) => e.id)), [papier, exemplaren]);
  const uitkomsten = useBladResultaten(ids);
  const weg = papier ? [...papier].join() : ids.filter((_, i) => uitkomsten[i]?.vervalt).join();
  return useMemo(() => {
    if (!exemplaren) return html;
    const vervallen = new Set(weg.split(","));
    const over = exemplaren.filter((e) => !vervallen.has(e.id));
    const t = i18next.getFixedT(taal, "rapport");
    const bladen = invoer ? bladenMetHoofdstukken(over, { ...invoer, exemplaren: over }) : over;
    // De ankers van de bladen zoals de afdruk van het project ze zet (PrintDocument.tsx).
    const regels = inhoudVanBladen(bladen, inTaal(BIJLAGE_A, taal), (id) => `blad-${id}`, koppenUitBron, (b) => !!bladSoortVan(b), inBerekeningen(rapport, over));
    return html.replace(INHOUD_PLEK, inhoudHtml(regels, t("afdruk.inhoud.titel"), t("afdruk.inhoud.bijlage")));
  }, [html, exemplaren, taal, invoer, rapport, weg]);
}
