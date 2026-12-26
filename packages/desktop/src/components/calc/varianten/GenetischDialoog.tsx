import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Modal from "../../Modal";
import {
  GENETISCH_STANDAARD,
  MAX_BEREKENINGEN,
  MAX_GEN_WAARDEN,
  leesGenetisch,
  variantInvoer,
  zetGevonden,
  zetZoektocht,
  type GenetischeZoek,
  type Varianten,
  type Zoekbereik,
  type Zoekopdracht,
} from "../../../store/varianten";
import { aantalKandidaten, kandidaten, voldoetAan } from "../../../rekenen/varianten";
import { zoekGenetisch, zoekruimte, type GenVeld, type GenetischeStand } from "../../../rekenen/genetisch";
import { rekenEenmalig } from "../../../rekenen/variantRekenen";
import { HEEFT_FEM_BLOK } from "../../../rekenen/toetsCache";
import type { Exemplaar } from "../../../store/projectStore";
import type { VariantVeld } from "./velden";
import { getalTekst } from "./grafiek";
import { ucTekst } from "../bladLezen";

const getal = (t: string) => Number(t.trim().replace(",", "."));

/** Het bereik van een veld zoals het venster het voorstelt: bij een keuzelijst alle keuzes. */
function beginBereik(veld: VariantVeld, vorig?: Zoekbereik): Zoekbereik {
  if (vorig) return vorig;
  if (veld.soort === "keuze") return { veld: veld.naam, van: "", tot: "", keuzes: veld.keuzes.map((k) => k.value) };
  return { veld: veld.naam, van: "", tot: "", stap: "" };
}

/** Een getal in een tekstvak, zoals de gebruiker het typt. */
const alsTekst = (x: number, taal: string) => (taal.startsWith("nl") || taal.startsWith("lt") ? String(x).replace(".", ",") : String(x));

/**
 * Optimaliseren met het genetisch algoritme (rekenen/genetisch.ts): veel velden tegelijk,
 * elk met een bereik (getal) of een lijst keuzes (keuzelijst), en een doel dat zo laag
 * mogelijk moet. Per variant hoogstens `maxBerekeningen` berekeningen; een combinatie die
 * al gerekend is, rekent niet nog eens. De beste combinatie die voldoet, komt met ⚙ in de
 * variant, met de zoektocht voor de grafiek op papier. Ook na afbreken: het beste tot dan.
 */
