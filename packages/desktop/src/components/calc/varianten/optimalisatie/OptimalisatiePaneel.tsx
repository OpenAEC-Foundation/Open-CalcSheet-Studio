import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { moduleVan } from "../../invoer/vloerOpPalen";
import { useProjectStore, type Exemplaar } from "../../../../store/projectStore";
import { nieuweVariant, type Varianten } from "../../../../store/varianten";
import { rekenEenmalig, type VariantenUitkomst } from "../../../../rekenen/variantRekenen";
import {
  dimensies,
  leesModel,
  modelTekst,
  optimaliseer,
  score,
  type OptModel,
  type OptPunt,
  type OptStand,
  type OptUitkomst,
} from "../../../../rekenen/optimalisatie";
import type { VariantVeld } from "../velden";
import { getalTekst } from "../grafiek";
import ModelPaneel from "./ModelPaneel";
import Beeld from "./Beeld";
import { ParetoGrafiek, VerloopLijn, Zoekruimte } from "./Grafieken";
import { LETTERS, beginModel, decimalenVoor, toetsNamen, beginVelden } from "./modelHulp";
import "./Optimalisatie.css";

interface Props {
  ex: Exemplaar;
  vs: Varianten | undefined;
  velden: VariantVeld[];
  uitkomsten: VariantenUitkomst;
  toon: (naam: string) => string;
  zet: (vs: Varianten | undefined) => void;
}

/** Het model van het blad: de bewaarde tekst, of een eerste voorstel uit het blad. */
function modelVan(vs: Varianten | undefined, velden: VariantVeld[], ex: Exemplaar, uitkomsten: string[]): OptModel {
  if (vs?.optimalisatie) return leesModel(vs.optimalisatie).model;
  return beginModel(velden, ex.waarden, uitkomsten, beginVelden(moduleVan(ex), vs?.velden ?? []));
}

/**
 * Optimalisatie in de tab Varianten: links het model (doelen, ontwerpvariabelen,
 * randvoorwaarden, zoekstrategieën), rechts de beste combinatie met het beeld van het
 * blad en zijn toetsen, de vergelijking van vastgezette varianten, het zoekverloop per
 * strategie, de zoekruimte en het Pareto-front. Elke combinatie rekent het blad echt door,
 * zonder het blad te wijzigen; pas *Overnemen in blad* zet de invoer, na bevestiging.
 */
