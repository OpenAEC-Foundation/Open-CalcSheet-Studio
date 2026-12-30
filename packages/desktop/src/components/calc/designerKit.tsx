import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import { hoortBij } from "../../templates/vertalingen";
import { useProjectStore } from "../../store/projectStore";
import { useActiefExemplaar, useAlleenLezen, useProjectGetal } from "../../store/actiefBlad";
import { ucTekst, type BladUitkomst } from "./bladResultaat";
import type { BeeldEenheden } from "./beeldEenheden";
import { useBeeldEenheden } from "./useBeeldEenheden";
import { useGekoppeldeInvoer } from "./useGekoppeldeInvoer";

/**
 * Gedeelde bouwstenen voor de parametrische beelden.
 *
 * De eerste designers (voetplaat, spuwer, …) dragen elk hun eigen kopie van
 * dezelfde store-koppeling, ResizeObserver en maat-chips. Voor de reeks nieuwe
 * modules staat dat hier één keer: een hook die de invoer aan de gedeelde
 * load-case-store hangt en het tekengebied opmeet, plus de chips en markers
 * waarmee elk beeld getekend wordt.
 *
 * Bewust géén rekenwerk hier — de nieuwe modules zijn voorlopig alleen visueel;
 * de toetsingen komen per module in het rekenblad.
 */

/** Alles wat een designer nodig heeft om invoer te lezen, te schrijven en te tekenen. */
export interface DesignerCtx {
  /** true zodra de actieve sheet bij deze module hoort. */
  actief: boolean;
  /** Huidige waarde van een invoerveld, met de DEFAULT als terugval. */
  d: (naam: string) => number;
  /** Schrijft een waarde terug naar de gedeelde store (en dus naar het blad). */
  set: (naam: string, waarde: number) => void;
  /** Staat deze waarde hier vast, omdat een ander blad hem uitrekent? */
  vast?: (naam: string) => boolean;
  /** Afmetingen van het tekengebied, bijgehouden door een ResizeObserver. */
  box: { w: number; h: number };
  /** Aan het scrollende tekengebied hangen. */
  wrapRef: React.RefObject<HTMLDivElement | null>;
  /** Naam van het veld dat nu bewerkt wordt (of null). */
  editing: string | null;
  setEditing: (naam: string | null) => void;
  /**
   * Volgt dit project de referentie-uitwerking op de splitspunten, of de norm?
   *
   * Een designer die zelf rekent — voor zijn beeld of voor de u.c. in zijn
   * statusregel — moet dezelfde tak nemen als het rekenblad. Doet hij dat niet,
   * dan staat er in het paneel een ander getal dan in de uitwerking, en dat is
   * precies het soort verschil dat niemand opmerkt. Zie
   * docs/afwijkingen-referentie.md.
   */
  ref: boolean;
  /** Het eenhedenstelsel van het project: wat in beeld staat, rekent om (beeldEenheden.ts). */
  eenheden: BeeldEenheden;
}

export { useBeeldEenheden };

/**
 * Koppelt een module aan het blad dat openstaat: seedt de defaults in dát
 * exemplaar en meet het tekengebied op.
 *
 * De waarden staan per exemplaar, dus seeden is simpel: vul aan wat ontbreekt.
 * In het oude model was er één platte waardenmap voor de hele app en moest een
 * module haar eigen velden forceren, anders erfde ze de waarde van een andere
 * module die toevallig dezelfde variabelenaam gebruikte. Dat kan nu niet meer.
 */
