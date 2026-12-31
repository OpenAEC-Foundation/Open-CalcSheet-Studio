/**
 * Het scherm Model: de gekoppelde 3D-modellen van het project in de standaard 3D-weergave
 * (model/modelKijker.ts), met rechts een paneel in secties: de modellen, wat er in beeld
 * staat (stramien, peilen, bouwlagen, categorieën) en de eigenschappen van het element
 * dat je aanklikt. Bij een gekozen element staan ook de rekenbladen die erover gaan; daar
 * koppel je een blad aan het element (`elementen` op het blad). Onder Aanzichten staat de
 * doorsnededoos en de bewaarde aanzichten (store/aanzichten.ts), die je bij een rekenblad
 * zet voor de uitdraai.
 *
 * Wat een model in het project is: store/modellen.ts. Lezen en koppelen:
 * model/modelLader.ts. De weergave wordt pas geladen als dit scherm opent.
 */
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { useProjectStore } from "../../store/projectStore";
import type { ModelAs, ModelPeil } from "../../store/modellen";
import { isTauri, kiesBronOpnieuw, koppelModel, laadModellen, useModelStand } from "../../model/modelLader";
import type { Gekozen, MaatInBeeld, ModelKijker, Sleep } from "../../model/modelKijker";
import type { ViewCubeLabels } from "../../model/ViewCube";
import { bladSoortVan } from "../calc/bladSoorten";
import { samen } from "../calc/GroepOverzicht";
import { ucTekst } from "../calc/bladLezen";
import { useBladResultaten } from "../../rekenen/doorrekening";
import { onder, padVan } from "../../store/bladBoom";
import { rekenBladNu } from "../calc/bladUitkomstenNu";
import { bladVanDeel, modelVelden, overigeVelden, rekenModelVan, veldenInGebruik, veldVanMaat, type ModelVeld } from "../../model/rekenModel";
import { projectScope } from "../../store/projectGegevens";
import { isModelBlad, useRekenModellen } from "../../model/useRekenModellen";
import { maakPassend, opStap, SLEEP_FIJN, SLEEP_STAP, topVan } from "../../model/ontwerp";
import { beginEenStap } from "../../store/eenStap";
import ModelOntwerp, { useOntwerp } from "./ModelOntwerp";
import ModelVelden, { veldSleutel } from "./ModelVelden";
import VormKeuze, { isOptie, isVormKeuze } from "./VormKeuze";
import { isRapportBlad } from "../../rapport/inhoudVanBladen";
import { elementMaten, inEenheid, type ElementMaten } from "../../model/elementMaten";
import { categorie } from "../../model/categorie";
import {
  AANZICHT_SOORTEN, KIJKRICHTINGEN, MARGE_MODEL, MARGE_SELECTIE, doosOm, geldigeDoos, grenzenVan, kaderVan, kijkrichting,
  type Aanzicht, type AanzichtSoort, type Doos, type Kijkrichting, type Punt3,
} from "../../store/aanzichten";
import { aanzichtRegel } from "./aanzichtBlok";
import { leesBron } from "../../mcp/rekenen";
import { variantVelden } from "../calc/varianten/velden";
import Icoon from "../Icoon";
import "./ModelPaneel.css";

/** Elementen zonder bouwlaag in het model. */
const GEEN_LAAG = "";

/** Wat er in het beeld uit staat. Blijft staan als je naar een blad gaat en terugkomt; hoort niet bij het project. */
export const useModelBeeld = create<{
  lagenUit: Record<string, true>;
  soortenUit: Record<string, true>;
  /** De bladen waarvan het parametrische model uit staat. */
  bladmodelUit: Record<string, true>;
  /** De maatlijnen van de parametrische modellen. */
  maten: boolean;
  stramien: boolean;
  peilen: boolean;
  /** Elementen waar een rekenblad over gaat, krijgen een eigen kleur. */
  bladen: boolean;
  /** De doorsnededoos, in de coördinaten van het model; `null` zolang hij niet is ingesteld of niet klopt. */
  doos: Doos | null;
  /** De doos staat in beeld, als draadmodel. */
  doosAan: boolean;
  /** Alleen wat binnen de doos valt, is te zien. */
  snijden: boolean;
  /** Telt op als de doos van buiten de getalvelden is gezet; de velden nemen hem dan over. */
  doosVersie: number;
}>(() => ({ lagenUit: {}, soortenUit: {}, bladmodelUit: {}, maten: true, stramien: true, peilen: true, bladen: true, doos: null, doosAan: false, snijden: true, doosVersie: 0 }));

function wissel(veld: "lagenUit" | "soortenUit" | "bladmodelUit", naam: string, aan: boolean) {
  useModelBeeld.setState((s) => {
    const nu = { ...s[veld] };
    if (aan) delete nu[naam];
    else nu[naam] = true;
    return { [veld]: nu };
  });
}

export { categorie };

/** Een inklapbare sectie van het paneel, zoals in de projectbrowser. */
function Sectie({ titel, teller, dicht, children }: { titel: string; teller?: number; dicht?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!dicht);
  return (
    <div className="panel-section">
      <button className="panel-section-header" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <svg className={`panel-section-chevron${open ? " open" : ""}`} width="10" height="10" viewBox="0 0 10 10"
          fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="2,3 5,6 8,3" />
        </svg>
        <span className="panel-section-title">{titel}</span>
        {teller !== undefined && <span className="pb-teller">{teller}</span>}
      </button>
      {open && <div className="panel-section-body model-sectie">{children}</div>}
    </div>
  );
}

/** Een regel met een vinkje, een naam en rechts een aantal. */
function Keuze({ naam, aantal, aan, zet, ...rest }: { naam: string; aantal?: number; aan: boolean; zet: (aan: boolean) => void; [data: `data-${string}`]: string }) {
  return (
    <label className="model-keuze" {...rest}>
      <input type="checkbox" checked={aan} onChange={(e) => zet(e.target.checked)} />
      <span className="model-keuze-naam">{naam}</span>
      {aantal !== undefined && <span className="model-teller">{aantal}</span>}
    </label>
  );
}

const hoofdletter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const AS = ["x", "y", "z"] as const;
const doosTekst = (d: Doos | null) => (d ? [...d.min, ...d.max].map(String) : ["", "", "", "", "", ""]);

