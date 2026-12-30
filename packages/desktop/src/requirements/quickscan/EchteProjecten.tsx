/**
 * Realistische uitgangspunten voor een stikstof-quickscan: gepubliceerde berekeningen per
 * soort project. De gebruiker kiest de soort en de omvang; de kern zegt wat gangbaar is en
 * of de eigen inzet daarbij past. De machines van een project zijn over te nemen, op schaal.
 */
import { useMemo, useState } from "react";
import { kernApi } from "../kern";
import { nl } from "./quickscanTeksten";

const EENHEID: Record<string, string> = { woningen: "woningen", m2: "m²", km: "km", personen: "personen", turbines: "turbines", stuks: "stuks" };
const PAST = { past: "past", laag: "laag", hoog: "hoog", onbekend: "" } as const;
const KLEUR = { past: "#2e7d32", laag: "#b26a00", hoog: "#b26a00", onbekend: "inherit" } as const;

export function EchteProjecten({ noxKg, overnemen }: { noxKg: number; overnemen: (id: string, omvang?: number) => void }) {
  const bib = useMemo(() => kernApi.stikstofVoorbeelden(), []);
  const [soort, setSoort] = useState(bib.soorten[0]?.id ?? "");
  const [omvang, setOmvang] = useState(10);
  const gekozen = bib.soorten.find((s) => s.id === soort);
  const antwoord = useMemo(() => {
    try {
      return { ok: kernApi.stikstofVerwachting(soort, omvang, noxKg), fout: "" };
    } catch (e) {
      return { ok: null, fout: (e as Error).message };
    }
  }, [soort, omvang, noxKg]);
  const verwacht = antwoord.ok;
  const lijst = bib.voorbeelden.filter((v) => v.soort === soort).sort((a, b) => (a.omvang ?? 0) - (b.omvang ?? 0));
  return (
    <>
      <div className="qs-rij qs-instellingen">
        <label>Soort project <select value={soort} onChange={(e) => setSoort(e.target.value)}>{bib.soorten.map((s) => <option key={s.id} value={s.id}>{s.naam}</option>)}</select></label>
        <label>Omvang <input type="number" min={0} value={omvang} onChange={(e) => setOmvang(Number(e.target.value) || 0)} /> {EENHEID[gekozen?.eenheid ?? ""] ?? gekozen?.eenheid}</label>
      </div>
      {antwoord.fout && <p className="opp-sub">{antwoord.fout}</p>}
      {verwacht && (
        <div className="qs-conclusie" style={{ borderColor: KLEUR[verwacht.past] }}>
          <h3>Gangbaar: {nl(verwacht.midden, 0)} kg NOx{verwacht.past !== "onbekend" && <span style={{ color: KLEUR[verwacht.past] }}> · eigen inzet {PAST[verwacht.past]}</span>}</h3>
          <p>{verwacht.tekst}</p>
        </div>
      )}
      <table className="opp-tabel qs-tabel">
        <thead><tr><th>Project</th><th className="getal">Omvang</th><th className="getal">NOx kg</th><th className="getal">Per eenheid</th><th className="getal">NH3 kg</th><th>Machines</th><th /></tr></thead>
        <tbody>
          {lijst.map((v) => (
            <tr key={v.id}>
              <td>
                {v.bron ? <a href={v.bron} target="_blank" rel="noreferrer">{v.naam}</a> : v.naam} <small>({v.rekenjaar})</small>
                {v.opmerking && <><br /><small className="opp-reden">{v.opmerking}</small></>}
              </td>
              <td className="getal">{v.omvang ? `${nl(v.omvang)} ${EENHEID[v.eenheid] ?? v.eenheid}` : "–"}</td>
              <td className="getal">{nl(v.noxKg, 1)}</td>
              <td className="getal">{v.omvang ? nl(v.noxKg / v.omvang, v.noxKg / v.omvang < 1 ? 3 : 1) : "–"}</td>
              <td className="getal">{nl(v.nh3Kg, 1)}</td>
              <td><small>{v.werktuigen.length ? v.werktuigen.map((w) => `${w.soort} ${nl(w.draaiuren)} uur`).join(", ") : "alleen het totaal"}</small></td>
              <td>{v.werktuigen.length > 0 && <button className="oa-button" title="Vervangt de regels uit de bibliotheek; eigen en gewijzigde regels blijven" onClick={() => overnemen(v.id, v.omvang && v.eenheid === gekozen?.eenheid && omvang > 0 ? omvang : undefined)}>Overnemen</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="opp-sub">{bib.methode} Opgehaald op {bib.opgehaald.split("-").reverse().join("-")}.</p>
    </>
  );
}
