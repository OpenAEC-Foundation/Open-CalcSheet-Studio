/**
 * De tabs van de quickscan ontplofbare oorlogsresten (OO) in de quickscan-editor: het werk
 * (diepte, boring), de kaart met verdachte en vrijgegeven gebieden, de gemeenten met de stand
 * van hun kaart, en de achtergrond (eerder onderzoek, bebouwde kom, verharding).
 */
import { kernApi } from "../kern";
import type { OoStatus, OoWerk, QuickscanDocument, QuickscanUitkomst } from "../typen";
import { QuickscanKaart, kaderOm, type KaartLaag } from "./QuickscanKaart";
import { OORDEEL_KLEUR, oordeelKort, nl } from "./quickscanTeksten";

export const STATUS_KLEUR: Record<OoStatus, string> = {
  verdacht: "#e3312d",
  vrijgegeven: "#2e9d4f",
  onverdacht: "#66bb6a",
  niet_aangemerkt: "#f9a825",
  geen_data: "#90a4ae",
};

const KAART_TEKST = { open: "open kaart bevraagd", gesloten: "kaart bestaat, niet open", geen: "geen open kaart" } as const;

const getal = (v: string): number => {
  const x = Number(v.replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? x : 0;
};

/** De kaart met het werkgebied en de vlakken uit de OO-kaarten, gekleurd naar status. */
export function OoKaart({ doc, breedte }: { doc: QuickscanDocument; breedte?: number }) {
  const o = doc.oo;
  if (!o || doc.werkgebied.omtrek.length === 0) return null;
  const lagen: KaartLaag[] = [
    ...o.vlakken.map((v) => ({ ringen: v.omtrek, kleur: STATUS_KLEUR[v.status], vulling: 0.25, dikte: 1.5 })),
    { ringen: [doc.werkgebied.omtrek], kleur: "#1565c0", vulling: 0.15, dikte: 2.5 },
  ];
  return (
    <QuickscanKaart
      kader={kaderOm(doc.werkgebied.omtrek, 90, 320)}
      breedte={breedte}
      lagen={lagen}
      titel="Werkgebied (blauw), verdachte gebieden (rood) en vrijgegeven of onverdachte gebieden (groen) uit de gemeentelijke kaarten"
    />
  );
}

/** De verdeling van het werkgebied over de statussen. */
export function DelenTabel({ uitkomst }: { uitkomst: QuickscanUitkomst }) {
  const r = uitkomst.oo;
  if (!r || r.delen.length === 0) return null;
  return (
    <table className="opp-tabel qs-tabel">
      <thead><tr><th>Deel van het werkgebied</th><th className="getal">Oppervlakte</th><th>Oordeel</th></tr></thead>
      <tbody>
        {r.delen.map((d) => (
          <tr key={d.status}>
            <td><span className="qs-stip" style={{ background: STATUS_KLEUR[d.status] }} /> {d.label}</td>
            <td className="getal">{nl(d.m2)} m²<small>{nl(d.pct)} %</small></td>
            <td><span className="qs-oordeel" style={{ borderColor: OORDEEL_KLEUR[d.oordeel], color: OORDEEL_KLEUR[d.oordeel] }}>{oordeelKort(d.oordeel, "oo")}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** De vlakken uit de kaarten die het werkgebied raken, met diepte en uitleg. */
export function VlakkenTabel({ doc, uitkomst }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst }) {
  const r = uitkomst.oo;
  if (!r || r.vlakken.length === 0) return null;
  const vlakken = doc.oo?.vlakken ?? [];
  return (
    <table className="opp-tabel qs-tabel">
      <thead><tr><th>Gebied</th><th>Kaart</th><th className="getal">In het werkgebied</th><th>Diepte</th><th>Oordeel</th></tr></thead>
      <tbody>
        {r.vlakken.map((v) => {
          const vlak = vlakken.find((x) => x.id === v.id);
          return (
            <tr key={v.id}>
              <td><span className="qs-stip" style={{ background: STATUS_KLEUR[v.status] }} /> {v.status === "verdacht" ? "verdacht" : v.status === "vrijgegeven" ? "vrijgegeven" : "onverdacht"}{vlak?.omschrijving && <small className="opp-reden">{vlak.omschrijving}</small>}</td>
              <td>{v.bron}</td>
              <td className="getal">{nl(v.overlapM2)} m²</td>
              <td>{v.diepte}</td>
              <td><span className="qs-oordeel" style={{ borderColor: OORDEEL_KLEUR[v.oordeel], color: OORDEEL_KLEUR[v.oordeel] }}>{oordeelKort(v.oordeel, "oo")}</span><br /><small className="opp-reden">{v.uitleg}</small></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** De gemeenten op het werkgebied en de stand van hun kaart. */
export function GemeentenLijst({ doc }: { doc: QuickscanDocument }) {
  const o = doc.oo;
  if (!o || o.gemeenten.length === 0) return null;
  return (
    <dl className="qs-kader">
      {o.gemeenten.map((g) => (
        <div key={g.naam}>
          <dt>{g.naam} <small>({nl(g.aandeelPct)} %)</small></dt>
          <dd>
            <span className="qs-regel">{KAART_TEKST[g.kaart]}{g.kaart === "open" && g.url && <> · <a href={g.url} target="_blank" rel="noreferrer">dienst</a></>}</span>
            {g.kaart !== "open" && <span className="qs-regel">{g.toelichting}</span>}
            {g.fout && <span className="qs-regel qs-mislukt">{g.fout}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Eerder onderzoek en de omgeving: bebouwde kom, verharding en panden. */
export function AchtergrondLijst({ doc }: { doc: QuickscanDocument }) {
  const o = doc.oo;
  if (!o) return null;
  const om = o.omgeving;
  return (
    <dl className="qs-kader">
      <div>
        <dt>Eerder onderzoek</dt>
        <dd>
          {o.eerder.length === 0 ? "Geen eerder onderzoek in de open registers." : o.eerder.map((e, i) => (
            <span key={i} className="qs-regel">{e.titel || e.kenmerk || "onderzoek"}{e.jaar && ` (${e.jaar})`}, {e.bron}, {nl(e.dekkingPct)} % van het werkgebied</span>
          ))}
        </dd>
      </div>
      <div>
        <dt>Bebouwde kom</dt>
        <dd>{om.komPct === undefined ? "niet bevraagd" : `${nl(om.komPct)} % van het werkgebied${om.kernen.length ? ` (${om.kernen.join(", ")})` : ""}`}</dd>
      </div>
      <div>
        <dt>Verharding en panden</dt>
        <dd>{om.verhardPct === undefined ? "niet bevraagd" : `${nl(om.verhardPct)} % onder verharding${om.pandPct !== undefined ? `, ${nl(om.pandPct)} % onder panden` : ""}`}</dd>
      </div>
    </dl>
  );
}

export function OoWerkTab({ doc, uitkomst, zet }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst; zet: (d: QuickscanDocument, sleutel?: string | null) => void }) {
  const o = doc.oo!;
  const w = o.werk;
  const zetWerk = (deel: Partial<OoWerk>, veld: string) => zet(kernApi.ooWerk(doc, { ...w, ...deel }), `werk:${veld}`);
  return (
    <>
      <h3>Werk</h3>
      <div className="qs-rij qs-instellingen">
        <label>Werkdiepte <input inputMode="decimal" value={w.diepteCm} onChange={(e) => zetWerk({ diepteCm: getal(e.target.value) }, "diepte")} /> cm onder het maaiveld</label>
        <label><input type="checkbox" checked={w.boring} onChange={(e) => zetWerk({ boring: e.target.checked }, "boring")} /> met een boring</label>
        {w.boring && <label>tot <input inputMode="decimal" value={w.boordiepteCm}onChange={(e) => zetWerk({ boordiepteCm: getal(e.target.value) }, "boordiepte")} /> cm</label>}
        <label><input type="checkbox" checked={w.bestaandeKl} onChange={(e) => zetWerk({ bestaandeKl: e.target.checked }, "kl")} /> in de sleuf van bestaande kabels en leidingen</label>
        <label><input type="checkbox" checked={w.fundering} onChange={(e) => zetWerk({ fundering: e.target.checked }, "fundering")} /> binnen bestaande funderingen</label>
      </div>
      <p className="opp-sub">De werkdiepte is de diepste ontgraving. Een verdachte laag die pas onder de werk- en boordiepte begint, telt niet; een vrijgave die minder diep reikt dan het werk, dekt het diepere deel niet.</p>

      <h3>Kaarten van ontplofbare oorlogsresten</h3>
      {!o.opgehaald
        ? <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>
        : (
          <>
            <OoKaart doc={doc} />
            <DelenTabel uitkomst={uitkomst} />
            <VlakkenTabel doc={doc} uitkomst={uitkomst} />
            <GemeentenLijst doc={doc} />
          </>
        )}
    </>
  );
}

export function OoAchtergrondTab({ doc }: { doc: QuickscanDocument }) {
  if (!doc.oo?.opgehaald) return <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>;
  return (
    <>
      <p className="opp-sub">Deze gegevens bepalen niet of een gebied verdacht is, maar helpen bij de risicoanalyse: eerder onderzoek kan het gebied al hebben vrijgegeven, en in de bebouwde kom en onder verharding is de grond vaak al geroerd.</p>
      <AchtergrondLijst doc={doc} />
    </>
  );
}
