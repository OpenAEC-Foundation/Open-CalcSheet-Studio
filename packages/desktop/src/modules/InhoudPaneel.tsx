/**
 * Het paneel naast een rapporttekst: de inhoud als boom om doorheen te lopen, met per hoofdstuk wat
 * nog open staat, en de controle met alles wat nog open is of niet klopt (inhoud.ts).
 */
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { useEditorViewStore } from "../store/editorViewStore";
import { usePrintStore } from "../store/printStore";
import { useProjectStore } from "../store/projectStore";
import { browserVoorkeur } from "../werkplek/werkplek";
import { eenhedenVan, schrijfEenheden } from "../store/canvasBlad";
import { controleer, leesInhoud, voegBlokIn, type Melding, type Onderdeel } from "./inhoud";
import { moduleVan } from "./modules";
import { useNodes } from "./nodes";
import { leesbaar } from "./wizardStappen";
import "./modules.css";

const SLEUTEL = "ocs.inhoudpaneel";
export type InhoudTab = "inhoud" | "controle";
export const useInhoudPaneel = create<{ open: boolean; tab: InhoudTab; nu: string; zet: (s: { open?: boolean; tab?: InhoudTab; nu?: string }) => void }>((set) => ({
  open: browserVoorkeur.lees(SLEUTEL) !== "dicht",
  tab: "inhoud",
  nu: "",
  zet: (s) => {
    if (s.open !== undefined) browserVoorkeur.bewaar(SLEUTEL, s.open ? "open" : "dicht");
    set(s);
  },
}));

const vel = () => document.querySelector<HTMLElement>(".canvas-weergave");

/** Het blok boven in beeld op het canvas; null als het canvas niet open staat. */
export function blokInBeeld(): string | null {
  const v = vel();
  if (!v) return null;
  const r = v.getBoundingClientRect();
  const vlak = v.querySelector(".canvas-vlak")?.getBoundingClientRect();
  for (let y = r.top + 40; y < r.bottom; y += 30) {
    const el = document.elementsFromPoint((vlak?.left ?? r.left) + 40, y).map((e) => e.closest<HTMLElement>("[data-eenheid]")).find(Boolean);
    if (el) return el.dataset.eenheid ?? null;
  }
  return null;
}

/** Brengt een blok in beeld: op het canvas, of als regel in de code. */
export function naarBlok(id: string): void {
  useInhoudPaneel.setState({ nu: id });
  const el = vel()?.querySelector<HTMLElement>(`[data-eenheid="${CSS.escape(id)}"]`);
  if (el) {
    el.scrollIntoView({ block: "start" });
    el.classList.add("aangewezen");
    setTimeout(() => el.classList.remove("aangewezen"), 1600);
    return;
  }
  const s = useProjectStore.getState();
  const bron = s.exemplaren.find((e) => e.id === s.activeId)?.source;
  const view = useEditorViewStore.getState().view;
  if (!bron || !view) return;
  const eerste = eenhedenVan(bron).find((e) => e.id === id)?.tekst.split("\n").find((r) => r.trim());
  const plek = eerste ? view.state.doc.toString().indexOf(eerste) : -1;
  if (plek >= 0) view.dispatch({ selection: { anchor: plek }, scrollIntoView: true });
}

/** Zet een stuk rekentekst in het open blad, na het blok dat in beeld is. Onwaar zonder canvas. */
export function voegInOpCanvas(tekst: string): boolean {
  const s = useProjectStore.getState();
  const blad = s.exemplaren.find((e) => e.id === s.activeId);
  if (!vel() || !blad) return false;
  const u = voegBlokIn(blad.source, tekst, blokInBeeld());
  const plek = u.eenheden.findIndex((e) => e.id === u.nieuw);
  const merken = u.eenheden.some((e) => !e.vast);
  const id = merken ? `n${Date.now().toString(36)}` : `e${plek + 1}`;
  s.zetBron(blad.id, schrijfEenheden(u.eenheden.map((e) => (e.id === u.nieuw ? { ...e, id } : e))));
  setTimeout(() => naarBlok(id), 250);
  return true;
}

export default function InhoudPaneel() {
  const open = useInhoudPaneel((s) => s.open);
  const blad = useProjectStore((s) => s.exemplaren.find((e) => e.id === s.activeId));
  // In het afdrukvoorbeeld is de breedte voor het papier.
  const voorbeeld = usePrintStore((s) => s.voorbeeld);
  const toont = open && !voorbeeld && !!blad && typeof blad.source === "string" && moduleVan(blad.source) !== null;
  return toont ? <Paneel key={blad.id} bron={blad.source} /> : null;
}

const MELDING: Record<Melding["soort"], [string, string]> = {
  open: ["{} nog in te vullen", "{} still to fill in"],
  dubbel: ["Deze code komt vaker voor", "This code is used more than once"],
  leeg: ["Geen tekst", "No text"],
  plaats: ["Staat onder {}", "Placed under {}"],
  volgorde: ["Staat na {}", "Placed after {}"],
  onbekend: ["Het gegeven {} bestaat niet", "There is no data item {}"],
};