/**
 * De zes getallen van de doorsnededoos: van en tot langs x, y en z, in meters. Een komma
 * mag. Zolang er geen zes getallen staan, is er geen doos.
 */
function DoosVelden({ doos, versie, zet, van, tot }: { doos: Doos | null; versie: number; zet: (d: Doos | null) => void; van: string; tot: string }) {
  const [tekst, zetTekst] = useState(() => doosTekst(doos));
  useEffect(() => {
    zetTekst(doosTekst(doos));
    // Alleen als de doos van buiten is gezet; wat je typt blijft staan zoals je het typt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versie]);
  const wijzig = (i: number, waarde: string) => {
    const nu = tekst.map((w, k) => (k === i ? waarde : w));
    zetTekst(nu);
    const g = nu.map((w) => (w.trim() === "" ? NaN : Number(w.trim().replace(",", "."))));
    zet(g.every(Number.isFinite) ? { min: g.slice(0, 3) as Punt3, max: g.slice(3) as Punt3 } : null);
  };
  return (
    <div className="model-doos" role="group">
      <span />
      {AS.map((a) => <span key={a} className="model-doos-as">{a}</span>)}
      {[van, tot].map((naam, rij) => (
        <div key={naam} className="model-doos-rij">
          <span>{naam}</span>
          {AS.map((a, k) => (
            <input key={a} type="text" inputMode="decimal" aria-label={`${naam} ${a}`} data-doos={`${rij ? "max" : "min"}-${a}`}
              value={tekst[rij * 3 + k]} onChange={(e) => wijzig(rij * 3 + k, e.target.value)} />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function ModelPaneel() {
  const { t, i18n } = useTranslation("werkruimte");
  const modellen = useProjectStore((s) => s.modellen);
  const wijzigModel = useProjectStore((s) => s.wijzigModel);
  const verwijderModel = useProjectStore((s) => s.verwijderModel);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const gegevens = useProjectStore((s) => s.gegevens);
  const zetElementen = useProjectStore((s) => s.zetElementen);
  const zetWaarde = useProjectStore((s) => s.zetWaarde);
  const selecteer = useProjectStore((s) => s.selecteer);
  const zetBron = useProjectStore((s) => s.zetBron);
  const aanzichten = useProjectStore((s) => s.aanzichten);
  const voegAanzichtToe = useProjectStore((s) => s.voegAanzichtToe);
  const hernoemAanzicht = useProjectStore((s) => s.hernoemAanzicht);
  const verwijderAanzicht = useProjectStore((s) => s.verwijderAanzicht);
  const zetBladAanzichten = useProjectStore((s) => s.zetBladAanzichten);
  const geladen = useModelStand((s) => s.geladen);
  const rekenModellen = useRekenModellen();
  const beeld = useModelBeeld();
  const vak = useRef<HTMLDivElement>(null);
  const kijker = useRef<ModelKijker | null>(null);
  const [klaar, zetKlaar] = useState(false);
  const [geenWebgl, zetGeenWebgl] = useState(false);
  const [gekozen, zetGekozen] = useState<Gekozen | null>(null);
  const [neem, zetNeem] = useState<{ blad: string; maat: keyof ElementMaten; veld: string }>({ blad: "", maat: "lengte", veld: "" });
  const [nieuw, zetNieuw] = useState<{ naam: string; soort: AanzichtSoort; richting: Kijkrichting }>({ naam: "", soort: "3d", richting: "voor" });
  const [kiesAanzicht, zetKiesAanzicht] = useState("");

  const kubus = useMemo<ViewCubeLabels>(
    () => ({
      top: t("model.kubus.top"), bottom: t("model.kubus.bottom"), front: t("model.kubus.front"), back: t("model.kubus.back"),
      left: t("model.kubus.left"), right: t("model.kubus.right"), home: t("model.kubus.home"), hint: t("model.kubus.hint"),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language],
  );
  const kubusNu = useRef(kubus);
  kubusNu.current = kubus;

  /** De naam van een categorie; een klasse zonder eigen naam toont zichzelf zonder "Ifc". */
  const soortNaam = (klasse: string) => t(`model.klasse.${categorie(klasse)}`, { defaultValue: categorie(klasse).replace(/^Ifc/, "") });

  // De modellen lezen bij het openen, en bij focus kijken of een bestand gewijzigd is.
  const ids = modellen.map((m) => `${m.id}:${m.hash}`).join(" ");
  useEffect(() => {
    void laadModellen();
  }, [ids]);
  useEffect(() => {
    const kijk = () => void laadModellen(true);
    window.addEventListener("focus", kijk);
    return () => window.removeEventListener("focus", kijk);
  }, []);

  useEffect(() => {
    let weg = false;
    void import("../../model/modelKijker").then(({ ModelKijker }) => {
      if (weg || !vak.current) return;
      try {
        kijker.current = new ModelKijker(vak.current, kubusNu.current, zetGekozen, (m) => klikMaat.current(m), (s) => sleepMaat.current(s));
        zetKlaar(true);
      } catch (err) {
        console.error("3D-weergave:", err);
        zetGeenWebgl(true);
      }
    });
    const toets = (e: KeyboardEvent) => {
      if (e.key === "Escape") kijker.current?.kiesNiets();
    };
    window.addEventListener("keydown", toets);
    return () => {
      weg = true;
      window.removeEventListener("keydown", toets);
      kijker.current?.dispose();
      kijker.current = null;
      zetKlaar(false);
      zetGekozen(null);
    };
  }, []);
  useEffect(() => {
    kijker.current?.zetLabels(kubus);
  }, [kubus]);

  // Wat er in beeld kan: de gelezen modellen die aan staan.
  const bladmodelUit = beeld.bladmodelUit;
  const uitBladen = useMemo(() => rekenModellen.filter((m) => !bladmodelUit[m.id]), [rekenModellen, bladmodelUit]);
  const inBeeld = useMemo(
    () => [...uitBladen.map((m) => ({ id: m.id, model: m.model })), ...modellen.flatMap((m) => {
      const stand = geladen[m.id];
      return m.zichtbaar && stand?.stand === "klaar" ? [{ id: m.id, model: stand.model }] : [];
    })],
    [uitBladen, modellen, geladen],
  );
  const zichtbaar = useMemo(() => modellen.filter((m) => m.zichtbaar), [modellen]);
  const peilen = useMemo<ModelPeil[]>(() => {
    const uit: ModelPeil[] = [];
    for (const m of zichtbaar) for (const p of m.peilen) if (!uit.some((u) => u.naam === p.naam && u.peil === p.peil)) uit.push(p);
    return uit.sort((a, b) => a.peil - b.peil);
  }, [zichtbaar]);
  const stramien = useMemo<ModelAs[]>(() => zichtbaar.flatMap((m) => m.stramien), [zichtbaar]);

  // De bouwlagen en de categorieën in de gelezen modellen, met het aantal elementen.
  const { lagen, soorten } = useMemo(() => {
    const perLaag = new Map<string, number>();
    const perSoort = new Map<string, number>();
    for (const { model } of inBeeld) {
      for (const e of model.elementen) {
        perLaag.set(e.bouwlaag ?? GEEN_LAAG, (perLaag.get(e.bouwlaag ?? GEEN_LAAG) ?? 0) + 1);
        perSoort.set(categorie(e.klasse), (perSoort.get(categorie(e.klasse)) ?? 0) + 1);
      }
    }
    const hoogte = (naam: string) => peilen.find((p) => p.naam === naam)?.peil ?? Infinity;
    return {
      lagen: [...perLaag].sort((a, b) => hoogte(b[0]) - hoogte(a[0]) || a[0].localeCompare(b[0])),
      soorten: [...perSoort],
    };
  }, [inBeeld, peilen]);
  const soortenOpNaam = soorten.map(([k, n]) => [k, soortNaam(k), n] as const).sort((a, b) => a[1].localeCompare(b[1]));

  useEffect(() => {
    if (!klaar) return;
    kijker.current?.zetModellen(inBeeld);
    kijker.current?.zetOrientatie(stramien, peilen);
    kijker.current?.zetZichtbaar(useModelBeeld.getState().stramien, useModelBeeld.getState().peilen);
  }, [klaar, inBeeld, stramien, peilen]);
  useEffect(() => {
    if (!klaar) return;
    kijker.current?.zetFilter((_id, e) => !beeld.lagenUit[e.bouwlaag ?? GEEN_LAAG] && !beeld.soortenUit[categorie(e.klasse)]);
    kijker.current?.zetZichtbaar(beeld.stramien, beeld.peilen);
  }, [klaar, inBeeld, beeld]);

  // De maatlijnen van de modellen uit de bladen, en de invoer erachter.
  const metMaten = beeld.maten;
  useEffect(() => {
    if (!klaar) return;
    kijker.current?.zetMaten(metMaten ? uitBladen.flatMap((m) => m.maten.map((x): MaatInBeeld => ({ modelId: m.id, ...x, tekst: i18n.language.startsWith("en") ? x.tekst : x.tekst.replace(".", ","), sleep: teSlepen(m.id, x) }))) : []);
    // `exemplaren` niet: verandert een maat, dan komt er een nieuw model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klaar, uitBladen, metMaten, i18n.language]);
  /** Een maat is te slepen als hij in een blad is ingevuld en de lijn zo lang is als het getal. */
  function teSlepen(modelId: string, x: Pick<MaatInBeeld, "invoer" | "van" | "naar">): boolean {
    const nu = useProjectStore.getState().exemplaren;
    const blad = nu.find((e) => e.id === modelId);
    const v = blad && veldVanMaat(nu, blad, x.invoer);
    const lengte = v && v.veld.soort === "invoer" ? inEenheid(Math.hypot(...x.van.map((p, i) => p - x.naar[i])), v.veld.eenheid) : null;
    return lengte !== null && Math.abs(lengte - Number(v!.waarde.replace(",", "."))) <= inEenheid(0.001, v!.veld.eenheid)!;
  }
  // Slepen aan een greep: elke stap gaat meteen naar het blad, en alles samen is één stap terug.
  const sleepKlaar = useRef<(() => void) | null>(null);
  const sleepMaat = useRef<(s: Sleep) => void>(() => undefined);
  sleepMaat.current = ({ maat, lengte, fijn, klaar: los }) => {
    if (!sleepKlaar.current) {
      sleepKlaar.current = beginEenStap();
      useOntwerp.setState({ sleept: true });
    }
    const nu = useProjectStore.getState().exemplaren;
    const blad = nu.find((e) => e.id === maat.modelId);
    const v = blad && veldVanMaat(nu, blad, maat.invoer);
    const waarde = v ? inEenheid(opStap(lengte, fijn ? SLEEP_FIJN : SLEEP_STAP), v.veld.eenheid) : null;
    if (v && waarde !== null && String(waarde) !== v.waarde) zetWaarde(v.bladId, v.veld.naam, String(waarde));
    if (los) {
      sleepKlaar.current();
      sleepKlaar.current = null;
      useOntwerp.setState({ sleept: false });
    }
  };
  const klikMaat = useRef<(m: MaatInBeeld) => void>(() => undefined);
  klikMaat.current = (m) => {
    const blad = exemplaren.find((e) => e.id === m.modelId);
    const v = blad && veldVanMaat(exemplaren, blad, m.invoer);
    if (v) document.querySelector<HTMLElement>(`.model-lijst [data-veld="${CSS.escape(veldSleutel(v))}"]`)?.focus();
  };
  // Uit de bladen en niet uit de modellen: passen de maten niet bij elkaar, dan is er even geen
  // model, en juist dan moeten de velden er staan.
  const parameters = useMemo(() => exemplaren.filter((e) => isModelBlad(e) && !bladmodelUit[e.id]).map((blad) => {
    const alleVelden = modelVelden(exemplaren, blad);
    const top = topVan(exemplaren, blad);
    const alleOverig = overigeVelden(exemplaren, top, alleVelden);
    // Een keuze in een tak van #if die niet gekozen is, doet niet mee.
    const inGebruik = typeof top.source === "string" ? veldenInGebruik(top.source, top.waarden ?? {}, projectScope(gegevens)) : null;
    const doetMee = (v: ModelVeld) => v.bladId !== top.id || !inGebruik || inGebruik.has(v.veld.naam);
    const velden = alleVelden.filter(doetMee);
    const overig = alleOverig.filter(doetMee);
    const gewoon = (v: ModelVeld) => !isVormKeuze(v, top) && !isOptie(v, top);
    return {
      id: blad.id, naam: rekenModellen.find((m) => m.id === blad.id)?.naam ?? top.naam, top,
      keuzes: [...velden, ...overig].filter((v) => isVormKeuze(v, top)), opties: [...velden, ...overig].filter((v) => isOptie(v, top)), velden: velden.filter(gewoon), overig: overig.filter(gewoon),
    };
  }), [exemplaren, gegevens, bladmodelUit, rekenModellen]);
  /** Wat de app aanpaste om een vorm te laten passen, zolang de maten zo staan. */
  const [aangepast, zetAangepast] = useState<{ modelId: string; tekst: string; waarden: [string, string, string][] } | null>(null);
  const meldingVan = (modelId: string) => (aangepast?.modelId === modelId
    && aangepast.waarden.every(([id, n, w]) => exemplaren.find((e) => e.id === id)?.waarden[n] === w) ? aangepast.tekst : undefined);
  /** Past het model nu niet, dan de kleinste aanpassing waarmee het wel past. */
  const passend = (modelId: string) => {
    const s = useProjectStore.getState();
    const past = (bladen: typeof s.exemplaren) => {
      const blad = bladen.find((e) => e.id === modelId)!;
      try {
        return rekenModelVan(blad, rekenBladNu(blad, bladen, s.gegevens, s.rapport.belastingen, s.rapport.taal)) !== null;
      } catch {
        return false;
      }
    };
    zetAangepast(null);
    if (past(s.exemplaren)) return;
    const w = maakPassend(s.exemplaren, modelVelden(s.exemplaren, s.exemplaren.find((e) => e.id === modelId)!), past);
    if (!w) return;
    for (const x of w) zetWaarde(x.veld.bladId, x.veld.veld.naam, x.waarde);
    const maat = (m: string) => Number(m.replace(",", ".")).toLocaleString(i18n.language, { minimumFractionDigits: 2 });
    zetAangepast({
      modelId,
      tekst: w.map((x) => t("model.ontwerp.aangepast", { naam: hoofdletter(x.veld.veld.label || x.veld.veld.toonNaam), was: maat(x.veld.waarde), nu: maat(x.waarde) })).join(" "),
      waarden: w.map((x) => [x.veld.bladId, x.veld.veld.naam, x.waarde]),
    });
  };
  const opnieuwPassen = useRef(false);
  useEffect(() => {
    if (!klaar || !opnieuwPassen.current || !uitBladen.length) return;
    opnieuwPassen.current = false;
    kijker.current?.pas();
  }, [klaar, uitBladen]);
  /** Een andere vorm, plek of fundering, met wat er nodig is om te passen: samen één stap terug. */
  const kiesVorm = (modelId: string, v: ModelVeld, waarde: string) => {
    const klaar = beginEenStap();
    zetWaarde(v.bladId, v.veld.naam, waarde);
    passend(modelId);
    klaar();
    // Een andere vorm staat ergens anders: het beeld past zich eenmaal aan.
    opnieuwPassen.current = true;
  };
  /** Het eerste onderdeel in beeld dat in dit blad wordt getoetst; anders dat van een blad erboven. */
  const kiesOnderdeel = (modelId: string, bladId: string) => {
    const m = rekenModellen.find((x) => x.id === modelId);
    const blad = exemplaren.find((e) => e.id === modelId);
    if (!m || !blad) return;
    const van = new Map<string, string>();
    for (const [id, d] of m.onderdelen) {
      const b = bladVanDeel(exemplaren, blad, d.van)?.blad.id;
      if (b && !van.has(b)) van.set(b, id);
    }
    const zelf = exemplaren.find((e) => e.id === bladId);
    const element = [bladId, ...(zelf ? padVan(exemplaren, zelf).reverse().map((p) => p.id) : [])].map((id) => van.get(id)).find(Boolean);
    if (element) kijker.current?.kiesElement(modelId, element);
  };
  // Het gekozen onderdeel van zo'n model: zijn blad, zijn invoer en zijn toets.
  const uitBlad = gekozen ? rekenModellen.find((m) => m.id === gekozen.modelId) : undefined;
  const onderdeel = gekozen ? uitBlad?.onderdelen.get(gekozen.element.id) : undefined;
  const deelBlad = useMemo(() => {
    const blad = uitBlad && exemplaren.find((e) => e.id === uitBlad.id);
    return blad && onderdeel ? bladVanDeel(exemplaren, blad, onderdeel.van) : null;
  }, [uitBlad, onderdeel, exemplaren]);
  const toetsBladen = useMemo(() => {
    const blad = deelBlad && exemplaren.find((e) => e.id === deelBlad.blad.id);
    // Van het bovenste blad telt niet alles wat eronder hangt: dat zijn de andere onderdelen.
    return blad ? [blad.id, ...(blad.ouder ? onder(exemplaren, blad).map((b) => b.id) : [])] : [];
  }, [deelBlad, exemplaren]);
  const toetsen = useBladResultaten(toetsBladen);
  const toets = toetsen[0]?.uc == null ? samen(toetsen) : toetsen[0];

  const eigenschappen: [string, string][] = gekozen
    ? [
        [t("model.naam"), gekozen.element.naam || "–"],
        [t("model.soort"), soortNaam(gekozen.element.klasse)],
        [t("model.bouwlaag"), gekozen.element.bouwlaag || "–"],
        [t("model.inModel"), uitBlad?.naam ?? modellen.find((m) => m.id === gekozen.modelId)?.naam ?? "–"],
        ...(onderdeel?.materiaal ? [[t("model.reken.materiaal"), onderdeel.materiaal] as [string, string]] : []),
        ...(onderdeel?.b && onderdeel.h ? [[t("model.reken.doorsnede"), `${Math.round(onderdeel.b * 1000)} × ${Math.round(onderdeel.h * 1000)} mm`] as [string, string]] : []),
        [t("model.kenmerk"), gekozen.element.id],
      ]
    : [];

  // De rekenbladen van het project: die kunnen over een element gaan.
  const bladen = useMemo(() => exemplaren.filter((b) => !bladSoortVan(b) && !isRapportBlad(b.source)), [exemplaren]);
  const metBlad = useMemo(() => new Set(bladen.flatMap((b) => (b.elementen ?? []).map((e) => e.id))), [bladen]);
  const kleurBladen = beeld.bladen;
  useEffect(() => {
    if (klaar) kijker.current?.zetGekoppeld(kleurBladen ? metBlad : new Set());
  }, [klaar, inBeeld, metBlad, kleurBladen]);
  const maten = useMemo(() => (gekozen ? elementMaten(gekozen.element) : null), [gekozen]);
  const kiesId = gekozen?.element.id;
  const gekoppeld = kiesId ? bladen.filter((b) => b.elementen?.some((e) => e.id === kiesId)) : [];
  const vrij = kiesId ? bladen.filter((b) => !gekoppeld.includes(b)) : [];
  const koppel = (bladId: string) => {
    const blad = bladen.find((b) => b.id === bladId);
    if (!blad || !gekozen) return;
    zetElementen(blad.id, [...(blad.elementen ?? []), { id: gekozen.element.id, ...(gekozen.element.naam ? { naam: gekozen.element.naam } : {}) }]);
  };
  const ontkoppel = (bladId: string) => {
    const blad = bladen.find((b) => b.id === bladId);
    if (blad) zetElementen(blad.id, (blad.elementen ?? []).filter((e) => e.id !== kiesId));
  };

  // Een maat van het element overnemen als invoer van een gekoppeld blad.
  const neemBlad = gekoppeld.find((b) => b.id === neem.blad) ?? gekoppeld[0];
  const lengteVelden = useMemo(() => {
    if (!neemBlad) return [];
    try {
      return variantVelden(leesBron(neemBlad.source)).filter((v) => v.soort === "invoer" && inEenheid(1, v.eenheid) !== null);
    } catch {
      return [];
    }
  }, [neemBlad]);
  const neemVeld = lengteVelden.find((v) => v.naam === neem.veld) ?? lengteVelden[0];
  const LENGTES = ["lengte", "breedte", "hoogte"] as const;
  const neemMaat = LENGTES.includes(neem.maat as (typeof LENGTES)[number]) ? neem.maat : "lengte";
  const neemWaarde = maten && neemVeld ? inEenheid(maten[neemMaat], neemVeld.eenheid) : null;
  const getal = (n: number, decimalen = 3) => n.toLocaleString(i18n.language, { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen });
  if (maten) {
    // Van een onderdeel uit een blad is de maat bekend; bij een ander element volgt hij uit de vorm.
    if (onderdeel?.lengte) eigenschappen.push([t("model.maat.lengte"), `${getal(onderdeel.lengte)} m`]);
    else if (!onderdeel) eigenschappen.push(
      [t("model.maat.lengte"), `${getal(maten.lengte)} m`],
      [t("model.maat.breedte"), `${getal(maten.breedte)} m`],
      [t("model.maat.hoogte"), `${getal(maten.hoogte)} m`],
    );
    eigenschappen.push(
      [t("model.maat.onderkant"), `${getal(maten.onderkant)} m`],
      [t("model.maat.bovenkant"), `${getal(maten.bovenkant)} m`],
      [t("model.maat.volume"), `${getal(maten.volume)} m³`],
    );
  }

  // ── De doorsnededoos en de aanzichten ───────────────────────────────────────
  const modelGrenzen = useMemo(() => grenzenVan(inBeeld.flatMap((m) => m.model.elementen)), [inBeeld]);
  const doosGoed = geldigeDoos(beeld.doos);
  useEffect(() => {
    if (klaar) kijker.current?.zetDoos(beeld.doosAan && geldigeDoos(beeld.doos) ? beeld.doos : null, beeld.snijden);
  }, [klaar, beeld.doos, beeld.doosAan, beeld.snijden]);
  /** De doos om de selectie, of zonder selectie om het hele model, met een marge. */
  const zetDoosOm = (selectie: boolean) => {
    const om = selectie && gekozen ? grenzenVan([gekozen.element]) : null;
    const grenzen = om ?? modelGrenzen;
    if (!grenzen) return;
    useModelBeeld.setState((s) => ({ doos: doosOm(grenzen, om ? MARGE_SELECTIE : MARGE_MODEL), doosAan: true, doosVersie: s.doosVersie + 1 }));
  };
  const zetDoosAan = (aan: boolean) => {
    if (aan && !doosGoed) zetDoosOm(true);
    else useModelBeeld.setState({ doosAan: aan });
  };
  /** De kijker in de stand van een aanzicht: zijn doos, wat erin aan staat, en zijn camera. */
  const toon = (a: Aanzicht) => {
    zetKiesAanzicht(a.id);
    const uit = (namen?: string[]) => Object.fromEntries((namen ?? []).map((n) => [n, true as const]));
    useModelBeeld.setState((s) => ({
      lagenUit: uit(a.lagenUit),
      soortenUit: uit(a.soortenUit),
      ...(a.doos ? { doos: a.doos, doosAan: true, snijden: true } : { doosAan: false }),
      doosVersie: s.doosVersie + 1,
    }));
    const kader = kaderVan(a.doos, modelGrenzen);
    if (a.soort === "3d" && a.camera) kijker.current?.zetStand(a.camera);
    else if (kader) kijker.current?.kijkVanuit(kijkrichting(a), kader);
  };
  /** Wat nu in beeld is bewaren als aanzicht van het project. */
  const bewaar = () => {
    const stand = kijker.current?.stand();
    if (!stand) return;
    const lagenUit = Object.keys(beeld.lagenUit);
    const soortenUit = Object.keys(beeld.soortenUit);
    const aanzicht: Omit<Aanzicht, "id"> = {
      naam: nieuw.naam.trim() || t("model.aanzicht.naamloos", { nr: aanzichten.length + 1 }),
      soort: nieuw.soort,
      ...(nieuw.soort === "aanzicht" ? { richting: nieuw.richting } : {}),
      ...(nieuw.soort === "3d" ? { camera: stand } : {}),
      ...(beeld.doosAan && geldigeDoos(beeld.doos) ? { doos: beeld.doos } : {}),
      ...(inBeeld.length < modellen.length + rekenModellen.length ? { modellen: inBeeld.map((m) => m.id) } : {}),
      ...(lagenUit.length ? { lagenUit } : {}),
      ...(soortenUit.length ? { soortenUit } : {}),
    };
    const id = voegAanzichtToe(aanzicht);
    zetNieuw({ ...nieuw, naam: "" });
    // Een plattegrond of een aanzicht van opzij meteen laten zien zoals het bewaard is.
    if (aanzicht.soort === "3d") zetKiesAanzicht(id);
    else toon({ ...aanzicht, id });
  };
  const aanzichtNu = aanzichten.find((a) => a.id === kiesAanzicht);
  const metAanzicht = aanzichtNu ? bladen.filter((b) => b.aanzichten?.includes(aanzichtNu.id)) : [];
  const zonderAanzicht = aanzichtNu ? bladen.filter((b) => !metAanzicht.includes(b)) : [];
  const soortTekst = (a: Pick<Aanzicht, "soort" | "richting">) =>
    a.soort === "aanzicht" ? t(`model.aanzicht.richtingen.${a.richting ?? "voor"}`) : t(`model.aanzicht.soorten.${a.soort}`);

  return (
    <div className="model-paneel">
      <div className="model-beeld" ref={vak}>
        {geenWebgl && <p className="model-melding">{t("model.geenWebgl")}</p>}
        {!geenWebgl && inBeeld.length === 0 && parameters.length > 0 && (
          <div className="model-melding">
            <h2>{t("model.ontwerp.pastNiet")}</h2>
            <p>{t("model.ontwerp.pastNietUitleg")}</p>
          </div>
        )}
        {!geenWebgl && inBeeld.length === 0 && parameters.length === 0 && (
          <div className="model-melding">
            <h2>{t("model.leeg")}</h2>
            <p>{t(modellen.length + rekenModellen.length ? "model.nietsInBeeld" : "model.leegUitleg")}</p>
          </div>
        )}
      </div>

      <aside className="model-lijst">
        {parameters.map((p) => (
          <ModelOntwerp key={p.id} top={p.top} titel={parameters.length > 1 ? p.naam : undefined} past={rekenModellen.some((m) => m.id === p.id)} gekozenBlad={gekozen?.modelId === p.id ? deelBlad?.blad.id : undefined} opKies={(bladId) => kiesOnderdeel(p.id, bladId)}
            melding={meldingVan(p.id)} opPassend={() => { const klaar = beginEenStap(); passend(p.id); klaar(); }}>
            {p.keuzes.length > 0 && <VormKeuze keuzes={p.keuzes} templateId={p.top.templateId} zet={(v, waarde) => kiesVorm(p.id, v, waarde)} />}
          </ModelOntwerp>
        ))}

        {/* Een gekozen onderdeel staat boven de maten van het geheel. */}
        {gekozen && onderdeel && (
          <Sectie titel={gekozen.element.naam}>
            {deelBlad ? (
              <>
                <div className="model-rij" data-deelblad={deelBlad.blad.id}>
                  <button type="button" className="model-blad" title={t("model.openBlad")} onClick={() => selecteer(deelBlad.blad.id)}>
                    <Icoon id="data.table" />
                    <span className="model-keuze-naam">{deelBlad.blad.naam}</span>
                  </button>
                  {toets?.uc != null && (
                    <span className={`model-uc${toets.voldoet === false || toets.uc > 1 ? " fout" : ""}`}>UC {ucTekst(toets.uc, i18n.language)}</span>
                  )}
                </div>
                <ModelVelden velden={deelBlad.velden} />
              </>
            ) : (
              <p className="panel-placeholder">{t("model.reken.geenBlad")}</p>
            )}
          </Sectie>
        )}

        {parameters.map((p) => (
          <Fragment key={p.id}>
            {p.opties.length > 0 && (
              <Sectie titel={parameters.length > 1 ? t("model.ontwerp.optiesVan", { naam: p.naam }) : t("model.ontwerp.opties")}>
                <ModelVelden velden={p.opties} />
              </Sectie>
            )}
            {p.velden.length > 0 && (
              <Sectie titel={parameters.length > 1 ? t("model.reken.matenVan", { naam: p.naam }) : t("model.reken.maten")}>
                <ModelVelden velden={p.velden} />
              </Sectie>
            )}
            {p.overig.length > 0 && (
              <Sectie dicht titel={parameters.length > 1 ? t("model.ontwerp.lastenVan", { naam: p.naam }) : t("model.ontwerp.lasten")}>
                <ModelVelden velden={p.overig} />
              </Sectie>
            )}
          </Fragment>
        ))}

        <Sectie titel={t("model.modellen")} teller={modellen.length + rekenModellen.length}>
          {rekenModellen.map((m) => (
            <div key={m.id} className="model-rij" data-bladmodel={m.id}>
              <Keuze naam={m.naam} aantal={m.model.elementen.length} aan={!bladmodelUit[m.id]} zet={(aan) => wissel("bladmodelUit", m.id, aan)} />
              <button type="button" className="model-knop" title={t("model.openBlad")} aria-label={t("model.openBlad")} onClick={() => selecteer(m.id)}>
                <Icoon id="data.table" />
              </button>
            </div>
          ))}
          {modellen.map((m) => {
            const stand = geladen[m.id];
            const mis = stand?.stand === "geenBron" || stand?.stand === "fout";
            return (
              <div key={m.id} className="model-rij" data-model={m.id}>
                <label className="model-keuze" title={m.pad}>
                  <input type="checkbox" checked={m.zichtbaar} onChange={(e) => wijzigModel(m.id, { zichtbaar: e.target.checked })} />
                  <span className="model-keuze-naam">{m.naam}</span>
                  {stand?.stand === "klaar" && <span className="model-teller">{stand.model.elementen.length}</span>}
                </label>
                <button type="button" className="model-knop" title={t("model.verwijderen")} aria-label={t("model.verwijderen")}
                  onClick={() => {
                    if (confirm(t("model.verwijderenVraag", { naam: m.naam }))) verwijderModel(m.id);
                  }}>
                  <Icoon id="edit.delete" />
                </button>
                {stand?.stand !== "klaar" && (
                  <p className={`model-stand${mis ? " let-op" : ""}`} role="status">
                    {!stand || stand.stand === "laden" ? t("model.laden")
                      : stand.stand === "geenBron" ? t(isTauri() ? "model.geenBron" : "model.geenBronBrowser")
                      : t("model.fout", { fout: stand.melding })}
                    {mis && <button type="button" className="model-link" onClick={() => void kiesBronOpnieuw(m.id)}>{t("model.kiesBestand")}</button>}
                  </p>
                )}
              </div>
            );
          })}
          <button type="button" className="model-koppelen" title={t("model.koppelenUitleg")} onClick={() => void koppelModel()}>
            <Icoon id="ifc.import" />
            {t("model.koppelen")}
          </button>
        </Sectie>

        {(stramien.length > 0 || peilen.length > 0 || uitBladen.length > 0) && (
          <Sectie titel={t("model.weergave")}>
            {stramien.length > 0 && <Keuze naam={t("model.stramien")} aan={beeld.stramien} zet={(aan) => useModelBeeld.setState({ stramien: aan })} />}
            {peilen.length > 0 && <Keuze naam={t("model.peilen")} aan={beeld.peilen} zet={(aan) => useModelBeeld.setState({ peilen: aan })} />}
            {uitBladen.length > 0 && <Keuze data-weergave="maten" naam={t("model.reken.maatlijnen")} aan={beeld.maten} zet={(aan) => useModelBeeld.setState({ maten: aan })} />}
            {metBlad.size > 0 && <Keuze naam={t("model.kleurBladen")} aan={beeld.bladen} zet={(aan) => useModelBeeld.setState({ bladen: aan })} />}
          </Sectie>
        )}

        {lagen.length > 1 && (
          <Sectie titel={t("model.bouwlagen")}>
            {lagen.map(([naam, aantal]) => (
              <Keuze key={naam} data-laag={naam} naam={naam || t("model.zonderBouwlaag")} aantal={aantal}
                aan={!beeld.lagenUit[naam]} zet={(aan) => wissel("lagenUit", naam, aan)} />
            ))}
          </Sectie>
        )}

        {soortenOpNaam.length > 1 && (
          <Sectie titel={t("model.categorieen")}>
            {soortenOpNaam.map(([klasse, naam, aantal]) => (
              <Keuze key={klasse} data-soort={klasse} naam={naam} aantal={aantal}
                aan={!beeld.soortenUit[klasse]} zet={(aan) => wissel("soortenUit", klasse, aan)} />
            ))}
          </Sectie>
        )}

        {inBeeld.length > 0 && (
          <Sectie titel={t("model.eigenschappen")}>
            {gekozen ? (
              <dl className="model-eigenschappen">
                {eigenschappen.map(([naam, waarde]) => (
                  <div key={naam}>
                    <dt>{naam}</dt>
                    <dd title={waarde}>{waarde}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="panel-placeholder">{t("model.geenKeuze")}</p>
            )}
          </Sectie>
        )}

        {gekozen && !onderdeel && (
          <Sectie titel={t("model.bladen")} teller={gekoppeld.length}>
            {gekoppeld.length === 0 && <p className="panel-placeholder">{t("model.geenBladen")}</p>}
            {gekoppeld.map((b) => (
              <div key={b.id} className="model-rij" data-blad={b.id}>
                <button type="button" className="model-blad" title={t("model.openBlad")} onClick={() => selecteer(b.id)}>
                  <Icoon id="data.table" />
                  <span className="model-keuze-naam">{b.naam}</span>
                </button>
                <button type="button" className="model-knop" title={t("model.ontkoppel")} aria-label={t("model.ontkoppel")} onClick={() => ontkoppel(b.id)}>
                  <Icoon id="edit.delete" />
                </button>
              </div>
            ))}
            {vrij.length > 0 && (
              <select className="model-kies-blad" value="" aria-label={t("model.koppelBlad")} onChange={(e) => koppel(e.target.value)}>
                <option value="" disabled>{t("model.koppelBlad")}</option>
                {vrij.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}
              </select>
            )}
          </Sectie>
        )}

        {gekozen && maten && gekoppeld.length > 0 && (
          <Sectie titel={t("model.overnemen")}>
            {lengteVelden.length === 0 || !neemBlad ? (
              <p className="panel-placeholder">{t("model.geenVelden")}</p>
            ) : (
              <div className="model-overnemen">
                {gekoppeld.length > 1 && (
                  <label>
                    <span>{t("model.naarBlad")}</span>
                    <select value={neemBlad.id} onChange={(e) => zetNeem({ ...neem, blad: e.target.value, veld: "" })}>
                      {gekoppeld.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}
                    </select>
                  </label>
                )}
                <label>
                  <span>{t("model.welkeMaat")}</span>
                  <select value={neemMaat} data-neem="maat" onChange={(e) => zetNeem({ ...neem, maat: e.target.value as keyof ElementMaten })}>
                    {LENGTES.map((m) => <option key={m} value={m}>{t(`model.maat.${m}`)}</option>)}
                  </select>
                </label>
                <label>
                  <span>{t("model.naarVeld")}</span>
                  <select value={neemVeld?.naam ?? ""} data-neem="veld" onChange={(e) => zetNeem({ ...neem, veld: e.target.value })}>
                    {lengteVelden.map((v) => <option key={v.naam} value={v.naam}>{v.label ? `${v.toonNaam} · ${v.label}` : v.toonNaam}</option>)}
                  </select>
                </label>
                <button type="button" className="model-koppelen" data-neem="doe" disabled={neemWaarde === null || !neemVeld}
                  onClick={() => neemVeld && neemWaarde !== null && zetWaarde(neemBlad.id, neemVeld.naam, String(neemWaarde))}>
                  {neemVeld && neemWaarde !== null
                    ? t("model.neemOver", { veld: neemVeld.toonNaam, waarde: `${neemWaarde.toLocaleString(i18n.language)} ${neemVeld.eenheid}` })
                    : t("model.overnemen")}
                </button>
                {neemVeld && (
                  <p className="panel-placeholder">{t("model.nuWaarde", { waarde: `${neemBlad.waarden?.[neemVeld.naam] ?? neemVeld.beginwaarde} ${neemVeld.eenheid}` })}</p>
                )}
              </div>
            )}
          </Sectie>
        )}

        {(inBeeld.length > 0 || aanzichten.length > 0) && (
          <Sectie titel={t("model.aanzicht.titel")} teller={aanzichten.length}>
            {inBeeld.length > 0 && (
              <>
                <Keuze data-aanzicht="doos" naam={t("model.aanzicht.doos")} aan={beeld.doosAan} zet={zetDoosAan} />
                {beeld.doosAan && (
                  <>
                    <div className="model-doos-knoppen">
                      <button type="button" className="model-koppelen" data-aanzicht="om-selectie" disabled={!gekozen} onClick={() => zetDoosOm(true)}>
                        {t("model.aanzicht.omSelectie")}
                      </button>
                      <button type="button" className="model-koppelen" data-aanzicht="om-model" onClick={() => zetDoosOm(false)}>
                        {t("model.aanzicht.omModel")}
                      </button>
                    </div>
                    <DoosVelden doos={beeld.doos} versie={beeld.doosVersie} zet={(doos) => useModelBeeld.setState({ doos })}
                      van={t("model.aanzicht.van")} tot={t("model.aanzicht.tot")} />
                    <p className={`model-stand model-doos-uitleg${doosGoed ? "" : " let-op"}`} role="status">
                      {t(doosGoed ? "model.aanzicht.eenheid" : "model.aanzicht.doosOngeldig")}
                    </p>
                    <Keuze data-aanzicht="snijden" naam={t("model.aanzicht.snijden")} aan={beeld.snijden} zet={(aan) => useModelBeeld.setState({ snijden: aan })} />
                  </>
                )}
                <div className="model-overnemen model-aanzicht-nieuw">
                  <label>
                    <span>{t("model.aanzicht.naam")}</span>
                    <input type="text" data-aanzicht="naam" value={nieuw.naam} placeholder={t("model.aanzicht.naamloos", { nr: aanzichten.length + 1 })}
                      onChange={(e) => zetNieuw({ ...nieuw, naam: e.target.value })} />
                  </label>
                  <label>
                    <span>{t("model.aanzicht.soort")}</span>
                    <select data-aanzicht="soort" value={nieuw.soort} onChange={(e) => zetNieuw({ ...nieuw, soort: e.target.value as AanzichtSoort })}>
                      {AANZICHT_SOORTEN.map((s) => <option key={s} value={s}>{t(`model.aanzicht.soorten.${s}`)}</option>)}
                    </select>
                  </label>
                  {nieuw.soort === "aanzicht" && (
                    <label>
                      <span>{t("model.aanzicht.richting")}</span>
                      <select data-aanzicht="richting" value={nieuw.richting} onChange={(e) => zetNieuw({ ...nieuw, richting: e.target.value as Kijkrichting })}>
                        {KIJKRICHTINGEN.map((r) => <option key={r} value={r}>{t(`model.aanzicht.richtingen.${r}`)}</option>)}
                      </select>
                    </label>
                  )}
                  <button type="button" className="model-koppelen" data-aanzicht="bewaar" title={t("model.aanzicht.bewaarUitleg")} disabled={!klaar} onClick={bewaar}>
                    <Icoon id="file.save" />
                    {t("model.aanzicht.bewaar")}
                  </button>
                </div>
              </>
            )}

            {aanzichten.length === 0 && <p className="panel-placeholder">{t("model.aanzicht.geen")}</p>}
            {aanzichten.map((a) => (
              <div key={a.id} className={`model-rij${a.id === kiesAanzicht ? " actief" : ""}`} data-aanzicht={a.id}>
                <button type="button" className="model-blad" title={t("model.aanzicht.toon")} aria-pressed={a.id === kiesAanzicht} onClick={() => toon(a)}>
                  <Icoon id="section.box" />
                  <span className="model-keuze-naam">{a.naam}</span>
                  <span className="model-teller">{soortTekst(a)}</span>
                </button>
                <button type="button" className="model-knop" title={t("model.aanzicht.verwijderen")} aria-label={t("model.aanzicht.verwijderen")}
                  onClick={() => {
                    if (confirm(t("model.aanzicht.verwijderenVraag", { naam: a.naam }))) verwijderAanzicht(a.id);
                  }}>
                  <Icoon id="edit.delete" />
                </button>
              </div>
            ))}

            {aanzichtNu && (
              <div className="model-overnemen model-aanzicht-detail" data-aanzicht-detail={aanzichtNu.id}>
                <label>
                  <span>{t("model.aanzicht.naam")}</span>
                  <input type="text" value={aanzichtNu.naam} onChange={(e) => hernoemAanzicht(aanzichtNu.id, e.target.value)}
                    onBlur={(e) => {
                      if (!e.target.value.trim()) hernoemAanzicht(aanzichtNu.id, t("model.aanzicht.naamloos", { nr: aanzichten.indexOf(aanzichtNu) + 1 }));
                    }} />
                </label>
                <p className="model-kopje">{t("model.aanzicht.inUitdraai")}</p>
                {metAanzicht.length === 0 && <p className="panel-placeholder">{t("model.aanzicht.geenBladen")}</p>}
                {metAanzicht.map((b) => (
                  <div key={b.id} className="model-rij" data-blad={b.id}>
                    <button type="button" className="model-blad" title={t("model.openBlad")} onClick={() => selecteer(b.id)}>
                      <Icoon id="data.table" />
                      <span className="model-keuze-naam">{b.naam}</span>
                    </button>
                    <button type="button" className="model-knop" title={t("model.aanzicht.vanBlad")} aria-label={t("model.aanzicht.vanBlad")}
                      onClick={() => zetBladAanzichten(b.id, (b.aanzichten ?? []).filter((id) => id !== aanzichtNu.id))}>
                      <Icoon id="edit.delete" />
                    </button>
                  </div>
                ))}
                {zonderAanzicht.length > 0 && (
                  <select className="model-kies-blad" value="" aria-label={t("model.aanzicht.bijBlad")}
                    onChange={(e) => {
                      const blad = bladen.find((b) => b.id === e.target.value);
                      if (blad) zetBladAanzichten(blad.id, [...(blad.aanzichten ?? []), aanzichtNu.id]);
                    }}>
                    <option value="" disabled>{t("model.aanzicht.bijBlad")}</option>
                    {zonderAanzicht.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}
                  </select>
                )}
                {/* Op een plek in de tekst van een blad: de regel `@aanzicht` (aanzichtBlok.ts). */}
                {bladen.length > 0 && (
                  <select className="model-kies-blad" value="" aria-label={t("model.aanzicht.inTekst")} title={t("model.aanzicht.inTekstUitleg")}
                    onChange={(e) => {
                      const blad = bladen.find((b) => b.id === e.target.value);
                      if (!blad) return;
                      zetBron(blad.id, `${blad.source.replace(/\s+$/, "")}\n\n${aanzichtRegel(aanzichtNu.naam, i18n.language)}\n`);
                      selecteer(blad.id);
                    }}>
                    <option value="" disabled>{t("model.aanzicht.inTekst")}</option>
                    {bladen.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}
                  </select>
                )}
              </div>
            )}
          </Sectie>
        )}
      </aside>
    </div>
  );
}
