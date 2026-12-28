/**
 * Een of meer bladen als rapport in de huisstijl van het bureau: omslag, colofon,
 * inhoudsopgave, de uitwerking van elk blad en het achterblad. Een rekenblad is de gewone
 * vorm: de koppen van het eerste niveau in zijn rekentekst zijn de hoofdstukken. De opmaak komt volledig uit het
 * gekozen huisstijlpakket (rapport/huisstijlPakket.ts); deze code kent geen bureau.
 *
 * Er is altijd een pakket: zonder keuze de standaardopmaak (rapport/standaardPakket.ts).
 */
import { isRekentekst, isToetsblad, isVerslag } from "../../../rapport/bladOpPapier";
import { useTranslation } from "react-i18next";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Exemplaar } from "../../../store/projectStore";
import { letterFamilie, pakketFamilie, type Huisstijlpakket } from "../../../rapport/huisstijlPakket";
import { PLANSTATUS_TEKST } from "../../../requirements/plan/PlanEditor";
import { bladSoortVan } from "../../calc/bladSoorten";
import { PrintBlad } from "../../calc/PrintBlad";
import { UitwerkingHtml } from "../../calc/UitwerkingHtml";
import { designerVoor } from "../../calc/designerKeuze";
import type { Uitdraai } from "../../calc/PrintDocument";
import type { Maten } from "../../calc/paginering";
import NormenTabel from "./NormenTabel";
import InhoudsRegels, { type Regel } from "./InhoudsRegels";
import { Achterblad, Colofon, Omslag, useDocumentgegevens } from "./Voorwerk";
import "./AdviesRapport.css";

const MM = 25.4 / 72;

/** De bladspiegel van een pakket, in millimeter. */
export function adviesMaten(p: Huisstijlpakket): Maten {
  const m = p.pagina.marge;
  const marge = { boven: m.boven * MM, rechts: m.rechts * MM, onder: m.onder * MM, links: m.links * MM };
  const hoogte = 297 - marge.boven - marge.onder;
  return { marge, inhoud: { breedte: 210 - marge.links - marge.rechts, hoogte, vulhoogte: hoogte - 4 } };
}

/** De huisstijl als CSS-variabelen, voor de meetopstelling en elk vel. */
export function adviesVariabelen(p: Huisstijlpakket): Record<string, string> {
  const f = (l: string) => (l ? `"${letterFamilie(p, l)}", ` : "");
  const val = p.families?.gewoon ?? 'Inter, "Segoe UI", Arial, sans-serif';
  return {
    "--adv-hoofd": p.kleuren.hoofd,
    "--adv-accent": p.kleuren.accent,
    "--adv-kop2": p.kleuren.kop2,
    "--adv-tekst": p.kleuren.tekst,
    "--adv-tabelkop": p.kleuren.tabelkop,
    "--adv-tabelkoptekst": p.kleuren.tabelkoptekst,
    "--adv-lijn": p.kleuren.lijn,
    "--adv-familie": `${p.gewoon ? `"${pakketFamilie(p)}", ` : ""}${val}`,
    // Het raster van het rapport telt tien kolommen op de bladspiegel van het pakket.
    "--adv-kolom": `${(adviesMaten(p).inhoud.breedte / 10).toFixed(3)}mm`,
    // En 43 regels, twee meer dan zonder pakket: op de smallere spiegel lopen teksten eerder door.
    "--adv-rij": `${(Math.floor((adviesMaten(p).inhoud.hoogte / 43) * 1000) / 1000).toFixed(3)}mm`,
    "--adv-letter": `${f(p.gewoon)}${val}`,
    "--adv-vet": `${f(p.vet)}${val}`,
    // De koppen: de letter die het pakket ervoor noemt, anders de gewone letter.
    "--adv-kopletter": `${f(p.kopletter ?? p.gewoon)}${p.families?.kop ?? val}`,
    "--adv-cursief": `${f(p.cursief)}${val}`,
    // Een eigen vette letter is zelf al vet; de terugvalletter (of dezelfde letter als de tekst) krijgt het gewicht.
    "--adv-vet-gewicht": p.vet && p.vet !== p.gewoon ? "400" : "700",
  };
}

/** Het paginanummer op een vel. */
export function adviesNummer(p: Huisstijlpakket, nummer: number): HTMLElement | null {
  const n = p.pagina.nummer;
  if (!n) return null;
  const el = document.createElement("div");
  el.className = "adv-nummer";
  el.textContent = String(nummer);
  Object.assign(el.style, { left: `${n.x}pt`, top: `${n.y}pt`, fontSize: `${n.pt}pt`, color: n.kleur });
  return el;
}

