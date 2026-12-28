/**
 * Het voorwerk en het achterblad van elk rapport: omslag, colofon en achterblad. Een
 * constructierapport, een project met een eigen voorblad, een bestek, een plan van eisen en een
 * bundel rekenbladen beginnen allemaal hiermee. De opmaak komt uit het huisstijlpakket
 * (rapport/huisstijlPakket.ts, rapport/standaardPakket.ts); deze code kent geen bureau.
 */
import i18next from "i18next";
import { useMemo, type ReactNode } from "react";
import { landcode } from "../../../i18n/talen";
import { A4_PT, letterFamilie, type Huisstijlpakket, type Tekstplek, type VasteTekst } from "../../../rapport/huisstijlPakket";
import { eersteDatum, rapportStatus } from "../../../rapport/revisies";
import type { RevisieStatus } from "../../../rapport/model";
import { legVoorwerkVast } from "../../../rapport/document/voorwerk";
import { adresregel } from "../../../rapport/standaardPakket";
import { useModelBeeld } from "../../../requirements/model/ModelBeelden";
import { projectWaarde } from "../../../store/projectGegevens";
import { vastgelegdeNormen } from "../../../store/projectNormen";
import { useProjectStore } from "../../../store/projectStore";
import { useRapportBureau } from "../afdruk/useRapportWeergave";

const GEWOON = 'Inter, "Segoe UI", Arial, sans-serif';

/** De letters van een pakket als CSS: een eigen letter, en anders de familie die het pakket noemt. */
export const letterCss = (p: Huisstijlpakket, letter: string, kop = false): string =>
  `${letter ? `"${letterFamilie(p, letter)}", ` : ""}${(kop ? p.families?.kop : p.families?.gewoon) ?? GEWOON}`;

export function Plek({ p, plek, children, breed }: { p: Huisstijlpakket; plek?: Tekstplek; children: ReactNode; breed?: number }) {
  if (!plek || !children) return null;
  return (
    <div className="adv-plek" style={{
      left: `${plek.x}pt`, top: `${plek.y}pt`, fontSize: `${plek.pt}pt`, color: plek.kleur, fontFamily: letterCss(p, plek.letter, plek.kop),
      ...(plek.vet ? { fontWeight: 700 } : {}), ...(plek.cursief ? { fontStyle: "italic" } : {}), maxWidth: `${breed ?? A4_PT.b - plek.x - 20}pt`,
    }}>
      {children}
    </div>
  );
}

const Vast = ({ p, teksten }: { p: Huisstijlpakket; teksten?: readonly VasteTekst[] }) => (
  <>{teksten?.map((v, i) => <Plek key={i} p={p} plek={v}>{v.tekst}</Plek>)}</>
);

export const VEL = { "data-vel-pagina": "rapportvel", "data-vel-breedte": "210", "data-vel-hoogte": "297" };

/** De omslag: de foto met de laag eroverheen, de titel, het project en een regel met de gegevens. */
export function Omslag({ p, titel, onder, regel }: { p: Huisstijlpakket; titel: string; onder: string; regel: string }) {
  const foto = useModelBeeld("achter");
  if (!p.omslag) return null;
  const f = p.omslag.foto;
  const beeld = f && (foto.url || !p.omslag.alleenMetFoto) && (
    <div className="adv-foto" style={{ left: `${f.x}pt`, top: `${f.y}pt`, width: `${f.b}pt`, height: `${f.h}pt`, ...(foto.url ? {} : { background: p.kleuren.accent }) }}>
      {foto.url && <img src={foto.url} alt="" />}
    </div>
  );
  const laag = <img className="adv-achtergrond" src={p.omslag.laag} alt="" />;
  return (
    <section className="adv-vol">
      <div className="adv-vel" {...VEL}>
        {/* Een laag met een uitsparing ligt op de foto; een laag zonder ligt eronder. */}
        {p.omslag.alleenMetFoto ? <>{laag}{beeld}</> : <>{beeld}{laag}</>}
        {foto.bezig && <span data-afdruk-laadt="" />}
        <Vast p={p} teksten={p.omslag.vast} />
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
      <div className="adv-vel" {...VEL}><img className="adv-achtergrond" src={p.achterblad} alt="" /><Vast p={p} teksten={p.achterVast} /></div>
    </section>
  );
}

/** Een regel van het colofon: de sleutel uit het pakket, het bijschrift en de waarde. */
export interface Gegeven { sleutel: string; label: string; waarde: string }

