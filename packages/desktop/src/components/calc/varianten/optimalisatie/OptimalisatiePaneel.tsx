import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { moduleVan } from "../../invoer/vloerOpPalen";
import { useProjectStore, type Exemplaar } from "../../../../store/projectStore";
import { nieuweVariant, type Varianten } from "../../../../store/varianten";
import { MAX_ZWAAR } from "../../../../rekenen/femStudio";
import { MAX_WORKERS, breekRekenenAf, rekenEenmalig, type VariantenUitkomst } from "../../../../rekenen/variantRekenen";
import {
  dimensies,
  koppelingen,
  leesModel,
  modelTekst,
  optimaliseer,
  ruimteVan,
  voegSamen,
  score,
  type Beoordeeld,
  type OptModel,
  type OptPunt,
  type OptStand,
  type OptUitkomst,
} from "../../../../rekenen/optimalisatie";
import { lichteInvoer, narekenen, narekenVolgorde, type NarekenStand } from "../../../../rekenen/narekenen";
import type { VariantVeld } from "../velden";
import { getalTekst } from "../grafiek";
import ModelPaneel from "./ModelPaneel";
import Beeld from "./Beeld";
import Zoekbeeld from "./Zoekbeeld";
import Ontwerpen from "./Ontwerpen";
import { ParetoGrafiek, VerloopLijn } from "./Grafieken";
import { LETTERS, afgeleidVan, alleDimensies, beginModel, controleVan, decimalenVoor, doelenVan, metKostenErna, metToetsen, perKeuzeVan, toetsNamen, beginVelden, variabelenPer } from "./modelHulp";
import { Samenloop } from "./reeksen";
import Teken from "./Teken";
import "./Optimalisatie.css";

interface Props {
  ex: Exemplaar;
  vs: Varianten | undefined;
  velden: VariantVeld[];
  uitkomsten: VariantenUitkomst;
  toon: (naam: string) => string;
  zet: (vs: Varianten | undefined) => void;
}

