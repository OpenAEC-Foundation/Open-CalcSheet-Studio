import { zetCaretOpKlik } from "./caretOpKlik";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { deelOp, kopRegel, leesKop, voegSamen, type Deel, isObjectRegels } from "../../store/gemengdBlok";
import { blokHtml, regelsUitHtml, UITDRUKKING } from "../../store/tekstBlok";
import { schoonUitwerking } from "./uitwerkingOpschonen";
import "../rapport/paneel/OpmaakVeld.css";
import "./PlekBewerker.css";
import "./TekstBlokBewerker.css";
import "./GemengdBlokBewerker.css";

/** Tekst met zijn opmaak: een stuk van het blok met alleen tekstregels (store/tekstBlok.ts). */
function TekstDeel({ tekst, label, onWijzig }: { tekst: string; label: string; onWijzig: (tekst: string) => void }) {
  const wortel = useRef<HTMLDivElement>(null);
  /** De rekentekst bij het openen, zoals de bewerker hem zou schrijven: alleen een echte wijziging gaat het blad in. */
  const begin = useRef("");

  useLayoutEffect(() => {
    const el = wortel.current;
    if (!el) return;
    el.innerHTML = schoonUitwerking(blokHtml(tekst));
    for (const vak of Array.from(el.querySelectorAll<HTMLElement>(`.${UITDRUKKING}`))) vak.contentEditable = "false";
    begin.current = regelsUitHtml(el);
    // Alleen bij het openen: daarna is het deel van de bewerker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const meld = () => {
    const el = wortel.current;
    if (!el) return;
    const nu = regelsUitHtml(el);
    onWijzig(nu === begin.current ? tekst : nu);
  };

  return (
    <div
      ref={wortel}
      className="ifc-calc tekstblok-tekst gemengd-tekst"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      spellCheck
      onFocus={() => {
        document.execCommand("defaultParagraphSeparator", false, "p");
        document.execCommand("styleWithCSS", false, "false");
      }}
      onInput={meld}
      onPaste={(e) => {
        // Geplakte tekst komt als tekst: de opmaak van elders hoort niet in het blad.
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
    />
  );
}

/** Een kop zoals hij op het vel staat; je typt de tekst, het niveau blijft. */
function KopDeel({ tekst, label, onWijzig }: { tekst: string; label: string; onWijzig: (tekst: string) => void }) {
  const kop = leesKop(tekst);
  const wortel = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (wortel.current) wortel.current.textContent = kop?.tekst ?? "";
    // Alleen bij het openen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!kop) return null;
  const Tag = `h${Math.min(kop.niveau, 6)}` as "h1";
  return (
    <div className="ifc-calc gemengd-kop">
      <Tag>
        {kop.code && <span className="calc-kopcode" contentEditable={false}>{kop.code}</span>}
        {kop.code && " "}
      <span
        ref={wortel}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label={label}
        spellCheck
        onInput={(e) => {
          const nu = e.currentTarget.textContent ?? "";
          // Een lege kop valt weg; ongewijzigd blijft de regel letterlijk.
          onWijzig(nu.trim() === "" ? "" : nu.trim() === kop.tekst ? tekst : kopRegel(kop.voor, nu));
        }}
        onKeyDown={(e) => {
          // Een kop is één regel.
          if (e.key === "Enter") e.preventDefault();
        }}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " "));
        }}
      />
      </Tag>
    </div>
  );
}

/**
 * Een blok met tekst en rekenregels door elkaar op het canvas bewerken (store/gemengdBlok.ts).
 * De koppen en de tekst staan er zoals op het vel, met hun opmaak, en je typt erin; de
 * rekenregels ertussen (formules, invoervelden, een blok als `@tabel`) blijven rekentekst.
 *
 * De delen liggen vast bij het openen. Wie een deel wil toevoegen of de volgorde wil
 * veranderen, kiest Als tekst.
 */
