import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Modal from "../../Modal";
import { MAX_ROOSTER, variantInvoer, zetGevonden, zetZoektocht, type Varianten, type ZoekPunt, type Zoekbereik, type Zoekopdracht } from "../../../store/varianten";
import { kandidaten, rooster, voldoetAan, zoekKleinste, zoekLaagste } from "../../../rekenen/varianten";
import { rekenEenmalig } from "../../../rekenen/variantRekenen";
import type { Exemplaar } from "../../../store/projectStore";
import type { VariantVeld } from "./velden";
import { ucTekst } from "../bladLezen";
import GenetischDialoog from "./GenetischDialoog";

const getal = (t: string) => Number(t.trim().replace(",", "."));

/** Het bereik van een veld zoals het venster het voorstelt: bij een keuzelijst de eerste en de laatste keuze. */
function beginBereik(veld: VariantVeld | undefined, vorig?: Zoekbereik): Zoekbereik {
  if (vorig && veld && vorig.veld === veld.naam) return vorig;
  const k = veld?.soort === "keuze" ? veld.keuzes : [];
  return { veld: veld?.naam ?? "", van: k[0]?.value ?? "", tot: k[k.length - 1]?.value ?? "", stap: "" };
}

/** Van, tot en stap van één veld; bij een keuzelijst de eerste en de laatste keuze. */
function BereikRegels({ veld, bereik, zet, dicht }: {
  veld: VariantVeld | undefined;
  bereik: Zoekbereik;
  zet: (b: Zoekbereik) => void;
  dicht: boolean;
}) {
  const { t } = useTranslation("werkruimte");
  if (veld?.soort === "keuze") {
    return (
      <>
        <label className="var-regel"><span>{t("varianten.van")}</span>
          <select value={bereik.van} disabled={dicht} onChange={(e) => zet({ ...bereik, van: e.target.value })}>{veld.keuzes.map((k) => <option key={k.value} value={k.value}>{k.text}</option>)}</select>
        </label>
        <label className="var-regel"><span>{t("varianten.tot")}</span>
          <select value={bereik.tot} disabled={dicht} onChange={(e) => zet({ ...bereik, tot: e.target.value })}>{veld.keuzes.map((k) => <option key={k.value} value={k.value}>{k.text}</option>)}</select>
        </label>
      </>
    );
  }
  return (
    <>
      <label className="var-regel"><span>{t("varianten.van")}</span><input value={bereik.van} disabled={dicht} onChange={(e) => zet({ ...bereik, van: e.target.value })} /><em>{veld?.eenheid}</em></label>
      <label className="var-regel"><span>{t("varianten.tot")}</span><input value={bereik.tot} disabled={dicht} onChange={(e) => zet({ ...bereik, tot: e.target.value })} /><em>{veld?.eenheid}</em></label>
      <label className="var-regel"><span>{t("varianten.stap")}</span><input value={bereik.stap ?? ""} disabled={dicht} onChange={(e) => zet({ ...bereik, stap: e.target.value })} /><em>{veld?.eenheid}</em></label>
    </>
  );
}

/**
 * Optimaliseren: per variant de kleinste waarde van één veld waarmee het blad voldoet,
 * of met een doel de waarden waarmee het blad voldoet en die uitkomst het laagst is
 * (de kosten, het gewicht). Met een doel mag een tweede veld meezoeken; elke combinatie
 * komt met zijn uitkomst in de zoektocht van de variant, voor de grafiek op papier. Alle
 * gevonden waarden komen in één stap in de tabel, ook na afbreken. Een variant zonder
 * waarde die voldoet, verandert niet en krijgt een melding.
 *
 * Met de methode *Genetisch* zoeken veel velden tegelijk mee (GenetischDialoog.tsx).
 */
