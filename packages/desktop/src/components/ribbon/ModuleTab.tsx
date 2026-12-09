import RibbonGroup from "./RibbonGroup";
import RibbonButton from "./RibbonButton";
import RibbonButtonStack from "./RibbonButtonStack";
import { b2 } from "./calcIcons";
import { useTranslation } from "react-i18next";
import { useModuleLint, type LintGroep, type LintKnop } from "../../store/moduleLint";
import { useProjectStore } from "../../store/projectStore";
import { isRequirementsBlad } from "../../store/spreadsheetBlad";
import { bewaarBladAlsTemplate } from "../../requirements/templates/inApp";

/** Kleine knoppen na elkaar staan per drie onder elkaar, zoals in de andere tabs. */
function inStapels(knoppen: LintKnop[]): (LintKnop | LintKnop[])[] {
  const uit: (LintKnop | LintKnop[])[] = [];
  for (const k of knoppen) {
    const laatste = uit[uit.length - 1];
    if (k.klein && Array.isArray(laatste) && laatste.length < 3) laatste.push(k);
    else uit.push(k.klein ? [k] : k);
  }
  return uit;
}

function Knop({ k }: { k: LintKnop }) {
  return (
    <RibbonButton
      icon={b2(k.icoon, k.sprite ?? "calculations")}
      label={k.label}
      title={k.titel}
      size={k.klein ? "small" : "large"}
      active={k.actief}
      disabled={k.uitgeschakeld}
      onClick={k.doe}
    />
  );
}

/**
 * Het lint van de module die openstaat: de groepen en knoppen die zijn editor aanmeldt
 * (store/moduleLint.ts). Is dat een Requirements-blad, dan komt er een groep Template bij om het
 * blad als eigen rapporttemplate te bewaren (requirements/templates/).
 */
export default function ModuleTab() {
  const { t } = useTranslation("rapporttemplates");
  const groepen = useModuleLint((s) => s.groepen);
  const eigenaar = useModuleLint((s) => s.eigenaar);
  const isBlad = useProjectStore((s) => s.exemplaren.some((e) => e.id === eigenaar && isRequirementsBlad(e)));
  const alle: LintGroep[] = isBlad && eigenaar
    ? [...groepen, {
        label: t("lint.groep"),
        knoppen: [{ id: "bewaar-als-template", label: t("lint.bewaar"), titel: t("lint.bewaarUitleg"), icoon: "file.save", sprite: "standard", doe: () => bewaarBladAlsTemplate(eigenaar) }],
      }]
    : groepen;
  return (
    <div className="ribbon-content">
      <div className="ribbon-groups">
        {alle.map((g) => (
          <RibbonGroup key={g.label} label={g.label}>
            {inStapels(g.knoppen).map((x) =>
              Array.isArray(x) ? (
                <RibbonButtonStack key={x[0].id}>{x.map((k) => <Knop key={k.id} k={k} />)}</RibbonButtonStack>
              ) : (
                <Knop key={x.id} k={x} />
              ),
            )}
          </RibbonGroup>
        ))}
      </div>
    </div>
  );
}
