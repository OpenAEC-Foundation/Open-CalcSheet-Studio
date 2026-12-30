/**
 * Een invulplek in een rapporttekst: `<span class="rb-merk rb-open">in te vullen: status</span>`.
 * Een klik erop opent een venster met de vraag; wat je typt komt in de rekentekst op de plek
 * van het merkteken. Een gegeven (`@Naam`) heeft zijn eigen venster (GegevensVenster.tsx).
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import Modal from "../components/Modal";
import { useProjectStore } from "../store/projectStore";
import { VRAAG_RE, vulInvulplek } from "./invulplekTekst";

export { vulInvulplek };

interface Plek { bladId: string; tekst: string; nummer: number; opdracht: string; vraag: string }
export const useInvulplek = create<{ plek: Plek | null; sluit: () => void }>((set) => ({ plek: null, sluit: () => set({ plek: null }) }));

/** Een klik op een invulplek: het venster met de vraag. Niet voor een gegeven en niet voor een getal. */
export function klikOpInvulplek(doel: EventTarget | null): boolean {
  const el = doel instanceof Element ? doel.closest<HTMLElement>(".rb-open") : null;
  if (!el || el.classList.contains("calc-node")) return false;
  const tekst = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  const m = VRAAG_RE.exec(tekst);
  const bladId = useProjectStore.getState().activeId;
  const blad = useProjectStore.getState().exemplaren.find((e) => e.id === bladId);
  if (!m || !blad || typeof blad.source !== "string") return false;
  // Dezelfde vraag kan vaker voorkomen: de hoeveelste is dit, in de volgorde van de tekst?
  const zelfde = [...document.querySelectorAll<HTMLElement>(".rb-open:not(.calc-node)")]
    .filter((x) => x.offsetParent !== null && (x.textContent ?? "").replace(/\s+/g, " ").trim() === tekst);
  const nummer = Math.max(0, zelfde.indexOf(el));
  if (vulInvulplek(blad.source, tekst, nummer, "x") === null) return false;
  useInvulplek.setState({ plek: { bladId: blad.id, tekst, nummer, opdracht: m[1].trim(), vraag: m[2].trim() } });
  return true;
}

/**
 * De eerstvolgende invulplek op het blad: in beeld gebracht en geopend. Onwaar als het blad er
 * geen heeft; dan volgen de gegevens (GegevensVenster.tsx).
 */
export function volgendeInvulplek(): boolean {
  const plekken = [...document.querySelectorAll<HTMLElement>(".rb-open:not(.calc-node)")]
    .filter((x) => x.offsetParent !== null && VRAAG_RE.test((x.textContent ?? "").replace(/\s+/g, " ").trim()));
  if (!plekken.length) return false;
  // De eerste die in beeld staat of eronder; anders weer de eerste van het blad.
  const el = plekken.find((x) => x.getBoundingClientRect().top > 120) ?? plekken[0];
  el.scrollIntoView({ block: "center" });
  return klikOpInvulplek(el);
}

export default function InvulplekVenster() {
  const plek = useInvulplek((s) => s.plek);
  return plek ? <Inhoud key={`${plek.bladId}:${plek.tekst}:${plek.nummer}`} plek={plek} /> : null;
}

function Inhoud({ plek }: { plek: Plek }) {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const sluit = useInvulplek((s) => s.sluit);
  const [waarde, setWaarde] = useState("");
  const bewaar = () => {
    const w = waarde.trim();
    const s = useProjectStore.getState();
    const blad = s.exemplaren.find((e) => e.id === plek.bladId);
    const nieuw = w && blad ? vulInvulplek(blad.source, plek.tekst, plek.nummer, w) : null;
    if (blad && nieuw !== null && nieuw !== blad.source) s.zetBron(blad.id, nieuw);
    sluit();
  };
  const titel = plek.opdracht.charAt(0).toUpperCase() + plek.opdracht.slice(1);
  return (
    <Modal open onClose={sluit} title={titel} width={560}>
      <div className="invulplek-venster">
        <label htmlFor="invulplek-waarde">{plek.vraag}</label>
        <textarea id="invulplek-waarde" autoFocus rows={plek.vraag.length > 60 ? 4 : 2} value={waarde}
          onChange={(e) => setWaarde(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); bewaar(); } }} />
        <div className="invulplek-knoppen">
          <span>{nl ? "Enter zet het in de tekst; Shift+Enter is een nieuwe regel." : "Enter puts it in the text; Shift+Enter starts a new line."}</span>
          <button type="button" className="oa-button settings-btn settings-btn-secondary" onClick={sluit}>{nl ? "Annuleren" : "Cancel"}</button>
          <button type="button" className="oa-button settings-btn oa-button--primary settings-btn-primary" disabled={!waarde.trim()} onClick={bewaar}>{nl ? "Invullen" : "Fill in"}</button>
        </div>
      </div>
    </Modal>
  );
}
