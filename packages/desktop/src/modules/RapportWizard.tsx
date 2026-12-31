/**
 * De wizard: een rapport stap voor stap invullen. Eerst het project, dan welke hoofdstukken erin
 * komen, dan per hoofdstuk de vragen (wizardStappen.ts), en aan het eind wat nog open staat.
 *
 * Bij elke stap staan de antwoorden meteen in het blad. Je kunt dus op elk moment stoppen, en later
 * met de knop Wizard in het lint verder: wat al ingevuld is, komt dan niet terug.
 */
import KeuzePlaatjes from "../components/keuze/KeuzePlaatjes";
import { beeldenVan } from "../components/keuze/beelden";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Modal from "../components/Modal";
import { leesGetypt } from "../components/calc/invoer/velden";
import { kiesbaar } from "../rekenen/matenKiezen";
import { useMaten } from "../rekenen/matenApp";
import { veldenInGebruik } from "../model/rekenModel";
import { gewichtVelden } from "../rapport/bladKoppeling";
import BelastingCanvas from "../components/rapport/paneel/BelastingCanvas";
import "../components/rapport/RapportPanel.css";
import { inEenStap } from "../store/eenStap";
import { projectScope } from "../store/projectGegevens";
import { usePrintStore } from "../store/printStore";
import { isStandaardNaam, useProjectStore } from "../store/projectStore";
import { zetProjectBlok } from "../store/projectUitCode";
import { artikelCatalogusTekst } from "./artikelen";
import { useWizard, type WizardBegin } from "./wizardStand";
import { keuzesVan, leesbaar, leesHoofdstukken, leesStappen, metCatalogus, nodesInGebruik, pasAntwoordenToe, voorstelVoor, type Hoofdstuk, type Stap, type Vraag } from "./wizardStappen";
import WizardMaten from "./WizardMaten";
import WizardModel, { heeftBeeld } from "./WizardModel";
import "./modules.css";

interface Blad { id: string; templateId?: string; naam: string; bron: string; waarden: Readonly<Record<string, string>>; hoofdstukken: Hoofdstuk[]; stappen: Stap[]; weg: Set<number> }
type Fase = "project" | "hoofdstukken" | "algemeen" | "hoofdstuk" | "gewichten" | "maten" | "klaar";
type Scherm =
  | { soort: "project" | "gewichten" | "maten" | "klaar"; fase: Fase; sleutel: string; titel: string }
  | { soort: "hoofdstukken"; fase: Fase; sleutel: string; titel: string; blad: Blad }
  | { soort: "vragen"; fase: Fase; sleutel: string; titel: string; blad: Blad; stap: Stap };

/** Hoe de hoofdstukken van een bestek bij elkaar staan, naar het begin van hun nummer. */
const DELEN: [nummer: RegExp, nl: string, en: string][] = [
  [/^0/, "Algemeen en bouwplaats", "General and site"], [/^1/, "Grond en terrein", "Ground and site works"], [/^2/, "Constructie", "Structure"],
  [/^(?:3|50)/, "Gevel en dak", "Envelope and roof"], [/^4/, "Afbouw", "Finishes"], [/^(?:5[1-9]|[6-9])/, "Installaties", "Services"],
];

const PROJECT: [sleutel: string, nl: string, en: string, vb: string][] = [
  ["project_naam", "Naam van het project", "Project name", "Nieuwbouw woning"],
  ["project_nummer", "Projectnummer", "Project number", "2051"],
  ["opdrachtgever", "Opdrachtgever", "Client", ""],
  ["locatie", "Adres", "Address", "Havenkade 1, Voorbeeld"],
  ["gemeente", "Gemeente", "Municipality", ""],
];

