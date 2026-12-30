/**
 * De editor van een opleverdossier.
 *
 * Het dossier wordt samengesteld uit de bibliotheek (met voorwaarden op projectgegevens en
 * model), de bestekparagrafen die van toepassing zijn en de eisen uit het programma van
 * eisen die bij de oplevering worden getoetst. Per stuk houdt de gebruiker bij of het er is,
 * of het gecontroleerd is, de uitslag van een keuring en het bewijs: een PDF in het project
 * of een verwijzing. "Bijwerken uit project" stelt opnieuw samen en laat dat werk staan.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { isPlanBlad } from "../../store/planBlad";
import { isPveBlad } from "../../store/pveBlad";
import { ONTVANGERS, STUKSOORTEN, STUKSTATUSSEN, UITSLAGEN, nieuwStuk } from "../../store/opleverBlad";
import { kiesPdfBijlage } from "../../components/calc/pdfBlad";
import { kernApi, useKern } from "../kern";
import type { DossierOverzicht, DossierStuk, Ontvanger, OpleverDossier, PlanStatus, StukSoort, StukStatus, Toepassing, Uitslag, Vraag } from "../typen";
import { PLANSTATUS_TEKST, usePlanContext } from "../plan/PlanEditor";
import { useIfcGeheugen, zorgVoorIfc } from "../model/ifcGeheugen";
import "../oppervlakte/OppervlakteEditor.css";
import { useModuleLintVoor } from "../../store/moduleLint";
import { usePrintStore } from "../../store/printStore";
import "./OpleverEditor.css";

export const SOORT_TEKST: Record<StukSoort, string> = {
  tekening: "Tekening", berekening: "Berekening", productinformatie: "Productinformatie", garantie: "Garantie", keuring: "Keuring",
  meting: "Meting", verklaring: "Verklaring", handleiding: "Handleiding", onderhoud: "Onderhoud", foto: "Foto's", overig: "Overig",
};
export const ONTVANGER_TEKST: Record<Ontvanger, string> = { opdrachtgever: "Opdrachtgever", bevoegd_gezag: "Bevoegd gezag", beheerder: "Beheerder" };
export const STUKSTATUS_TEKST: Record<StukStatus, string> = { ontbreekt: "Ontbreekt", aangevraagd: "Aangevraagd", ontvangen: "Ontvangen", gecontroleerd: "Gecontroleerd" };
export const UITSLAG_TEKST: Record<Uitslag, string> = { goedgekeurd: "Goedgekeurd", met_voorbehoud: "Met voorbehoud", afgekeurd: "Afgekeurd" };
const TOEPASSING_TEKST: Record<Toepassing, string> = { ja: "Nodig", nee: "Niet nodig", onbekend: "Nog te beslissen" };
const metUitslag = (s: DossierStuk) => s.soort === "keuring" || s.soort === "meting";

/** Waaruit een dossier wordt samengesteld: projectgegevens en feiten, het bestek, het programma van eisen en de modelelementen. */
export function useDossierBronnen() {
  const context = usePlanContext();
  // De selectors geven bestaande objecten terug, dus ze blijven stabiel.
  const bestek = useProjectStore((s) => s.exemplaren.find((e) => isPlanBlad(e) && e.plan?.bibliotheek === "bestek")?.plan);
  const pve = useProjectStore((s) => s.exemplaren.find((e) => isPveBlad(e))?.pve);
  const elementen = useIfcGeheugen((s) => s.elementen);
  return useMemo(() => ({ context, bestek: bestek ?? null, pve: pve ?? null, elementen }), [context, bestek, pve, elementen]);
}

/** Het overzicht van een dossier; null zolang de kern laadt. */
export function useDossierOverzicht(doc: OpleverDossier | undefined): DossierOverzicht | null {
  const klaar = useKern((s) => s.klaar);
  return useMemo(() => {
    if (!klaar || !doc) return null;
    try {
      return kernApi.opleverOverzicht(doc);
    } catch (err) {
      console.error("Overzicht van het opleverdossier mislukt:", err);
      return null;
    }
  }, [klaar, doc]);
}

type Filter = "alle" | "open" | "ontbreekt" | Ontvanger;

