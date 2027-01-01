/**
 * De stap Maten in de wizard: voor elk onderdeel van het rapport de lichtste maten die voldoen
 * (rekenen/matenKiezen.ts), na elkaar en meteen in de bladen. Wie zelf wil kiezen, slaat de stap
 * over; per onderdeel kan het later ook met Maten kiezen in het blad.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { matenTekst } from "../components/calc/MatenVenster";
import { ucTekst } from "../components/calc/bladLezen";
import "../components/calc/GroepOverzicht.css";
import { useProjectStore } from "../store/projectStore";
import type { KiesUitslag } from "../rekenen/matenKiezen";
import { neemMatenOver, startMaten, stopMaten, useMaten, wisMaten } from "../rekenen/matenApp";

export default function WizardMaten({ bladen }: { bladen: { id: string; naam: string }[] }) {
  const { t, i18n } = useTranslation("beelden");
  const stand = useMaten();
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const [klaar, setKlaar] = useState<Record<string, KiesUitslag | string>>({});
  const [bezig, setBezig] = useState(false);
  const stoppen = useRef(false);
  const start = async () => {
    stoppen.current = false;
    setBezig(true);
    setKlaar({});
    for (const b of bladen) {
      if (stoppen.current || !(await startMaten(b.id))) break;
      const { uitslag, fout } = useMaten.getState();
      if (uitslag && !uitslag.afgebroken) neemMatenOver();
      setKlaar((k) => ({ ...k, [b.id]: uitslag ?? fout ?? "" }));
      wisMaten();
    }
    setBezig(false);
  };
  return (
    <div className="mk-venster">
      <p>{t("maten.wizardUitleg")}</p>
      <div>
        {bezig
          ? <button type="button" className="oa-button" onClick={() => { stoppen.current = true; stopMaten(); }}>{t("maten.stoppen")}</button>
          : <button type="button" className="oa-button oa-button--primary" data-maten="wizard" onClick={() => void start()}>{t(Object.keys(klaar).length ? "maten.opnieuw" : "maten.titel")}</button>}
      </div>
      {bladen.map((b) => {
        const u = klaar[b.id];
        const nu = bezig && stand.topId === b.id;
        return (
          <section key={b.id} data-onderdeel={b.id}>
            <h3>{b.naam}</h3>
            {nu && <p role="status">{stand.stap ? t("maten.bezig", stand.stap) : t("maten.begint")}</p>}
            {typeof u === "string" && <p className="mk-fout">{t("maten.fout", { fout: u })}</p>}
            {u && typeof u !== "string" && (
              <>
                <table className="mk-tabel">
                  <tbody>{u.regels.map((r) => (
                    <tr key={r.id} data-status={r.status}>
                      <td>{r.naam}</td>
                      <td>{r.status === "gekozen" || r.status === "gelijk" ? matenTekst(exemplaren.find((e) => e.id === r.id), r, r.nu) : t(`maten.status.${r.status}`)}</td>
                      <td className="mk-uc">{r.uc !== null ? `UC ${ucTekst(r.uc, i18n.language)}` : ""}</td>
                    </tr>
                  ))}</tbody>
                </table>
                {u.afgebroken ? <p className="mk-fout">{t("maten.wizardGestopt")}</p>
                  : u.open.length ? <div className="mk-fout"><p>{t("maten.open")}</p><ul>{u.open.map((o) => <li key={o.id}>{o.naam}: {o.uc !== null ? `UC ${ucTekst(o.uc, i18n.language)}` : t("maten.nietGetoetst")}</li>)}</ul></div>
                    : <p className="mk-goed">{t("maten.allesVoldoet")}</p>}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