export default function RapportWizard() {
  const bladen = useWizard((s) => s.bladen);
  const begin = useWizard((s) => s.begin);
  const [klaar, setKlaar] = useState<Blad[] | null>(null);
  useEffect(() => {
    let weg = false;
    setKlaar(null);
    if (!bladen) return;
    void (async () => {
      const uit: Blad[] = [];
      const samen = useWizard.getState().rapport;
      const lasten = useProjectStore.getState().rapport.belastingen;
      for (const ex of useProjectStore.getState().exemplaren.filter((e) => bladen.includes(e.id) && typeof e.source === "string")) {
        // Een bestek: de hoofdstukken die er niet in staan, zijn er weer bij te kiezen.
        const b = /^@style\s+specification\s*$/m.test(ex.source) && /^@article\b/m.test(ex.source)
          ? metCatalogus(ex.source, await artikelCatalogusTekst()) : { bron: ex.source, erbij: new Set<number>() };
        // Een gewicht dat uit een opbouw van 5.5 volgt, vraagt de stap Gewichten.
        const gewicht = samen ? gewichtVelden(lasten, ex.id) : new Set<string>();
        const stappen = leesStappen(b.bron, document.documentElement.lang || "nl")
          .map((s) => ({ ...s, vragen: s.vragen.filter((v) => v.soort !== "veld" || !gewicht.has(v.id.slice(5))) })).filter((s) => s.vragen.length);
        uit.push({ id: ex.id, templateId: ex.templateId, naam: ex.naam, bron: b.bron, waarden: ex.waarden ?? {}, hoofdstukken: leesHoofdstukken(b.bron), stappen, weg: b.erbij });
      }
      if (!weg) setKlaar(uit);
    })();
    return () => { weg = true; };
  }, [bladen]);
  return bladen && klaar ? <Inhoud key={bladen.join()} bladen={klaar} begin={begin} /> : null;
}

