/**
 * De gebruiksfase van een stikstof-quickscan en de uitkomst van de officiële berekening.
 *
 * Het gebruik wordt helemaal gerekend, zonder aftrek van wat er nu al is: wegstrepen mag
 * niet in een voortoets. De invoer wordt omgezet in twee gewone regels met de fase
 * "gebruik", die daarna ook met de hand te wijzigen zijn.
 */
import { useState } from "react";
import type { Inzet, Officieel, Stikstof } from "../typen";
import { nl } from "./quickscanTeksten";

/** Uitgangspunt voor een ketel: 9 m³ rookgas per m³ gas, met 70 mg NOx per m³. */
const GAS_KG_PER_M3 = (9 * 70) / 1_000_000;

interface Gebruik { gasM3: number; personen: number; autoPct: number; ritten: number; dagen: number; km: number }

export function metGebruik(inzet: Inzet, g: Gebruik): Inzet {
  const ritten = Math.round(g.personen * (g.autoPct / 100) * g.ritten * g.dagen);
  return {
    ...inzet,
    transport: [
      ...inzet.transport.filter((r) => r.id !== "gebruik-verkeer"),
      ...(ritten > 0 ? [{
        id: "gebruik-verkeer", naam: "Verkeer van gebruikers", categorie: "bestelbus" as const, bewegingen: ritten, kmPerBeweging: g.km, fase: "gebruik", herkomst: "gebruiker" as const,
        toelichting: `${nl(g.personen)} personen, ${nl(g.autoPct)}% met de auto, ${nl(g.ritten)} ritten per dag, ${nl(g.dagen)} dagen. Gerekend als bestelbus: voorzichtig.`,
      }] : []),
    ],
    eigen: [
      ...inzet.eigen.filter((b) => b.id !== "gebruik-gas"),
      ...(g.gasM3 > 0 ? [{ id: "gebruik-gas", naam: "Verwarming op gas", noxKg: Math.round(g.gasM3 * GAS_KG_PER_M3 * 1000) / 1000, nh3Kg: 0, fase: "gebruik", toelichting: `${nl(g.gasM3)} m³ gas × 9 m³ rookgas × 70 mg NOx per m³.` }] : []),
    ],
  };
}

const getal = (v: string) => Math.max(0, Number(v.replace(",", ".")) || 0);

export function GebruikTab({ stikstof, zetInzet, zetOfficieel }: { stikstof: Stikstof; zetInzet: (i: Inzet) => void; zetOfficieel: (o: Officieel | undefined) => void }) {
  const [g, setG] = useState<Gebruik>({ gasM3: 0, personen: 0, autoPct: 50, ritten: 4, dagen: 200, km: 0.5 });
  const veld = (k: keyof Gebruik, label: string, na = "") => (
    <label>{label} <input type="number" min={0} value={g[k]} onChange={(e) => setG({ ...g, [k]: getal(e.target.value) })} /> {na}</label>
  );
  const o = stikstof.officieel;
  const regels = o?.regels ?? [];
  const zet = (w: Partial<Officieel>) => zetOfficieel({ datum: "", versie: "", regels: [], ...o, ...w });
  return (
    <>
      <h3>Gebruik na de bouw</h3>
      <p className="opp-sub">Reken het hele toekomstige gebruik, zonder aftrek van wat er nu al is. Geeft ook dat geen neerslag, dan is het gebruik aantoonbaar geen probleem.</p>
      <div className="qs-rij qs-instellingen">
        {veld("gasM3", "Gas", "m³ per jaar")}
        {veld("personen", "Personen")}
        {veld("autoPct", "Met de auto", "%")}
        {veld("ritten", "Ritten per persoon per dag")}
        {veld("dagen", "Dagen per jaar")}
        {veld("km", "Rijafstand", "km")}
        <button className="oa-button" onClick={() => zetInzet(metGebruik(stikstof.inzet, g))}>Invullen</button>
      </div>

      <h3>Uitkomst van de officiële berekening</h3>
      <p className="opp-sub">Is de officiële berekening gemaakt, vul dan per fase de uitstoot en de hoogste toename in. Die uitkomst staat voorop in het rapport. Geen resultaat is 0.</p>
      <div className="qs-rij qs-instellingen">
        <label>Gerekend met <input value={o?.versie ?? ""} onChange={(e) => zet({ versie: e.target.value })} /></label>
        <label>Datum <input type="date" value={o?.datum ?? ""} onChange={(e) => zet({ datum: e.target.value })} /></label>
        <button className="oa-button" onClick={() => zet({ regels: [...regels, { naam: regels.length ? "Gebruik" : "Bouw", noxKg: 0, nh3Kg: 0, depositie: 0 }] })}>Fase toevoegen</button>
        {o && <button className="oa-button" onClick={() => zetOfficieel(undefined)}>Wissen</button>}
      </div>
      {regels.length > 0 && (
        <table className="opp-tabel qs-tabel qs-invoer">
          <thead><tr><th>Fase</th><th className="getal">NOx kg per jaar</th><th className="getal">NH3 kg per jaar</th><th className="getal">Hoogste toename (mol/ha/jr)</th><th /></tr></thead>
          <tbody>
            {regels.map((r, i) => {
              const bij = (w: Partial<typeof r>) => zet({ regels: regels.map((x, j) => (j === i ? { ...x, ...w } : x)) });
              return (
                <tr key={i}>
                  <td><input value={r.naam} onChange={(e) => bij({ naam: e.target.value })} /></td>
                  <td className="getal"><input type="number" min={0} step="any" value={r.noxKg} onChange={(e) => bij({ noxKg: getal(e.target.value) })} /></td>
                  <td className="getal"><input type="number" min={0} step="any" value={r.nh3Kg} onChange={(e) => bij({ nh3Kg: getal(e.target.value) })} /></td>
                  <td className="getal"><input type="number" min={0} step="any" value={r.depositie} onChange={(e) => bij({ depositie: getal(e.target.value) })} /></td>
                  <td><button className="oa-icon-button oa-icon-button--small" title="Verwijderen" onClick={() => zet({ regels: regels.filter((_, j) => j !== i) })}>×</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
