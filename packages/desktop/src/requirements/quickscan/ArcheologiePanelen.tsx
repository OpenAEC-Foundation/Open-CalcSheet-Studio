/**
 * De tabs van de archeologische toets in de quickscan-editor: de bodemverstoring en de
 * archeologische zones met hun regels, en de gegevens van het Rijk. De grenzen komen
 * machinaal uit de regeltekst; een eigen, nagelezen regel per zone gaat voor.
 */
import type { ReactNode } from "react";
import { kernApi } from "../kern";
import type { ArcheoZone, EigenRegel, QuickscanDocument, QuickscanUitkomst, Verstoring, ZoneUitkomst } from "../typen";
import { QuickscanKaart, kaderOm, type KaartLaag } from "./QuickscanKaart";
import { OORDEEL_KLEUR, nl } from "./quickscanTeksten";

const UITKOMST_TEKST: Record<ZoneUitkomst["uitkomst"], string> = {
  monument: "rijksmonument",
  onderzoek: "onderzoek nodig",
  nalezen: "regels nalezen",
  vrijgesteld: "vrijgesteld",
};

const getal = (v: string): number | undefined => {
  if (v.trim() === "") return undefined;
  const x = Number(v.replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? x : undefined;
};

export function ZoneOordeel({ z }: { z: ZoneUitkomst }) {
  return <span className="qs-oordeel" style={{ borderColor: OORDEEL_KLEUR[z.oordeel], color: OORDEEL_KLEUR[z.oordeel] }}>{UITKOMST_TEKST[z.uitkomst]}</span>;
}

/** De kaart met het werkgebied, de archeologische zones, de AMK-terreinen en de rijksmonumenten. */
export function Zonekaart({ doc, uitkomst, breedte }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst; breedte?: number }) {
  const a = doc.archeologie;
  if (!a || doc.werkgebied.omtrek.length === 0) return null;
  const oordeel = new Map(uitkomst.archeologie?.zones.map((z) => [z.id, z.oordeel]) ?? []);
  const lagen: KaartLaag[] = [
    ...a.zones.map((z) => ({ ringen: z.omtrek, kleur: OORDEEL_KLEUR[oordeel.get(z.id) ?? "onbekend"], vulling: 0.22, dikte: 1.5 })),
    ...a.terreinen.map((t) => ({ ringen: t.omtrek, kleur: "#6a1b9a", vulling: 0.12, dikte: 1.5, streep: true })),
    ...a.monumenten.map((m) => ({ ringen: m.omtrek, kleur: "#b71c1c", vulling: 0.25, dikte: 2 })),
    { ringen: [doc.werkgebied.omtrek], kleur: "#1565c0", vulling: 0.15, dikte: 2.5 },
  ];
  return (
    <QuickscanKaart
      kader={kaderOm(doc.werkgebied.omtrek, 90, 320)}
      breedte={breedte}
      lagen={lagen}
      labels={a.terreinen.slice(0, 3).map((t) => ({ punt: t.omtrek[0]?.[0] ?? doc.werkgebied.omtrek[0], tekst: `AMK ${t.nummer}`, kleur: "#6a1b9a" }))}
      titel="Werkgebied (blauw), archeologische zones naar uitkomst, AMK-terreinen (paars gestreept) en rijksmonumenten (rood)"
    />
  );
}

