/**
 * De editor van een oppervlakteberekening.
 *
 * Ruimten komen uit het IFC-model (IfcSpace) of worden zelf ingevoerd. Per ruimte kiest u
 * de categorie, de gebruiksfunctie en het verblijfsobject; de Rust-kern rekent BVO, GO,
 * NVO en VVO uit per bouwlaag, functie en object, met meldingen en de indicatieve
 * Bbl-toetsen. Wat u zelf aanpast, blijft staan bij een nieuwe import uit het model.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { CATEGORIEEN } from "../../store/oppervlakteBlad";
import { kernApi, useKern } from "../kern";
import type { OppervlakteDocument, OppervlakteGroep, OppervlakteUitkomst, PlanStatus, Ruimte, RuimteCategorie } from "../typen";
import { useIfcGeheugen, zorgVoorIfc } from "../model/ifcGeheugen";
import { PLANSTATUS_TEKST } from "../plan/PlanEditor";
import Oppervlaktetekening, { CATEGORIE_KLEUR, CATEGORIE_TEKST } from "./Oppervlaktetekening";
import { useNormpakket } from "../normen/normenBibliotheek";
import { useModuleLintVoor } from "../../store/moduleLint";
import { usePrintStore } from "../../store/printStore";
import "./OppervlakteEditor.css";

export const m2 = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d }));
const getal = (s: string) => {
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** De uitkomst van een berekening; null zolang de kern laadt. */
export function useOppervlakte(doc: OppervlakteDocument | undefined): OppervlakteUitkomst | null {
  const klaar = useKern((s) => s.klaar);
  const oppervlakte = useNormpakket("oppervlakte");
  const bbl = useNormpakket("bbl");
  return useMemo(() => {
    if (!klaar || !doc) return null;
    try {
      return kernApi.oppervlakteBereken(doc, { oppervlakte, bbl });
    } catch (err) {
      console.error("Oppervlakteberekening mislukt:", err);
      return null;
    }
  }, [klaar, doc, oppervlakte, bbl]);
}

type Tab = "ruimten" | "totalen" | "tekening";

