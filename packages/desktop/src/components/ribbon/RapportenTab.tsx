import { useTranslation } from "react-i18next";
import RibbonGroup from "./RibbonGroup";
import RibbonButton from "./RibbonButton";
import RibbonButtonStack from "./RibbonButtonStack";
import { ModuleGroepen } from "./ModuleTab";
import { isSchermLint, useModuleLint } from "../../store/moduleLint";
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
 *
 * Staat er een rapport open, dan volgt daarachter het deel dat bij dat rapport hoort (ModuleTab.tsx):
 * één tab voor alles wat met rapporten te maken heeft.
 */
export default function RapportenTab() {
  const { t } = useTranslation("ribbon");
  const openModuleKiezer = useModuleKiezer((s) => s.openen);
  const open = useModuleLint((s) => s.eigenaar !== null && !isSchermLint(s.eigenaar));

  // Rapport toevoegen staat altijd helemaal links, op dezelfde plek en even groot.
  const normen = (
    <RibbonButton icon={normenIcon} label={t("rapporten.normpakketten")} size={open ? "small" : "large"} title={t("rapporten.normpakkettenUitleg")}
      onClick={() => useNormpakkettenVenster.setState({ open: true })} />
  );

  return (
    <div className="ribbon-content">
      <div className="ribbon-groups">
        <RibbonGroup label={t("rapporten.rapport")}>
          <RibbonButton icon={reportIcon} label={t("calc.addReport")} size="large" title={t("rapporten.toevoegenUitleg")}
            onClick={() => openModuleKiezer("rapporten")} />
          {open ? <RibbonButtonStack>{normen}</RibbonButtonStack> : normen}
        </RibbonGroup>
        {open && <ModuleGroepen />}
      </div>
    </div>
  );
}
