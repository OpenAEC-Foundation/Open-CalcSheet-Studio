/**
 * De tabs van de bodem-quickscan in de quickscan-editor: de ontgraving met de aanwijzingen en
 * de uitkomst (bodemkwaliteit, veiligheidsklasse, asbest, teer, grondwater), en de
 * bodeminformatie (Bodemloket, bodemkwaliteitskaart, bodemkaart, boringen, omgeving).
 */
import { kernApi } from "../kern";
import type { BodemWerk, QuickscanDocument, QuickscanOordeel, QuickscanUitkomst } from "../typen";
import { QuickscanKaart, kaderOm, type KaartLaag } from "./QuickscanKaart";
import { OORDEEL_KLEUR, oordeelKort, nl } from "./quickscanTeksten";

const SCORE_OORDEEL: Record<number, QuickscanOordeel> = { 0: "onbekend", 1: "geen", 2: "aandacht", 3: "onderzoek" };
const SCORE_TEKST: Record<number, string> = { 0: "onbekend", 1: "schoon", 2: "licht", 3: "verdacht" };
const DEKKING_TEKST = { in_bodemloket: "gegevens in het Bodemloket", eigen_website: "gegevens op een eigen website van het bevoegd gezag", geen_gegevens: "geen gegevens in het Bodemloket" } as const;