export default function OpleverEditor({ ex }: { ex: Exemplaar }) {
  const klaar = useKern((s) => s.klaar);
  const zetOplevering = useProjectStore((s) => s.zetOplevering);
  const zetGegeven = useProjectStore((s) => s.zetGegeven);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const heeftIfc = useProjectStore((s) => !!s.bouwmodel.ifc);
  const bronnen = useDossierBronnen();
  const doc = ex.oplevering;
  const overzicht = useDossierOverzicht(doc);
  const [filter, setFilter] = useState<Filter>("alle");
  const [nietNodig, setNietNodig] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");

  useEffect(() => {
    if (heeftIfc) void zorgVoorIfc();
  }, [heeftIfc]);

  const samenstellen = (bestaand: OpleverDossier | null) => kernApi.opleverSamenstellen({ ...bronnen, bestaand });

  // Een nieuw dossier wordt bij het openen samengesteld.
  useEffect(() => {
    if (klaar && doc && doc.stukken.length === 0 && !doc.bibliotheekVersie) zetOplevering(ex.id, samenstellen(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klaar]);

  const vragen: Vraag[] = useMemo(() => (klaar && doc ? kernApi.opleverVragen(doc, bronnen.context) : []), [klaar, doc, bronnen.context]);

  const acties = useRef<{ bijwerken?: () => void; toevoegen?: () => void }>({});
  useModuleLintVoor(ex.id, "Opleverdossier", [
    {
      label: "Dossier",
      knoppen: [
        { id: "bijwerken", label: "Bijwerken uit project", icoon: "calculation.recalculate", titel: "Opnieuw samenstellen uit projectgegevens, model, bestek en programma van eisen; uw werk blijft staan", uitgeschakeld: !klaar || !doc, doe: () => acties.current.bijwerken?.() },
        { id: "toevoegen", label: "Stuk toevoegen", icoon: "file.new", uitgeschakeld: !doc, doe: () => acties.current.toevoegen?.() },
      ],
    },
    {
      label: "Filter",
      knoppen: [
        { id: "open", label: "Nog niet gecontroleerd", icoon: "status.warning", sprite: "standard", actief: filter === "open", doe: () => setFilter(filter === "open" ? "alle" : "open") },
        { id: "ontbreekt", label: "Ontbreekt", icoon: "status.error", sprite: "standard", actief: filter === "ontbreekt", doe: () => setFilter(filter === "ontbreekt" ? "alle" : "ontbreekt") },
      ],
    },
    { label: "Uitvoer", knoppen: [{ id: "voorbeeld", label: "Afdrukvoorbeeld", icoon: "view.report-preview", sprite: "standard", doe: () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen") }] },
  ]);

  if (!doc) return <div className="opp-editor"><p>Dit blad bevat geen opleverdossier.</p></div>;
  if (!klaar || !overzicht) return <div className="opp-editor"><p>De rekenkern wordt geladen…</p></div>;

  const zet = (d: OpleverDossier, sleutel: string | null = null) => {
    setFout("");
    zetOplevering(ex.id, d, sleutel);
  };
  const werkBij = (id: string, wijziging: Partial<DossierStuk>, sleutel?: string) =>
    zet({
      ...doc,
      stukken: doc.stukken.map((s) => {
        if (s.id !== id) return s;
        // Velden uit een bron die de gebruiker aanpast, blijven staan bij bijwerken.
        const bronvelden = ["titel", "omschrijving", "soort", "voor", "verplicht", "bouwdeel"].filter((v) => v in wijziging);
        const aangepast = [...new Set([...s.aangepast, ...bronvelden])];
        return { ...s, ...wijziging, aangepast };
      }),
    }, sleutel ? `stuk:${id}:${sleutel}` : null);
  const zetToepassing = (id: string, toepassing: Toepassing) =>
    werkBij(id, { toepassing, handmatig: true, reden: toepassing === "ja" ? "Zelf gekozen: nodig." : toepassing === "nee" ? "Zelf gekozen: niet nodig." : "Nog te beslissen." });
  const bijwerken = () => {
    zet(samenstellen(doc));
    setMelding("Bijgewerkt uit de projectgegevens, het model, het bestek en het programma van eisen; uw eigen werk is bewaard.");
  };
  const zetStatus = (status: PlanStatus) => {
    try {
      zet(kernApi.opleverZetStatus(doc, status));
    } catch (err) {
      setFout((err as Error).message);
    }
  };
  acties.current = {
    bijwerken,
    toevoegen: () => {
      const s = nieuwStuk("algemeen");
      zet({ ...doc, stukken: [...doc.stukken, s] });
      setOpen(s.id);
    },
  };
  const pdfToevoegen = async (stuk: DossierStuk) => {
    try {
      const pdf = await kiesPdfBijlage();
      if (!pdf) return;
      const winkel = useProjectStore.getState();
      const blad = winkel.voegPdfToe(pdf.bestandsnaam.replace(/\.pdf$/i, ""), pdf);
      // Terug naar het dossier, met het bewijs erbij.
      winkel.selecteer(ex.id);
      const nu = useProjectStore.getState().exemplaren.find((e) => e.id === ex.id)?.oplevering ?? doc;
      zetOplevering(ex.id, {
        ...nu,
        stukken: nu.stukken.map((s) => (s.id === stuk.id ? { ...s, bewijs: [...s.bewijs, { naam: pdf.bestandsnaam, blad, verwijzing: "" }], status: s.status === "ontbreekt" || s.status === "aangevraagd" ? "ontvangen" : s.status } : s)),
      });
    } catch (err) {
      setFout(`De PDF kon niet worden toegevoegd: ${(err as Error).message}`);
    }
  };
  const beantwoord = (v: Vraag, antwoord: string) => {
    if (v.gegeven) {
      zetGegeven(v.gegeven, antwoord);
      // Met het nieuwe gegeven opnieuw samenstellen.
      const gegevens = { ...bronnen.context.gegevens, [v.gegeven]: antwoord };
      zet(kernApi.opleverSamenstellen({ ...bronnen, context: { ...bronnen.context, gegevens }, bestaand: doc }));
    } else if (v.component) {
      zetToepassing(v.component, antwoord === "ja" ? "ja" : "nee");
    }
  };

  const t = overzicht.telling;
  const bladNaam = (id: string | null | undefined) => (id ? exemplaren.find((e) => e.id === id)?.naam : undefined);
  const zichtbaar = (s: DossierStuk) => {
    if (s.toepassing === "nee" && !nietNodig) return false;
    if (filter === "open") return s.status !== "gecontroleerd";
    if (filter === "ontbreekt") return s.status === "ontbreekt";
    if (filter !== "alle") return s.voor.includes(filter);
    return true;
  };
  const delen = [...doc.bouwdelen, ...doc.stukken.filter((s) => !doc.bouwdelen.some((b) => b.id === s.bouwdeel)).map((s) => ({ id: s.bouwdeel, titel: s.bouwdeel }))]
    .filter((b, i, l) => l.findIndex((x) => x.id === b.id) === i);

  return (
    <div className="opp-editor">
      <header className="opp-kop">
        <div>
          <h2>{ex.naam}</h2>
          <p className="opp-sub">
            {t.stukken} stukken nodig · {t.gecontroleerd} gecontroleerd · {t.ontvangen} ontvangen · {t.aangevraagd} aangevraagd · {t.ontbreekt} ontbreken
            {t.onbekend > 0 && ` · ${t.onbekend} nog te beslissen`}
          </p>
          <div className="dos-voortgang" title={`${Math.round(overzicht.voortgang * 100)}% gecontroleerd`}><span style={{ width: `${overzicht.voortgang * 100}%` }} /></div>
          <div className="dos-ontvangers">
            {overzicht.perOntvanger.map((o) => <span key={o.ontvanger}>{ONTVANGER_TEKST[o.ontvanger]}: {o.gecontroleerd}/{o.stukken}</span>)}
          </div>
        </div>
        <div className="opp-acties">
          <label>
            Status{" "}
            <select value={doc.status} onChange={(e) => zetStatus(e.target.value as PlanStatus)}>
              {(Object.keys(PLANSTATUS_TEKST) as PlanStatus[]).map((s) => <option key={s} value={s}>{PLANSTATUS_TEKST[s]}</option>)}
            </select>
          </label>
          <label>
            Oplevering{" "}
            <input type="date" value={doc.opleverdatum} onChange={(e) => zet({ ...doc, opleverdatum: e.target.value }, "opleverdatum")} />
          </label>
        </div>
      </header>
      {fout && <p className="opp-fout">{fout}</p>}
      {melding && <p className="opp-melding">{melding}</p>}
      <nav className="opp-tabs">
        {(["alle", "open", "ontbreekt", ...ONTVANGERS] as Filter[]).map((f) => (
          <button key={f} className={filter === f ? "actief" : ""} onClick={() => setFilter(f)}>
            {f === "alle" ? "Alle stukken" : f === "open" ? "Nog niet gecontroleerd" : f === "ontbreekt" ? "Ontbreekt" : `Voor ${ONTVANGER_TEKST[f].toLowerCase()}`}
          </button>
        ))}
        <label className="opp-sub" style={{ marginLeft: "auto" }}>
          <input type="checkbox" checked={nietNodig} onChange={(e) => setNietNodig(e.target.checked)} /> ook wat niet nodig is
        </label>
      </nav>

      <div className="opp-inhoud">
        {overzicht.meldingen.length > 0 && (
          <ul className="opp-meldingen">
            {overzicht.meldingen.map((m, i) => <li key={i} className={m.niveau} onClick={() => m.component && setOpen(m.component)}>{m.tekst}</li>)}
          </ul>
        )}
        {vragen.length > 0 && (
          <div className="dos-vragen">
            <h3>Nog te beantwoorden</h3>
            {vragen.slice(0, 8).map((v) => (
              <div key={v.id} className="dos-vraag">
                <span>{v.tekst}</span>
                {v.opties && v.opties.length > 0
                  ? v.opties.map((o) => <button key={o} onClick={() => beantwoord(v, o)}>{o}</button>)
                  : <input placeholder="antwoord" onKeyDown={(e) => { if (e.key === "Enter") beantwoord(v, (e.target as HTMLInputElement).value); }} />}
              </div>
            ))}
          </div>
        )}

        {delen.map((b) => {
          const stukken = doc.stukken.filter((s) => s.bouwdeel === b.id && zichtbaar(s));
          if (stukken.length === 0) return null;
          const stand = overzicht.perBouwdeel.find((x) => x.id === b.id);
          return (
            <section key={b.id} className="dos-deel">
              <h3>{b.titel} {stand && <small>{stand.gecontroleerd} van {stand.stukken} gecontroleerd</small>}</h3>
              <table className="opp-tabel dos-tabel">
                <thead><tr><th>Stuk</th><th>Soort</th><th>Status</th><th>Uitslag</th><th>Bewijs</th><th /></tr></thead>
                <tbody>
                  {stukken.map((s) => (
                    <Fragment key={s.id}>
                      <tr className={s.toepassing}>
                        <td>
                          <div className="dos-titel" onClick={() => setOpen(open === s.id ? null : s.id)}>
                            {s.titel}
                            <small>{s.omschrijving}</small>
                          </div>
                          <div className="dos-labels">
                            {s.toepassing === "onbekend" && (
                              <>
                                <span className="dos-label">nog te beslissen</span>
                                <button className="dos-label" onClick={() => zetToepassing(s.id, "ja")}>nodig</button>
                                <button className="dos-label" onClick={() => zetToepassing(s.id, "nee")}>niet nodig</button>
                              </>
                            )}
                            {s.toepassing === "nee" && <span className="dos-label">niet nodig</span>}
                            {s.verplicht && <span className="dos-label verplicht">verplicht</span>}
                            {s.voor.map((o) => <span key={o} className="dos-label">{ONTVANGER_TEKST[o]}</span>)}
                            {s.bestek.length > 0 && <span className="dos-label">bestek</span>}
                            {s.pve.length > 0 && <span className="dos-label">programma van eisen</span>}
                            {s.koppelingen.length > 0 && <span className="dos-label" title="Elementen in het model">{s.koppelingen.length} in het model</span>}
                            {s.herkomst === "ai" && <span className="dos-label">AI</span>}
                          </div>
                        </td>
                        <td>{SOORT_TEKST[s.soort]}</td>
                        <td>
                          <select className={`dos-status ${s.status}`} value={s.status} onChange={(e) => werkBij(s.id, { status: e.target.value as StukStatus })}>
                            {STUKSTATUSSEN.map((x) => <option key={x} value={x}>{STUKSTATUS_TEKST[x]}</option>)}
                          </select>
                        </td>
                        <td>
                          {metUitslag(s) ? (
                            <select className={`dos-uitslag ${s.uitslag ?? ""}`} value={s.uitslag ?? ""} onChange={(e) => werkBij(s.id, { uitslag: (e.target.value || null) as Uitslag | null })}>
                              <option value="">—</option>
                              {UITSLAGEN.map((u) => <option key={u} value={u}>{UITSLAG_TEKST[u]}</option>)}
                            </select>
                          ) : "—"}
                        </td>
                        <td>
                          <div className="dos-bewijs">
                            {s.bewijs.map((b2, i) => (
                              <span key={i} className="dos-label" title={b2.verwijzing || b2.naam} onClick={() => b2.blad && useProjectStore.getState().selecteer(b2.blad)}>
                                {bladNaam(b2.blad) ?? b2.naam}
                              </span>
                            ))}
                            <button className="pve-klein" onClick={() => void pdfToevoegen(s)}>PDF…</button>
                          </div>
                        </td>
                        <td><button title="Details" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? "▴" : "▾"}</button></td>
                      </tr>
                      {open === s.id && (
                        <tr className="dos-detail">
                          <td colSpan={6}>
                            <p className="dos-reden">{s.reden}</p>
                            <div className="dos-detailvelden">
                              <label className="breed">Titel<input value={s.titel} onChange={(e) => werkBij(s.id, { titel: e.target.value }, "titel")} /></label>
                              <label className="breed">Omschrijving<input value={s.omschrijving} onChange={(e) => werkBij(s.id, { omschrijving: e.target.value }, "omschrijving")} /></label>
                              <label>Nodig
                                <select value={s.toepassing} onChange={(e) => zetToepassing(s.id, e.target.value as Toepassing)}>
                                  {(["ja", "nee", "onbekend"] as Toepassing[]).map((x) => <option key={x} value={x}>{TOEPASSING_TEKST[x]}</option>)}
                                </select>
                              </label>
                              <label>Soort
                                <select value={s.soort} onChange={(e) => werkBij(s.id, { soort: e.target.value as StukSoort })}>
                                  {STUKSOORTEN.map((x) => <option key={x} value={x}>{SOORT_TEKST[x]}</option>)}
                                </select>
                              </label>
                              <label>Bouwdeel
                                <select value={s.bouwdeel} onChange={(e) => werkBij(s.id, { bouwdeel: e.target.value })}>
                                  {delen.map((d) => <option key={d.id} value={d.id}>{d.titel}</option>)}
                                </select>
                              </label>
                              <label>Verplicht
                                <select value={s.verplicht ? "ja" : "nee"} onChange={(e) => werkBij(s.id, { verplicht: e.target.value === "ja" })}>
                                  <option value="ja">Ja</option><option value="nee">Nee</option>
                                </select>
                              </label>
                              <label>Verantwoordelijke<input value={s.verantwoordelijke} onChange={(e) => werkBij(s.id, { verantwoordelijke: e.target.value }, "verantwoordelijke")} /></label>
                              <label>Datum<input type="date" value={s.datum} onChange={(e) => werkBij(s.id, { datum: e.target.value }, "datum")} /></label>
                              <label className="breed">Voor
                                <span className="dos-labels">
                                  {ONTVANGERS.map((o) => (
                                    <label key={o} className="opp-sub">
                                      <input type="checkbox" checked={s.voor.includes(o)} onChange={(e) => werkBij(s.id, { voor: e.target.checked ? [...s.voor, o] : s.voor.filter((x) => x !== o) })} /> {ONTVANGER_TEKST[o]}
                                    </label>
                                  ))}
                                </span>
                              </label>
                              <label className="breed">Opmerking<input value={s.opmerking} onChange={(e) => werkBij(s.id, { opmerking: e.target.value }, "opmerking")} /></label>
                              <label className="breed">Verwijzing naar een bewijsstuk (pad, link of kenmerk)
                                <input placeholder="Enter om toe te voegen" onKeyDown={(e) => {
                                  const w = (e.target as HTMLInputElement).value.trim();
                                  if (e.key !== "Enter" || !w) return;
                                  werkBij(s.id, { bewijs: [...s.bewijs, { naam: w.split(/[\\/]/).pop() || w, verwijzing: w }] });
                                  (e.target as HTMLInputElement).value = "";
                                }} />
                              </label>
                            </div>
                            {s.bewijs.length > 0 && (
                              <div className="dos-bewijs">
                                {s.bewijs.map((b2, i) => (
                                  <span key={i} className="dos-label">
                                    {bladNaam(b2.blad) ?? b2.naam}{b2.verwijzing && b2.verwijzing !== b2.naam ? ` · ${b2.verwijzing}` : ""}
                                    <button className="pve-klein" title="Verwijderen" onClick={() => werkBij(s.id, { bewijs: s.bewijs.filter((_, j) => j !== i) })}>×</button>
                                  </span>
                                ))}
                              </div>
                            )}
                            {s.eigen && <p><button className="oa-button" onClick={() => zet({ ...doc, stukken: doc.stukken.filter((x) => x.id !== s.id) })}>Stuk verwijderen</button></p>}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })}
      </div>
    </div>
  );
}
