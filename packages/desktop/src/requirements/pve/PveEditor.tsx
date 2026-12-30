/**
 * De editor van een programma van eisen.
 *
 * Per ruimtesoort: hoe ruimten worden herkend, het gevraagde aantal, de oppervlakte per
 * ruimte en samen, de vrije hoogte en kwaliteitseisen; daarnaast algemene eisen per thema.
 * De Rust-kern toetst het programma aan de ruimten van een oppervlakteberekening. Alles is
 * aan te passen; een sjabloon is alleen een begin.
 */
import { useMemo, useRef, useState } from "react";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { CATEGORIEEN, isOppervlakteBlad } from "../../store/oppervlakteBlad";
import { OORDELEN, TOETSMOMENTEN, nieuweEis, nieuweRuimteEis } from "../../store/pveBlad";
import { kernApi, useKern } from "../kern";
import type { Bereik, ComponentStatus, EisToets, Oordeel, PlanStatus, PveDocument, PveEis, PveSjabloonKop, PveToets, RuimteCategorie, RuimteEis, Toetsmoment } from "../typen";
import { PLANSTATUS_TEKST, STATUS_TEKST } from "../plan/PlanEditor";
import { CATEGORIE_TEKST } from "../oppervlakte/Oppervlaktetekening";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import { usePve3d } from "./pve3d";
import { useModuleLintVoor } from "../../store/moduleLint";
import { usePrintStore } from "../../store/printStore";
import "../oppervlakte/OppervlakteEditor.css";
import "./PveEditor.css";

export const OORDEEL_TEKST: Record<Oordeel, string> = {
  voldoet: "Voldoet",
  voldoet_niet: "Voldoet niet",
  niet_te_bepalen: "Niet te bepalen",
  niet_van_toepassing: "N.v.t.",
};
export const TOETSMOMENT_TEKST: Record<Toetsmoment, string> = { ontwerp: "Ontwerp", berekening: "Berekening", uitvoering: "Uitvoering", oplevering: "Oplevering" };
export const DEEL_TEKST: Record<string, string> = { aantal: "Aantal", oppervlakte: "Oppervlakte per ruimte", totaal: "Oppervlakte samen", hoogte: "Vrije hoogte", kwaliteit: "Kwaliteit" };
const HERKOMST_TEKST: Record<string, string> = { bibliotheek: "sjabloon", regel: "regel", ai: "AI-voorstel", gebruiker: "" };
const THEMA_S = ["Daglicht", "Binnenklimaat", "Geluid", "Indeling", "Installaties", "Sanitair", "Afwerking", "Veiligheid", "Brandveiligheid", "Toegankelijkheid", "Duurzaamheid", "Flexibiliteit", "Oplevering"];

export function OordeelLabel({ o }: { o: Oordeel }) {
  return <span className={`pve-oordeel ${o}`}>{OORDEEL_TEKST[o]}</span>;
}

/** De oppervlakteberekening waaraan een programma (of een Bbl-toets) wordt getoetst: de gekozen, of de eerste van het project. */
export function useToetsOppervlakte(doc: { oppervlakte?: string | null } | undefined) {
  const gekozen = doc?.oppervlakte ?? null;
  // Geeft het bestaande object terug; zo blijft de selector stabiel.
  return useProjectStore((s) => {
    const blad = (gekozen ? s.exemplaren.find((e) => e.id === gekozen && isOppervlakteBlad(e)) : undefined) ?? s.exemplaren.find((e) => isOppervlakteBlad(e));
    return blad?.oppervlakte;
  });
}

/** De toetsing van een programma; null zolang de kern laadt. */
export function usePveToets(doc: PveDocument | undefined): PveToets | null {
  const klaar = useKern((s) => s.klaar);
  const oppervlakte = useToetsOppervlakte(doc);
  return useMemo(() => {
    if (!klaar || !doc) return null;
    try {
      return kernApi.pveToets(doc, oppervlakte ?? null);
    } catch (err) {
      console.error("Toetsing van het programma van eisen mislukt:", err);
      return null;
    }
  }, [klaar, doc, oppervlakte]);
}

