import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Dim, useBeeldEenheden, type DesignerCtx } from "../designerKit";
import { DrieDBeelden } from "../drieDBlok";
import { schoonUitwerking } from "../uitwerkingOpschonen";
import type { BeeldProps } from "./InvoerPaneel";
import { bladTekeningen, decimalenVan, schuifUit, type BladTekening, type Plek } from "./bladTekeningen";
import { naamDelen, standaardInvoer } from "./velden";
import { leesVerwijzing, leesCelVerwijzing } from "@ifc-calc/core";
import { bronVeld } from "../../../store/bronVeld";
import { useProjectStore } from "../../../store/projectStore";

/**
 * De tekening van het blad zelf, boven het invoerformulier: een draaibaar 3D-beeld of een
 * aanzicht, met de maten van de invoervelden als blauwe getallen waarop je klikt en typt.
 *
 * Welke tekening dat is en welke maten erop staan, zegt het blad (bladTekeningen.ts). Een
 * wijziging gaat meteen naar het blad; de tekening komt uit dezelfde doorrekening als de
 * uitwerking en klopt dus altijd met wat er gerekend is.
 */

/** De breedte van de knoppen op het ruimtelijke beeld. */
const KNOPPEN = 205;

/** Hoeveel een pijltje in het veld verandert, per eenheid. */
const STAP: Record<string, number> = { mm: 1, m: 0.1, cm: 1, deg: 1 };

function Naam({ naam }: { naam: string }) {
  const { basis, index } = naamDelen(naam);
  return <span className="ip-symbool">{basis}{index && <sub>{index}</sub>}</span>;
}

