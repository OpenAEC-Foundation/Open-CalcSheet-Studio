/**
 * Een of meer bladen als rapport in de huisstijl van het bureau: omslag, colofon,
 * inhoudsopgave, de uitwerking van elk blad en het achterblad. Een rekenblad is de gewone
 * vorm: de koppen van het eerste niveau in zijn rekentekst zijn de hoofdstukken. De opmaak komt volledig uit het
 * gekozen huisstijlpakket (rapport/huisstijlPakket.ts); deze code kent geen bureau.
 *
 * Zonder pakket blijft de gewone uitdraai gelden.
 */
import { isToetsblad, isVerslag } from "../../../rapport/bladOpPapier";
import { useTranslation } from "react-i18next";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Exemplaar } from "../../../store/projectStore";
import { useProjectStore } from "../../../store/projectStore";
import { A4_PT, letterFamilie, pakketFamilie, type Huisstijlpakket, type Tekstplek } from "../../../rapport/huisstijlPakket";
import { useModelBeeld } from "../../../requirements/model/ModelBeelden";
import { PLANSTATUS_TEKST } from "../../../requirements/plan/PlanEditor";
import { bladSoortVan } from "../../calc/bladSoorten";
import { PrintBlad } from "../../calc/PrintBlad";
import { UitwerkingHtml } from "../../calc/UitwerkingHtml";
import { designerVoor } from "../../calc/designerKeuze";
import type { Uitdraai } from "../../calc/PrintDocument";
import type { Maten } from "../../calc/paginering";
import { useRapportBureau } from "../afdruk/useRapportWeergave";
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
  const val = 'Inter, "Segoe UI", Arial, sans-serif';
  return {
    "--adv-hoofd": p.kleuren.hoofd,
    "--adv-accent": p.kleuren.accent,
    "--adv-kop2": p.kleuren.kop2,
    "--adv-tekst": p.kleuren.tekst,
    "--adv-tabelkop": p.kleuren.tabelkop,
    "--adv-tabelkoptekst": p.kleuren.tabelkoptekst,
    "--adv-lijn": p.kleuren.lijn,
    "--adv-familie": `"${pakketFamilie(p)}", ${val}`,
    // Het raster van het rapport telt tien kolommen op de bladspiegel van het pakket.
    "--adv-kolom": `${(adviesMaten(p).inhoud.breedte / 10).toFixed(3)}mm`,
    // En 43 regels, twee meer dan zonder pakket: op de smallere spiegel lopen teksten eerder door.
    "--adv-rij": `${(Math.floor((adviesMaten(p).inhoud.hoogte / 43) * 1000) / 1000).toFixed(3)}mm`,
    "--adv-letter": `${f(p.gewoon)}${val}`,
    "--adv-vet": `${f(p.vet)}${val}`,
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

/** Een berekening: een blad met een beeld of een toets. Een verslag kan ook toetsregels bevatten, maar blijft een verslag. */
export const isRekenblad = (ex: Exemplaar) => !bladSoortVan(ex) && (isToetsblad(ex.source) || (!isVerslag(ex.source) && !!designerVoor(ex.source)));

/** Een blad dat alleen uit zijn rekentekst bestaat: geen eigen soort, geen getekend beeld erbij. */
export const isTekstblad = (ex: Exemplaar) => !bladSoortVan(ex) && !isRekenblad(ex) && !ex.source.includes("rpa-in-blad");

const familie = (p: Huisstijlpakket, l: string): string => (l ? `"${letterFamilie(p, l)}", Inter, sans-serif` : "Inter, sans-serif");

function Plek({ p, plek, children, breed }: { p: Huisstijlpakket; plek?: Tekstplek; children: ReactNode; breed?: number }) {
  if (!plek || !children) return null;
  const ruimte = breed ?? A4_PT.b - plek.x - 30;
  // Een lange titel (een rapport met drie onderdelen) wordt kleiner in plaats van afgekapt, tot 60 %.
  // Een vette letter is gemiddeld ruim een halve letterhoogte breed; past het zo, dan verandert er niets.
  const nodig = typeof children === "string" ? children.length * plek.pt * (plek.vet || /bold/i.test(plek.letter) ? 0.6 : 0.52) : 0;
  const pt = nodig > ruimte ? Math.round(plek.pt * Math.max(0.6, ruimte / nodig) * 10) / 10 : plek.pt;
  return (
    <div className="adv-plek" style={{ left: `${plek.x}pt`, top: `${plek.y}pt`, fontSize: `${pt}pt`, color: plek.kleur, fontFamily: familie(p, plek.letter), ...(plek.vet ? { fontWeight: 700 } : {}), ...(plek.cursief ? { fontStyle: "italic" } : {}), maxWidth: `${ruimte}pt` }}>
      {children}
    </div>
  );
}

const VEL = { "data-vel-pagina": "rapportvel", "data-vel-breedte": "210", "data-vel-hoogte": "297" };

/** De omslag van een pakket: de foto met de laag eroverheen, de titel, het project en een regel met de gegevens. */
export function Omslag({ p, titel, onder, regel }: { p: Huisstijlpakket; titel: string; onder: string; regel: string }) {
  const foto = useModelBeeld("achter");
  if (!p.omslag) return null;
  const f = p.omslag.foto;
  return (
    <section className="adv-vol">
      <div className="adv-vel" {...VEL}>
        {f && (
          <div className="adv-foto" style={{ left: `${f.x}pt`, top: `${f.y}pt`, width: `${f.b}pt`, height: `${f.h}pt`, ...(foto.url ? {} : { background: p.kleuren.accent }) }}>
            {foto.url && <img src={foto.url} alt="" />}
            {foto.bezig && <span data-afdruk-laadt="" />}
          </div>
        )}
        <img className="adv-achtergrond" src={p.omslag.laag} alt="" />
        <Plek p={p} plek={p.omslag.titel}>{titel}</Plek>
        <Plek p={p} plek={p.omslag.ondertitel}>{onder}</Plek>
        {p.omslag.ondertitel && <Plek p={p} plek={{ ...p.omslag.ondertitel, y: Math.min(p.omslag.ondertitel.y + 34, A4_PT.h - 24), pt: 9.5, kleur: p.kleuren.hoofd, letter: p.gewoon }}>{regel}</Plek>}
      </div>
    </section>
  );
}

export function Achterblad({ p }: { p: Huisstijlpakket }) {
  if (!p.achterblad) return null;
  return (
    <section className="adv-vol">
      <div className="adv-vel" {...VEL}><img className="adv-achtergrond" src={p.achterblad} alt="" /></div>
    </section>
  );
}

/** Het constructierapport tussen de omslag en het achterblad van het pakket. */
export function InOmslag({ p, datum, children }: { p: Huisstijlpakket; datum: string; children: ReactNode }) {
  const g = useProjectStore((s) => s.gegevens);
  const titel = useProjectStore((s) => s.rapport.titel);
  const projectNaam = useProjectStore((s) => s.projectNaam);
  const bureau = useRapportBureau();
  const { t } = useTranslation("rapport");
  const naam = g.project_naam || projectNaam;
  return (
    <>
      <Omslag p={p} titel={titel || naam} onder={[naam, g.gemeente].filter(Boolean).join(", ")}
        regel={[g.project_nummer && t("advies.projectNummer", { nummer: g.project_nummer }), datum, bureau.naam].filter(Boolean).join("  |  ")} />
      {children}
      <Achterblad p={p} />
    </>
  );
}

interface Kop { id: string; nr: string; tekst: string; diep?: boolean; deel?: string }

/** Een blad met `@style specification`: de opmaak van een bestek. */
const isBestek = (html: string) => html.includes('class="rb-bestek"');
/** De twee delen van een bestek, boven hun eerste hoofdstuk in de inhoudsopgave. */
const DELEN = ["Administratieve bepalingen", "Technische bepalingen en werkbeschrijving"];

/** De klassen van een berekening in de huisstijl: de koppen en letters van een tekstblad, met een bladkop. */
export const ADV_REKEN = "adv-blad adv-tekst adv-reken";

export default function AdviesRapport({ bladen, pakket: p, datum }: { bladen: Uitdraai["bladen"]; pakket: Huisstijlpakket; datum: string }) {
  const ex = bladen[0].ex;
  const meer = bladen.length > 1;
  // Eén berekening is geen rapport: alleen het blad zelf, op het papier van het bureau.
  const los = !meer && isRekenblad(ex);
  const { t } = useTranslation("rapport");
  const g = useProjectStore((s) => s.gegevens);
  const rapport = useProjectStore((s) => s.rapport);
  const projectNaam = useProjectStore((s) => s.projectNaam);
  const bureau = useRapportBureau();
  const maten = adviesMaten(p);
  const inhoud = useRef<HTMLElement>(null);
  const [koppen, setKoppen] = useState<Kop[]>([]);
  const bestek = bladen.some((b) => isBestek(b.html));

  // De hoofdstukken staan pas vast als de inhoud er is: nummer ze, en zet ze in de inhoudsopgave.
  useLayoutEffect(() => {
    const el = inhoud.current?.parentElement;
    if (!el) return;
    const lees = () => {
      let teller = 0;
      const nu = [...el.querySelectorAll<HTMLElement>(`.adv-blad > .plan-papier-kop:not(.alleen-los), .adv-blad .ifc-calc > h1, .adv-reken > .print-blad-kop${bestek ? ", .adv-bestek .ifc-calc > h2" : ""}`)].filter((k) => k.offsetHeight > 0).map((k, i): Kop => {
        const id = `adv-${i}`;
        if (k.dataset.inhoud !== id) k.dataset.inhoud = id;
        // Een berekening is een hoofdstuk: haar bladkop draagt het nummer, haar paragrafen staan eronder.
        if (k.classList.contains("print-blad-kop")) {
          const nr = String(++teller);
          const vak = k.querySelector(".print-blad-nr");
          if (vak && vak.textContent !== nr) vak.textContent = nr;
          return { id, nr, tekst: k.querySelector(".print-blad-naam")?.textContent ?? "" };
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
      setKoppen((oud) => (JSON.stringify(oud) === JSON.stringify(nu) ? oud : nu));
    };
    lees();
    const mo = new MutationObserver(lees);
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    return () => mo.disconnect();
  }, [ex.id, bladen.length, bestek]);

  const naam = g.project_naam || projectNaam;
  // Eén blad draagt zijn eigen naam op de omslag; meer bladen samen die van het rapport.
  const titel = meer ? rapport.titel || naam : ex.naam;
  const status = ex.quickscan?.status ?? ex.plan?.status ?? ex.bbl?.status;
  const advies = bureau.naam || p.naam;
  const adres = [bureau.adres, [bureau.postcode, bureau.plaats].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const velden: Record<string, string> = {
    project: [g.project_nummer, naam].filter(Boolean).join("  "),
    opdrachtgever_naam: g.opdrachtgever || "",
    opdrachtgever_adres: rapport.opdrachtgeverAdres.split("\n").map((r) => r.trim()).filter(Boolean).join(", "),
    adviseur_bedrijf: advies,
    adviseur_naam: adres || p.adres.split("|").slice(0, 2).map((x) => x.trim()).join(", "),
    normen: ex.quickscan ? "Omgevingswet" : ex.bbl ? "Besluit bouwwerken leefomgeving" : ex.energie ? "NTA 8800" : "—",
    documentgegevens: ex.quickscan ? "Openbare kaarten en bronnen" : "Projectgegevens",
    datum,
    fase: g.fase || "—",
    status: status ? PLANSTATUS_TEKST[status] : "Concept",
    kenmerk: rapport.kenmerk || [g.project_nummer, titel].filter(Boolean).join(" "),
  };
  const onder = [naam, g.gemeente].filter(Boolean).join(", ");
  const regel = [g.project_nummer && t("advies.projectNummer", { nummer: g.project_nummer }), datum, status ? PLANSTATUS_TEKST[status].toLowerCase() : "", advies].filter(Boolean).join("  |  ");

  return (
    <>
      {!los && <Omslag p={p} titel={titel} onder={onder} regel={regel} />}
      {!los && p.colofon && (
        <section className="adv-vol">
          <div className="adv-vel" {...VEL}>
            <img className="adv-achtergrond" src={p.colofon.achtergrond} alt="" />
            <Plek p={p} plek={p.colofon.titel}>{titel}</Plek>
            <Plek p={p} plek={p.colofon.ondertitel}>{[naam, g.locatie].filter(Boolean).join(", ")}</Plek>
            {p.colofon.velden.map((v) => <Plek key={v.sleutel} p={p} plek={{ ...v.plek, pt: Math.min(v.plek.pt, 9) }} breed={290}>{velden[v.sleutel]}</Plek>)}
            <Plek p={p} plek={p.colofon.nummer}>2</Plek>
          </div>
        </section>
      )}
      {!los && <section className={`adv-blad adv-toc${bestek ? " adv-toc-bestek" : ""}`} ref={inhoud}>
        <h1 className="adv-toc-titel">{t("advies.inhoud")}</h1>
        {koppen.flatMap((k) => [
          k.deel && <div className="adv-toc-deel" key={`deel-${k.id}`}>{k.deel}</div>,
          <div className={`adv-toc-regel${k.diep ? " adv-toc-diep" : ""}`} key={k.id}><i>{k.nr}</i><span>{k.tekst}</span><b data-inhoud-doel={k.id} /></div>,
        ])}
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
