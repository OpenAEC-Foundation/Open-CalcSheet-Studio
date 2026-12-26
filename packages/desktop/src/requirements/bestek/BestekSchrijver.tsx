/**
 * De bestekschrijver: paragraaf voor paragraaf het bestek invullen.
 *
 * Links de paragrafen met hun stand (leeg, deels, ingevuld, gecontroleerd), rechts de
 * paragraaf die u schrijft: de tekst zoals hij in het bestek komt, met de lege plekken
 * gemarkeerd; de velden met voorstellen uit het model en de regelgeving; de aanvullende
 * bepalingen; de referentieproducten; en de eigen tekst. De kern (bestekschrijver.rs) zet
 * bepalingen en producten in de tekst en bepaalt de stand en de voorstellen.
 */
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useProjectStore } from "../../store/projectStore";
import { kernApi } from "../kern";
import type { Bepaling, Context, IfcElement, PlanComponent, PlanDocument, Product, Schrijfstand, SchrijfStand, Suggestie, VeldDef } from "../typen";
import "./BestekSchrijver.css";

export const STAND_TEKST: Record<SchrijfStand, string> = { leeg: "Leeg", deels: "Deels ingevuld", ingevuld: "Ingevuld", gecontroleerd: "Gecontroleerd" };
const BRON_TEKST: Record<Suggestie["bron"], string> = { aantal: "aantal uit het model", model: "uit het model", regelgeving: "regelgeving" };

/** De schrijfstand van een bestek; null zolang er geen plan is. */
export function useSchrijfstand(plan: PlanDocument | undefined, ctx: Context, elementen: IfcElement[], klaar: boolean): Schrijfstand | null {
  return useMemo(() => {
    if (!klaar || !plan) return null;
    try {
      return kernApi.bestekSchrijfstand(plan, ctx, elementen);
    } catch (err) {
      console.error("Schrijfstand van het bestek mislukt:", err);
      return null;
    }
  }, [klaar, plan, ctx, elementen]);
}

/** De volgende paragraaf die nog werk vraagt, na `na` (en anders vooraan). */
export function volgendeOpen(stand: Schrijfstand, na: string | null): string | null {
  const lijst = stand.paragrafen;
  const i = na ? lijst.findIndex((p) => p.component === na) : -1;
  const open = (p: (typeof lijst)[number]) => p.stand === "leeg" || p.stand === "deels";
  return lijst.slice(i + 1).find(open)?.component ?? lijst.find(open)?.component ?? stand.volgende ?? null;
}

/** De tekst van een paragraaf met de regelkoppen vet en de lege plekken gemarkeerd. */
function TekstMetPlekken({ tekst }: { tekst: string }) {
  return (
    <div className="bs-tekst">
      {tekst.split("\n").map((regel, i) => {
        const m = regel.match(/^(Omschrijving|Materialen|Uitvoering|Oplevering):\s?(.*)$/);
        const inhoud = m ? m[2] : regel;
        const delen: ReactNode[] = inhoud.split(/(\[[^\]]+\])/g).map((d, j) => (/^\[[^\]]+\]$/.test(d) ? <span key={j} className="bs-plek">{d}</span> : <Fragment key={j}>{d}</Fragment>));
        return <p key={i}>{m && <b>{m[1]}: </b>}{delen}</p>;
      })}
    </div>
  );
}