export default function OptimalisatiePaneel({ ex, vs, velden, uitkomsten, toon, zet }: Props) {
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  const zetWaarden = useProjectStore((s) => s.zetWaarden);
  const getallenBlad = uitkomsten.blad.uitkomst?.getallen ?? {};
  const uitkomstNamen = useMemo(() => Object.keys(getallenBlad), [getallenBlad]);
  const [model, setModel] = useState<OptModel>(() => modelVan(vs, velden, ex, uitkomstNamen));
  // Het eerste voorstel komt pas als het blad is doorgerekend (de uitkomsten zijn er dan).
  const voorgesteld = useRef(!!vs?.optimalisatie);
  useEffect(() => {
    if (voorgesteld.current || !uitkomstNamen.length) return;
    voorgesteld.current = true;
    setModel(beginModel(velden, ex.waarden, uitkomstNamen, beginVelden(moduleVan(ex), vs?.velden ?? [])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uitkomstNamen]);

  const bewaar = (m: OptModel) => {
    setModel(m);
    voorgesteld.current = true;
    const tekst = modelTekst(m);
    if (tekst === vs?.optimalisatie) return;
    zet(vs ? { ...vs, optimalisatie: tekst } : { velden: [], uitkomsten: [], lijst: [], optimalisatie: tekst });
  };

  const [uitkomst, setUitkomst] = useState<OptUitkomst | null>(null);
  const [stand, setStand] = useState<OptStand | null>(null);
  const [gekozen, setGekozen] = useState<number | undefined>();
  const [vast, setVast] = useState<number[]>([]);
  const [verloopOpen, setVerloopOpen] = useState(false);
  const [overnemen, setOvernemen] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);
  const afbreken = useRef(false);
  const verloopRef = useRef<HTMLDivElement>(null);
  const paretoRef = useRef<HTMLDivElement>(null);
  const dims = useMemo(() => dimensies(model, velden), [model, velden]);
  const bezig = stand !== null;

  const start = async () => {
    afbreken.current = false;
    setMelding(null);
    setStand({ strategie: 0, blok: 0, berekeningen: 0, beste: null });
    const gebruikt = model;
    const u = await optimaliseer(
      gebruikt,
      velden,
      async (combo) => {
        const r = await rekenEenmalig(ex.id, { ...ex.waarden, ...combo });
        return r ? { resultaat: r.resultaat, getallen: r.getallen, ...(r.fout ? { fout: r.fout } : {}) } : null;
      },
      { afbreken: () => afbreken.current, voortgang: setStand, start: ex.waarden, tegelijk: 4 },
    );
    setStand(null);
    setUitkomst(u);
    setGekozen(u.beste);
    setVast([...new Set([u.beste, ...u.uitersten].filter((i): i is number => i !== undefined))].slice(0, 4));
    if (u.beste === undefined) setMelding(t("optimalisatie.geenGeldig"));
  };

  const veldVan = (naam: string) => velden.find((v) => v.naam === naam);
  const label = (naam: string) => {
    const v = veldVan(naam);
    return v ? (v.label || v.toonNaam) : toon(naam);
  };
  const waardeTekst = (veld: string, w: string) => {
    const v = veldVan(veld);
    if (v?.soort === "keuze") return v.keuzes.find((k) => k.value === w)?.text ?? w;
    const x = Number(w.replace(",", "."));
    return Number.isFinite(x) ? getalTekst(x, taal, Number.isInteger(x) ? 0 : Math.min(3, (String(x).split(".")[1] ?? "").length)) : w;
  };
  /** Een combinatie in één regel: "Profiel 71×221 · h.o.h. 500". */
  const comboTekst = (waarden: Record<string, string>) =>
    model.variabelen.map((v) => `${label(v.veld)} ${waardeTekst(v.veld, waarden[v.veld] ?? "")}${veldVan(v.veld)?.eenheid ? ` ${veldVan(v.veld)!.eenheid}` : ""}`).join(" · ");
  const getal = (x: number | undefined) => (x === undefined || !Number.isFinite(x) ? "–" : getalTekst(x, taal, decimalenVoor(x)));

  const punt: OptPunt | undefined = uitkomst && gekozen !== undefined ? uitkomst.punten[gekozen] : undefined;
  const hoofddoel = model.doelen[0];
  const toetsen = punt ? toetsNamen(punt.getallen) : toetsNamen(getallenBlad);
  const strategieVan = (i: number) => uitkomst?.strategieen.findIndex((s) => s.bezocht.includes(i)) ?? -1;
  const bewezen = uitkomst?.strategieen.some((s) => s.bewezen) ?? false;

  /** Varianten toevoegen aan de tabel: elk vastgezet punt een variant met de waarden van de variabelen. */
  const alsVarianten = (lijst: number[]) => {
    if (!uitkomst) return;
    const namen = model.variabelen.map((v) => v.veld);
    let basis: Varianten = vs ?? { velden: [], uitkomsten: [], lijst: [] };
    basis = { ...basis, velden: [...basis.velden, ...namen.filter((n) => !basis.velden.includes(n))], optimalisatie: modelTekst(model) };
    const doelen = model.doelen.map((d) => d.uitkomst).filter((n) => !basis.uitkomsten.includes(n));
    basis = { ...basis, uitkomsten: [...basis.uitkomsten, ...doelen] };
    const nieuw = [...basis.lijst];
    for (const i of lijst) {
      const v = nieuweVariant(nieuw, uitkomst.punten[i].waarden);
      nieuw.push({ ...v, gezocht: Object.keys(uitkomst.punten[i].waarden) });
    }
    zet({ ...basis, lijst: nieuw });
    setMelding(t("optimalisatie.toegevoegd", { count: lijst.length }));
  };

  return (
    <div className="opt-paneel">
      <div className="opt-kop">
        <div>
          <h2>{t("optimalisatie.titel", { blad: ex.naam })}</h2>
          <p>{t("optimalisatie.ondertitel")}</p>
        </div>
        <button className="oa-button opt-knop" onClick={() => bewaar(beginModel(velden, ex.waarden, uitkomstNamen, beginVelden(moduleVan(ex), vs?.velden ?? [])))}>↺ {t("optimalisatie.herstellen")}</button>
      </div>

      <div className="opt-raster">
        <ModelPaneel
          model={model}
          zet={bewaar}
          velden={velden}
          waarden={ex.waarden}
          uitkomsten={uitkomstNamen}
          toon={toon}
          bezig={bezig}
          onStart={() => void start()}
          onAfbreken={() => { afbreken.current = true; }}
          onVerloop={() => {
            setVerloopOpen(true);
            setTimeout(() => verloopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
          }}
        />

        <div className="opt-hoofd">
          {bezig && (
            <div className="opt-zoekt" role="status" aria-live="polite">
              <div className="opt-zoekt-kop">
                <span className="opt-draaier" aria-hidden />
                <b>{t("optimalisatie.rekent", { strategie: LETTERS[stand!.strategie], aantal: getalTekst(stand!.berekeningen, taal, 0) })}</b>
                {stand!.soort && <span className="opt-zoekt-blok">{t(`optimalisatie.blok.${stand!.soort}`)}</span>}
                <span className="opt-zoekt-tel">
                  {stand!.soort === "rooster" && stand!.ruimte
                    ? t("optimalisatie.zoektVan", { klaar: getalTekst(stand!.berekeningen, taal, 0), totaal: getalTekst(stand!.ruimte, taal, 0) })
                    : t("optimalisatie.zoektGeldig", { aantal: getalTekst(stand!.geldig ?? 0, taal, 0) })}
                </span>
              </div>
              {stand!.soort === "rooster" && !!stand!.ruimte && (
                <div className="opt-zoekt-balk" aria-hidden><i style={{ width: `${Math.min(100, (100 * stand!.berekeningen) / stand!.ruimte)}%` }} /></div>
              )}
              <dl className="opt-zoekt-regels">
                {stand!.nu && (<><dt>{t("optimalisatie.zoektNu")}</dt><dd>{comboTekst(stand!.nu)}</dd></>)}
                {stand!.laatste && (
                  <>
                    <dt>{t("optimalisatie.zoektLaatste")}</dt>
                    <dd>
                      {comboTekst(stand!.laatste.waarden)}
                      {" → "}
                      <span className={stand!.laatste.geldig ? "opt-goed" : "opt-fout"}>
                        {stand!.laatste.geldig ? t("optimalisatie.voldoet") : t("optimalisatie.voldoetNiet")}
                      </span>
                      {hoofddoel && Number.isFinite(stand!.laatste.getallen[hoofddoel.uitkomst]) && ` · ${toon(hoofddoel.uitkomst)} ${getal(stand!.laatste.getallen[hoofddoel.uitkomst])}`}
                      {stand!.laatste.uc !== null && ` · UC ${getalTekst(stand!.laatste.uc, taal, 2)}`}
                    </dd>
                  </>
                )}
                <dt>{t("optimalisatie.zoektBeste")}</dt>
                <dd>
                  {stand!.beste !== null && stand!.bestePunt
                    ? <b>{`${toon(hoofddoel?.uitkomst ?? "")} ${getal(stand!.beste)} · ${comboTekst(stand!.bestePunt.waarden)}`}</b>
                    : t("optimalisatie.zoektNogGeen")}
                </dd>
              </dl>
            </div>
          )}
          {melding && <div className="opt-melding">{melding}</div>}

          {/* De beste (of gekozen) combinatie */}
          <section className="opt-kaart opt-uitslag">
            <div className="opt-kerncijfers">
              {hoofddoel && (
                <div className="opt-kerncijfer hoofd">
                  <small>{toon(hoofddoel.uitkomst)}</small>
                  <b>{punt ? getal(punt.getallen[hoofddoel.uitkomst]) : getal(getallenBlad[hoofddoel.uitkomst])}</b>
                </div>
              )}
              {model.variabelen.slice(0, 3).map((v) => (
                <div key={v.veld} className="opt-kerncijfer">
                  <small>{label(v.veld)}</small>
                  <b>{waardeTekst(v.veld, punt?.waarden[v.veld] ?? ex.waarden[v.veld] ?? veldVan(v.veld)?.beginwaarde ?? "")}<em>{veldVan(v.veld)?.eenheid}</em></b>
                </div>
              ))}
            </div>
            <div className="opt-band">
              {punt
                ? model.variabelen.slice(3).map((v) => `${label(v.veld)} ${waardeTekst(v.veld, punt.waarden[v.veld])}`).join(" · ") || t(punt.geldig ? "optimalisatie.voldoet" : "optimalisatie.voldoetNiet")
                : t("optimalisatie.bladNu")}
            </div>
            <div className="opt-uitslag-midden">
              <div className="opt-beeld">
                {punt && gekozen === uitkomst?.beste && (
                  <span className="opt-label-goed">✓ {t(bewezen ? "optimalisatie.bewezenOptimum" : "optimalisatie.besteGevonden")}</span>
                )}
                <Beeld ex={ex} waarden={punt?.waarden} />
              </div>
              <div className="opt-toetsen">
                <div className="opt-rij">
                  <h4>{t("optimalisatie.toetsen")}</h4>
                  {(() => {
                    const g = punt ? punt.getallen : getallenBlad;
                    const ok = toetsen.filter((n) => g[n] <= model.grens).length;
                    return <span className={`opt-label-${ok === toetsen.length ? "goed" : "fout"}`}>{t("optimalisatie.geldigAantal", { ok, totaal: toetsen.length })}</span>;
                  })()}
                </div>
                {toetsen.length === 0 && <p className="opt-uitleg">{t("optimalisatie.geenToetsen")}</p>}
                {toetsen.map((n) => {
                  const x = (punt ? punt.getallen : getallenBlad)[n];
                  const c = model.voorwaarden.find((v) => v.uitkomst === n && !v.uit);
                  const grens = c?.grens ?? model.grens;
                  const goed = Number.isFinite(x) && x <= grens;
                  return (
                    <div key={n} className={`opt-toets${goed ? "" : " fout"}`}>
                      <div className="opt-rij">
                        <span>{goed ? "✓" : "✗"} {toon(n)}</span>
                        <span className="opt-toets-getal"><b>{getal(x)}</b> / {getalTekst(grens, taal, 2)}</span>
                      </div>
                      <div className="opt-balk"><i style={{ width: `${Math.min(100, Math.max(0, (x / grens) * 100))}%` }} /></div>
                    </div>
                  );
                })}
                {punt && (
                  <div className="opt-acties">
                    <button className="oa-button opt-knop" onClick={() => alsVarianten([gekozen!])}>＋ {t("optimalisatie.alsVariant")}</button>
                    <button className="oa-button oa-button--primary opt-knop hoofd" disabled={!punt.geldig} onClick={() => setOvernemen(true)}>{t("optimalisatie.overnemen")}</button>
                  </div>
                )}
              </div>
            </div>
            {overnemen && punt && (
              <div className="opt-bevestig" role="alertdialog">
                <p>{t("optimalisatie.overnemenVraag")}</p>
                <ul>
                  {model.variabelen.map((v) => (
                    <li key={v.veld}>{label(v.veld)}: {waardeTekst(v.veld, ex.waarden[v.veld] ?? veldVan(v.veld)?.beginwaarde ?? "")} → <b>{waardeTekst(v.veld, punt.waarden[v.veld])}</b></li>
                  ))}
                </ul>
                <div className="opt-acties">
                  <button className="oa-button opt-knop" onClick={() => setOvernemen(false)}>{t("optimalisatie.annuleren")}</button>
                  <button className="oa-button oa-button--primary opt-knop hoofd" onClick={() => {
                    zetWaarden(ex.id, { ...ex.waarden, ...punt.waarden });
                    setOvernemen(false);
                    setMelding(t("optimalisatie.overgenomen"));
                  }}>{t("optimalisatie.overnemen")}</button>
                </div>
              </div>
            )}
          </section>

          {!uitkomst && !bezig && (
            <section className="opt-kaart opt-leeg">
              <h3>{t("optimalisatie.leegTitel")}</h3>
              <p>{t("optimalisatie.leegUitleg")}</p>
            </section>
          )}

          {uitkomst && (
            <>
              {/* Vastgezette varianten naast elkaar */}
              <section className="opt-kaart">
                <div className="opt-kaart-kop">
                  <h3>{t("optimalisatie.ontwerpvarianten")} <span className="opt-teller">{vast.length}</span></h3>
                  <button className="oa-button opt-knop" onClick={() => setVast([...new Set([...vast, ...uitkomst.uitersten.filter((i): i is number => i !== undefined)])])}>{t("optimalisatie.uitersten")}</button>
                  <button className="oa-button opt-knop" disabled={gekozen === undefined || vast.includes(gekozen)} onClick={() => gekozen !== undefined && setVast([...vast, gekozen])}>{t("optimalisatie.vastzetten")}</button>
                </div>
                {vast.length > 0 && (
                  <div className="opt-tabel-wikkel">
                    <table className="opt-tabel">
                      <thead>
                        <tr>
                          <th>{t("optimalisatie.ontwerp")}</th>
                          {vast.map((i, k) => (
                            <th key={i} className={i === gekozen ? "gekozen" : ""}>
                              <button className="opt-link" onClick={() => setGekozen(i)}>{t("optimalisatie.variantNr", { nr: k + 1 })}</button>
                              <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.losmaken")} onClick={() => setVast(vast.filter((x) => x !== i))}>×</button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {model.variabelen.map((v) => (
                          <tr key={v.veld}>
                            <th>{label(v.veld)} <em>{veldVan(v.veld)?.eenheid}</em></th>
                            {vast.map((i) => <td key={i}>{waardeTekst(v.veld, uitkomst.punten[i].waarden[v.veld])}</td>)}
                          </tr>
                        ))}
                        {model.doelen.map((d) => {
                          const beste = Math.min(...vast.map((i) => score(uitkomst.punten[i], d)));
                          return (
                            <tr key={d.uitkomst} className="opt-doelrij">
                              <th>{toon(d.uitkomst)}</th>
                              {vast.map((i, k) => {
                                const x = uitkomst.punten[i].getallen[d.uitkomst];
                                const eerste = uitkomst.punten[vast[0]].getallen[d.uitkomst];
                                return (
                                  <td key={i} className={score(uitkomst.punten[i], d) === beste ? "beste" : ""}>
                                    {getal(x)}
                                    {k > 0 && Number.isFinite(x - eerste) && <small>{` ${x - eerste >= 0 ? "+" : ""}${getalTekst(x - eerste, taal, decimalenVoor(x))}`}</small>}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                        {toetsNamen(uitkomst.punten[vast[0]].getallen).map((n) => (
                          <tr key={n}>
                            <th>{toon(n)} <em>≤ {getalTekst(model.voorwaarden.find((c) => c.uitkomst === n)?.grens ?? model.grens, taal, 2)}</em></th>
                            {vast.map((i) => <td key={i}>{getal(uitkomst.punten[i].getallen[n])}</td>)}
                          </tr>
                        ))}
                        <tr>
                          <th>{t("optimalisatie.toetsen")}</th>
                          {vast.map((i) => (
                            <td key={i} className={uitkomst.punten[i].geldig ? "goed" : "fout"}>{t(uitkomst.punten[i].geldig ? "optimalisatie.voldoet" : "optimalisatie.voldoetNiet")}</td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="opt-kaart-voet">
                  <span className="opt-uitleg">{t("optimalisatie.vergelijkUitleg")}</span>
                  {vast.length > 0 && <button className="oa-button opt-knop" onClick={() => alsVarianten(vast)}>＋ {t("optimalisatie.allesAlsVariant")}</button>}
                </div>
              </section>

              {/* Zoekverloop per strategie */}
              <section className="opt-kaart" ref={verloopRef}>
                <div className="opt-kaart-kop">
                  <h3>{t("optimalisatie.zoekverloop")} <small>{t(uitkomst.afgebroken ? "optimalisatie.afgebroken" : "optimalisatie.afgerond")}</small></h3>
                  <button className="oa-button opt-knop" onClick={() => setVerloopOpen(!verloopOpen)}>{t(verloopOpen ? "optimalisatie.stappenDicht" : "optimalisatie.stappenOpen")}</button>
                </div>
                {uitkomst.strategieen.map((s, si) => (
                  <div key={si} className="opt-verloop-rij">
                    <span className={`opt-letter l${si % 4}`}>{LETTERS[si]}</span>
                    <ol className="opt-stappen">
                      {s.blokken.map((b, bi) => (
                        <li key={bi}>
                          <span className="opt-stap-nr">{bi + 1}</span>
                          {t(`optimalisatie.blok.${b.soort}`)}
                          {verloopOpen && (
                            <small>
                              {b.melding ? t(`optimalisatie.blokMelding.${b.melding}`) : t("optimalisatie.blokTelling", { evaluaties: b.evaluaties, nieuw: b.nieuw })}
                              {b.beste !== null && ` · ${getal(b.beste)}`}
                            </small>
                          )}
                        </li>
                      ))}
                    </ol>
                    <VerloopLijn verloop={s.verloop} />
                  </div>
                ))}
                <p className="opt-uitleg">
                  {t("optimalisatie.verloopSamenvatting", {
                    berekeningen: getalTekst(uitkomst.berekeningen, taal, 0),
                    ruimte: getalTekst(uitkomst.ruimte, taal, 0),
                  })}
                </p>
                <div className="opt-strategie-uitslagen">
                  {uitkomst.strategieen.map((s, si) => (
                    <button key={si} className={`opt-strategie-uitslag l${si % 4}${s.beste === uitkomst.beste && s.beste !== undefined ? " beste" : ""}`} disabled={s.beste === undefined} onClick={() => s.beste !== undefined && setGekozen(s.beste)}>
                      <b>{LETTERS[si]} · {s.beste !== undefined && hoofddoel ? getal(uitkomst.punten[s.beste].getallen[hoofddoel.uitkomst]) : t("optimalisatie.niets")}</b>
                      <small>{t(s.bewezen ? "optimalisatie.puntenBewezen" : "optimalisatie.puntenGezocht", { count: s.bezocht.length })}</small>
                    </button>
                  ))}
                </div>
              </section>

              <div className="opt-twee">
                <section className="opt-kaart">
                  <div className="opt-kaart-kop"><h3>{t("optimalisatie.zoekruimte")}</h3></div>
                  <Zoekruimte uitkomst={uitkomst} model={model} dims={dims} gekozen={gekozen} kies={setGekozen} label={label} toon={toon} waardeTekst={waardeTekst} />
                  <p className="opt-uitleg">{t("optimalisatie.ruimteUitleg")}</p>
                </section>
                <section className="opt-kaart">
                  <div className="opt-kaart-kop"><h3>{t("optimalisatie.berekening")}</h3></div>
                  <dl className="opt-berekening">
                    <dt>{t("optimalisatie.evaluaties")}</dt><dd>{getalTekst(uitkomst.berekeningen, taal, 0)} / {getalTekst(uitkomst.ruimte, taal, 0)}</dd>
                    <dt>{t("optimalisatie.geldige")}</dt><dd>{getalTekst(uitkomst.punten.filter((p) => p.geldig).length, taal, 0)}</dd>
                    <dt>{t("optimalisatie.status")}</dt><dd>{t(uitkomst.beste === undefined ? "optimalisatie.geenOplossing" : bewezen ? "optimalisatie.bewezenOptimum" : "optimalisatie.besteGevonden")}</dd>
                    {punt && strategieVan(gekozen!) >= 0 && <><dt>{t("optimalisatie.gevondenDoor")}</dt><dd>{LETTERS[strategieVan(gekozen!)]}</dd></>}
                  </dl>
                  <p className="opt-uitleg">{t("optimalisatie.statusUitleg")}</p>
                </section>
              </div>

              <section className="opt-kaart" ref={paretoRef}>
                <div className="opt-kaart-kop">
                  <h3>{t("optimalisatie.pareto")}</h3>
                  {model.doelen.length > 1 && <span className="opt-label-goed">{t("optimalisatie.paretoAantal", { count: uitkomst.pareto.length })}</span>}
                </div>
                <div className="opt-pareto">
                  <ParetoGrafiek uitkomst={uitkomst} model={model} dims={dims} gekozen={gekozen} kies={setGekozen} label={label} toon={toon} waardeTekst={waardeTekst} />
                  {model.doelen.length > 1 && uitkomst.pareto.length > 0 && (
                    <div className="opt-pareto-lijst">
                      <table className="opt-tabel">
                        <thead>
                          <tr>{model.doelen.map((d) => <th key={d.uitkomst}>{toon(d.uitkomst)} {d.richting === "min" ? "↓" : "↑"}</th>)}</tr>
                        </thead>
                        <tbody>
                          {uitkomst.pareto.map((i) => (
                            <tr key={i} className={i === gekozen ? "gekozen" : ""} onClick={() => setGekozen(i)}>
                              {model.doelen.map((d) => <td key={d.uitkomst}>{getal(uitkomst.punten[i].getallen[d.uitkomst])}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <p className="opt-uitleg">{t("optimalisatie.paretoUitleg")}</p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