/** De zones met hun grens en uitkomst, voor de editor en het rapport. */
export function ZoneTabel({ doc, uitkomst, kolomRegel }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst; kolomRegel?: (z: ArcheoZone) => ReactNode }) {
  const r = uitkomst.archeologie;
  const zones = doc.archeologie?.zones ?? [];
  if (!r || r.zones.length === 0) return null;
  return (
    <table className="opp-tabel qs-tabel">
      <thead><tr><th>Zone</th><th>Plan</th><th className="getal">In de zone</th><th>Grens uit de regels</th><th>Uitkomst</th></tr></thead>
      <tbody>
        {r.zones.map((z) => {
          const zone = zones.find((x) => x.id === z.id);
          return (
            <tr key={z.id}>
              <td>{z.naam}{zone?.regel?.titel && <small className="opp-reden">{zone.regel.titel}</small>}</td>
              <td>{z.plan}{zone?.planStatus && <small className="opp-reden">{zone.planStatus}</small>}</td>
              <td className="getal">{nl(z.oppM2)} m²<small>{nl(z.diepteCm)} cm diep</small></td>
              <td>{z.grens}{z.eigenRegel && <small className="opp-reden">zelf nagelezen</small>}{zone && kolomRegel?.(zone)}</td>
              <td><ZoneOordeel z={z} /><br /><small className="opp-reden">{z.uitleg}</small></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function EigenRegelVelden({ zone, zetRegel }: { zone: ArcheoZone; zetRegel: (r: EigenRegel | null, veld: string) => void }) {
  const e = zone.eigen;
  const basis: EigenRegel = e ?? { ...(zone.regel?.oppM2 !== undefined ? { oppM2: zone.regel.oppM2 } : {}), oppInclusief: zone.regel?.oppInclusief ?? false, ...(zone.regel?.diepteCm !== undefined ? { diepteCm: zone.regel.diepteCm } : {}), logica: "en", altijd: false, toelichting: "" };
  if (!e) {
    return <p className="qs-eigenregel"><button className="qs-klein" onClick={() => zetRegel(basis, "nieuw")}>Zelf nagelezen: grenzen vastleggen</button></p>;
  }
  const zet = (w: Partial<EigenRegel>, veld: string) => {
    const nieuw = { ...e, ...w };
    if (nieuw.oppM2 === undefined) delete nieuw.oppM2;
    if (nieuw.diepteCm === undefined) delete nieuw.diepteCm;
    zetRegel(nieuw, veld);
  };
  return (
    <div className="qs-eigenregel aan">
      <strong>Eigen regel</strong>
      <label><input type="checkbox" checked={e.altijd} onChange={(ev) => zet({ altijd: ev.target.checked }, "altijd")} /> elke bodemingreep vraagt onderzoek</label>
      {!e.altijd && (
        <>
          <label>
            oppervlakte{" "}
            <select value={e.oppInclusief ? "vanaf" : "boven"} onChange={(ev) => zet({ oppInclusief: ev.target.value === "vanaf" }, "inclusief")}>
              <option value="boven">groter dan</option>
              <option value="vanaf">vanaf</option>
            </select>{" "}
            <input inputMode="decimal" value={e.oppM2 ?? ""} placeholder="geen" onChange={(ev) => zet({ oppM2: getal(ev.target.value) }, "opp")} /> m²
          </label>
          <select value={e.logica} onChange={(ev) => zet({ logica: ev.target.value as EigenRegel["logica"] }, "logica")} title="Beide grenzen overschreden, of een van beide">
            <option value="en">en</option>
            <option value="of">of</option>
          </select>
          <label>dieper dan <input inputMode="decimal" value={e.diepteCm ?? ""} placeholder="geen" onChange={(ev) => zet({ diepteCm: getal(ev.target.value) }, "diepte")} /> cm</label>
        </>
      )}
      <input className="qs-eigen-toelichting" value={e.toelichting} placeholder="waar het staat, bijvoorbeeld artikel 27.2 en 27.5" onChange={(ev) => zet({ toelichting: ev.target.value }, "toelichting")} />
      <button className="qs-klein" onClick={() => zetRegel(null, "weg")}>Terug naar de machinale lezing</button>
    </div>
  );
}

export function VerstoringTab({ doc, uitkomst, zet }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst; zet: (d: QuickscanDocument, sleutel?: string | null) => void }) {
  const a = doc.archeologie!;
  const r = uitkomst.archeologie;
  const v = a.verstoring;
  const zetVerstoring = (w: Partial<Verstoring>, veld: string) => {
    const nieuw = { ...v, ...w };
    if (nieuw.oppervlakteM2 === undefined) delete nieuw.oppervlakteM2;
    if (nieuw.heien === undefined) delete nieuw.heien;
    zet({ ...doc, archeologie: { ...a, verstoring: nieuw } }, `verstoring:${veld}`);
  };
  return (
    <>
      <h3>Bodemverstoring</h3>
      <div className="qs-rij qs-instellingen">
        <label>
          Oppervlakte <input inputMode="decimal" value={v.oppervlakteM2 ?? ""} placeholder={r ? nl(r.werkgebiedM2) : ""} onChange={(e) => zetVerstoring({ oppervlakteM2: getal(e.target.value) }, "opp")} /> m²
        </label>
        <label>Diepte <input inputMode="decimal" value={v.diepteCm} onChange={(e) => zetVerstoring({ diepteCm: getal(e.target.value) ?? 0 }, "diepte")} /> cm onder het maaiveld</label>
        <label>
          Heiwerk{" "}
          <select value={v.heien === undefined ? "" : v.heien ? "ja" : "nee"} onChange={(e) => zetVerstoring({ heien: e.target.value === "" ? undefined : e.target.value === "ja" }, "heien")}>
            <option value="">onbekend</option>
            <option value="ja">ja</option>
            <option value="nee">nee</option>
          </select>
        </label>
        <label className="qs-breed">Toelichting <input value={v.omschrijving} placeholder="bijvoorbeeld fundering op staal, kelder of bouwput" onChange={(e) => zetVerstoring({ omschrijving: e.target.value }, "omschrijving")} /></label>
      </div>
      <p className="opp-sub">
        Zonder oppervlakte telt het hele werkgebied{r ? ` (${nl(r.werkgebiedM2)} m²)` : ""}. De diepte is de onderkant van de fundering, de kelder of de bouwput, de diepste van de drie.
      </p>

      <h3>Archeologische zones in het bestemmingsplan</h3>
      {!a.zonesOpgehaald
        ? <p className="opp-melding">{a.zones.length ? "Het werkgebied is gewijzigd. Kies " : "Nog niet opgehaald. Kies "}<strong>Gegevens ophalen</strong>.</p>
        : a.zones.length === 0
          ? <p>Geen archeologische zone op het werkgebied{a.plannen.length ? ` in ${a.plannen.join(", ")}` : ""}.</p>
          : (
            <>
              <Zonekaart doc={doc} uitkomst={uitkomst} />
              <ZoneTabel
                doc={doc}
                uitkomst={uitkomst}
                kolomRegel={(zone) => (
                  <>
                    {zone.regelUrl && <small className="opp-reden"><a href={zone.regelUrl} target="_blank" rel="noreferrer">artikel openen</a>{zone.regel && !zone.regel.zeker && !zone.eigen ? " · machinaal gelezen, onzeker" : ""}</small>}
                    {zone.regelFout && <small className="opp-reden qs-mislukt">{zone.regelFout}</small>}
                    {zone.regel && zone.regel.citaten.length > 0 && (
                      <details className="qs-citaten">
                        <summary>gevonden in de regels</summary>
                        {zone.regel.citaten.map((c, i) => <blockquote key={i}>{c}</blockquote>)}
                        {zone.regel.opmerking && <p className="opp-reden">{zone.regel.opmerking}</p>}
                      </details>
                    )}
                    <EigenRegelVelden zone={zone} zetRegel={(regel, veld) => zet(kernApi.archeologieEigenRegel(doc, zone.id, regel), `eigenregel:${zone.id}:${veld}`)} />
                  </>
                )}
              />
              {a.plannen.length > 0 && <p className="opp-sub">Plannen op het werkgebied: {a.plannen.join(", ")}.</p>}
            </>
          )}
    </>
  );
}

export function RijkLijst({ doc }: { doc: QuickscanDocument }) {
  const a = doc.archeologie!;
  return (
    <dl className="qs-kader">
      <div>
        <dt>Archeologische rijksmonumenten</dt>
        <dd>{a.monumenten.length === 0 ? "Het werkgebied raakt geen archeologisch rijksmonument." : a.monumenten.map((m) => (m.url ? <a key={m.nummer} href={m.url} target="_blank" rel="noreferrer">monument {m.nummer} </a> : `monument ${m.nummer} `))}</dd>
      </div>
      <div>
        <dt>Archeologische Monumentenkaart (AMK)</dt>
        <dd>
          {a.terreinen.length === 0 ? "Geen AMK-terrein binnen 25 m." : a.terreinen.map((t) => (
            <span key={t.nummer} className="qs-regel">terrein {t.nummer}{t.naam && ` (${t.naam.toLowerCase()})`}: {t.waarde}{t.omschrijving && `, ${t.omschrijving}`}{t.afstandM > 0 ? `, op ${nl(t.afstandM)} m` : ", het werkgebied ligt erin"}</span>
          ))}
        </dd>
      </div>
      <div>
        <dt>Eerder archeologisch onderzoek</dt>
        <dd>
          {a.onderzoeken.length === 0 ? "Geen onderzoeksmeldingen binnen 100 m." : a.onderzoeken.slice(0, 12).map((o) => (
            <span key={o.nummer} className="qs-regel">{o.soort || "onderzoek"}{o.jaar && ` (${o.jaar})`}, melding {o.nummer}, {o.afstandM > 0 ? `op ${nl(o.afstandM)} m` : "op het werkgebied"}</span>
          ))}
          {a.onderzoeken.length > 12 && <span className="qs-regel">en nog {a.onderzoeken.length - 12}</span>}
        </dd>
      </div>
      <div>
        <dt>Indicatieve verwachtingskaart</dt>
        <dd>{a.verwachting || "niet beschikbaar"}</dd>
      </div>
      <div>
        <dt>Beleid van de gemeente</dt>
        <dd>
          {!a.beleid ? "Geen gegevens in de wegwijzer." : (
            <>
              {a.beleid.gemeente && <span className="qs-regel">Gemeente {a.beleid.gemeente}</span>}
              {a.beleid.beleidUrl && <span className="qs-regel">beleid: <a href={a.beleid.beleidUrl} target="_blank" rel="noreferrer">{a.beleid.beleidUrl}</a></span>}
              {a.beleid.kaartUrl && <span className="qs-regel">kaart: <a href={a.beleid.kaartUrl} target="_blank" rel="noreferrer">{a.beleid.kaartUrl}</a></span>}
              {a.beleid.kaarten.map((k) => <span key={k} className="qs-regel">{k}</span>)}
              {a.beleid.opmerking && <span className="qs-regel">{a.beleid.opmerking}</span>}
            </>
          )}
        </dd>
      </div>
    </dl>
  );
}

export function RijkTab({ doc }: { doc: QuickscanDocument }) {
  const a = doc.archeologie!;
  if (!doc.opgehaald) return <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>;
  return (
    <>
      <p className="opp-sub">Deze gegevens bepalen niet of onderzoek verplicht is, maar wel hoe groot de kans op archeologische resten is en wat het advies wordt.</p>
      <RijkLijst doc={doc} />
      {a.terreinen.length + a.monumenten.length === 0 && a.zones.length === 0 && <p className="opp-sub">Er ligt niets van het Rijk op of direct bij het werkgebied.</p>}
    </>
  );
}
