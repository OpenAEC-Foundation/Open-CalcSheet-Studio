/**
 * De editor van een Bbl-toets op ruimten.
 *
 * Per ruimte uit de oppervlakteberekening vult u in wat het Bbl extra vraagt: of het een
 * verblijfsruimte is en bij welk verblijfsgebied hij hoort, het sanitair, het kooktoestel,
 * de breedte, het lage deel, het equivalent daglichtoppervlak (rechtstreeks of uit ramen),
 * de luchtverversing en de doorgang. De Rust-kern toetst dat met het normpakket
 * `bbl-ruimten`; wat ontbreekt, is "niet te bepalen", nooit "voldoet".
 *
 * Een toets kan uit het IFC-model gegenereerd zijn (requirements/genereren): dan staat boven
 * de tabel uit welk model hij komt en of dat model sindsdien veranderd is, en springt u per
 * ruimte naar het model en terug.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { isOppervlakteBlad } from "../../store/oppervlakteBlad";
import { SANITAIR, bblRuimte, zetBblRuimte } from "../../store/bblBlad";
import { kernApi, useKern } from "../kern";
import type { BblDocument, BblRuimte, BblToets, Deeloordeel, PlanStatus, Raam, Ruimte, Sanitair } from "../typen";
import { PLANSTATUS_TEKST } from "../plan/PlanEditor";
import { CATEGORIE_TEKST } from "../oppervlakte/Oppervlaktetekening";
import { OordeelLabel, useToetsOppervlakte } from "../pve/PveEditor";
import { usePve3d } from "../pve/pve3d";
import { useNormpakket } from "../normen/normenBibliotheek";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import { useModuleLintVoor } from "../../store/moduleLint";
import { usePrintStore } from "../../store/printStore";
import { useIfcGeheugen, zorgVoorIfc } from "../model/ifcGeheugen";
import { aantalVerschillen, modelstand, modelversie, verschilMetModel, type Modelverschil } from "../genereren/bblUitModel";
import { genereerBblBlad } from "../templates/inApp";
import "../oppervlakte/OppervlakteEditor.css";
import "../pve/PveEditor.css";
import "./BblEditor.css";

export const SANITAIR_TEKST: Record<Sanitair, string> = {
  auto: "uit de naam",
  geen: "geen",
  toilet: "toilet",
  badruimte: "badruimte",
  toilet_en_bad: "toilet en bad",
};

/** De onderdelen van de toets zoals de kern ze noemt, met een leesbare naam. */
export const BBL_DEEL_TEKST: Record<string, string> = {
  oppervlakte: "Oppervlakte",
  breedte: "Breedte",
  hoogte: "Vrije hoogte",
  daglicht: "Daglicht",
  luchtverversing: "Luchtverversing",
  doorgang: "Doorgang",
  "aandeel verblijfsgebied": "Aandeel verblijfsgebied",
  verblijfsgebied: "Verblijfsgebied",
  "grote verblijfsruimte": "Grote verblijfsruimte",
  gebruiksfunctie: "Gebruiksfunctie",
};

export const deelNaam = (d: Deeloordeel) => BBL_DEEL_TEKST[d.soort] ?? d.soort;

/** De oppervlakteberekening en het normpakket waarmee een Bbl-document wordt getoetst. */
export function useBblBronnen(doc: BblDocument | undefined) {
  const oppervlakte = useToetsOppervlakte(doc);
  const pakket = useNormpakket("bbl-ruimten");
  return { oppervlakte, pakket };
}

/** De Bbl-toets van een document; null zolang de kern laadt. */
export function useBblToets(doc: BblDocument | undefined): BblToets | null {
  const klaar = useKern((s) => s.klaar);
  const { oppervlakte, pakket } = useBblBronnen(doc);
  return useMemo(() => {
    if (!klaar || !doc) return null;
    try {
      return kernApi.bblToets(doc, oppervlakte ?? null, pakket ?? null);
    } catch (err) {
      console.error("Bbl-toets mislukt:", err);
      return null;
    }
  }, [klaar, doc, oppervlakte, pakket]);
}

