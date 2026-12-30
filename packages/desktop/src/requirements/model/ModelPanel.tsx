/**
 * Model en bouwplaats: het IFC-model in 3D met de bouwplaatsinrichting eromheen.
 *
 * Links de 3D-weergave (of het bovenaanzicht), rechts het model, het programma van eisen
 * in 3D (de ruimten gekleurd naar hun oordeel), de objecten om te plaatsen, het gekozen
 * object en de toetsing van de bouwplaats door de Rust-kern: bouwveiligheidszone,
 * draaicirkels, hijsgebieden en meldingen.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useProjectStore } from "../../store/projectStore";
import type { BouwModel } from "../../store/bouwmodel";
import { OBJECTSOORTEN, eigenschap, soortVan } from "../../store/modelIfcx";
import { kernApi, useKern } from "../kern";
import type { Analyse, BouwplaatsObject } from "../typen";
import { ModelKijker } from "./modelScene";
import { useIfcGeheugen, verwijderIfc, zorgVoorIfc } from "./ifcGeheugen";
import { gebruikVoorBouwplaats, koppelVoorBouwplaats } from "../../model/modelEnBouwplaats";
import { naamVan } from "../../store/koppeling";
import Bovenaanzicht from "./Bovenaanzicht";
import { useNormpakket } from "../normen/normenBibliotheek";
import { isPveBlad } from "../../store/pveBlad";
import { isBblBlad } from "../../store/bblBlad";
import { useBblToets } from "../bbl/BblEditor";
import { OordeelLabel, usePveToets } from "../pve/PveEditor";
import { KLEURSOORTEN, KLEUR_3D, KLEUR_3D_TEKST, bouwlagenVan, kleurenVoor, kleursoort, opGlobalId, tellingVoor, usePve3d } from "../pve/pve3d";
import { useModuleLintVoor } from "../../store/moduleLint";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import "./ModelPanel.css";

let teller = 0;
const nieuweId = () => `bp-${Date.now().toString(36)}-${(++teller).toString(36)}`;
const getal = (s: string) => {
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const fmt = (n: number | null | undefined, d = 1) => (n === null || n === undefined || !Number.isFinite(n) ? "—" : n.toLocaleString("nl-NL", { maximumFractionDigits: d }));

/** De toetsing van de bouwplaats; null zolang de kern laadt. */
export function useBouwplaatsAnalyse(model: BouwModel): Analyse | null {
  const klaar = useKern((s) => s.klaar);
  const pakket = useNormpakket("bouwveiligheid");
  return useMemo(() => {
    if (!klaar) return null;
    try {
      return kernApi.analyseer(model.bouwplaats, model.feiten, pakket);
    } catch (err) {
      console.error("Bouwplaatsanalyse mislukt:", err);
      return null;
    }
  }, [klaar, model.bouwplaats, model.feiten, pakket]);
}