/** Een kaart die in- en uitklapt. */
function Klapkaart({ titel, knoppen, begin = true, children }: { titel: ReactNode; knoppen?: ReactNode; begin?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(begin);
  return (
    <section className={`opt-kaart opt-klap${open ? " open" : ""}`}>
      <div className="opt-kaart-kop">
        <button className="opt-klapknop" aria-expanded={open} onClick={() => setOpen(!open)}><h3>{titel}</h3><Teken naam="open" /></button>
        {open && knoppen}
      </div>
      {open && children}
    </section>
  );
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
export default function OptimalisatiePaneel({ ex, vs, velden, uitkomsten, toon: toonNaam, zet }: Props) {
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  /** Een toets van een bekende module in gewone woorden, anders de naam uit het blad. */
  const toon = (naam: string) => t(`optimalisatie.toets.${module}.${naam}`, { defaultValue: toonNaam(naam) });
  const zetWaarden = useProjectStore((s) => s.zetWaarden);
  const module = moduleVan(ex);
  const getallenBlad = useMemo(() => {
    const u = uitkomsten.blad.uitkomst;
    return u ? metToetsen(module, u.getallen, u.ucs) : {};
  }, [uitkomsten.blad.uitkomst, module]);
  const uitkomstNamen = useMemo(() => Object.keys(getallenBlad), [getallenBlad]);
  const [opgegeven, setModel] = useState<OptModel>(() => modelVan(vs, velden, ex, uitkomstNamen));
  const model = useMemo(() => metKostenErna(opgegeven, uitkomstNamen), [opgegeven, uitkomstNamen]);
  // Het eerste voorstel komt pas als het blad is doorgerekend (de uitkomsten zijn er dan).
  const voorgesteld = useRef(!!vs?.optimalisatie);
  useEffect(() => {
    if (voorgesteld.current || !uitkomstNamen.length) return;
    const m = beginModel(velden, ex.waarden, uitkomstNamen, beginVelden(module, vs?.velden ?? []));
    // Zolang het rekenmodel nog loopt, is er geen begroting en dus geen doel: dan volgt het voorstel de volgende uitkomst.
    voorgesteld.current = m.doelen.length > 0;
    setModel(m);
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
  const [sinds, setSinds] = useState<number | null>(null);
  const [duur, setDuur] = useState<number | null>(null);
  const [zoektNaam, setZoektNaam] = useState("");
  const [overnemen, setOvernemen] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);
  const [nareken, setNareken] = useState<NarekenStand | null>(null);
  const afbreken = useRef(false);
  const verloopRef = useRef<HTMLDivElement>(null);
  const dims = useMemo(() => dimensies(model, velden), [model, velden]);
  const bezig = stand !== null || nareken !== null;
  /** De zwaardere controle; niet als het model haar zelf als variabele heeft. */
  const controleBlad = controleVan(module);
  const controle = controleBlad && !model.variabelen.some((v) => v.veld === controleBlad.veld) ? controleBlad : undefined;
  const per = perKeuzeVan(module);
  /** De keuze die *Optimaliseren* per waarde apart zoekt: alleen met de automatische strategie en meer dan één waarde. */
  const perVeld = per && model.strategieen.length === 1 && model.strategieen[0].automatisch && (dims.find((d) => d.veld === per.veld)?.waarden.length ?? 0) > 1 ? per.veld : undefined;
  /** De assen van de beelden: met het kleinere raster dat een lichte paal krijgt erbij. */
  const [toonDims, ruimte] = useMemo(() => {
    const waarden = perVeld ? dims.find((d) => d.veld === perVeld)!.waarden : [];
    if (!perVeld) return [dims, ruimteVan(dims)] as const;
    const delen = waarden.map((w) => dimensies({ ...model, variabelen: variabelenPer(model, per, perVeld, w) }, velden));
    return [alleDimensies(dims, delen), delen.reduce((s, d) => s + ruimteVan(d), 0)] as const;
  }, [dims, model, velden, per, perVeld]);
  const [zoektW, setZoektW] = useState<string[]>([]);

  const beoordeel = async (combo: Record<string, string>, stop?: (o: Record<string, number>) => boolean): Promise<Beoordeeld | null> => {
    const r = await rekenEenmalig(ex.id, { ...lichteInvoer(ex.waarden, controle), ...combo }, stop);
    return r ? { resultaat: r.resultaat, getallen: metToetsen(module, r.getallen, r.ucs), ondergrenzen: r.ondergrenzen, ...(r.afgevallen ? { afgevallen: true } : {}), ...(r.fout ? { fout: r.fout } : {}) } : null;
  };
  const zoek = (gebruikt: OptModel, begin: Record<string, string>, voortgang: (s: OptStand) => void = setStand, tegelijk = 4) => optimaliseer(
    gebruikt,
    velden,
    beoordeel,
    { afbreken: () => afbreken.current, voortgang, start: begin, tegelijk },
  );
  const naarZoekbeeld = () => setTimeout(() => verloopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  const metKlok = async (werk: () => Promise<OptUitkomst>) => {
    afbreken.current = false;
    setMelding(null);
    setStand({ strategie: 0, blok: 0, berekeningen: 0, beste: null });
    const t0 = Date.now();
    setSinds(t0);
    naarZoekbeeld();
    let u = await werk();
    setStand(null);
    setZoektNaam("");
    setZoektW([]);
    setSinds(null);
    setDuur(Date.now() - t0);
    setUitkomst(u);
    setGekozen(u.beste);
    if (controle && u.beste !== undefined && !afbreken.current) {
      u = await narekenen(u, model, controle, beoordeel, { afbreken: () => afbreken.current, voortgang: setNareken, tegelijk: MAX_ZWAAR, stop: breekRekenenAf });
      setNareken(null);
      setUitkomst(u);
      setGekozen(u.beste);
    }
    setVast([...new Set([u.beste, ...(controle ? narekenVolgorde(u, model).slice(0, 1) : []), ...u.uitersten].filter((i): i is number => i !== undefined))].slice(0, 4));
    if (u.beste === undefined) setMelding(t("optimalisatie.geenGeldig"));
  };
  const start = () => (perVeld ? startPer(perVeld, null) : metKlok(() => zoek(model, ex.waarden)));
  /**
   * Elke keuze van één variabele apart, een paar tegelijk: zo heeft elk paaltype zijn eigen
   * beste ontwerp. Wat de andere keuzes kosten, telt dan niet: niets valt af tegen een ander paaltype.
   */
  const startPer = (veld: string, verder: OptUitkomst | null) => metKlok(async () => {
    if (!verder) {
      setUitkomst(null);
      setGekozen(undefined);
      setVast([]);
    }
    const waarden = dims.find((d) => d.veld === veld)?.waarden ?? [];
    const begin = { ...ex.waarden, ...(verder?.beste !== undefined ? verder.punten[verder.beste].waarden : {}) };
    const gelaagd = dims.some((d) => d.binnen);
    const samen = new Samenloop(model.doelen[0], verder ?? undefined);
    const klaar = new Map<string, OptUitkomst>();
    const lopend = new Set<string>();
    /** Alles wat klaar is, in de volgorde van de keuzes. */
    const tel = () => waarden.flatMap((w) => klaar.get(w) ?? []).reduce<OptUitkomst | null>((u, d) => (u ? voegSamen(u, d, model.doelen) : d), verder);
    const wissel = () => {
      setZoektW([...lopend]);
      setZoektNaam([...lopend].map((w) => waardeTekst(veld, w)).join(", "));
    };
    const rij = [...waarden];
    const plek = async () => {
      for (let w = rij.shift(); w !== undefined && !afbreken.current; w = rij.shift()) {
        const nu = w;
        lopend.add(nu);
        wissel();
        const strategie = {
          naam: waardeTekst(veld, nu),
          blokken: gelaagd ? [{ soort: "gelaagd" as const, buiten: 10, binnen: 16, zaad: 1 }] : [{ soort: "patroon" as const, max: 60 }],
        };
        const deel = await zoek({ ...model, variabelen: variabelenPer(model, per, veld, nu), strategieen: [strategie] }, { ...begin, [veld]: nu }, (st) => {
          samen.neem(nu, st);
          setStand({ ...st, punten: samen.punten, stappen: samen.stappen });
        }, 2);
        lopend.delete(nu);
        klaar.set(nu, deel);
        wissel();
        // Elk deel dat klaar is staat meteen in de tabel en de grafieken.
        const u = tel();
        setUitkomst(u);
        setGekozen(u?.beste);
      }
    };
    await Promise.all(Array.from({ length: MAX_WORKERS }, plek));
    return tel() ?? zoek(model, ex.waarden);
  });

  const veldVan = (naam: string) => velden.find((v) => v.naam === naam);
  const label = (naam: string) => {
    const v = veldVan(naam);
    const s = v ? (v.label || v.toonNaam) : toon(naam);
    // Een omschrijving begint met een hoofdletter; een symbool zoals ø_o blijft zoals het is.
    return v?.label ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  };
  const waardeTekst = (veld: string, w: string) => {
    const v = veldVan(veld);
    // Zonder de uitleg tussen haakjes: "prefab betonpaal", niet "prefab betonpaal (vierkant)".
    if (v?.soort === "keuze") return (v.keuzes.find((k) => k.value === w)?.text ?? w).replace(/\s*\([^)]*\)\s*$/, "");
    const x = Number(w.replace(",", "."));
    return Number.isFinite(x) ? getalTekst(x, taal, Number.isInteger(x) ? 0 : Math.min(3, (String(x).split(".")[1] ?? "").length)) : w;
  };
  const getal = (x: number | undefined) => (x === undefined || !Number.isFinite(x) ? "–" : getalTekst(x, taal, decimalenVoor(x)));

  const eenheden = { ...uitkomsten.blad.uitkomst?.eenheden, ...Object.fromEntries(doelenVan(module).map((d) => [d.uitkomst, d.eenheid])) };
  const eenheidVeld = (veld: string) => veldVan(veld)?.eenheid ?? "";
  /** Een uitkomst met haar naam in gewone woorden: de begroting heet "Kosten", niet "K". */
  const doelNaam = (naam: string) => {
    const vast = doelenVan(module).find((d) => d.uitkomst === naam);
    return vast ? t(`optimalisatie.doelsoort.${vast.id}`) : gewoneNaam(naam);
  };
  const gewoneNaam = (naam: string) => (eenheden[naam]?.startsWith("€") ? t("optimalisatie.kosten") : toon(naam));
  /** "€ 171,40 /m²", of zonder getal de naam met de eenheid voor een as of kop: "Kosten (€/m²)". */
  const metEenheid = (naam: string, x: number | undefined) => {
    const e = eenheden[naam] ?? "";
    if (x === undefined) return `${doelNaam(naam)}${e ? ` (${e})` : ""}`;
    return e.startsWith("€") ? `€ ${getal(x)}${e.length > 1 ? ` ${e.slice(1)}` : ""}` : `${getal(x)}${e ? ` ${e}` : ""}`;
  };
  const punt: OptPunt | undefined = uitkomst && gekozen !== undefined ? uitkomst.punten[gekozen] : undefined;
  /** De getallen van het gekozen ontwerp, met de zwaardere controle als die liep; anders die van het blad. */
  const getallenNu = punt ? (punt.nagerekend && punt.nagerekend.voldoet !== null ? punt.nagerekend.getallen : punt.getallen) : getallenBlad;
  /** De invoer van een ontwerp voor het blad: is het nagerekend, dan met die controle aan. */
  const invoerVan = (p: OptPunt) => (controleBlad && p.nagerekend ? { ...p.waarden, [controleBlad.veld]: controleBlad.waarde } : p.waarden);
  /** Eén ontwerp narekenen, op verzoek. */
  const rekenNa = async (i: number) => {
    if (!uitkomst || !controle) return;
    afbreken.current = false;
    const een = await narekenen({ ...uitkomst, punten: uitkomst.punten.map((p, k) => (k === i ? p : { ...p, geldig: false, reden: null })) }, model, controle, beoordeel, { afbreken: () => afbreken.current, voortgang: setNareken });
    setNareken(null);
    const n = een.punten[i].nagerekend;
    if (n) setUitkomst({ ...uitkomst, punten: uitkomst.punten.map((p, k) => (k === i ? { ...p, nagerekend: n } : p)) });
  };
  /** Het goedkoopste ontwerp van het zoeken, en wat de controle daarvan zegt. */
  const eerste = controle && uitkomst ? narekenVolgorde(uitkomst, model)[0] : undefined;
  const gezakt = uitkomst ? uitkomst.punten.filter((p) => p.nagerekend?.voldoet === false).length : 0;
  const besteNa = uitkomst?.beste !== undefined ? uitkomst.punten[uitkomst.beste].nagerekend : undefined;
  const hoofddoel = model.doelen[0];
  const toetsen = toetsNamen(getallenNu).filter((n) => getallenNu[n] !== 0);
  /** Wat het blad er zelf bij koos, zoals de maat en het puntniveau van de paal. */
  const afgeleid = (g: Record<string, number>) => afgeleidVan(module).filter((a) => !hoofddoel || !a.namen.includes(hoofddoel.uitkomst)).flatMap(({ id, namen, eenheid }) => {
    const x = namen.map((n) => g[n]).find((v) => Number.isFinite(v) && v !== 0);
    return x === undefined ? [] : [{ id, naam: t(`optimalisatie.afgeleid.${id}`), tekst: getalTekst(x, taal, Number.isInteger(x) || Math.abs(x) >= 100 ? 0 : Math.abs(x) < 1 ? 3 : 1), eenheid }];
  });
  const co2 = afgeleid(getallenNu).find((x) => x.id === "co2");
  const vrij = model.variabelen.filter((v) => !v.gelijk);
  const meedoet = (waarden: Record<string, string> | undefined) => vrij.filter((v) => !waarden || waarden[v.veld] !== undefined);
  const gekoppeld = (veld: string) => koppelingen(model, dims).filter((k) => k.van === veld).map((k) => label(k.veld));
  const bewezen = uitkomst?.strategieen.some((s) => s.bewezen) ?? false;

  /** Varianten toevoegen aan de tabel: elk vastgezet punt een variant met de waarden van de variabelen. */
  const alsVarianten = (lijst: number[]) => {
    if (!uitkomst) return;
    const namen = [...model.variabelen.map((v) => v.veld), ...(controleBlad ? [controleBlad.veld] : [])].filter((n) => lijst.some((i) => invoerVan(uitkomst.punten[i])[n] !== undefined));
    let basis: Varianten = vs ?? { velden: [], uitkomsten: [], lijst: [] };
    basis = { ...basis, velden: [...basis.velden, ...namen.filter((n) => !basis.velden.includes(n))], optimalisatie: modelTekst(model) };
    const doelen = model.doelen.map((d) => d.uitkomst).filter((n) => !basis.uitkomsten.includes(n));
    basis = { ...basis, uitkomsten: [...basis.uitkomsten, ...doelen] };
    const nieuw = [...basis.lijst];
    for (const i of lijst) {
      const v = nieuweVariant(nieuw, invoerVan(uitkomst.punten[i]));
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
        <button className="oa-button opt-knop" onClick={() => bewaar(beginModel(velden, ex.waarden, uitkomstNamen, beginVelden(module, vs?.velden ?? [])))}><Teken naam="terug" /> {t("optimalisatie.herstellen")}</button>
      </div>

      <div className="opt-raster">
        <ModelPaneel
          model={opgegeven}
          module={module}
          eenheden={eenheden}
          doelNaam={doelNaam}
          zet={bewaar}
          velden={velden}
          waarden={ex.waarden}
          uitkomsten={uitkomstNamen}
          toon={toon}
          bezig={bezig}
          onStart={() => void start()}
          onAfbreken={() => { afbreken.current = true; }}
          onVerloop={naarZoekbeeld}
        />

        <div className="opt-hoofd">
          {/* Tijdens het zoeken staat het zoekbeeld boven, daarna onder de uitslag. */}
          <div ref={verloopRef} className="opt-anker" style={{ order: stand || !uitkomst ? 0 : 2 }}>
            <Zoekbeeld
              model={model} dims={toonDims} ruimte={ruimte} stand={stand} uitkomst={uitkomst} start={ex.waarden}
              naam={zoektNaam} sinds={sinds} duur={duur} gekozen={bezig ? undefined : gekozen} kies={bezig ? () => {} : setGekozen} onAfbreken={() => { afbreken.current = true; }}
              label={label} toon={toon} waardeTekst={waardeTekst} eenheidVeld={eenheidVeld} metEenheid={metEenheid}
            />
          </div>
          {melding && <div className="opt-melding">{melding}</div>}
          {nareken && (
            <div className="opt-bezig" role="status">
              <span className="opt-draaier" aria-hidden />
              <span className="opt-nareken-tekst"><b>{t("optimalisatie.nareken.bezig", { klaar: nareken.klaar, totaal: nareken.totaal, loopt: nareken.loopt })}</b> {t("optimalisatie.nareken.duur")}{nareken.gezakt > 0 ? ` · ${t("optimalisatie.nareken.gezakt", { count: nareken.gezakt })}` : ""}</span>
              <button className="oa-button opt-knop" onClick={() => { afbreken.current = true; if (nareken) breekRekenenAf(); }}><Teken naam="stop" /> {t("optimalisatie.afbreken")}</button>
            </div>
          )}
          {!bezig && uitkomst && hoofddoel && eerste !== undefined && uitkomst.beste !== undefined && (uitkomst.beste !== eerste || uitkomst.punten[eerste].nagerekend?.voldoet === false) && (
            <div className="opt-melding">
              <span className="opt-nareken-tekst">{besteNa?.voldoet
                ? t(uitkomst.punten[eerste].nagerekend?.voldoet === false ? "optimalisatie.nareken.gewisseld" : "optimalisatie.nareken.eersteOnbekend", { eerste: metEenheid(hoofddoel.uitkomst, uitkomst.punten[eerste].getallen[hoofddoel.uitkomst]), beste: metEenheid(hoofddoel.uitkomst, uitkomst.punten[uitkomst.beste].getallen[hoofddoel.uitkomst]) })
                : t("optimalisatie.nareken.geen", { count: gezakt })} {t("optimalisatie.nareken.streng")}</span>
              {gekozen !== eerste && <button className="oa-button opt-knop" onClick={() => setGekozen(eerste)}>{t("optimalisatie.nareken.toonEerste")}</button>}
            </div>
          )}

          {/* De beste (of gekozen) combinatie */}
          <section className="opt-kaart opt-uitslag">
            <div className="opt-kerncijfers">
              {hoofddoel && (
                <div className="opt-kerncijfer hoofd">
                  <small>{doelNaam(hoofddoel.uitkomst)}</small>
                  <b>{metEenheid(hoofddoel.uitkomst, getallenNu[hoofddoel.uitkomst] ?? NaN)}</b>
                </div>
              )}
              {co2 && (
                <div className="opt-kerncijfer">
                  <small>{co2.naam}</small>
                  <b>{co2.tekst}<em>{co2.eenheid}</em></b>
                </div>
              )}
              {meedoet(punt?.waarden).filter((v) => !dims.find((d) => d.veld === v.veld)?.binnen).slice(0, co2 ? 3 : 4).map((v) => (
                <div key={v.veld} className="opt-kerncijfer">
                  <small>{[label(v.veld), ...gekoppeld(v.veld)].join(" = ")}</small>
                  <b>{waardeTekst(v.veld, punt?.waarden[v.veld] ?? ex.waarden[v.veld] ?? veldVan(v.veld)?.beginwaarde ?? "")}<em>{eenheidVeld(v.veld)}</em></b>
                </div>
              ))}
            </div>
            <dl className="opt-band">
              {[
                ...afgeleid(getallenNu).filter((x) => x !== co2 && x.id !== "co2"),
                ...(punt ? meedoet(punt.waarden).filter((v) => dims.find((d) => d.veld === v.veld)?.binnen).map((v) => ({ id: v.veld, naam: label(v.veld), tekst: waardeTekst(v.veld, punt.waarden[v.veld]), eenheid: eenheidVeld(v.veld) })) : []),
              ].map((x) => <div key={x.id}><dt>{x.naam}</dt><dd>{x.tekst} <em>{x.eenheid}</em></dd></div>)}
              {!punt && <div><dt>{t("optimalisatie.bladNu")}</dt></div>}
            </dl>
            <div className="opt-uitslag-midden">
              <div className="opt-beeld">
                {punt && gekozen === uitkomst?.beste && (
                  <span className={punt.nagerekend?.voldoet === false ? "opt-label-fout" : "opt-label-goed"}>{punt.nagerekend?.voldoet !== false && <Teken naam="goed" />} {t(punt.nagerekend?.voldoet ? "optimalisatie.nareken.besteNagerekend" : punt.nagerekend?.voldoet === false ? "optimalisatie.nareken.alleenLineair" : bewezen ? "optimalisatie.bewezenOptimum" : "optimalisatie.besteGevonden")}</span>
                )}
                <Beeld ex={ex} waarden={punt?.waarden} />
              </div>
              <div className="opt-toetsen">
                <div className="opt-rij">
                  <h4>{t("optimalisatie.toetsen")}</h4>
                  {(() => {
                    const g = getallenNu;
                    const ok = toetsen.filter((n) => g[n] <= model.grens).length;
                    return <span className={`opt-label-${ok === toetsen.length ? "goed" : "fout"}`}>{t("optimalisatie.geldigAantal", { ok, totaal: toetsen.length })}</span>;
                  })()}
                </div>
                {toetsen.length === 0 && <p className="opt-uitleg">{t("optimalisatie.geenToetsen")}</p>}
                {toetsen.map((n) => {
                  const x = getallenNu[n];
                  const c = model.voorwaarden.find((v) => v.uitkomst === n && !v.uit);
                  const grens = c?.grens ?? model.grens;
                  const goed = Number.isFinite(x) && x <= grens;
                  return (
                    <div key={n} className={`opt-toets${goed ? "" : " fout"}`}>
                      <div className="opt-rij">
                        <span><Teken naam={goed ? "goed" : "fout"} /> {toon(n)}</span>
                        <span className="opt-toets-getal"><b>{getal(x)}</b> / {getalTekst(grens, taal, 2)}</span>
                      </div>
                      <div className="opt-balk"><i style={{ width: `${Math.min(100, Math.max(0, (x / grens) * 100))}%` }} /></div>
                    </div>
                  );
                })}
                {punt && controleBlad && (controle || punt.nagerekend) && (
                  <p className="opt-uitleg">{t(`optimalisatie.nareken.${punt.nagerekend ? (punt.nagerekend.voldoet ? "voldoet" : punt.nagerekend.voldoet === false ? "zakt" : "onbekend") : "nogNiet"}`)}</p>
                )}
                {punt && (
                  <div className="opt-acties">
                    {controle && punt.geldig && (punt.nagerekend?.voldoet ?? null) === null && <button className="oa-button opt-knop" disabled={bezig} onClick={() => void rekenNa(gekozen!)}><Teken naam="lus" /> {t("optimalisatie.nareken.knop")}</button>}
                    <button className="oa-button opt-knop" onClick={() => alsVarianten([gekozen!])}><Teken naam="plus" /> {t("optimalisatie.alsVariant")}</button>
                    <button className="oa-button oa-button--primary opt-knop hoofd" disabled={!punt.geldig} onClick={() => setOvernemen(true)}>{t("optimalisatie.overnemen")}</button>
                  </div>
                )}
              </div>
            </div>
            {overnemen && punt && (
              <div className="opt-bevestig" role="alertdialog">
                <p>{t("optimalisatie.overnemenVraag")}</p>
                <ul>
                  {meedoet(punt.waarden).map((v) => (
                    <li key={v.veld}>{label(v.veld)}: {waardeTekst(v.veld, ex.waarden[v.veld] ?? veldVan(v.veld)?.beginwaarde ?? "")} → <b>{waardeTekst(v.veld, punt.waarden[v.veld])}</b> {eenheidVeld(v.veld)}</li>
                  ))}
                  {controle && punt.nagerekend && <li>{t("optimalisatie.nareken.controle")}: <b>{t("optimalisatie.nareken.aan")}</b></li>}
                </ul>
                <div className="opt-acties">
                  <button className="oa-button opt-knop" onClick={() => setOvernemen(false)}>{t("optimalisatie.annuleren")}</button>
                  <button className="oa-button oa-button--primary opt-knop hoofd" onClick={() => {
                    zetWaarden(ex.id, { ...ex.waarden, ...invoerVan(punt) });
                    setOvernemen(false);
                    setMelding(t("optimalisatie.overgenomen"));
                  }}>{t("optimalisatie.overnemen")}</button>
                </div>
              </div>
            )}
          </section>

          {uitkomst && (
            <div className="opt-vervolg">
              <Ontwerpen
                uitkomst={uitkomst} module={module} live={stand?.punten && stand.stappen ? { punten: stand.punten, stappen: stand.stappen, w: zoektW } : undefined}
                model={model} dims={toonDims} bezig={bezig} gekozen={gekozen} kies={setGekozen} zoekPer={(v) => void startPer(v, uitkomst)}
                label={label} waardeTekst={waardeTekst} eenheidVeld={eenheidVeld} metEenheid={metEenheid} afgeleid={afgeleid} toon={toon}
              />

              {/* Vastgezette varianten naast elkaar */}
              <Klapkaart titel={<>{t("optimalisatie.ontwerpvarianten")} <span className="opt-teller">{vast.length}</span></>} knoppen={<>
                  <button className="oa-button opt-knop" onClick={() => setVast([...new Set([...vast, ...uitkomst.uitersten.filter((i): i is number => i !== undefined)])])}>{t("optimalisatie.uitersten")}</button>
                  <button className="oa-button opt-knop" disabled={gekozen === undefined || vast.includes(gekozen)} onClick={() => gekozen !== undefined && setVast([...vast, gekozen])}>{t("optimalisatie.vastzetten")}</button>
                </>}>
                {vast.length > 0 && (
                  <div className="opt-tabel-wikkel">
                    <table className="opt-tabel">
                      <thead>
                        <tr>
                          <th>{t("optimalisatie.ontwerp")}</th>
                          {vast.map((i, k) => (
                            <th key={i} className={i === gekozen ? "gekozen" : ""}>
                              <button className="opt-link" onClick={() => setGekozen(i)}>{t("optimalisatie.variantNr", { nr: k + 1 })}</button>
                              <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.losmaken")} onClick={() => setVast(vast.filter((x) => x !== i))}><Teken naam="weg" /></button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {vrij.map((v) => (
                          <tr key={v.veld}>
                            <th>{[label(v.veld), ...gekoppeld(v.veld)].join(" = ")} <em>{eenheidVeld(v.veld)}</em></th>
                            {vast.map((i) => <td key={i}>{uitkomst.punten[i].waarden[v.veld] !== undefined ? waardeTekst(v.veld, uitkomst.punten[i].waarden[v.veld]) : "–"}</td>)}
                          </tr>
                        ))}
                        {afgeleid(uitkomst.punten[vast[0]].getallen).map((a) => (
                          <tr key={a.id}>
                            <th>{a.naam} <em>{a.eenheid}</em></th>
                            {vast.map((i) => <td key={i}>{afgeleid(uitkomst.punten[i].getallen).find((x) => x.id === a.id)?.tekst ?? "–"}</td>)}
                          </tr>
                        ))}
                        {model.doelen.map((d) => {
                          const beste = Math.min(...vast.map((i) => score(uitkomst.punten[i], d)));
                          return (
                            <tr key={d.uitkomst} className="opt-doelrij">
                              <th>{doelNaam(d.uitkomst)} <em>{eenheden[d.uitkomst]}</em></th>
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
                        {toetsNamen(uitkomst.punten[vast[0]].getallen).filter((n) => vast.some((i) => uitkomst.punten[i].getallen[n] !== 0)).map((n) => (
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
                        {vast.some((i) => uitkomst.punten[i].nagerekend) && (
                          <tr>
                            <th>{t("optimalisatie.nareken.controle")}</th>
                            {vast.map((i) => { const n = uitkomst.punten[i].nagerekend; return <td key={i} className={n?.voldoet ? "goed" : n?.voldoet === false ? "fout" : ""}>{n && n.voldoet !== null ? `${getal(n.uc ?? undefined)} ${t(n.voldoet ? "optimalisatie.voldoet" : "optimalisatie.voldoetNiet")}` : "–"}</td>; })}
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="opt-kaart-voet">
                  <span className="opt-uitleg">{t("optimalisatie.vergelijkUitleg")}</span>
                  {vast.length > 0 && <button className="oa-button opt-knop" onClick={() => alsVarianten(vast)}><Teken naam="plus" /> {t("optimalisatie.allesAlsVariant")}</button>}
                </div>
              </Klapkaart>

              {/* Wat elke strategie vond */}
              <Klapkaart begin={!perVeld} titel={t(perVeld ? "optimalisatie.perDeel" : "optimalisatie.perStrategie")}>
                {uitkomst.strategieen.map((s, si) => (
                  <button key={si} className="opt-verloop-rij" disabled={s.beste === undefined} onClick={() => s.beste !== undefined && setGekozen(s.beste)}>
                    {!perVeld && <span className={`opt-letter l${si % 4}`}>{LETTERS[si] ?? si + 1}</span>}
                    <b className="opt-verloop-naam">{s.naam || t(s.automatisch ? "optimalisatie.automatisch" : "optimalisatie.strategie")}</b>
                    <span className="opt-stappen">{s.blokken.map((b) => `${t(`optimalisatie.blok.${b.soort}`)}${b.melding ? ` (${t(`optimalisatie.blokMelding.${b.melding}`)})` : ` ${b.nieuw}`}`).join(" → ")}</span>
                    <VerloopLijn verloop={s.verloop} />
                    <b className={s.beste !== undefined && s.beste === uitkomst.beste ? "opt-goed" : ""}>{s.beste !== undefined && hoofddoel ? metEenheid(hoofddoel.uitkomst, uitkomst.punten[s.beste].getallen[hoofddoel.uitkomst]) : t("optimalisatie.niets")}</b>
                    <small>{t(s.bewezen ? "optimalisatie.puntenBewezen" : "optimalisatie.puntenGezocht", { count: s.bezocht.length })}</small>
                  </button>
                ))}
                <p className="opt-uitleg">{t("optimalisatie.verloopSamenvatting", { berekeningen: getalTekst(uitkomst.berekeningen, taal, 0), afgevallen: getalTekst(uitkomst.afgevallen, taal, 0), ruimte: getalTekst(uitkomst.ruimte, taal, 0) })} {t("optimalisatie.statusUitleg")}</p>
              </Klapkaart>

              {model.doelen.length > 1 && (
              <section className="opt-kaart">
                <div className="opt-kaart-kop">
                  <h3>{t("optimalisatie.pareto")}</h3>
                  {model.doelen.length > 1 && <span className="opt-label-goed">{t("optimalisatie.paretoAantal", { count: uitkomst.pareto.length })}</span>}
                </div>
                <div className="opt-pareto">
                  <ParetoGrafiek uitkomst={uitkomst} model={model} gekozen={gekozen} kies={setGekozen} toon={(n) => metEenheid(n, undefined)} />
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
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
