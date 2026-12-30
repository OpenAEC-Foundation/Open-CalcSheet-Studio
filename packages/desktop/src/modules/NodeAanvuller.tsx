/**
 * De keuzelijst met gegevens in een tekst die je op het vel typt (het canvas): na een `@` komt er
 * een lijst met de nodes en hun velden; pijltjes en Enter of een klik kiezen er een. In de
 * code-editor doet de aanvulling van de rekentaal hetzelfde (ifcCalcLanguage.ts).
 *
 * Eén luisteraar voor de hele app: hij kijkt alleen naar tekst die te bewerken is op het vel.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gegevenTekst } from "@ifc-calc/core";
import { nodesNu } from "./nodes";
import "./modules.css";

export interface NodeOptie { label: string; uitleg: string; open: boolean }

/** Alle verwijzingen die er zijn: `@Naam` (het eerste veld) en `@Naam.veld`. */
export function nodeOpties(taal = "nl"): NodeOptie[] {
  const nodes = nodesNu();
  const uit: NodeOptie[] = [];
  for (const n of nodes.values()) {
    n.velden.forEach((v, i) => {
      const u = gegevenTekst(nodes, n.naam, v.naam, taal);
      if (i === 0) uit.push({ label: `@${n.naam}`, uitleg: u.open ? `? ${u.tekst}` : u.tekst, open: u.open });
      if (n.velden.length > 1 || v.naam !== "waarde") uit.push({ label: `@${n.naam}.${v.naam}`, uitleg: u.open ? `? ${u.tekst}` : u.tekst, open: u.open });
    });
  }
  return uit;
}

interface Stand { x: number; y: number; zoek: string; knoop: Text; van: number; tot: number }

const MAX = 12;

export default function NodeAanvuller() {
  const [stand, setStand] = useState<Stand | null>(null);
  const [keuze, setKeuze] = useState(0);
  const opties = useRef<NodeOptie[]>([]);
  const nu = useRef<{ stand: Stand | null; lijst: NodeOptie[]; keuze: number }>({ stand: null, lijst: [], keuze: 0 });

  const z = stand?.zoek.toLowerCase() ?? "";
  const lijst = stand ? opties.current.filter((o) => o.label.toLowerCase().includes(z)).sort((a, b) => Number(b.label.toLowerCase().startsWith(z)) - Number(a.label.toLowerCase().startsWith(z))).slice(0, MAX) : [];
  nu.current = { stand, lijst, keuze: Math.min(keuze, Math.max(0, lijst.length - 1)) };

  useEffect(() => {
    const kies = (o: NodeOptie) => {
      const s = nu.current.stand;
      if (!s || !s.knoop.isConnected) return setStand(null);
      const bereik = document.createRange();
      bereik.setStart(s.knoop, s.van);
      bereik.setEnd(s.knoop, Math.min(s.tot, s.knoop.length));
      const sel = document.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(bereik);
      // Via de browser, zodat de bewerker het als gewoon typen ziet (en het ongedaan kan maken).
      document.execCommand("insertText", false, o.label);
      setStand(null);
    };
    (nu as unknown as { kies?: (o: NodeOptie) => void }).kies = kies;

    const kijk = (e: Event) => {
      const doel = e.target instanceof Element ? e.target.closest<HTMLElement>("[contenteditable]") : null;
      const sel = document.getSelection();
      const knoop = sel?.anchorNode;
      if (!doel?.closest(".plek-bewerker, .canvas-plek-bewerker") || !sel?.isCollapsed || knoop?.nodeType !== Node.TEXT_NODE) return setStand(null);
      const tekst = (knoop as Text).data.slice(0, sel.anchorOffset);
      const m = /(?:^|[^\w@.&/])(@[\w.]*)$/.exec(tekst);
      if (!m) return setStand(null);
      const van = tekst.length - m[1].length;
      const bereik = document.createRange();
      bereik.setStart(knoop, van);
      bereik.setEnd(knoop, sel.anchorOffset);
      const r = bereik.getBoundingClientRect();
      if (!nu.current.stand) opties.current = nodeOpties(document.documentElement.lang || "nl");
      setKeuze(0);
      setStand({ x: r.left, y: r.bottom + 4, zoek: m[1], knoop: knoop as Text, van, tot: sel.anchorOffset });
    };
    const toets = (e: KeyboardEvent) => {
      const { stand: s, lijst: l, keuze: k } = nu.current;
      if (!s || !l.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setKeuze((k + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length);
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        e.stopPropagation();
        kies(l[k]);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setStand(null);
      }
    };
    const weg = (e: MouseEvent) => {
      if (!(e.target instanceof Element && e.target.closest(".node-aanvuller"))) setStand(null);
    };
    document.addEventListener("input", kijk, true);
    document.addEventListener("keydown", toets, true);
    document.addEventListener("mousedown", weg, true);
    return () => {
      document.removeEventListener("input", kijk, true);
      document.removeEventListener("keydown", toets, true);
      document.removeEventListener("mousedown", weg, true);
    };
  }, []);

  if (!stand || !lijst.length) return null;
  return createPortal(
    <ul className="node-aanvuller" role="listbox" style={{ left: Math.min(stand.x, window.innerWidth - 440), top: Math.min(stand.y, window.innerHeight - 30 - lijst.length * 24) }}>
      {lijst.map((o, i) => (
        <li key={o.label} role="option" aria-selected={i === nu.current.keuze} className={`${i === nu.current.keuze ? "gekozen" : ""}${o.open ? " is-open" : ""}`}
          // De klik mag de cursor niet uit de tekst halen.
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); (nu as unknown as { kies: (o: NodeOptie) => void }).kies(o); }}>
          <code>{o.label}</code><span>{o.uitleg}</span>
        </li>
      ))}
    </ul>,
    document.body,
  );
}
