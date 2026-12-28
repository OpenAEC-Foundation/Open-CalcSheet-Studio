import { useTranslation } from "react-i18next";
import type { ProjectNorm } from "../../../store/projectNormen";

/**
 * De normen van het project met hun editie en nationale bijlage, onder de inhoudsopgave van een
 * rapport met berekeningen. Legt het project ze niet vast, dan staat dat er: een lezer moet
 * weten met welke uitgave er is getoetst. Een constructierapport noemt ze in zijn uitgangspunten.
 */
export default function NormenTabel({ normen }: { normen: readonly ProjectNorm[] }) {
  const { t } = useTranslation("beelden");
  const leeg = <i>{t("afdruk.nietVastgelegd")}</i>;
  return (
    <div className="adv-normen">
      <p className="adv-normen-kop">{t("afdruk.normenKop")}</p>
      {normen.length === 0 ? (
        <p>{t("afdruk.normenNiet")}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{t("afdruk.normKolom")}</th>
              <th>{t("afdruk.editieKolom")}</th>
              <th>{t("afdruk.nbKolom")}</th>
            </tr>
          </thead>
          <tbody>
            {normen.map((n, i) => (
              <tr key={i}>
                <td>{n.norm}</td>
                <td>{n.editie.trim() || leeg}</td>
                <td>{n.nb.trim() || leeg}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
