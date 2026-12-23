import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { fmt } from "../designerKit";
import { AFSTAND, DIAMETER, wapeningVan } from "../varianten/optimalisatie/modelHulp";
import { Afstand, Staaf } from "../varianten/optimalisatie/WapeningKeuze";
import Teken from "../varianten/optimalisatie/Teken";
import type { Wapeningslaag } from "./vloerOpPalen";
import "../varianten/optimalisatie/Optimalisatie.css";

/**
 * De wapening in de doorsnede van de vloer: elke laag op schaal, met een opschrift zoals op een
 * tekening ("Ø10-150"). Een klik op het opschrift opent de keuze: de standaarddiameters en de
 * standaardafstanden, met de doorsnede ernaast die meteen meebeweegt.
 */

/** De staven, de deuvels en de verwijslijnen, binnen de svg van de doorsnede. */
export function WapeningStaven({ lagen, deuvels, open }: { lagen: readonly Wapeningslaag[]; deuvels: readonly { x: number; y0: number; y1: number }[]; open: string | null }) {
  return (
    <>
      {deuvels.map((d, i) => (
        <path key={`d${i}`} className="ip-deuvel" d={`M ${d.x} ${d.y0} V ${d.y1} M ${d.x - 4} ${d.y0} h 8 M ${d.x - 4} ${d.y1} h 8`} />
      ))}
      {lagen.map((l) => (
        <g key={l.id} className={`ip-staven ip-staven-${l.id}${open === l.id ? " aan" : ""}`}>
          {l.lijnen.map((p, i) => <polyline key={i} points={p.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ")} strokeWidth={l.dik} />)}
          {l.stippen.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={Math.max(1.8, l.dik * 0.6)} />)}
          <line className="ip-verwijs" x1={l.opschrift.x} y1={l.opschrift.y + (l.opschrift.y < l.punt.y ? 17 : -17)} x2={l.punt.x} y2={l.punt.y} />
        </g>
      ))}
    </>
  );
}

/** Het opschrift bij een laag: een knop die de keuze opent. */
export function WapeningOpschrift({ laag, open, zetOpen }: { laag: Wapeningslaag; open: boolean; zetOpen: (id: string | null) => void }) {
  const { t, i18n } = useTranslation("beelden");
  return (
    <button type="button" className={`ip-opschrift ip-opschrift-${laag.id}`} style={{ left: laag.opschrift.x, top: laag.opschrift.y }} aria-expanded={open}
      onClick={() => zetOpen(open ? null : laag.id)}>
      <span>{t(`vloerOpPalen.laag.${laag.id}`)}</span>
      <b>Ø{fmt(laag.d, Number.isInteger(laag.d) ? 0 : 1, i18n.language)}-{fmt(laag.s, 0, i18n.language)}</b>
    </button>
  );
}

/** De keuze van de staven van één laag, over de plattegrond heen: de doorsnede blijft in beeld. */
export function StavenKiezer({ laag, zet, sluit }: { laag: Wapeningslaag; zet: (naam: string, waarde: string) => void; sluit: () => void }) {
  const { t, i18n } = useTranslation("beelden");
  const vak = useRef<HTMLDivElement>(null);
  useEffect(() => { vak.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); }, [laag.id]);
  const rij = (kop: string, veld: string, nu: number, standaard: readonly string[], soort: "diameter" | "afstand") => (
    <div className="opt-maatrij">
      <span className="opt-maatkop">{kop}</span>
      <div className={`opt-maten ${soort}`} role="group" aria-label={kop}>
        {[...new Set([...standaard.map(Number), nu])].sort((a, b) => a - b).map((g) => (
          <button key={g} type="button" className={`opt-maat${g === nu ? " aan" : ""}`} aria-pressed={g === nu} aria-label={`${soort === "diameter" ? "Ø" : ""}${g} mm`}
            onClick={() => { if (g !== nu) zet(veld, String(g)); }}>
            {soort === "diameter" ? <Staaf d={g} /> : <Afstand s={g} />}
            <span>{fmt(g, Number.isInteger(g) ? 0 : 1, i18n.language)}</span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div ref={vak} className="ip-staven-kiezer" role="dialog" aria-label={t(`vloerOpPalen.laag.${laag.id}`)} onKeyDown={(e) => { if (e.key === "Escape") sluit(); }}>
      <div className="ip-staven-kop">
        <b>{t(`vloerOpPalen.laag.${laag.id}`)}</b>
        <button type="button" className="oa-icon-button oa-icon-button--small" aria-label={t("invoer.sub.klaar")} title={t("invoer.sub.klaar")} onClick={sluit}><Teken naam="weg" /></button>
      </div>
      {rij(t("vloerOpPalen.diameter"), laag.diameter, laag.d, DIAMETER.standaard, "diameter")}
      {rij(t("vloerOpPalen.afstand"), laag.afstand, laag.s, AFSTAND.standaard, "afstand")}
      <p className="ip-staven-som"><b>{fmt(wapeningVan(laag.d, laag.s), 0, i18n.language)}</b> {"mm²/m"}</p>
    </div>
  );
}