/** Een berekening: een blad dat iets uitrekent, toetst of tekent. Een verslag kan ook toetsregels bevatten, maar blijft een verslag. */
export const isRekenblad = (ex: Exemplaar) => !bladSoortVan(ex) && (isToetsblad(ex.source) || isRekentekst(ex.source) || (!isVerslag(ex.source) && !!designerVoor(ex.source)));

/** Een blad dat alleen uit zijn rekentekst bestaat: geen eigen soort, geen getekend beeld erbij. */
export const isTekstblad = (ex: Exemplaar) => !bladSoortVan(ex) && !isRekenblad(ex) && !ex.source.includes("rpa-in-blad");

/** Het rapport tussen de omslag met het colofon en het achterblad. */
export function InOmslag({ p, taal, children }: { p: Huisstijlpakket; taal: string; children: ReactNode }) {
  const d = useDocumentgegevens(p, taal);
  return (
    <>
      <Omslag p={p} titel={d.titel} onder={d.onder} regel={d.regel} />
      <Colofon p={p} titel={d.titel} plaats={d.plaats} gegevens={d.gegevens} />
      {children}
      <Achterblad p={p} />
    </>
  );
}

/** Een blad met `@style specification`: de opmaak van een bestek. */
const isBestek = (html: string) => html.includes('class="rb-bestek"');
/** De twee delen van een bestek, boven hun eerste hoofdstuk in de inhoudsopgave. */
const DELEN = ["Administratieve bepalingen", "Technische bepalingen en werkbeschrijving"];

/** Tot zoveel regels (ongeveer twee vellen) staan ook de paragrafen in de inhoudsopgave. */
const INHOUD_MET_PARAGRAFEN = 80;

/** De klassen van een berekening in de huisstijl: de koppen en letters van een tekstblad, met een bladkop. */
export const ADV_REKEN = "adv-blad adv-tekst adv-reken";

