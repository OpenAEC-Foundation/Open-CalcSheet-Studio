import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { htmlVan, opslagVan, rijenVan, rijenVanHtml, type Rij } from "../../../rapport/opmaaktekst";
import "./OpmaakVeld.css";

/** De opdrachten van de balk, met de naam die de browser eraan geeft. */
const OPDRACHTEN = {
  vet: "bold",
  cursief: "italic",
  onderstreept: "underline",
  laag: "subscript",
  hoog: "superscript",
  punten: "insertUnorderedList",
  nummers: "insertOrderedList",
} as const;

type Opdracht = keyof typeof OPDRACHTEN | "kop";

/** Wat er in een leeg veld staat: een alinea met hoogte, zodat de aanwijzer erin kan. */
const LEEG = "<p><br></p>";

/** Geplakte tekst zonder html: elke regel een alinea. */
function rijenVanRegels(tekst: string): Rij[] {
  return tekst.split(/\r\n|\r|\n/).map((regel): Rij => {
    const t = regel.trim();
    return t === "" ? { soort: "leeg", delen: [] } : { soort: "alinea", delen: [{ tekst: t }] };
  });
}

/**
 * Een tekst van het rapport bewerken met de opmaak in beeld: vet, cursief, onderstreept, hoog
 * en laag, een kop, een opsomming en een nummering. Je typt in de tekst zoals hij in het
 * rapport komt; wat eruit komt is gewone tekst als er geen opmaak in staat, en anders html
 * (rapport/opmaaktekst.ts).
 *
 * Wat de browser in het veld zet, gaat niet zo het rapport in: het wordt gelezen tot rijen en
 * opnieuw geschreven. Geplakte tekst uit een tekstverwerker houdt zo alleen de opmaak die het
 * rapport kent.
 */