function Paneel({ bron: nuBron }: { bron: string }) {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const T = (n: string, e: string) => (nl ? n : e);
  const bron = useDeferredValue(nuBron);
  const nodes = useNodes();
  const { tab, nu, zet } = useInhoudPaneel();
  const [zoek, setZoek] = useState("");
  const [uitgeklapt, setUitgeklapt] = useState<ReadonlySet<string>>(new Set());
  const inhoud = useMemo(() => leesInhoud(bron, nodes), [bron, nodes]);
  const meldingen = useMemo(() => controleer(bron, nodes, inhoud), [bron, nodes, inhoud]);
  const fouten = meldingen.filter((m) => m.ernst === "fout").length;
  const open = inhoud.reduce((n, o) => n + o.open, 0);

  // De boom volgt het vel: het hoofdstuk in beeld staat open en is gemarkeerd.
  useEffect(() => {
    let bezig = 0;
    const volg = (e: Event) => {
      if (bezig || !(e.target instanceof Element) || !e.target.classList.contains("canvas-weergave")) return;
      bezig = requestAnimationFrame(() => {
        bezig = 0;
        const id = blokInBeeld();
        if (id && id !== useInhoudPaneel.getState().nu) useInhoudPaneel.setState({ nu: id });
      });
    };
    document.addEventListener("scroll", volg, true);
    return () => { document.removeEventListener("scroll", volg, true); cancelAnimationFrame(bezig); };
  }, []);

  // Na een wijziging van de tekst zijn de blokken anders genummerd: opnieuw kijken wat in beeld is.
  useEffect(() => {
    const t = setTimeout(() => { const id = blokInBeeld(); if (id) useInhoudPaneel.setState({ nu: id }); }, 600);
    return () => clearTimeout(t);
  }, [inhoud]);

  const hoofdstukken = useMemo(() => {
    const uit: { kop: Onderdeel; delen: Onderdeel[]; open: number }[] = [];
    for (const o of inhoud) {
      if (o.niveau === 1 || !uit.length) uit.push({ kop: o, delen: [], open: o.open });
      else { uit[uit.length - 1].delen.push(o); uit[uit.length - 1].open += o.open; }
    }
    return uit;
  }, [inhoud]);
  const z = zoek.trim().toLowerCase();
  const past = (o: Onderdeel) => `${o.code} ${o.titel}`.toLowerCase().includes(z);
  useEffect(() => { document.querySelector(".inhoud-lijst .nu")?.scrollIntoView({ block: "nearest" }); }, [nu]);

  return (
    <aside className="inhoud-paneel" aria-label={T("Inhoud", "Contents")}>
      <div className="inhoud-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "inhoud"} onClick={() => zet({ tab: "inhoud" })}>{T("Inhoud", "Contents")}</button>
        <button type="button" role="tab" aria-selected={tab === "controle"} onClick={() => zet({ tab: "controle" })}>
          {T("Controle", "Check")}{fouten > 0 ? <i className="fout">{fouten}</i> : open > 0 ? <i>{open}</i> : null}
        </button>
        <button type="button" className="inhoud-dicht" title={T("Paneel sluiten", "Close panel")} aria-label={T("Paneel sluiten", "Close panel")} onClick={() => zet({ open: false })}>×</button>
      </div>
      {tab === "inhoud" ? (
        <>
          <input value={zoek} placeholder={T("Zoek op code of naam", "Search by code or name")} onChange={(e) => setZoek(e.target.value)} />
          <ul className="inhoud-lijst">
            {hoofdstukken.map(({ kop, delen, open: n }) => {
              const gevonden = z ? delen.filter(past) : delen;
              if (z && !past(kop) && !gevonden.length) return null;
              const hier = kop.eenheid === nu || delen.some((d) => d.eenheid === nu);
              const uit = z ? gevonden.length > 0 : uitgeklapt.has(kop.eenheid) || hier;
              return (
                <li key={`${kop.eenheid}:${kop.titel}`}>
                  <div className="inhoud-hoofdstuk">
                    <button type="button" className="inhoud-pijl" disabled={!delen.length} aria-expanded={uit} aria-label={kop.titel}
                      onClick={() => setUitgeklapt((s) => { const w = new Set(s); if (w.has(kop.eenheid)) w.delete(kop.eenheid); else w.add(kop.eenheid); return w; })}>{delen.length ? (uit ? "▾" : "▸") : ""}</button>
                    <button type="button" className={kop.eenheid === nu ? "nu" : ""} title={kop.titel} onClick={() => naarBlok(kop.eenheid)}>
                      {kop.code && <b>{kop.code}</b>}<span>{leesbaar(kop.titel)}</span>{n > 0 && <i title={T(`${n} nog in te vullen`, `${n} still to fill in`)}>{n}</i>}
                    </button>
                  </div>
                  {uit && (z ? gevonden : delen).map((d, k) => (
                    <button type="button" key={`${d.eenheid}:${k}`} className={`inhoud-deel n${d.niveau}${d.eenheid === nu ? " nu" : ""}`} title={d.titel} onClick={() => naarBlok(d.eenheid)}>
                      {d.code && <b>{d.code}</b>}<span>{leesbaar(d.titel)}</span>{d.open > 0 && <i>{d.open}</i>}
                    </button>
                  ))}
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <ul className="inhoud-lijst inhoud-controle">
          {meldingen.length === 0 && <li className="inhoud-goed">{T("Alles is ingevuld en er zijn geen fouten gevonden.", "Everything is filled in and no errors were found.")}</li>}
          {meldingen.map((m, k) => (
            <li key={k}>
              <button type="button" className={`${m.ernst}${m.eenheid === nu ? " nu" : ""}`} onClick={() => naarBlok(m.eenheid)}>
                <span>{MELDING[m.soort][nl ? 0 : 1].replace("{}", m.wat)}</span><small>{leesbaar(m.waar)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