const STATUS_SLEUTEL: Record<RevisieStatus, string> = {
  concept: "revisies.statussen.concept",
  "ter goedkeuring": "revisies.statussen.terGoedkeuring",
  definitief: "revisies.statussen.definitief",
};
const hoofdletter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Wat er afwijkt van de projectgegevens: een plan of quickscan heeft een eigen status en grondslag. */
export interface Eigen { titel?: string; status?: string; normen?: string; documentgegevens?: string }

/**
 * De documentgegevens van het rapport, op volgorde. Eén bron voor elk rapport: de
 * projectgegevens, het rapport (titel, kenmerk, fase, revisies) en het bureau.
 */
export function useDocumentgegevens(p: Huisstijlpakket, taal: string, eigen: Eigen = {}) {
  const g = useProjectStore((s) => s.gegevens);
  const rapport = useProjectStore((s) => s.rapport);
  const projectNaam = useProjectStore((s) => s.projectNaam);
  const bureau = useRapportBureau();
  const { titel: eigenTitel, status: eigenStatus, normen: eigenNormen, documentgegevens } = eigen;
  return useMemo(() => {
    const t = i18next.getFixedT(taal, "rapport");
    const op = i18next.getFixedT(taal, "beelden");
    const vandaag = new Date().toLocaleDateString(landcode(taal), { day: "numeric", month: "long", year: "numeric" });
    const naam = g.project_naam || projectNaam;
    const titel = eigenTitel || rapport.titel || naam;
    const revisie = rapportStatus(rapport.revisies);
    const status = eigenStatus || hoofdletter(t(STATUS_SLEUTEL[revisie || "concept"]));
    const datum = eersteDatum(rapport.revisies) || vandaag;
    const vast = vastgelegdeNormen(g).map((n) => [n.norm, n.editie.trim(), n.nb.trim()].filter(Boolean).join(", "));
    const fase = rapport.fase ? t(`afdruk.fasen.${rapport.fase}`) : g.fase || "";
    const adviseur = bureau.naam || p.naam;
    const adres = adresregel(bureau) || p.adres.split("|").slice(0, 2).map((x) => x.trim()).filter(Boolean).join(", ");
    const opdrachtgeverAdres = rapport.opdrachtgeverAdres.split("\n").map((r) => r.trim()).filter(Boolean).join(", ");
    const rij = (sleutel: string, label: string, waarde: string | undefined): Gegeven[] => (waarde ? [{ sleutel, label, waarde }] : []);
    const vb = (k: string) => t(`afdruk.voorblad.${k}`);
    const gegevens: Gegeven[] = [
      ...rij("project", vb("project"), [g.project_nummer, naam].filter(Boolean).join("  ")),
      ...rij("locatie", op("afdruk.locatie"), g.locatie),
      ...rij("opdrachtgever_naam", vb("inOpdrachtVan"), g.opdrachtgever),
      ...rij("opdrachtgever_adres", "", opdrachtgeverAdres),
      ...rij("adviseur_bedrijf", vb("adviseur"), adviseur),
      ...rij("adviseur_naam", "", adres),
      ...rij("verantwoordelijk", vb("verantwoordelijk"), rapport.verantwoordelijk || g.constructeur),
      ...rij("uitvoerend", vb("uitvoerend"), rapport.uitvoerend),
      ...rij("normen", vb("normen"), eigenNormen || vast.join("; ") || rapport.normen),
      ...rij("gevolgklasse", op("afdruk.gevolgklasse"), !eigenNormen && g.CC ? [`CC${g.CC}`, g.DesignLife && op("afdruk.jaar", { n: projectWaarde(g, "DesignLife") })].filter(Boolean).join(", ") : ""),
      ...rij("documentgegevens", vb("documentgegevens"), documentgegevens),
      ...rij("datum", op("afdruk.datumRapport"), datum),
      ...rapport.revisies.slice(1).flatMap((r) => rij(`revisie-${r.code}`, `${vb("datumWijz")} ${r.code}`, r.datum)),
      ...rij("fase", vb("fase"), fase),
      ...rij("status", vb("status"), status),
      ...rij("kenmerk", vb("kenmerk"), rapport.kenmerk || [g.project_nummer, titel].filter(Boolean).join(" ")),
    ];
    return {
      titel,
      onder: [naam, g.gemeente].filter(Boolean).join(", "),
      plaats: [naam, g.locatie].filter(Boolean).join(", "),
      regel: [g.project_nummer && t("advies.projectNummer", { nummer: g.project_nummer }), datum, status.toLowerCase(), adviseur].filter(Boolean).join("  |  "),
      gegevens,
    };
  }, [taal, g, rapport, projectNaam, bureau, p, eigenTitel, eigenStatus, eigenNormen, documentgegevens]);
}

