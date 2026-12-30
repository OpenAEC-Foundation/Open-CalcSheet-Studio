import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import { eenheidInBeeld } from "@ifc-calc/core";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import {
  lijstOordeel, nieuweEis, telOordelen, UC, VERGELIJKINGEN, type Eis, type EisenLijst, type EisOordeel, type EisUitkomst, type Vergelijking,
} from "../../store/eisenBlad";
import { isLosBlad } from "../../store/spreadsheetBlad";
import { bladUitkomst, eisenBijBlad, toetsLijst } from "../../rekenen/eisUitkomsten";
import { inhoudVoorPaneel } from "../../rapport/opzet";
import { plekVanBlad } from "../../rapport/plek";
import { bladVoorOpzet } from "./bladSoorten";
import { usePapier } from "./afdrukTaal";
import type { Maten } from "./paginering";
import "./EisenBladWeergave.css";

const LEEG: EisenLijst = { eisen: [] };

/** Het teken van een vergelijking zoals het op het scherm en op papier staat. */
const TEKEN: Record<Vergelijking, string> = { "<=": "≤", ">=": "≥", "=": "=", voldoet: "" };

/** Een getal met hoogstens vier cijfers van betekenis, in de notatie van de taal. */
function getalTekst(v: number | null, taal: string): string {
  if (v === null) return "—";
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "−∞";
  return v.toLocaleString(taal, { maximumSignificantDigits: 4 });
}

/** De waarde met haar eenheid: "1.410 kN". */
function waardeTekst(u: EisUitkomst, taal: string): string {
  const getal = getalTekst(u.waarde, taal);
  return u.waarde !== null && u.eenheid ? `${getal} ${eenheidInBeeld(u.eenheid)}` : getal;
}

/** Een nieuw eisenblad achteraan het project. */
export function voegLeegEisenbladToe(voegToe: (naam: string, eisen: EisenLijst) => string): string {
  return voegToe(i18next.t("werkruimte:eisen.nieuweNaam"), { eisen: [] });
}

/** De bladen waar een eis aan kan hangen: alles wat rekent, zonder de hoofdstukken van het rapport. */
function useRekenbladen(): Exemplaar[] {
  const exemplaren = useProjectStore((s) => s.exemplaren);
  return useMemo(() => exemplaren.filter((e) => !isLosBlad(e) && !e.source.includes("rpa-in-blad")), [exemplaren]);
}

/** De eisen van het blad getoetst aan de bladen van het project. */
function useUitkomsten(lijst: EisenLijst): EisUitkomst[] {
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const gegevens = useProjectStore((s) => s.gegevens);
  return useMemo(() => toetsLijst(lijst, gegevens, exemplaren), [lijst, gegevens, exemplaren]);
}

/**
 * Het nummer van een blad in het rapport ("6.2", of "A.3" als het alleen in de bijlage staat);
 * leeg als het er niet in staat.
 */
function useRapportNummer(): (bladId: string) => string {
  const rapport = useProjectStore((s) => s.rapport);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  return useMemo(() => {
    const regels = inhoudVoorPaneel(rapport, exemplaren.filter((ex) => !ex.source?.includes("rpa-in-blad")).map(bladVoorOpzet));
    return (bladId: string) => plekVanBlad(regels, bladId)[0]?.nummer ?? "";
  }, [rapport, exemplaren]);
}

function Oordeel({ oordeel, tekst }: { oordeel: EisOordeel; tekst: string }) {
  return <span className={`eis-oordeel eis-${oordeel}`}>{tekst}</span>;
}

/**
 * Het eisenblad in de werkruimte: de lijst als tabel. Per eis de code, de eis in woorden en zijn
 * bron, het rekenblad en de grootheid die hem aantonen, de vergelijking met de grens, en daarnaast
 * wat het blad nu geeft en het oordeel. De lijst rekent mee: een wijziging in een rekenblad staat
 * er meteen in.
 */
