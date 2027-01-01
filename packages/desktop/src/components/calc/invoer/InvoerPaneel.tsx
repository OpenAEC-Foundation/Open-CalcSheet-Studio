import { memo, useEffect, useId, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { celVerwijzingTekst, eenheidInBeeld, invoerNaarBron, leesCelVerwijzing, leesVerwijzing, type CelVerwijzing } from "@ifc-calc/core";
import ThemedSelect from "../../ThemedSelect";
import Icoon from "../../Icoon";
import { toetsOpnieuw } from "../../../rekenen/femToetsing";
import KostenVenster from "../KostenVenster";
import { Kop, UitkomstKop } from "../designerKit";
import { useActiefExemplaar, useProjectScope } from "../../../store/actiefBlad";
import { useProjectStore, type Exemplaar } from "../../../store/projectStore";
import { bewaarOpenWerkmappen, isSpreadsheetBlad } from "../../../store/spreadsheetBlad";
import { useDoorrekening } from "../../../rekenen/doorrekening";
import { inVeldEenheid, isKoppelBron, uitkomstenVan, verwijstNaar } from "../../../rekenen/bladUitkomsten";
import { evalOptiesVan } from "../../../store/projectEenheden";
import { projectTekstVan } from "../../../store/projectBlad";
import { leesCel, werkbladNamen } from "../../../rekenen/spreadsheetCellen";
import { inBeeld, leesGetypt, naamDelen, pauzeVoor, platTekst, type BladInvoer, type PaneelVeld, type TekstDeel } from "./velden";
import { useInvoerWachtrij } from "./useInvoerWachtrij";
import type { InvoerWachtrij } from "./wachtrij";
import { IN_TEKENING, tabVan, VLOER_TABS, type VloerTab } from "./vloerOpPalen";
import BladBeeld from "./BladBeeld";
import { beeldenVan } from "../../keuze/beelden";
import KeuzePlaatjes from "../../keuze/KeuzePlaatjes";
import GroepOverzicht from "../GroepOverzicht";
import { useVariantenWeergave } from "../../../store/variantenWeergave";
import { heeftBladBeeld } from "./bladTekeningen";
import "../../ThemedSelect.css";
import "../VoetplaatDesigner.css";
import "./InvoerPaneel.css";

/**
 * Het invoerscherm van een rekenblad zonder eigen parametrisch beeld: alle invoervelden
 * die het blad nu toont als formulier, onder de koppen van het blad. Zo heeft elk blad en
 * elke module, ook uit de modulebibliotheek, een plek voor "gewoon getallen" naast de
 * uitwerking.
 *
 * De velden komen uit dezelfde doorrekening als de uitwerking (rekenen/doorrekening.ts,
 * invoer/velden.ts). Wat je typt gaat pas naar het blad als je het veld verlaat, op Enter
 * drukt of even wacht (wachtrij.ts): een blad dat Open FEM Studio laat rekenen, rekent
 * dan niet bij elke toetsaanslag. De kop toont of er gerekend wordt, en anders de
 * uitkomst van het blad.
 *
 * Heeft het blad zelf een tekening met maten van zijn invoervelden, dan staat die erboven en
 * wijzig je de maten in de tekening (BladBeeld.tsx).
 *
 * Een module kan er een beeld boven krijgen dat de invoer volgt (`Beeld`, zie
 * invoerScherm.tsx). Dat beeld leest ook wat er nog wacht, en beweegt dus meteen mee.
 */

/** Wat een beeld boven het formulier krijgt. */
export interface BeeldProps {
  /** De rekentekst van het blad: daaruit de eenheden en standaardwaarden van de velden. */
  source: string;
  /** Wat er voor een veld is ingevuld, in de eenheid van het blad; wat nog wacht, gaat voor wat is opgeslagen. */
  lees: (naam: string) => string | undefined;
  /** Zet een waarde meteen in het blad: een maat die in de tekening is gewijzigd. */
  zet: (naam: string, waarde: string) => void;
  /** De getallen van de laatste doorrekening, voor wat het blad zelf bepaalt. */
  getallen?: Record<string, number>;
}

/**
 * Vanaf deze paneelbreedte staat het beeld naast het formulier in plaats van erboven: op
 * een scherm van 1920 breed is het paneel ongeveer 840. Het venster waarmee de app opent
 * (1280 × 800, paneel 518) houdt het beeld boven het formulier.
 */
const BREED_PANEEL = 780;

/**
 * De hoogte van het beeld boven het formulier: de helft van wat er onder de kop en boven de
 * voetregel is, met een onder- en bovengrens. Niet hoger dan de breedte benut: twee
 * tekeningen naast elkaar worden in een smal paneel niet groter van meer hoogte. In px en
 * niet in procenten: het vak van de tekeningen wordt opgemeten, en een hoogte die van de
 * inhoud afhangt zou dan meebewegen.
 */
function beeldHoogte(paneel: { b: number; h: number }, eenBeeld = false): number {
  // Eén tekening benut de hele breedte en mag dus hoger zijn dan twee naast elkaar.
  const hoogstens = eenBeeld ? Math.min(460, paneel.b * 0.7) : Math.min(340, paneel.b / 2 + 8);
  return Math.round(Math.min(hoogstens, Math.max(200, (paneel.h - 80) * (eenBeeld ? 0.62 : 0.5))));
}

function Naam({ naam }: { naam: string }) {
  const { basis, index } = naamDelen(naam);
  return (
    <span className="ip-symbool">
      {basis}
      {index && <sub>{index}</sub>}
    </span>
  );
}

function Tekst({ delen }: { delen: readonly TekstDeel[] }) {
  return (
    <>
      {delen.map((d, i) =>
        d.stand === "sub" ? <sub key={i}>{d.tekst}</sub> : d.stand === "sup" ? <sup key={i}>{d.tekst}</sup> : <span key={i}>{d.tekst}</span>,
      )}
    </>
  );
}

/** Een spreadsheet-blad van het project waaruit een veld een cel kan nemen. */
interface CelBron {
  ref: string;
  naam: string;
  data: string | undefined;
}

/** Een getal uit een cel in de taal van de app, met de eenheid erachter als die er is. */
function getalTekst(n: number, eenheid: string, taal: string): string {
  const tekst = n.toLocaleString(taal.startsWith("nl") ? "nl-NL" : "en-GB", { maximumSignificantDigits: 8 });
  return eenheid ? `${tekst} ${eenheid}` : tekst;
}

const CEL_RE = /^\$?([A-Za-z]{1,3})\$?([1-9][0-9]{0,6})$/;

/**
 * Kiest een cel uit een spreadsheet-blad van het project voor een invoerveld: het blad,
 * het werkblad, de cel en de eenheid van het getal in de cel. Toont wat er nu in de cel
 * staat. `Koppelen` zet de verwijzing (`#3.Blad1!B4 kN`) als waarde van het veld.
 */
function CelKiezer({ veld, bronnen, huidig, kies, sluit }: {
  veld: PaneelVeld;
  bronnen: readonly CelBron[];
  huidig: CelVerwijzing | null;
  kies: (tekst: string) => void;
  sluit: () => void;
}) {
  const { t, i18n } = useTranslation("beelden");
  const [ref, setRef] = useState(() => (huidig && bronnen.some((b) => b.ref === huidig.ref) ? huidig.ref : bronnen[0]?.ref ?? ""));
  const bron = bronnen.find((b) => b.ref === ref);
  const namen = useMemo(() => werkbladNamen(bron?.data) ?? [], [bron?.data]);
  const [blad, setBlad] = useState(() => huidig?.blad ?? "");
  const gekozenBlad = namen.includes(blad) ? blad : namen[0] ?? "";
  const [cel, setCel] = useState(() => huidig?.cel ?? "A1");
  const [eenheid, setEenheid] = useState(() => huidig?.eenheid ?? "");
  const adres = cel.trim().match(CEL_RE);
  const celAdres = adres ? `${adres[1].toUpperCase()}${adres[2]}` : null;
  const inDeCel = bron && gekozenBlad && celAdres ? leesCel(bron.data, gekozenBlad, celAdres) : null;
  const klaar = !!bron && !!gekozenBlad && !!celAdres;
  const id = useId();
  return (
    <div className="ip-kiezer" role="group" aria-label={t("invoer.koppeling.titel")}>
      <div className="ip-kiezer-kop">{t("invoer.koppeling.titel")}</div>
      <span className="ip-kiezer-naam">{t("invoer.koppeling.spreadsheet")}</span>
      <ThemedSelect value={ref} options={bronnen.map((b) => ({ value: b.ref, label: `${b.naam} (#${b.ref})` }))} onChange={setRef} />
      <span className="ip-kiezer-naam">{t("invoer.koppeling.werkblad")}</span>
      <ThemedSelect value={gekozenBlad} options={namen.map((n) => ({ value: n, label: n }))} onChange={setBlad} />
      <label className="ip-kiezer-naam" htmlFor={`${id}-cel`}>{t("invoer.koppeling.cel")}</label>
      <input
        id={`${id}-cel`}
        className={celAdres ? "oa-field ip-veld" : "oa-field ip-veld ip-fout"}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={cel}
        title={celAdres ? undefined : t("invoer.koppeling.celOngeldig")}
        aria-invalid={celAdres ? undefined : true}
        onChange={(e) => setCel(e.target.value)}
      />
      <label className="ip-kiezer-naam" htmlFor={`${id}-eenheid`}>{t("invoer.koppeling.eenheid")}</label>
      <input
        id={`${id}-eenheid`}
        className="oa-field ip-veld"
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={eenheid}
        placeholder={veld.eenheid}
        onChange={(e) => setEenheid(e.target.value)}
      />
      <p className="ip-kiezer-uitleg">
        {veld.eenheid ? t("invoer.koppeling.metVeldEenheid", { eenheid: eenheidInBeeld(veld.eenheid) }) : t("invoer.koppeling.zonderEenheid")}
      </p>
      {inDeCel !== null && (
        <p className={typeof inDeCel === "number" ? "ip-kiezer-waarde" : "ip-kiezer-waarde ip-koppeling-fout"}>
          {typeof inDeCel === "number"
            ? t("invoer.koppeling.inDeCel", { waarde: getalTekst(inDeCel, eenheid.trim() || veld.eenheid, i18n.language) })
            : t(`invoer.koppeling.fout.${inDeCel.fout}`, { detail: inDeCel.detail ?? "" })}
        </p>
      )}
      <div className="ip-kiezer-knoppen">
        <button
          type="button"
          className="oa-button settings-btn"
          disabled={!klaar}
          onClick={() => {
            if (!klaar) return;
            kies(celVerwijzingTekst({ ref, blad: gekozenBlad, cel: celAdres!, eenheid: eenheid.trim() }));
          }}
        >
          {t("invoer.koppeling.koppel")}
        </button>
        <button type="button" className="oa-button settings-btn settings-btn-secondary" onClick={sluit}>
          {t("invoer.koppeling.annuleer")}
        </button>
      </div>
    </div>
  );
}

/**
 * Onder een veld dat aan een cel gekoppeld is: waar de waarde vandaan komt, en de waarde
 * waarmee het blad rekende of waarom het niet rekende. Met de knop om de koppeling los te
 * maken; het veld houdt dan het laatste getal uit de cel.
 */
function Koppeling({ veld, cel, bronnen, rij }: { veld: PaneelVeld; cel: CelVerwijzing; bronnen: readonly CelBron[]; rij: InvoerWachtrij }) {
  const { t } = useTranslation("beelden");
  const bron = bronnen.find((b) => b.ref === cel.ref);
  const plek = celVerwijzingTekst({ ...cel, eenheid: "" }).replace(/^#[^.]+\./, "");
  const k = veld.koppeling;
  const verwijder = () => {
    const w = bron ? leesCel(bron.data, cel.blad, cel.cel) : null;
    let waarde = "";
    if (typeof w === "number") {
      const tekst = cel.eenheid ? `${w} ${cel.eenheid}` : String(w);
      if (!veld.eenheid) waarde = cel.eenheid ? "" : tekst;
      else {
        const terug = invoerNaarBron(tekst, veld.eenheid, veld.eenheid);
        waarde = "waarde" in terug ? terug.waarde : "";
      }
    }
    rij.zetNu(veld.naam, waarde);
  };
  return (
    <div className="ip-koppeling">
      <span className="ip-koppeling-bron" title={celVerwijzingTekst(cel)}>
        {t("invoer.koppeling.bron", { blad: bron?.naam ?? t("invoer.koppeling.onbekendBlad", { ref: cel.ref }), cel: plek })}
      </span>
      {k?.fout !== undefined ? (
        <span className="ip-koppeling-fout" role="alert">{k.fout}</span>
      ) : k?.waarde !== undefined ? (
        <span className="ip-koppeling-waarde">= {k.waarde}</span>
      ) : null}
      <button type="button" className="ip-koppeling-los" onClick={verwijder} title={t("invoer.koppeling.verwijderUitleg")}>
        {t("invoer.koppeling.verwijder")}
      </button>
    </div>
  );
}

/** Een rekenblad van het project waarvan een veld een uitkomst kan nemen. */
interface BladBron {
  ref: string;
  naam: string;
}

/**
 * Kiest een uitkomst van een ander rekenblad voor een invoerveld: het blad, dan een van
 * zijn uitkomsten waarvan de eenheid bij het veld past, met de waarde waarmee het veld dan
 * rekent. `Koppelen` zet de verwijzing (`#2.L`) als waarde van het veld.
 */
function UitkomstKiezer({ veld, bladen, huidig, kies, sluit }: {
  veld: PaneelVeld;
  bladen: readonly BladBron[];
  huidig: { ref: string; naam: string } | null;
  kies: (tekst: string) => void;
  sluit: () => void;
}) {
  const { t, i18n } = useTranslation("beelden");
  const [ref, setRef] = useState(() => (huidig && bladen.some((b) => b.ref === huidig.ref) ? huidig.ref : bladen[0]?.ref ?? ""));
  const gegevens = useProjectStore((s) => s.gegevens);
  const belastingen = useProjectStore((s) => s.rapport.belastingen);
  const rapportTaal = useProjectStore((s) => s.rapport.taal);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const scope = useProjectScope();
  const blad = exemplaren.find((e) => e.ref === ref);
  // De uitkomsten van het gekozen blad, alleen die waarvan de eenheid bij dit veld past.
  const passend = useMemo(() => {
    if (!blad) return [];
    const project = projectTekstVan(gegevens, belastingen, rapportTaal, exemplaren);
    const opties = { ...evalOptiesVan(gegevens), ...(project ? { project } : {}) };
    return uitkomstenVan(blad, exemplaren, scope, opties)
      .map((u) => ({ u, inVeld: inVeldEenheid(u, veld.eenheid) }))
      .filter((x): x is { u: (typeof x)["u"]; inVeld: string } => x.inVeld !== null);
  }, [blad, exemplaren, gegevens, belastingen, rapportTaal, scope, veld.eenheid]);
  const [naam, setNaam] = useState(() => huidig?.naam ?? "");
  const gekozen = passend.find((x) => x.u.naam === naam) ?? passend[0];
  const label = (x: (typeof passend)[number]) => {
    const w = getalTekst(x.u.waarde, eenheidInBeeld(x.u.eenheid), i18n.language);
    return `${x.u.naam} = ${w}${x.u.invoer ? ` (${t("invoer.koppeling.invoerVeld")})` : ""}`;
  };
  return (
    <div className="ip-kiezer" role="group" aria-label={t("invoer.koppeling.titelBlad")}>
      <div className="ip-kiezer-kop">{t("invoer.koppeling.titelBlad")}</div>
      <span className="ip-kiezer-naam">{t("invoer.koppeling.blad")}</span>
      <ThemedSelect value={ref} options={bladen.map((b) => ({ value: b.ref, label: `${b.naam} (#${b.ref})` }))} onChange={(r) => { setRef(r); setNaam(""); }} />
      <span className="ip-kiezer-naam">{t("invoer.koppeling.uitkomst")}</span>
      {passend.length > 0 ? (
        <ThemedSelect value={gekozen?.u.naam ?? ""} options={passend.map((x) => ({ value: x.u.naam, label: label(x) }))} onChange={setNaam} />
      ) : (
        <span className="ip-kiezer-waarde ip-koppeling-fout">
          {veld.eenheid ? t("invoer.koppeling.geenUitkomst", { eenheid: eenheidInBeeld(veld.eenheid) }) : t("invoer.koppeling.geenUitkomstZonder")}
        </span>
      )}
      {gekozen && (
        <p className="ip-kiezer-waarde">
          {t("invoer.koppeling.rekentMet", { waarde: getalTekst(parseFloat(gekozen.inVeld), eenheidInBeeld(veld.eenheid), i18n.language) })}
        </p>
      )}
      <p className="ip-kiezer-uitleg">{t("invoer.koppeling.bladUitleg")}</p>
      <div className="ip-kiezer-knoppen">
        <button type="button" className="oa-button settings-btn" disabled={!gekozen} onClick={() => gekozen && kies(`#${ref}.${gekozen.u.naam}`)}>
          {t("invoer.koppeling.koppel")}
        </button>
        <button type="button" className="oa-button settings-btn settings-btn-secondary" onClick={sluit}>
          {t("invoer.koppeling.annuleer")}
        </button>
      </div>
    </div>
  );
}

/**
 * Onder een veld dat een uitkomst van een ander blad neemt: welk blad en welke uitkomst, en
 * de waarde waarmee het blad rekende, of waarom die er niet is (dan rekent het veld met zijn
 * standaardwaarde). Met de knop om de koppeling los te maken: het veld houdt dan het getal.
 */
function BladKoppeling({ veld, verwijzing, rij }: { veld: PaneelVeld; verwijzing: { ref: string; naam: string }; rij: InvoerWachtrij }) {
  const { t } = useTranslation("beelden");
  const blad = useProjectStore((s) => s.exemplaren.find((e) => e.ref === verwijzing.ref));
  const k = veld.koppeling;
  const verwijder = () => {
    let waarde = "";
    if (k?.waarde !== undefined) {
      const terug = veld.eenheid ? invoerNaarBron(k.waarde, veld.eenheid, veld.eenheid) : { waarde: k.waarde };
      if ("waarde" in terug && !Number.isNaN(parseFloat(terug.waarde))) waarde = terug.waarde;
    }
    rij.zetNu(veld.naam, waarde);
  };
  return (
    <div className="ip-koppeling">
      <span className="ip-koppeling-bron" title={`#${verwijzing.ref}.${verwijzing.naam}`}>
        {t("invoer.koppeling.bronBlad", { blad: blad?.naam ?? t("invoer.koppeling.onbekendBlad", { ref: verwijzing.ref }), naam: verwijzing.naam })}
      </span>
      {k?.melding !== undefined ? (
        <span className="ip-koppeling-fout" role="alert">{t("invoer.koppeling.nietGevonden", { standaard: `${veld.standaard} ${eenheidInBeeld(veld.toonEenheid)}`.trim() })}</span>
      ) : k?.waarde !== undefined ? (
        <span className="ip-koppeling-waarde">= {k.waarde}</span>
      ) : null}
      <button type="button" className="ip-koppeling-los" onClick={verwijder} title={t("invoer.koppeling.verwijderUitlegBlad")}>
        {t("invoer.koppeling.verwijder")}
      </button>
    </div>
  );
}

/** Een `?`-veld: naam, toelichting, het getal en de eenheid. */
const GetalVeld = memo(function GetalVeld({ veld, opgeslagen, rij, bronnen, bladen }: {
  veld: PaneelVeld;
  opgeslagen: string | undefined;
  rij: InvoerWachtrij;
  bronnen: readonly CelBron[];
  bladen: readonly BladBron[];
}) {
  const { t } = useTranslation("beelden");
  const id = useId();
  const [kiezen, setKiezen] = useState(false);
  const cel = opgeslagen !== undefined ? leesCelVerwijzing(opgeslagen) : null;
  const verwijzing = opgeslagen !== undefined && !cel ? leesVerwijzing(opgeslagen.trim()) : null;
  // Welke kiezer open gaat: een uitkomst van een rekenblad, of een cel uit een spreadsheet.
  const [soort, setSoort] = useState<"blad" | "cel">(() => (cel || bladen.length === 0 ? "cel" : "blad"));
  const kanKoppelen = bronnen.length > 0 || bladen.length > 0;
  // Wat er staat zolang niemand typt. Tijdens het typen blijft staan wat er getypt is:
  // teruggerekend en weer omgezet zou "12," halverwege "12" worden.
  const rust = inBeeld(veld, opgeslagen);
  const [tekst, setTekst] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const wijzig = (nieuw: string) => {
    setTekst(nieuw);
    // Terug naar wat er stond: de opgeslagen waarde houden. Anders wordt 4500 mm in een
    // veld in inch na één keer typen 4499,99.
    if (nieuw.trim() === rust.trim()) {
      setFout(null);
      rij.vergeet(veld.naam);
      return;
    }
    const terug = leesGetypt(veld, nieuw);
    if ("fout" in terug) {
      setFout(terug.fout);
      rij.houdTegen(veld.naam);
    } else {
      setFout(null);
      rij.typ(veld.naam, terug.waarde);
    }
  };
  const toelichting = platTekst(veld.label);
  return (
    <>
    <div className="ip-rij">
      <label className="ip-naam" htmlFor={id} title={veld.toonNaam}>
        <Naam naam={veld.toonNaam} />
      </label>
      <span className="ip-label" title={toelichting || undefined}>
        <Tekst delen={veld.label} />
      </span>
      <input
        id={id}
        className={fout ? "oa-field ip-veld ip-fout" : "oa-field ip-veld"}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={tekst ?? rust}
        placeholder={veld.standaard}
        title={fout ?? undefined}
        aria-invalid={fout ? true : undefined}
        onFocus={() => setTekst(rust)}
        onChange={(e) => wijzig(e.target.value)}
        onBlur={() => {
          rij.verlaat(veld.naam);
          setTekst(null);
          setFout(null);
        }}
        onKeyDown={(e) => {
          // Enter stuurt meteen. Ctrl+S ook: opslaan hoort te bewaren wat er staat, niet wat
          // er stond vóór de pauze om was (de sneltoets zelf handelt useSneltoetsen af).
          if (e.key === "Enter" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s")) rij.verlaat(veld.naam);
          if (e.key === "Escape") {
            rij.vergeet(veld.naam);
            setTekst(rust);
            setFout(null);
          }
        }}
      />
      <span className="ip-eenheid">{eenheidInBeeld(veld.toonEenheid)}</span>
      {kanKoppelen || cel || verwijzing ? (
        <button
          type="button"
          className={kiezen || cel || verwijzing ? "ip-koppel ip-koppel-aan" : "ip-koppel"}
          title={t("invoer.koppeling.knop")}
          aria-label={t("invoer.koppeling.knop")}
          aria-expanded={kiezen}
          onClick={() => {
            // Wat nog in een open spreadsheet staat eerst naar het project, zodat de kiezer de laatste cellen leest.
            if (!kiezen) void bewaarOpenWerkmappen();
            setKiezen((open) => !open);
          }}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M6.5 9.5l3-3M7 4.5l1.2-1.2a2.5 2.5 0 013.5 3.5L10.5 8M9 11.5l-1.2 1.2a2.5 2.5 0 01-3.5-3.5L5.5 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
      ) : (
        <span />
      )}
    </div>
    {cel && <Koppeling veld={veld} cel={cel} bronnen={bronnen} rij={rij} />}
    {verwijzing && <BladKoppeling veld={veld} verwijzing={verwijzing} rij={rij} />}
    {kiezen && (
      <>
        {bladen.length > 0 && bronnen.length > 0 && (
          <div className="ip-kiezer-soort" role="tablist" aria-label={t("invoer.koppeling.knop")}>
            <button type="button" role="tab" aria-selected={soort === "blad"} className={soort === "blad" ? "ip-soort ip-soort-aan" : "ip-soort"} onClick={() => setSoort("blad")}>
              {t("invoer.koppeling.soortBlad")}
            </button>
            <button type="button" role="tab" aria-selected={soort === "cel"} className={soort === "cel" ? "ip-soort ip-soort-aan" : "ip-soort"} onClick={() => setSoort("cel")}>
              {t("invoer.koppeling.soortCel")}
            </button>
          </div>
        )}
        {soort === "blad" && bladen.length > 0 ? (
          <UitkomstKiezer
            veld={veld}
            bladen={bladen}
            huidig={verwijzing}
            kies={(tekst) => {
              setKiezen(false);
              setTekst(null);
              setFout(null);
              rij.zetNu(veld.naam, tekst);
            }}
            sluit={() => setKiezen(false)}
          />
        ) : bronnen.length > 0 ? (
          <CelKiezer
            veld={veld}
            bronnen={bronnen}
            huidig={cel}
            kies={(tekst) => {
              setKiezen(false);
              setTekst(null);
              setFout(null);
              rij.zetNu(veld.naam, tekst);
            }}
            sluit={() => setKiezen(false)}
          />
        ) : (
          <p className="ip-kiezer-uitleg">{t("invoer.koppeling.geenBron")}</p>
        )}
      </>
    )}
    </>
  );
});

/** Een keuzelijst: het label van het blad en de keuzes. Een keuze gaat meteen naar het blad. */
const KeuzeVeld = memo(function KeuzeVeld({ veld, templateId, opgeslagen, rij }: { veld: PaneelVeld; templateId?: string; opgeslagen: string | undefined; rij: InvoerWachtrij }) {
  const keuzes = veld.keuzes.map((k) => ({ value: k.waarde, label: k.tekst }));
  // Overgenomen uit een ander blad: de keuze die daar geldt, met waar hij vandaan komt.
  if (opgeslagen !== undefined && leesVerwijzing(opgeslagen)) {
    const daar = veld.keuzes.find((k) => k.waarde === veld.waarde);
    keuzes.unshift({ value: opgeslagen, label: daar ? `${daar.tekst} (${opgeslagen})` : opgeslagen });
  }
  const beelden = beeldenVan(templateId, veld.naam);
  if (beelden && keuzes.length === veld.keuzes.length) {
    return (
      <div className="ip-rij ip-plaatjes">
        <span className="ip-label"><Tekst delen={veld.label} /></span>
        <KeuzePlaatjes naam={veld.naam} label={veld.toonNaam} keuzes={veld.keuzes} beelden={beelden} waarde={opgeslagen ?? veld.standaard ?? ""} kies={(waarde) => rij.zetNu(veld.naam, waarde)} />
      </div>
    );
  }
  return (
    <div className="ip-rij ip-keuze">
      <span className="ip-label" title={veld.toonNaam}>
        <Tekst delen={veld.label} />
      </span>
      <ThemedSelect
        value={opgeslagen ?? veld.standaard}
        options={keuzes}
        onChange={(waarde) => rij.zetNu(veld.naam, waarde)}
      />
    </div>
  );
});

/** Het eerste `@kosten`-blok van een blad: zijn symbool en zijn tekst, voor het subscherm Kostenrecept. */
function kostenBlokIn(bron: string): { symbool: string; tekst: string; voor: string } | null {
  const m = /^[ \t]*@kosten[ \t]+(\S+)[^\n]*\n([\s\S]*?)^[ \t]*@end/m.exec(bron);
  return m ? { symbool: m[1], tekst: m[2], voor: bron.slice(0, m.index) } : null;
}

/** Komt deze naam als heel woord in de tekst voor? */
const noemt = (tekst: string, naam: string) => new RegExp(`(^|[^\\p{L}\\p{N}_])${naam.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}_])`, "u").test(tekst);

/** De bronnen van het paaldraagvermogen in de bedrijfsvloer op palen (docs/geotechniek.md). */
const GEO_ADVIES = "3";
const GEO_STUDIO = "1";
const GEO_KERN = "4";
/** De keuze waarbij een eigen blad de paal toetst (de paal onder de vloer in een component). */
const GEO_IN_BLAD = "2";

/** Het blok in de uitwerking dat uit Open Geotechniek Studio leest: zijn hash en of het nog wacht. */
function geoBlokIn(html: string): { hash: string; wacht: boolean } | null {
  const m = /<div class="calc-kern([^"]*)" data-kern="([^"]*)"><p class="calc-kern-kop"><strong>[^<]*<\/strong> — <code>(?:studio_|pile_options)/.exec(html);
  return m && m[2] ? { hash: m[2], wacht: m[1].includes("calc-kern-wacht") } : null;
}

/**
 * De tab Funderingsadvies: de koppeling met het advies in Open Geotechniek Studio, met de paal en het
 * draagvermogen die eruit volgen. Zonder advies rekent de vloer voorlopig met een eigen bron; de
 * velden daarvan staan dichtgeklapt onder de koppeling.
 */
function FunderingTab({ velden, bron, kiesBron, veld, getallen, html, bezig }: {
  velden: readonly PaneelVeld[];
  bron: string | undefined;
  kiesBron: (waarde: string) => void;
  veld: (v: PaneelVeld) => ReactNode;
  getallen: Record<string, number> | undefined;
  html: string;
  bezig: boolean;
}) {
  const { t, i18n } = useTranslation("beelden");
  const keuze = velden.find((v) => v.naam === "rcd_bron");
  const nu = bron ?? keuze?.standaard ?? "0";
  const gekoppeld = nu === GEO_ADVIES || nu === GEO_STUDIO;
  const rekentZelf = gekoppeld || nu === GEO_KERN;
  const inBlad = nu === GEO_IN_BLAD;
  const blok = geoBlokIn(html);
  const gevonden = getallen?.R_cd !== undefined && (!rekentZelf || getallen.z_punt !== undefined);
  const wacht = rekentZelf && (bezig || !!blok?.wacht);
  const getal = (x: number | undefined, eenheid: string, decimalen = 0) =>
    x === undefined || !Number.isFinite(x) ? "–" : `${x.toLocaleString(i18n.language, { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen })} ${eenheid}`.trim();
  const uc = getallen?.UC_Rcd;
  const soort = inBlad || wacht ? "info" : !gevonden ? "warning" : uc === undefined ? "info" : uc <= 1 ? "success" : "error";
  const kop = gekoppeld ? (gevonden || wacht ? "gekoppeld" : "nietGevonden") : "los";
  const uitleg = gekoppeld ? kop : nu === GEO_KERN ? "losKern" : inBlad ? "losBlad" : "losZelf";
  return (
    <div className="ip-advies">
      <section className={`ip-advies-kaart ${kop}`}>
        <Icoon id="onderdeel.paal" uit="rapport" />
        <div>
          <h3>{t(`invoer.advies.${kop}`)}</h3>
          <p>{t(`invoer.advies.${uitleg}Uitleg`)}</p>
        </div>
        <div className="ip-advies-knoppen">
          {gekoppeld ? (
            <>
              <button type="button" className="oa-button" data-geo-opnieuw disabled={!blok || wacht} onClick={() => blok && toetsOpnieuw(blok.hash)}>
                <Icoon id="calculation.recalculate" uit="calculations" />{t("invoer.sub.geoOpnieuw")}
              </button>
              <button type="button" className="oa-button oa-button--ghost" onClick={() => kiesBron(GEO_KERN)}>{t("invoer.advies.ontkoppel")}</button>
            </>
          ) : (
            <button type="button" className="oa-button oa-button--primary" data-geo-koppel onClick={() => kiesBron(GEO_ADVIES)}>{t("invoer.advies.koppel")}</button>
          )}
        </div>
      </section>

      <div className={`oa-banner oa-banner--${soort}`} role="status">
        <Icoon id={`status.${soort}`} />
        <span>
          {inBlad ? t("invoer.sub.geoInBlad") : wacht ? t("invoer.sub.geoBezig") : !gevonden ? t(nu === GEO_KERN ? "invoer.sub.geoKernNiet" : "invoer.sub.geoNiet") : uc === undefined ? t("invoer.sub.kostenNog") : (
            <><b>{t(uc <= 1 ? "invoer.sub.voldoet" : "invoer.sub.voldoetNiet")}</b> {t("invoer.sub.geoOordeel", { reactie: getal(getallen?.R_paal, "kN"), uc: getal(uc, "", 2) })}</>
          )}
        </span>
      </div>
      {!inBlad && (
        <div className="ip-advies-uitkomst">
          <div className="oa-property"><span>{t("invoer.sub.geoRcd")}</span><span>{getal(gevonden ? getallen?.R_cd : undefined, "kN")}</span></div>
          <div className="oa-property"><span>{t("invoer.sub.geoMaat")}</span><span>{getal(gevonden ? getallen?.b_p || getallen?.d_pl : undefined, "mm")}</span></div>
          <div className="oa-property"><span>{t("invoer.sub.geoPunt")}</span><span>{getallen?.z_punt !== undefined ? `NAP ${getal(getallen.z_punt, "m", 2)}` : "–"}</span></div>
          {nu === GEO_STUDIO && <div className="oa-property"><span>{t("invoer.sub.geoVeer")}</span><span>{getal(getallen?.k_geo, "MN/m")}</span></div>}
        </div>
      )}

      <details className="ip-meer">
        <summary>{t(gekoppeld ? "invoer.advies.keuzePaal" : "invoer.advies.zonder")}</summary>
        <div className="ip-groep">{velden.map(veld)}</div>
      </details>
    </div>
  );
}

function Paneel({ exemplaar, Beeld }: { exemplaar: Exemplaar; Beeld?: ComponentType<BeeldProps> }) {
  const { t, i18n } = useTranslation("beelden");
  const scope = useProjectScope();
  const { doorrekening, bezig } = useDoorrekening(exemplaar.id, exemplaar.source, exemplaar.waarden, scope, exemplaar.naam);
  // De spreadsheet-bladen van het project: daaruit kan een veld een cel nemen.
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const bronnen = useMemo<CelBron[]>(
    () => exemplaren.filter((e) => isSpreadsheetBlad(e) && e.ref).map((e) => ({ ref: e.ref!, naam: e.naam, data: e.xlsx?.data })),
    [exemplaren],
  );
  // De andere rekenbladen: daaruit kan een veld een uitkomst nemen. Niet het blad zelf, en
  // geen blad dat (via via) naar dit blad verwijst: dat zou een kring geven.
  const bladen = useMemo<BladBron[]>(
    () =>
      exemplaren
        .filter((e) => e.id !== exemplaar.id && isKoppelBron(e) && !(exemplaar.ref && verwijstNaar(e, exemplaar.ref, exemplaren)))
        .map((e) => ({ ref: e.ref!, naam: e.naam })),
    [exemplaren, exemplaar.id, exemplaar.ref],
  );
  const rij = useInvoerWachtrij(exemplaar.id, pauzeVoor(exemplaar.source));
  const [toonBeeld, setToonBeeld] = useState(true);

  // De velden van de laatste doorrekening die ze had: een fout in de rekentekst, halverwege
  // het typen in de editor ernaast, laat het formulier staan.
  const laatste = useRef<BladInvoer | null>(null);
  if (doorrekening?.invoer) laatste.current = doorrekening.invoer;
  const invoer = laatste.current;

  // De maat van het hele paneel bepaalt de indeling: het beeld boven of naast het formulier.
  const paneelRef = useRef<HTMLDivElement>(null);
  const [maat, setMaat] = useState({ b: 518, h: 540 });
  const breed = maat.b >= BREED_PANEEL;
  useEffect(() => {
    const el = paneelRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setMaat({ b: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wat er te melden is, in volgorde: er wacht invoer, Open FEM Studio rekent, het blad rekent.
  // Zolang er gerekend wordt, zegt de vorige uitkomst nog of FEM Studio bezig was.
  const titel = doorrekening?.uitkomst?.resultaat.titel || exemplaar.naam;
  const status = rij.aantal > 0 ? t("invoer.wacht") : invoer?.wachtOpFem ? t("invoer.fem") : bezig ? t("invoer.rekent") : null;
  const rekent = rij.aantal === 0 && (bezig || !!invoer?.wachtOpFem);

  const lees = (naam: string) => rij.wacht(naam) ?? exemplaar.waarden[naam];
  // Een veld dat per keuze een andere beginwaarde heeft (de paalkop per paaltype): die van het
  // veld dat er nu staat, niet van het eerste in de tekst.
  const leesInBeeld = (naam: string) => lees(naam) || invoer?.groepen.flatMap((g) => g.velden).find((v) => v.naam === naam && v.toonEenheid === v.eenheid)?.standaard;

  // Het kostenrecept opent vanuit de invoer met een knop, in plaats van als velden tussen de rest.
  const [sub, setSub] = useState<"kosten" | null>(null);
  const optimaliseer = () => {
    useVariantenWeergave.getState().zetWeergave("optimalisatie");
    useVariantenWeergave.getState().zetOpen(true);
  };
  const kosten = useMemo(() => kostenBlokIn(exemplaar.source), [exemplaar.source]);
  // De groep met de prijzen: die waarvan een veld in het kostenblok genoemd wordt.
  const kostenGroep = kosten && invoer ? invoer.groepen.find((g) => g.velden.some((v) => noemt(kosten.tekst, v.naam))) ?? null : null;
  // In het venster: de velden van die groep die vóór het blok staan. Wat erna komt (een keuze
  // die niets met de kosten te maken heeft), blijft in de invoer.
  const kostenVelden = kosten && kostenGroep
    ? kostenGroep.velden.filter((v) => noemt(kosten.voor, v.naam))
    : [];
  // De vloer op palen verdeelt haar invoer over tabs: wat in de tekening staat, staat niet ook in
  // het formulier, en het funderingsadvies heeft een eigen tab.
  const alleVelden = invoer ? invoer.groepen.flatMap((g) => g.velden) : [];
  const metTabs = !!Beeld && alleVelden.some((v) => v.naam === "rcd_bron") && alleVelden.some((v) => v.naam === "ø_o");
  const [tab, setTab] = useState<VloerTab>("vloer");
  const heftruck = (exemplaar.waarden.heftruck ?? "0") !== "0";
  const getallen = doorrekening?.uitkomst?.getallen;
  const euro = (x: number | undefined) => (x === undefined || !Number.isFinite(x) ? null : x.toLocaleString(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const toonVeld = (veld: PaneelVeld) =>
    veld.soort === "keuze" ? (
      <KeuzeVeld key={veld.naam} veld={veld} templateId={exemplaar.templateId} opgeslagen={exemplaar.waarden[veld.naam]} rij={rij} />
    ) : (
      <GetalVeld key={veld.naam} veld={veld} opgeslagen={exemplaar.waarden[veld.naam]} rij={rij} bronnen={bronnen} bladen={bladen} />
    );
  // De tekening van het blad zelf; halverwege het typen, als er even geen uitwerking is, blijft de vorige staan.
  const laatsteHtml = useRef("");
  if (doorrekening?.html && !Beeld) laatsteHtml.current = doorrekening.html;
  const bladBeeld = !Beeld && heeftBladBeeld(laatsteHtml.current);
  const namen = invoer ? invoer.groepen.flatMap((g) => g.velden).filter((v) => v.soort !== "keuze").map((v) => v.naam).join(" ") : "";
  const veldNamen = useMemo(() => new Set(namen.split(" ")), [namen]);
  const kanBeeld = !!Beeld || bladBeeld;
  const metBeeld = kanBeeld && toonBeeld && (!metTabs || tab === "vloer");
  const kostenKnoppen = kosten && (
    <>
      <button type="button" className="oa-tile ip-open" data-sub="kosten" onClick={() => setSub("kosten")}>
        <span><b>{t("invoer.sub.kosten")}</b><small>{t("invoer.sub.kostenUitleg")}</small></span>
        <span className="ip-open-waarde">{euro(getallen?.[kosten.symbool]) ? `€ ${euro(getallen?.[kosten.symbool])}` : t("invoer.sub.kostenNog")}</span>
      </button>
      <button type="button" className="oa-tile ip-open" data-sub="optimaliseren" onClick={optimaliseer}>
        <span><b>{t("invoer.sub.optimaliseren")}</b><small>{t("invoer.sub.optimaliserenUitleg")}</small></span>
      </button>
    </>
  );
  // De groepen van het blad met de velden die op deze tab horen; zonder tabs alles.
  const groepen = !invoer ? [] : invoer.groepen.map((groep) => {
    const vrij = groep === kostenGroep ? groep.velden.filter((v) => !kostenVelden.includes(v)) : groep.velden;
    const namenHier = groep.velden.map((v) => v.naam);
    const velden = !metTabs ? vrij : vrij.filter((v) => !IN_TEKENING.has(v.naam) && tabVan(v.naam, namenHier, heftruck) === tab);
    return { kop: groep.kop, velden, kosten: !metTabs && groep === kostenGroep };
  }).filter((g) => g.velden.length > 0 || g.kosten);

  return (
    <div ref={paneelRef} className={`vd-panel ip-paneel${breed ? " ip-breed" : ""}`}>
      {status ? <Kop titel={titel} badge={status} staat="info" /> : <UitkomstKop titel={titel} uitkomst={doorrekening?.uitkomst ?? null} />}
      <div className={rekent ? "ip-voortgang ip-loopt" : "ip-voortgang"} />
      {metTabs && (
        <div className="oa-tabs ip-tabs" role="tablist" aria-label={t("invoer.tab.titel")}>
          {VLOER_TABS.map((naam) => (
            <button key={naam} type="button" role="tab" data-tab={naam} aria-selected={tab === naam} onClick={() => setTab(naam)}>{t(`invoer.tab.${naam}`)}</button>
          ))}
        </div>
      )}

      <div className={`ip-inhoud${metTabs && tab === "vloer" ? " ip-tekening-eerst" : ""}`}>
        {metBeeld && (
          <div className="ip-beeld" style={breed ? undefined : { flexBasis: metTabs ? Math.max(260, Math.round((maat.h - 110) * 0.62)) : beeldHoogte(maat, bladBeeld) }}>
            {Beeld
              ? <Beeld source={exemplaar.source} getallen={getallen} lees={leesInBeeld} zet={(naam, waarde) => rij.zetNu(naam, waarde)} />
              : <BladBeeld bladId={exemplaar.id} source={exemplaar.source} html={laatsteHtml.current} velden={veldNamen} lees={lees} zet={(naam, waarde) => rij.zetNu(naam, waarde)} />}
          </div>
        )}
        <div className="ip-formulier">
          {(!metTabs || tab === "vloer") && !(metTabs && breed) && <GroepOverzicht ex={exemplaar} />}
          {!invoer ? (
            <p className="ip-leeg">{t("invoer.eerst")}</p>
          ) : invoer.groepen.length === 0 ? (
            <p className="ip-leeg">{t("invoer.geenVelden")}</p>
          ) : metTabs && tab === "fundering" ? (
            <FunderingTab
              velden={groepen.flatMap((g) => g.velden)}
              bron={exemplaar.waarden.rcd_bron}
              kiesBron={(waarde) => rij.zetNu("rcd_bron", waarde)}
              veld={toonVeld}
              getallen={getallen}
              html={doorrekening?.html ?? ""}
              bezig={rekent}
            />
          ) : (
            <div className="ip-groepen">
              {groepen.map((groep, i) => (
                <section key={`${i}-${groep.kop}`} className="ip-groep">
                  {groep.kop && !(metTabs && tab === "vloer") && <div className="vd-ctrl-h">{groep.kop}</div>}
                  {groep.kosten && kostenKnoppen}
                  {groep.velden.map(toonVeld)}
                </section>
              ))}
              {metTabs && tab === "vloer" && <section className="ip-groep">{kostenKnoppen}</section>}
              {metTabs && tab === "overig" && (
                <details className="ip-meer">
                  <summary>{t("invoer.tab.maten")}</summary>
                  <div className="ip-groep">{alleVelden.filter((v) => IN_TEKENING.has(v.naam)).map(toonVeld)}</div>
                </details>
              )}
            </div>
          )}
          {metTabs && breed && tab === "vloer" && <GroepOverzicht ex={exemplaar} />}
        </div>
      </div>

      {sub === "kosten" && kosten && (
        <KostenVenster
          bladId={exemplaar.id}
          bron={exemplaar.source}
          symbool={kosten.symbool}
          invoer={invoer ?? undefined}
          getallen={getallen}
          onSluit={() => setSub(null)}
          boven={kostenGroep ? (
            <div className="ip-sub-velden">
              <div className="vd-ctrl-h">{t("invoer.sub.prijzen")}</div>
              {kostenVelden.map(toonVeld)}
            </div>
          ) : undefined}
        />
      )}
      <div className="vd-foot ip-voet">
        <span title={t("invoer.uitleg")}>{t("invoer.uitleg")}</span>
        {kanBeeld && (!metTabs || tab === "vloer") && (
          <button type="button" className="oa-button settings-btn settings-btn-secondary" onClick={() => setToonBeeld((aan) => !aan)}>
            {toonBeeld ? t("invoer.verbergBeeld") : t("invoer.toonBeeld")}
          </button>
        )}
      </div>
    </div>
  );
}

export default function InvoerPaneel({ Beeld }: { Beeld?: ComponentType<BeeldProps> }) {
  const exemplaar = useActiefExemplaar();
  if (!exemplaar) return null;
  // Per blad een eigen paneel: wat er nog wacht, gaat bij het wisselen naar het blad waar
  // het bij hoort, en een half getypt getal verhuist niet mee naar het volgende blad.
  return <Paneel key={exemplaar.id} exemplaar={exemplaar} Beeld={Beeld} />;
}
