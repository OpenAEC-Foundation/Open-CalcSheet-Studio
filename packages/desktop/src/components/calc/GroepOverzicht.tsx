import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { MODEL_ID, useProjectStore, type Exemplaar } from "../../store/projectStore";
import { isModelBlad } from "../../model/useRekenModellen";
import { laagVan, onder, padVan } from "../../store/bladBoom";
import { useBladResultaten } from "../../rekenen/doorrekening";
import { kiesbaar } from "../../rekenen/matenKiezen";
import { ucTekst } from "./bladLezen";
import { PapierUitkomsten } from "./vervallen";
import MatenVenster from "./MatenVenster";
import "./GroepOverzicht.css";

type Uitkomst = ReturnType<typeof useBladResultaten>[number];

/** De hoogste UC van een groep; voldoet pas als alles gerekend is en voldoet. */
export function samen(lijst: Uitkomst[]): Uitkomst {
  const [eigen, ...delen] = lijst;
  if (!eigen || delen.length === 0) return eigen;
  if (delen.some((r) => !r)) return null;
  const hoogste = delen.reduce<Uitkomst>((m, r) => (r && r.uc !== null && (!m || r.uc > m.uc!) ? r : m), null);
  return {
    ...eigen,
    uc: hoogste?.uc ?? null,
    voldoet: delen.some((r) => r?.voldoet === false) ? false : hoogste?.voldoet ?? null,
    nietGetoetst: delen.some((r) => r?.nietGetoetst),
  };
}

/**
 * De onderdelen van een blad in lagen (store/bladBoom.ts): elk onderdeel met zijn maatgevende UC
 * en het oordeel. In het invoerscherm is een regel een knop naar dat blad, en staat boven een
 * onderdeel het pad terug; op papier staat dezelfde tabel onder de kop van het bovenste blad.
 */
export default function GroepOverzicht({ ex, papier }: { ex: Exemplaar; papier?: boolean }) {
  const { t, i18n } = useTranslation("beelden");
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const selecteer = useProjectStore((s) => s.selecteer);
  const zelf = exemplaren.find((e) => e.id === ex.id);
  const delen = zelf ? onder(exemplaren, zelf) : [];
  const pad = zelf && !papier ? padVan(exemplaren, zelf) : [];
  const bekend = useContext(PapierUitkomsten);
  // Wat de uitdraai zelf niet doorrekende (één blad los afgedrukt), komt van de achtergrond.
  const open = delen.filter((d) => !bekend?.has(d.id)).map((d) => d.id);
  const gerekend = useBladResultaten(open);
  const uit = delen.map((d) => bekend?.get(d.id) ?? gerekend[open.indexOf(d.id)] ?? null);
  const [maten, setMaten] = useState(false);
  if (!zelf || (!delen.length && !pad.length)) return null;
  const kanKiezen = !papier && kiesbaar(exemplaren, zelf).length > 0;
  const basis = laagVan(exemplaren, zelf) + 1;
  const hoogste = Math.max(...uit.map((r) => r?.uc ?? -Infinity));
  return (
    <section className={papier ? "go-papier" : "go-paneel"} data-afdruk-laadt={papier && uit.some((r) => r === null) ? "" : undefined}>
      {pad.length > 0 && (
        <nav className="go-pad" aria-label={t("groep.pad")}>
          {pad.map((p) => <button key={p.id} type="button" onClick={() => selecteer(p.id)}>{p.naam}</button>)}
          <span>{zelf.naam}</span>
        </nav>
      )}
      {delen.length > 0 && (
        <>
          <div className="vd-ctrl-h">{t("groep.onderdelen")}</div>
          <table>
            <tbody>
              {delen.map((d, i) => {
                // Een tussenblad heeft zelf geen toets: dan telt wat eronder hangt.
                const r = uit[i]?.uc == null ? samen([uit[i], ...onder(exemplaren, d).map((k) => uit[delen.indexOf(k)])]) : uit[i];
                const staat = r?.vervalt ? "vervalt" : !r || r.nietGetoetst ? "open" : r.voldoet === false || (r.uc ?? 0) > 1 ? "fout" : r.uc === null ? "" : "goed";
                // Op papier alleen wat er is: een onderdeel dat vervalt, heeft daar ook geen blad.
                if (papier && staat === "vervalt") return null;
                return (
                  <tr key={d.id} className={r?.vervalt ? "go-vervalt" : r?.uc != null && r.uc === hoogste ? "go-maatgevend" : undefined}>
                    <td style={{ paddingLeft: `${(laagVan(exemplaren, d) - basis) * 16 + 2}px` }}>
                      {papier ? d.naam : <button type="button" onClick={() => selecteer(d.id)}>{d.naam}</button>}
                    </td>
                    <td className="go-uc">{r?.uc != null ? ucTekst(r.uc, i18n.language) : ""}</td>
                    <td className={`go-oordeel ${staat}`}>
                      {staat === "vervalt" ? t("groep.vervalt") : staat === "open" ? t(papier || r ? "kit.nietGetoetst" : "groep.rekent") : staat === "fout" ? t("afdruk.voldoetNiet") : staat === "goed" ? t("afdruk.voldoet") : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!papier && delen.some(isModelBlad) && (
            <button type="button" className="oa-tile ip-open" data-sub="model" onClick={() => selecteer(MODEL_ID)}>
              <span><b>{t("groep.model")}</b><small>{t("groep.modelUitleg")}</small></span>
            </button>
          )}
          {kanKiezen && (
            <button type="button" className="oa-tile ip-open" data-sub="maten" onClick={() => setMaten(true)}>
              <span><b>{t("maten.titel")}</b><small>{t("maten.knopUitleg")}</small></span>
            </button>
          )}
        </>
      )}
      {maten && <MatenVenster ex={zelf} onSluit={() => setMaten(false)} />}
    </section>
  );
}