export function EisenWeergave({ ex }: { ex: Exemplaar }) {
  const { t, i18n } = useTranslation("werkruimte");
  const lijst = ex.eisen ?? LEEG;
  const zetEisen = useProjectStore((s) => s.zetEisen);
  const selecteer = useProjectStore((s) => s.selecteer);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const gegevens = useProjectStore((s) => s.gegevens);
  const bladen = useRekenbladen();
  const uitkomsten = useUitkomsten(lijst);
  const tel = telOordelen(uitkomsten);
  const geheel = lijstOordeel(uitkomsten);

  const wijzig = (id: string, deel: Partial<Eis>) => zetEisen(ex.id, { eisen: lijst.eisen.map((e) => (e.id === id ? { ...e, ...deel } : e)) });
  const verwijder = (id: string) => zetEisen(ex.id, { eisen: lijst.eisen.filter((e) => e.id !== id) });
  const voegToe = () => zetEisen(ex.id, { eisen: [...lijst.eisen, nieuweEis(lijst)] });
  const verplaats = (i: number, stap: number) => {
    const j = i + stap;
    if (j < 0 || j >= lijst.eisen.length) return;
    const eisen = [...lijst.eisen];
    [eisen[i], eisen[j]] = [eisen[j], eisen[i]];
    zetEisen(ex.id, { eisen });
  };

  /** De eenheid waarin het blad deze uitkomst geeft: het voorbeeld in het vak Eenheid. */
  const bladEenheid = (e: Eis): string => {
    const blad = exemplaren.find((b) => b.id === e.blad);
    const eenheid = blad ? bladUitkomst(blad, gegevens, exemplaren).eenheden?.[e.grootheid.trim()] : undefined;
    return eenheid ? eenheidInBeeld(eenheid) : "";
  };

  /** De namen die het gekozen blad kent, voor de keuzelijst bij de grootheid. */
  const namenVan = (bladId: string): string[] => {
    const blad = exemplaren.find((b) => b.id === bladId);
    if (!blad) return [];
    return [UC, ...Object.keys(bladUitkomst(blad, gegevens, exemplaren).getallen).filter((n) => !n.startsWith("ref__"))];
  };

  return (
    <div className="eisen-blad">
      <div className="eisen-kop">
        <h1>{ex.naam}</h1>
        <p>{t("eisen.intro")}</p>
        <div className="eisen-stand" aria-live="polite">
          {geheel && <Oordeel oordeel={geheel} tekst={t(`eisen.geheel.${geheel}`)} />}
          <span>{t("eisen.telling", { voldoet: tel.voldoet, voldoetNiet: tel.voldoetNiet, open: tel.open + tel.nietGetoetst, totaal: uitkomsten.length })}</span>
        </div>
      </div>
      <table className="eisen-tabel">
        <thead>
          <tr>
            <th className="eis-k-code">{t("eisen.kolom.code")}</th>
            <th className="eis-k-tekst">{t("eisen.kolom.eis")}</th>
            <th className="eis-k-blad">{t("eisen.kolom.blad")}</th>
            <th className="eis-k-grootheid">{t("eisen.kolom.grootheid")}</th>
            <th className="eis-k-grens" colSpan={3}>{t("eisen.kolom.grens")}</th>
            <th className="eis-k-waarde">{t("eisen.kolom.waarde")}</th>
            <th className="eis-k-oordeel">{t("eisen.kolom.oordeel")}</th>
            <th className="eis-k-knoppen" aria-label={t("eisen.kolom.acties")} />
          </tr>
        </thead>
        <tbody>
          {lijst.eisen.map((e, i) => {
            const u = uitkomsten[i];
            const metGrens = e.vergelijking !== "voldoet";
            const lijstId = `eis-namen-${ex.id}-${e.id}`;
            return (
              <tr key={e.id} className={`eis-rij eis-rij-${u.oordeel}`}>
                <td><input type="text" value={e.code} placeholder={t("eisen.voorbeeld.code")} aria-label={t("eisen.kolom.code")} onChange={(ev) => wijzig(e.id, { code: ev.target.value })} /></td>
                <td>
                  <textarea rows={2} value={e.tekst} placeholder={t("eisen.voorbeeld.eis")} aria-label={t("eisen.kolom.eis")} onChange={(ev) => wijzig(e.id, { tekst: ev.target.value })} />
                  <input type="text" className="eis-bron" value={e.bron} placeholder={t("eisen.voorbeeld.bron")} aria-label={t("eisen.kolom.bron")} onChange={(ev) => wijzig(e.id, { bron: ev.target.value })} />
                </td>
                <td>
                  <select value={e.blad} aria-label={t("eisen.kolom.blad")} onChange={(ev) => wijzig(e.id, { blad: ev.target.value })}>
                    <option value="">{t("eisen.geenBlad")}</option>
                    {/* Een blad dat weg is, blijft als keuze staan: zo zie je wat er gekoppeld was. */}
                    {e.blad && !bladen.some((b) => b.id === e.blad) && <option value={e.blad}>{t("eisen.bladWeg")}</option>}
                    {bladen.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}
                  </select>
                  {bladen.some((b) => b.id === e.blad) && (
                    <button type="button" className="eis-naar-blad" title={t("eisen.naarBlad")} onClick={() => selecteer(e.blad)}>{t("eisen.naarBlad")} ›</button>
                  )}
                </td>
                <td>
                  {metGrens && (
                    <>
                      <input type="text" list={lijstId} value={e.grootheid} placeholder={UC} aria-label={t("eisen.kolom.grootheid")} onChange={(ev) => wijzig(e.id, { grootheid: ev.target.value })} />
                      <datalist id={lijstId}>{namenVan(e.blad).map((n) => <option key={n} value={n} />)}</datalist>
                    </>
                  )}
                </td>
                <td className="eis-c-vergelijking">
                  <select value={e.vergelijking} aria-label={t("eisen.kolom.vergelijking")} onChange={(ev) => wijzig(e.id, { vergelijking: ev.target.value as Vergelijking })}>
                    {VERGELIJKINGEN.map((v) => <option key={v} value={v}>{v === "voldoet" ? t("eisen.bladVoldoet") : TEKEN[v]}</option>)}
                  </select>
                </td>
                <td className="eis-c-grens">{metGrens && <input type="text" inputMode="decimal" value={e.grens} aria-label={t("eisen.kolom.grens")} onChange={(ev) => wijzig(e.id, { grens: ev.target.value })} />}</td>
                <td className="eis-c-eenheid">{metGrens && <input type="text" value={e.eenheid} placeholder={bladEenheid(e)} title={t("eisen.eenheidUitleg")} aria-label={t("eisen.kolom.eenheid")} onChange={(ev) => wijzig(e.id, { eenheid: ev.target.value })} />}</td>
                <td className="eis-c-waarde">{waardeTekst(u, i18n.language)}</td>
                <td>
                  <Oordeel oordeel={u.oordeel} tekst={t(`eisen.oordeel.${u.oordeel}`)} />
                  {u.reden && <span className="eis-reden">{t(`eisen.reden.${u.reden}`)}</span>}
                </td>
                <td className="eis-c-knoppen">
                  <button type="button" title={t("eisen.omhoog")} aria-label={t("eisen.omhoog")} disabled={i === 0} onClick={() => verplaats(i, -1)}>↑</button>
                  <button type="button" title={t("eisen.omlaag")} aria-label={t("eisen.omlaag")} disabled={i === lijst.eisen.length - 1} onClick={() => verplaats(i, 1)}>↓</button>
                  <button type="button" title={t("eisen.verwijder")} aria-label={t("eisen.verwijder")} onClick={() => verwijder(e.id)}>✕</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {lijst.eisen.length === 0 && <p className="eisen-leeg">{t("eisen.leeg")}</p>}
      <button type="button" className="eisen-erbij" onClick={voegToe}>+ {t("eisen.erbij")}</button>
    </div>
  );
}

/** Wat er over het eisenblad naast zijn titel staat: het oordeel over de hele lijst. */
export function EisenBladInfo({ ex }: { ex: Exemplaar }) {
  const { t } = useTranslation("werkruimte");
  const uitkomsten = useUitkomsten(ex.eisen ?? LEEG);
  const geheel = lijstOordeel(uitkomsten);
  return geheel ? <Oordeel oordeel={geheel} tekst={t(`eisen.geheel.${geheel}`)} /> : null;
}

/**
 * Het eisenblad op papier: per eis een eigen blok (zo verdeelt het afdrukvoorbeeld de lijst over
 * de vellen), met de code, de eis en zijn bron, de toets in één regel, de waarde uit het blad
 * en het oordeel. Bovenaan de stand van de hele lijst.
 */
export function EisenPapier({ ex }: { ex: Exemplaar; maten: Maten }) {
  const t = usePapier();
  const { i18n } = useTranslation();
  const lijst = ex.eisen ?? LEEG;
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const uitkomsten = useUitkomsten(lijst);
  const tel = telOordelen(uitkomsten);
  const geheel = lijstOordeel(uitkomsten);
  if (lijst.eisen.length === 0) return <p className="print-pdf-melding">{t("eisenBlad.leeg")}</p>;
  const nummerVan = useRapportNummer();
  // Met het nummer uit het rapport ervoor, zodat de lezer het blad terugvindt: "6.2 Ligger".
  const naamVan = (id: string) => {
    const naam = exemplaren.find((b) => b.id === id)?.naam ?? "";
    const nummer = naam ? nummerVan(id) : "";
    return nummer ? `${nummer} ${naam}` : naam;
  };
  const toets = (e: Eis): string => {
    const blad = naamVan(e.blad);
    if (!blad) return "—";
    if (e.vergelijking === "voldoet") return t("eisenBlad.bladVoldoet", { blad });
    return `${blad}: ${e.grootheid || "…"} ${TEKEN[e.vergelijking]} ${e.grens || "…"}${e.eenheid ? ` ${e.eenheid}` : ""}`;
  };
  return (
    <>
      <p className="eisen-papier-stand rpa-houd">
        {geheel && <b>{t(`eisenBlad.geheel.${geheel}`)}</b>}{" "}
        {t("eisenBlad.telling", { voldoet: tel.voldoet, voldoetNiet: tel.voldoetNiet, open: tel.open + tel.nietGetoetst, totaal: uitkomsten.length })}
      </p>
      <div className="eisen-papier-rij eisen-papier-kop rpa-houd">
        <span>{t("eisenBlad.kolom.code")}</span>
        <span>{t("eisenBlad.kolom.eis")}</span>
        <span>{t("eisenBlad.kolom.toets")}</span>
        <span>{t("eisenBlad.kolom.waarde")}</span>
        <span>{t("eisenBlad.kolom.oordeel")}</span>
      </div>
      {lijst.eisen.map((e, i) => (
        <div key={e.id} className={`eisen-papier-rij eis-rij-${uitkomsten[i].oordeel}`}>
          <span>{e.code}</span>
          <span>
            {e.tekst}
            {e.bron && <small>{e.bron}</small>}
          </span>
          <span>{toets(e)}</span>
          <span>{waardeTekst(uitkomsten[i], i18n.language)}</span>
          <span>{t(`eisenBlad.oordeel.${uitkomsten[i].oordeel}`)}</span>
        </div>
      ))}
    </>
  );
}

/**
 * Bij een rekenblad: de eisen die het aantoont, als één vakje naast zijn oordeel. Het zegt
 * hoeveel ervan voldoen; de uitleg noemt ze, en een klik opent de lijst.
 */
export function EisenBijBlad({ blad }: { blad: string }) {
  const { t } = useTranslation("werkruimte");
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const gegevens = useProjectStore((s) => s.gegevens);
  const selecteer = useProjectStore((s) => s.selecteer);
  const eisen = useMemo(() => eisenBijBlad(blad, gegevens, exemplaren), [blad, gegevens, exemplaren]);
  if (eisen.length === 0) return null;
  const uitkomsten = eisen.map((e) => e.uitkomst);
  const geheel = lijstOordeel(uitkomsten) ?? "open";
  const uitleg = eisen.map((e) => `${e.eis.code || "—"}: ${t(`eisen.oordeel.${e.uitkomst.oordeel}`)}${e.eis.tekst ? ` — ${e.eis.tekst}` : ""}`).join("\n");
  return (
    <button type="button" className={`eis-oordeel eis-${geheel} eisen-bij-blad`} title={uitleg} onClick={() => selecteer(eisen[0].lijstId)}>
      {t("eisen.bijBlad", { voldoet: telOordelen(uitkomsten).voldoet, totaal: eisen.length })}
    </button>
  );
}