export function useDesigner(marker: string, defaults: Record<string, number>): DesignerCtx {
  // Welk blad getekend wordt: normaal het actieve, in de afdruk het blad dat de
  // context aanwijst. `alleenLezen` houdt daar het schrijven tegen.
  const exemplaar = useActiefExemplaar();
  const alleenLezen = useAlleenLezen();
  const activeId = alleenLezen ? "" : (exemplaar?.id ?? "");
  const invoer = useGekoppeldeInvoer();
  const seedWaarden = useProjectStore((s) => s.seedWaarden);
  const [editing, setEditing] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 640, h: 520 });

  const actief = !!exemplaar && hoortBij(exemplaar.source, marker);
  const ref = Math.round(useProjectGetal("rekenwijze", 1)) === 1;
  const eenheden = useBeeldEenheden();

  useEffect(() => {
    if (!actief) return;
    const seed: Record<string, string> = {};
    for (const [k, v] of Object.entries(defaults)) seed[k] = String(v);
    seedWaarden(activeId, seed);
    // defaults is een moduleconstante; bewust buiten de deps gehouden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actief, activeId, marker, seedWaarden]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setBox({ w: Math.max(220, r.width), h: Math.max(220, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [actief]);

  const vals = invoer.waarden;
  const d = (naam: string): number => {
    const raw = vals[naam];
    const def = defaults[naam] ?? 0;
    if (raw === undefined || raw === "") return def;
    const n = parseFloat(String(raw).replace(",", "."));
    return Number.isFinite(n) ? n : def;
  };
  const set = (naam: string, waarde: number) => invoer.zet(naam, String(waarde));

  return { actief, d, set, vast: invoer.vast, box, wrapRef, editing, setEditing, ref, eenheden };
}

/** Een getal in de notatie van de taal: 1234.5 → "1234,5" in het Nederlands, anders "1234.5". */
export const fmt = (v: number, dec = 0, taal: string | undefined = i18next.language) => {
  const t = (Number.isFinite(v) ? v : 0).toFixed(dec);
  return taal?.startsWith("nl") ? t.replace(".", ",") : t;
};

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Een maat of last in een beeld, in het eenhedenstelsel: wat het chipje toont, wat in
 * het bewerkveld staat, en hoe een getypt getal terug gaat naar het blad. Zonder
 * `eenheid` (of als het stelsel hem niet omrekent) precies zoals het getal in het blad.
 */
function useChip(ctx: DesignerCtx, name: string, value: number, eenheid: string | undefined, dec: number, step: number) {
  const { i18n } = useTranslation("beelden");
  const be = ctx.eenheden;
  const bron = eenheid ?? "";
  const omgerekend = be.doel(bron) !== null;
  const invoer = be.invoer(value, bron);
  const commit = (raw: string) => {
    // Ongewijzigd verlaten: niets schrijven, anders wordt 4500 mm na 177,165 in 4499,99.
    if (raw.trim() !== invoer) {
      const n = be.terug(raw, bron);
      if (n !== null) ctx.set(name, n);
    }
    ctx.setEditing(null);
  };
  return {
    getal: fmt(be.waarde(value, bron), be.decimalen(dec, bron), i18n.language),
    eenheid: be.eenheid(bron),
    omgerekend,
    invoer,
    // De stap van de pijltjes is een stap in de eenheid van het blad; in een andere eenheid vrij.
    stap: omgerekend ? "any" : step,
    commit,
  };
}

/**
 * Klikbare maat — blauw chipje dat bij klikken een invoerveld wordt en de
 * waarde terugschrijft naar de sheet. `eenheid` is de eenheid van de waarde in het
 * blad ("mm", "m"); rekent het stelsel hem om, dan staat de eenheid achter het getal.
 */
export function Dim(props: {
  ctx: DesignerCtx; name: string; value: number; x: number; y: number;
  step?: number; label?: ReactNode; dec?: number; title?: string; eenheid?: string;
  /** Zet de eenheid altijd achter het getal, ook als het stelsel hem niet omrekent. */
  metEenheid?: boolean;
  /** Onderscheidt twee chips van hetzelfde veld in één tekening. */
  id?: string;
  /** Een cel in een tabel: alleen de tekst van het blad, in de letter van de tekening (px). */
  cel?: { tekst: string; grootte: number };
}) {
  const { ctx, name, value, x, y, step = 10, label, dec = 0, title, eenheid, metEenheid, cel, id = props.name } = props;
  const { t } = useTranslation("beelden");
  const isEd = ctx.editing === id;
  const chip = useChip(ctx, name, value, eenheid, dec, step);
  const commit = chip.commit;
  return (
    <div className="vd-dim" style={{ left: x, top: y }}>
      {isEd ? (
        <input className="vd-dim-input" type="number" step={chip.stap} defaultValue={chip.invoer} autoFocus
            onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
            if (e.key === "Escape") ctx.setEditing(null);
          }} />
      ) : (
        <button className={cel ? "vd-dim-num vd-dim-cel" : "vd-dim-num"} style={{ whiteSpace: "nowrap", fontSize: cel?.grootte }}
          title={title ?? t("kit.klikWijzig", { naam: typeof label === "string" ? label : name })}
          onClick={() => { if (!ctx.vast?.(name)) ctx.setEditing(id); }}>
          {cel ? cel.tekst : <>{label ? <>{label}=</> : ""}{chip.getal}{(chip.omgerekend || metEenheid) && chip.eenheid && <small>{/^(deg|°)$/.test(chip.eenheid) ? "°" : ` ${chip.eenheid}`}</small>}</>}
        </button>
      )}
    </div>
  );
}

