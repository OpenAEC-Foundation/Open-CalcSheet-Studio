import { zetCaretOpKlik } from "./caretOpKlik";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { blokHtml, nieuweTabelHtml, regelsUitHtml, UITDRUKKING } from "../../store/tekstBlok";
import { schoonUitwerking } from "./uitwerkingOpschonen";
import "../rapport/paneel/OpmaakVeld.css";
import "./PlekBewerker.css";
import "./TekstBlokBewerker.css";

type Cel = HTMLTableCellElement;

/** De cel waar de aanwijzer in staat, binnen `wortel`. */
function celVan(wortel: HTMLElement | null): Cel | null {
  const knoop = document.getSelection()?.anchorNode;
  if (!wortel || !knoop || !wortel.contains(knoop)) return null;
  const el = knoop.nodeType === 1 ? (knoop as Element) : knoop.parentElement;
  return el?.closest<Cel>("td, th") ?? null;
}

/** De cellen van een tabel in leesvolgorde, zonder die van een tabel in een cel. */
function cellenVan(tabel: HTMLTableElement): Cel[] {
  return Array.from(tabel.querySelectorAll<Cel>("td, th")).filter((c) => c.closest("table") === tabel);
}

/** Zet de aanwijzer in een cel, met de inhoud geselecteerd: typen vervangt, zoals in een rekenblad. */
function kiesCel(cel: Cel) {
  const bereik = document.createRange();
  bereik.selectNodeContents(cel);
  const keuze = document.getSelection();
  keuze?.removeAllRanges();
  keuze?.addRange(bereik);
}

/** Een lege kopie van een rij: dezelfde cellen met dezelfde opmaak, zonder inhoud. */
function legeRij(voorbeeld: HTMLTableRowElement): HTMLTableRowElement {
  const rij = voorbeeld.cloneNode(true) as HTMLTableRowElement;
  for (const c of Array.from(rij.cells)) c.innerHTML = "<br>";
  return rij;
}

/** De rij die als voorbeeld dient voor een nieuwe rij: een gewone rij als die er is, niet de koprij. */
function voorbeeldRij(tabel: HTMLTableElement, bij: HTMLTableRowElement): HTMLTableRowElement {
  if (bij.querySelector("td")) return bij;
  return Array.from(tabel.rows).reverse().find((r) => r.querySelector("td")) ?? bij;
}

/**
 * Een tekstblok op het canvas bewerken zoals het op het vel staat (store/tekstBlok.ts): typen in
 * de tekst en in de cellen van een tabel. Tab gaat naar de volgende cel en maakt na de laatste
 * een nieuwe rij; de balk zet rijen en kolommen erbij of haalt ze weg. De opmaak van de tabel
 * blijft zoals hij was: een nieuwe rij of kolom neemt die van zijn buur over.
 *
 * Een uitdrukking van de rekentaal (`'q_k'`) staat er als vast vakje. Wie de html zelf wil
 * typen, kiest Als tekst.
 */
