import { useState } from "react";
import { useTranslation } from "react-i18next";
import Modal from "../Modal";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { parse } from "@ifc-calc/core";
import { invoervelden } from "./bladVersie";
import { kiesbaar, type KiesRegel } from "../../rekenen/matenKiezen";
import { neemMatenOver, startMaten, stopMaten, useMaten, wisMaten } from "../../rekenen/matenApp";
import { ucTekst } from "./bladLezen";

/** De maat in woorden: "HEB 140" uit een keuzelijst, "71 × 171 mm" uit twee invoervelden. */
export function matenTekst(blad: Exemplaar | undefined, r: KiesRegel, waarden: string[]): string {
  if (!waarden.length) return "";
  const velden = blad ? invoervelden(parse(blad.source)) : [];
  const delen = waarden.map((w, i) => {
    const v = velden.find((x) => x.naam === r.velden[i]);
    return v?.soort === "keuze" ? (v.keuzes.find((k) => k.value === w)?.text ?? w) : w;
  });
  const eenheid = velden.find((x) => x.naam === r.velden[0] && x.soort === "invoer")?.eenheid ?? "";
  return [delen.join(" × "), eenheid].filter(Boolean).join(" ");
}

/**
 * Maten kiezen: zoekt per onderdeel de lichtste maat die alle toetsen haalt en laat zien wat er
 * verandert. Pas na Overnemen staan de maten in de bladen. Een onderdeel zonder vinkje houdt zijn maat.
 */
export default function MatenVenster({ ex, onSluit }: { ex: Exemplaar; onSluit: () => void }) {
  const { t, i18n } = useTranslation("beelden");
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const stand = useMaten();
  const [vast, setVast] = useState<ReadonlySet<string>>(new Set());
  const [grens, setGrens] = useState(ucTekst(1, i18n.language));
  const top = exemplaren.find((e) => e.id === ex.id);
  const onderdelen = top ? kiesbaar(exemplaren, top) : [];
  const eigen = stand.topId === ex.id;
  const bezig = stand.bezig;
  const uitslag = eigen ? stand.uitslag : null;
  const grensGetal = Number(grens.trim().replace(",", "."));
  const kan = !bezig && Number.isFinite(grensGetal) && grensGetal > 0 && onderdelen.some((o) => !vast.has(o.id));
  const wijzigt = uitslag ? Object.keys(uitslag.wijzigingen).length > 0 : false;
  const sluit = () => {
    if (bezig) return stopMaten();
    wisMaten();
    onSluit();
  };
  const wissel = (id: string) => setVast((v) => { const n = new Set(v); if (!n.delete(id)) n.add(id); return n; });
  return (
    <Modal
      open
      onClose={sluit}
      title={t("maten.titel")}
      width={620}
      footer={
        <>
          {uitslag && !stand.overgenomen && wijzigt && (
            <button className="oa-button oa-button--primary" data-maten="overnemen" onClick={() => { neemMatenOver(); wisMaten(); onSluit(); }}>{t("maten.overnemen")}</button>
          )}
          <button className={`oa-button${uitslag && wijzigt ? "" : " oa-button--primary"}`} data-maten="zoeken" disabled={!kan} onClick={() => void startMaten(ex.id, { grens: grensGetal, vast })}>
            {t(uitslag ? "maten.opnieuw" : "maten.zoeken")}
          </button>
          <button className="oa-button" onClick={sluit}>{t(bezig ? "maten.stoppen" : "maten.sluiten")}</button>
        </>
      }
    >
      <div className="mk-venster">
        <p>{t("maten.uitleg")}</p>
        <table className="mk-tabel">
          <thead><tr><th /><th>{t("maten.onderdeel")}</th><th>{t("maten.was")}</th><th>{t("maten.wordt")}</th><th className="mk-uc">UC</th></tr></thead>
          <tbody>
            {onderdelen.map((o) => {
              const r = uitslag?.regels.find((x) => x.id === o.id);
              return (
                <tr key={o.id} data-status={r?.status}>
                  <td><input type="checkbox" aria-label={t("maten.doetMee", { naam: o.naam })} checked={!vast.has(o.id)} disabled={bezig} onChange={() => wissel(o.id)} /></td>
                  <td>{o.naam}</td>
                  <td>{r ? matenTekst(o, r, r.was) : ""}</td>
                  <td>{r ? (r.status === "gekozen" ? <b>{matenTekst(o, r, r.nu)}</b> : t(`maten.status.${r.status}`)) : ""}</td>
                  <td className="mk-uc">{r?.uc != null ? ucTekst(r.uc, i18n.language) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <label className="mk-grens"><span>{t("maten.grens")}</span><input value={grens} disabled={bezig} onChange={(e) => setGrens(e.target.value)} /></label>
        <div role="status">
          {bezig && <p>{eigen && stand.stap ? t("maten.bezig", stand.stap) : t("maten.begint")}</p>}
          {eigen && stand.fout && <p className="mk-fout">{t("maten.fout", { fout: stand.fout })}</p>}
          {uitslag?.afgebroken && <p className="mk-fout">{t("maten.afgebroken")}</p>}
          {uitslag && !uitslag.afgebroken && !uitslag.open.length && <p className="mk-goed">{t("maten.allesVoldoet")}</p>}
          {uitslag && uitslag.open.length > 0 && (
            <div className="mk-fout">
              <p>{t("maten.open")}</p>
              <ul>{uitslag.open.map((o) => <li key={o.id}>{o.naam}: {o.uc !== null ? `UC ${ucTekst(o.uc, i18n.language)}` : t("maten.nietGetoetst")}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