export default function GemengdBlokBewerker({ tekst, onWijzig, onKlaar, onAlsTekst }: {
  /** De rekentekst van het blok bij het openen. */
  tekst: string;
  onWijzig: (tekst: string) => void;
  onKlaar: () => void;
  onAlsTekst: () => void;
}) {
  const { t } = useTranslation("werkruimte");
  const omhulsel = useRef<HTMLDivElement>(null);
  // De delen bij het openen; `nu` houdt bij wat er in elk deel staat.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const delen = useMemo(() => deelOp(tekst), []);
  const nu = useRef<Deel[]>(delen.map((d) => ({ ...d })));

  const wijzig = useCallback((i: number, nieuw: string) => {
    nu.current[i] = { ...nu.current[i], tekst: nieuw };
    onWijzig(voegSamen(nu.current));
  }, [onWijzig]);

  // Bij het openen staat de cursor waar je klikte.
  useEffect(() => zetCaretOpKlik(omhulsel.current), []);

  // Een klik buiten het blok sluit het, zoals het invoervak van een gewone eenheid.
  useEffect(() => {
    const klik = (e: MouseEvent) => {
      if (!omhulsel.current?.contains(e.target as Node)) onKlaar();
    };
    document.addEventListener("mousedown", klik);
    return () => document.removeEventListener("mousedown", klik);
  }, [onKlaar]);

  const knop = (sleutel: string, teken: ReactNode, actie: () => void) => (
    <button
      type="button"
      className="opmaak-knop"
      title={t(`tekstblok.${sleutel}`)}
      aria-label={t(`tekstblok.${sleutel}`)}
      // De keuze in de tekst blijft staan: de knop neemt de aanwijzer niet over.
      onMouseDown={(e) => e.preventDefault()}
      onClick={actie}
    >
      {teken}
    </button>
  );
  /** Opmaak geldt in de tekst, niet in een kop of in de rekenregels. */
  const opmaak = (naam: string) => () => {
    const knoop = document.getSelection()?.anchorNode;
    const el = knoop?.nodeType === 1 ? (knoop as Element) : knoop?.parentElement;
    const deel = el?.closest<HTMLElement>(".gemengd-tekst");
    if (!deel || !omhulsel.current?.contains(deel)) return;
    document.execCommand(naam);
    deel.dispatchEvent(new Event("input", { bubbles: true }));
  };

  return (
    <div
      ref={omhulsel}
      className="plek-bewerker tekstblok-bewerker gemengd-bewerker"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onKlaar();
        }
      }}
    >
      <div className="opmaak-balk tekstblok-balk" role="toolbar" aria-label={t("tekstblok.balk")}>
        {knop("vet", <b>B</b>, opmaak("bold"))}
        {knop("cursief", <i>I</i>, opmaak("italic"))}
        {knop("onderstreept", <u>U</u>, opmaak("underline"))}
        {knop("laag", <>x<sub>2</sub></>, opmaak("subscript"))}
        {knop("hoog", <>x<sup>2</sup></>, opmaak("superscript"))}
        <span className="opmaak-extra">
          {knop("alsTekst", t("tekstblok.alsTekstKnop"), onAlsTekst)}
          <button type="button" className="opmaak-knop plek-klaar" onMouseDown={(e) => e.preventDefault()} onClick={onKlaar}>{t("tekstblok.klaar")}</button>
        </span>
      </div>
      {delen.map((d, i) =>
        d.soort === "kop" ? <KopDeel key={i} tekst={d.tekst} label={t("tekstblok.kopLabel")} onWijzig={(n) => wijzig(i, n)} />
          : d.soort === "tekst" ? <TekstDeel key={i} tekst={d.tekst} label={t("tekstblok.label")} onWijzig={(n) => wijzig(i, n)} />
            : isObjectRegels(d.tekst) ? null : (
              <textarea
                key={i}
                className="gemengd-code"
                spellCheck={false}
                defaultValue={d.tekst}
                aria-label={t("tekstblok.codeLabel")}
                title={t("tekstblok.codeLabel")}
                onChange={(e) => wijzig(i, e.target.value)}
              />
            ))}
    </div>
  );
}
