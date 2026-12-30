/**
 * De editor van een quickscan van de omgeving, met een thema per blad: stikstof, archeologie,
 * ontplofbare oorlogsresten (OO), bodem of ecologie.
 * De tabs Conclusie, Werkgebied en Bronnen zijn gedeeld; de tabs ertussen horen bij het thema.
 *
 * Het werkgebied komt uit het adres in de projectgegevens (een cirkel) of uit het
 * kadastrale perceel. "Gegevens ophalen" bevraagt de open kaartdiensten; de kern bepaalt
 * afstanden, uitstoot, depositie en het oordeel. De invoer (materieel, transport, eigen
 * bronnen) en de eigen toelichting zijn vrij te bewerken en blijven staan bij opnieuw
 * ophalen; een ander sjabloon vervangt alleen de regels die uit de bibliotheek kwamen.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { STAGES, VOERTUIGEN, moetSamenstellen, nieuweId } from "../../store/quickscanBlad";
import { useModuleLintVoor } from "../../store/moduleLint";
import { usePrintStore } from "../../store/printStore";
import { kernApi, useKern } from "../kern";
import type { EigenBron, Euro, Inzet, Machine, MachineRegel, PlanStatus, RitRegel, Punt, QuickscanDocument, QuickscanUitkomst, Rit, Stage, StikstofCatalogus, Voertuig } from "../typen";
import { PLANSTATUS_TEKST, usePlanContext } from "../plan/PlanEditor";
import { BRON, haalPerceel, haalQuickscan } from "./bronnen";
import { RijkTab, VerstoringTab } from "./ArcheologiePanelen";
import { OoAchtergrondTab, OoWerkTab } from "./OoPanelen";
import { BodemInformatieTab, BodemWerkTab } from "./BodemPanelen";
import { EcologiePlanningTab, EcologieWerkTab } from "./EcologiePanelen";
import { bewaarTekst } from "./bewaren";
import { EchteProjecten } from "./EchteProjecten";
import { GebruikTab } from "./GebruikTab";
import { QuickscanKaart, kaderOm, type KaartLaag } from "./QuickscanKaart";
import { EURO_TEKST, OORDEEL_KLEUR, oordeelKort, oordeelTekst, STAGE_TEKST, THEMA_TEKST, VOERTUIG_TEKST, afstand, datum, nl, useQuickscanUitkomst } from "./quickscanTeksten";
import "../oppervlakte/OppervlakteEditor.css";
import "./QuickscanEditor.css";

type Tab = "conclusie" | "werkgebied" | "inzet" | "projecten" | "gebruik" | "natura2000" | "verstoring" | "rijk" | "oo-werk" | "oo-achtergrond" | "bodem-werk" | "bodem-info" | "eco-werk" | "eco-planning" | "bronnen";
const THEMATABS: Record<QuickscanDocument["thema"], { id: Tab; tekst: string }[]> = {
  stikstof: [{ id: "inzet", tekst: "Materieel en transport" }, { id: "projecten", tekst: "Echte projecten" }, { id: "gebruik", tekst: "Gebruik en officiële uitkomst" }, { id: "natura2000", tekst: "Natura 2000" }],
  archeologie: [{ id: "verstoring", tekst: "Verstoring en zones" }, { id: "rijk", tekst: "Gegevens van het Rijk" }],
  oo: [{ id: "oo-werk", tekst: "Werk en kaarten" }, { id: "oo-achtergrond", tekst: "Eerder onderzoek en omgeving" }],
  bodem: [{ id: "bodem-werk", tekst: "Ontgraving en aanwijzingen" }, { id: "bodem-info", tekst: "Bodeminformatie" }],
  ecologie: [{ id: "eco-werk", tekst: "Werk en thema's" }, { id: "eco-planning", tekst: "Planning en waarnemingen" }],
};
const tabsVan = (thema: QuickscanDocument["thema"]): { id: Tab; tekst: string }[] => [
  { id: "conclusie", tekst: "Conclusie" },
  { id: "werkgebied", tekst: "Werkgebied" },
  ...THEMATABS[thema],
  { id: "bronnen", tekst: thema === "stikstof" ? "Bronnen en kader" : "Bronnen" },
];
const OPHALEN_TITEL: Record<QuickscanDocument["thema"], string> = {
  stikstof: "Natura 2000-gebieden, habitats en achtergronddepositie ophalen bij het werkgebied",
  archeologie: "De archeologische zones en regels van het bestemmingsplan en de gegevens van het Rijk ophalen bij het werkgebied",
  oo: "De open kaarten van ontplofbare oorlogsresten van de gemeenten, eerder onderzoek, de bebouwde kom en de verharding ophalen bij het werkgebied",
  bodem: "Het Bodemloket, de bodemkwaliteitskaart, boringen, grondwater, verharding en bouwjaren ophalen bij het werkgebied",
  ecologie: "Natura 2000, het Natuurnetwerk, de provinciale natuurlagen, water, groen, bomen en open waarnemingen ophalen bij het werkgebied",
};

const getal = (v: string) => {
  const x = Number(v.replace(",", "."));
  return Number.isFinite(x) ? x : 0;
};

export function Oordeel({ oordeel, kort = false, thema }: { oordeel: QuickscanUitkomst["conclusie"]; kort?: boolean; thema?: QuickscanDocument["thema"] }) {
  return <span className="qs-oordeel" style={{ borderColor: OORDEEL_KLEUR[oordeel], color: OORDEEL_KLEUR[oordeel] }}>{kort ? oordeelKort(oordeel, thema) : oordeelTekst(oordeel, thema)}</span>;
}

/** De overzichtskaart: werkgebied, de gebieden binnen 25 km en de lijnen naar de dichtstbijzijnde. */
export function Overzichtskaart({ doc, uitkomst, breedte }: { doc: QuickscanDocument; uitkomst: QuickscanUitkomst; breedte?: number }) {
  const s = doc.stikstof;
  const midden = doc.werkgebied.midden ?? doc.werkgebied.omtrek[0];
  if (!s || !midden) return null;
  const oordeel = new Map(uitkomst.stikstof?.gebieden.map((g) => [g.nr, g.oordeel]) ?? []);
  const lagen: KaartLaag[] = s.gebieden.map((g) => ({ ringen: g.omtrek, kleur: OORDEEL_KLEUR[oordeel.get(g.nr) ?? "onbekend"], vulling: 0.28, dikte: 1.2 }));
  lagen.push({ ringen: [doc.werkgebied.omtrek], kleur: "#1565c0", vulling: 0.9, dikte: 2 });
  const straal = Math.max(5_000, Math.min(25_000, (s.gebieden[2]?.afstandM ?? s.gebieden[0]?.afstandM ?? 5_000) + 3_000));
  const kader = kaderOm([[midden[0] - straal, midden[1] - straal], [midden[0] + straal, midden[1] + straal]], 500);
  return (
    <QuickscanKaart
      kader={kader}
      breedte={breedte}
      lagen={lagen}
      cirkels={[1_000, 5_000, 10_000, 25_000].filter((r) => r <= straal * 1.05).map((r) => ({ midden, straal: r, tekst: afstand(r) }))}
      lijnen={s.gebieden.slice(0, 3).map((g) => ({ van: g.puntWerk, naar: g.habitat?.punt ?? g.puntGebied, kleur: "#37474f", tekst: afstand(g.habitat?.afstandM ?? g.afstandM) }))}
      labels={s.gebieden.slice(0, 6).map((g) => ({ punt: g.puntGebied, tekst: g.naam }))}
      titel="Natura 2000-gebieden rond het werkgebied; kleur naar oordeel"
    />
  );
}