export default function AdviesRapport({ bladen, normen, pakket: p }: Pick<Uitdraai, "bladen" | "normen"> & { pakket: Huisstijlpakket }) {
  const ex = bladen[0].ex;
  const meer = bladen.length > 1;
  // Eén berekening is geen rapport: alleen het blad zelf, op het papier van het bureau.
  const los = !meer && isRekenblad(ex);
  const { t, i18n } = useTranslation("rapport");
  const maten = adviesMaten(p);
  const inhoud = useRef<HTMLElement>(null);
  const [koppen, setKoppen] = useState<Regel[]>([]);
  const bestek = bladen.some((b) => isBestek(b.html));

  // De hoofdstukken staan pas vast als de inhoud er is: nummer ze, en zet ze in de inhoudsopgave.
  useLayoutEffect(() => {
    const el = inhoud.current?.parentElement;
    if (!el) return;
    const lees = () => {
      let teller = 0;
      const nu = [...el.querySelectorAll<HTMLElement>(`.adv-blad > .plan-papier-kop:not(.alleen-los), .adv-blad .ifc-calc > h1, .adv-reken > .print-blad-kop${bestek ? ", .adv-bestek .ifc-calc > h2" : ""}`)].filter((k) => k.offsetHeight > 0).map((k, i): Regel => {
        const id = `adv-${i}`;
        if (k.dataset.inhoud !== id) k.dataset.inhoud = id;
        // Een berekening is een hoofdstuk: haar bladkop draagt het nummer, haar paragrafen staan eronder.
        if (k.classList.contains("print-blad-kop")) {
          const nr = String(++teller);
          const vak = k.querySelector(".print-blad-nr");
          if (vak && vak.textContent !== nr) vak.textContent = nr;
          const oordeel = k.querySelector(".print-oordeel");
          return {
            id, nr, tekst: k.querySelector(".print-blad-naam")?.textContent ?? "",
            uc: k.querySelector(".print-blad-uc")?.textContent ?? undefined,
            oordeel: oordeel && oordeel.textContent !== "—" ? (oordeel.textContent ?? undefined) : undefined,
            goed: oordeel?.classList.contains("goed") ? true : oordeel?.classList.contains("fout") ? false : undefined,
          };
        }
        if (k.closest(".adv-reken")) {
          const m = /^(\d+[a-z]?)\.?\s+(.+)$/.exec(k.textContent ?? "");
          return { id, nr: m ? `${teller}.${m[1]}` : "", tekst: m?.[2] ?? k.textContent ?? "", diep: true };
        }
        // Een kop met een eigen nummer (een bestek: 00, 01, …; een bijlage: A) houdt dat, en
        // een kop met `class="rb-los"` heeft er geen.
        if (k.tagName === "H2") {
          const m = /^([\d.]+)\s+(.+)$/.exec(k.textContent ?? "");
          return { id, nr: m?.[1] ?? "", tekst: m?.[2] ?? k.textContent ?? "", diep: true };
        }
        const eigen = /^(?:Bijlage |Annex |Appendix )?(\d{2}|[A-Z](?=:)|\d{1,2}(?=\.\s)):? ?\.?\s*(.+)$/.exec(k.textContent ?? "");
        const los = k.classList.contains("rb-los");
        const nr = eigen?.[1] ?? (los ? "" : String(++teller));
        const opPapier = eigen || los ? "" : nr;
        if (k.dataset.nr !== opPapier) k.dataset.nr = opPapier;
        return { id, nr, tekst: eigen?.[2] ?? k.textContent ?? "" };
      });
      if (bestek) {
        const eerste = nu.find((k) => /^0[0-4]$/.test(k.nr));
        const tweede = nu.find((k) => !k.diep && /^\d\d$/.test(k.nr) && Number(k.nr) >= 5);
        if (eerste) eerste.deel = DELEN[0];
        if (tweede) tweede.deel = DELEN[1];
      }
      // Veel bladen: alleen de bladen zelf, anders is de inhoudsopgave langer dan een berekening.
      const lang = !bestek && nu.length > INHOUD_MET_PARAGRAFEN;
      const regels = lang ? nu.filter((k) => !k.diep) : nu;
      setKoppen((oud) => (JSON.stringify(oud) === JSON.stringify(regels) ? oud : regels));
    };
    lees();
    const mo = new MutationObserver(lees);
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    return () => mo.disconnect();
  }, [ex.id, bladen.length, bestek]);

  const status = ex.quickscan?.status ?? ex.plan?.status ?? ex.bbl?.status;
  const d = useDocumentgegevens(p, i18n.language, {
    // Eén blad draagt zijn eigen naam op de omslag; meer bladen samen die van het rapport.
    titel: meer ? undefined : ex.naam,
    status: status ? PLANSTATUS_TEKST[status] : undefined,
    normen: ex.quickscan ? "Omgevingswet" : ex.bbl ? "Besluit bouwwerken leefomgeving" : ex.energie ? "NTA 8800" : bladen.some((b) => isRekenblad(b.ex)) ? undefined : "—",
    documentgegevens: ex.quickscan ? "Openbare kaarten en bronnen" : "Projectgegevens",
  });

  return (
    <>
      {!los && <Omslag p={p} titel={d.titel} onder={d.onder} regel={d.regel} />}
      {!los && <Colofon p={p} titel={d.titel} plaats={d.plaats} gegevens={d.gegevens} />}
      {!los && <section className={`adv-blad adv-toc${bestek ? " adv-toc-bestek" : ""}`} ref={inhoud}>
        <h1 className="adv-toc-titel">{t("advies.inhoud")}</h1>
        <InhoudsRegels regels={koppen} />
        {bladen.some((b) => isRekenblad(b.ex)) && <NormenTabel normen={normen} />}
      </section>}
        {bladen.filter((b) => !isTekstblad(b.ex) || b.html.replace(/<[^>]*>/g, "").trim() !== "").map((b, i) => {
          const soort = bladSoortVan(b.ex);
          if (soort?.HeelBlad) return <soort.HeelBlad key={b.ex.id} ex={b.ex} nummer={i + 1} />;
          if (soort) {
            return (
              <section key={b.ex.id} className="print-blad print-pdf adv-blad">
                {/* Een energieblad begint meteen met een eigen hoofdstuk. */}
                {!b.ex.energie && <h3 className="plan-papier-kop">{meer ? b.ex.naam : t("advies.samenvatting")}</h3>}
                <soort.Afdruk ex={b.ex} maten={maten} />
              </section>
            );
          }
          if (!isTekstblad(b.ex)) {
            return <PrintBlad key={b.ex.id} ex={b.ex} html={b.html} nummer={i + 1} resultaat={b.resultaat} titelInKop eenheden={b.eenheden} maten={maten} klasse={ADV_REKEN} />;
          }
          return <section key={b.ex.id} className={`print-blad adv-blad adv-tekst${isBestek(b.html) ? " adv-bestek" : ""}`}><UitwerkingHtml html={b.html} bladId={b.ex.id} /></section>;
        })}
      {!los && <Achterblad p={p} />}
    </>
  );
}
