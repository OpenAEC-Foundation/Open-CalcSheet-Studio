import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { KOSTENSOORTEN, kostenNamen, type KostenRegel, type KostenSoort } from "@ifc-calc/core";
import Modal from "../Modal";
import { useProjectStore } from "../../store/projectStore";
import { prijslijstVan } from "../../store/projectPrijzen";
import {
  artikelPost, bewaarRecepten, bewaardeRecepten, legePost, metRecept, postIsAf, vindKostenBlok, zetKostenBlok, zonderRecept, type KostenRecept,
} from "../../store/kostenRecept";
import { tekstInTaal } from "../../templates/vertalingen";
import type { BladInvoer } from "./invoer/velden";
import "./KostenVenster.css";

/** Een klik op de knop van een `@kosten`-blok in de uitwerking: het symbool van dat blok. */
export function kostenKnop(doel: EventTarget | null): string | null {
  const knop = doel instanceof Element ? doel.closest<HTMLElement>("[data-kosten-open]") : null;
  return knop?.dataset.kostenOpen ?? null;
}

const EENHEDEN = ["st", "m", "m^2", "m^3", "kg", "ton", "uur", "dag", "post"];
const bedrag = (x: number | undefined, taal: string) =>
  x === undefined || !Number.isFinite(x) ? "—" : x.toLocaleString(taal, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Het venster Kosten: het recept van één `@kosten`-blok. Elke post heeft een omschrijving,
 * een hoeveelheid als formule met de namen van het blad (een invoerveld, een uitkomst of
 * een eigen formule), een eenheid en een prijs, of komt uit de prijslijst van het project.
 * Elke wijziging gaat als gewone rekentekst naar het blad: het blad rekent mee en ongedaan
 * maken werkt. Een recept is te bewaren en in een ander blad te laden.
 */
export default function KostenVenster({ bladId, bron, symbool, invoer, getallen, boven, onSluit }: {
  bladId: string;
  bron: string;
  symbool: string;
  /** De invoervelden van het blad, om in een hoeveelheid te zetten. */
  invoer?: BladInvoer;
  /** De uitkomsten van het blad: de bedragen per post en de namen die er zijn. */
  getallen?: Record<string, number>;
  /** Boven het recept: de prijzen en uitgangspunten van het blad, als het venster uit het invoerscherm opent. */
  boven?: ReactNode;
  onSluit: () => void;
}) {
  const { t, i18n } = useTranslation("werkruimte");
  const zetBron = useProjectStore((s) => s.zetBron);
  // De gegevens zelf uit de store, de lijst hier: een lege prijslijst is elke keer een nieuwe lijst.
  const gegevens = useProjectStore((s) => s.gegevens);
  const prijslijst = useMemo(() => prijslijstVan(gegevens), [gegevens]);
  const plek = useMemo(() => vindKostenBlok(bron, symbool), [bron, symbool]);
  // De posten zoals ze in het venster staan: ook een regel die nog niet af is. Het blad
  // krijgt alleen de regels die af zijn, anders rekent het hele blok niet.
  // In beeld staan de omschrijvingen in de taal van de app; het blad houdt de tekst van de bron.
  const inBeeld = (r: KostenRegel): KostenRegel => ({ ...r, omschrijving: tekstInTaal(bron, i18n.language, r.omschrijving) });
  const [regels, setRegels] = useState<KostenRegel[]>(() => (plek?.blok.regels ?? []).map(inBeeld));
  const [naam, setNaam] = useState(() => tekstInTaal(bron, i18n.language, plek?.blok.naam ?? ""));
  const [bronTekst] = useState(() => new Map([plek?.blok.naam ?? "", ...(plek?.blok.regels ?? []).map((r) => r.omschrijving)].map((x) => [tekstInTaal(bron, i18n.language, x), x])));
  /** De posten zoals het blad ze krijgt: wat niet is aangepast, blijft letterlijk de bron. */
  const naarBron = (lijst: KostenRegel[]) => lijst.filter(postIsAf).map((r) => ({ ...r, omschrijving: bronTekst.get(r.omschrijving) ?? r.omschrijving }));
  const [recepten, setRecepten] = useState<KostenRecept[]>(bewaardeRecepten);
  const [receptNaam, setReceptNaam] = useState<string | null>(null);
  const bronRef = useRef(bron);
  bronRef.current = bron;

  // Na een korte pauze naar het blad: niet bij elke toetsaanslag een stap in ongedaan maken.
  const eerste = useRef(true);
  useEffect(() => {
    if (eerste.current) {
      eerste.current = false;
      return;
    }
    const klok = window.setTimeout(() => {
      const nieuw = zetKostenBlok(bronRef.current, symbool, { naam: bronTekst.get(naam) ?? naam, regels: naarBron(regels) });
      if (nieuw !== bronRef.current) zetBron(bladId, nieuw);
    }, 350);
    return () => window.clearTimeout(klok);
  }, [regels, naam, symbool, bladId, zetBron]);

  if (!plek) {
    return (
      <Modal open onClose={onSluit} title={t("kostenVenster.titel")} width={480}>
        <p className="modal-inhoud kv-uitleg">{t("kostenVenster.geenBlok", { symbool })}</p>
      </Modal>
    );
  }

  const wijzig = (i: number, deel: Partial<KostenRegel>) => setRegels(regels.map((r, j) => (j === i ? { ...r, ...deel } : r)));
  const weg = (i: number) => setRegels(regels.filter((_, j) => j !== i));
  const schuif = (i: number, naar: number) => {
    if (naar < 0 || naar >= regels.length) return;
    const kopie = [...regels];
    [kopie[i], kopie[naar]] = [kopie[naar], kopie[i]];
    setRegels(kopie);
  };

  // De bedragen horen bij de posten die af zijn, in de volgorde van het blad.
  const namen = kostenNamen(symbool, regels.length);
  let teller = 0;
  const bedragen = regels.map((r) => (postIsAf(r) ? getallen?.[namen.posten[teller++]] : undefined));
  const totaal = getallen?.[namen.totaal];
  const velden = (invoer?.groepen ?? []).flatMap((g) => g.velden.map((v) => ({ ...v, kop: g.kop })));
  const eigen = new Set([namen.totaal, ...namen.posten]);
  const uitkomsten = Object.keys(getallen ?? {}).filter((n) => !eigen.has(n) && !velden.some((v) => v.naam === n) && !n.includes("__")).sort((a, b) => a.localeCompare(b));

  const bewaar = () => {
    const kaal = (receptNaam ?? "").trim();
    if (!kaal) return;
    const lijst = metRecept(recepten, { naam: kaal, blok: bronTekst.get(naam) ?? naam, regels: naarBron(regels) });
    bewaarRecepten(lijst);
    setRecepten(lijst);
    setReceptNaam(null);
  };
  const laad = (kies: string) => {
    const r = recepten.find((x) => x.naam === kies);
    if (r) setRegels(r.regels.map(inBeeld));
  };
  const vergeet = (kies: string) => {
    const lijst = zonderRecept(recepten, kies);
    bewaarRecepten(lijst);
    setRecepten(lijst);
  };

  return (
    <Modal
      open
      onClose={onSluit}
      title={t("kostenVenster.titel")}
      width={1040}
      footer={
        <>
          <span className="kv-totaal">{t("kostenVenster.totaal")} <strong>€ {bedrag(totaal, i18n.language)}</strong></span>
          <button className="oa-button oa-button--primary" onClick={onSluit}>{t("kostenVenster.klaar")}</button>
        </>
      }
    >
      <div className="kv">
        <label className="kv-naam">
          <span>{t("kostenVenster.naam")}</span>
          <input value={naam} onChange={(e) => setNaam(e.target.value)} />
        </label>
        {boven}
        <p className="kv-uitleg">{t("kostenVenster.uitleg")}</p>
        <table className="oa-table kv-tabel">
          <thead>
            <tr>
              <th>{t("kostenVenster.kolom.post")}</th>
              <th>{t("kostenVenster.kolom.hoeveelheid")}</th>
              <th>{t("kostenVenster.kolom.eenheid")}</th>
              <th>{t("kostenVenster.kolom.prijs")}</th>
              <th>{t("kostenVenster.kolom.soort")}</th>
              <th className="getal">{t("kostenVenster.kolom.bedrag")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {regels.map((r, i) => {
              const artikel = r.artikel !== undefined ? prijslijst.find((a) => a.code === r.artikel) : undefined;
              return (
                <tr key={i} className={postIsAf(r) ? undefined : "kv-niet-af"}>
                  <td>
                    {r.artikel !== undefined ? (
                      <select data-kv="artikel" value={r.artikel} onChange={(e) => wijzig(i, { artikel: e.target.value })}>
                        {!artikel && <option value={r.artikel}>{r.artikel || t("kostenVenster.kiesArtikel")}</option>}
                        {prijslijst.map((a) => <option key={a.code} value={a.code}>{a.code} — {a.omschrijving}</option>)}
                      </select>
                    ) : (
                      <input data-kv="omschrijving" value={r.omschrijving} placeholder={t("kostenVenster.omschrijving")} onChange={(e) => wijzig(i, { omschrijving: e.target.value })} />
                    )}
                  </td>
                  <td>
                    <div className="kv-formule">
                      <input data-kv="hoeveelheid" value={r.hoeveelheid} spellCheck={false} onChange={(e) => wijzig(i, { hoeveelheid: e.target.value })} />
                      <select
                        data-kv="invoegen"
                        value=""
                        title={t("kostenVenster.invoegen")}
                        aria-label={t("kostenVenster.invoegen")}
                        onChange={(e) => {
                          const kaal = r.hoeveelheid.trim();
                          wijzig(i, { hoeveelheid: kaal === "" || kaal === "1" ? e.target.value : `${kaal}*${e.target.value}` });
                        }}
                      >
                        <option value="">ƒ</option>
                        {velden.length > 0 && (
                          <optgroup label={t("kostenVenster.groepInvoer")}>
                            {velden.map((v) => <option key={v.naam} value={v.naam}>{v.toonNaam} — {v.label.map((d) => d.tekst).join("").replace(/^[,:\s]+/, "").slice(0, 60)}</option>)}
                          </optgroup>
                        )}
                        {uitkomsten.length > 0 && (
                          <optgroup label={t("kostenVenster.groepUitkomst")}>
                            {uitkomsten.map((n) => <option key={n} value={n}>{n}</option>)}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  </td>
                  <td>
                    {r.artikel !== undefined ? <span className="kv-vast">{artikel?.eenheid ?? ""}</span> : (
                      <>
                        <input data-kv="eenheid" list="kv-eenheden" value={r.eenheid} spellCheck={false} onChange={(e) => wijzig(i, { eenheid: e.target.value })} />
                      </>
                    )}
                  </td>
                  <td>
                    {r.artikel !== undefined
                      ? <span className="kv-vast">{artikel?.prijs === undefined || artikel.prijs === null ? t("kostenVenster.geenPrijs") : bedrag(Number(artikel.prijs), i18n.language)}</span>
                      : <input data-kv="prijs" value={r.prijs} spellCheck={false} onChange={(e) => wijzig(i, { prijs: e.target.value })} />}
                  </td>
                  <td>
                    {r.artikel !== undefined ? <span className="kv-vast">{t("kostenVenster.uitPrijslijst")}</span> : (
                      <select data-kv="soort" value={r.soort} onChange={(e) => wijzig(i, { soort: e.target.value as KostenSoort })}>
                        {KOSTENSOORTEN.map((s) => <option key={s} value={s}>{t(`kostenVenster.soort.${s}`)}</option>)}
                      </select>
                    )}
                  </td>
                  <td className="getal">{bedrag(bedragen[i], i18n.language)}</td>
                  <td className="kv-knoppen">
                    <button className="oa-icon-button" title={t("kostenVenster.omhoog")} disabled={i === 0} onClick={() => schuif(i, i - 1)}>↑</button>
                    <button className="oa-icon-button" title={t("kostenVenster.omlaag")} disabled={i === regels.length - 1} onClick={() => schuif(i, i + 1)}>↓</button>
                    <button className="oa-icon-button" title={t("kostenVenster.verwijder")} onClick={() => weg(i)}>✕</button>
                  </td>
                </tr>
              );
            })}
            {regels.length === 0 && <tr><td colSpan={7} className="kv-leeg">{t("kostenVenster.leeg")}</td></tr>}
          </tbody>
        </table>
        <datalist id="kv-eenheden">{EENHEDEN.map((e) => <option key={e} value={e} />)}</datalist>
        {totaal === undefined && regels.some(postIsAf) && <p className="kv-fout">{t("kostenVenster.nietGerekend")}</p>}
        <div className="kv-balk">
          <button className="oa-button var-knop" data-kv="post-erbij" onClick={() => setRegels([...regels, legePost()])}>{t("kostenVenster.postErbij")}</button>
          <button className="oa-button var-knop" data-kv="artikel-erbij" disabled={prijslijst.length === 0} title={prijslijst.length === 0 ? t("kostenVenster.geenPrijslijst") : undefined} onClick={() => setRegels([...regels, artikelPost(prijslijst[0].code)])}>{t("kostenVenster.artikelErbij")}</button>
          <span className="kv-ruimte" />
          {receptNaam === null ? (
            <button className="oa-button var-knop" data-kv="recept-bewaren" disabled={!regels.some(postIsAf)} onClick={() => setReceptNaam(naam || t("kostenVenster.titel"))}>{t("kostenVenster.receptBewaren")}</button>
          ) : (
            <span className="kv-recept-naam">
              <input autoFocus data-kv="recept-naam" value={receptNaam} onChange={(e) => setReceptNaam(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") bewaar(); if (e.key === "Escape") { e.stopPropagation(); setReceptNaam(null); } }} />
              <button className="oa-button oa-button--primary var-knop hoofd" data-kv="recept-ok" disabled={!receptNaam.trim()} onClick={bewaar}>{t("kostenVenster.bewaar")}</button>
              <button className="oa-button var-knop" onClick={() => setReceptNaam(null)}>{t("kostenVenster.annuleer")}</button>
            </span>
          )}
          <select data-kv="recept-laden" value="" disabled={recepten.length === 0} onChange={(e) => laad(e.target.value)}>
            <option value="">{recepten.length ? t("kostenVenster.receptLaden") : t("kostenVenster.geenRecepten")}</option>
            {recepten.map((r) => <option key={r.naam} value={r.naam}>{r.naam} ({r.regels.length})</option>)}
          </select>
          <select data-kv="recept-weg" value="" disabled={recepten.length === 0} title={t("kostenVenster.receptWeg")} aria-label={t("kostenVenster.receptWeg")} onChange={(e) => vergeet(e.target.value)}>
            <option value="">✕</option>
            {recepten.map((r) => <option key={r.naam} value={r.naam}>{r.naam}</option>)}
          </select>
        </div>
      </div>
    </Modal>
  );
}
