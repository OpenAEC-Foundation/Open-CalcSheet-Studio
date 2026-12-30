import { useTranslation } from "react-i18next";
import { useRapportPakket } from "./rapport/afdruk/useRapportWeergave";

/** "Huisstijl: naam" in de statusbalk: op welk papier rapporten en bladen komen. Een klik opent de keuze. */
export default function HuisstijlStatusItem({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation("settings");
  const pakket = useRapportPakket();
  return (
    <button type="button" className="status-item status-knop" title={t("bureau.pakketStatusUitleg")} onClick={onOpen}>
      <span className="status-item-label">{t("bureau.pakketKeuze")}:</span>
      <span className="status-item-value">{pakket?.naam ?? t("bureau.pakketGeenKort")}</span>
    </button>
  );
}
