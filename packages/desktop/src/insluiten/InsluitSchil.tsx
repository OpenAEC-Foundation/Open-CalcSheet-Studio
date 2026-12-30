/**
 * De schil van de app als hij is ingesloten (insluiten.ts): een smalle kop met de naam van
 * het blad, en daaronder de invoer en de uitwerking naast elkaar. Op een smal scherm onder
 * elkaar. Met de knop Rekentekst komt de code in plaats van de invoer, zodat de lezer ziet
 * hoe het blad rekent en het zelf kan veranderen.
 */
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore } from "../store/projectStore";
import { ADRES, volledigeAppAdres } from "./insluiten";
import "./InsluitSchil.css";

export default function InsluitSchil({ invoer, code, uitwerking, melding, opnieuw }: {
  invoer: ReactNode | null;
  code: ReactNode;
  uitwerking: ReactNode;
  melding: string | null;
  opnieuw: () => void;
}) {
  const { t } = useTranslation("werkruimte");
  const naam = useProjectStore((s) => s.exemplaren.find((e) => e.id === s.activeId)?.naam ?? s.projectNaam);
  const [codeOpen, setCodeOpen] = useState(ADRES?.code ?? false);
  // Zonder invoerscherm (een blad zonder invoervelden) is de code het enige wat links kan staan.
  const links = codeOpen || !invoer ? code : invoer;

  return (
    <div className="ins-schil">
      <header className="ins-kop">
        <span className="ins-merk" aria-hidden="true" />
        <h1 className="ins-naam">{naam}</h1>
        <div className="ins-knoppen">
          {invoer && (
            <button type="button" className="oa-button" aria-pressed={codeOpen} onClick={() => setCodeOpen((o) => !o)}>
              {codeOpen ? t("insluiten.invoer") : t("insluiten.rekentekst")}
            </button>
          )}
          <button type="button" className="oa-button" onClick={opnieuw} title={t("insluiten.opnieuwUitleg")}>
            {t("insluiten.opnieuw")}
          </button>
          <a className="oa-button oa-button--primary" href={volledigeAppAdres()} target="_blank" rel="noopener">
            {t("insluiten.openen")}
          </a>
        </div>
      </header>
      {melding && <p className="ins-melding" role="alert">{melding}</p>}
      <main className="ins-lijf">
        <div className="ins-vak ins-links">{links}</div>
        <div className="ins-vak ins-rechts">{uitwerking}</div>
      </main>
    </div>
  );
}
