import { useMemo } from "react";
import { bijlageAnker, bijlageBladAnker, type Inhoudsregel } from "../../../rapport/opzet";
import InhoudsRegels, { uitslagRegel, type Regel } from "../advies/InhoudsRegels";
import type { RapportWeergave } from "./useRapportWeergave";

/**
 * De inhoudsopgave van het constructierapport, in dezelfde vorm als die van elk ander rapport
 * (advies/InhoudsRegels.tsx): hoofdstukken, paragrafen, bladen met hun uitslag, en de bijlagen.
 * Inhoud.tsx maakt de oude indeling, alleen nog voor het blad Voorblad.
 */
export default function RapportInhoud({ w }: { w: RapportWeergave }) {
  const regels = useMemo(() => {
    const uitslagen = new Map(w.bladen.map((b) => [bijlageBladAnker(b.ex.id), b.resultaat]));
    const regel = (r: Inhoudsregel): Regel => {
      const u = uitslagen.get(r.anker) ?? w.bladen.find((b) => r.niveau === 2 && r.titel === b.ex.naam)?.resultaat;
      return {
        id: r.anker, nr: r.nummer, tekst: r.titel, diep: r.niveau > 1,
        ...uitslagRegel(u, w.taal),
      };
    };
    return [
      ...w.inhoud.map(regel),
      ...w.bijlagen.flatMap((b): Regel[] => [
        { id: bijlageAnker(b.letter), nr: b.letter, tekst: `${w.t("afdruk.inhoud.bijlage")} ${b.letter}: ${b.titel}`, ...(b.letter === "A" ? {} : { zonderPagina: true }) },
        ...(b.letter === "A" ? w.inhoudBijlage.map(regel) : []),
      ]),
    ];
  }, [w]);
  return (
    <section className="adv-blad adv-toc">
      <h1 className="adv-toc-titel">{w.t("afdruk.inhoud.titel")}</h1>
      <InhoudsRegels regels={regels} />
    </section>
  );
}
