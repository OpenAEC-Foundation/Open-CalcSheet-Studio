import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { blokkenVan, htmlVanTekstregels, vulHoofdstukPlekken } from "../../rapport/hoofdstukPlek";
import { useProjectStore } from "../../store/projectStore";
import OpmaakVeld from "../rapport/paneel/OpmaakVeld";
import { stukkenOmTeBewerken, useWeergaveInvoer } from "./HoofdstukBlad";
import { schoonUitwerking } from "./uitwerkingOpschonen";
import "./PlekBewerker.css";

/** De tekst van één onderdeel van het rapport, te bewerken op zijn plek in het hoofdstuk. */
function TekstOpPlek({ id, eerste, onKlaar }: { id: string; eerste: boolean; onKlaar: () => void }) {
  const { t } = useTranslation("rapport");
  const tekst = useProjectStore((s) => s.rapport.teksten[id] ?? "");
  const subkoppen = useProjectStore((s) => s.rapport.opmaak.subkoppen);
  const zet = useProjectStore((s) => s.zetRapportVeld);
  return (
    <OpmaakVeld
      waarde={tekst}
      onChange={(v) => zet(`teksten.${id}`, v)}
      subkoppen={subkoppen}
      klasse="plek-tekst"
      placeholder={t("opmaak.typHier")}
      autoFocus={eerste}
      onEscape={onKlaar}
      extra={<button type="button" className="opmaak-knop plek-klaar" onMouseDown={(e) => e.preventDefault()} onClick={onKlaar}>{t("opmaak.klaar")}</button>}
    />
  );
}

/**
 * Een blok van een hoofdstuk op het canvas bewerken (rapport/hoofdstukPlek.ts): het blok blijft
 * staan zoals het in het rapport komt, en waar een tekst van het rapport staat, typ je in die
 * tekst zelf, met de opmaak in beeld (OpmaakVeld.tsx). Wat je typt gaat naar het rapport; het
 * blok en het formulier van het hoofdstuk tonen het meteen.
 *
 * `tekst`: de rekentekst van het blok, met de plek erin. Die verandert hier niet.
 */
export default function PlekBewerker({ tekst, onKlaar }: { tekst: string; onKlaar: () => void }) {
  const { t } = useTranslation("rapport");
  const invoer = useWeergaveInvoer(true);
  const wortel = useRef<HTMLDivElement>(null);
  const [plekken, zetPlekken] = useState<HTMLElement[]>([]);

  // De opmaak van het hoofdstuk met een lege plek per tekst. Die hangt niet van de teksten af:
  // tijdens het typen blijft hij gelijk, en React laat hem dan staan.
  const html = useMemo(() => {
    if (!invoer) return "";
    const blokken = blokkenVan(invoer.exemplaren.map((e) => e.source));
    return schoonUitwerking(vulHoofdstukPlekken(htmlVanTekstregels(tekst), (anker) => stukkenOmTeBewerken(invoer, anker), blokken));
  }, [tekst, invoer]);
  const inhoud = useMemo(() => ({ __html: html }), [html]);

  useLayoutEffect(() => {
    zetPlekken(Array.from(wortel.current?.querySelectorAll<HTMLElement>("[data-tekst]") ?? []));
  }, [html]);

  // Een klik buiten het blok sluit het, zoals het invoervak van een gewone eenheid.
  useEffect(() => {
    const klik = (e: MouseEvent) => {
      if (!wortel.current?.parentElement?.contains(e.target as Node)) onKlaar();
    };
    document.addEventListener("mousedown", klik);
    return () => document.removeEventListener("mousedown", klik);
  }, [onKlaar]);

  return (
    <div
      className="plek-bewerker"
      onKeyDown={(e) => {
        if (e.key === "Escape") onKlaar();
      }}
    >
      <div ref={wortel} className="ifc-calc" dangerouslySetInnerHTML={inhoud} />
      {plekken.map((el, i) => createPortal(<TekstOpPlek id={el.dataset.tekst ?? ""} eerste={i === 0} onKlaar={onKlaar} />, el, el.dataset.tekst))}
      {plekken.length === 0 && (
        <div className="plek-geen-tekst">
          <span>{t("opmaak.geenTekst")}</span>
          <button type="button" className="opmaak-knop plek-klaar" onClick={onKlaar}>{t("opmaak.klaar")}</button>
        </div>
      )}
    </div>
  );
}