/**
 * Sleepgreep op het eind van een maatlijn: met de muis versleep je de maat. Tijdens het
 * slepen meldt `onSleep` de nieuwe waarde (afgerond op `step`), zodat de tekening meegaat;
 * bij loslaten schrijft `onKlaar` hem één keer naar het blad. `mmPerPx` is de verandering
 * van de waarde per pixel in de richting van `as`, met teken: negatief als de maat
 * groter wordt naar links of naar boven. De schaal blijft die van het begin van het slepen,
 * ook als de tekening intussen herschaalt.
 */
export function SleepGreep(props: {
  x: number; y: number; as: "x" | "y"; waarde: number; mmPerPx: number;
  step: number; min: number; max?: number; titel: string;
  onSleep: (waarde: number | null) => void; onKlaar: (waarde: number) => void;
}) {
  const { x, y, as, waarde, mmPerPx, step, min, max, titel, onSleep, onKlaar } = props;
  const begin = useRef<{ p: number; w: number; laatst: number } | null>(null);
  const plek = (e: { clientX: number; clientY: number }) => (as === "x" ? e.clientX : e.clientY);
  const stop = () => {
    begin.current = null;
    onSleep(null);
  };
  return (
    <div
      className={`vd-greep vd-greep-${as}`}
      style={{ left: x, top: y }}
      title={titel}
      role="slider"
      aria-valuenow={waarde}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        begin.current = { p: plek(e), w: waarde, laatst: waarde };
        onSleep(waarde);
      }}
      onPointerMove={(e) => {
        const b = begin.current;
        if (!b) return;
        let w = Math.round((b.w + (plek(e) - b.p) * mmPerPx) / step) * step;
        w = Math.max(min, max !== undefined ? Math.min(max, w) : w);
        if (w !== b.laatst) {
          b.laatst = w;
          onSleep(w);
        }
      }}
      onPointerUp={() => {
        const b = begin.current;
        stop();
        if (b && b.laatst !== b.w) onKlaar(b.laatst);
      }}
      onPointerCancel={stop}
      onLostPointerCapture={() => { if (begin.current) stop(); }}
    />
  );
}

