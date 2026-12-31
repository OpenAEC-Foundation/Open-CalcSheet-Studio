/**
 * Het ontwerp boven de maten in het scherm Model: voldoet de constructie, welk onderdeel is
 * maatgevend, en welke maat heeft elk onderdeel nu. Met *Lichtste maten* kiest de app ze zelf
 * (rekenen/matenApp.ts), eenmalig of na elke wijziging. De regels staan in model/ontwerp.ts.
 */
import { useEffect, useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { useBladResultaten } from "../../rekenen/doorrekening";
import { leesMaten } from "../../rekenen/matenKiezen";
import { neemMatenOver, startMaten, stopMaten, useMaten, wisMaten } from "../../rekenen/matenApp";
import { bronVeld } from "../../store/bronVeld";
import { RAPPORT_ID, useProjectStore, type Exemplaar } from "../../store/projectStore";
import { variantVelden } from "../calc/varianten/velden";
import { leesBron } from "../../mcp/rekenen";
import { geheelVan, ontwerpRijen, ontwerpSleutel, oordeelVan, type Staat } from "../../model/ontwerp";
import { matenTekst } from "../calc/MatenVenster";
import { ucTekst } from "../calc/bladLezen";
import Icoon from "../Icoon";

/** Alleen zolang de app open is: van welk ontwerp de maten vanzelf meegaan, en of er gesleept wordt. */
export const useOntwerp = create<{ vanzelf: Record<string, true>; sleept: boolean }>(() => ({ vanzelf: {}, sleept: false }));

/** De invoer waarvoor de maten het laatst zijn gekozen, per ontwerp. */
const gekozenVoor = new Map<string, string>();
/** De invoer waarvoor de lopende zoektocht begon; leeg als een ander (de API, een venster) hem startte. */
let looptVoor = "";
/** Even wachten na een wijziging: wie doortypt, start geen zoektocht per getal. */
const WACHT_MS = 900;

/** De lichtste maten zoeken en meteen overnemen, tenzij de invoer intussen veranderde. */
async function kiesLichtste(topId: string): Promise<void> {
  const sleutelNu = () => {
    const s = useProjectStore.getState();
    const top = s.exemplaren.find((e) => e.id === topId);
    return top ? ontwerpSleutel(s.exemplaren, top, s.gegevens) : "";
  };
  const voor = sleutelNu();
  if (!voor || useMaten.getState().bezig) return;
  looptVoor = voor;
  const gestart = await startMaten(topId);
  looptVoor = "";
  if (!gestart) return;
  const { uitslag, fout } = useMaten.getState();
  if (uitslag?.afgebroken || sleutelNu() !== voor) return wisMaten();
  gekozenVoor.set(topId, voor);
  if (uitslag && !fout) {
    neemMatenOver();
    // Wat overblijft (een onderdeel dat met geen maat voldoet) staat in de lijst met onderdelen.
    wisMaten();
  }
}

const keuzelijst = new Map<string, string[]>();
/** De maat die nu in een blad staat, in woorden: "HEB 140" of "71 × 171 mm". */
function maatNu(bladen: readonly Exemplaar[], blad: Exemplaar): string {
  for (const r of leesMaten(blad.source)) {
    const waarden = r.velden.map((v) => {
      const bron = bronVeld(bladen, blad, v);
      if (!bron) return "";
      if (bron.blad.waarden[bron.naam] !== undefined) return bron.blad.waarden[bron.naam];
      const sleutel = `${bron.blad.source.length}:${bron.blad.id}`;
      let namen = keuzelijst.get(sleutel);
      if (!namen) {
        try {
          namen = variantVelden(leesBron(bron.blad.source)).flatMap((x) => [x.naam, x.beginwaarde]);
        } catch {
          namen = [];
        }
        keuzelijst.set(sleutel, namen);
      }
      const i = namen.indexOf(bron.naam);
      return i < 0 ? "" : namen[i + 1];
    });
    if (waarden.every(Boolean)) return matenTekst(blad, { id: blad.id, naam: blad.naam, status: "gelijk", velden: r.velden, was: waarden, nu: waarden, uc: null }, waarden);
  }
  return "";
}

const TEKEN: Record<Staat, string | null> = { goed: "status.success", fout: "status.error", open: "status.warning", rekent: null, vervalt: null };

export default function ModelOntwerp({ top, titel, past, gekozenBlad, opKies, melding, opPassend, children }: {
  top: Exemplaar;
  /** De naam van het model, als er meer dan één in beeld is. */
  titel?: string;
  /** Wat de app zelf aanpaste om de vorm te laten passen. */
  melding?: string;
  /** De maten passend maken; staat er alleen als ze niet passen. */
  opPassend: () => void;
  /** De hoofdkeuzes (VormKeuze.tsx), tussen het oordeel en de onderdelen. */
  children?: ReactNode;
  /** De maten passen bij elkaar: er is een model te tekenen. */
  past: boolean;
  /** Het blad van het onderdeel dat in het beeld gekozen is. */
  gekozenBlad?: string;
  /** Een onderdeel in het beeld laten zien. */
  opKies: (bladId: string) => void;
}) {
  const { t, i18n } = useTranslation("werkruimte");
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const gegevens = useProjectStore((s) => s.gegevens);
  const zetGegevens = useProjectStore((s) => s.zetGegevens);
  const selecteer = useProjectStore((s) => s.selecteer);
  const zoekt = useMaten();
  const vanzelf = useOntwerp((s) => !!s.vanzelf[top.id]);
  const sleept = useOntwerp((s) => s.sleept);

  const rijen = useMemo(() => ontwerpRijen(exemplaren, top), [exemplaren, top]);
  const ids = useMemo(() => rijen.flatMap((r) => r.toetsen), [rijen]);
  const uit = useBladResultaten(ids);
  // Wat een onderdeel zelf toetst, telt in zijn rij; een rij zonder eigen UC toont die van zijn toetsen.
  let k = 0;
  const oordelen = rijen.map((r) => {
    const deel = uit.slice(k, (k += r.toetsen.length));
    // Een blad met alleen lasten heeft geen UC en geen oordeel: dan tellen zijn toetsbladen.
    const mee = deel.length > 1 ? deel.filter((d) => !d || d.uc !== null || d.voldoet !== null) : deel;
    return oordeelVan(mee.length ? mee : deel);
  });
  const geheel = geheelVan(oordelen);
  const maten = useMemo(() => new Map(rijen.filter((r) => r.kiesbaar).map((r) => {
    const blad = exemplaren.find((e) => e.id === r.id)!;
    return [r.id, maatNu(exemplaren, blad)] as const;
  })), [rijen, exemplaren]);

  const kan = rijen.some((r) => r.kiesbaar);
  const hier = zoekt.topId === top.id && zoekt.bezig;
  const sleutel = useMemo(() => (vanzelf ? ontwerpSleutel(exemplaren, top, gegevens) : ""), [vanzelf, exemplaren, top, gegevens]);
  useEffect(() => {
    if (!vanzelf || !past || sleept || gekozenVoor.get(top.id) === sleutel) return;
    // Een zoektocht voor de vorige invoer stopt; zodra hij klaar is, begint deze opnieuw.
    if (zoekt.bezig) {
      if (zoekt.topId === top.id && looptVoor && looptVoor !== sleutel) stopMaten();
      return;
    }
    const klok = setTimeout(() => void kiesLichtste(top.id), WACHT_MS);
    return () => clearTimeout(klok);
    // `zoekt.bezig` start hem na een onderbroken zoektocht opnieuw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vanzelf, past, sleept, sleutel, zoekt.bezig, top.id]);

  const cc = gegevens.CC || "2";
  const naam = geheel.maatgevend >= 0 ? rijen[geheel.maatgevend].naam : "";
  const staat: Staat = !past ? "fout" : hier ? "rekent" : geheel.staat;
  const kop = !past ? t("model.ontwerp.pastNiet") : hier ? t("model.ontwerp.zoekt") : t(`model.ontwerp.staat.${geheel.staat}`);

  return (
    <>
      <div className={`mo-oordeel ${staat}`} role="status" data-staat={staat}>
        {TEKEN[staat] && <Icoon id={TEKEN[staat]!} />}
        <span className="mo-oordeel-tekst">
          <b>{titel ? `${titel}: ${kop.charAt(0).toLowerCase()}${kop.slice(1)}` : kop}</b>
          <small>
            {!past ? t("model.ontwerp.pastNietUitleg")
              : hier && zoekt.stap ? zoekt.stap.naam
              : naam && geheel.staat !== "rekent" ? t("model.ontwerp.maatgevend", { naam }) : "\u00a0"}
          </small>
        </span>
        {!past && <button type="button" className="oa-button" data-ontwerpknop="passend" onClick={opPassend}>{t("model.ontwerp.passend")}</button>}
        {past && !hier && geheel.uc !== null && <span className="mo-oordeel-uc">{ucTekst(geheel.uc, i18n.language)}</span>}
      </div>

      <div className="mo" data-ontwerp={top.id}>
      {melding && <p className="mo-melding" role="status">{melding}</p>}
      {children}
      <table className="mo-rijen">
        <tbody>
          {rijen.map((r, i) => {
            const o = oordelen[i];
            // Wat bij deze vorm of fundering niet meedoet, staat er niet.
            if (o.staat === "vervalt") return null;
            return (
              <tr key={r.id} data-rij={r.id} className={`${o.staat}${gekozenBlad === r.id ? " gekozen" : ""}`} onClick={() => opKies(r.id)}>
                <td>
                  <button type="button" className="mo-naam" title={r.naam} onClick={(e) => { e.stopPropagation(); opKies(r.id); }}>{r.naam}</button>
                </td>
                <td className="mo-maat"><small>{maten.get(r.id)}</small></td>
                <td className="mo-uc">
                  <span>{o.uc !== null ? ucTekst(o.uc, i18n.language) : o.staat === "rekent" ? "…" : "–"}</span>
                  <i aria-hidden="true"><i style={{ width: `${Math.min(100, Math.round((o.uc ?? 0) * 100))}%` }} /></i>
                </td>
                <td className="mo-open">
                  <button type="button" className="model-knop" title={t("model.openBlad")} aria-label={`${t("model.openBlad")}: ${r.naam}`} onClick={(e) => { e.stopPropagation(); selecteer(r.id); }}>
                    <Icoon id="data.table" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {kan && (
        <div className="mo-maten">
          <button type="button" className={`oa-button${hier ? "" : " oa-button--primary"}`} data-ontwerpknop="maten" disabled={!past || (zoekt.bezig && !hier)}
            onClick={() => {
              if (!hier) return void kiesLichtste(top.id);
              // Zelf gestopt: pas bij de volgende wijziging weer zoeken.
              gekozenVoor.set(top.id, sleutel);
              stopMaten();
            }}>
            {t(hier ? "model.ontwerp.stop" : "model.ontwerp.lichtste")}
          </button>
          <label className="model-keuze" title={t("model.ontwerp.vanzelfUitleg")}>
            <input type="checkbox" data-ontwerpknop="vanzelf" checked={vanzelf}
              onChange={(e) => {
                const aan = e.target.checked;
                if (!aan && hier) stopMaten();
                useOntwerp.setState((s) => {
                  const nu = { ...s.vanzelf };
                  if (aan) nu[top.id] = true;
                  else delete nu[top.id];
                  return { vanzelf: nu };
                });
              }} />
            <span className="model-keuze-naam">{t("model.ontwerp.vanzelf")}</span>
          </label>
        </div>
      )}
      {zoekt.topId === top.id && zoekt.fout && <p className="model-veld-fout" role="alert">{zoekt.fout}</p>}

      <label className="model-veld mo-cc" title={t("model.ontwerp.gevolgklasseUitleg")}>
        <span />
        <span className="model-veld-label">{t("model.ontwerp.gevolgklasse")}</span>
        {/* De betrouwbaarheidsklasse hoort bij de gevolgklasse (NEN-EN 1990, bijlage B). */}
        <select data-ontwerpknop="cc" value={cc} onChange={(e) => zetGegevens({ CC: e.target.value, RC: e.target.value })}>
          {["1", "2", "3"].map((n) => <option key={n} value={n}>{`CC${n}: ${t(`model.ontwerp.cc.${n}`)}`}</option>)}
        </select>
      </label>
      <button type="button" className="model-koppelen" data-ontwerpknop="rapport" onClick={() => selecteer(RAPPORT_ID)}>
        <Icoon id="report.generate" />
        {t("model.ontwerp.rapport")}
      </button>
      </div>
    </>
  );
}