const getal = (v: string): number | undefined => {
  if (v.trim() === "") return undefined;
  const x = Number(v.replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? x : undefined;
};

/** De kaart met het werkgebied en de aanwijzingen met een omtrek, gekleurd naar score. */
export function BodemKaart({ doc, breedte }: { doc: QuickscanDocument; breedte?: number }) {
  const b = doc.bodem;
  if (!b || doc.werkgebied.omtrek.length === 0) return null;
  const lagen: KaartLaag[] = [
    ...b.aanwijzingen.filter((a) => a.omtrek.length).map((a) => ({ ringen: a.omtrek, kleur: OORDEEL_KLEUR[SCORE_OORDEEL[a.score]], vulling: 0.22, dikte: 1.5 })),
    { ringen: [doc.werkgebied.omtrek], kleur: "#1565c0", vulling: 0.15, dikte: 2.5 },
  ];
  return <QuickscanKaart kader={kaderOm(doc.werkgebied.omtrek, 60, 200)} breedte={breedte} lagen={lagen} titel="Werkgebied (blauw) en de locaties met bodeminformatie naar score: verdacht (oranje), licht (geel), schoon (groen)" />;
}

/** De uitkomst in vijf regels: bodemkwaliteit, veiligheidsklasse, asbest, teer en grondwater. */
export function BodemUitkomst({ uitkomst }: { uitkomst: QuickscanUitkomst }) {
  const r = uitkomst.bodem;
  if (!r) return null;
  return (
    <dl className="qs-kader">
      <div><dt>Verwachte bodemkwaliteit</dt><dd>{r.klasseTekst}</dd></div>
      <div><dt>Veiligheidsklasse (CROW 400)</dt><dd>{r.crow}</dd></div>
      <div><dt>Asbest</dt><dd>{r.asbest}</dd></div>
      <div><dt>Teerhoudend asfalt</dt><dd>{r.teer}</dd></div>
      <div><dt>Grondwater</dt><dd>{r.grondwater}</dd></div>
      <div><dt>Ontgraving</dt><dd>{nl(r.verstoringM2)} m², circa {nl(r.volumeM3)} m³</dd></div>
    </dl>
  );
}

/** De aanwijzingen die tellen, met bron, afstand en score. */
export function AanwijzingenTabel({ doc }: { doc: QuickscanDocument }) {
  const a = doc.bodem?.aanwijzingen ?? [];
  if (a.length === 0) return <p>Geen aanwijzingen voor een verontreiniging in of bij het werkgebied.</p>;
  return (
    <table className="opp-tabel qs-tabel">
      <thead><tr><th>Aanwijzing</th><th>Bron</th><th className="getal">Afstand</th><th>Score</th></tr></thead>
      <tbody>
        {a.map((x) => (
          <tr key={x.id}>
            <td>{x.soort}<small className="opp-reden">{x.tekst}{x.code && ` · ${x.code}`}</small></td>
            <td>{x.bron}</td>
            <td className="getal">{x.afstandM > 0 ? `${nl(x.afstandM)} m` : "in het werkgebied"}</td>
            <td><span className="qs-oordeel" style={{ borderColor: OORDEEL_KLEUR[SCORE_OORDEEL[x.score]], color: OORDEEL_KLEUR[SCORE_OORDEEL[x.score]] }}>{SCORE_TEKST[x.score]}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** De bodeminformatie: Bodemloket, kwaliteitskaart en beleid, bodemkaart, grondwater, boringen en omgeving. */
export function BodemInformatie({ doc }: { doc: QuickscanDocument }) {
  const b = doc.bodem;
  if (!b) return null;
  const o = b.omgeving;
  return (
    <dl className="qs-kader">
      <div>
        <dt>Bodemloket</dt>
        <dd>{b.bodemloket ? <>{b.bodemloket.bevoegdGezag || "bevoegd gezag onbekend"}: {DEKKING_TEKST[b.bodemloket.dekking]}{b.bodemloket.website && <> · <a href={b.bodemloket.website} target="_blank" rel="noreferrer">website</a></>}</> : "niet bevraagd"}{b.provinciaal && <span className="qs-regel">Provinciale bodemlagen van Noord-Brabant gevonden.</span>}</dd>
      </div>
      <div>
        <dt>Bodemkwaliteitskaart</dt>
        <dd>{b.kwaliteitskaart ? `ontgravingskaart bovengrond: ${b.kwaliteitskaart.klasse.toLowerCase()}${b.kwaliteitskaart.gemeente ? ` (${b.kwaliteitskaart.gemeente})` : ""}` : "geen digitale kaart op deze plek"}{b.beleid && (b.beleid.bodembeleid || b.beleid.pfas) && <span className="qs-regel">Beleid {b.beleid.gemeente}: {[b.beleid.bodembeleid, b.beleid.pfas && `PFAS: ${b.beleid.pfas}`].filter(Boolean).join("; ")}</span>}</dd>
      </div>
      <div>
        <dt>Bodemkaart</dt>
        <dd>{b.bodemkaart ? `${b.bodemkaart.grondsoort} (${b.bodemkaart.naam})${b.bodemkaart.afstandM > 0 ? `, op ${nl(b.bodemkaart.afstandM)} m` : ""}` : "niet beschikbaar"}</dd>
      </div>
      <div>
        <dt>Grondwater (GHG)</dt>
        <dd>{b.grondwater ? `${nl(b.grondwater.ghgCm)} cm onder het maaiveld${b.grondwater.afstandM > 0 ? `, model op ${nl(b.grondwater.afstandM)} m` : ""}` : "niet beschikbaar"}</dd>
      </div>
      <div>
        <dt>Geotechnische boringen</dt>
        <dd>
          {b.boringen.length === 0 ? "Geen boringen in de BRO binnen 300 m." : b.boringen.map((x) => {
            const opgebracht = x.lagen.filter((l) => l.antropogeen || l.bijmenging.length);
            return (
              <span key={x.id} className="qs-regel">
                {x.id}, {nl(x.afstandM)} m{x.datum && ` (${x.datum})`}: {opgebracht.length ? opgebracht.map((l) => `${nl(l.vanM, 1)}-${nl(l.totM, 1)} m ${l.grond}${l.bijmenging.length ? ` met ${l.bijmenging.join(", ")}` : " opgebracht"}`).join("; ") : "geen opgebrachte lagen"}
                {x.grondwaterM !== undefined && `; grondwater ${nl(x.grondwaterM, 2)} m`}
              </span>
            );
          })}
        </dd>
      </div>
      <div>
        <dt>Omgeving</dt>
        <dd>
          <span className="qs-regel">{o.panden ? `${o.panden} panden binnen 50 m, mediaan bouwjaar ${o.mediaanBouwjaar ?? "onbekend"}` : "geen panden met bouwjaar binnen 50 m"}{o.pandenAsbestperiode ? `; ${o.pandenAsbestperiode} uit 1945-1993 binnen 10 m` : ""}</span>
          <span className="qs-regel">{o.geslotenVerhardingM2 > 0 ? `${nl(o.geslotenVerhardingM2)} m² gesloten verharding in het werkgebied` : "geen gesloten verharding in het werkgebied"}</span>
          {o.spoorM !== undefined && <span className="qs-regel">spoor op {nl(o.spoorM)} m</span>}
          {o.drukkeWegM !== undefined && <span className="qs-regel">drukke weg op {nl(o.drukkeWegM)} m</span>}
        </dd>
      </div>
    </dl>
  );
}

export function BodemWerkTab({ doc, uitkomst, zet }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst; zet: (d: QuickscanDocument, sleutel?: string | null) => void }) {
  const b = doc.bodem!;
  const w = b.werk;
  const r = uitkomst.bodem;
  const zetWerk = (deel: Partial<BodemWerk>, veld: string) => {
    const nieuw = { ...w, ...deel };
    if (nieuw.oppervlakteM2 === undefined) delete nieuw.oppervlakteM2;
    zet(kernApi.bodemWerk(doc, nieuw), `werk:${veld}`);
  };
  return (
    <>
      <h3>Ontgraving</h3>
      <div className="qs-rij qs-instellingen">
        <label>Oppervlakte <input inputMode="decimal" value={w.oppervlakteM2 ?? ""} placeholder={r ? nl(r.werkgebiedM2) : ""} onChange={(e) => zetWerk({ oppervlakteM2: getal(e.target.value) }, "opp")} /> m²</label>
        <label>Diepte <input inputMode="decimal" value={w.diepteCm} onChange={(e) => zetWerk({ diepteCm: getal(e.target.value) ?? 0 }, "diepte")} /> cm onder het maaiveld</label>
        <label>
          De grond{" "}
          <select value={w.afvoeren ? "af" : "terug"} onChange={(e) => zetWerk({ afvoeren: e.target.value === "af" }, "afvoeren")}>
            <option value="af">wordt afgevoerd</option>
            <option value="terug">gaat terug in de ontgraving</option>
          </select>
        </label>
      </div>
      <p className="opp-sub">Zonder oppervlakte telt het hele werkgebied{r ? ` (${nl(r.werkgebiedM2)} m²)` : ""}. Het volume bepaalt of de rijksregels voor graven gelden (boven 25 m³).</p>

      {!b.opgehaald
        ? <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>
        : (
          <>
            <h3>Uitkomst</h3>
            <BodemUitkomst uitkomst={uitkomst} />
            <h3>Aanwijzingen</h3>
            <BodemKaart doc={doc} />
            <AanwijzingenTabel doc={doc} />
            <p className="opp-sub">Een aanwijzing telt binnen 5 m van het werkgebied (een publiekrechtelijke beperking binnen 10 m, een boring binnen 50 m); een verdachte locatie op 5 tot 25 m telt als licht. De hoogste score bepaalt de verwachting: {[1, 2, 3].map((s) => `${SCORE_TEKST[s]} (${oordeelKort(SCORE_OORDEEL[s], "bodem")})`).join(", ")}.</p>
          </>
        )}
    </>
  );
}

export function BodemInformatieTab({ doc }: { doc: QuickscanDocument }) {
  if (!doc.bodem?.opgehaald) return <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>;
  return (
    <>
      <p className="opp-sub">Deze gegevens geven de achtergrond: of er voor het gebied bodeminformatie is, welke grond er zit, hoe hoog het grondwater staat en wat boringen in de buurt laten zien.</p>
      <BodemInformatie doc={doc} />
    </>
  );
}