function Inhoud({ bladen, begin }: { bladen: Blad[]; begin: WizardBegin }) {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const T = (n: string, e: string) => (nl ? n : e);
  const sluiten = useWizard((s) => s.sluit);
  const samen = useWizard((s) => s.rapport);
  const zoekt = useMaten((s) => s.bezig);
  const gegevens = useProjectStore.getState().gegevens as Record<string, string | undefined>;
  const [project, setProject] = useState<Record<string, string>>(() => Object.fromEntries(PROJECT.map(([k]) => [k, gegevens[k] ?? ""])));
  const klasse = useProjectStore((s) => s.gegevens.CC);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const lasten = useProjectStore((s) => s.rapport.belastingen);
  const metGewichten = samen && lasten.vloerenDaken.length + lasten.wanden.length > 0;
  const [waarden, setWaarden] = useState<Record<string, Record<string, string>>>({});
  const [weg, setWeg] = useState<Record<string, Set<number>>>(() => Object.fromEntries(bladen.map((b) => [b.id, b.weg])));

  // De keuzelijsten bepalen welke velden meedoen; getallen alleen doen dat niet, en die typ je vaker.
  const keuzes = JSON.stringify(bladen.map((b) => b.stappen.flatMap((s) => s.vragen).filter((v) => v.keuzes).map((v) => waarden[b.id]?.[v.id] ?? b.waarden[v.id.slice(5)] ?? "")));
  const actief = useMemo(() => new Map(bladen.filter((b) => b.stappen.some((s) => s.vragen.some((v) => v.keuzes))).map((b) => {
    const nu = Object.fromEntries(b.stappen.flatMap((s) => s.vragen).filter((v) => v.soort === "veld").flatMap((v) => {
      const w = waarden[b.id]?.[v.id];
      return w ? [[v.id.slice(5), w.replace(",", ".")]] : [];
    }));
    return [b.id, veldenInGebruik(b.bron, { ...b.waarden, ...nu }, projectScope(useProjectStore.getState().gegevens))] as const;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [bladen, keuzes]);
  const metMaten = useMemo(() => {
    const { exemplaren } = useProjectStore.getState();
    return bladen.filter((b) => { const ex = exemplaren.find((e) => e.id === b.id); return !!ex && kiesbaar(exemplaren, ex).length > 0; });
  }, [bladen]);

  const schermen = useMemo<Scherm[]>(() => {
    const per = (fase: "algemeen" | "hoofdstuk") => bladen.flatMap((b): Scherm[] => {
      const uit = weg[b.id];
      const nodes = nodesInGebruik(b.bron, uit);
      return b.stappen.filter((s) => s.fase === fase && !uit.has(s.regel)).map((s) => ({ ...s, vragen: s.vragen.filter((v) => (v.node ? nodes.has(v.node.naam) : v.soort !== "veld" || (actief.get(b.id)?.has(v.id.slice(5)) ?? true))) })).filter((s) => s.vragen.length)
        .map((stap, i) => ({ soort: "vragen", fase, sleutel: `${b.id}:${stap.regel}:${stap.titel}:${i}`, titel: stap.titel || b.naam, blad: b, stap }));
    });
    return [
      { soort: "project", fase: "project", sleutel: "project", titel: "Project" },
      ...bladen.filter((b) => b.hoofdstukken.filter((h) => h.weglaatbaar).length > 2)
        .map((b): Scherm => ({ soort: "hoofdstukken", fase: "hoofdstukken", sleutel: `${b.id}:h`, titel: bladen.length > 1 ? b.naam : T("Welke hoofdstukken horen bij dit werk?", "Which chapters belong to this work?"), blad: b })),
      ...per("algemeen"), ...per("hoofdstuk"),
      ...(metGewichten ? [{ soort: "gewichten", fase: "gewichten", sleutel: "gewichten", titel: T("Eigen gewichten", "Self-weights") } as Scherm] : []),
      ...(metMaten.length ? [{ soort: "maten", fase: "maten", sleutel: "maten", titel: T("Maten kiezen", "Choose sizes") } as Scherm] : []),
      { soort: "klaar", fase: "klaar", sleutel: "klaar", titel: T("Overzicht", "Overview") },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bladen, weg, nl, actief, metMaten, metGewichten]);
  const FASEN: [Fase, string][] = [["project", "Project"], ["hoofdstukken", T("Hoofdstukken", "Chapters")], ["algemeen", T("Algemeen", "General")], ["hoofdstuk", samen ? T("Per onderdeel", "By part") : T("Per hoofdstuk", "By chapter")], ["gewichten", T("Gewichten", "Weights")], ["maten", T("Maten kiezen", "Choose sizes")], ["klaar", T("Overzicht", "Overview")]];

  const [nu, setNu] = useState(() => Math.max(0, begin === "project" ? 0 : schermen.findIndex((s) => s.soort === begin)));
  const scherm = schermen[Math.min(nu, schermen.length - 1)];
  const vak = useRef<HTMLDivElement>(null);
  const lijst = useRef<HTMLOListElement>(null);
  useEffect(() => {
    vak.current?.scrollTo(0, 0);
    vak.current?.querySelector<HTMLElement>(".kp [aria-checked=true], input:not([type=checkbox]), textarea")?.focus();
    lijst.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [nu]);

  // Een waarde kan ook van elders komen (hoofdstuk 5, Maten kiezen): dan telt wat er nu in het blad staat.
  const inBlad = (b: Blad, veld: string) => exemplaren.find((e) => e.id === b.id)?.waarden[veld] ?? b.waarden[veld];
  const antwoord = (b: Blad, v: Vraag) => waarden[b.id]?.[v.id] ?? (v.soort === "veld" ? inBlad(b, v.id.slice(5)) : undefined) ?? voorstelVoor(v, project);
  const foutVan = (b: Blad, v: Vraag) => {
    if (v.soort !== "veld" || v.keuzes) return "";
    const t = antwoord(b, v).trim();
    if (!t) return "";
    const g = leesGetypt({ eenheid: v.eenheid, toonEenheid: v.eenheid }, t);
    return "fout" in g || (!v.eenheid && !/^[-+]?\d*[.,]?\d+(?:e[-+]?\d+)?$/i.test(t) && !t.startsWith("#")) ? T("Vul een getal in.", "Enter a number.") : "";
  };
  const gevuld = (b: Blad, v: Vraag) => antwoord(b, v).trim() !== "" && !foutVan(b, v);
  const telling = (s: Scherm) => (s.soort !== "vragen" ? { n: 0, van: 0 } : { n: s.stap.vragen.filter((v) => gevuld(s.blad, v)).length, van: s.stap.vragen.length });
  const totaal = schermen.map(telling).reduce((a, t) => ({ n: a.n + t.n, van: a.van + t.van }), { n: 0, van: 0 });

  /** Zet alles wat er nu staat in de bladen, als één stap ongedaan te maken. */
  const bewaar = () => inEenStap(() => {
    const s = () => useProjectStore.getState();
    const veranderd: Record<string, string> = Object.fromEntries(PROJECT.map(([k]) => [k, project[k].trim()]).filter(([k, v]) => v !== (s().gegevens[k as never] ?? "")));
    const metBlok = s().exemplaren.find((e) => /^[ \t]*@project[ \t]*$/im.test(e.source));
    for (const [i, b] of bladen.entries()) {
      const ex = s().exemplaren.find((e) => e.id === b.id);
      if (!ex) continue;
      const alle: Record<string, string> = {};
      for (const v of b.stappen.flatMap((x) => x.vragen)) {
        // Een veld waar niets aan veranderd is, staat al goed in het blad.
        if (v.soort === "veld" && waarden[b.id]?.[v.id] === undefined && inBlad(b, v.id.slice(5)) !== undefined) continue;
        const a = antwoord(b, v).trim();
        if (a && !foutVan(b, v)) alle[v.id] = v.soort === "veld" ? a.replace(/^([-+]?\d*),(\d+)$/, "$1.$2") : a;
      }
      const u = pasAntwoordenToe(b.bron, { waarden: alle, weg: weg[b.id] });
      let bron = u.bron;
      // De projectgegevens staan in de rekentekst: in het blok dat er al is, anders boven aan dit rapport.
      // Een samengesteld rapport heeft rekenbladen: daar horen ze in de projectgegevens zelf.
      const heeft = metBlok ? metBlok.id === b.id : !samen && i === 0;
      if (heeft && Object.values(project).some((x) => x.trim())) bron = zetProjectBlok(bron, project);
      if (bron.trim() !== ex.source.trim()) s().zetBron(b.id, bron);
      const invoer = Object.fromEntries(Object.entries(u.waarden).filter(([k, w]) => (ex.waarden?.[k] ?? "") !== w));
      if (Object.keys(invoer).length) s().zetWaarden(b.id, invoer);
    }
    if (metBlok && !bladen.some((b) => b.id === metBlok.id) && Object.keys(veranderd).length) s().zetBron(metBlok.id, zetProjectBlok(metBlok.source, project));
    if (samen && !metBlok) for (const [k, w] of Object.entries(veranderd)) s().zetGegeven(k as Parameters<ReturnType<typeof s>["zetGegeven"]>[0], w);
    // Een project zonder eigen naam heet voortaan zoals het project.
    if (project.project_naam.trim() && isStandaardNaam(s().projectNaam)) s().zetProjectNaam(project.project_naam.trim());
  });
  // Het beeld volgt wat je typt: een halve seconde na de laatste toets staat het in het blad.
  const metBeeld = useMemo(() => new Set(samen ? bladen.filter((b) => heeftBeeld(useProjectStore.getState().exemplaren, b.id)).map((b) => b.id) : []), [bladen, samen]);
  useEffect(() => {
    if (!metBeeld.size || !Object.keys(waarden).length) return;
    const klok = window.setTimeout(bewaar, 500);
    return () => window.clearTimeout(klok);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waarden, metBeeld]);
  const naar = (i: number) => { bewaar(); setNu(Math.max(0, Math.min(i, schermen.length - 1))); };
  const sluit = () => { bewaar(); sluiten(); };
  const toonVoorbeeld = () => { sluit(); if (samen) usePrintStore.getState().toonVoorbeeld(null, "bladen"); else usePrintStore.getState().toonVoorbeeld(bladen.map((b) => b.id), "bladen"); };

  const zet = (b: Blad, v: Vraag, w: string) => setWaarden((s) => ({ ...s, [b.id]: { ...s[b.id], [v.id]: w } }));
  const laatste = nu >= schermen.length - 1;
  // Bij meer bladen hoort de naam van het onderdeel erbij: twee dakkapellen hebben dezelfde stappen.
  const volleTitel = (s: Scherm) => (bladen.length > 1 && s.soort === "vragen" && s.titel !== s.blad.naam ? `${s.blad.naam}: ${s.titel}` : s.titel);
  const inFase = schermen.map((s, i) => ({ s, i })).filter((x) => x.s.fase === scherm.fase);
  const beeldVan = scherm.soort === "vragen" ? [scherm.blad].filter((b) => metBeeld.has(b.id)) : scherm.soort === "maten" || scherm.soort === "klaar" ? bladen.filter((b) => metBeeld.has(b.id)) : [];
  const titel = bladen.length === 1 ? bladen[0].naam : samen ? bladen.map((b) => b.naam).join(", ") : T(`${bladen.length} bladen`, `${bladen.length} sheets`);

  return (
    <Modal open onClose={sluit} title={T(`Invullen — ${titel}`, `Fill in — ${titel}`)} width={Math.min(metBeeld.size ? 1360 : 1040, window.innerWidth - 32)} height="84vh" className="wizard"
      footer={<>
        <span className="wizard-voortgang"><i><b style={{ width: `${(100 * totaal.n) / Math.max(1, totaal.van)}%` }} /></i>{T(`${totaal.n} van ${totaal.van} ingevuld`, `${totaal.n} of ${totaal.van} filled in`)}</span>
        {!laatste && <button type="button" className="oa-button settings-btn settings-btn-secondary" title={T("Bewaart wat er staat; later verder met de knop Wizard in het lint", "Keeps what is there; continue later with Wizard on the ribbon")} onClick={sluit}>{T("Later verder", "Continue later")}</button>}
        <button type="button" className="oa-button settings-btn settings-btn-secondary" disabled={nu === 0 || zoekt} onClick={() => naar(nu - 1)}>{T("Vorige", "Back")}</button>
        {laatste
          ? <button type="button" className="oa-button settings-btn oa-button--primary settings-btn-primary" onClick={sluit}>{T("Naar het rapport", "Go to the report")}</button>
          : <button type="button" className="oa-button settings-btn oa-button--primary settings-btn-primary" disabled={zoekt} onClick={() => naar(nu + 1)}>{T("Volgende", "Next")}</button>}
      </>}>
      <div className={`wizard-venster${inFase.length > 1 ? "" : " zonder-lijst"}${beeldVan.length ? " met-beeld" : ""}`} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (laatste) sluit(); else naar(nu + 1); } }}>
        <ol className="wizard-fasen">
          {FASEN.filter(([f]) => schermen.some((s) => s.fase === f)).map(([f, naam], k) => {
            const t = schermen.filter((s) => s.fase === f).map(telling).reduce((a, x) => ({ n: a.n + x.n, van: a.van + x.van }), { n: 0, van: 0 });
            return (
              <li key={f}>
                <button type="button" aria-current={f === scherm.fase ? "step" : undefined} disabled={zoekt} onClick={() => naar(schermen.findIndex((s) => s.fase === f))}>
                  <b>{k + 1}</b><span>{naam}</span>{t.van > 0 && <small>{t.n}/{t.van}</small>}
                </button>
              </li>
            );
          })}
        </ol>
        {inFase.length > 1 && (
          <ol className="wizard-stappen" ref={lijst}>
            {inFase.map(({ s, i }, k) => {
              const t = telling(s);
              const ander = bladen.length > 1 && s.soort === "vragen" && (s.blad !== (inFase[k - 1]?.s as { blad?: Blad } | undefined)?.blad);
              return (
                <li key={s.sleutel}>
                  {ander && s.soort === "vragen" && <b>{s.blad.naam}</b>}
                  <button type="button" aria-current={i === nu ? "step" : undefined} className={t.van > 0 && t.n === t.van ? "vol" : ""} onClick={() => naar(i)}>
                    <span>{s.titel}</span>{t.van > 0 && <small>{t.n === t.van ? "✓" : `${t.n}/${t.van}`}</small>}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <div className="wizard-inhoud" ref={vak}>
          <h2>{scherm.soort === "project" ? T("Om welk project gaat het?", "Which project is this?") : volleTitel(scherm)}</h2>
          {scherm.soort === "project" && (
            <>
              <p>{T("Deze gegevens gelden voor het hele project. Ze komen ook op de plekken in het rapport die erom vragen.", "These apply to the whole project. They are also used where the report asks for them.")}</p>
              {PROJECT.map(([k, n, e, vb]) => (
                <label key={k} className="wizard-vraag"><span>{T(n, e)}</span>
                  <input value={project[k]} placeholder={nl ? vb : ""} onChange={(x) => setProject((s) => ({ ...s, [k]: x.target.value }))} /></label>
              ))}
              {samen && (
                <label className="wizard-vraag"><span>{T("Gevolgklasse", "Consequence class")}</span>
                  <select value={klasse ?? "2"} data-wizard="CC" onChange={(x) => inEenStap(() => { const s = useProjectStore.getState(); s.zetGegeven("CC", x.target.value); s.zetGegeven("RC", x.target.value); })}>
                    <option value="1">{T("CC1: eengezinswoning, bijgebouw, schuur", "CC1: single-family house, outbuilding, barn")}</option>
                    <option value="2">{T("CC2: appartementen, kantoor, school, winkel", "CC2: apartments, office, school, shop")}</option>
                    <option value="3">{T("CC3: hoogbouw, tribune, groot publiek gebouw", "CC3: high-rise, grandstand, large public building")}</option>
                  </select></label>
              )}
            </>
          )}
          {scherm.soort === "hoofdstukken" && <Hoofdstukken blad={scherm.blad} weg={weg[scherm.blad.id]} nl={nl} zet={(w) => setWeg((s) => ({ ...s, [scherm.blad.id]: w }))} />}
          {scherm.soort === "vragen" && <div className="wizard-vragen">{scherm.stap.vragen.map((v, i, alle) => (
            <Fragment key={v.id}>
              {v.groep && v.groep !== alle[i - 1]?.groep && <h3>{v.groep}</h3>}
              <VraagVeld v={v} beelden={v.keuzes ? beeldenVan(scherm.blad.templateId, v.id.slice(5)) : null} waarde={antwoord(scherm.blad, v)} voorstel={waarden[scherm.blad.id]?.[v.id] === undefined && !!voorstelVoor(v, project)} fout={foutVan(scherm.blad, v)} nl={nl} zet={(w) => zet(scherm.blad, v, w)} />
            </Fragment>
          ))}</div>}
          {scherm.soort === "gewichten" && (
            <>
              <p>{T("Zo zijn de gewichten opgebouwd. Een wijziging gaat meteen mee in de berekening. In het rapport staat dit in 5.5.", "This is how the weights are built up. The calculation follows every change. In the report this is section 5.5.")}</p>
              <div className="rapport-panel blijvend-venster"><BelastingCanvas /></div>
            </>
          )}
          {scherm.soort === "maten" && <WizardMaten bladen={metMaten} />}
          {scherm.soort === "klaar" && (
            <>
              <p>{totaal.n === totaal.van
                ? T("Alles is ingevuld.", "Everything is filled in.")
                : samen ? T(`${totaal.van - totaal.n} velden hebben nog de waarde van het voorbeeld. Loop ze na: de berekening gebruikt ze.`, `${totaal.van - totaal.n} fields still have the example value. Check them: the calculation uses them.`)
                : T(`Nog ${totaal.van - totaal.n} vragen open. In het rapport zijn ze gemarkeerd; klik erop om ze daar in te vullen.`, `${totaal.van - totaal.n} questions are still open. They are marked in the report; click one to fill it in there.`)}</p>
              <div className="wizard-overzicht">
                {schermen.map((s, i) => ({ s, i, t: telling(s) })).filter((x) => x.t.van > 0).map(({ s, i, t }) => (
                  <button key={s.sleutel} type="button" className={t.n === t.van ? "vol" : ""} onClick={() => naar(i)}>
                    <span>{volleTitel(s)}</span><small>{t.n === t.van ? T("klaar", "done") : T(`${t.van - t.n} open`, `${t.van - t.n} open`)}</small>
                    <i style={{ width: `${(100 * t.n) / t.van}%` }} />
                  </button>
                ))}
              </div>
              <button type="button" className="oa-button settings-btn settings-btn-secondary" onClick={toonVoorbeeld}>{T("Afdrukvoorbeeld", "Print preview")}</button>
            </>
          )}
        </div>
        {beeldVan.length > 0 && <WizardModel bladen={beeldVan} />}
      </div>
    </Modal>
  );
}

function Hoofdstukken({ blad, weg, nl, zet }: { blad: Blad; weg: Set<number>; nl: boolean; zet: (w: Set<number>) => void }) {
  const los = blad.hoofdstukken.filter((h) => h.weglaatbaar);
  const aan = los.filter((h) => !weg.has(h.regel)).length;
  const genummerd = blad.hoofdstukken.every((h) => /^\d\d /.test(h.titel));
  const groepen: [string, Hoofdstuk[]][] = genummerd
    ? DELEN.map(([c, n, e]): [string, Hoofdstuk[]] => [nl ? n : e, blad.hoofdstukken.filter((h) => c.test(h.titel))]).filter(([, l]) => l.length)
    : [["", blad.hoofdstukken]];
  return (
    <>
      <p>{nl ? "Vink uit wat niet bij dit werk hoort. Het hoofdstuk en zijn vragen vervallen dan; je kunt het hier weer aanzetten zolang de wizard open is." : "Untick what does not belong to this work. The chapter and its questions are left out; you can tick it again while the wizard is open."}</p>
      <div className="wizard-alles">
        <button type="button" onClick={() => zet(new Set())}>{nl ? "Alles aan" : "All on"}</button>
        <button type="button" onClick={() => zet(new Set(los.map((h) => h.regel)))}>{nl ? "Alles uit" : "All off"}</button>
        <small>{nl ? `${aan} van ${los.length}` : `${aan} of ${los.length}`}</small>
      </div>
      <div className="wizard-hoofdstukken">
        {groepen.map(([naam, lijst]) => (
          <fieldset key={naam}>
            {naam && <legend>{naam}</legend>}
            {lijst.map((h) => (
              <label key={h.regel} title={h.weglaatbaar ? undefined : nl ? "De rest van het blad rekent met dit hoofdstuk" : "The rest of the sheet uses this chapter"}>
                <input type="checkbox" disabled={!h.weglaatbaar} checked={!weg.has(h.regel)} onChange={(e) => { const w = new Set(weg); if (e.target.checked) w.delete(h.regel); else w.add(h.regel); zet(w); }} />
                {leesbaar(h.titel)}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </>
  );
}

function VraagVeld({ v, beelden, waarde, voorstel, fout, nl, zet }: { v: Vraag; beelden: ReturnType<typeof beeldenVan>; waarde: string; voorstel: boolean; fout: string; nl: boolean; zet: (w: string) => void }) {
  const keuzes = keuzesVan(v.vraag);
  const datum = /^(datum|date)\b/i.test(v.vraag);
  const kop = v.bij || v.vraag.charAt(0).toUpperCase() + v.vraag.slice(1);
  const id = `wizard-${v.id}`;
  if (beelden && v.keuzes) {
    return (
      <div className="wizard-vraag lang">
        <div className="wizard-plaatjes"><span>{kop}</span>{v.bij && <small>{v.vraag}</small>}</div>
        <KeuzePlaatjes naam={v.id.slice(5)} label={kop} keuzes={v.keuzes} beelden={beelden} waarde={waarde || (v.standaard ?? "")} kies={zet} />
      </div>
    );
  }
  return (
    <div className={`wizard-vraag${v.lang ? " lang" : ""}`}>
      <label htmlFor={id}><span>{kop}</span>{v.bij && <small>{v.vraag}</small>}</label>
      <div className="wizard-antwoord">
        {v.keuzes
          ? <select id={id} value={waarde || v.standaard} onChange={(e) => zet(e.target.value)}>{v.keuzes.map((k) => <option key={k.waarde} value={k.waarde}>{k.tekst}</option>)}</select>
          : v.lang
          ? <textarea id={id} rows={3} value={waarde} onChange={(e) => zet(e.target.value)} />
          : <input id={id} value={waarde} inputMode={v.soort === "veld" ? "decimal" : undefined} aria-invalid={!!fout} placeholder={v.soort === "veld" ? v.standaard : ""} onChange={(e) => zet(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.ctrlKey || e.metaKey) return;
                e.preventDefault();
                const velden = [...(e.currentTarget.closest(".wizard-inhoud")?.querySelectorAll<HTMLElement>(".wizard-vraag input, .wizard-vraag textarea") ?? [])];
                velden[velden.indexOf(e.currentTarget) + 1]?.focus();
              }} />}
        {v.eenheid && <i>{v.eenheid.replace(/\*/g, "·").replace(/\^2/g, "²").replace(/\^3/g, "³")}</i>}
        {keuzes.map((k) => <button key={k} type="button" className={waarde === k ? "gekozen" : ""} onClick={() => zet(waarde === k ? "" : k)}>{k}</button>)}
        {datum && <button type="button" onClick={() => zet(new Date().toLocaleDateString(nl ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" }))}>{nl ? "Vandaag" : "Today"}</button>}
      </div>
      {fout && <em role="alert">{fout}</em>}
      {voorstel && <small className="wizard-voorstel">{nl ? "Uit de projectgegevens" : "From the project data"}</small>}
    </div>
  );
}
