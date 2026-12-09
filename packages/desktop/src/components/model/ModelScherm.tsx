/**
 * Het scherm Model: één plek voor het 3D-model van het project, met twee tabs.
 *
 *   Model        de gekoppelde modellen in 3D, stramien en peilen, elementen en hun maten,
 *                rekenbladen koppelen en aanzichten bewaren (ModelPaneel.tsx);
 *   Bouwplaats   het model met de inrichting van de bouwplaats eromheen, het programma van
 *                eisen in 3D en de toetsing van de bouwplaats (requirements/model/ModelPanel.tsx).
 *
 * Beide tabs werken met hetzelfde model: je koppelt het één keer (model/modelEnBouwplaats.ts).
 * De tab is wat er in de werkruimte open staat (MODEL_ID of BOUWMODEL_ID), zodat het lint,
 * de projectboom en de MCP-tools hun eigen deel blijven vinden.
 */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore, MODEL_ID } from "../../store/projectStore";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import { koppelIngeslotenModel, stelModelEnBouwplaatsIn } from "../../model/modelEnBouwplaats";
import ModelPaneel from "./ModelPaneel";
import ModelPanel from "../../requirements/model/ModelPanel";
import "./ModelScherm.css";

export type ModelDeel = "model" | "bouwplaats";

export default function ModelScherm({ deel }: { deel: ModelDeel }) {
  const { t } = useTranslation("werkruimte");
  const selecteer = useProjectStore((s) => s.selecteer);

  // Een project met alleen een model in het project zelf krijgt dat als gekoppeld model.
  useEffect(() => {
    stelModelEnBouwplaatsIn();
    void koppelIngeslotenModel().catch((err) => console.warn("Het model in het project koppelen mislukt:", err));
  }, []);

  const tab = (id: ModelDeel, doel: string) => (
    <button type="button" role="tab" aria-selected={deel === id} className={`model-scherm-tab${deel === id ? " actief" : ""}`}
      title={t(`model.tab.${id}Uitleg`)} onClick={() => selecteer(doel)}>
      {t(`model.tab.${id}`)}
    </button>
  );

  return (
    <div className="model-scherm">
      <div className="model-scherm-tabs" role="tablist" aria-label={t("model.browser")}>
        {tab("model", MODEL_ID)}
        {tab("bouwplaats", BOUWMODEL_ID)}
      </div>
      <div className="model-scherm-inhoud" role="tabpanel">
        {deel === "model" ? <ModelPaneel /> : <ModelPanel />}
      </div>
    </div>
  );
}