/** Klikbare belasting — rood chipje met eenheid. `unit` is de eenheid in het blad ("kN/m"); het stelsel rekent hem om. */
export function Force(props: {
  ctx: DesignerCtx; name: string; value: number; x: number; y: number;
  unit: string; label: string; step?: number; dec?: number;
}) {
  const { ctx, name, value, x, y, unit, label, step = 10, dec = 0 } = props;
  const { t } = useTranslation("beelden");
  const isEd = ctx.editing === name;
  const chip = useChip(ctx, name, value, unit, dec, step);
  const commit = chip.commit;
  return (
    <div className="vd-force" style={{ left: x, top: y }}>
      {isEd ? (
        <input className="vd-dim-input" type="number" step={chip.stap} defaultValue={chip.invoer} autoFocus
            onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
            if (e.key === "Escape") ctx.setEditing(null);
          }} />
      ) : (
        <button className="vd-force-num" style={{ whiteSpace: "nowrap" }}
          title={t("kit.klikWijzig", { naam: name })} onClick={() => { if (!ctx.vast?.(name)) ctx.setEditing(name); }}>
          {label}={chip.getal}<small>{chip.eenheid}</small>
        </button>
      )}
    </div>
  );
}

/**
 * Een getalveld in het paneel van een beeld, in het eenhedenstelsel van het project.
 * `waarde` en `onWijzig` zijn in de eenheid van het blad (`eenheid`); een lege `waarde`
 * (een veld dat terugvalt op de standaard) blijft leeg. Rekent het stelsel de eenheid
 * niet om, dan werkt het veld precies zoals een gewoon getalveld.
 */