export default function OpmaakVeld({ waarde, onChange, subkoppen, placeholder, klasse = "", label, autoFocus = false, onEscape, extra }: {
  /** De tekst zoals hij in het rapport staat: gewone tekst of html. */
  waarde: string;
  onChange: (waarde: string) => void;
  /** rapport.opmaak.subkoppen: in gewone tekst is een korte regel op ":" een kop. */
  subkoppen: boolean;
  placeholder?: string;
  /** Extra klasse op het veld, bijvoorbeeld de letter van het rapport. */
  klasse?: string;
  label?: string;
  autoFocus?: boolean;
  onEscape?: () => void;
  /** Rechts in de balk, bijvoorbeeld een knop Klaar. */
  extra?: ReactNode;
}) {
  const { t } = useTranslation("rapport");
  const veld = useRef<HTMLDivElement>(null);
  /** Wat het veld nu toont, als het uit het veld zelf kwam: dan hoeft het niet opnieuw gevuld. */
  const getoond = useRef<string | null>(null);
  const [aan, zetAan] = useState<Partial<Record<Opdracht, boolean>>>({});
  const [leeg, zetLeeg] = useState(waarde.trim() === "");

  // Van buiten veranderd (een standaardtekst gekozen, ongedaan maken, een andere tekst): opnieuw vullen.
  useLayoutEffect(() => {
    const el = veld.current;
    const sleutel = `${subkoppen ? 1 : 0}${waarde}`;
    if (!el || getoond.current === sleutel) return;
    getoond.current = sleutel;
    el.innerHTML = htmlVan(rijenVan(waarde, subkoppen), "<br>") || LEEG;
    zetLeeg(waarde.trim() === "");
  }, [waarde, subkoppen]);

  useEffect(() => {
    if (autoFocus) veld.current?.focus();
  }, [autoFocus]);

  const leesStand = useCallback(() => {
    const el = veld.current;
    const keuze = document.getSelection();
    if (!el || !keuze?.anchorNode || !el.contains(keuze.anchorNode)) return;
    const stand: Partial<Record<Opdracht, boolean>> = {};
    for (const [naam, opdracht] of Object.entries(OPDRACHTEN)) stand[naam as Opdracht] = document.queryCommandState(opdracht);
    stand.kop = /^h[1-6]$/i.test(document.queryCommandValue("formatBlock"));
    // In een kop is alles vet: dat is geen vet van de gebruiker.
    if (stand.kop) stand.vet = false;
    zetAan(stand);
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", leesStand);
    return () => document.removeEventListener("selectionchange", leesStand);
  }, [leesStand]);

  const meld = () => {
    const el = veld.current;
    if (!el) return;
    const nieuw = opslagVan(rijenVanHtml(el.innerHTML), subkoppen);
    getoond.current = `${subkoppen ? 1 : 0}${nieuw}`;
    zetLeeg(nieuw === "");
    if (nieuw !== waarde) onChange(nieuw);
  };

  const voerUit = (naam: Opdracht) => {
    veld.current?.focus();
    if (naam === "kop") document.execCommand("formatBlock", false, aan.kop ? "p" : "h4");
    else document.execCommand(OPDRACHTEN[naam]);
    meld();
    leesStand();
  };

  const plak = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const rijen = html ? rijenVanHtml(html) : rijenVanRegels(e.clipboardData.getData("text/plain"));
    if (rijen.length === 0) return;
    // Eén alinea komt in de regel waar de aanwijzer staat; meer rijen komen als rijen.
    const alsHtml = htmlVan(rijen, "<br>");
    const enkel = rijen.length === 1 && rijen[0].soort === "alinea" ? /^<p>(.*)<\/p>$/s.exec(alsHtml)?.[1] : undefined;
    document.execCommand("insertHTML", false, enkel ?? alsHtml);
    meld();
  };

  const knop = (naam: Opdracht, teken: ReactNode) => (
    <button
      key={naam}
      type="button"
      className={`opmaak-knop opmaak-knop-${naam}${aan[naam] ? " aan" : ""}`}
      title={t(`opmaak.${naam}`)}
      aria-label={t(`opmaak.${naam}`)}
      aria-pressed={!!aan[naam]}
      // De keuze in de tekst blijft staan: de knop neemt de aanwijzer niet over.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => voerUit(naam)}
    >
      {teken}
    </button>
  );

  return (
    <div className="opmaak-veld">
      <div className="opmaak-balk" role="toolbar" aria-label={t("opmaak.balk")}>
        {knop("vet", <b>B</b>)}
        {knop("cursief", <i>I</i>)}
        {knop("onderstreept", <u>U</u>)}
        {knop("laag", <>x<sub>2</sub></>)}
        {knop("hoog", <>x<sup>2</sup></>)}
        <span className="opmaak-scheiding" aria-hidden="true" />
        {knop("kop", t("opmaak.kopKnop"))}
        {knop("punten", "•—")}
        {knop("nummers", "1.")}
        <span className="opmaak-scheiding" aria-hidden="true" />
        <button
          type="button"
          className="opmaak-knop"
          title={t("opmaak.wis")}
          aria-label={t("opmaak.wis")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            veld.current?.focus();
            document.execCommand("removeFormat");
            meld();
            leesStand();
          }}
        >
          <span className="opmaak-wis">T</span>
        </button>
        {extra && <span className="opmaak-extra">{extra}</span>}
      </div>
      <div
        ref={veld}
        className={`opmaak-tekst ${klasse}`.trim()}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        spellCheck
        data-leeg={leeg ? "" : undefined}
        data-placeholder={placeholder}
        onFocus={() => {
          // Enter maakt een alinea, en opmaak komt als element (<b>), niet als stijl.
          document.execCommand("defaultParagraphSeparator", false, "p");
          document.execCommand("styleWithCSS", false, "false");
          leesStand();
        }}
        onInput={meld}
        onPaste={plak}
        onKeyDown={(e) => {
          if (e.key === "Escape" && onEscape) {
            e.preventDefault();
            onEscape();
          }
        }}
      />
    </div>
  );
}
