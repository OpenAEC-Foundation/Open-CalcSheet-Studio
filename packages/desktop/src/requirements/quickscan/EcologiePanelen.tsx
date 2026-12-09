/**
 * De tabs van de ecologische quickscan in de quickscan-editor: het werk met de vragenlijst en de
 * uitkomst per thema (gebieden en soorten), en de planning met per soortgroep de kwetsbare
 * maanden, het onderzoek en de botsingen met de uitvoering, plus de waarnemingen.
 */
import { kernApi } from "../kern";
import type { EcologieWerk, QuickscanDocument, QuickscanUitkomst } from "../typen";
import { QuickscanKaart, kaderOm, type KaartLaag } from "./QuickscanKaart";
import { OORDEEL_KLEUR, oordeelKort, nl } from "./quickscanTeksten";

const MAANDEN = ["j", "f", "m", "a", "m", "j", "j", "a", "s", "o", "n", "d"];
const MAANDNAMEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const KEUZES: Record<string, string[]> = { bomen: ["onbekend", "nee", "snoeien", "kappen"] };

const getal = (v: string): number => {
  const x = Number(v.replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? x : 0;
};

/** De kaart met het werkgebied, het NNN en de Natura 2000-gebieden dichtbij. */
export function EcoKaart({ doc, breedte }: { doc: QuickscanDocument; breedte?: number }) {
  const e = doc.ecologie;
  if (!e || doc.werkgebied.omtrek.length === 0) return null;
  const lagen: KaartLaag[] = [
    ...e.natura2000.filter((n) => n.omtrek.length).map((n) => ({ ringen: n.omtrek, kleur: "#2e7d32", vulling: 0.18, dikte: 1.5 })),
    ...(e.nnn.omtrek.length ? [{ ringen: e.nnn.omtrek, kleur: "#7cb342", vulling: 0.22, dikte: 1.2, streep: true }] : []),
    { ringen: [doc.werkgebied.omtrek], kleur: "#1565c0", vulling: 0.15, dikte: 2.5 },
  ];
  return <QuickscanKaart kader={kaderOm(doc.werkgebied.omtrek, 150, 600)} breedte={breedte} lagen={lagen} titel="Werkgebied (blauw), Natuurnetwerk Nederland (lichtgroen, gestreept) en Natura 2000 (donkergroen)" />;
}

/** De uitkomst per thema: gebieden, soorten en overig. */
export function ThemasTabel({ uitkomst }: { uitkomst: QuickscanUitkomst }) {
  const r = uitkomst.ecologie;
  if (!r) return null;
  return (
    <table className="opp-tabel qs-tabel">
      <thead><tr><th>Thema</th><th>Oordeel</th><th>Bevinding</th><th>Maatregel</th></tr></thead>
      <tbody>
        {r.themas.map((t) => (
          <tr key={t.thema}>
            <td>{t.thema}<small className="opp-reden">{t.categorie === "gebied" ? "gebiedsbescherming" : t.categorie === "soort" ? "soortenbescherming" : "overig"}</small></td>
            <td><span className="qs-oordeel" style={{ borderColor: OORDEEL_KLEUR[t.oordeel], color: OORDEEL_KLEUR[t.oordeel] }}>{oordeelKort(t.oordeel, "ecologie")}</span></td>
            <td>{t.bevinding}</td>
            <td><small>{t.maatregel}</small></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** De antwoorden op de vragenlijst, met waar ze vandaan komen. */
export function AntwoordenLijst({ uitkomst }: { uitkomst: QuickscanUitkomst }) {
  const r = uitkomst.ecologie;
  if (!r) return null;
  return (
    <dl className="qs-kader">
      {r.antwoorden.map((a) => <div key={a.vraag}><dt>{a.tekst}</dt><dd>{a.antwoord} <small className="opp-reden">{a.bron}</small></dd></div>)}
    </dl>
  );
}

/** Per soortgroep een balk van twaalf maanden: kwetsbaar, botsing met de uitvoering en onderzoeksmaanden. */
export function PlanningTabel({ uitkomst }: { uitkomst: QuickscanUitkomst }) {
  const r = uitkomst.ecologie;
  if (!r || r.planning.length === 0) return <p>Geen soortgroep met een aandachtspunt of nader onderzoek.</p>;
  return (
    <>
      <table className="opp-tabel qs-tabel qs-planning">
        <thead><tr><th>Soortgroep</th><th>Maanden</th><th>Onderzoek</th></tr></thead>
        <tbody>
          {r.planning.map((p) => (
            <tr key={p.groep}>
              <td>{p.naam}<br /><span className="qs-oordeel" style={{ borderColor: OORDEEL_KLEUR[p.oordeel], color: OORDEEL_KLEUR[p.oordeel] }}>{oordeelKort(p.oordeel, "ecologie")}</span></td>
              <td>
                <div className="qs-maanden" title={p.waarom}>
                  {MAANDEN.map((m, i) => {
                    const nr = i + 1;
                    const klasse = p.conflict.includes(nr) ? "botsing" : p.kwetsbaar.includes(nr) ? "kwetsbaar" : "";
                    return <span key={i} className={`${klasse}${p.onderzoekMaanden.includes(nr) ? " onderzoek" : ""}`} title={MAANDNAMEN[i]}>{m}</span>;
                  })}
                </div>
                <small className="opp-reden">{p.waarom}</small>
              </td>
              <td><small>{p.bezoeken}; doorlooptijd {p.doorloopWeken[0]} tot {p.doorloopWeken[1]} weken</small></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="opp-sub">
        <span className="qs-maanden-legenda kwetsbaar" /> kwetsbaar <span className="qs-maanden-legenda botsing" /> valt in de uitvoering <span className="qs-maanden-legenda onderzoek" /> onderzoek mogelijk.
        {r.maanden.length ? ` Uitvoering: ${r.maanden.map((m) => MAANDNAMEN[m - 1]).join(", ")}.` : " Er is nog geen periode van uitvoering ingevuld."}
        {r.vroegst && ` Nader onderzoek kan op zijn vroegst in ${r.vroegst} klaar zijn.`}
      </p>
    </>
  );
}

/** De waarnemingen uit de eigen soortenlijst: binnen 250 m en per gridvak. */
export function WaarnemingenLijst({ doc }: { doc: QuickscanDocument }) {
  const e = doc.ecologie;
  if (!e) return null;
  if (e.waarnemingen.length === 0) return <p>Geen waarnemingen van soorten uit de lijst{e.gridvakken ? "" : " (de gridvakken zijn niet bevraagd)"}.</p>;
  return (
    <table className="opp-tabel qs-tabel">
      <thead><tr><th>Soort</th><th>Groep</th><th>Bescherming</th><th className="getal">Binnen 250 m</th><th className="getal">In het gridvak</th></tr></thead>
      <tbody>
        {e.waarnemingen.map((w) => <tr key={w.soort}><td>{w.soort}</td><td>{w.groep.replace("_", " ")}</td><td>{w.regime}</td><td className="getal">{w.nabij || "—"}</td><td className="getal">{w.gridvak || "—"}</td></tr>)}
      </tbody>
    </table>
  );
}

export function EcologieWerkTab({ doc, uitkomst, zet }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst; zet: (d: QuickscanDocument, sleutel?: string | null) => void }) {
  const e = doc.ecologie!;
  const w = e.werk;
  const zetWerk = (deel: Partial<EcologieWerk>, veld: string) => zet(kernApi.ecologieWerk(doc, { ...w, ...deel }), `werk:${veld}`);
  const r = uitkomst.ecologie;
  return (
    <>
      <h3>Werk</h3>
      <div className="qs-rij qs-instellingen">
        <label>Ontgravingsdiepte <input inputMode="decimal" value={w.diepteCm} onChange={(ev) => zetWerk({ diepteCm: getal(ev.target.value) }, "diepte")} /> cm</label>
        <label>Invloedszone <input inputMode="decimal" value={w.invloedM} onChange={(ev) => zetWerk({ invloedM: getal(ev.target.value) || 50 }, "invloed")} /> m</label>
      </div>
      <h3>Vragenlijst</h3>
      <div className="qs-rij qs-instellingen">
        {r?.antwoorden.map((a) => (
          <label key={a.vraag} title={a.bron}>
            {a.tekst}{" "}
            <select value={w.vragen[a.vraag as keyof EcologieWerk["vragen"]]} onChange={(ev) => zetWerk({ vragen: { ...w.vragen, [a.vraag]: ev.target.value } }, `vraag:${a.vraag}`)}>
              {(KEUZES[a.vraag] ?? ["onbekend", "ja", "nee"]).map((k) => <option key={k} value={k}>{k === "onbekend" ? `onbekend (${a.antwoord})` : k}</option>)}
            </select>
          </label>
        ))}
      </div>
      <p className="opp-sub">Een onbekend antwoord wordt afgeleid uit de kaart of aangenomen; tussen haakjes staat wat de quickscan dan gebruikt. Kap wordt nooit aangenomen.</p>

      {!e.opgehaald
        ? <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>
        : (
          <>
            <h3>Gebieden en soorten</h3>
            <EcoKaart doc={doc} />
            <ThemasTabel uitkomst={uitkomst} />
          </>
        )}
    </>
  );
}

export function EcologiePlanningTab({ doc, uitkomst }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst }) {
  if (!doc.ecologie?.opgehaald) return <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>;
  return (
    <>
      <h3>Planning per soortgroep</h3>
      <PlanningTabel uitkomst={uitkomst} />
      <h3>Waarnemingen (indicatie)</h3>
      <p className="opp-sub">Het merendeel van de open waarnemingen ligt alleen per gridvak van circa 3,5 x 5,5 km vast; gevoelige soorten zijn niet op locatie beschikbaar en afwezigheid bewijst niets.</p>
      <WaarnemingenLijst doc={doc} />
      <p className="opp-sub">{nl(doc.ecologie.gridvakken)} gridvak(ken) bevraagd.</p>
    </>
  );
}
