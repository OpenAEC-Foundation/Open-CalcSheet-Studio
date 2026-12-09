import { useTranslation } from "react-i18next";
import RibbonGroup from "./RibbonGroup";
import RibbonButton from "./RibbonButton";
import { b2, reportIcon } from "./calcIcons";
import { useModuleKiezer } from "../../store/moduleKiezer";
import { useNormpakkettenVenster } from "../../requirements/normen/NormpakkettenVenster";

const normenIcon = b2("symbol.library-settings", "calculations");

/**
 * Tab Rapporten en Requirements: de tab van de extensie. Eén knop, Rapport toevoegen, opent de
 * bibliotheek met alle rapporten (components/calc/ModuleKiezer.tsx, tabblad Rapporten); daar
 * kies je het rapport, bewaar je een eigen template en lees je templates in. Er staat geen knop
 * per rapportsoort in het lint. De normpakketten gelden voor het hele project en staan er
 * daarom naast.
 */
export default function RapportenTab() {
  const { t } = useTranslation("ribbon");
  const openModuleKiezer = useModuleKiezer((s) => s.openen);

  return (
    <div className="ribbon-content">
      <div className="ribbon-groups">
        <RibbonGroup label={t("rapporten.rapport")}>
          <RibbonButton icon={reportIcon} label={t("calc.addReport")} size="large" title={t("rapporten.toevoegenUitleg")}
            onClick={() => openModuleKiezer("rapporten")} />
        </RibbonGroup>
        <RibbonGroup label={t("rapporten.project")}>
          <RibbonButton icon={normenIcon} label={t("rapporten.normpakketten")} size="large" title={t("rapporten.normpakkettenUitleg")}
            onClick={() => useNormpakkettenVenster.setState({ open: true })} />
        </RibbonGroup>
      </div>
    </div>
  );
}
