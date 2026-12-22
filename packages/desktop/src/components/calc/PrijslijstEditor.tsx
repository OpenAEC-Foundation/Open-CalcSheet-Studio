import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KOSTENSOORTEN, leesPrijsbibliotheek, voegPrijzenSamen, type KostenSoort, type PrijsArtikel } from "@ifc-calc/core";
import { useProjectStore } from "../../store/projectStore";
import { PRIJSLIJST_VELD, prijslijstTekst, prijslijstVan } from "../../store/projectPrijzen";
import { kiesBibliotheekBestand } from "../../rapport/gewichtenBestand";

/** Zoveel artikelen staan er tegelijk in beeld; met meer zoekt de gebruiker. */
const MAX_IN_BEELD = 60;

/**
 * De prijslijst van het project in de projectgegevens: de artikelen waar een `@kosten`-blok
 * met `artikel code; hoeveelheid` naar verwijst. Een prijsbibliotheek van Open Calc Studio
 * is in te lezen; een artikel zonder vastgestelde prijs toont zijn indicatie, die de
 * gebruiker zelf als prijs overneemt. Alles staat in de projectgegevens
 * (store/projectPrijzen.ts), dus ongedaan maken en opslaan werken vanzelf.
 */
export default function PrijslijstEditor() {
  const { t } = useTranslation("werkruimte");
  const gegevens = useProjectStore((s) => s.gegevens);
  const zetGegeven = useProjectStore((s) => s.zetGegeven);
  const lijst = prijslijstVan(gegevens);
  const [zoek, setZoek] = useState("");
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  const zet = (nieuw: PrijsArtikel[]) => zetGegeven(PRIJSLIJST_VELD, prijslijstTekst(nieuw));
  const wijzig = (i: number, deel: Partial<PrijsArtikel>) => zet(lijst.map((a, j) => (j === i ? { ...a, ...deel } : a)));

  const lees = async () => {
    setMelding(null);
    let inhoud: string | null;
    try {
      inhoud = await kiesBibliotheekBestand({ titel: t("gegevens.prijslijst.kiesTitel"), filter: t("gegevens.prijslijst.kiesFilter") });
    } catch {
      setMelding({ tekst: t("gegevens.prijslijst.fout.lezen"), fout: true });
      return;
    }
    if (inhoud === null) return;
    const u = leesPrijsbibliotheek(inhoud);
    if (!u.ok) {
      setMelding({ tekst: t(`gegevens.prijslijst.fout.${u.fout.soort}`, { valuta: "valuta" in u.fout ? u.fout.valuta : "" }), fout: true });
      return;
    }
    const samen = voegPrijzenSamen(lijst, u.artikelen);
    zet(samen.lijst);
    const zonder = u.artikelen.filter((a) => a.prijs === null).length;
    setMelding({
      tekst: [
        t("gegevens.prijslijst.ingelezen", { naam: u.naam || t("gegevens.prijslijst.kiesFilter"), nieuw: samen.toegevoegd, bijgewerkt: samen.bijgewerkt }),
        u.overgeslagen ? t("gegevens.prijslijst.overgeslagen", { count: u.overgeslagen }) : "",
        zonder ? t("gegevens.prijslijst.zonderPrijs", { count: zonder }) : "",
      ].filter(Boolean).join(" "),
    });
  };

  const z = zoek.trim().toLowerCase();
  const passend = lijst
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => !z || a.code.toLowerCase().includes(z) || a.omschrijving.toLowerCase().includes(z));
  const inBeeld = passend.slice(0, MAX_IN_BEELD);
  const metIndicatie = lijst.filter((a) => a.prijs === null && a.indicatie !== undefined).length;
  const dubbel = new Set(lijst.map((a) => a.code).filter((c, i, alle) => c !== "" && alle.indexOf(c) !== i));
  const herkomst = (a: PrijsArtikel) => [a.bibliotheek, a.bron, a.peildatum].filter(Boolean).join(" · ");

  return (
    <div className="pg-prijslijst">
      <span className="pg-hint">{t("gegevens.prijslijst.uitleg", { voorbeeld: "artikel NL.BOUW.B.002; h*1 m^2" })}</span>
      <div className="pg-prijs-knoppen">
        <button type="button" className="pg-eenheid-erbij" onClick={() => void lees()}>{t("gegevens.prijslijst.inlezen")}</button>
        <button type="button" className="pg-eenheid-erbij" data-prijs-erbij onClick={() => { setZoek(""); zet([...lijst, { code: "", omschrijving: "", eenheid: "", prijs: null, soort: "materiaal" }]); }}>
          {t("gegevens.prijslijst.erbij")}
        </button>
        {metIndicatie > 0 && (
          <button type="button" className="pg-eenheid-erbij" onClick={() => zet(lijst.map((a) => (a.prijs === null && a.indicatie !== undefined ? { ...a, prijs: a.indicatie } : a)))}>
            {t("gegevens.prijslijst.alleIndicaties", { count: metIndicatie })}
          </button>
        )}
        {lijst.length > 8 && (
          <input type="search" className="pg-prijs-zoek" value={zoek} placeholder={t("gegevens.prijslijst.zoek")} aria-label={t("gegevens.prijslijst.zoek")} onChange={(e) => setZoek(e.target.value)} />
        )}
      </div>
      {melding && <span className={melding.fout ? "pg-eenheid-fout" : "pg-hint"}>{melding.tekst}</span>}
      {lijst.length > 0 && (
        <div className="pg-prijs-tabel" role="table">
          <div className="pg-prijs-rij pg-prijs-kop" role="row">
            <span>{t("gegevens.prijslijst.code")}</span>
            <span>{t("gegevens.prijslijst.omschrijving")}</span>
            <span>{t("gegevens.prijslijst.eenheid")}</span>
            <span>{t("gegevens.prijslijst.prijs")}</span>
            <span>{t("gegevens.prijslijst.soort")}</span>
            <span />
          </div>
          {inBeeld.map(({ a, i }) => (
            <div className="pg-prijs-rij" role="row" key={i} data-prijs-rij={a.code} title={herkomst(a) || undefined}>
              <input type="text" aria-label={t("gegevens.prijslijst.code")} value={a.code} onChange={(e) => wijzig(i, { code: e.target.value.trim() })} />
              <input type="text" aria-label={t("gegevens.prijslijst.omschrijving")} value={a.omschrijving} onChange={(e) => wijzig(i, { omschrijving: e.target.value })} />
              <input
                type="text"
                aria-label={t("gegevens.prijslijst.eenheid")}
                placeholder="m^3"
                value={a.eenheid}
                onChange={(e) => wijzig(i, { eenheid: e.target.value.trim() })}
              />
              <span className="pg-prijs-prijs">
                <input
                  type="number"
                  min={0}
                  step="any"
                  aria-label={t("gegevens.prijslijst.prijs")}
                  value={a.prijs ?? ""}
                  placeholder={a.indicatie !== undefined ? String(a.indicatie) : ""}
                  onChange={(e) => {
                    const n = e.target.value === "" ? NaN : Number(e.target.value);
                    wijzig(i, { prijs: Number.isFinite(n) && n >= 0 ? n : null });
                  }}
                />
                {a.prijs === null && a.indicatie !== undefined && (
                  <button className="oa-button" type="button" title={t("gegevens.prijslijst.indicatieUitleg")} onClick={() => wijzig(i, { prijs: a.indicatie ?? null })}>
                    {t("gegevens.prijslijst.indicatie")}
                  </button>
                )}
              </span>
              <select aria-label={t("gegevens.prijslijst.soort")} value={a.soort} onChange={(e) => wijzig(i, { soort: e.target.value as KostenSoort })}>
                {KOSTENSOORTEN.map((s) => <option key={s} value={s}>{t(`gegevens.prijslijst.soorten.${s}`)}</option>)}
              </select>
              <button className="oa-button" type="button" onClick={() => zet(lijst.filter((_, j) => j !== i))}>{t("gegevens.eenheden.verwijder")}</button>
              {dubbel.has(a.code) && <span className="pg-eenheid-fout">{t("gegevens.prijslijst.dubbel", { code: a.code })}</span>}
            </div>
          ))}
        </div>
      )}
      {passend.length > inBeeld.length && <span className="pg-hint">{t("gegevens.prijslijst.meer", { getoond: inBeeld.length, totaal: passend.length })}</span>}
    </div>
  );
}
