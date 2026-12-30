import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { bureauVerschil, type BureauVerschil } from "../../../rapport/bureau";
import { useBureauStore } from "../../../store/bureauProfiel";
import { useProjectStore } from "../../../store/projectStore";

/**
 * "Bijwerken naar bureauprofiel": vervangt de kopie van het bureau in dit rapport (logo,
 * voetafbeelding, huisstijl, kop- en voettekst, bureaugegevens, constructeurs) door het profiel
 * uit Instellingen → Bureau. Eerst staat er wat verandert, per veld oud → nieuw, met een
 * afbeelding als miniatuur; één klik bevestigt. Dat is één stap in ongedaan maken. Zijn kopie
 * en profiel gelijk, dan kan de knop niet.
 *
 * Op het Voorblad-formulier en in het rapportpaneel bij Bureau.
 */
export default function BureauBijwerken() {
  const { t } = useTranslation("rapport");
  const bureau = useProjectStore((s) => s.rapport.bureau);
  const werkBij = useProjectStore((s) => s.werkRapportBij);
  const profiel = useBureauStore((s) => s.profiel);
  const [open, zetOpen] = useState(false);
  const verschil = useMemo(() => bureauVerschil(bureau, profiel), [bureau, profiel]);
  const profielIngevuld = profiel.naam.trim() !== "";
  const kan = profielIngevuld && verschil.length > 0;

  const bevestig = () => {
    werkBij((r) => ({ ...r, bureau: structuredClone(useBureauStore.getState().profiel) }));
    zetOpen(false);
  };

  return (
    <div className="rapport-bureau-bijwerken">
      <button
        type="button"
        className="oa-button rapport-knop oa-button--primary rapport-knop-primair"
        disabled={!kan || open}
        title={kan ? t("bureauBijwerken.uitleg") : undefined}
        onClick={() => zetOpen(true)}
      >
        {profielIngevuld && !kan ? t("bureauBijwerken.gelijk") : t("bureauBijwerken.knop")}
      </button>
      {!profielIngevuld && <span className="rapport-hint">{t("bureauBijwerken.geenProfiel")}</span>}
      {open && kan && (
        <div className="rapport-verschil" role="group" aria-label={t("bureauBijwerken.titel")}>
          <p className="rapport-hint">{t("bureauBijwerken.intro", { count: verschil.length })}</p>
          <table>
            <thead>
              <tr>
                <th>{t("bureauBijwerken.veld")}</th>
                <th>{t("bureauBijwerken.oud")}</th>
                <th>{t("bureauBijwerken.nieuw")}</th>
              </tr>
            </thead>
            <tbody>
              {verschil.map((v) => (
                <tr key={v.veld}>
                  <th scope="row">{t(`bureauBijwerken.velden.${v.veld}`, { defaultValue: v.veld })}</th>
                  <td><Waarde v={v} kant="oud" /></td>
                  <td><Waarde v={v} kant="nieuw" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="rapport-knoppen">
            <button type="button" className="oa-button rapport-knop oa-button--primary rapport-knop-primair" onClick={bevestig}>{t("bureauBijwerken.bevestig")}</button>
            <button type="button" className="oa-button rapport-knop" onClick={() => zetOpen(false)}>{t("algemeen.annuleer")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Eén kant van een verschil: een miniatuur, een kleur met zijn code, ja of nee, of de tekst. */
function Waarde({ v, kant }: { v: BureauVerschil; kant: "oud" | "nieuw" }) {
  const { t } = useTranslation("rapport");
  const w = v[kant];
  if (w === "") return <span className="rapport-leeg">{t("bureauBijwerken.leeg")}</span>;
  if (v.beeld) return <img className="rapport-miniatuur" src={w} alt={t(`bureauBijwerken.velden.${v.veld}`)} />;
  if (v.veld === "logoInKop") return <>{t(w === "true" ? "algemeen.ja" : "algemeen.nee")}</>;
  if (v.veld.startsWith("huisstijl.") && /^#[0-9a-f]{3,8}$/i.test(w)) {
    return <span className="rapport-kleur"><span className="rapport-staal" style={{ background: w }} />{w}</span>;
  }
  return <span className="rapport-verschil-tekst">{w}</span>;
}