export default function TekstBlokBewerker({ tekst, onWijzig, onKlaar, onAlsTekst }: {
  /** De rekentekst van het blok bij het openen. */
  tekst: string;
  onWijzig: (tekst: string) => void;
  onKlaar: () => void;
  onAlsTekst: () => void;
}) {
  const { t } = useTranslation("werkruimte");
  const wortel = useRef<HTMLDivElement>(null);
  const omhulsel = useRef<HTMLDivElement>(null);
  /** De rekentekst bij het openen, zoals de bewerker hem zou schrijven: alleen een echte wijziging gaat het blad in. */
  const begin = useRef("");
  /** De rekentekst bij het openen zelf: terug naar het begin schrijft die weer, niet een herschreven versie. */
  const oorspronkelijk = useRef(tekst);
  const [inTabel, zetInTabel] = useState(false);

  useLayoutEffect(() => {
    const el = wortel.current;
    if (!el) return;
    el.innerHTML = schoonUitwerking(blokHtml(tekst));
    for (const vak of Array.from(el.querySelectorAll<HTMLElement>(`.${UITDRUKKING}`))) vak.contentEditable = "false";
    begin.current = regelsUitHtml(el);
    el.focus();
    // Alleen bij het openen: daarna is het blok van de bewerker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const meld = useCallback(() => {
    const el = wortel.current;
    if (!el) return;
    const nu = regelsUitHtml(el);
    onWijzig(nu === begin.current ? oorspronkelijk.current : nu);
  }, [onWijzig]);

  // Bij het openen staat de cursor waar je klikte.
  useEffect(() => zetCaretOpKlik(omhulsel.current), []);

  useEffect(() => {
    const kijk = () => zetInTabel(celVan(wortel.current) !== null);
    document.addEventListener("selectionchange", kijk);
    return () => document.removeEventListener("selectionchange", kijk);
  }, []);

  // Een klik buiten het blok sluit het, zoals het invoervak van een gewone eenheid.
  useEffect(() => {
    const klik = (e: MouseEvent) => {
      if (!omhulsel.current?.contains(e.target as Node)) onKlaar();
    };
    document.addEventListener("mousedown", klik);
    return () => document.removeEventListener("mousedown", klik);
  }, [onKlaar]);

  const rijErbij = (cel: Cel): Cel | null => {
    const rij = cel.parentElement as HTMLTableRowElement;
    const tabel = cel.closest("table");
    if (!tabel) return null;
    const nieuw = legeRij(voorbeeldRij(tabel, rij));
    // Onder een koprij in een eigen <thead> komt de rij in het lijf van de tabel.
    if (rij.parentElement?.localName === "thead") (tabel.tBodies[0] ?? tabel.appendChild(document.createElement("tbody"))).prepend(nieuw);
    else rij.after(nieuw);
    return nieuw.cells[Math.min(cel.cellIndex, nieuw.cells.length - 1)] ?? null;
  };

  const opdracht = (wat: "rijErbij" | "rijWeg" | "kolomErbij" | "kolomWeg") => {
    const cel = celVan(wortel.current);
    const tabel = cel?.closest("table");
    if (!cel || !tabel) return;
    const rij = cel.parentElement as HTMLTableRowElement;
    const kolom = cel.cellIndex;
    let doel: Cel | null = cel;
    if (wat === "rijErbij") doel = rijErbij(cel);
    else if (wat === "rijWeg") {
      const buur = (rij.nextElementSibling ?? rij.previousElementSibling) as HTMLTableRowElement | null;
      doel = buur?.cells[Math.min(kolom, (buur?.cells.length ?? 1) - 1)] ?? null;
      rij.remove();
      if (tabel.rows.length === 0) tabel.remove();
    } else if (wat === "kolomErbij") {
      for (const r of Array.from(tabel.rows)) {
        const buur = r.cells[Math.min(kolom, r.cells.length - 1)];
        if (!buur) continue;
        const nieuw = buur.cloneNode(false) as Cel;
        nieuw.innerHTML = "<br>";
        buur.after(nieuw);
        if (r === rij) doel = nieuw;
      }
    } else {
      for (const r of Array.from(tabel.rows)) r.cells[kolom]?.remove();
      doel = rij.cells[Math.min(kolom, rij.cells.length - 1)] ?? null;
      if (!tabel.querySelector("td, th")) tabel.remove();
    }
    if (doel?.isConnected) kiesCel(doel);
    meld();
  };

  const tabelErbij = () => {
    const el = wortel.current;
    if (!el) return;
    const knoop = document.getSelection()?.anchorNode;
    // Na het blok waar de aanwijzer in staat; zonder aanwijzer achteraan.
    let na: ChildNode | null = null;
    for (let k: Node | null = knoop && el.contains(knoop) ? knoop : null; k && k !== el; k = k.parentNode) na = k as ChildNode;
    const houder = document.createElement("div");
    houder.innerHTML = nieuweTabelHtml();
    const tabel = houder.firstElementChild as HTMLTableElement;
    if (na) na.after(tabel);
    else el.append(tabel);
    kiesCel(cellenVan(tabel)[0]);
    meld();
  };

  const toets = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onKlaar();
      return;
    }
    const cel = celVan(wortel.current);
    if (!cel) return;
    if (e.key === "Tab") {
      e.preventDefault();
      const tabel = cel.closest("table") as HTMLTableElement;
      const cellen = cellenVan(tabel);
      const i = cellen.indexOf(cel);
      let doel: Cel | null = cellen[i + (e.shiftKey ? -1 : 1)] ?? null;
      // Tab in de laatste cel: een nieuwe rij, zoals in een tekstverwerker.
      if (!doel && !e.shiftKey) {
        doel = rijErbij(cel);
        doel = doel ? ((doel.parentElement as HTMLTableRowElement).cells[0] ?? doel) : null;
        meld();
      }
      if (doel) kiesCel(doel);
    } else if (e.key === "Enter" && !e.shiftKey) {
      // In een cel een nieuwe regel, geen nieuwe alinea die de cel opdeelt.
      e.preventDefault();
      document.execCommand("insertLineBreak");
      meld();
    }
  };

  const knop = (sleutel: string, teken: ReactNode, actie: () => void, uit = false) => (
    <button
      type="button"
      className="opmaak-knop"
      title={t(`tekstblok.${sleutel}`)}
      aria-label={t(`tekstblok.${sleutel}`)}
      disabled={uit}
      // De keuze in de tekst blijft staan: de knop neemt de aanwijzer niet over.
      onMouseDown={(e) => e.preventDefault()}
      onClick={actie}
    >
      {teken}
    </button>
  );
  const opmaak = (naam: string) => () => {
    document.execCommand(naam);
    meld();
  };

  return (
    <div ref={omhulsel} className="plek-bewerker tekstblok-bewerker">
      <div className="opmaak-balk tekstblok-balk" role="toolbar" aria-label={t("tekstblok.balk")}>
        {knop("vet", <b>B</b>, opmaak("bold"))}
        {knop("cursief", <i>I</i>, opmaak("italic"))}
        {knop("onderstreept", <u>U</u>, opmaak("underline"))}
        {knop("laag", <>x<sub>2</sub></>, opmaak("subscript"))}
        {knop("hoog", <>x<sup>2</sup></>, opmaak("superscript"))}
        <span className="opmaak-scheiding" aria-hidden="true" />
        {knop("tabelErbij", t("tekstblok.tabelKnop"), tabelErbij)}
        {knop("rijErbij", t("tekstblok.rijErbijKnop"), () => opdracht("rijErbij"), !inTabel)}
        {knop("rijWeg", t("tekstblok.rijWegKnop"), () => opdracht("rijWeg"), !inTabel)}
        {knop("kolomErbij", t("tekstblok.kolomErbijKnop"), () => opdracht("kolomErbij"), !inTabel)}
        {knop("kolomWeg", t("tekstblok.kolomWegKnop"), () => opdracht("kolomWeg"), !inTabel)}
        <span className="opmaak-extra">
          {knop("alsTekst", t("tekstblok.alsTekstKnop"), onAlsTekst)}
          <button type="button" className="opmaak-knop plek-klaar" onMouseDown={(e) => e.preventDefault()} onClick={onKlaar}>{t("tekstblok.klaar")}</button>
        </span>
      </div>
      <div
        ref={wortel}
        className="ifc-calc tekstblok-tekst"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={t("tekstblok.label")}
        spellCheck
        onFocus={() => {
          document.execCommand("defaultParagraphSeparator", false, "p");
          document.execCommand("styleWithCSS", false, "false");
        }}
        onInput={meld}
        onKeyDown={toets}
        onPaste={(e) => {
          // Geplakte tekst komt als tekst: de opmaak van elders hoort niet in het blad.
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
      />
    </div>
  );
}