/** De hoogte van een rij in de kleine tabel onder de vaste velden, in punten. */
const RIJ_KLEIN = 17;

function Tabel({ p, rijen, x, y, breedte, klein }: { p: Huisstijlpakket; rijen: readonly Gegeven[]; x: number; y: number; breedte: number; klein?: boolean }) {
  if (rijen.length === 0) return null;
  return (
    <table className={`adv-colofon-tabel${klein ? " klein" : ""}`} style={{ left: `${x}pt`, top: `${y}pt`, width: `${breedte}pt`, fontSize: klein ? "8pt" : "9pt", fontFamily: letterCss(p, p.gewoon), color: p.kleuren.tekst }}>
      <tbody>
        {rijen.map((r) => (
          <tr key={r.sleutel} className={r.label ? "" : "adv-colofon-vervolg"} style={{ borderColor: p.kleuren.lijn }}>
            <th style={{ color: p.kleuren.kop2, fontFamily: letterCss(p, p.vet || p.gewoon, true), fontWeight: p.vet && p.vet !== p.gewoon ? 400 : 600 }}>{r.label}</th>
            <td>{r.waarde}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Regels onder een andere, zonder eigen bijschrift op het briefpapier: leeg blijft leeg. */
const VERVOLG = new Set(["opdrachtgever_contact", "opdrachtgever_adres", "adviseur_naam"]);

/** Het colofon. Een pakket met een eigen colofonvel krijgt zijn velden op hun plek; wat daar geen plek heeft, staat eronder. */
export function Colofon({ p, titel, plaats, gegevens }: { p: Huisstijlpakket; titel: string; plaats: string; gegevens: readonly Gegeven[] }) {
  const c = p.colofon;
  if (!c) return null;
  const waarde = new Map(gegevens.map((g) => [g.sleutel, g.waarde]));
  const eigen = new Set(c.velden.map((v) => v.sleutel));
  // De locatie staat al onder de titel.
  const over = c.velden.length ? gegevens.filter((g) => g.label && g.sleutel !== "locatie" && !eigen.has(g.sleutel)) : [];
  const onder = Math.max(0, ...c.velden.map((v) => v.plek.y));
  const links = Math.min(...c.velden.map((v) => v.plek.x), A4_PT.b);
  // Niet over de voet van het briefpapier heen: wat niet past, valt weg, de nieuwste revisie als laatste.
  const plaatsen = Math.max(0, Math.floor((A4_PT.h - p.pagina.marge.onder - onder - 10) / RIJ_KLEIN));
  const rest = over.length > plaatsen ? [...over.slice(0, Math.max(0, plaatsen - 1)), ...over.slice(-1)].slice(0, plaatsen) : over;
  const vastleggen = (el: HTMLElement | null) => legVoorwerkVast(el, {
    titel, ondertitel: plaats, logo: p.logoLicht ?? p.logo, gegevens: gegevens.filter((g) => g.waarde !== "—").map(({ label, waarde: w }) => ({ label, waarde: w })),
  });
  return (
    <section className="adv-vol" data-voorwerk="" ref={vastleggen}>
      <div className="adv-vel" {...VEL}>
        <img className="adv-achtergrond" src={c.achtergrond} alt="" />
        <Plek p={p} plek={c.titel}>{titel}</Plek>
        <Plek p={p} plek={c.ondertitel}>{plaats}</Plek>
        {c.velden.map((v) => <Plek key={v.sleutel} p={p} plek={{ ...v.plek, pt: Math.min(v.plek.pt, 9) }} breed={330}>{waarde.get(v.sleutel) ?? (VERVOLG.has(v.sleutel) ? "" : "—")}</Plek>)}
        {c.tabel && <Tabel p={p} rijen={gegevens.filter((g) => g.waarde !== "—")} {...c.tabel} />}
        {!c.tabel && <Tabel p={p} rijen={rest} x={links - 126} y={onder + 10} breedte={317} klein />}
        <Plek p={p} plek={c.nummer ?? (p.pagina.voet ? { x: A4_PT.b - p.pagina.marge.rechts - 10, y: A4_PT.h - p.pagina.marge.onder + 34, pt: 8, kleur: p.kleuren.tekst, letter: p.gewoon } : undefined)}>2</Plek>
      </div>
    </section>
  );
}