export function StelselGetal({ eenheden, eenheid, waarde, onWijzig, step, placeholder, ...rest }: {
  eenheden: BeeldEenheden;
  eenheid: string;
  waarde: number | string;
  /** Het getal in de eenheid van het blad, en als tekst: zonder omrekening precies wat er getypt is. */
  onWijzig: (w: number, tekst: string) => void;
  step?: number;
  /** Een getal rekent mee om; een tekst ("fabrikantgegeven") blijft staan. */
  placeholder?: string | number;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "step" | "placeholder">) {
  // Wat je typt, blijft staan zolang het veld de focus heeft: een tussenstand ("1.", leeg)
  // zou anders meteen terugspringen naar de omgerekende waarde.
  const [tekst, setTekst] = useState<string | null>(null);
  if (eenheden.doel(eenheid) === null) {
    return (
      <input {...rest} type="number" step={step} value={waarde} placeholder={placeholder === undefined ? undefined : String(placeholder)}
        onChange={(e) => onWijzig(parseFloat(e.target.value), e.target.value)} />
    );
  }
  const inBeeld = eenheden.invoer(waarde, eenheid);
  return (
    <input {...rest} type="number" step="any" value={tekst ?? inBeeld}
      placeholder={typeof placeholder === "number" ? eenheden.invoer(placeholder, eenheid) : placeholder}
      onFocus={(e) => { setTekst(inBeeld); rest.onFocus?.(e); }}
      onBlur={(e) => { setTekst(null); rest.onBlur?.(e); }}
      onChange={(e) => {
        setTekst(e.target.value);
        // Leeg: terug naar de standaard, net als in een gewoon getalveld.
        if (e.target.value.trim() === "") { onWijzig(NaN, ""); return; }
        const n = eenheden.terug(e.target.value, eenheid);
        if (n !== null) onWijzig(n, String(n));
      }} />
  );
}

/** Afgeleide maat — grijs en niet klikbaar. */
export function Ro(props: { text: string; x: number; y: number; title?: string; kleur?: string }) {
  return (
    <div className="vd-dim-ro" style={{ left: props.x, top: props.y, color: props.kleur ?? "#6b7280" }}
      title={props.title}>{props.text}</div>
  );
}

/**
 * Maatstreepjes en belastingspunten. `k` maakt de id's uniek per canvas, zodat
 * meerdere aanzichten in één designer elkaars markers niet overschrijven.
 */
export function Defs({ k }: { k: string }) {
  return (
    <defs>
      <marker id={`dk${k}Dim`} markerWidth="10" markerHeight="12" refX="5" refY="6"
        orient="auto-start-reverse" markerUnits="userSpaceOnUse">
        <circle cx="5" cy="6" r="2.4" className="vd-dimarrow" />
      </marker>
      <marker id={`dk${k}Load`} markerWidth="11" markerHeight="9" refX="9" refY="4.5"
        orient="auto" markerUnits="userSpaceOnUse">
        <path d="M1 1 L9 4.5 L1 8 Z" className="vd-loadfill" />
      </marker>
      <linearGradient id={`dk${k}Beton`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#e7e9ec" />
        <stop offset="100%" stopColor="#a9adb4" />
      </linearGradient>
      <linearGradient id={`dk${k}Staal`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#dce8f8" />
        <stop offset="100%" stopColor="#b9cfec" />
      </linearGradient>
    </defs>
  );
}
/** id-helpers die bij `Defs` horen. */
export const dimMark = (k: string) => `url(#dk${k}Dim)`;
export const loadMark = (k: string) => `url(#dk${k}Load)`;
export const betonFill = (k: string) => `url(#dk${k}Beton)`;
export const staalFill = (k: string) => `url(#dk${k}Staal)`;

/** Horizontale maatlijn met streepjes aan beide zijden. */
export function HDim({ k, x0, x1, y, ext }: { k: string; x0: number; x1: number; y: number; ext?: number }) {
  return (
    <g>
      <line x1={x0} y1={y} x2={x1} y2={y} className="vd-dimmeasure"
        markerStart={dimMark(k)} markerEnd={dimMark(k)} />
      {ext !== undefined && (
        <>
          <line x1={x0} y1={y} x2={x0} y2={ext} className="vd-dimext" />
          <line x1={x1} y1={y} x2={x1} y2={ext} className="vd-dimext" />
        </>
      )}
    </g>
  );
}

/** Verticale maatlijn met streepjes aan beide zijden. */
export function VDim({ k, y0, y1, x, ext }: { k: string; y0: number; y1: number; x: number; ext?: number }) {
  return (
    <g>
      <line x1={x} y1={y0} x2={x} y2={y1} className="vd-dimmeasure"
        markerStart={dimMark(k)} markerEnd={dimMark(k)} />
      {ext !== undefined && (
        <>
          <line x1={x} y1={y0} x2={ext} y2={y0} className="vd-dimext" />
          <line x1={x} y1={y1} x2={ext} y2={y1} className="vd-dimext" />
        </>
      )}
    </g>
  );
}

/**
 * Doorsnede van een I-profiel, getekend vanuit het hart. `rechtop` zet het
 * profiel met het lijf verticaal (normale doorsnede), anders liggend.
 */
export function IProfiel(props: {
  cx: number; cy: number; h: number; b: number; tw: number; tf: number; s: number;
  rechtop?: boolean; vulling?: string; lijn?: string;
}) {
  const { cx, cy, h, b, tw, tf, s, rechtop = true, vulling = "#cfe0f5", lijn = "#1e40af" } = props;
  const H = (rechtop ? h : b) * s, B = (rechtop ? b : h) * s;
  const TF = Math.max(1.4, tf * s), TW = Math.max(1.4, tw * s);
  const x0 = cx - B / 2, y0 = cy - H / 2;
  return (
    <g>
      {rechtop ? (
        <>
          <rect x={x0} y={y0} width={B} height={TF} fill={vulling} stroke={lijn} strokeWidth={1.2} />
          <rect x={x0} y={y0 + H - TF} width={B} height={TF} fill={vulling} stroke={lijn} strokeWidth={1.2} />
          <rect x={cx - TW / 2} y={y0 + TF} width={TW} height={H - 2 * TF} fill={vulling} stroke={lijn} strokeWidth={1.2} />
        </>
      ) : (
        <>
          <rect x={x0} y={y0} width={TF} height={H} fill={vulling} stroke={lijn} strokeWidth={1.2} />
          <rect x={x0 + B - TF} y={y0} width={TF} height={H} fill={vulling} stroke={lijn} strokeWidth={1.2} />
          <rect x={x0 + TF} y={cy - TW / 2} width={B - 2 * TF} height={TW} fill={vulling} stroke={lijn} strokeWidth={1.2} />
        </>
      )}
    </g>
  );
}

/** Bout in bovenaanzicht: cirkel met hartkruis. */
export function Bout({ cx, cy, r, kleur = "#1e40af" }: { cx: number; cy: number; r: number; kleur?: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#e8eefb" stroke={kleur} strokeWidth={1.2} />
      <line x1={cx - r * 1.7} y1={cy} x2={cx + r * 1.7} y2={cy} stroke={kleur} strokeWidth={0.7} />
      <line x1={cx} y1={cy - r * 1.7} x2={cx} y2={cy + r * 1.7} stroke={kleur} strokeWidth={0.7} />
    </g>
  );
}

/** Lasdriehoekje met keeldikte-aanduiding, zoals op een werktekening. */
export function Las(props: { x: number; y: number; a: number; hoek?: number; kleur?: string }) {
  const { x, y, a, hoek = 0, kleur = "#1e40af" } = props;
  const g = Math.max(3, a);
  return (
    <g transform={`rotate(${hoek} ${x} ${y})`}>
      <path d={`M ${x} ${y} L ${x} ${y - g} L ${x + g} ${y} Z`} fill={kleur} opacity={0.55} />
    </g>
  );
}

/** Standaard paneelkop met een neutraal (of goed/fout) badge rechts. */
export function Kop({ titel, badge, staat }: { titel: string; badge: ReactNode; staat?: "ok" | "bad" | "info" }) {
  return (
    <div className="vd-head">
      <strong>{titel}</strong>
      <span className={`vd-uc ${staat ?? "info"}`}>{badge}</span>
    </div>
  );
}

/**
 * Paneelkop met de uitkomst van het blad zelf: de maatgevende UC en het
 * oordeel zoals de uitwerking ernaast ze geeft. Het beeld rekent de toetsing
 * dus niet na, en kan het blad niet tegenspreken.
 */
export function UitkomstKop({ titel, uitkomst }: { titel: string; uitkomst: BladUitkomst | null }) {
  const { t, i18n } = useTranslation("beelden");
  const r = uitkomst?.resultaat;
  if (r?.nietGetoetst) return <Kop titel={titel} badge={t("kit.nietGetoetst")} />;
  if (!r || (r.uc === null && r.voldoet === null)) return <Kop titel={titel} badge="—" />;
  return (
    <Kop
      titel={titel}
      staat={r.voldoet === null ? "info" : r.voldoet ? "ok" : "bad"}
      badge={
        <>
          {r.uc !== null && <>UC<sub>max</sub> = {ucTekst(r.uc, i18n.language)} </>}
          {r.voldoet === null ? null : r.voldoet ? t("kit.voldoet") : t("kit.voldoetNiet")}
        </>
      }
    />
  );
}

/**
 * Ja/nee-schakelaar voor de invoerkolom.
 *
 * Vervangt een keuzelijst met twee opties: die vraagt drie handelingen
 * (openklappen, kiezen, sluiten) waar één klik volstaat, en de stand is op
 * afstand niet af te lezen. De schakelaar toont de stand als vorm en kleur,
 * dus ook zonder de tekst te lezen.
 */
export function JaNee({
  label,
  waarde,
  onChange,
}: {
  label: ReactNode;
  waarde: boolean;
  onChange: (v: boolean) => void;
}) {
  const { t } = useTranslation("beelden");
  return (
    <label className="vd-toggle-row">
      <span className="vd-toggle-label">{label}</span>
      <span className="vd-toggle-veld">
        <button
          type="button"
          role="switch"
          aria-checked={waarde}
          className={`vd-toggle${waarde ? " aan" : ""}`}
          onClick={() => onChange(!waarde)}
        >
          <span className="vd-toggle-knop" />
        </button>
        <span className="vd-toggle-stand">{waarde ? t("kit.ja") : t("kit.nee")}</span>
      </span>
    </label>
  );
}

/**
 * Een keuze uit een handvol mogelijkheden, elk met een pictogram.
 *
 * Voor keuzes die je beter ziet dan leest, zoals het statische schema: alle
 * mogelijkheden staan naast elkaar, één klik kiest, en de gekozen tegel is op
 * afstand te herkennen. De volledige omschrijving staat in de tooltip.
 */
export function IconKeuze<T extends number | string>({
  label,
  waarde,
  opties,
  onChange,
}: {
  label: string;
  waarde: T;
  opties: { v: T; label: string; kort: string; icoon: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="vd-iconkeuze">
      <span className="vd-iconkeuze-label">{label}</span>
      <div
        className="vd-iconkeuze-rij"
        role="radiogroup"
        aria-label={label}
        style={{ "--iconkeuze-n": opties.length } as CSSProperties}
      >
        {opties.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            role="radio"
            aria-checked={o.v === waarde}
            className={`vd-iconkeuze-optie${o.v === waarde ? " actief" : ""}`}
            title={o.label}
            onClick={() => onChange(o.v)}
          >
            {o.icoon}
            <span>{o.kort}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export type SchemaSoort = "enkelvoudig" | "overstek" | "tweeveld" | "raveel";

/**
 * Pictogram van een statisch schema, zoals in een tabellenboek: de ligger met
 * zijn opleggingen en de verdeelde belasting erboven. De raveelbalk staat in
 * bovenaanzicht, want die herken je aan de sparing en niet aan de ligger.
 * Alles in currentColor, zodat het pictogram de tekstkleur van de tegel volgt.
 */
export function SchemaIcoon({ soort }: { soort: SchemaSoort }) {
  const y = 12;
  const scharnier = (x: number) => (
    <g key={`s${x}`}>
      <path d={`M${x} ${y + 1} l-4 7 h8 z`} fill="none" />
      <path d={`M${x - 6} ${y + 9} h12 M${x - 5} ${y + 12} l2 -3 M${x - 1} ${y + 12} l2 -3 M${x + 3} ${y + 12} l2 -3`} strokeWidth={0.9} />
    </g>
  );
  const rol = (x: number) => (
    <g key={`r${x}`}>
      <path d={`M${x} ${y + 1} l-4 7 h8 z`} fill="none" />
      <path d={`M${x - 6} ${y + 11} h12`} />
    </g>
  );
  const last = (x0: number, x1: number) => {
    const pijlen: string[] = [];
    for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / 6) pijlen.push(`M${x.toFixed(1)} 3 v4.5`);
    return <path d={`M${x0} 3 H${x1} ${pijlen.join(" ")}`} strokeWidth={0.9} opacity={0.55} />;
  };

  let inhoud: ReactNode;
  if (soort === "raveel") {
    inhoud = (
      <>
        {/* sparing met kruis, daaronder de raveelbalk en de staartbalken */}
        <path d="M14 3 L50 12 M50 3 L14 12" strokeWidth={0.8} strokeDasharray="2 1.5" opacity={0.6} />
        <path d="M14 1 V29 M50 1 V29" strokeWidth={1.8} />
        <path d="M14 12.5 H50" strokeWidth={2.6} />
        <path d="M23 13 V29 M32 13 V29 M41 13 V29" strokeWidth={1.1} />
      </>
    );
  } else {
    const steunen =
      soort === "enkelvoudig" ? [scharnier(10), rol(54)]
      : soort === "overstek" ? [scharnier(10), rol(40)]
      : [scharnier(10), rol(32), rol(54)];
    inhoud = (
      <>
        {last(6, 58)}
        <path d={`M6 ${y} H58`} strokeWidth={2.2} />
        {steunen}
      </>
    );
  }
  return (
    <svg viewBox="0 0 64 30" width={64} height={30} fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {inhoud}
    </svg>
  );
}
