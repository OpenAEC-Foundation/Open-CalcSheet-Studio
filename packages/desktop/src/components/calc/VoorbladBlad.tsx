import { useMemo } from "react";
import i18next from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { useTranslation } from "react-i18next";
import { useProjectStore } from "../../store/projectStore";
import { VOORBLAD_PLEK, voorbladInvul, vulVoorblad } from "../../rapport/voorbladPlek";
import Voorblad from "../rapport/afdruk/Voorblad";
import { useRapportBureau, type RapportWeergave } from "../rapport/afdruk/useRapportWeergave";
import DocumentSectie from "../rapport/paneel/DocumentSectie";
import RevisieSectie from "../rapport/paneel/RevisieSectie";
import { NaarProjectgegevens, OpzetBron, Sectie } from "../rapport/paneel/velden";
import BureauBijwerken from "../rapport/paneel/BureauBijwerken";
import "../rapport/RapportPanel.css";
import "./ProjectGegevensPanel.css";

/**
 * De uitwerking van een blad met het voorblad erin, als het blad de plek ervoor heeft
 * (rapport/voorbladPlek.ts): gemaakt uit de projectgegevens en de documentgegevens van het
 * rapport, met de opmaak van het rapport zelf (Voorblad.tsx), in de taal van het rapport. Op
 * het scherm en op papier hetzelfde; een wijziging in de gegevens staat er meteen.
 */
export function useVoorbladPlek(html: string): string {
  const metPlek = html.includes(VOORBLAD_PLEK);
  const rapport = useProjectStore((s) => (metPlek ? s.rapport : null));
  const gegevens = useProjectStore((s) => (metPlek ? s.gegevens : null));
  const projectNaam = useProjectStore((s) => s.projectNaam);
  const bureau = useRapportBureau();
  return useMemo(() => {
    if (!rapport || !gegevens) return html;
    const w = {
      rapport,
      bureau,
      invul: voorbladInvul(gegevens, projectNaam, rapport, bureau.naam),
      t: i18next.getFixedT(rapport.taal, "rapport"),
    } as unknown as RapportWeergave;
    return vulVoorblad(html, renderToStaticMarkup(<Voorblad w={w} />));
  }, [html, rapport, gegevens, projectNaam, bureau]);
}

/**
 * Het invoerscherm van het blad Voorblad: de documentgegevens en de revisies van het rapport,
 * de projectgegevens op het voorblad (dezelfde velden als in de projectgegevens, geen kopie) en
 * het bijwerken van het bureau naar het bureauprofiel. Wat hier staat, is wat het voorblad toont.
 */
export default function VoorbladInvoer() {
  const { t } = useTranslation("rapport");
  return (
    <div className="rapport-panel">
      <div className="rapport-kop">
        <h1>{t("alsBladen.voorblad")}</h1>
        <p>{t("alsBladen.voorbladIntro")}</p>
        <NaarProjectgegevens />
      </div>
      <OpzetBron>
        <DocumentSectie projectvelden />
        <RevisieSectie />
        <Sectie id="bureau" titel={t("secties.bureau")} intro={t("alsBladen.bureauIntro")}>
          <BureauBijwerken />
        </Sectie>
      </OpzetBron>
    </div>
  );
}