const getalOfNull = (s: string): number | null => {
  if (s.trim() === "") return null;
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

const fmt = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toLocaleString("nl-NL", { maximumFractionDigits: d }));

/** Ja, nee of de afleiding van de kern; `afgeleid` toont wat "auto" nu oplevert. */
function JaNee({ waarde, afgeleid, onChange, titel }: { waarde: boolean | null | undefined; afgeleid: boolean; onChange: (w: boolean | null) => void; titel: string }) {
  return (
    <select title={titel} value={waarde === true ? "ja" : waarde === false ? "nee" : ""} onChange={(e) => onChange(e.target.value === "ja" ? true : e.target.value === "nee" ? false : null)}>
      <option value="">auto ({afgeleid ? "ja" : "nee"})</option>
      <option value="ja">ja</option>
      <option value="nee">nee</option>
    </select>
  );
}

function Getal({ waarde, stap = "0.01", onChange, titel, breed }: { waarde: number | null | undefined; stap?: string; onChange: (n: number | null) => void; titel?: string; breed?: boolean }) {
  return <input className={breed ? "bbl-getal breed" : "bbl-getal"} type="number" min="0" step={stap} title={titel} value={waarde ?? ""} onChange={(e) => onChange(getalOfNull(e.target.value))} />;
}

/** De ramen van een ruimte: glasoppervlak × C_b × C_u (NEN 2057). */
function Ramen({ ramen, onChange }: { ramen: Raam[]; onChange: (r: Raam[]) => void }) {
  const zet = (i: number, w: Partial<Raam>) => onChange(ramen.map((r, j) => (j === i ? { ...r, ...w } : r)));
  const ae = (r: Raam) => (r.cb == null || r.cu == null ? null : Math.max(0, r.glasM2) * r.cb * r.cu);
  return (
    <div className="bbl-ramen">
      <table className="pve-kwaliteit">
        <thead><tr><th>Raam</th><th>Glas boven 0,6 m (m²)</th><th>C_b</th><th>C_u</th><th>A_e (m²)</th><th /></tr></thead>
        <tbody>
          {ramen.map((r, i) => (
            <tr key={i}>
              <td><input value={r.naam} placeholder="bijvoorbeeld voorgevel" onChange={(e) => zet(i, { naam: e.target.value })} /></td>
              <td><Getal waarde={r.glasM2} onChange={(n) => zet(i, { glasM2: n ?? 0 })} /></td>
              <td><Getal waarde={r.cb} onChange={(n) => zet(i, { cb: n })} titel="Belemmeringsfactor volgens NEN 2057" /></td>
              <td><Getal waarde={r.cu} onChange={(n) => zet(i, { cu: n })} titel="Reductiefactor voor een overstek of balkon; 1 als er niets boven zit" /></td>
              <td className="getal">{fmt(ae(r))}</td>
              <td><button className="oa-icon-button oa-icon-button--small" title="Raam verwijderen" onClick={() => onChange(ramen.filter((_, j) => j !== i))}>×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="pve-klein" onClick={() => onChange([...ramen, { naam: "", glasM2: 0, cb: 1, cu: 1 }])}>Raam toevoegen</button>
      <span className="opp-sub"> De factoren bepaalt u zelf volgens NEN 2057; een raam zonder factor maakt het daglicht onbekend.</span>
    </div>
  );
}

/** Een tabel met de delen van een oordeel. */
export function DelenTabel({ delen }: { delen: Deeloordeel[] }) {
  return (
    <table className="opp-tabel">
      <thead><tr><th>Eis</th><th>Gevraagd</th><th>Ontwerp</th><th>Oordeel</th><th>Toelichting</th></tr></thead>
      <tbody>
        {delen.map((d, i) => (
          <tr key={`${d.soort}-${i}`}>
            <td>{deelNaam(d)}</td>
            <td>{d.gevraagd}</td>
            <td>{d.gevonden}</td>
            <td><OordeelLabel o={d.oordeel} /></td>
            <td className="opp-reden">{d.toelichting}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Wanneer de toets is gegenereerd, kort. */
export const datumKort = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("nl-NL", { dateStyle: "short", timeStyle: "short" });
};

const opsomming = (namen: string[]) => (namen.length > 4 ? `${namen.slice(0, 4).join(", ")} en ${namen.length - 4} meer` : namen.join(", "));

/** Wat er aan de ruimten van het model veranderd is, in één zin. */
function verschilTekst(v: Modelverschil): string {
  if (aantalVerschillen(v) === 0) return "De ruimten zijn gelijk gebleven; ramen of andere bouwdelen kunnen veranderd zijn.";
  const delen = [
    v.nieuw.length && `${v.nieuw.length} nieuw (${opsomming(v.nieuw)})`,
    v.gewijzigd.length && `${v.gewijzigd.length} gewijzigd (${opsomming(v.gewijzigd)})`,
    v.vervallen.length && `${v.vervallen.length} vervallen (${opsomming(v.vervallen)})`,
  ].filter(Boolean);
  return `Ruimten: ${delen.join(", ")}.`;
}

type Tab = "ruimten" | "toetsing";

export default function BblEditor({ ex }: { ex: Exemplaar }) {
  const klaar = useKern((s) => s.klaar);
  const zetBbl = useProjectStore((s) => s.zetBbl);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const doc = ex.bbl;
  const toets = useBblToets(doc);
  const { oppervlakte, pakket } = useBblBronnen(doc);
  const [tab, setTab] = useState<Tab>("ruimten");
  const [fout, setFout] = useState("");
  const [ramenOpen, setRamenOpen] = useState<string | null>(null);
  const oppervlaktebladen = useMemo(() => exemplaren.filter((e) => isOppervlakteBlad(e)).map((e) => ({ id: e.id, naam: e.naam })), [exemplaren]);

  // De koppeling met het model: uit welk bestand de toets komt en of dat nog het bestand van nu is.
  const ifcBestand = useProjectStore((s) => s.bouwmodel.ifc);
  const ifc = useIfcGeheugen();
  const gekozenIn3d = usePve3d((s) => (s.blad === ex.id ? s.ruimte : null));
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState("");
  const versieNu = useMemo(() => (ifcBestand ? modelversie(ifcBestand) : null), [ifcBestand]);
  const stand = modelstand(doc?.model, versieNu);
  useEffect(() => {
    if (stand === "gewijzigd") void zorgVoorIfc();
  }, [stand, versieNu]);
  const verschil = useMemo(
    () => (stand === "gewijzigd" && doc?.model && !ifc.bezig && !ifc.fout && ifc.ruimten.length > 0 ? verschilMetModel(doc.model, ifc.ruimten) : null),
    [stand, doc?.model, ifc.bezig, ifc.fout, ifc.ruimten],
  );
  // Terug uit het model: de ruimte die daar gekozen is, staat hier in beeld.
  useEffect(() => {
    if (gekozenIn3d && tab === "ruimten") document.querySelector(".bbl-tabel tr.bbl-gekozen")?.scrollIntoView({ block: "center" });
  }, [gekozenIn3d, tab]);

  const acties = useRef<{ in3d?: () => void; genereer?: () => void }>({});
  useModuleLintVoor(ex.id, "Bbl-toets", [
    {
      label: "Toets",
      knoppen: [
        { id: "ruimten", label: "Gegevens per ruimte", icoon: "data.table", actief: tab === "ruimten", doe: () => setTab("ruimten") },
        { id: "toetsing", label: "Toetsing", icoon: "report.validate", actief: tab === "toetsing", doe: () => setTab("toetsing") },
        { id: "3d", label: "In 3D bekijken", icoon: "view.orbit", sprite: "standard", titel: "De ruimten in het IFC-model, gekleurd naar hun oordeel", uitgeschakeld: !toets?.perRuimte.some((r) => r.globalId), doe: () => acties.current.in3d?.() },
      ],
    },
    {
      label: "Model",
      knoppen: [{
        id: "genereer", label: doc?.model ? "Opnieuw genereren" : "Genereren uit model", icoon: "ifc.import",
        titel: "De ruimten, de breedtes en de ramen uit het IFC-model van het project overnemen; wat u zelf invulde, blijft staan",
        uitgeschakeld: bezig || !ifcBestand, doe: () => acties.current.genereer?.(),
      }],
    },
    { label: "Uitvoer", knoppen: [{ id: "voorbeeld", label: "Afdrukvoorbeeld", icoon: "view.report-preview", sprite: "standard", doe: () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen") }] },
  ]);

  if (!doc) return <div className="opp-editor"><p>Dit blad bevat geen Bbl-toets.</p></div>;
  if (!klaar || !toets) return <div className="opp-editor"><p>De rekenkern wordt geladen…</p></div>;

  const zet = (d: BblDocument, sleutel: string | null = null) => {
    setFout("");
    zetBbl(ex.id, d, sleutel);
  };
  const werkBij = (ruimte: string, w: Partial<BblRuimte>, sleutel?: string) => zet(zetBblRuimte(doc, ruimte, w), sleutel ? `bbl:${ruimte}:${sleutel}` : null);
  const zetStatus = (status: PlanStatus) => {
    try {
      // De kern kent de herkomst uit het model niet: die gaat hier weer mee.
      zet({ ...kernApi.bblZetStatus(doc, status, oppervlakte ?? null, pakket ?? null), ...(doc.model ? { model: doc.model } : {}) });
    } catch (err) {
      setFout((err as Error).message);
    }
  };
  const toonInModel = (globalId: string | null) => {
    usePve3d.getState().zet({ blad: ex.id, ruimte: globalId, bouwlaag: null });
    useProjectStore.getState().selecteer(BOUWMODEL_ID);
  };
  const genereer = async () => {
    setBezig(true);
    setFout("");
    setMelding("");
    try {
      const n = await genereerBblBlad(ex.id);
      setMelding(`${n} ${n === 1 ? "ruimte" : "ruimten"} uit het model verwerkt; wat u zelf invulde, is bewaard.`);
    } catch (err) {
      setFout((err as Error).message);
    } finally {
      setBezig(false);
    }
  };
  acties.current = { in3d: () => toonInModel(null), genereer: () => void genereer() };
  const bron = doc.model;
  const uitModel = bron?.afgeleid ?? {};

  const ruimten: Ruimte[] = (oppervlakte?.ruimten ?? []).filter((r) => !r.vervallen);
  const perRuimte = new Map(toets.ruimten.map((t) => [t.ruimte, t]));
  const gebieden = [...new Set(doc.ruimten.map((r) => r.verblijfsgebied.trim()).filter(Boolean))];
  const t = toets.telling;

  return (
    <div className="opp-editor pve-editor bbl-editor">
      <header className="opp-kop">
        <div>
          <h2>{ex.naam}</h2>
          <p className="opp-sub">
            {toets.ontwerp
              ? `${ruimten.length} ${ruimten.length === 1 ? "ruimte" : "ruimten"}: ${t.voldoet} ${t.voldoet === 1 ? "voldoet" : "voldoen"}, ${t.voldoetNiet} ${t.voldoetNiet === 1 ? "voldoet" : "voldoen"} niet, ${t.nietTeBepalen} niet te bepalen`
              : "nog geen ruimten om aan te toetsen"}
            {" · "}{toets.bron}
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
        </div>
      </header>
      <div className={`bbl-model ${stand}`} role="status">
        <div>
          {stand === "los" && (ifcBestand
            ? <>Deze toets is niet uit het model gegenereerd. Het project heeft het model <strong>{ifcBestand.bestandsnaam}</strong>: neem de ruimten, de breedtes en de ramen eruit over.</>
            : <>Deze toets is niet uit een model gegenereerd. Koppel een IFC-model in het scherm Model; dan vult de toets zich uit de ruimten van dat model.</>)}
          {bron && stand === "actueel" && <>Gegenereerd uit <strong>{bron.bestandsnaam}</strong> op {datumKort(bron.op)} · {Object.keys(bron.ruimten).length} ruimten uit het model · het model is sindsdien niet gewijzigd.</>}
          {bron && stand === "gewijzigd" && (
            <>
              <strong>Het model is gewijzigd sinds het genereren</strong> ({bron.bestandsnaam}, {datumKort(bron.op)}
              {ifcBestand && ifcBestand.bestandsnaam !== bron.bestandsnaam && <>; nu in het project: {ifcBestand.bestandsnaam}</>}).{" "}
              {verschil ? verschilTekst(verschil) : ifc.fout ? `Het model is niet te lezen: ${ifc.fout}` : "Het model wordt gelezen…"}
            </>
          )}
          {bron && stand === "zonder" && <>Gegenereerd uit <strong>{bron.bestandsnaam}</strong> op {datumKort(bron.op)}. Dat model zit niet meer in het project; de toets blijft zoals hij is.</>}
          {melding && <div className="opp-sub">{melding}</div>}
        </div>
        {stand !== "zonder" && (
          <button className="bbl-model-knop" disabled={bezig || !ifcBestand} onClick={() => void genereer()}>
            {bezig ? "Bezig…" : stand === "los" ? "Genereren uit model" : stand === "gewijzigd" ? "Bijwerken uit model" : "Opnieuw genereren"}
          </button>
        )}
      </div>
      {fout && <p className="opp-fout">{fout}</p>}
      <nav className="opp-tabs">
        {(["ruimten", "toetsing"] as Tab[]).map((x) => (
          <button key={x} className={tab === x ? "actief" : ""} onClick={() => setTab(x)}>{{ ruimten: "Gegevens per ruimte", toetsing: "Toetsing" }[x]}</button>
        ))}
      </nav>

      <div className="opp-inhoud">
        {toets.meldingen.length > 0 && (
          <ul className="opp-meldingen">
            {toets.meldingen.map((m, i) => <li key={i} className={m.niveau}>{m.tekst}</li>)}
          </ul>
        )}

        {tab === "ruimten" && ruimten.length > 0 && (
          <>
            <p className="opp-sub">
              Oppervlakte, hoogte, functie en object komen uit de oppervlakteberekening. Vul hier aan wat het Bbl extra vraagt. Een leeg veld is onbekend en geeft
              "niet te bepalen". Het equivalent daglichtoppervlak bepaalt u volgens NEN 2057: geef het rechtstreeks op, of per raam met glasoppervlak en factoren.
            </p>
            <datalist id={`gebieden-${ex.id}`}>{gebieden.map((g) => <option key={g} value={g} />)}</datalist>
            <table className="opp-tabel bbl-tabel">
              <thead>
                <tr>
                  <th>Ruimte</th><th className="getal">m²</th><th>Verblijfs&shy;ruimte</th><th>Verblijfsgebied</th><th>Sanitair</th><th>Kook&shy;toestel</th>
                  <th className="getal">Breedte (m)</th><th className="getal">Lager deel (m²)</th><th className="getal">Daglicht A_e (m²)</th><th className="getal">Lucht (dm³/s)</th>
                  <th>Doorgang b × h (m)</th><th>Opmerking</th><th>Oordeel</th>
                </tr>
              </thead>
              <tbody>
                {ruimten.map((r) => {
                  const b = bblRuimte(doc, r.id);
                  const rt = perRuimte.get(r.id);
                  const rol = rt?.rol ?? "";
                  const open = ramenOpen === r.id;
                  return (
                    <Fragment key={r.id}>
                      <tr className={r.globalId && r.globalId === gekozenIn3d ? "bbl-gekozen" : ""}>
                        <td title={[r.bouwlaag, CATEGORIE_TEKST[r.categorie], r.functie, r.object].filter(Boolean).join(" · ")}>
                          {r.naam}
                          {r.globalId && <button className="pve-klein bbl-naarmodel" title="Deze ruimte in het model tonen" onClick={() => toonInModel(r.globalId ?? null)}>in model</button>}
                          <div className="opp-sub">{[r.bouwlaag, r.functie].filter(Boolean).join(" · ")}</div>
                        </td>
                        <td className="getal">{fmt(r.oppervlakteM2)}</td>
                        <td><JaNee titel="Een verblijfsruimte; auto: categorie verblijf" waarde={b.verblijfsruimte} afgeleid={rol.includes("verblijfsruimte")} onChange={(verblijfsruimte) => werkBij(r.id, { verblijfsruimte })} /></td>
                        <td>
                          <input list={`gebieden-${ex.id}`} value={b.verblijfsgebied} placeholder={rol.includes("verblijfsruimte") ? r.naam : ""} disabled={!rol.includes("verblijfsruimte")}
                            title="Verblijfsruimten met dezelfde naam vormen samen één verblijfsgebied; leeg: een eigen gebied"
                            onChange={(e) => werkBij(r.id, { verblijfsgebied: e.target.value }, "gebied")} />
                        </td>
                        <td>
                          <select value={b.sanitair} onChange={(e) => werkBij(r.id, { sanitair: e.target.value as Sanitair })}>
                            {SANITAIR.map((s) => <option key={s} value={s}>{SANITAIR_TEKST[s]}</option>)}
                          </select>
                        </td>
                        <td><JaNee titel="Opstelplaats voor een kooktoestel; auto: een keuken" waarde={b.kooktoestel} afgeleid={rol.includes("kooktoestel")} onChange={(kooktoestel) => werkBij(r.id, { kooktoestel })} /></td>
                        <td className="getal"><Getal waarde={b.breedteM} onChange={(breedteM) => werkBij(r.id, { breedteM }, "breedte")} titel="Kleinste breedte van de ruimte" />
                          {b.breedteM != null && b.breedteM === uitModel[r.id]?.breedteM && <div className="opp-sub" title="De ruimte is in het model een rechthoek; dit is zijn korte zijde">uit model</div>}
                        </td>
                        <td className="getal"><Getal waarde={b.lagerM2 || null} onChange={(n) => werkBij(r.id, { lagerM2: n ?? 0 }, "lager")} titel="Deel van de vloer lager dan de hoogte van het verblijfsgebied, zoals onder een schuin dak" /></td>
                        <td className="getal">
                          <Getal waarde={b.aeM2} onChange={(aeM2) => werkBij(r.id, { aeM2 }, "ae")} titel="Equivalent daglichtoppervlak; gaat voor de ramen" />
                          <button className="pve-klein bbl-ramenknop" title="Daglicht uit ramen: glas × C_b × C_u" onClick={() => setRamenOpen(open ? null : r.id)}>
                            {b.ramen.length ? `${b.ramen.length} ${b.ramen.length === 1 ? "raam" : "ramen"}` : "ramen"}
                          </button>
                          {b.aeM2 == null && rt?.daglichtM2 !== undefined && <div className="opp-sub">= {fmt(rt.daglichtM2)}</div>}
                          {b.ramen.length > 0 && JSON.stringify(b.ramen) === JSON.stringify(uitModel[r.id]?.ramen ?? null) && (
                            <div className="opp-sub" title="De ramen in de gevel van deze ruimte, met de kozijnmaat boven 0,6 m. Kijk het glasoppervlak na en vul C_b en C_u in volgens NEN 2057.">uit model, factoren ontbreken</div>
                          )}
                        </td>
                        <td className="getal">
                          <Getal waarde={b.ventilatieDm3s} stap="0.1" onChange={(ventilatieDm3s) => werkBij(r.id, { ventilatieDm3s }, "lucht")} titel="Capaciteit van de luchtverversing; bij een keuken de afvoer" />
                          {rt?.ventilatieEisDm3s !== undefined && <div className="opp-sub">eis {fmt(rt.ventilatieEisDm3s, 1)}</div>}
                        </td>
                        <td className="bbl-doorgang">
                          {rol.includes("verblijfsruimte") ? (
                            <>
                              <Getal waarde={b.doorgangBreedteM} onChange={(doorgangBreedteM) => werkBij(r.id, { doorgangBreedteM }, "db")} titel="Vrije breedte van de doorgang" />
                              ×
                              <Getal waarde={b.doorgangHoogteM} onChange={(doorgangHoogteM) => werkBij(r.id, { doorgangHoogteM }, "dh")} titel="Vrije hoogte van de doorgang" />
                            </>
                          ) : "—"}
                        </td>
                        <td><input value={b.opmerking} onChange={(e) => werkBij(r.id, { opmerking: e.target.value }, "opmerking")} /></td>
                        <td>{rt && <OordeelLabel o={rt.oordeel} />}</td>
                      </tr>
                      {open && (
                        <tr className="bbl-ramenrij">
                          <td colSpan={13}><Ramen ramen={b.ramen} onChange={(ramen) => werkBij(r.id, { ramen }, "ramen")} /></td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </>
        )}

        {tab === "toetsing" && toets.ontwerp && (
          <>
            <div className="pve-telling">
              <OordeelLabel o="voldoet" /> {t.voldoet}
              <OordeelLabel o="voldoet_niet" /> {t.voldoetNiet}
              <OordeelLabel o="niet_te_bepalen" /> {t.nietTeBepalen}
              <OordeelLabel o="niet_van_toepassing" /> {t.nietVanToepassing}
            </div>
            {toets.functies.map((f) => (
              <section key={`${f.object}-${f.functie}`} className="pve-toets">
                <h3>{f.object} · {f.functie} <OordeelLabel o={f.oordeel} /></h3>
                {f.getoetst && <p className="opp-sub">GO {fmt(f.goM2)} m² · verblijfsgebied {fmt(f.verblijfsgebiedM2)} m²</p>}
                <DelenTabel delen={f.delen} />
                {f.gebieden.length > 0 && (
                  <>
                    <h4>Daglicht per verblijfsgebied</h4>
                    <table className="opp-tabel">
                      <thead><tr><th>Verblijfsgebied</th><th>Ruimten</th><th className="getal">m²</th><th className="getal">A_e (m²)</th><th>Gevraagd</th><th>Oordeel</th><th>Toelichting</th></tr></thead>
                      <tbody>
                        {f.gebieden.map((g) => (
                          <tr key={g.naam}>
                            <td>{g.naam}</td>
                            <td>{g.ruimten.map((id) => perRuimte.get(id)?.naam ?? id).join(", ")}</td>
                            <td className="getal">{fmt(g.oppervlakteM2)}</td>
                            <td className="getal">{fmt(g.daglichtM2)}</td>
                            <td>{g.delen.map((d) => d.gevraagd).join("; ")}</td>
                            <td><OordeelLabel o={g.oordeel} /></td>
                            <td className="opp-reden">{g.delen.map((d) => d.toelichting).filter(Boolean).join("; ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </section>
            ))}
            <h3>Per ruimte</h3>
            {toets.ruimten.filter((r) => r.delen.length > 0).map((r) => (
              <section key={r.ruimte} className="pve-toets">
                <h4>{r.naam} <small className="opp-sub">{[r.bouwlaag, r.rol, r.verblijfsgebied && `gebied ${r.verblijfsgebied}`].filter(Boolean).join(" · ")}</small> <OordeelLabel o={r.oordeel} /></h4>
                <DelenTabel delen={r.delen} />
              </section>
            ))}
            {toets.ruimten.some((r) => r.delen.length === 0) && (
              <p className="opp-sub">Zonder eis: {toets.ruimten.filter((r) => r.delen.length === 0).map((r) => r.naam).join(", ")}.</p>
            )}
          </>
        )}
        <p className="opp-sub">Grenswaarden: {toets.bron}. Kies een ander normpakket voor het onderwerp Bbl-toets op ruimten in de normenbibliotheek van het project.</p>
      </div>
    </div>
  );
}
