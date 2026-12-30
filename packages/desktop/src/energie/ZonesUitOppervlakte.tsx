/**
 * Rekenzones uit een oppervlakteberekening van hetzelfde project: per object en
 * gebruiksfunctie één zone met de gebruiksoppervlakte (zoals de oppervlakteberekening die
 * telt) en het volume (oppervlakte × hoogte). Een ruimte zonder hoogte telt met een
 * hoogte die de gebruiker hier kiest, standaard 2,6 m; de melding zegt hoeveel dat er zijn.
 *
 * Nieuwe zones komen erbij. Een zone met dezelfde naam blijft zoals hij is, tenzij de
 * gebruiker hier "bijwerken" aanvinkt; dan veranderen alleen oppervlakte, volume en
 * hoogte. Vlakken, ramen en koudebruggen blijven altijd staan.
 */
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore";
import { isOppervlakteBlad } from "../store/oppervlakteBlad";
import { STANDAARD_HOOGTE_M, pasZonesToe, zonesUitOppervlakte } from "../store/energieBlad";
import { kernApi, useKern } from "../requirements/kern";
import { useNormpakket } from "../requirements/normen/normenBibliotheek";
import { useEnergy } from "./context/EnergyContext";
import { useI18n } from "./i18n/i18n";
import { DialogShell } from "./components/dialogs/DialogShell";

const fmt = (x: number, d = 2) => x.toLocaleString("nl-NL", { maximumFractionDigits: d });

export function ZonesUitOppervlakteDialoog({ bladId, onClose, onKlaar }: { bladId: string; onClose: () => void; onKlaar: (melding: string) => void }) {
  const { t } = useI18n();
  const { state } = useEnergy();
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const zetEnergie = useProjectStore((s) => s.zetEnergie);
  const klaar = useKern((s) => s.klaar);
  const meetregels = useNormpakket("oppervlakte");
  const bbl = useNormpakket("bbl");
  const bladen = useMemo(() => exemplaren.filter((e) => isOppervlakteBlad(e) && e.oppervlakte), [exemplaren]);
  const [bron, setBron] = useState(bladen[0]?.id ?? "");
  const [hoogte, setHoogte] = useState(STANDAARD_HOOGTE_M);
  const [bijwerken, setBijwerken] = useState<string[]>([]);
  const doc = bladen.find((b) => b.id === bron)?.oppervlakte;

  // De gebruiksoppervlakte per ruimte zoals de oppervlakteberekening hem telt.
  const go = useMemo(() => {
    if (!klaar || !doc) return undefined;
    try {
      return new Map(kernApi.oppervlakteBereken(doc, { oppervlakte: meetregels, bbl }).ruimten.map((r) => [r.id, r.goM2]));
    } catch {
      return undefined;
    }
  }, [klaar, doc, meetregels, bbl]);
  const voorstel = useMemo(() => (doc ? zonesUitOppervlakte(doc, state.project, { go, standaardHoogteM: hoogte }) : null), [doc, state.project, go, hoogte]);

  const pasToe = () => {
    if (!voorstel) return;
    const uit = pasZonesToe(state.project, voorstel.voorstellen, bijwerken);
    if (uit.project !== state.project) zetEnergie(bladId, uit.project);
    const delen = [t("zones.resultaat", { toegevoegd: uit.toegevoegd.length, bijgewerkt: uit.bijgewerkt.length, ongemoeid: uit.ongemoeid.length })];
    if (voorstel.zonderHoogte > 0) delen.push(t("zones.zonderHoogte", { count: voorstel.zonderHoogte, hoogte: fmt(voorstel.standaardHoogteM) }));
    onKlaar(delen.join(" "));
    onClose();
  };

  return (
    <DialogShell
      title={t("zones.titel")}
      className="energie-dialoog-breed"
      onClose={onClose}
      onSubmit={voorstel && voorstel.voorstellen.length > 0 ? pasToe : undefined}
      submitLabel={t("zones.toepassen")}
      cancelLabel={t("dialog.cancel")}
    >
      {bladen.length === 0 ? (
        <p>{t("zones.geenOppervlakte")}</p>
      ) : (
        <>
          <p className="dialog-field-hint">{t("zones.uitleg")}</p>
          {bladen.length > 1 && (
            <div className="dialog-field">
              <label htmlFor="energie-zones-bron">{t("zones.bron")}</label>
              <select id="energie-zones-bron" value={bron} onChange={(e) => setBron(e.target.value)}>
                {bladen.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}
              </select>
            </div>
          )}
          {voorstel && voorstel.zonderHoogte > 0 && (
            <div className="energie-melding">
              <span>{t("zones.vraagHoogte", { count: voorstel.zonderHoogte })}</span>
              <label className="energie-zones-hoogte">
                <input type="number" min={1} max={20} step={0.05} value={hoogte} onChange={(e) => setHoogte(parseFloat(e.target.value) || STANDAARD_HOOGTE_M)} /> m
              </label>
            </div>
          )}
          {voorstel && voorstel.voorstellen.length === 0 && <p>{t("zones.geenRuimten")}</p>}
          {voorstel && voorstel.voorstellen.length > 0 && (
            <table className="energie-zones-tabel">
              <thead>
                <tr>
                  <th>{t("zones.zone")}</th>
                  <th className="getal">{t("zones.ruimten")}</th>
                  <th className="getal">{t("zones.go")}</th>
                  <th className="getal">{t("zones.volume")}</th>
                  <th className="getal">{t("zones.hoogte")}</th>
                  <th>{t("zones.actie")}</th>
                </tr>
              </thead>
              <tbody>
                {voorstel.voorstellen.map((v) => (
                  <tr key={v.naam}>
                    <td>{v.naam}</td>
                    <td className="getal">{v.ruimten}{v.zonderHoogte > 0 ? ` (${v.zonderHoogte} ${t("zones.zonderHoogteKort")})` : ""}</td>
                    <td className="getal">{fmt(v.floorArea)}</td>
                    <td className="getal">{fmt(v.volume)}</td>
                    <td className="getal">{fmt(v.height)}</td>
                    <td>
                      {v.bestaand ? (
                        <label title={t("zones.bijwerkenUitleg")}>
                          <input
                            type="checkbox"
                            checked={bijwerken.includes(v.naam)}
                            onChange={(e) => setBijwerken((b) => (e.target.checked ? [...b, v.naam] : b.filter((x) => x !== v.naam)))}
                          />{" "}
                          {t("zones.bijwerken")}
                        </label>
                      ) : (
                        t("zones.toevoegen")
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </DialogShell>
  );
}