export function bereikTekst(b: Bereik, eenheid = ""): string {
  const e = eenheid ? ` ${eenheid}` : "";
  const g = (x: number) => x.toLocaleString("nl-NL", { maximumFractionDigits: 2 });
  const min = b.min ?? null;
  const max = b.max ?? null;
  if (min !== null && max !== null) return min === max ? `${g(min)}${e}` : `${g(min)} tot ${g(max)}${e}`;
  if (min !== null) return `≥ ${g(min)}${e}`;
  if (max !== null) return `≤ ${g(max)}${e}`;
  return "—";
}

const getalOfNull = (s: string): number | null => {
  if (s.trim() === "") return null;
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

function BereikInvoer({ b, stap = "0.1", onChange }: { b: Bereik; stap?: string; onChange: (b: Bereik) => void }) {
  const zet = (veld: "min" | "max", s: string) => {
    const n = getalOfNull(s);
    const nieuw: Bereik = { ...b };
    if (n === null) delete nieuw[veld];
    else nieuw[veld] = n;
    onChange(nieuw);
  };
  return (
    <span className="pve-bereik">
      <input type="number" step={stap} placeholder="min" value={b.min ?? ""} onChange={(e) => zet("min", e.target.value)} />
      –
      <input type="number" step={stap} placeholder="max" value={b.max ?? ""} onChange={(e) => zet("max", e.target.value)} />
    </span>
  );
}

function StatusKeuze({ status, onChange }: { status: ComponentStatus; onChange: (s: ComponentStatus) => void }) {
  return (
    <select value={status} onChange={(e) => onChange(e.target.value as ComponentStatus)} title="Status van dit onderdeel">
      {(Object.keys(STATUS_TEKST) as ComponentStatus[]).map((s) => <option key={s} value={s}>{STATUS_TEKST[s]}</option>)}
    </select>
  );
}

/** Kwaliteitseisen of algemene eisen als tabel. */
function EisTabel({ eisen, id, onChange, leeg }: { eisen: PveEis[]; id: string; onChange: (eisen: PveEis[]) => void; leeg: string }) {
  const werkBij = (k: PveEis, wijziging: Partial<PveEis>) => onChange(eisen.map((x) => (x.id === k.id ? { ...x, ...wijziging, herkomst: "gebruiker" as const } : x)));
  if (eisen.length === 0) return <p className="opp-sub">{leeg}</p>;
  return (
    <>
      <datalist id={`themas-${id}`}>{THEMA_S.map((t) => <option key={t} value={t} />)}</datalist>
      <table className="pve-kwaliteit">
        <thead><tr><th>Thema</th><th>Eis</th><th>Toetsen bij</th><th>Oordeel</th><th>Toelichting</th><th>Status</th><th /></tr></thead>
        <tbody>
          {eisen.map((k) => (
            <tr key={k.id}>
              <td className="pve-thema"><input list={`themas-${id}`} value={k.thema} onChange={(e) => werkBij(k, { thema: e.target.value })} /></td>
              <td><textarea rows={Math.max(1, Math.ceil(k.tekst.length / 70))} value={k.tekst} onChange={(e) => werkBij(k, { tekst: e.target.value })} /></td>
              <td className="pve-keuze">
                <select value={k.toetsing} onChange={(e) => werkBij(k, { toetsing: e.target.value as Toetsmoment })}>
                  {TOETSMOMENTEN.map((m) => <option key={m} value={m}>{TOETSMOMENT_TEKST[m]}</option>)}
                </select>
              </td>
              <td className="pve-keuze">
                <select value={k.oordeel} onChange={(e) => werkBij(k, { oordeel: e.target.value as Oordeel })}>
                  {OORDELEN.map((o) => <option key={o} value={o}>{OORDEEL_TEKST[o]}</option>)}
                </select>
              </td>
              <td><input value={k.toelichting} placeholder="hoe getoetst, waar te vinden" onChange={(e) => werkBij(k, { toelichting: e.target.value })} /></td>
              <td className="pve-keuze">
                <StatusKeuze status={k.status} onChange={(status) => onChange(eisen.map((x) => (x.id === k.id ? { ...x, status } : x)))} />
                {HERKOMST_TEKST[k.herkomst] && <div className="pve-herkomst">{HERKOMST_TEKST[k.herkomst]}</div>}
              </td>
              <td><button className="oa-icon-button oa-icon-button--small" title="Verwijderen" onClick={() => onChange(eisen.filter((x) => x.id !== k.id))}>×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

type Tab = "eisen" | "toetsing" | "algemeen";

export default function PveEditor({ ex }: { ex: Exemplaar }) {
  const klaar = useKern((s) => s.klaar);
  const zetPve = useProjectStore((s) => s.zetPve);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const doc = ex.pve;
  const toets = usePveToets(doc);
  const [tab, setTab] = useState<Tab>("eisen");
  const [fout, setFout] = useState("");
  const sjablonen: PveSjabloonKop[] = useMemo(() => (klaar ? kernApi.pveSjablonen() : []), [klaar]);
  const oppervlaktebladen = useMemo(() => exemplaren.filter((e) => isOppervlakteBlad(e)).map((e) => ({ id: e.id, naam: e.naam })), [exemplaren]);

  const acties = useRef<{ goedkeuren?: () => void; in3d?: () => void }>({});
  const voorstellen = doc
    ? doc.eisen.filter((e) => e.status === "voorstel" || e.status === "concept").length
      + doc.eisen.flatMap((e) => e.kwaliteit).filter((k) => k.status === "voorstel" || k.status === "concept").length
      + doc.algemeen.filter((a) => a.status === "voorstel" || a.status === "concept").length
    : 0;
  useModuleLintVoor(ex.id, "Programma van eisen", [
    {
      label: "Programma",
      knoppen: [
        { id: "ruimtesoort", label: "Ruimtesoort toevoegen", icoon: "file.new", uitgeschakeld: !doc, doe: () => { if (doc) { zetPve(ex.id, { ...doc, eisen: [...doc.eisen, nieuweRuimteEis()] }); setTab("eisen"); } } },
        { id: "algemeen", label: "Algemene eis toevoegen", icoon: "report.check-block", uitgeschakeld: !doc, doe: () => { if (doc) { zetPve(ex.id, { ...doc, algemeen: [...doc.algemeen, nieuweEis()] }); setTab("algemeen"); } } },
        { id: "goedkeuren", label: voorstellen ? `${voorstellen} voorstellen goedkeuren` : "Voorstellen goedkeuren", icoon: "status.success", titel: "Zet alle voorstellen en concepten op gecontroleerd", uitgeschakeld: !klaar || voorstellen === 0, doe: () => acties.current.goedkeuren?.() },
      ],
    },
    {
      label: "Toetsing",
      knoppen: [
        { id: "toetsing", label: "Toetsing aan het ontwerp", icoon: "report.validate", actief: tab === "toetsing", doe: () => setTab(tab === "toetsing" ? "eisen" : "toetsing") },
        { id: "3d", label: "In 3D bekijken", icoon: "view.orbit", sprite: "standard", titel: "De ruimten in het IFC-model, gekleurd naar hun oordeel", uitgeschakeld: !toets?.perRuimte.some((r) => r.globalId), doe: () => acties.current.in3d?.() },
      ],
    },
    { label: "Uitvoer", knoppen: [{ id: "voorbeeld", label: "Afdrukvoorbeeld", icoon: "view.report-preview", sprite: "standard", doe: () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen") }] },
  ]);

  if (!doc) return <div className="opp-editor"><p>Dit blad bevat geen programma van eisen.</p></div>;
  if (!klaar || !toets) return <div className="opp-editor"><p>De rekenkern wordt geladen…</p></div>;

  const zet = (d: PveDocument, sleutel: string | null = null) => {
    setFout("");
    zetPve(ex.id, d, sleutel);
  };
  const werkBij = (id: string, wijziging: Partial<RuimteEis>, sleutel?: string) =>
    zet({ ...doc, eisen: doc.eisen.map((e) => (e.id === id ? { ...e, ...wijziging, herkomst: "gebruiker" as const } : e)) }, sleutel ? `eis:${id}:${sleutel}` : null);
  const zetStatus = (status: PlanStatus) => {
    try {
      zet(kernApi.pveZetStatus(doc, status));
    } catch (err) {
      setFout((err as Error).message);
    }
  };
  const pasSjabloonToe = (id: string) => {
    try {
      zet(kernApi.pveSamenstellen(id, doc.eisen.length || doc.algemeen.length ? doc : undefined));
    } catch (err) {
      setFout((err as Error).message);
    }
  };
  acties.current = {
    goedkeuren: () => zet(kernApi.pveKeurGoed(doc)),
    in3d: () => {
      usePve3d.getState().zet({ blad: ex.id, ruimte: null, bouwlaag: null });
      useProjectStore.getState().selecteer(BOUWMODEL_ID);
    },
  };
  const koppel = (ruimte: string, eisId: string) =>
    zet({ ...doc, eisen: doc.eisen.map((e) => (e.id === eisId ? { ...e, ruimten: [...e.ruimten.filter((r) => r !== ruimte), ruimte] } : { ...e, ruimten: e.ruimten.filter((r) => r !== ruimte) })) });
  const ontkoppel = (ruimte: string, eisId: string) =>
    zet({ ...doc, eisen: doc.eisen.map((e) => (e.id === eisId ? { ...e, ruimten: e.ruimten.filter((r) => r !== ruimte) } : e)) });

  const perEis = new Map<string, EisToets>(toets.eisen.map((t) => [t.id, t]));
  const t = toets.telling;
  const leeg = doc.eisen.length === 0 && doc.algemeen.length === 0;

  return (
    <div className="opp-editor pve-editor">
      <header className="opp-kop">
        <div>
          <h2>{ex.naam}</h2>
          <p className="opp-sub">
            {doc.eisen.length} ruimtesoorten · {doc.algemeen.length} algemene eisen
            {toets.ontwerp
              ? ` · getoetst aan ${toets.ruimten} ${toets.ruimten === 1 ? "ruimte" : "ruimten"}: ${t.voldoet} ${t.voldoet === 1 ? "voldoet" : "voldoen"}, ${t.voldoetNiet} ${t.voldoetNiet === 1 ? "voldoet" : "voldoen"} niet, ${t.nietTeBepalen} niet te bepalen`
              : " · nog geen ruimten om aan te toetsen"}
          </p>
        </div>
        <div className="opp-acties">
          <label>
            Status
            <select value={doc.status} onChange={(e) => zetStatus(e.target.value as PlanStatus)}>
              {(Object.keys(PLANSTATUS_TEKST) as PlanStatus[]).map((s) => <option key={s} value={s}>{PLANSTATUS_TEKST[s]}</option>)}
            </select>
          </label>
          <label>
            Toetsen aan
            <select value={doc.oppervlakte ?? ""} onChange={(e) => {
              // Zonder keuze geen veld: het bestand kent alleen een tekst of niets.
              const { oppervlakte: _oud, ...rest } = doc;
              zet(e.target.value ? { ...rest, oppervlakte: e.target.value } : rest);
            }}>
              <option value="">{oppervlaktebladen.length ? "eerste oppervlakteberekening" : "geen oppervlakteberekening"}</option>
              {oppervlaktebladen.map((o) => <option key={o.id} value={o.id}>{o.naam}</option>)}
            </select>
          </label>
          <label title="Toegestane afwijking op de oppervlakten">
            Marge
            <input type="number" min="0" step="1" value={doc.margePct} onChange={(e) => zet({ ...doc, margePct: Math.max(0, getalOfNull(e.target.value) ?? 0) }, "marge")} />%
          </label>
          {!leeg && (
            <select value="" onChange={(e) => e.target.value && pasSjabloonToe(e.target.value)} title="Voeg de eisen van een sjabloon toe die er nog niet zijn">
              <option value="">Sjabloon aanvullen…</option>
              {sjablonen.map((s) => <option key={s.id} value={s.id}>{s.naam}</option>)}
            </select>
          )}
        </div>
      </header>
      {fout && <p className="opp-fout">{fout}</p>}
      <nav className="opp-tabs">
        {(["eisen", "toetsing", "algemeen"] as Tab[]).map((x) => (
          <button key={x} className={tab === x ? "actief" : ""} onClick={() => setTab(x)}>{{ eisen: "Ruimtesoorten", toetsing: "Toetsing aan het ontwerp", algemeen: "Algemene eisen" }[x]}</button>
        ))}
      </nav>

      <div className="opp-inhoud">
        {leeg && (
          <>
            <h3>Begin met een sjabloon</h3>
            <p className="opp-sub">Een sjabloon is een voorbeeldprogramma. De getallen zijn geen normwaarden: pas ze aan op het programma van de opdrachtgever.</p>
            <div className="pve-sjablonen">
              {sjablonen.map((s) => (
                <button key={s.id} className="pve-sjabloon" onClick={() => pasSjabloonToe(s.id)}>
                  <strong>{s.naam}</strong>
                  <span>{s.omschrijving}</span>
                  <span>{s.eisen} ruimtesoorten · {s.algemeen} algemene eisen</span>
                </button>
              ))}
              <button className="pve-sjabloon" onClick={() => zet({ ...doc, eisen: [nieuweRuimteEis()] })}>
                <strong>Leeg programma</strong>
                <span>Begin met één ruimtesoort en vul zelf aan.</span>
              </button>
            </div>
          </>
        )}

        {!leeg && toets.meldingen.length > 0 && tab !== "algemeen" && (
          <ul className="opp-meldingen">
            {toets.meldingen.map((m, i) => <li key={i} className={m.niveau}>{m.tekst}</li>)}
          </ul>
        )}

        {!leeg && tab === "eisen" && (
          <>
            {doc.eisen.map((e) => {
              const et = perEis.get(e.id);
              return (
                <section key={e.id} className="pve-eis">
                  <div className="pve-eis-kop">
                    <input className="pve-naam" value={e.naam} onChange={(x) => werkBij(e.id, { naam: x.target.value }, "naam")} />
                    {et && <OordeelLabel o={et.oordeel} />}
                    <StatusKeuze status={e.status} onChange={(status) => zet({ ...doc, eisen: doc.eisen.map((x) => (x.id === e.id ? { ...x, status } : x)) })} />
                    {HERKOMST_TEKST[e.herkomst] && <span className="pve-herkomst">{HERKOMST_TEKST[e.herkomst]}</span>}
                    <button title="Ruimtesoort verwijderen" onClick={() => zet({ ...doc, eisen: doc.eisen.filter((x) => x.id !== e.id) })}>×</button>
                  </div>
                  <div className="pve-velden">
                    <label className="pve-veld">Aantal ruimten<BereikInvoer b={e.aantal} stap="1" onChange={(aantal) => werkBij(e.id, { aantal }, "aantal")} /></label>
                    <label className="pve-veld">m² per ruimte<BereikInvoer b={e.oppervlakte} onChange={(oppervlakte) => werkBij(e.id, { oppervlakte }, "opp")} /></label>
                    <label className="pve-veld">m² samen<BereikInvoer b={e.totaal} onChange={(totaal) => werkBij(e.id, { totaal }, "totaal")} /></label>
                    <label className="pve-veld">
                      Vrije hoogte minstens (m)
                      <span className="pve-bereik">
                        <input type="number" step="0.05" value={e.hoogteMinM ?? ""} onChange={(x) => werkBij(e.id, { hoogteMinM: getalOfNull(x.target.value) }, "hoogte")} />
                      </span>
                    </label>
                  </div>
                  <div className="pve-herkenning">
                    Herkent ruimten met
                    <input
                      className="pve-woorden"
                      placeholder="woorden in de naam, gescheiden door komma's"
                      value={e.herkenning.woorden.join(",")}
                      onChange={(x) => werkBij(e.id, { herkenning: { ...e.herkenning, woorden: x.target.value === "" ? [] : x.target.value.split(",") } }, "woorden")}
                    />
                    categorie
                    <select value={e.herkenning.categorie ?? ""} onChange={(x) => werkBij(e.id, { herkenning: { ...e.herkenning, categorie: (x.target.value || null) as RuimteCategorie | null } })}>
                      <option value="">elke</option>
                      {CATEGORIEEN.filter((c) => c !== "onbekend").map((c) => <option key={c} value={c}>{CATEGORIE_TEKST[c]}</option>)}
                    </select>
                    functie
                    <input placeholder="elke" value={e.herkenning.functie} onChange={(x) => werkBij(e.id, { herkenning: { ...e.herkenning, functie: x.target.value } }, "functie")} />
                  </div>
                  {et && toets.ontwerp && (
                    <p className="pve-gevonden">
                      {et.aantal === 0 ? "Geen ruimten in het ontwerp herkend." : `${et.aantal} ${et.aantal === 1 ? "ruimte" : "ruimten"}, samen ${et.totaalM2.toLocaleString("nl-NL")} m²: ${et.ruimten.map((r) => r.naam).join(", ")}`}
                    </p>
                  )}
                  <textarea rows={1} placeholder="Omschrijving" value={e.omschrijving} onChange={(x) => werkBij(e.id, { omschrijving: x.target.value }, "omschrijving")} />
                  <EisTabel
                    id={e.id}
                    eisen={e.kwaliteit}
                    leeg="Geen kwaliteitseisen."
                    onChange={(kwaliteit) => zet({ ...doc, eisen: doc.eisen.map((x) => (x.id === e.id ? { ...x, kwaliteit } : x)) }, null)}
                  />
                  <button className="pve-klein" onClick={() => zet({ ...doc, eisen: doc.eisen.map((x) => (x.id === e.id ? { ...x, kwaliteit: [...x.kwaliteit, nieuweEis()] } : x)) })}>Kwaliteitseis toevoegen</button>
                </section>
              );
            })}
            <button className="oa-button" onClick={() => zet({ ...doc, eisen: [...doc.eisen, nieuweRuimteEis()] })}>Ruimtesoort toevoegen</button>
          </>
        )}

        {!leeg && tab === "toetsing" && (
          <>
            <div className="pve-telling">
              <OordeelLabel o="voldoet" /> {t.voldoet}
              <OordeelLabel o="voldoet_niet" /> {t.voldoetNiet}
              <OordeelLabel o="niet_te_bepalen" /> {t.nietTeBepalen}
              <span className="opp-sub">Algemene eisen: {toets.tellingAlgemeen.voldoet} voldoen, {toets.tellingAlgemeen.voldoetNiet} voldoen niet, {toets.tellingAlgemeen.nietTeBepalen} nog te beoordelen</span>
            </div>
            {toets.eisen.map((et) => (
              <section key={et.id} className="pve-toets">
                <h3>{et.naam} <OordeelLabel o={et.oordeel} /></h3>
                {et.delen.length > 0 && (
                  <table className="opp-tabel">
                    <thead><tr><th>Eis</th><th>Gevraagd</th><th>Ontwerp</th><th>Oordeel</th><th>Toelichting</th></tr></thead>
                    <tbody>
                      {et.delen.map((d) => (
                        <tr key={d.soort}>
                          <td>{DEEL_TEKST[d.soort] ?? d.soort}</td>
                          <td>{d.gevraagd}</td>
                          <td>{d.gevonden}</td>
                          <td><OordeelLabel o={d.oordeel} /></td>
                          <td className="opp-reden">{d.toelichting}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {et.ruimten.length > 0 && (
                  <div className="pve-ruimten">
                    {et.ruimten.map((r) => (
                      <span key={r.ruimte} className={`pve-ruimte ${r.oordeel}`} title={[r.bouwlaag, ...r.redenen].filter(Boolean).join(" · ")}>
                        {r.naam} · {r.oppervlakteM2.toLocaleString("nl-NL")} m²{r.vast ? " · gekoppeld" : ""}
                        {r.vast && <button className="oa-icon-button oa-icon-button--small" title="Koppeling opheffen" onClick={() => ontkoppel(r.ruimte, et.id)}>×</button>}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            ))}
            {toets.nietIngedeeld.length > 0 && (
              <>
                <h3>Ruimten die bij geen eis horen</h3>
                <table className="opp-tabel">
                  <thead><tr><th>Ruimte</th><th>Bouwlaag</th><th>Categorie</th><th className="getal">m²</th><th>Koppelen aan</th></tr></thead>
                  <tbody>
                    {toets.nietIngedeeld.map((r) => (
                      <tr key={r.ruimte}>
                        <td>{r.naam}</td>
                        <td>{r.bouwlaag}</td>
                        <td>{CATEGORIE_TEKST[r.categorie]}</td>
                        <td className="getal">{r.oppervlakteM2.toLocaleString("nl-NL")}</td>
                        <td>
                          <select value="" onChange={(e) => e.target.value && koppel(r.ruimte, e.target.value)}>
                            <option value="">kies een ruimtesoort…</option>
                            {doc.eisen.map((e) => <option key={e.id} value={e.id}>{e.naam}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}

        {!leeg && tab === "algemeen" && (
          <>
            <EisTabel id={`${ex.id}-algemeen`} eisen={doc.algemeen} leeg="Nog geen algemene eisen." onChange={(algemeen) => zet({ ...doc, algemeen })} />
            <p><button className="oa-button" onClick={() => zet({ ...doc, algemeen: [...doc.algemeen, nieuweEis()] })}>Algemene eis toevoegen</button></p>
          </>
        )}
      </div>
    </div>
  );
}