export default function OptimaliseerDialoog({ ex, vs, velden, uitkomsten, toon, onKlaar, onSluit }: {
  ex: Exemplaar;
  vs: Varianten;
  velden: VariantVeld[];
  /** De uitkomsten van het blad die een getal zijn: daaruit kiest de gebruiker het doel. */
  uitkomsten: string[];
  /** Een naam uit de rekenkern zoals het blad hem toont. */
  toon: (naam: string) => string;
  onKlaar: (vs: Varianten, meldingen: string[]) => void;
  onSluit: () => void;
}) {
  const { t, i18n } = useTranslation("werkruimte");
  const vorig = vs.zoek && velden.some((v) => v.naam === vs.zoek!.veld) ? vs.zoek : undefined;
  const standaard = vorig?.veld ?? (velden.find((v) => v.soort === "invoer" && v.eenheid) ?? velden[0])?.naam ?? "";
  const vindVeld = (naam: string) => velden.find((v) => v.naam === naam);
  const [eerste, setEerste] = useState<Zoekbereik>(() => beginBereik(vindVeld(standaard), vorig));
  const [doel, setDoel] = useState(vorig?.doel && uitkomsten.includes(vorig.doel) ? vorig.doel : "");
  const [tweede, setTweede] = useState<Zoekbereik | null>(() => {
    const v = vorig?.doel ? vorig.tweede : undefined;
    return v && vindVeld(v.veld) && v.veld !== standaard ? v : null;
  });
  const [grens, setGrens] = useState(ucTekst(vorig?.grens ?? 1, i18n.language));
  const [voor, setVoor] = useState("alle");
  const [voortgang, setVoortgang] = useState<string | null>(null);
  const [methode, setMethode] = useState<"rooster" | "genetisch">(vs.zoek?.methode === "genetisch" ? "genetisch" : "rooster");
  const afbreken = useRef(false);

  const veld = vindVeld(eerste.veld);
  const veld2 = doel && tweede ? vindVeld(tweede.veld) : undefined;
  const bezig = voortgang !== null;
  const grensGetal = getal(grens);
  const zonderStap = (b: Zoekbereik, v: VariantVeld | undefined): Zoekbereik => (v?.soort === "keuze" ? { veld: b.veld, van: b.van, tot: b.tot } : b);
  const zoek: Zoekopdracht = {
    ...zonderStap(eerste, veld),
    grens: grensGetal,
    ...(doel ? { doel } : {}),
    ...(doel && tweede && veld2 ? { tweede: zonderStap(tweede, veld2) } : {}),
  };
  const lijst = veld ? kandidaten(veld, zoek) : [];
  const lijst2 = veld2 && zoek.tweede ? kandidaten(veld2, zoek.tweede) : [];
  const aantal = veld2 ? lijst.length * lijst2.length : lijst.length;
  const combinaties = veld && doel ? rooster({ veld: veld.naam, waarden: lijst }, veld2 ? { veld: veld2.naam, waarden: lijst2 } : undefined) : [];
  const kan = !!veld && aantal > 0 && Number.isFinite(grensGetal) && grensGetal > 0 && !bezig;

  const start = async () => {
    if (!veld) return;
    afbreken.current = false;
    // De instellingen van het genetisch algoritme blijven bewaard voor de volgende keer.
    let nieuw: Varianten = { ...vs, zoek: { ...zoek, ...(vs.zoek?.genetisch ? { genetisch: vs.zoek.genetisch } : {}) } };
    // Het doel staat na het zoeken in de tabel: zo is te zien waarop gekozen is.
    if (doel && !nieuw.uitkomsten.includes(doel)) nieuw = { ...nieuw, uitkomsten: [...nieuw.uitkomsten, doel] };
    const meldingen: string[] = [];
    const doelen = vs.lijst.filter((v) => voor === "alle" || v.id === voor);
    const tekst = (v: VariantVeld, w: string) => (v.soort === "keuze" ? (v.keuzes.find((k) => k.value === w)?.text ?? w) : `${w} ${v.eenheid}`.trim());
    for (const v of doelen) {
      if (afbreken.current) break;
      setVoortgang(t("varianten.zoekt", { variant: v.naam }));
      const basis = variantInvoer(ex.waarden, v, vs.velden);
      if (!doel) {
        const uit = await zoekKleinste(
          lijst,
          async (w) => {
            const u = await rekenEenmalig(ex.id, { ...basis, [veld.naam]: w });
            // Een regel met een fout: die uitkomst is niet te vertrouwen.
            return u && !u.fout ? u.resultaat : null;
          },
          grensGetal,
          () => afbreken.current,
        );
        // Zonder doel is er geen grafiek: een oude zoektocht hoort niet meer bij de variant.
        if ("waarde" in uit) nieuw = zetZoektocht(zetGevonden(nieuw, v.id, veld.naam, uit.waarde), v.id, undefined);
        else if ("geen" in uit) meldingen.push(t("varianten.geenWaarde", { variant: v.naam, van: tekst(veld, lijst[0]), tot: tekst(veld, lijst[lijst.length - 1]) }));
        continue;
      }
      let nr = 0;
      // Elke doorgerekende combinatie, voor de grafiek op papier.
      const punten: ZoekPunt[] = [];
      const uit = await zoekLaagste(
        combinaties,
        async (waarden) => {
          nr += 1;
          setVoortgang(t("varianten.zoektNr", { variant: v.naam, nr, totaal: combinaties.length }));
          const u = await rekenEenmalig(ex.id, { ...basis, ...waarden });
          const goed = u && !u.fout ? u : null;
          const d = goed?.getallen[doel];
          punten.push({
            waarden,
            uc: goed?.resultaat.uc ?? null,
            doel: typeof d === "number" && Number.isFinite(d) ? d : null,
            voldoet: !!goed && voldoetAan(goed.resultaat, grensGetal),
          });
          return goed ? { resultaat: goed.resultaat, getallen: goed.getallen } : null;
        },
        grensGetal,
        doel,
        () => afbreken.current,
      );
      if ("waarden" in uit) {
        for (const [naam, w] of Object.entries(uit.waarden)) nieuw = zetGevonden(nieuw, v.id, naam, w);
        // Bij een gelijk doel wint de eerste combinatie, net als in zoekLaagste.
        const optimum = punten.findIndex((p) => p.voldoet && p.doel === uit.doel);
        nieuw = zetZoektocht(nieuw, v.id, {
          methode: "rooster",
          doel,
          grens: grensGetal,
          velden: Object.keys(combinaties[0] ?? {}),
          punten,
          ...(optimum >= 0 ? { optimum } : {}),
        });
      } else if ("geenDoel" in uit) meldingen.push(t("varianten.geenDoel", { variant: v.naam, doel: toon(doel) }));
      else if ("geen" in uit) meldingen.push(t("varianten.geenCombinatie", { variant: v.naam }));
    }
    setVoortgang(null);
    onKlaar(nieuw, meldingen);
  };

  const methodeKeuze = (
    <label className="var-regel">
      <span>{t("varianten.methode")}</span>
      <select data-methode value={methode} disabled={bezig} onChange={(e) => setMethode(e.target.value === "genetisch" ? "genetisch" : "rooster")}>
        <option value="rooster">{t("varianten.methodeRooster")}</option>
        <option value="genetisch">{t("varianten.methodeGenetisch")}</option>
      </select>
    </label>
  );
  if (methode === "genetisch") {
    return <GenetischDialoog ex={ex} vs={vs} velden={velden} uitkomsten={uitkomsten} toon={toon} methodeKeuze={methodeKeuze} onKlaar={onKlaar} onSluit={onSluit} />;
  }

  const veldKeuzes = (zonder?: string) => velden.filter((v) => v.naam !== zonder).map((v) => <option key={v.naam} value={v.naam}>{v.toonNaam}{v.label ? ` — ${v.label}` : ""}</option>);
  const stand = bezig
    ? voortgang
    : doel
      ? `${t("varianten.combinaties", { count: Math.min(aantal, MAX_ROOSTER) })}${aantal > MAX_ROOSTER ? ` ${t("varianten.roosterAfgekapt", { max: MAX_ROOSTER, aantal })}` : ""}`
      : t("varianten.kandidaten", { count: lijst.length });

  return (
    <Modal
      open
      onClose={() => (bezig ? (afbreken.current = true) : onSluit())}
      title={t("varianten.optimaliseerTitel")}
      width={460}
      footer={
        <>
          <button className="oa-button oa-button--primary var-knop hoofd" disabled={!kan} onClick={() => void start()}>{t("varianten.zoeken")}</button>
          <button className="oa-button var-knop" onClick={() => (bezig ? (afbreken.current = true) : onSluit())}>{t("varianten.annuleren")}</button>
        </>
      }
    >
      <div className="var-dialoog">
        {methodeKeuze}
        <p className="var-uitleg">{t(doel ? "varianten.optimaliseerUitlegDoel" : "varianten.optimaliseerUitleg")}</p>
        <label className="var-regel">
          <span>{t("varianten.doel")}</span>
          <select data-doel value={doel} disabled={bezig} onChange={(e) => setDoel(e.target.value)}>
            <option value="">{t("varianten.doelKleinste")}</option>
            {uitkomsten.map((n) => <option key={n} value={n}>{t("varianten.doelLaagste", { naam: toon(n) })}</option>)}
          </select>
        </label>
        <label className="var-regel">
          <span>{t("varianten.zoekVeldKop")}</span>
          <select
            data-veld
            value={eerste.veld}
            disabled={bezig}
            onChange={(e) => {
              setEerste(beginBereik(vindVeld(e.target.value)));
              if (tweede?.veld === e.target.value) setTweede(null);
            }}
          >
            {veldKeuzes()}
          </select>
        </label>
        <BereikRegels veld={veld} bereik={eerste} zet={setEerste} dicht={bezig} />
        {doel && velden.length > 1 && (
          <>
            <label className="var-regel">
              <span>{t("varianten.tweedeVeld")}</span>
              <select data-tweede value={tweede?.veld ?? ""} disabled={bezig} onChange={(e) => setTweede(e.target.value ? beginBereik(vindVeld(e.target.value)) : null)}>
                <option value="">{t("varianten.geenTweede")}</option>
                {veldKeuzes(eerste.veld)}
              </select>
            </label>
            {tweede && <BereikRegels veld={veld2} bereik={tweede} zet={setTweede} dicht={bezig} />}
          </>
        )}
        <label className="var-regel"><span>{t("varianten.grens")}</span><input value={grens} disabled={bezig} onChange={(e) => setGrens(e.target.value)} /></label>
        <label className="var-regel">
          <span>{t("varianten.voor")}</span>
          <select value={voor} onChange={(e) => setVoor(e.target.value)} disabled={bezig}>
            <option value="alle">{t("varianten.alleVarianten")}</option>
            {vs.lijst.map((v) => <option key={v.id} value={v.id}>{v.naam}</option>)}
          </select>
        </label>
        <p className="var-uitleg">{stand}</p>
      </div>
    </Modal>
  );
}
