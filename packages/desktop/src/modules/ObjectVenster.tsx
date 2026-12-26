/**
 * Het venster van een besteksartikel: de code kiezen uit de lijst, de titel, en de koppeling
 * met het model. Opslaan schrijft het object in de rekentekst van het open blad.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { leesObjecten, vervangObject } from "@ifc-calc/core";
import Modal from "../components/Modal";
import { useProjectStore } from "../store/projectStore";
import { useIfcGeheugen } from "../requirements/model/ifcGeheugen";
import { useModelStand } from "../model/modelLader";
import { toonInKern } from "../model/bimKern";
import { actieveBron, artikelCatalogus, gekoppeld, leesModel, modelElementen, useObjectVenster, voegArtikelIn, type ArtikelKeuze } from "./artikelen";
import "./modules.css";

export default function ObjectVenster() {
  const { open, code } = useObjectVenster();
  return open ? <Inhoud key={code} code={code} /> : null;
}

/** `IfcWall, name=*x*, phase=new` uit elkaar, en weer samen. */
function uitKoppeling(k: string) {
  const delen = k.split(",").map((d) => d.trim()).filter(Boolean);
  const waarde = (n: string) => delen.find((d) => d.toLowerCase().startsWith(`${n}=`))?.slice(n.length + 1) ?? "";
  return { klasse: delen.find((d) => /^Ifc/i.test(d)) ?? "", naam: waarde("name"), fase: waarde("phase"), rest: delen.filter((d) => !/^(Ifc|name=|phase=)/i.test(d)) };
}