export default function OppervlakteEditor({ ex }: { ex: Exemplaar }) {
  const klaar = useKern((s) => s.klaar);
  const zetOppervlakte = useProjectStore((s) => s.zetOppervlakte);
  const heeftIfc = useProjectStore((s) => !!s.bouwmodel.ifc);
  // Een selector moet hetzelfde object teruggeven zolang er niets verandert: geen nieuwe lege lijst.
  const feiten = useProjectStore((s) => s.bouwmodel.feiten);
  const bouwlagenModel = feiten?.bouwlagen_lijst ?? [];
  const ifc = useIfcGeheugen();
  const doc = ex.oppervlakte;
  const uitkomst = useOppervlakte(doc);
  const normpakket = useNormpakket("oppervlakte");
  const [tab, setTab] = useState<Tab>("ruimten");
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");

  useEffect(() => {
    if (heeftIfc) void zorgVoorIfc();
  }, [heeftIfc]);

  // De handelingen van het lint; ze worden hieronder gezet, na de controles op de kern.
  const acties = useRef<{ importeer?: () => void; voegToe?: () => void }>({});
  useModuleLintVoor(ex.id, "Oppervlakte", [
    {
      label: "Ruimten",
      knoppen: [
        { id: "model", label: ifc.bezig ? "Model wordt gelezen…" : "Uit model overnemen", icoon: "ifc.import", titel: "De ruimten (IfcSpace) uit het IFC-model overnemen; eigen aanpassingen blijven staan", uitgeschakeld: !klaar || !doc || ifc.bezig, doe: () => acties.current.importeer?.() },
        { id: "toevoegen", label: "Ruimte toevoegen", icoon: "file.new", uitgeschakeld: !doc, doe: () => acties.current.voegToe?.() },
      ],
    },
    { label: "Uitvoer", knoppen: [{ id: "voorbeeld", label: "Afdrukvoorbeeld", icoon: "view.report-preview", sprite: "standard", doe: () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen") }] },
  ]);

  if (!doc) return <div className="opp-editor"><p>Dit blad bevat geen oppervlakteberekening.</p></div>;
  if (!klaar || !uitkomst) return <div className="opp-editor"><p>De rekenkern wordt geladen…</p></div>;

  const zet = (d: OppervlakteDocument, sleutel: string | null = null) => {
    setFout("");
    zetOppervlakte(ex.id, d, sleutel);
  };
  const werkBij = (id: string, veld: keyof Ruimte, waarde: unknown) =>
    zet({
      ...doc,
      ruimten: doc.ruimten.map((r) => (r.id === id ? { ...r, [veld]: waarde, eigen: r.eigen.includes(veld) ? r.eigen : [...r.eigen, veld] } : r)),
    }, `ruimte:${id}:${veld}`);

  const importeer = () => {
    if (ifc.ruimten.length === 0) {
      setMelding(heeftIfc
        ? "Het IFC-model bevat geen ruimten (IfcSpace). Voeg ruimten toe in het tekenpakket, of voer ze hier zelf in."
        : "Lees eerst in Model en bouwplaats een IFC-model in.");
      return;
    }
    const nieuw = kernApi.oppervlakteImporteer(doc, ifc.ruimten, ifc.vloeren, bouwlagenModel);
    zet(nieuw);
    setMelding(`${ifc.ruimten.length} ruimten uit het model verwerkt; eigen aanpassingen zijn bewaard.`);
  };

  const voegToe = () => {
    const laag = doc.bouwlagen[0]?.naam ?? "";
    const r: Ruimte = { id: `r-eigen-${Date.now().toString(36)}`, naam: "Nieuwe ruimte", bouwlaag: laag, functie: "", object: "", categorie: "onbekend", oppervlakteM2: 0, laagM2: 0, bron: "handmatig", eigen: [] };
    zet({ ...doc, ruimten: [...doc.ruimten, r] });
  };

  acties.current = { importeer, voegToe };

  const zetStatus = (status: PlanStatus) => {
    try {
      zet(kernApi.oppervlakteZetStatus(doc, status, normpakket));
    } catch (err) {
      setFout((err as Error).message);
    }
  };

  const zetBvo = (naam: string, waarde: string) => {
    const n = waarde.trim() === "" ? null : getal(waarde);
    const bestaat = doc.bouwlagen.some((b) => b.naam === naam);
    const bouwlagen = bestaat
      ? doc.bouwlagen.map((b) => (b.naam === naam ? { ...b, bvoM2: n, bvoBron: n === null ? ("geen" as const) : ("handmatig" as const) } : b))
      : [...doc.bouwlagen, { naam, peil: null, bvoM2: n, bvoBron: "handmatig" as const }];
    zet({ ...doc, bouwlagen }, `bvo:${naam}`);
  };

  const functies = [...new Set(doc.ruimten.map((r) => r.functie).filter(Boolean)), "woonfunctie", "kantoorfunctie", "bijeenkomstfunctie", "onderwijsfunctie", "gezondheidszorgfunctie", "industriefunctie", "logiesfunctie", "winkelfunctie", "sportfunctie", "overige gebruiksfunctie"];
  const objecten = [...new Set(doc.ruimten.map((r) => r.object).filter(Boolean))];
  const lagen = uitkomst.perBouwlaag.map((g) => g.naam);
  const perRuimte = new Map(uitkomst.ruimten.map((r) => [r.id, r]));
  const t = uitkomst.totaal;

  return (
    <div className="opp-editor">
      <header className="opp-kop">
        <div>
          <h2>{ex.naam}</h2>
          <p className="opp-sub">
            {doc.ruimten.filter((r) => !r.vervallen).length} ruimten · BVO {m2(t.bvoM2)} m² · GO {m2(t.goM2)} m² · NVO {m2(t.nvoM2)} m² · buitenruimte {m2(t.buitenruimteM2)} m²
          </p>
        </div>
        <div className="opp-acties">
          <label>
            Status{" "}
            <select value={doc.status} onChange={(e) => zetStatus(e.target.value as PlanStatus)}>
              {(Object.keys(PLANSTATUS_TEKST) as PlanStatus[]).map((s) => <option key={s} value={s}>{PLANSTATUS_TEKST[s]}</option>)}
            </select>
          </label>
        </div>
      </header>
      {fout && <p className="opp-fout">{fout}</p>}
      {melding && <p className="opp-melding">{melding}</p>}
      <nav className="opp-tabs">
        {(["ruimten", "totalen", "tekening"] as Tab[]).map((x) => (
          <button key={x} className={tab === x ? "actief" : ""} onClick={() => setTab(x)}>{{ ruimten: "Ruimtestaat", totalen: "Totalen", tekening: "Oppervlaktetekening" }[x]}</button>
        ))}
      </nav>

      <div className="opp-inhoud">
        {uitkomst.meldingen.length > 0 && (
          <ul className="opp-meldingen">
            {uitkomst.meldingen.map((m, i) => <li key={i} className={m.niveau}>{m.tekst}</li>)}
          </ul>
        )}

        {tab === "ruimten" && (
          <>
            <datalist id={`functies-${ex.id}`}>{[...new Set(functies)].map((f) => <option key={f} value={f} />)}</datalist>
            <datalist id={`objecten-${ex.id}`}>{objecten.map((o) => <option key={o} value={o} />)}</datalist>
            {lagen.map((laag) => {
              const ruimten = doc.ruimten.filter((r) => r.bouwlaag === laag);
              if (ruimten.length === 0) return null;
              return (
                <section key={laag} className="opp-laag">
                  <h3>{laag || "Zonder bouwlaag"}</h3>
                  <table className="opp-tabel">
                    <thead>
                      <tr><th>Ruimte</th><th>Categorie</th><th>Functie</th><th>Object</th><th className="getal">Oppervlakte m²</th><th className="getal">Lager dan 1,5 m</th><th className="getal">GO m²</th><th>Opmerking</th><th /></tr>
                    </thead>
                    <tbody>
                      {ruimten.map((r) => {
                        const u = perRuimte.get(r.id);
                        return (
                          <tr key={r.id} className={r.vervallen ? "vervallen" : ""}>
                            <td><input value={r.naam} onChange={(e) => werkBij(r.id, "naam", e.target.value)} /></td>
                            <td>
                              <span className="opp-stip" style={{ background: CATEGORIE_KLEUR[r.categorie] }} />
                              <select value={r.categorie} onChange={(e) => werkBij(r.id, "categorie", e.target.value as RuimteCategorie)}>
                                {CATEGORIEEN.map((c) => <option key={c} value={c}>{CATEGORIE_TEKST[c]}</option>)}
                              </select>
                            </td>
                            <td><input list={`functies-${ex.id}`} value={r.functie} onChange={(e) => werkBij(r.id, "functie", e.target.value)} /></td>
                            <td><input list={`objecten-${ex.id}`} value={r.object} onChange={(e) => werkBij(r.id, "object", e.target.value)} /></td>
                            <td className="getal">
                              <input type="number" step="0.01" value={r.oppervlakteM2} onChange={(e) => werkBij(r.id, "oppervlakteM2", getal(e.target.value))} />
                              <small title="Herkomst van de oppervlakte">{r.eigen.includes("oppervlakteM2") ? "eigen" : { qto: "IFC-hoeveelheid", geometrie: "IFC-vorm", handmatig: "ingevoerd" }[r.bron]}</small>
                            </td>
                            <td className="getal"><input type="number" step="0.01" value={r.laagM2} onChange={(e) => werkBij(r.id, "laagM2", getal(e.target.value))} /></td>
                            <td className="getal">{m2(u?.goM2 ?? 0)}</td>
                            <td className="opp-reden">{r.vervallen ? "niet meer in het model" : u?.uitgesloten ?? ""}</td>
                            <td>{(r.bron === "handmatig" || r.vervallen) && <button className="oa-icon-button oa-icon-button--small" title="Verwijderen" onClick={() => zet({ ...doc, ruimten: doc.ruimten.filter((x) => x.id !== r.id) })}>×</button>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
              );
            })}
            {doc.ruimten.length === 0 && <p className="opp-sub">Nog geen ruimten. Neem ze over uit het IFC-model of voeg ze zelf toe.</p>}
          </>
        )}

        {tab === "totalen" && (
          <>
            <h3>Per bouwlaag</h3>
            <GroepTabel groepen={uitkomst.perBouwlaag} bvo={(g) => (
              <input type="number" step="0.01" value={doc.bouwlagen.find((b) => b.naam === g.naam)?.bvoM2 ?? ""} placeholder="onbekend" onChange={(e) => zetBvo(g.naam, e.target.value)} />
            )} totaal={uitkomst.totaal} />
            <p className="opp-sub">BVO per bouwlaag komt uit de bovenkant van de vloeren in het model, of vult u zelf in. Een onbekende BVO wordt niet geschat.</p>
            <h3>Per gebruiksfunctie</h3>
            <GroepTabel groepen={uitkomst.perFunctie} />
            <h3>Per verblijfsobject</h3>
            <GroepTabel groepen={uitkomst.perObject} bag />
            <p className="opp-bron">{uitkomst.bron}</p>
          </>
        )}

        {tab === "tekening" && (
          <div className="opp-tekeningen">
            {lagen.map((laag) => {
              const ruimten = doc.ruimten.filter((r) => r.bouwlaag === laag);
              if (!ruimten.some((r) => r.vlak?.length)) return null;
              return (
                <section key={laag}>
                  <h3>{laag || "Zonder bouwlaag"}</h3>
                  <Oppervlaktetekening ruimten={ruimten} breedte={760} hoogte={420} />
                </section>
              );
            })}
            <div className="opp-legenda">
              {CATEGORIEEN.filter((c) => doc.ruimten.some((r) => r.categorie === c)).map((c) => (
                <span key={c}><span className="opp-stip" style={{ background: CATEGORIE_KLEUR[c] }} />{CATEGORIE_TEKST[c]}</span>
              ))}
            </div>
            {!doc.ruimten.some((r) => r.vlak?.length) && <p className="opp-sub">Een tekening ontstaat bij ruimten uit het IFC-model.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function GroepTabel({ groepen, bvo, totaal, bag }: { groepen: OppervlakteGroep[]; bvo?: (g: OppervlakteGroep) => React.ReactNode; totaal?: OppervlakteUitkomst["totaal"]; bag?: boolean }) {
  return (
    <table className="opp-tabel opp-totalen">
      <thead>
        <tr><th /><th className="getal">Ruimten</th><th className="getal">BVO</th><th className="getal">GO</th><th className="getal">NVO</th><th className="getal">VVO</th><th className="getal">Verblijf</th><th className="getal">Verkeer</th><th className="getal">Technisch</th><th className="getal">Buiten</th><th className="getal">Ext. berging</th>{bag && <th className="getal">BAG</th>}</tr>
      </thead>
      <tbody>
        {groepen.map((g) => (
          <tr key={g.naam}>
            <td>{g.naam || "—"}</td>
            <td className="getal">{g.ruimten}</td>
            <td className="getal">{bvo ? bvo(g) : m2(g.bvoM2)}</td>
            <td className="getal"><strong>{m2(g.goAfgerondM2, g.goAfgerondM2 >= 100 ? 0 : g.goAfgerondM2 >= 10 ? 1 : 2)}</strong></td>
            <td className="getal">{m2(g.nvoM2)}</td>
            <td className="getal">{m2(g.vvoM2)}</td>
            <td className="getal">{m2(g.verblijfM2)}</td>
            <td className="getal">{m2(g.verkeerM2)}</td>
            <td className="getal">{m2(g.technischM2)}</td>
            <td className="getal">{m2(g.buitenruimteM2)}</td>
            <td className="getal">{m2(g.externeBergingM2)}</td>
            {bag && <td className="getal">{g.bagM2 ?? "—"}</td>}
          </tr>
        ))}
        {totaal && (
          <tr className="opp-som">
            <td>Totaal</td>
            <td className="getal">{groepen.reduce((s, g) => s + g.ruimten, 0)}</td>
            <td className="getal">{m2(totaal.bvoM2)}</td>
            <td className="getal"><strong>{m2(totaal.goAfgerondM2, totaal.goAfgerondM2 >= 100 ? 0 : totaal.goAfgerondM2 >= 10 ? 1 : 2)}</strong></td>
            <td className="getal">{m2(totaal.nvoM2)}</td>
            <td className="getal">{m2(totaal.vvoM2)}</td>
            <td className="getal">{m2(totaal.verblijfM2)}</td>
            <td className="getal">{m2(totaal.verkeerM2)}</td>
            <td className="getal">{m2(totaal.technischM2)}</td>
            <td className="getal">{m2(totaal.buitenruimteM2)}</td>
            <td className="getal">{m2(totaal.externeBergingM2)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