export default function ModelPanel() {
  const model = useProjectStore((s) => s.bouwmodel);
  const zetBouwmodel = useProjectStore((s) => s.zetBouwmodel);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const selecteer = useProjectStore((s) => s.selecteer);
  const ifc = useIfcGeheugen();
  // Het programma van eisen of de Bbl-toets in 3D: beide geven een oordeel per ruimte.
  const pve3d = usePve3d();
  const pveBladen = useMemo(() => exemplaren.filter((e) => (isPveBlad(e) && e.pve) || (isBblBlad(e) && e.bbl)), [exemplaren]);
  const pveEx = pveBladen.find((e) => e.id === pve3d.blad) ?? null;
  const pveToets = usePveToets(pveEx && isPveBlad(pveEx) ? pveEx.pve : undefined);
  const bblToets = useBblToets(pveEx && isBblBlad(pveEx) ? pveEx.bbl : undefined);
  const isBbl = !!pveEx && isBblBlad(pveEx);
  const toets = isBbl ? bblToets : pveToets;
  const perGid = useMemo(() => opGlobalId(pveEx ? toets : null), [pveEx, toets]);
  const kleuren = useMemo(() => kleurenVoor(pveEx ? toets : null, pve3d.bouwlaag), [pveEx, toets, pve3d.bouwlaag]);
  const telling = useMemo(() => tellingVoor(pveEx ? toets : null, pve3d.bouwlaag), [pveEx, toets, pve3d.bouwlaag]);
  const gekozenRuimte = pve3d.ruimte ? perGid.get(pve3d.ruimte) ?? null : null;
  const analyse = useBouwplaatsAnalyse(model);
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [plaatsen, setPlaatsen] = useState<string | null>(null);
  const [lijnPunten, setLijnPunten] = useState<[number, number][]>([]);
  const [weergave, setWeergave] = useState<"3d" | "boven">("3d");
  const [element, setElement] = useState<string | null>(null);
  const [melding, setMelding] = useState("");
  const vak = useRef<HTMLDivElement>(null);
  const kijker = useRef<ModelKijker | null>(null);
  // Het model komt uit de gekoppelde modellen van het project (scherm Model, tab Model).
  const modellen = useProjectStore((s) => s.modellen);
  const ifcModellen = useMemo(() => modellen.filter((m) => m.soort === "ifc"), [modellen]);
  const eersteBeeld = useRef(false);
  // De handelingen lezen altijd de laatste stand.
  const stand = useRef({ model, plaatsen, lijnPunten, perGid });
  stand.current = { model, plaatsen, lijnPunten, perGid };

  const objecten = model.bouwplaats.objecten;
  const object = objecten.find((o) => o.id === gekozen) ?? null;

  useModuleLintVoor(BOUWMODEL_ID, "Model en bouwplaats", [
    { label: "Model", knoppen: [{ id: "inlezen", label: "Model koppelen", icoon: "ifc.import", uitgeschakeld: ifc.bezig, doe: () => void koppel() }] },
    {
      label: "Weergave",
      knoppen: [
        { id: "3d", label: "3D", icoon: "view.orbit", sprite: "standard", actief: weergave === "3d", doe: () => setWeergave("3d") },
        { id: "boven", label: "Bovenaanzicht", icoon: "assistant.floorplan", actief: weergave === "boven", doe: () => setWeergave("boven") },
        { id: "passend", label: "Passend", icoon: "view.fit", sprite: "standard", uitgeschakeld: weergave !== "3d", doe: () => kijker.current?.pasIn() },
        { id: "vanboven", label: "Van boven", icoon: "view.reset-camera", sprite: "standard", uitgeschakeld: weergave !== "3d", doe: () => kijker.current?.pasIn(true) },
      ],
    },
    { label: "Bouwplaats", knoppen: [{ id: "hekwerk", label: "Hekwerk om de BVZ", icoon: "draw.rectangle", sprite: "standard", titel: "Een rechthoekig hekwerk om de bouwveiligheidszone, met 1 m speling", doe: () => hekRondomRef.current() }] },
  ]);
  const hekRondomRef = useRef<() => void>(() => {});

  const zetObjecten = (lijst: BouwplaatsObject[], sleutel: string | null = null) =>
    zetBouwmodel({ ...stand.current.model, bouwplaats: { ...stand.current.model.bouwplaats, objecten: lijst } }, sleutel);
  const werkBij = (id: string, wijziging: Partial<BouwplaatsObject>, sleutel: string | null = null) =>
    zetObjecten(stand.current.model.bouwplaats.objecten.map((o) => (o.id === id ? { ...o, ...wijziging } : o)), sleutel);

  useEffect(() => {
    void zorgVoorIfc();
  }, [model.ifc]);

  useEffect(() => {
    if (weergave !== "3d" || !vak.current) return;
    let k: ModelKijker;
    try {
      k = new ModelKijker(vak.current, {
        klik: (id, punt, gid) => {
          const s = stand.current;
          if (s.plaatsen && punt) {
            const soort = soortVan(s.plaatsen);
            if (soort?.vorm === "lijn") {
              setLijnPunten([...s.lijnPunten, punt]);
            } else if (soort) {
              const o: BouwplaatsObject = { id: nieuweId(), soort: soort.id, naam: soort.naam, x: punt[0], y: punt[1], z: 0, rotatie: 0, fase: "", eigenschappen: {}, punten: [] };
              zetObjecten([...s.model.bouwplaats.objecten, o]);
              setGekozen(o.id);
              setPlaatsen(null);
            }
            return;
          }
          setGekozen(id);
          setElement(gid);
          usePve3d.getState().zet({ ruimte: gid && s.perGid.has(gid) ? gid : null });
        },
        versleept: (id, x, y, klaar) => werkBij(id, { x, y }, klaar ? null : `sleep:${id}`),
      });
    } catch {
      setMelding("Deze computer kan geen 3D-beeld tonen (WebGL ontbreekt). Het bovenaanzicht werkt wel.");
      setWeergave("boven");
      return;
    }
    kijker.current = k;
    eersteBeeld.current = false;
    return () => {
      k.ruimOp();
      kijker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weergave]);

  useEffect(() => {
    kijker.current?.zetIfc(ifc.meshes);
    if (ifc.meshes.length) kijker.current?.pasIn();
  }, [ifc.meshes, weergave]);

  useEffect(() => {
    kijker.current?.zetRuimten(ifc.ruimteMeshes, kleuren, pve3d.ruimte);
  }, [ifc.ruimteMeshes, kleuren, pve3d.ruimte, weergave]);

  useEffect(() => {
    const k = kijker.current;
    if (!k) return;
    const voorlopig = plaatsen && lijnPunten.length > 0
      ? [...objecten, { id: "__nieuw__", soort: plaatsen, naam: "", x: 0, y: 0, z: 0, rotatie: 0, fase: "", eigenschappen: {}, punten: lijnPunten }]
      : objecten;
    k.zetBouwplaats(voorlopig, analyse, gekozen);
    if (!eersteBeeld.current) {
      eersteBeeld.current = true;
      k.pasIn();
    }
  }, [objecten, analyse, gekozen, plaatsen, lijnPunten, weergave]);

  const kiesSoort = (id: string) => {
    setPlaatsen(plaatsen === id ? null : id);
    setLijnPunten([]);
    setGekozen(null);
  };

  const lijnKlaar = () => {
    const soort = soortVan(plaatsen ?? "");
    const minimaal = soort?.id === "hekwerk" || soort?.id === "bouwveiligheidszone" ? 3 : 2;
    if (soort && lijnPunten.length >= minimaal) {
      const o: BouwplaatsObject = { id: nieuweId(), soort: soort.id, naam: soort.naam, x: lijnPunten[0][0], y: lijnPunten[0][1], z: 0, rotatie: 0, fase: "", eigenschappen: {}, punten: lijnPunten };
      zetObjecten([...objecten, o]);
      setGekozen(o.id);
    }
    setPlaatsen(null);
    setLijnPunten([]);
  };

  /** Een rechthoekig hekwerk om de bouwveiligheidszone, met 1 m speling. */
  const hekRondom = () => {
    const bron = analyse?.bvzContour.length ? analyse.bvzContour : analyse?.contour ?? [];
    if (bron.length < 3) {
      setMelding("Lees eerst een IFC-model in of vul de bouwhoogte en contour in: dan is de bouwveiligheidszone bekend.");
      return;
    }
    const xs = bron.map((p) => p[0]);
    const ys = bron.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...ys) - 1, Math.max(...ys) + 1].map((v) => Math.round(v * 10) / 10);
    const o: BouwplaatsObject = { id: nieuweId(), soort: "hekwerk", naam: "Bouwhekwerk", x: x0, y: y0, z: 0, rotatie: 0, fase: "", eigenschappen: {}, punten: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] };
    zetObjecten([...objecten, o]);
    setGekozen(o.id);
  };

  hekRondomRef.current = hekRondom;

  /** Een model koppelen aan het project en gebruiken voor de bouwplaats en de toetsen. */
  const koppel = async () => {
    setMelding("");
    try {
      if (await koppelVoorBouwplaats()) eersteBeeld.current = false;
    } catch (err) {
      setMelding(`Het IFC-bestand kon niet worden gelezen: ${(err as Error).message}`);
    }
  };
  /** Een ander gekoppeld model gebruiken. */
  const gebruik = async (id: string) => {
    setMelding("");
    try {
      if (await gebruikVoorBouwplaats(id)) eersteBeeld.current = false;
      else setMelding("Het bestand van dit model is niet te lezen. Kies het opnieuw in de tab Model.");
    } catch (err) {
      setMelding(`Het IFC-bestand kon niet worden gelezen: ${(err as Error).message}`);
    }
  };
  const gebruikt = ifcModellen.find((m) => model.ifc && naamVan(m.pad) === model.ifc.bestandsnaam) ?? null;
  const andere = ifcModellen.filter((m) => m !== gebruikt);

  const f = model.feiten;
  const soortVanGekozen = object ? soortVan(object.soort) : undefined;
  const kraan = object ? analyse?.kranen.find((k) => k.id === object.id) : undefined;

  return (
    <div className="bpl-paneel">
      <div className="bpl-beeld">
        <div className="bpl-balk">
          <button className={weergave === "3d" ? "actief" : ""} onClick={() => setWeergave("3d")}>3D</button>
          <button className={weergave === "boven" ? "actief" : ""} onClick={() => setWeergave("boven")}>Bovenaanzicht</button>
          {weergave === "3d" && <button className="oa-button" onClick={() => kijker.current?.pasIn()}>Passend</button>}
          {weergave === "3d" && <button className="oa-button" onClick={() => kijker.current?.pasIn(true)}>Van boven</button>}
          {plaatsen && (
            <span className="bpl-hint">
              {soortVan(plaatsen)?.vorm === "lijn"
                ? `Klik punten voor ${soortVan(plaatsen)?.naam.toLowerCase()} (${lijnPunten.length} gezet). `
                : `Klik op het maaiveld om ${soortVan(plaatsen)?.naam.toLowerCase()} te plaatsen. `}
              {soortVan(plaatsen)?.vorm === "lijn" && <button className="oa-button" onClick={lijnKlaar}>Klaar</button>}
              <button className="oa-button" onClick={() => { setPlaatsen(null); setLijnPunten([]); }}>Annuleren</button>
            </span>
          )}
          {ifc.bezig && <span className="bpl-hint">IFC-model wordt gelezen…</span>}
        </div>
        {weergave === "3d" ? (
          <div className="bpl-3d" ref={vak} />
        ) : (
          <div className="bpl-2d">
            <Bovenaanzicht model={model} analyse={analyse} breedte={900} hoogte={640} gekozen={gekozen} onKies={setGekozen} />
          </div>
        )}
      </div>

      <aside className="bpl-zij">
        {melding && <p className="bpl-melding fout">{melding}</p>}
        <section>
          <h3>IFC-model</h3>
          {model.ifc ? (
            <>
              <p className="bpl-bestand">{model.ifc.bestandsnaam} · {model.ifc.grootte < 1024 * 1024 ? `${fmt(model.ifc.grootte / 1024, 0)} kB` : `${fmt(model.ifc.grootte / 1024 / 1024, 1)} MB`}</p>
              {f && (
                <dl className="bpl-feiten">
                  <dt>Hoogte</dt><dd>{fmt(f.hoogte_m, 2)} m</dd>
                  <dt>Bouwlagen</dt><dd>{f.bouwlagen}{f.kelder ? " + kelder" : ""}</dd>
                  <dt>Footprint</dt><dd>{fmt(f.footprint_m2, 0)} m² ({fmt(f.lengte_m)} × {fmt(f.breedte_m)} m)</dd>
                  {f.footprint_nieuw_m2 ? <><dt>Waarvan nieuw</dt><dd>{fmt(f.footprint_nieuw_m2, 0)} m² (omhullend)</dd></> : null}
                  <dt>Grootste element</dt><dd>{fmt(f.max_element_lengte_m)} m</dd>
                  <dt>Dakranden / vloersparingen</dt><dd>{f.dakranden} / {f.vloersparingen}</dd>
                </dl>
              )}
              {ifc.fout && <p className="bpl-melding fout">{ifc.fout}</p>}
              {andere.length > 0 && (
                <label className="bpl-veld">
                  <span>Ander gekoppeld model gebruiken</span>
                  <select value="" onChange={(e) => { if (e.target.value) void gebruik(e.target.value); }}>
                    <option value="" disabled>Kies een model…</option>
                    {andere.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
                  </select>
                </label>
              )}
              <div className="bpl-knoppen">
                <button className="oa-button" onClick={() => void koppel()}>Model koppelen…</button>
                <button className="oa-button" title="De bouwplaats en de toetsen gebruiken dit model niet meer; het blijft gekoppeld aan het project" onClick={() => verwijderIfc()}>Niet gebruiken</button>
              </div>
            </>
          ) : (
            <>
              <p className="bpl-uitleg">Koppel het IFC-model van het bouwwerk aan het project. Hoogte, contour en bouwlagen komen er dan uit; zonder model vult u de bouwhoogte zelf in.</p>
              {ifcModellen.length > 0 && (
                <label className="bpl-veld">
                  <span>Een gekoppeld model gebruiken</span>
                  <select value="" onChange={(e) => { if (e.target.value) void gebruik(e.target.value); }}>
                    <option value="" disabled>Kies een model…</option>
                    {ifcModellen.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
                  </select>
                </label>
              )}
              <div className="bpl-knoppen"><button className="primair" onClick={() => void koppel()}>Model koppelen…</button></div>
            </>
          )}
          <label className="bpl-veld">
            <span>Bouwhoogte (m){f?.heeft_model ? " — leeg = uit het model" : ""}</span>
            <input
              type="number"
              step="0.1"
              value={model.bouwplaats.bouwhoogteM ?? ""}
              onChange={(e) => {
                const n = getal(e.target.value);
                const { bouwhoogteM: _weg, ...rest } = model.bouwplaats;
                zetBouwmodel({ ...model, bouwplaats: n && n > 0 ? { ...rest, bouwhoogteM: n } : rest }, "bouwhoogte");
              }}
            />
          </label>
          {element && !gekozenRuimte && <p className="bpl-uitleg">Element: <code>{element}</code> · {ifc.elementen.find((e) => e.globalId === element)?.klasse}</p>}
        </section>

        <section>
          <h3>Programma van eisen en Bbl-toets in 3D</h3>
          {pveBladen.length === 0 ? (
            <p className="bpl-uitleg">Voeg een programma van eisen of een Bbl-toets op ruimten toe: dan krijgen de ruimten in het model de kleur van hun oordeel.</p>
          ) : (
            <>
              <label className="bpl-veld">
                <span>Toetsing</span>
                <select value={pveEx?.id ?? ""} onChange={(e) => pve3d.zet({ blad: e.target.value || null, ruimte: null, bouwlaag: null })}>
                  <option value="">uit</option>
                  {pveBladen.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}
                </select>
              </label>
              {pveEx && toets && (
                <>
                  {ifc.ruimteMeshes.length === 0 && (
                    <p className="bpl-uitleg">{model.ifc ? "Het IFC-model heeft geen ruimten (IfcSpace) om te kleuren." : "Lees een IFC-model met ruimten (IfcSpace) in."}</p>
                  )}
                  {ifc.ruimteMeshes.length > 0 && !toets.perRuimte.some((r) => r.globalId) && (
                    <p className="bpl-uitleg">De oppervlakteberekening heeft nog geen ruimten uit dit model. Neem ze daar over met "Ruimten uit model overnemen".</p>
                  )}
                  {bouwlagenVan(toets).length > 1 && (
                    <label className="bpl-veld">
                      <span>Bouwlaag</span>
                      <select value={pve3d.bouwlaag ?? "\u0000"} onChange={(e) => pve3d.zet({ bouwlaag: e.target.value === "\u0000" ? null : e.target.value, ruimte: null })}>
                        <option value={"\u0000"}>alle bouwlagen</option>
                        {bouwlagenVan(toets).map((l) => <option key={l} value={l}>{l || "zonder bouwlaag"}</option>)}
                      </select>
                    </label>
                  )}
                  <ul className="bpl-legenda">
                    {KLEURSOORTEN.filter((k) => telling[k] > 0).map((k) => (
                      <li key={k}><span className="bpl-kleur" style={{ background: KLEUR_3D[k] }} />{KLEUR_3D_TEKST[k]}<small>{telling[k]}</small></li>
                    ))}
                  </ul>
                  {gekozenRuimte ? (
                    <div className="bpl-ruimte">
                      <strong>{gekozenRuimte.naam}</strong>{gekozenRuimte.bouwlaag && <small> · {gekozenRuimte.bouwlaag}</small>}
                      <p>{gekozenRuimte.eisNaam ? <>{isBbl ? "Rol" : "Ruimtesoort"}: {gekozenRuimte.eisNaam}</> : "Hoort bij geen eis van het programma."}</p>
                      {gekozenRuimte.eis && (gekozenRuimte.oordeel === "niet_van_toepassing"
                        ? <p className="bpl-uitleg">{isBbl ? "Het Bbl stelt aan deze ruimte geen eis." : "Deze ruimtesoort heeft geen eis aan oppervlakte of hoogte."}</p>
                        : <OordeelLabel o={gekozenRuimte.oordeel} />)}
                      {gekozenRuimte.redenen.length > 0 && <ul>{gekozenRuimte.redenen.map((r, i) => <li key={i}>{r}</li>)}</ul>}
                    </div>
                  ) : (
                    <p className="bpl-uitleg">{isBbl ? "Klik op een ruimte voor zijn rol en oordeel. Daglicht per verblijfsgebied en het aandeel verblijfsgebied staan in de Bbl-toets." : "Klik op een ruimte voor zijn ruimtesoort en oordeel. Het oordeel gaat over oppervlakte en hoogte; kwaliteitseisen en aantallen staan in het programma."}</p>
                  )}
                  {toets.perRuimte.some((r) => r.globalId && r.oordeel === "voldoet_niet" && (pve3d.bouwlaag === null || r.bouwlaag === pve3d.bouwlaag)) && (
                    <ul className="bpl-lijst">
                      {toets.perRuimte
                        .filter((r) => r.globalId && kleursoort(r) === "voldoet_niet" && (pve3d.bouwlaag === null || r.bouwlaag === pve3d.bouwlaag))
                        .map((r) => (
                          <li key={r.ruimte} className={r.globalId === pve3d.ruimte ? "gekozen" : ""} onClick={() => pve3d.zet({ ruimte: r.globalId ?? null })}>
                            <span className="bpl-kleur" style={{ background: KLEUR_3D.voldoet_niet }} />
                            {r.naam}<small> · {r.eisNaam}</small>
                          </li>
                        ))}
                    </ul>
                  )}
                  <div className="bpl-knoppen"><button className="oa-button" onClick={() => selecteer(pveEx.id)}>{isBbl ? "Bbl-toets openen" : "Programma openen"}</button></div>
                </>
              )}
            </>
          )}
        </section>

        <section>
          <h3>Bouwplaats</h3>
          <div className="bpl-palet">
            {OBJECTSOORTEN.map((s) => (
              <button key={s.id} className={plaatsen === s.id ? "actief" : ""} title={s.omschrijving} onClick={() => kiesSoort(s.id)}>
                <span className="bpl-kleur" style={{ background: s.kleur }} />
                {s.naam}
              </button>
            ))}
          </div>
          <div className="bpl-knoppen"><button className="oa-button" onClick={hekRondom}>Hekwerk om de bouwveiligheidszone</button></div>
          {objecten.length > 0 && (
            <ul className="bpl-lijst">
              {objecten.map((o) => (
                <li key={o.id} className={o.id === gekozen ? "gekozen" : ""} onClick={() => setGekozen(o.id)}>
                  <span className="bpl-kleur" style={{ background: soortVan(o.soort)?.kleur }} />
                  {o.naam || soortVan(o.soort)?.naam}
                  {o.fase && <small> · {o.fase}</small>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {object && soortVanGekozen && (
          <section>
            <h3>{soortVanGekozen.naam}</h3>
            <label className="bpl-veld"><span>Naam</span><input value={object.naam} onChange={(e) => werkBij(object.id, { naam: e.target.value }, `naam:${object.id}`)} /></label>
            {soortVanGekozen.vorm !== "lijn" && (
              <div className="bpl-rij">
                <label className="bpl-veld"><span>x (m)</span><input type="number" step="0.5" value={object.x} onChange={(e) => werkBij(object.id, { x: getal(e.target.value) ?? 0 }, `x:${object.id}`)} /></label>
                <label className="bpl-veld"><span>y (m)</span><input type="number" step="0.5" value={object.y} onChange={(e) => werkBij(object.id, { y: getal(e.target.value) ?? 0 }, `y:${object.id}`)} /></label>
                <label className="bpl-veld"><span>Draaiing (°)</span><input type="number" step="5" value={object.rotatie} onChange={(e) => werkBij(object.id, { rotatie: getal(e.target.value) ?? 0 }, `r:${object.id}`)} /></label>
              </div>
            )}
            {soortVanGekozen.vorm === "lijn" && <p className="bpl-uitleg">{object.punten.length} punten. Teken opnieuw om de lijn te wijzigen.</p>}
            <label className="bpl-veld"><span>Fase</span><input value={object.fase} placeholder="bijvoorbeeld ruwbouw" onChange={(e) => werkBij(object.id, { fase: e.target.value }, `fase:${object.id}`)} /></label>
            {soortVanGekozen.eigenschappen.map((e) => (
              <label key={e.id} className="bpl-veld">
                <span>{e.label}{e.eenheid ? ` (${e.eenheid})` : ""}</span>
                <input
                  type="number"
                  step="any"
                  value={object.eigenschappen[e.id] ?? e.standaard}
                  onChange={(ev) => {
                    const n = getal(ev.target.value);
                    const eig = { ...object.eigenschappen };
                    if (n === null) delete eig[e.id]; else eig[e.id] = n;
                    werkBij(object.id, { eigenschappen: eig }, `eig:${object.id}:${e.id}`);
                  }}
                />
              </label>
            ))}
            {kraan && (
              <dl className="bpl-feiten">
                <dt>Draaicirkel</dt><dd>{fmt(kraan.straalM)} m</dd>
                <dt>Hijszone</dt><dd>{fmt(kraan.hijszoneM)} m</dd>
                <dt>BVZ bij hijshoogte {fmt(kraan.hijshoogteM)} m</dt><dd>{fmt(kraan.bvzHijsM)} m</dd>
                <dt>Hijsgebied{kraan.langsGevel ? " (langs gevel)" : ""}</dt><dd>{fmt(kraan.hijsgebiedM)} m</dd>
                <dt>Valgebied rond de kraan</dt><dd>{fmt(kraan.omhullendeM)} m</dd>
              </dl>
            )}
            <div className="bpl-knoppen">
              <button className="oa-button" onClick={() => { zetObjecten(objecten.filter((o) => o.id !== object.id)); setGekozen(null); }}>Verwijderen</button>
              {soortVanGekozen.vorm === "lijn" && <button className="oa-button" onClick={() => { zetObjecten(objecten.filter((o) => o.id !== object.id)); setGekozen(null); kiesSoort(object.soort); }}>Opnieuw tekenen</button>}
            </div>
          </section>
        )}

        <section>
          <h3>Toetsing bouwplaats</h3>
          {!analyse ? (
            <p className="bpl-uitleg">De rekenkern wordt geladen…</p>
          ) : (
            <>
              <dl className="bpl-feiten">
                <dt>Bouwhoogte</dt><dd>{fmt(analyse.bouwhoogteM, 2)} m</dd>
                <dt>Bouwveiligheidszone</dt><dd>{fmt(analyse.bvzM)} m</dd>
              </dl>
              <p className="bpl-bron">{analyse.bron}</p>
              <ul className="bpl-meldingen">
                {analyse.meldingen.map((m, i) => (
                  <li key={i} className={m.niveau} onClick={() => m.component && setGekozen(m.component)}>{m.tekst}</li>
                ))}
                {analyse.meldingen.length === 0 && <li className="info">Geen meldingen.</li>}
              </ul>
            </>
          )}
          {objecten.some((o) => soortVan(o.soort)?.vorm === "kraan") && eigenschap(objecten.find((o) => soortVan(o.soort)?.vorm === "kraan")!, "giek_m") > 0 && (
            <p className="bpl-uitleg">Geel: draaicirkel. Rood gestippeld: valgebied (draaicirkel + halve last + BVZ bij de hijshoogte). Oranje: bouwveiligheidszone rond het bouwwerk.</p>
          )}
        </section>
      </aside>
    </div>
  );
}