function Inhoud({ code: begin }: { code: string }) {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const T = (n: string, e: string) => (nl ? n : e);
  const sluit = useObjectVenster((s) => s.sluit);
  const zetBron = useProjectStore((s) => s.zetBron);
  const blad = useProjectStore((s) => s.exemplaren.find((e) => e.id === s.activeId));
  const bestaand = useMemo(() => leesObjecten(blad?.source ?? ""), [blad?.source]);
  const oud = bestaand.find((o) => o.code === begin);
  const [lijst, setLijst] = useState<ArtikelKeuze[]>([]);
  const [koppen, setKoppen] = useState<ReadonlyMap<string, string>>(new Map());
  const [zoek, setZoek] = useState("");
  const [code, setCode] = useState(oud?.code ?? "");
  const [titel, setTitel] = useState(oud?.titel ?? "");
  const [tekst, setTekst] = useState<string | null>(null);
  const [kop, setKop] = useState(() => uitKoppeling(oud?.eigenschappen.model ?? ""));
  const ifc = useIfcGeheugen((s) => s.elementen);
  const modellen = useModelStand((s) => s.geladen);
  const leest = useIfcGeheugen((s) => s.bezig);
  const bezig = leest || Object.values(modellen).some((m) => m.stand === "laden");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const elementen = useMemo(() => modelElementen(ifc), [ifc, modellen]);

  useEffect(() => {
    void artikelCatalogus().then((c) => { setLijst(c.artikelen); setKoppen(c.koppen); });
    void leesModel();
  }, []);

  const klassen = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of elementen) n.set(e.klasse, (n.get(e.klasse) ?? 0) + 1);
    return [...n].sort((a, b) => a[0].localeCompare(b[0]));
  }, [elementen]);
  const namen = useMemo(() => [...new Set(elementen.filter((e) => !kop.klasse || e.klasse === kop.klasse).map((e) => e.naam.replace(/:\d+$/, "")))].sort().slice(0, 400), [elementen, kop.klasse]);
  const koppeling = [kop.klasse, kop.naam && `name=${kop.naam.includes("*") ? kop.naam : `*${kop.naam}*`}`, kop.fase && `phase=${kop.fase}`, ...kop.rest].filter(Boolean).join(", ");
  const bij = useMemo(() => gekoppeld(koppeling, elementen), [koppeling, elementen]);

  const z = zoek.trim().toLowerCase();
  const gevonden = lijst.filter((a) => !z || `${a.code} ${a.titel}`.toLowerCase().includes(z));
  const geldig = /^\d\d\.\d\d\.\d{2,3}(-[a-z])?$/.test(code);
  const dubbel = bestaand.some((o) => o.code === code && o !== oud);

  const kies = (a: ArtikelKeuze) => {
    setCode(a.code);
    setTitel(a.titel);
    // Een nieuw artikel krijgt de tekst erbij; bij een bestaand alleen als dat leeg is.
    if (!oud?.tekst) setTekst(a.tekst);
  };
  const bewaar = () => {
    const nu = actieveBron();
    if (!nu || !geldig || dubbel) return;
    const was = leesObjecten(nu.source).find((o) => o.code === begin);
    const eigenschappen = { ...(was?.eigenschappen ?? {}), model: koppeling };
    if (was) zetBron(nu.id, vervangObject(nu.source, was, { ...was, code, titel, eigenschappen, tekst: tekst ?? was.tekst }));
    else zetBron(nu.id, voegArtikelIn(nu.source, { soort: "article", code, titel, eigenschappen, tekst: tekst ?? `#### 0. ${titel.toUpperCase()}\n'` }, koppen));
    sluit();
  };

  return (
    <Modal open onClose={sluit} title={oud ? T(`Artikel ${oud.code}`, `Article ${oud.code}`) : T("Nieuw artikel", "New article")} width={940} height="80vh"
      footer={<div className="object-voet">
        <span>{dubbel ? T("Deze code staat al in het bestek.", "This code is already in the specification.") : !geldig && code ? T("Een code is bijvoorbeeld 22.31.10-a.", "A code is, for example, 22.31.10-a.") : ""}</span>
        <button className="oa-button" type="button" onClick={sluit}>{T("Annuleren", "Cancel")}</button>
        <button type="button" className="primair" disabled={!geldig || dubbel} onClick={bewaar}>{T("Opslaan", "Save")}</button>
      </div>}>
      <div className="object-venster">
        <section>
          <h3>{T("Artikelcode kiezen", "Choose an article code")}</h3>
          <input autoFocus value={zoek} placeholder={T("Zoek op code of naam", "Search by code or name")} onChange={(e) => setZoek(e.target.value)} />
          <div className="object-codes">
            {gevonden.map((a) => (
              <button type="button" key={a.code} className={a.code === code ? "gekozen" : ""} onClick={() => kies(a)}>
                <b>{a.code}</b><span>{a.titel}</span>{bestaand.some((o) => o.code === a.code) && <i>{T("in bestek", "in use")}</i>}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3>{T("Artikel", "Article")}</h3>
          <label>{T("Code", "Code")}<input value={code} onChange={(e) => setCode(e.target.value.trim())} /></label>
          <label>{T("Titel", "Title")}<input value={titel} onChange={(e) => setTitel(e.target.value)} /></label>
          <h3>{T("Koppeling met het model", "Link to the model")}</h3>
          <label>{T("Soort element", "Element class")}
            <select value={kop.klasse} onChange={(e) => setKop({ ...kop, klasse: e.target.value })}>
              <option value="">{T("— geen —", "— none —")}</option>
              {klassen.map(([k, n]) => <option key={k} value={k}>{k.replace(/^Ifc/, "")} ({n})</option>)}
              {kop.klasse && !klassen.some(([k]) => k === kop.klasse) && <option value={kop.klasse}>{kop.klasse}</option>}
            </select>
          </label>
          <label>{T("Naam bevat", "Name contains")}<input list="object-namen" value={kop.naam} onChange={(e) => setKop({ ...kop, naam: e.target.value.replace(/,/g, "*") })} /></label>
          <datalist id="object-namen">{namen.map((n) => <option key={n} value={n} />)}</datalist>
          <label>{T("Fase", "Phase")}
            <select value={kop.fase} onChange={(e) => setKop({ ...kop, fase: e.target.value })}>
              <option value="">{T("alles", "all")}</option><option value="new">{T("nieuw", "new")}</option><option value="existing">{T("bestaand", "existing")}</option><option value="demolished">{T("te slopen", "demolished")}</option>
            </select>
          </label>
          <p className="object-aantal">
            {bezig ? T("Het model wordt gelezen…", "Reading the model…") : !elementen.length ? T("Het project heeft nog geen model.", "The project has no model yet.") : koppeling ? T(`${bij.length} elementen in het model`, `${bij.length} elements in the model`) : T("Niet gekoppeld", "Not linked")}
            {bij.length > 0 && <button className="oa-button" type="button" onClick={() => { const ids = bij.map((e) => e.id); sluit(); toonInKern(ids); }}>{T("Toon in 3D", "Show in 3D")}</button>}
          </p>
          <ul className="object-elementen">{bij.slice(0, 60).map((e) => <li key={e.id}>{e.naam}<small>{e.bouwlaag ?? ""}</small></li>)}</ul>
        </section>
      </div>
    </Modal>
  );
}