export default function GenetischDialoog({ ex, vs, velden, uitkomsten, toon, methodeKeuze, onKlaar, onSluit }: {
  ex: Exemplaar;
  vs: Varianten;
  velden: VariantVeld[];
  /** De uitkomsten van het blad die een getal zijn: daaruit kiest de gebruiker het doel. */
  uitkomsten: string[];
  toon: (naam: string) => string;
  /** De keuze tussen rooster en genetisch, bovenaan. */
  methodeKeuze: ReactNode;
  onKlaar: (vs: Varianten, meldingen: string[]) => void;
  onSluit: () => void;
}) {
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  const vorig: GenetischeZoek | undefined = vs.zoek?.genetisch;
  const [doel, setDoel] = useState(() => {
    const d = vs.zoek?.doel;
    if (d && uitkomsten.includes(d)) return d;
    return uitkomsten.includes("K") ? "K" : "";
  });
  const [bereiken, setBereiken] = useState<Record<string, Zoekbereik>>(() =>
    Object.fromEntries(velden.map((v) => [v.naam, beginBereik(v, vorig?.velden.find((b) => b.veld === v.naam))])),
  );
  const [aan, setAan] = useState<Set<string>>(() => new Set(vorig ? vorig.velden.map((b) => b.veld) : velden.map((v) => v.naam)));
  const s = { ...GENETISCH_STANDAARD, ...(vorig ?? {}) };
  const [inst, setInst] = useState(() => ({
    populatie: String(s.populatie),
    generaties: String(s.generaties),
    mutatie: alsTekst(s.mutatie, taal),
    kruising: alsTekst(s.kruising, taal),
    elite: String(s.elite),
    zaad: String(s.zaad),
    maxBerekeningen: String(s.maxBerekeningen),
  }));
  const [grens, setGrens] = useState(ucTekst(vs.zoek?.grens ?? 1, taal));
  const [voor, setVoor] = useState("alle");
  const [stand, setStand] = useState<(GenetischeStand & { variant: string }) | null>(null);
  const [bezig, setBezig] = useState(false);
  const afbreken = useRef(false);

  const zetBereik = (b: Zoekbereik) => setBereiken((x) => ({ ...x, [b.veld]: b }));
  const zetInst = (sleutel: keyof typeof inst, waarde: string) => setInst((x) => ({ ...x, [sleutel]: waarde }));
  const grensGetal = getal(grens);
  // Binnen de grenzen, zoals een opgeslagen zoekopdracht gelezen wordt.
  const genetisch = leesGenetisch({
    velden: velden.filter((v) => aan.has(v.naam)).map((v) => bereiken[v.naam]),
    populatie: getal(inst.populatie),
    generaties: getal(inst.generaties),
    mutatie: getal(inst.mutatie),
    kruising: getal(inst.kruising),
    elite: getal(inst.elite),
    zaad: getal(inst.zaad),
    maxBerekeningen: getal(inst.maxBerekeningen),
  })!;
  const genVelden: GenVeld[] = genetisch.velden.flatMap((b) => {
    const veld = velden.find((v) => v.naam === b.veld);
    if (!veld) return [];
    const waarden = kandidaten(veld, b, MAX_GEN_WAARDEN);
    return waarden.length ? [{ veld: veld.naam, waarden, geordend: veld.soort !== "keuze" }] : [];
  });
  const ruimte = zoekruimte(genVelden);
  const meezoekend = genVelden.some((g) => g.waarden.length > 1);
  const hoogstens = Math.min(genetisch.maxBerekeningen, ruimte, genetisch.populatie * (genetisch.generaties + 1));
  const kan = !bezig && !!doel && meezoekend && Number.isFinite(grensGetal) && grensGetal > 0;

  const start = async () => {
    afbreken.current = false;
    setBezig(true);
    const eerste = genetisch.velden[0];
    const basisZoek: Zoekopdracht = vs.zoek ?? { veld: eerste.veld, van: eerste.van, tot: eerste.tot, grens: grensGetal };
    let nieuw: Varianten = { ...vs, zoek: { ...basisZoek, grens: grensGetal, doel, methode: "genetisch", genetisch } };
    if (!nieuw.uitkomsten.includes(doel)) nieuw = { ...nieuw, uitkomsten: [...nieuw.uitkomsten, doel] };
    const meldingen: string[] = [];
    const { velden: _velden, ...instellingen } = genetisch;
    for (const v of vs.lijst.filter((x) => voor === "alle" || x.id === voor)) {
      if (afbreken.current) break;
      const basis = variantInvoer(ex.waarden, v, vs.velden);
      const uit = await zoekGenetisch(
        genVelden,
        async (w) => {
          const u = await rekenEenmalig(ex.id, { ...basis, ...w });
          // Een regel met een fout: die uitkomst is niet te vertrouwen.
          if (!u || u.fout) return null;
          const d = u.getallen[doel];
          return { voldoet: voldoetAan(u.resultaat, grensGetal), uc: u.resultaat.uc, doel: typeof d === "number" && Number.isFinite(d) ? d : null };
        },
        instellingen,
        { afbreken: () => afbreken.current, voortgang: (st) => setStand({ ...st, variant: v.naam }) },
      );
      if (uit.beste) {
        for (const [naam, w] of Object.entries(uit.beste.waarden)) nieuw = zetGevonden(nieuw, v.id, naam, w);
        const b = uit.beste.beoordeling;
        meldingen.push(t("varianten.ga.gevonden", {
          variant: v.naam,
          doel: toon(doel),
          waarde: getalTekst(b.doel ?? NaN, taal, 2),
          uc: b.uc === null ? "—" : ucTekst(b.uc, taal),
          berekeningen: uit.berekeningen,
          generaties: uit.generaties.length - 1,
        }));
      } else if (uit.geenDoel) meldingen.push(t("varianten.geenDoel", { variant: v.naam, doel: toon(doel) }));
      else if (!uit.afgebroken) meldingen.push(t("varianten.geenCombinatie", { variant: v.naam }));
      nieuw = zetZoektocht(nieuw, v.id, {
        methode: "genetisch",
        doel,
        grens: grensGetal,
        velden: genVelden.map((g) => g.veld),
        punten: uit.punten,
        ...(uit.optimum !== undefined ? { optimum: uit.optimum } : {}),
        generaties: uit.generaties,
        zaad: genetisch.zaad,
        ...(uit.afgebroken ? { afgebroken: true } : {}),
      });
      if (uit.afgebroken) {
        meldingen.push(t("varianten.ga.afgebroken", { variant: v.naam, berekeningen: uit.berekeningen }));
        break;
      }
    }
    setBezig(false);
    setStand(null);
    onKlaar(nieuw, meldingen);
  };

  const sluit = () => (bezig ? (afbreken.current = true) : onSluit());
  const standTekst = stand
    ? [
        t("varianten.ga.stand", { variant: stand.variant, generatie: stand.generatie, generaties: stand.generaties, berekeningen: stand.berekeningen, max: hoogstens }),
        stand.beste
          ? t("varianten.ga.standBeste", { doel: toon(doel), waarde: getalTekst(stand.beste.beoordeling.doel ?? NaN, taal, 2), uc: stand.beste.beoordeling.uc === null ? "—" : ucTekst(stand.beste.beoordeling.uc, taal) })
          : t("varianten.ga.standGeen"),
      ].join(" · ")
    : null;

  return (
    <Modal
      open
      onClose={sluit}
      title={t("varianten.optimaliseerTitel")}
      width={680}
      height="86vh"
      footer={
        <>
          <button className="oa-button oa-button--primary var-knop hoofd" disabled={!kan} onClick={() => void start()}>{t("varianten.zoeken")}</button>
          <button className="oa-button var-knop" onClick={sluit}>{t(bezig ? "varianten.ga.afbreken" : "varianten.annuleren")}</button>
        </>
      }
    >
      <div className="var-dialoog">
        {methodeKeuze}
        <p className="var-uitleg">{t("varianten.ga.uitleg")}</p>
        <label className="var-regel">
          <span>{t("varianten.doel")}</span>
          <select data-doel value={doel} disabled={bezig} onChange={(e) => setDoel(e.target.value)}>
            <option value="">{t("varianten.ga.kiesDoel")}</option>
            {uitkomsten.map((n) => <option key={n} value={n}>{t("varianten.doelLaagste", { naam: toon(n) })}</option>)}
          </select>
        </label>
        <table className="var-ga-velden">
          <thead>
            <tr>
              <th />
              <th>{t("varianten.ga.velden")}</th>
              <th>{t("varianten.van")}</th>
              <th>{t("varianten.tot")}</th>
              <th>{t("varianten.stap")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {velden.map((veld) => {
              const b = bereiken[veld.naam];
              const actief = aan.has(veld.naam);
              const n = aantalKandidaten(veld, b);
              const huidig = ex.waarden[veld.naam]?.trim() || veld.beginwaarde;
              return (
                <tr key={veld.naam} className={actief ? undefined : "var-ga-uit"}>
                  <td>
                    <input
                      type="checkbox"
                      data-ga-veld={veld.naam}
                      checked={actief}
                      disabled={bezig}
                      onChange={(e) => setAan((x) => {
                        const y = new Set(x);
                        if (e.target.checked) y.add(veld.naam);
                        else y.delete(veld.naam);
                        return y;
                      })}
                    />
                  </td>
                  <td className="var-ga-naam">{veld.toonNaam}{veld.label ? <em> {veld.label}</em> : null}</td>
                  {veld.soort === "keuze" ? (
                    <td colSpan={3}>
                      <div className="var-ga-keuzes">
                      {veld.keuzes.map((k) => (
                        <label key={k.value}>
                          <input
                            type="checkbox"
                            checked={b.keuzes?.includes(k.value) ?? false}
                            disabled={bezig || !actief}
                            onChange={(e) => {
                              const gekozen = new Set(b.keuzes ?? []);
                              if (e.target.checked) gekozen.add(k.value);
                              else gekozen.delete(k.value);
                              zetBereik({ ...b, keuzes: veld.keuzes.map((x) => x.value).filter((x) => gekozen.has(x)) });
                            }}
                          />
                          {k.text}
                        </label>
                      ))}
                      </div>
                    </td>
                  ) : (
                    <>
                      <td><input value={b.van} placeholder={huidig} disabled={bezig || !actief} onChange={(e) => zetBereik({ ...b, van: e.target.value })} /></td>
                      <td><input value={b.tot} placeholder={huidig} disabled={bezig || !actief} onChange={(e) => zetBereik({ ...b, tot: e.target.value })} /></td>
                      <td><input value={b.stap ?? ""} disabled={bezig || !actief} onChange={(e) => zetBereik({ ...b, stap: e.target.value })} /></td>
                    </>
                  )}
                  <td className="var-ga-aantal">
                    {veld.soort === "keuze" ? "" : veld.eenheid}{" "}
                    {actief && (n > MAX_GEN_WAARDEN ? t("varianten.ga.teVeel", { max: MAX_GEN_WAARDEN }) : t("varianten.ga.waarden", { count: n }))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="var-ga-instellingen">
          {(["populatie", "generaties", "mutatie", "kruising", "elite", "zaad", "maxBerekeningen"] as const).map((k) => (
            <label key={k} className="var-regel">
              <span>{t(`varianten.ga.${k}`)}</span>
              <input data-ga={k} value={inst[k]} disabled={bezig} onChange={(e) => zetInst(k, e.target.value)} />
            </label>
          ))}
          <label className="var-regel"><span>{t("varianten.grens")}</span><input value={grens} disabled={bezig} onChange={(e) => setGrens(e.target.value)} /></label>
          <label className="var-regel">
            <span>{t("varianten.voor")}</span>
            <select value={voor} onChange={(e) => setVoor(e.target.value)} disabled={bezig}>
              <option value="alle">{t("varianten.alleVarianten")}</option>
              {vs.lijst.map((v) => <option key={v.id} value={v.id}>{v.naam}</option>)}
            </select>
          </label>
        </div>
        <p className="var-uitleg">{t("varianten.ga.instellingenUitleg", { max: MAX_BEREKENINGEN })}</p>
        {HEEFT_FEM_BLOK.test(ex.source) && <p className="var-uitleg var-ga-let-op">{t("varianten.ga.fem")}</p>}
        {stand ? (
          <div className="var-ga-voortgang">
            <progress value={stand.berekeningen} max={Math.max(1, hoogstens)} />
            <p className="var-uitleg">{standTekst}</p>
          </div>
        ) : (
          <p className="var-uitleg">
            {!doel
              ? t("varianten.ga.kiesDoel")
              : !meezoekend
                ? t("varianten.ga.kiesVeld")
                : t("varianten.ga.ruimte", { ruimte: getalTekst(ruimte, taal, 0), max: hoogstens })}
          </p>
        )}
      </div>
    </Modal>
  );
}