/** De detailkaart van het werkgebied op de luchtfoto. */
export function Werkgebiedkaart({ doc, breedte }: { doc: QuickscanDocument; breedte?: number }) {
  if (doc.werkgebied.omtrek.length === 0) return null;
  return (
    <QuickscanKaart
      kader={kaderOm(doc.werkgebied.omtrek, 40, 180)}
      achtergrond="luchtfoto"
      breedte={breedte}
      lagen={[{ ringen: [doc.werkgebied.omtrek], kleur: "#ffeb3b", vulling: 0.12, dikte: 2.5 }]}
      titel={`Werkgebied${doc.werkgebied.omschrijving ? `: ${doc.werkgebied.omschrijving}` : ""}`}
    />
  );
}

export default function QuickscanEditor({ ex }: { ex: Exemplaar }) {
  const klaar = useKern((s) => s.klaar);
  const zetQuickscan = useProjectStore((s) => s.zetQuickscan);
  const context = usePlanContext();
  const doc = ex.quickscan;
  const uitkomst = useQuickscanUitkomst(doc, context);
  const stikstof = doc?.thema === "stikstof";
  const catalogus: StikstofCatalogus | null = useMemo(() => (klaar && stikstof ? kernApi.stikstofCatalogus() : null), [klaar, stikstof]);
  const [tab, setTab] = useState<Tab>("conclusie");
  const [bezig, setBezig] = useState("");
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [straal, setStraal] = useState(25);
  // Open CalcSheet Studio heeft (nog) geen adreszoeker: de RD-coördinaten van de plek
  // worden hier ingevuld en gaan als rd_x en rd_y naar de projectgegevens.
  const zetGegevens = useProjectStore((s) => s.zetGegevens);
  const [rdX, setRdX] = useState("");
  const [rdY, setRdY] = useState("");

  // Een nieuwe quickscan krijgt bij openen het werkgebied en de standaardinvoer.
  useEffect(() => {
    if (klaar && doc && moetSamenstellen(doc)) zetQuickscan(ex.id, { ...kernApi.quickscanNieuw(doc.thema, context), toelichting: doc.toelichting });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klaar]);

  const acties = useRef<{ ophalen?: () => void; perceel?: () => void; adres?: () => void; machine?: () => void; rit?: () => void; bron?: () => void; csv?: () => void; ifc?: () => void }>({});
  useModuleLintVoor(ex.id, doc ? THEMA_TEKST[doc.thema] : "Quickscan", [
    {
      label: "Quickscan",
      knoppen: [
        { id: "ophalen", label: "Gegevens ophalen", icoon: "calculation.recalculate", titel: doc ? OPHALEN_TITEL[doc.thema] : "", uitgeschakeld: !klaar || !!bezig || !doc?.werkgebied.omtrek.length, doe: () => acties.current.ophalen?.() },
        { id: "perceel", label: "Perceel als werkgebied", icoon: "measure.distance", sprite: "standard", uitgeschakeld: !!bezig, doe: () => acties.current.perceel?.() },
        { id: "adres", label: "Adres als werkgebied", icoon: "project.properties", sprite: "standard", klein: true, uitgeschakeld: !!bezig, doe: () => acties.current.adres?.() },
      ],
    },
    ...(stikstof
      ? [{
          label: "Invoer",
          knoppen: [
            { id: "machine", label: "Machine", icoon: "file.new", klein: true, doe: () => acties.current.machine?.() },
            { id: "rit", label: "Transport", icoon: "file.new", klein: true, doe: () => acties.current.rit?.() },
            { id: "bron", label: "Eigen bron", icoon: "file.new", klein: true, doe: () => acties.current.bron?.() },
          ],
        }]
      : []),
    {
      label: "Uitvoer",
      knoppen: [
        { id: "voorbeeld", label: "Afdrukvoorbeeld", icoon: "view.report-preview", sprite: "standard" as const, doe: () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen") },
        ...(stikstof ? [{ id: "csv", label: "Invoer officiële berekening", icoon: "data.table", sprite: "standard" as const, titel: "De bronnen met jaaruitstoot en ligging als CSV", uitgeschakeld: !klaar, doe: () => acties.current.csv?.() }, { id: "ifc", label: "IFC-model", icoon: "file.save", titel: "De uitgangspunten als IFC4: elke machine en elk transport als object met zijn eigenschappen", uitgeschakeld: !klaar || !doc?.werkgebied.omtrek.length, doe: () => acties.current.ifc?.() }] : []),
      ],
    },
  ]);

  if (!doc) return <div className="opp-editor"><p>Dit blad bevat geen quickscan.</p></div>;
  if (!klaar || !uitkomst || moetSamenstellen(doc)) return <div className="opp-editor"><p>De rekenkern wordt geladen…</p></div>;

  const zet = (d: QuickscanDocument, sleutel: string | null = null) => {
    setFout("");
    zetQuickscan(ex.id, d, sleutel);
  };
  const huidig = () => useProjectStore.getState().exemplaren.find((e) => e.id === ex.id)?.quickscan ?? doc;
  const s = doc.stikstof;
  const r = uitkomst.stikstof;
  const rd: Punt | null = Number(context.gegevens.rd_x) > 0 && Number(context.gegevens.rd_y) > 0 ? [Number(String(context.gegevens.rd_x).replace(",", ".")), Number(String(context.gegevens.rd_y).replace(",", "."))] : null;

  const ophalen = async () => {
    setFout("");
    setMelding("");
    try {
      const nieuw = await haalQuickscan(huidig(), (stap) => setBezig(`${stap}…`));
      zet(nieuw);
      const mislukt = nieuw.bevragingen.filter((b) => !b.gelukt).map((b) => b.bron);
      setMelding(mislukt.length ? `Opgehaald, maar niet alles: ${mislukt.join(", ")}.` : `Opgehaald op ${datum(nieuw.opgehaald)}.`);
      setTab("conclusie");
    } catch (e) {
      setFout(`Ophalen mislukt: ${(e as Error).message}`);
    } finally {
      setBezig("");
    }
  };
  const adres = (m: Punt | null = rd, st = straal) => {
    if (!m) return setFout("Er is nog geen plek met coördinaten: vul op de tab Werkgebied de RD-coördinaten in.");
    zet(kernApi.quickscanWerkgebied(huidig(), { soort: "adres", midden: m, straal: st, omschrijving: String(context.gegevens.locatie ?? "") }));
    setMelding("Het werkgebied is een cirkel om het adres. Haal de gegevens opnieuw op.");
  };
  const perceel = async () => {
    const m = rd ?? doc.werkgebied.midden ?? null;
    if (!m) return setFout("Er is nog geen plek met coördinaten: vul op de tab Werkgebied de RD-coördinaten in.");
    setBezig(`${BRON.perceel}…`);
    try {
      const p = await haalPerceel(m);
      if (!p) return setFout("Op het adres is geen kadastraal perceel gevonden.");
      zet(kernApi.quickscanWerkgebied(huidig(), { soort: "perceel", omtrek: p.omtrek, omschrijving: `perceel ${p.aanduiding}` }));
      setMelding(`Het werkgebied is perceel ${p.aanduiding}. Haal de gegevens opnieuw op.`);
    } catch (e) {
      setFout(`Het perceel kon niet worden opgehaald: ${(e as Error).message}`);
    } finally {
      setBezig("");
    }
  };
  const zetInzet = (inzet: Inzet, sleutel: string | null = null) => s && zet({ ...doc, stikstof: { ...s, inzet } }, sleutel);
  // Een regel uit de bibliotheek die de gebruiker wijzigt, wordt een eigen regel: een ander sjabloon laat hem staan.
  const werkMachine = (id: string, w: Partial<Machine>, veld: string) =>
    s && zetInzet({ ...s.inzet, materieel: s.inzet.materieel.map((m) => (m.id === id ? { ...m, ...w, herkomst: "gebruiker" } : m)) }, `m:${id}:${veld}`);
  const werkRit = (id: string, w: Partial<Rit>, veld: string) =>
    s && zetInzet({ ...s.inzet, transport: s.inzet.transport.map((x) => (x.id === id ? { ...x, ...w, herkomst: "gebruiker" } : x)) }, `t:${id}:${veld}`);
  const werkBron = (id: string, w: Partial<EigenBron>, veld: string) =>
    s && zetInzet({ ...s.inzet, eigen: s.inzet.eigen.map((x) => (x.id === id ? { ...x, ...w } : x)) }, `e:${id}:${veld}`);
  const zetStatus = (status: PlanStatus) => {
    try {
      zet(kernApi.quickscanZetStatus(doc, status));
    } catch (e) {
      setFout((e as Error).message);
    }
  };
  const csv = async () => {
    try {
      const tekst = kernApi.stikstofInvoer(doc);
      const ok = await bewaarTekst(`﻿${tekst}`, `${ex.naam} - invoer officiele berekening.csv`, "csv", "text/csv");
      if (ok) setMelding("De invoer voor de officiële berekening is opgeslagen.");
    } catch (e) {
      setFout(`Opslaan mislukt: ${(e as Error).message}`);
    }
  };
  const ifc = async () => {
    try {
      const ok = await bewaarTekst(kernApi.stikstofIfc(doc, ex.naam, context), `${ex.naam}.ifc`, "ifc", "application/x-step");
      if (ok) setMelding("Het IFC-model is opgeslagen. Elke machine en elk transport is een object met zijn uitgangspunten.");
    } catch (e) {
      setFout(`Opslaan mislukt: ${(e as Error).message}`);
    }
  };
  acties.current = {
    ophalen: () => void ophalen(),
    perceel: () => void perceel(),
    adres: () => adres(),
    machine: () => {
      if (!s) return;
      zetInzet({ ...s.inzet, materieel: [...s.inzet.materieel, { id: nieuweId("m"), naam: "Nieuwe machine", soort: "rupsgraafmachine", vermogenKw: 100, aantal: 1, urenPerDag: 6, dagen: 5, fase: "", herkomst: "gebruiker", toelichting: "" }] });
      setTab("inzet");
    },
    rit: () => {
      if (!s) return;
      zetInzet({ ...s.inzet, transport: [...s.inzet.transport, { id: nieuweId("t"), naam: "Nieuw transport", categorie: "zware_vrachtauto", bewegingen: 10, fase: "", herkomst: "gebruiker", toelichting: "" }] });
      setTab("inzet");
    },
    bron: () => {
      if (!s) return;
      zetInzet({ ...s.inzet, eigen: [...s.inzet.eigen, { id: nieuweId("e"), naam: "Eigen bron", noxKg: 0, nh3Kg: 0, fase: "gebruiksfase", toelichting: "" }] });
      setTab("inzet");
    },
    csv: () => void csv(),
    ifc: () => void ifc(),
  };

  const regel = (id: string) => r?.emissie.materieel.find((m) => m.id === id);
  const ritRegel = (id: string) => r?.emissie.transport.find((x) => x.id === id);

  return (
    <div className="opp-editor qs-editor">
      <header className="opp-kop">
        <div>
          <h2>{ex.naam}</h2>
          <p className="opp-sub">
            {doc.werkgebied.omschrijving || "Geen werkgebied"}
            {doc.uitvoering && ` · uitvoering ${doc.uitvoering}`}
            {doc.opgehaald ? ` · gegevens van ${datum(doc.opgehaald)}` : " · gegevens nog niet opgehaald"}
          </p>
          <div className="qs-kopregel"><Oordeel oordeel={uitkomst.conclusie} thema={doc.thema} /> <strong>{uitkomst.kop}</strong></div>
        </div>
        <div className="opp-acties">
          <button className="qs-hoofdknop" disabled={!!bezig || doc.werkgebied.omtrek.length === 0} onClick={() => void ophalen()}>{bezig ? "Bezig…" : doc.opgehaald ? "Opnieuw ophalen" : "Gegevens ophalen"}</button>
          <label>
            Status{" "}
            <select value={doc.status} onChange={(e) => zetStatus(e.target.value as PlanStatus)}>
              {(Object.keys(PLANSTATUS_TEKST) as PlanStatus[]).map((x) => <option key={x} value={x}>{PLANSTATUS_TEKST[x]}</option>)}
            </select>
          </label>
        </div>
      </header>
      {bezig && <p className="opp-melding">{bezig}</p>}
      {fout && <p className="opp-fout">{fout}</p>}
      {melding && !bezig && <p className="opp-melding">{melding}</p>}
      <nav className="opp-tabs">
        {tabsVan(doc.thema).map((t) => <button key={t.id} className={tab === t.id ? "actief" : ""} onClick={() => setTab(t.id)}>{t.tekst}</button>)}
      </nav>

      <div className="opp-inhoud">
        {uitkomst.meldingen.length > 0 && (
          <ul className="opp-meldingen">{uitkomst.meldingen.map((m, i) => <li key={i} className={m.niveau}>{m.tekst}</li>)}</ul>
        )}

        {tab === "conclusie" && (
          <>
            <div className="qs-conclusie" style={{ borderColor: OORDEEL_KLEUR[uitkomst.conclusie] }}>
              <h3>{uitkomst.kop}</h3>
              {uitkomst.tekst.split("\n\n").map((p, i) => <p key={i}>{p}</p>)}
            </div>
            <h3>Bevindingen</h3>
            <table className="opp-tabel qs-tabel">
              <thead><tr><th>Onderwerp</th><th>Oordeel</th><th>Toelichting</th></tr></thead>
              <tbody>{uitkomst.bevindingen.map((b) => <tr key={b.id}><td>{b.onderwerp}</td><td><Oordeel oordeel={b.oordeel} kort thema={doc.thema} /></td><td>{b.toelichting}</td></tr>)}</tbody>
            </table>
            <h3>Advies</h3>
            <ul className="qs-lijst">{uitkomst.advies.map((a, i) => <li key={i}>{a}</li>)}</ul>
            <h3>Eigen toelichting</h3>
            <textarea className="qs-toelichting" value={doc.toelichting} placeholder="Komt in het rapport onder de conclusie, bijvoorbeeld afspraken met het bevoegd gezag of de uitkomst van vervolgonderzoek." onChange={(e) => zet({ ...doc, toelichting: e.target.value }, "toelichting")} />
            <details className="qs-details">
              <summary>Wat deze quickscan niet doet</summary>
              <dl>{uitkomst.beperkingen.map((b) => <div key={b.onderwerp}><dt>{b.onderwerp}</dt><dd>{b.tekst}</dd></div>)}</dl>
            </details>
          </>
        )}

        {tab === "werkgebied" && (
          <div className="qs-werkgebied">
            <div className="qs-velden">
              <p>
                <strong>{doc.werkgebied.soort === "perceel" ? "Kadastraal perceel" : doc.werkgebied.soort === "adres" ? "Cirkel om het adres" : "Eigen werkgebied"}</strong>
                {doc.werkgebied.omtrek.length > 0 && ` · ${nl(Math.abs(oppervlakte(doc.werkgebied.omtrek)))} m²`}
                {doc.werkgebied.midden && ` · RD ${nl(doc.werkgebied.midden[0])}, ${nl(doc.werkgebied.midden[1])}`}
              </p>
              {!rd && <p className="opp-fout">Er is nog geen plek met coördinaten. Vul hieronder de RD-coördinaten van de plek in.</p>}
              <div className="qs-rij">
                <label>RD x <input inputMode="decimal" value={rdX || String(context.gegevens.rd_x ?? "")} onChange={(e) => setRdX(e.target.value)} /> m</label>
                <label>RD y <input inputMode="decimal" value={rdY || String(context.gegevens.rd_y ?? "")} onChange={(e) => setRdY(e.target.value)} /> m</label>
                <button className="oa-button"
                  disabled={!(rdX || rdY)}
                  title="De RD-coördinaten van de plek in de projectgegevens zetten (rd_x, rd_y)"
                  onClick={() => {
                    zetGegevens({ rd_x: (rdX || String(context.gegevens.rd_x ?? "")).trim(), rd_y: (rdY || String(context.gegevens.rd_y ?? "")).trim() });
                    setRdX("");
                    setRdY("");
                  }}
                >
                  Coördinaten vastleggen
                </button>
              </div>
              <div className="qs-rij">
                <label>Straal om het adres <input type="number" min={5} step={5} value={straal} onChange={(e) => setStraal(getal(e.target.value))} /> m</label>
                <button className="oa-button" disabled={!rd} onClick={() => adres(rd, straal)}>Cirkel om het adres</button>
                <button className="oa-button" disabled={!rd || !!bezig} onClick={() => void perceel()}>Kadastraal perceel ophalen</button>
              </div>
              <label className="qs-breed">Uitvoering <input value={doc.uitvoering} placeholder="bijvoorbeeld maart 2027 tot april 2028" onChange={(e) => zet({ ...doc, uitvoering: e.target.value }, "uitvoering")} /></label>
              <p className="opp-sub">Een ander werkgebied maakt de opgehaalde gegevens ongeldig; haal ze daarna opnieuw op. Een eigen omtrek kan via de AI-assistent (RD-coördinaten).</p>
            </div>
            <Werkgebiedkaart doc={doc} />
          </div>
        )}

        {tab === "inzet" && s && catalogus && r && (
          <InzetTabel inzet={s.inzet} catalogus={catalogus} uitkomst={uitkomst} zetInzet={zetInzet} werkMachine={werkMachine} werkRit={werkRit} werkBron={werkBron} regel={regel} ritRegel={ritRegel}
            sjabloon={(id) => { zet(kernApi.stikstofSjabloon(huidig(), id, context)); setMelding("De regels uit de bibliotheek zijn vervangen; eigen en gewijzigde regels zijn gebleven."); }} />
        )}

        {tab === "projecten" && s && r && (
          <EchteProjecten noxKg={r.emissie.noxKg - r.emissie.perFase.filter((x) => x.fase.trim().toLowerCase() === "gebruik").reduce((a, x) => a + x.noxKg, 0)} overnemen={(id, omvang) => {
            try {
              zet(kernApi.stikstofUitVoorbeeld(huidig(), id, omvang));
              setMelding("De machines van dit project zijn overgenomen; eigen en gewijzigde regels zijn gebleven. Controleer de uren.");
              setTab("inzet");
            } catch (e) {
              setFout((e as Error).message);
            }
          }} />
        )}

        {tab === "gebruik" && s && (
          <GebruikTab stikstof={s} zetInzet={(i) => { zetInzet(i); setMelding("Het gebruik is ingevuld als regels met de fase gebruik, bij Materieel en transport."); }}
            zetOfficieel={(o) => { const d = huidig(); const { officieel: _weg, ...rest } = d.stikstof!; zet({ ...d, stikstof: o ? { ...rest, officieel: o } : rest }, "officieel"); }} />
        )}

        {tab === "natura2000" && s && r && (
          <>
            {!s.gebiedenOpgehaald
              ? <p className="opp-melding">Nog niet opgehaald. Kies <strong>Gegevens ophalen</strong>.</p>
              : s.gebieden.length === 0
                ? <p>Er ligt geen Natura 2000-gebied binnen 25 km van het werkgebied.</p>
                : (
                  <>
                    <Overzichtskaart doc={doc} uitkomst={uitkomst} />
                    <GebiedenTabel uitkomst={uitkomst} />
                  </>
                )}
          </>
        )}

        {tab === "verstoring" && doc.archeologie && <VerstoringTab doc={doc} uitkomst={uitkomst} zet={zet} />}
        {tab === "rijk" && doc.archeologie && <RijkTab doc={doc} />}
        {tab === "oo-werk" && doc.oo && <OoWerkTab doc={doc} uitkomst={uitkomst} zet={zet} />}
        {tab === "oo-achtergrond" && doc.oo && <OoAchtergrondTab doc={doc} />}
        {tab === "bodem-werk" && doc.bodem && <BodemWerkTab doc={doc} uitkomst={uitkomst} zet={zet} />}
        {tab === "bodem-info" && doc.bodem && <BodemInformatieTab doc={doc} />}
        {tab === "eco-werk" && doc.ecologie && <EcologieWerkTab doc={doc} uitkomst={uitkomst} zet={zet} />}
        {tab === "eco-planning" && doc.ecologie && <EcologiePlanningTab doc={doc} uitkomst={uitkomst} />}

        {tab === "bronnen" && (
          <>
            <h3>Bevraagde bronnen</h3>
            {doc.bevragingen.length === 0 ? <p className="opp-melding">Nog niets opgehaald.</p> : (
              <table className="opp-tabel qs-tabel">
                <thead><tr><th>Bron</th><th>Datum</th><th>Resultaat</th><th>Adres</th></tr></thead>
                <tbody>{doc.bevragingen.map((b) => (
                  <tr key={b.bron}>
                    <td>{b.bron}</td><td>{datum(b.datum)}</td>
                    <td className={b.gelukt ? "" : "qs-mislukt"}>{b.gelukt ? `${nl(b.aantal)} resultaten` : `mislukt: ${b.melding}`}{b.gelukt && b.melding && <><br /><small>{b.melding}</small></>}</td>
                    <td className="qs-url">{b.url}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
            {uitkomst.kader.length > 0 && (
              <>
                <h3>Juridisch kader</h3>
                <dl className="qs-kader">{uitkomst.kader.map((k) => <div key={k.datum}><dt>{k.datum}</dt><dd>{k.tekst}</dd></div>)}</dl>
              </>
            )}
            {catalogus && <p className="opp-sub">Bibliotheek {catalogus.versie} · toetswaarde {nl(catalogus.grens, 3)} mol/ha/jr · veiligheidsfactor {nl(catalogus.veiligheid)} op de bovengrens · rekenafstand {afstand(catalogus.zoekstraalM)}.</p>}
          </>
        )}
      </div>
    </div>
  );
}

function oppervlakte(r: Punt[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i];
    const q = r[(i + 1) % r.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function GebiedenTabel({ uitkomst }: { uitkomst: QuickscanUitkomst }) {
  const r = uitkomst.stikstof;
  if (!r) return null;
  return (
    <table className="opp-tabel qs-tabel">
      <thead>
        <tr><th>Natura 2000-gebied</th><th className="getal">Afstand</th><th>Stikstofgevoelig habitat</th><th className="getal">KDW / totaal</th><th className="getal">Depositie (mol/ha/jr)</th><th>Oordeel</th></tr>
      </thead>
      <tbody>
        {r.gebieden.map((g) => (
          <tr key={g.nr}>
            <td>{g.naam}<br /><small className="opp-reden">{g.gevoelig === false ? "geen stikstofgevoelige natuur" : g.gevoelig ? "bevat stikstofgevoelige natuur" : "gevoeligheid onbekend"}</small></td>
            <td className="getal">{afstand(g.afstandM)}{g.opHabitat && <small>habitat {afstand(g.doelAfstandM)}</small>}</td>
            <td>{g.habitat || "—"}</td>
            <td className="getal">{g.kdwMol != null ? nl(g.kdwMol) : "—"} / {g.achtergrondMol != null ? nl(g.achtergrondMol) : "—"}{g.overschrijdingMol != null && <small>{g.overschrijdingMol > 0 ? `+${nl(g.overschrijdingMol)} boven KDW` : "onder de KDW"}</small>}</td>
            <td className="getal">{nl(g.depCentraal, 4)}<small>bovengrens {nl(g.depBoven, 4)}</small></td>
            <td><Oordeel oordeel={g.oordeel} kort thema="stikstof" /><br /><small className="opp-reden">{g.reden}</small></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function InzetTabel(p: {
  inzet: Inzet;
  catalogus: StikstofCatalogus;
  uitkomst: QuickscanUitkomst;
  zetInzet: (i: Inzet, sleutel?: string | null) => void;
  werkMachine: (id: string, w: Partial<Machine>, veld: string) => void;
  werkRit: (id: string, w: Partial<Rit>, veld: string) => void;
  werkBron: (id: string, w: Partial<EigenBron>, veld: string) => void;
  regel: (id: string) => MachineRegel | undefined;
  ritRegel: (id: string) => RitRegel | undefined;
  sjabloon: (id: string) => void;
}) {
  const { inzet, catalogus, uitkomst } = p;
  const e = uitkomst.stikstof!.emissie;
  const [keuze, setKeuze] = useState(catalogus.sjablonen.some((x) => x.id === inzet.sjabloon) ? inzet.sjabloon : (catalogus.sjablonen[0]?.id ?? ""));
  const weg = <K extends "materieel" | "transport" | "eigen">(soort: K, id: string) => p.zetInzet({ ...inzet, [soort]: (inzet[soort] as { id: string }[]).filter((x) => x.id !== id) } as Inzet);
  return (
    <>
      <div className="qs-rij qs-instellingen">
        <label>Sjabloon <select value={keuze} onChange={(ev) => setKeuze(ev.target.value)}>{catalogus.sjablonen.map((x) => <option key={x.id} value={x.id} title={x.omschrijving}>{x.naam}</option>)}</select></label>
        <button className="oa-button" onClick={() => p.sjabloon(keuze)} title="Vervangt de regels uit de bibliotheek; eigen en gewijzigde regels blijven">Toepassen</button>
        <label>Stage standaard <select value={inzet.stage} onChange={(ev) => p.zetInzet({ ...inzet, stage: ev.target.value as Stage })}>{STAGES.map((x) => <option key={x} value={x}>{STAGE_TEKST[x]}</option>)}</select></label>
        <label>Transport <select value={inzet.euro} onChange={(ev) => p.zetInzet({ ...inzet, euro: ev.target.value as Euro })}>{(["gemiddeld", "euro6"] as Euro[]).map((x) => <option key={x} value={x}>{EURO_TEKST[x]}</option>)}</select></label>
        <label>Rijafstand <input type="number" min={0} step={0.5} value={inzet.rijafstandKm} onChange={(ev) => p.zetInzet({ ...inzet, rijafstandKm: getal(ev.target.value) }, "rijafstand")} /> km per beweging</label>
        <label>Bouwtijd <input type="number" min={1} step={0.5} value={inzet.jaren} onChange={(ev) => p.zetInzet({ ...inzet, jaren: Math.max(1, getal(ev.target.value)) }, "jaren")} /> jaar</label>
      </div>
      <p className="opp-sub">
        Totaal {nl(e.noxKg, 1)} kg NOx en {nl(e.nh3Kg, 2)} kg NH3{e.jaren > 1 && ` (per jaar ${nl(e.noxKgJaar, 1)} kg NOx)`} · circa {nl(e.dieselL)} liter diesel ·{" "}
        {e.perFase.map((f) => `${f.fase} ${nl(f.noxKg, 1)} kg`).join(" · ")}
      </p>

      <h3>Materieel</h3>
      <table className="opp-tabel qs-tabel qs-invoer">
        <thead><tr><th>Machine</th><th>Soort (TNO)</th><th className="getal">kW</th><th className="getal">Aantal</th><th className="getal">Uur/dag</th><th className="getal">Dagen</th><th>Stage</th><th>Fase</th><th className="getal">NOx kg</th><th /></tr></thead>
        <tbody>
          {inzet.materieel.map((m) => {
            const x = p.regel(m.id);
            return (
              <tr key={m.id} className={x && !x.bekend ? "qs-onbekend" : ""}>
                <td><input value={m.naam} onChange={(ev) => p.werkMachine(m.id, { naam: ev.target.value }, "naam")} />{m.toelichting && <small className="opp-reden">{m.toelichting}</small>}</td>
                <td><select value={m.soort} onChange={(ev) => p.werkMachine(m.id, { soort: ev.target.value }, "soort")}>{(catalogus.machinesoorten.includes(m.soort) ? catalogus.machinesoorten : [m.soort, ...catalogus.machinesoorten]).map((x) => <option key={x} value={x}>{x}</option>)}</select></td>
                <td className="getal"><input type="number" min={0} value={m.vermogenKw} onChange={(ev) => p.werkMachine(m.id, { vermogenKw: getal(ev.target.value) }, "kw")} /></td>
                <td className="getal"><input type="number" min={0} value={m.aantal} onChange={(ev) => p.werkMachine(m.id, { aantal: getal(ev.target.value) }, "aantal")} /></td>
                <td className="getal"><input type="number" min={0} step={0.5} value={m.urenPerDag} onChange={(ev) => p.werkMachine(m.id, { urenPerDag: getal(ev.target.value) }, "uren")} /></td>
                <td className="getal"><input type="number" min={0} value={m.dagen} onChange={(ev) => p.werkMachine(m.id, { dagen: getal(ev.target.value) }, "dagen")} /></td>
                <td>
                  <select value={m.stage ?? ""} onChange={(ev) => p.werkMachine(m.id, { stage: (ev.target.value || undefined) as Stage | undefined }, "stage")}>
                    <option value="">standaard</option>
                    {STAGES.map((st) => <option key={st} value={st}>{STAGE_TEKST[st]}</option>)}
                  </select>
                </td>
                <td><input value={m.fase} onChange={(ev) => p.werkMachine(m.id, { fase: ev.target.value }, "fase")} /></td>
                <td className="getal" title={x?.bron}>{nl(x?.noxKg, 1)}<small>{nl(x?.draaiuren)} uur</small></td>
                <td><button className="oa-icon-button oa-icon-button--small" title="Verwijderen" onClick={() => weg("materieel", m.id)}>×</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3>Transport</h3>
      <table className="opp-tabel qs-tabel qs-invoer">
        <thead><tr><th>Transport</th><th>Voertuig</th><th className="getal">Bewegingen</th><th className="getal">km per beweging</th><th>Euroklasse</th><th>Fase</th><th className="getal">NOx kg</th><th /></tr></thead>
        <tbody>
          {inzet.transport.map((t) => {
            const x = p.ritRegel(t.id);
            return (
              <tr key={t.id}>
                <td><input value={t.naam} onChange={(ev) => p.werkRit(t.id, { naam: ev.target.value }, "naam")} />{t.toelichting && <small className="opp-reden">{t.toelichting}</small>}</td>
                <td><select value={t.categorie} onChange={(ev) => p.werkRit(t.id, { categorie: ev.target.value as Voertuig }, "categorie")}>{VOERTUIGEN.map((v) => <option key={v} value={v}>{VOERTUIG_TEKST[v]}</option>)}</select></td>
                <td className="getal"><input type="number" min={0} value={t.bewegingen} onChange={(ev) => p.werkRit(t.id, { bewegingen: getal(ev.target.value) }, "bewegingen")} /></td>
                <td className="getal"><input type="number" min={0} step={0.5} value={t.kmPerBeweging ?? ""} placeholder={String(inzet.rijafstandKm)} onChange={(ev) => p.werkRit(t.id, { kmPerBeweging: ev.target.value === "" ? undefined : getal(ev.target.value) }, "km")} /></td>
                <td>
                  <select value={t.euro ?? ""} onChange={(ev) => p.werkRit(t.id, { euro: (ev.target.value || undefined) as Euro | undefined }, "euro")}>
                    <option value="">standaard</option>
                    {(["gemiddeld", "euro6"] as Euro[]).map((x) => <option key={x} value={x}>{EURO_TEKST[x]}</option>)}
                  </select>
                </td>
                <td><input value={t.fase} onChange={(ev) => p.werkRit(t.id, { fase: ev.target.value }, "fase")} /></td>
                <td className="getal">{nl(x?.noxKg, 1)}<small>{nl(x?.km)} km</small></td>
                <td><button className="oa-icon-button oa-icon-button--small" title="Verwijderen" onClick={() => weg("transport", t.id)}>×</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3>Eigen bronnen</h3>
      <p className="opp-sub">Uitstoot die elders is bepaald, zoals verkeer en installaties in de gebruiksfase, in kg over de hele periode.</p>
      {inzet.eigen.length > 0 && (
        <table className="opp-tabel qs-tabel qs-invoer">
          <thead><tr><th>Bron</th><th className="getal">NOx kg</th><th className="getal">NH3 kg</th><th>Fase</th><th>Toelichting</th><th /></tr></thead>
          <tbody>
            {inzet.eigen.map((b) => (
              <tr key={b.id}>
                <td><input value={b.naam} onChange={(ev) => p.werkBron(b.id, { naam: ev.target.value }, "naam")} /></td>
                <td className="getal"><input type="number" min={0} value={b.noxKg} onChange={(ev) => p.werkBron(b.id, { noxKg: getal(ev.target.value) }, "nox")} /></td>
                <td className="getal"><input type="number" min={0} step={0.01} value={b.nh3Kg} onChange={(ev) => p.werkBron(b.id, { nh3Kg: getal(ev.target.value) }, "nh3")} /></td>
                <td><input value={b.fase} onChange={(ev) => p.werkBron(b.id, { fase: ev.target.value }, "fase")} /></td>
                <td><input value={b.toelichting} onChange={(ev) => p.werkBron(b.id, { toelichting: ev.target.value }, "toelichting")} /></td>
                <td><button className="oa-icon-button oa-icon-button--small" title="Verwijderen" onClick={() => weg("eigen", b.id)}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="opp-sub">Emissiefactoren: TNO 2022 R10527v2 (per draaiuur en per kilometer). Een verreiker staat niet in de TNO-tabellen en telt als ruw terrein heftruck.</p>
    </>
  );
}