/** De maat van een element, in px. */
function useVak(ref: RefObject<HTMLElement | null>) {
  const [vak, setVak] = useState({ b: 480, h: 260 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setVak({ b: Math.floor(r.width), h: Math.floor(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return vak;
}

const gelijk = (a: readonly Plek[], b: readonly Plek[]) =>
  a.length === b.length && a.every((p, i) => p.invoer === b[i].invoer && p.tekst === b[i].tekst && p.x === b[i].x && p.y === b[i].y && p.cel === b[i].cel);

function DrieD({ html, opPlekken }: { html: string; opPlekken: (p: Plek[]) => void }) {
  const { t } = useTranslation("rekentaal");
  const ref = useRef<HTMLDivElement>(null);
  const beelden = useRef<DrieDBeelden | null>(null);
  const laatste = useRef({ t, opPlekken });
  laatste.current = { t, opPlekken };
  useEffect(() => {
    const b = new DrieDBeelden(
      () => {
        const tt = laatste.current.t;
        return {
          hint: tt("drieD.hint"),
          passend: tt("drieD.passend"),
          standpunt: { iso: tt("drieD.standpunt.iso"), voor: tt("drieD.standpunt.voor"), boven: tt("drieD.standpunt.boven"), zij: tt("drieD.standpunt.zij") },
        };
      },
      (maten) => laatste.current.opPlekken(maten),
    );
    beelden.current = b;
    b.koppel(ref.current);
    return () => {
      b.sluit();
      beelden.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = html;
    beelden.current?.koppel(el);
  }, [html]);
  return <div ref={ref} className="ip-blad-3d ifc-calc" />;
}

function Aanzicht({ html, vak, velden, opPlekken }: {
  html: string;
  vak: { b: number; h: number };
  velden: ReadonlySet<string>;
  opPlekken: (p: Plek[]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = html;
    const kader = el.getBoundingClientRect();
    const plekken: Plek[] = [];
    const tabel = el.querySelector<SVGSVGElement>("svg[data-tabel]");
    const schaal = tabel?.getScreenCTM()?.a ?? 1;
    for (const tekst of el.querySelectorAll<SVGElement>("[data-invoer]")) {
      const invoer = tekst.getAttribute("data-invoer") ?? "";
      if (!velden.has(invoer)) continue;
      const r = tekst.getBoundingClientRect();
      // Buiten de tekening gezet: het blad toont deze maat nu niet.
      if (r.right < kader.left || r.left > kader.right || r.bottom < kader.top || r.top > kader.bottom) continue;
      plekken.push({ invoer, tekst: tekst.textContent ?? "", x: Math.round(r.left + r.width / 2 - kader.left), y: Math.round(r.top + r.height / 2 - kader.top), ...(tabel && { cel: parseFloat(getComputedStyle(tekst).fontSize) * schaal }) });
      // Op deze plek komt het veld; de tekst van het blad blijft staan voor papier.
      tekst.style.visibility = "hidden";
    }
    opPlekken(plekken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, vak.b, vak.h, velden]);
  return <div ref={ref} className="ip-blad-svg" />;
}

export default function BladBeeld({ bladId, source, html, velden, lees, zet }: BeeldProps & { bladId: string; html: string; velden: ReadonlySet<string> }) {
  const { t } = useTranslation("beelden");
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const zetWaarde = useProjectStore((s) => s.zetWaarde);
  const eenheden = useBeeldEenheden();
  const [editing, setEditing] = useState<string | null>(null);
  const [gekozen, setGekozen] = useState(0);
  const [plekken, setPlekken] = useState<Plek[]>([]);
  const vakRef = useRef<HTMLDivElement>(null);
  const vak = useVak(vakRef);
  const standaard = useMemo(() => standaardInvoer(source), [source]);
  const tekeningen = useMemo<BladTekening[]>(
    () => bladTekeningen(new DOMParser().parseFromString(schoonUitwerking(html), "text/html").body),
    [html],
  );
  const nr = Math.min(gekozen, Math.max(0, tekeningen.length - 1));
  const tekening = tekeningen[nr];
  const opPlekken = (p: Plek[]) => setPlekken((oud) => (gelijk(oud, p) ? oud : p));

  const ctx: DesignerCtx = {
    actief: true,
    d: () => 0,
    set: (naam, waarde) => zet(naam, String(waarde)),
    box: { w: vak.b, h: vak.h },
    wrapRef: vakRef,
    editing,
    setEditing,
    ref: true,
    eenheden,
  };

  if (!tekening) return null;
  // Rechtsboven staan de knoppen van het ruimtelijke beeld.
  const bezet = tekening.soort === "3d" ? [{ x0: vak.b - KNOPPEN, y0: 0, x1: vak.b, y1: 34 }] : [];
  const zichtbaar = schuifUit(plekken.filter((p) => velden.has(p.invoer)), vak, bezet);
  return (
    <>
      <div className="ip-blad-kop">
        <div className="oa-tabs ip-blad-tabs" role="tablist">
          {tekeningen.length > 1 && tekeningen.map((tk, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === nr} onClick={() => { setPlekken([]); setEditing(null); setGekozen(i); }}>
              {tk.titel || t(tk.soort === "3d" ? "bladBeeld.drieD" : "bladBeeld.tekening")}
            </button>
          ))}
        </div>
        <span className="ip-legenda-tekst">{t("bladBeeld.klik")}</span>
      </div>
      <div ref={vakRef} className="ip-blad-vak">
        {tekening.soort === "3d"
          ? <DrieD key={nr} html={tekening.html} opPlekken={opPlekken} />
          : <Aanzicht key={nr} html={tekening.html} vak={vak} velden={velden} opPlekken={opPlekken} />}
        <svg className="ip-blad-lijnen" width={vak.b} height={vak.h} aria-hidden="true">
          {zichtbaar.map((p, i) => (Math.hypot(p.x - p.ax, p.y - p.ay) > 14
            ? <g key={i}><line x1={p.ax} y1={p.ay} x2={p.x} y2={p.y} /><circle cx={p.ax} cy={p.ay} r={2} /></g>
            : null))}
        </svg>
        {zichtbaar.map((p, i) => {
          const eigen = lees(p.invoer) ?? standaard[p.invoer]?.beginwaarde ?? "";
          // Een maat uit een ander blad wijzig je daar waar hij is ingevuld: dan volgt alles mee.
          const zelf = exemplaren.find((e) => e.id === bladId);
          const bron = zelf && leesVerwijzing(eigen) ? bronVeld(exemplaren, zelf, p.invoer) : null;
          const bronVak = bron ? standaardInvoer(bron.blad.source)[bron.naam] : undefined;
          const ruw = bron ? bron.blad.waarden[bron.naam] ?? bronVak?.beginwaarde ?? "" : eigen;
          const waarde = parseFloat(ruw.replace(",", "."));
          const eenheid = (bron ? bronVak : standaard[p.invoer])?.eenheid ?? "";
          // Een cel of een uitgerekende waarde van een ander blad is hier niet te wijzigen.
          if (!Number.isFinite(waarde) || leesVerwijzing(ruw) || leesCelVerwijzing(ruw)) {
            return <div key={`${p.invoer}-${i}`} className="vd-dim-ro" style={{ left: p.x, top: p.y }}>{p.tekst}</div>;
          }
          return (
            <Dim
              key={`${p.invoer}-${i}`} ctx={bron ? { ...ctx, set: (_, w) => zetWaarde(bron.blad.id, bron.naam, String(w)) } : ctx} id={`${p.invoer}-${i}`} name={p.invoer}
              title={bron ? t("bladBeeld.ookIn", { blad: bron.blad.naam }) : undefined} value={waarde} x={p.x} y={p.y}
              label={p.cel ? undefined : <Naam naam={p.invoer} />} cel={p.cel ? { tekst: p.tekst, grootte: p.cel } : undefined} dec={decimalenVan(ruw)} step={STAP[eenheid] ?? 0.1} eenheid={eenheid || undefined} metEenheid
            />
          );
        })}
      </div>
    </>
  );
}