function VeldInvoer({ v, waarde, onWaarde }: { v: VeldDef; waarde: string; onWaarde: (w: string) => void }) {
  const opties = v.opties ?? [];
  if (v.soort === "keuze" && opties.length) {
    const eigen = waarde && !opties.includes(waarde);
    return (
      <select value={waarde} onChange={(e) => onWaarde(e.target.value)}>
        <option value="">—</option>
        {eigen && <option value={waarde}>{waarde}</option>}
        {opties.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  if (v.soort === "langetekst") return <textarea rows={3} value={waarde} onChange={(e) => onWaarde(e.target.value)} />;
  return <input type={v.soort === "datum" ? "date" : "text"} inputMode={v.soort === "getal" ? "decimal" : undefined} value={waarde} onChange={(e) => onWaarde(e.target.value)} />;
}

export function BestekSchrijver(p: {
  plan: PlanDocument;
  stand: Schrijfstand;
  ctx: Context;
  elementen: IfcElement[];
  teksten: Map<string, string>;
  gekozen: string | null;
  kies: (id: string | null) => void;
  hoofdstuk: string | null;
  zet: (plan: PlanDocument, sleutel?: string | null) => void;
  werkBij: (id: string, w: Partial<PlanComponent>, sleutel?: string | null, inhoud?: boolean) => void;
  melding: (t: string) => void;
  fout: (t: string) => void;
}) {
  const { plan, stand, ctx, teksten } = p;
  const zetGegeven = useProjectStore((s) => s.zetGegeven);
  const [alleenOpen, setAlleenOpen] = useState(false);
  const lijst = stand.paragrafen.filter((x) => (!p.hoofdstuk || x.sectie === p.hoofdstuk) && (!alleenOpen || x.stand === "leeg" || x.stand === "deels"));
  const id = p.gekozen && stand.paragrafen.some((x) => x.component === p.gekozen) ? p.gekozen : lijst[0]?.component ?? null;
  const c = plan.componenten.find((x) => x.id === id);
  const ps = stand.paragrafen.find((x) => x.component === id);
  const bepalingen: Bepaling[] = useMemo(() => {
    if (!c) return [];
    try {
      return kernApi.bestekBepalingen(plan, c.id);
    } catch {
      return [];
    }
    // Alleen de paragraaf bepaalt welke bepalingen passen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, c?.sectie]);
  const t = stand.telling;

  const probeer = (f: () => PlanDocument, sleutel: string | null = null) => {
    try {
      p.zet(f(), sleutel);
    } catch (err) {
      p.fout((err as Error).message);
    }
  };
  const voorstellenVan = (veld: string) => stand.voorstellen.filter((s) => s.component === id && s.veld === veld);
  const allesOvernemen = (alleenHier: boolean) => {
    const kies = alleenHier ? stand.voorstellen.filter((s) => s.component === id).map((s) => `${s.component}:${s.veld}`) : undefined;
    const uit = kernApi.bestekVoorstellenOvernemen(plan, ctx, p.elementen, kies);
    p.zet(uit.plan);
    p.melding(`${uit.overgenomen} voorstellen overgenomen; controleer ze in de paragrafen.`);
  };

  return (
    <div className="bs">
      <div className="bs-balk">
        <div className="bs-voortgang" title={`${Math.round(stand.voortgang * 100)}% ingevuld of gecontroleerd`}><span style={{ width: `${stand.voortgang * 100}%` }} /></div>
        <span className="plan-sub">
          {t.ingevuld + t.gecontroleerd} van {t.paragrafen} paragrafen klaar · {t.deels} deels · {t.leeg} leeg · {t.openPlekken} open plekken
          {t.teBeslissen > 0 && ` · ${t.teBeslissen} paragrafen nog te beslissen`}
        </span>
        {t.voorstellen > 0 && <button className="oa-button" onClick={() => allesOvernemen(false)} title={stand.voorstellen.map((s) => `${s.veld}: ${s.waarde} (${s.uitleg})`).join("\n")}>Alle {t.voorstellen} voorstellen overnemen</button>}
        <label className="plan-sub"><input type="checkbox" checked={alleenOpen} onChange={(e) => setAlleenOpen(e.target.checked)} /> alleen wat nog open is</label>
      </div>
      {stand.meldingen.filter((m) => m.niveau !== "info" || !m.tekst.startsWith("Van ")).length > 0 && (
        <ul className="plan-meldingen bs-meldingen">
          {stand.meldingen.map((m, i) => <li key={i} className={m.niveau} onClick={() => m.component && p.kies(m.component)}>{m.tekst}</li>)}
        </ul>
      )}
      <div className="bs-raster">
        <ol className="bs-lijst">
          {lijst.map((x) => (
            <li key={x.component} className={`${x.component === id ? "actief" : ""} bs-${x.stand}`} onClick={() => p.kies(x.component)}>
              <span className="bs-stip" title={STAND_TEKST[x.stand]} />
              <span className="bestek-nr">{x.nummer}</span>
              <span className="bs-titel">{x.titel}</span>
              {x.open.length > 0 && <small title="Open plekken">{x.open.length}</small>}
              {x.voorstellen > 0 && <small className="bs-vs" title="Voorstellen">{x.voorstellen}✦</small>}
            </li>
          ))}
          {lijst.length === 0 && <li className="plan-sub">{alleenOpen ? "Alles in dit hoofdstuk is ingevuld." : "Geen paragrafen."}</li>}
        </ol>

        {c && ps ? (
          <section className="bs-paragraaf">
            <header className="bs-kop">
              <h3><span className="bestek-nr">{ps.nummer}</span> {c.titel}</h3>
              <span className={`bs-chip bs-${ps.stand}`}>{STAND_TEKST[ps.stand]}</span>
              <span className="bs-knoppen">
                <button className="oa-button" onClick={() => p.kies(volgendeOpen(stand, c.id))} title="Naar de volgende paragraaf die nog werk vraagt">Volgende open →</button>
                {ps.stand !== "gecontroleerd"
                  ? <button className="oa-button" disabled={ps.open.length > 0} title={ps.open.length ? "Vul eerst alle open plekken in" : "De paragraaf is nagekeken"} onClick={() => p.werkBij(c.id, { status: "gecontroleerd" }, null, false)}>Gecontroleerd</button>
                  : <button className="oa-button" onClick={() => p.werkBij(c.id, { status: "concept" }, null, false)}>Weer openen</button>}
              </span>
            </header>

            <TekstMetPlekken tekst={teksten.get(c.id) ?? c.tekst} />

            {ps.open.some((o) => o.soort === "gegeven" || o.soort === "feit") && (
              <div className="bs-blok">
                <h4>Projectgegevens en model</h4>
                {ps.open.filter((o) => o.soort === "gegeven").map((o) => (
                  <label key={o.naam} className="bs-veld">
                    <span>{o.label}<small>{o.vraag}</small></span>
                    <input placeholder="vul in voor het hele project" onBlur={(e) => e.target.value.trim() && zetGegeven(o.naam, e.target.value.trim())} />
                  </label>
                ))}
                {ps.open.filter((o) => o.soort === "feit").length > 0 && (
                  <p className="plan-sub">Uit het model, nog niet bekend: {ps.open.filter((o) => o.soort === "feit").map((o) => o.label).join(", ")}. Lees een IFC-model in bij Model en bouwplaats.</p>
                )}
              </div>
            )}

            {c.velden.length > 0 && (
              <div className="bs-blok">
                <h4>Invullen {ps.voorstellen > 0 && <button className="bs-klein" onClick={() => allesOvernemen(true)}>voorstellen van deze paragraaf overnemen</button>}</h4>
                {c.velden.map((v) => {
                  const w = c.waarden[v.id] ?? "";
                  const vs = voorstellenVan(v.id);
                  const open = ps.open.some((o) => o.soort === "veld" && o.naam === v.id);
                  return (
                    <label key={v.id} className={`bs-veld${open ? " open" : ""}`}>
                      <span>{v.label}{v.eenheid && ` (${v.eenheid})`}{v.verplicht && " *"}<small>{v.vraag}</small></span>
                      <VeldInvoer v={v} waarde={w} onWaarde={(nieuw) => p.werkBij(c.id, { waarden: { ...c.waarden, [v.id]: nieuw } }, `veld:${c.id}:${v.id}`)} />
                      {vs.map((s) => (
                        <button key={s.waarde} type="button" className="bs-voorstel" title={s.uitleg} onClick={(e) => { e.preventDefault(); p.werkBij(c.id, { waarden: { ...c.waarden, [v.id]: s.waarde } }); }}>
                          ✦ {s.waarde} <small>{BRON_TEKST[s.bron]}: {s.uitleg}</small>
                        </button>
                      ))}
                    </label>
                  );
                })}
              </div>
            )}

            <div className="bs-blok">
              <h4>Aanvullende bepalingen</h4>
              {bepalingen.length === 0 && <p className="plan-sub">Voor deze paragraaf zijn geen aanvullende bepalingen.</p>}
              {bepalingen.map((b) => {
                const gekozen = c.bepalingen?.find((g) => g.id === b.id);
                return (
                  <div key={b.id} className={`bs-bepaling${gekozen ? " aan" : ""}`}>
                    <label className="bs-bep-kop">
                      <input type="checkbox" checked={!!gekozen} onChange={(e) => probeer(() => kernApi.bestekBepalingZet(plan, c.id, b.id, e.target.checked))} />
                      <b>{b.titel}</b> <small>bij {b.regel}</small>
                    </label>
                    {gekozen && b.velden.map((v) => (
                      <label key={v.id} className={`bs-veld${!gekozen.waarden[v.id] ? " open" : ""}`}>
                        <span>{v.label}{v.eenheid && ` (${v.eenheid})`}<small>{v.vraag}</small></span>
                        <VeldInvoer v={v} waarde={gekozen.waarden[v.id] ?? ""} onWaarde={(w) => probeer(() => kernApi.bestekBepalingZet(plan, c.id, b.id, true, { [v.id]: w }), `bep:${c.id}:${b.id}:${v.id}`)} />
                      </label>
                    ))}
                    {!gekozen && <p className="plan-sub bs-bep-tekst">{b.tekst.replace(/\{([a-z_:]+)\}/g, (_, n: string) => `[${b.velden.find((v) => v.id === n)?.label ?? n}]`)}</p>}
                  </div>
                );
              })}
            </div>

            <div className="bs-blok">
              <h4>Producten <button className="bs-klein" onClick={() => probeer(() => kernApi.bestekProductZet(plan, c.id, { id: "", onderdeel: "", fabrikaat: "", type: "", eigenschappen: "", gelijkwaardig: true }))}>product toevoegen</button></h4>
              {(c.producten ?? []).length === 0 && <p className="plan-sub">Geen referentieproducten. Een product komt in de tekst als "Onderdeel: fabrikaat …, type …, of gelijkwaardig".</p>}
              {(c.producten ?? []).length > 0 && (
                <table className="bs-producten">
                  <thead><tr><th>Onderdeel</th><th>Fabrikaat</th><th>Type</th><th>Eigenschappen</th><th title="of gelijkwaardig">Gelijkw.</th><th /></tr></thead>
                  <tbody>
                    {(c.producten ?? []).map((pr) => {
                      const zetPr = (w: Partial<Product>, veld: string) => probeer(() => kernApi.bestekProductZet(plan, c.id, { ...pr, ...w }), `prod:${c.id}:${pr.id}:${veld}`);
                      return (
                        <tr key={pr.id}>
                          <td><input value={pr.onderdeel} onChange={(e) => zetPr({ onderdeel: e.target.value }, "onderdeel")} placeholder="bijv. gevelsteen" /></td>
                          <td><input value={pr.fabrikaat} onChange={(e) => zetPr({ fabrikaat: e.target.value }, "fabrikaat")} /></td>
                          <td><input value={pr.type} onChange={(e) => zetPr({ type: e.target.value }, "type")} /></td>
                          <td><input value={pr.eigenschappen} onChange={(e) => zetPr({ eigenschappen: e.target.value }, "eig")} placeholder="bijv. kleur, formaat, U-waarde" /></td>
                          <td><input type="checkbox" checked={pr.gelijkwaardig} onChange={(e) => zetPr({ gelijkwaardig: e.target.checked }, "gw")} /></td>
                          <td><button className="oa-icon-button oa-icon-button--small" title="Verwijderen" onClick={() => probeer(() => kernApi.bestekProductZet(plan, c.id, null, pr.id))}>×</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bs-blok">
              <h4>Eigen tekst</h4>
              {c.uitwerking === undefined ? (
                <p className="plan-sub">
                  De paragraaf gebruikt de bibliotheektekst met de velden hierboven.{" "}
                  <button className="bs-klein" onClick={() => p.werkBij(c.id, { uitwerking: c.tekst })}>Zelf herschrijven</button>
                </p>
              ) : (
                <>
                  <textarea className="bs-eigen" rows={8} value={c.uitwerking} onChange={(e) => p.werkBij(c.id, { uitwerking: e.target.value }, `uitwerking:${c.id}`)} />
                  <p className="plan-sub">
                    Plaatshouders als {"{veld}"} en {"{gegeven:naam}"} blijven werken; bepalingen en producten komen achter hun regel.{" "}
                    <button className="bs-klein" onClick={() => { const { uitwerking: _weg, ...rest } = c; p.zet({ ...plan, componenten: plan.componenten.map((x) => (x.id === c.id ? rest : x)) }); }}>Terug naar de bibliotheektekst</button>
                  </p>
                </>
              )}
            </div>
          </section>
        ) : (
          <p className="plan-sub">Kies een paragraaf.</p>
        )}
      </div>
    </div>
  );
}

