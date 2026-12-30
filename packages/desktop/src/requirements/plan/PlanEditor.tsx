/**
 * De editor van een plan (BLVC, V&G, bestek).
 *
 * Een plan is een lijst componenten uit een bibliotheek, per sectie. Per component kiest
 * u of hij van toepassing is, vult u de velden in, past u de tekst aan, zet u een
 * verantwoordelijke en een status, en koppelt u hem aan bouwplaatsobjecten of
 * modelelementen. Samenstellen, vragen, controles en statusregels komen uit de
 * Rust-kern (requirements/kern.ts); eigen tekst wordt nooit overschreven.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { kernApi, useKern } from "../kern";
import type { ComponentStatus, Context, PlanComponent, PlanDocument, PlanStatus, Toepassing, Vraag } from "../typen";
import { soortVan } from "../../store/modelIfcx";
import { useIfcGeheugen, zorgVoorIfc } from "../model/ifcGeheugen";
import { useModuleLintVoor } from "../../store/moduleLint";
import { usePrintStore } from "../../store/printStore";
import { PLAN_NAMEN } from "../../store/planBlad";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import "./PlanEditor.css";

export const STATUS_TEKST: Record<ComponentStatus, string> = {
  open: "Open",
  voorstel: "Voorstel",
  concept: "Concept",
  gecontroleerd: "Gecontroleerd",
  definitief: "Definitief",
};
export const PLANSTATUS_TEKST: Record<PlanStatus, string> = {
  concept: "Concept",
  ter_beoordeling: "Ter beoordeling",
  definitief: "Definitief",
  ingediend: "Ingediend",
};
const HERKOMST_TEKST = { bibliotheek: "uit de bibliotheek", regel: "door een regel", ai: "door de AI-assistent", gebruiker: "door u" } as const;

/** De context van een plan: projectgegevens en feiten uit het model. */
export function usePlanContext(): Context {
  const gegevens = useProjectStore((s) => s.gegevens);
  const feiten = useProjectStore((s) => s.bouwmodel.feiten);
  return useMemo(() => ({ gegevens: gegevens as Record<string, string>, feiten: feiten ?? null }), [gegevens, feiten]);
}

type Filter = "alle" | "ja" | "open" | "nee";

const vandaag = () => new Date().toISOString().slice(0, 10);

export default function PlanEditor({ ex }: { ex: Exemplaar }) {
  const klaar = useKern((s) => s.klaar);
  const kernFout = useKern((s) => s.fout);
  const zetPlan = useProjectStore((s) => s.zetPlan);
  const zetGegevens = useProjectStore((s) => s.zetGegevens);
  const objecten = useProjectStore((s) => s.bouwmodel.bouwplaats.objecten);
  const heeftIfc = useProjectStore((s) => !!s.bouwmodel.ifc);
  const elementen = useIfcGeheugen((s) => s.elementen);
  const ctx = usePlanContext();
  const plan = ex.plan;
  const [filter, setFilter] = useState<Filter>("alle");
  const [sectie, setSectie] = useState<string | null>(null);
  const [fout, setFout] = useState("");
  const [vragenOpen, setVragenOpen] = useState(true);

  const opnieuw = () => {
    if (!plan || !klaar) return;
    try {
      zetPlan(ex.id, kernApi.samenstellen(plan.bibliotheek, ctx, plan));
    } catch (err) {
      setFout((err as Error).message);
    }
  };
  const eigenToevoegen = (sectieId: string) => {
    if (!plan) return;
    const id = `eigen-${Date.now().toString(36)}`;
    const c: PlanComponent = {
      id, sectie: sectieId, titel: "Eigen onderdeel", tekst: "", uitwerking: "", toepassing: "ja", reden: "Zelf toegevoegd.", handmatig: true,
      waarden: {}, verantwoordelijke: "", status: "concept", herkomst: "gebruiker", koppelingen: [], eigen: true, velden: [], tags: [], bouwplaats: [], ifc: [], wanneer: [],
    };
    zetPlan(ex.id, { ...plan, componenten: [...plan.componenten, c] });
  };
  useModuleLintVoor(ex.id, plan ? PLAN_NAMEN[plan.bibliotheek] ?? "Plan" : "Plan", [
    {
      label: "Plan",
      knoppen: [
        { id: "opnieuw", label: "Opnieuw samenstellen", icoon: "calculation.recalculate", titel: "Nieuwe bibliotheekonderdelen toevoegen en regels opnieuw toepassen. Uw eigen tekst, velden en keuzes blijven staan.", uitgeschakeld: !klaar, doe: opnieuw },
        { id: "goed", label: "Alles gecontroleerd", icoon: "status.success", titel: "Zet alle beoordeelde onderdelen op gecontroleerd.", uitgeschakeld: !klaar, doe: () => plan && zetPlan(ex.id, kernApi.keurGoed(plan)) },
        { id: "eigen", label: "Eigen onderdeel", icoon: "file.new", titel: "Een eigen onderdeel in de gekozen sectie", uitgeschakeld: !plan?.secties.length, doe: () => plan && eigenToevoegen(sectie ?? plan.secties[0].id) },
      ],
    },
    { label: "Bouwplaats", knoppen: [{ id: "model", label: "Model en bouwplaats", icoon: "view.orbit", sprite: "standard", doe: () => useProjectStore.getState().selecteer(BOUWMODEL_ID) }] },
    { label: "Uitvoer", knoppen: [{ id: "voorbeeld", label: "Afdrukvoorbeeld", icoon: "view.report-preview", sprite: "standard", doe: () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen") }] },
  ]);

  useEffect(() => {
    if (heeftIfc) void zorgVoorIfc();
  }, [heeftIfc]);

  // Een nieuw plan: samenstellen zodra de kern er is.
  useEffect(() => {
    if (!klaar || !plan || plan.componenten.length > 0) return;
    try {
      zetPlan(ex.id, kernApi.samenstellen(plan.bibliotheek, ctx));
    } catch (err) {
      setFout((err as Error).message);
    }
  }, [klaar, plan, ex.id, ctx, zetPlan]);

  const teksten = useMemo(() => {
    if (!klaar || !plan) return new Map<string, string>();
    try {
      return new Map(kernApi.teksten(plan, ctx).map((t) => [t.id, t.tekst]));
    } catch {
      return new Map<string, string>();
    }
  }, [klaar, plan, ctx]);
  const vragen = useMemo<Vraag[]>(() => (klaar && plan ? kernApi.vragen(plan, ctx) : []), [klaar, plan, ctx]);
  const meldingen = useMemo(() => (klaar && plan ? kernApi.controleer(plan) : []), [klaar, plan]);
  const bibliotheek = useMemo(() => {
    if (!klaar || !plan) return null;
    try {
      return kernApi.bibliotheek(plan.bibliotheek);
    } catch {
      return null;
    }
  }, [klaar, plan]);

  if (!plan) return <div className="plan-editor"><p>Dit blad bevat geen plan.</p></div>;
  if (!klaar) return <div className="plan-editor"><p>{kernFout ? `De rekenkern kon niet laden: ${kernFout}` : "De rekenkern wordt geladen…"}</p></div>;

  const zet = (p: PlanDocument, sleutel: string | null = null) => {
    setFout("");
    zetPlan(ex.id, p, sleutel);
  };
  const werkBij = (id: string, w: Partial<PlanComponent>, sleutel: string | null = null, inhoud = true) =>
    zet({
      ...plan,
      componenten: plan.componenten.map((c) => {
        if (c.id !== id) return c;
        const nieuw = { ...c, ...w };
        // Wie iets aanpast, maakt er een concept van; een hogere status zakt terug.
        if (inhoud && !("status" in w)) {
          nieuw.herkomst = "gebruiker";
          if (nieuw.status !== "concept") nieuw.status = "concept";
        }
        return nieuw;
      }),
    }, sleutel);

  const beantwoord = (v: Vraag, antwoord: string) => {
    if (!antwoord.trim()) return;
    try {
      const uit = kernApi.beantwoord(plan, ctx, v.id, antwoord);
      if (Object.keys(uit.gegevens).length) zetGegevens(uit.gegevens);
      if (uit.plan) zet(uit.plan);
    } catch (err) {
      setFout((err as Error).message);
    }
  };

  const zetPlanStatus = (status: PlanStatus) => {
    try {
      const revisie = status === "definitief" || status === "ingediend"
        ? { versie: String.fromCharCode(65 + plan.revisies.length), datum: vandaag(), omschrijving: PLANSTATUS_TEKST[status] }
        : undefined;
      zet(kernApi.zetStatus(plan, status, ctx, revisie));
    } catch (err) {
      setFout((err as Error).message);
    }
  };

  const telling = (s: string) => {
    const lijst = plan.componenten.filter((c) => c.sectie === s);
    return { ja: lijst.filter((c) => c.toepassing === "ja").length, open: lijst.filter((c) => c.toepassing === "onbekend").length, totaal: lijst.length };
  };
  const zichtbaar = plan.componenten.filter((c) =>
    (!sectie || c.sectie === sectie) &&
    (filter === "alle" || (filter === "ja" && c.toepassing === "ja") || (filter === "nee" && c.toepassing === "nee") || (filter === "open" && (c.toepassing === "onbekend" || c.status === "open" || c.status === "voorstel"))),
  );
  const totaal = { ja: plan.componenten.filter((c) => c.toepassing === "ja").length, open: plan.componenten.filter((c) => c.toepassing === "onbekend").length };

  return (
    <div className="plan-editor">
      <header className="plan-kop">
        <div>
          <h2>{ex.naam}</h2>
          <p className="plan-sub">
            {bibliotheek?.naam ?? plan.bibliotheek} · bibliotheek {plan.bibliotheekVersie || bibliotheek?.versie} · {totaal.ja} van toepassing · {totaal.open} nog te beoordelen · {vragen.length} open vragen
          </p>
        </div>
        <div className="plan-acties">
          <label>
            Status{" "}
            <select value={plan.status} onChange={(e) => zetPlanStatus(e.target.value as PlanStatus)}>
              {(Object.keys(PLANSTATUS_TEKST) as PlanStatus[]).map((s) => <option key={s} value={s}>{PLANSTATUS_TEKST[s]}</option>)}
            </select>
          </label>
        </div>
      </header>
      {fout && <p className="plan-fout">{fout}</p>}
      {plan.revisies.length > 0 && (
        <p className="plan-sub">Revisies: {plan.revisies.map((r) => `${r.versie} ${r.datum} ${r.omschrijving}`).join(" · ")}</p>
      )}

      <div className="plan-indeling">
        <nav className="plan-secties">
          <button className={!sectie ? "actief" : ""} onClick={() => setSectie(null)}>Alle secties</button>
          {plan.secties.map((s) => {
            const t = telling(s.id);
            return (
              <button key={s.id} className={sectie === s.id ? "actief" : ""} onClick={() => setSectie(s.id)}>
                <span>{s.titel}</span>
                <small>{t.ja}/{t.totaal}{t.open ? ` · ${t.open} ?` : ""}</small>
              </button>
            );
          })}
          <div className="plan-filter">
            {(["alle", "ja", "open", "nee"] as Filter[]).map((f) => (
              <button key={f} className={filter === f ? "actief" : ""} onClick={() => setFilter(f)}>
                {{ alle: "Alles", ja: "Van toepassing", open: "Te doen", nee: "N.v.t." }[f]}
              </button>
            ))}
          </div>
        </nav>

        <main className="plan-inhoud">
          {vragen.length > 0 && (
            <section className="plan-vragen">
              <h3 onClick={() => setVragenOpen(!vragenOpen)}>{vragenOpen ? "▾" : "▸"} Open vragen ({vragen.length})</h3>
              {vragenOpen && vragen.slice(0, 40).map((v) => <VraagRij key={v.id} vraag={v} titel={plan.componenten.find((c) => c.id === v.component)?.titel} onAntwoord={(a) => beantwoord(v, a)} />)}
              {vragenOpen && vragen.length > 40 && <p className="plan-sub">En nog {vragen.length - 40} vragen; beantwoord eerst deze.</p>}
            </section>
          )}
          {meldingen.filter((m) => m.niveau !== "info").length > 0 && (
            <ul className="plan-meldingen">
              {meldingen.filter((m) => m.niveau !== "info").map((m, i) => <li key={i} className={m.niveau}>{m.tekst}</li>)}
            </ul>
          )}

          {plan.secties.filter((s) => !sectie || s.id === sectie).map((s) => {
            const comps = zichtbaar.filter((c) => c.sectie === s.id);
            if (comps.length === 0 && sectie !== s.id) return null;
            return (
              <section key={s.id} className="plan-sectie">
                <h3>{s.titel}</h3>
                {s.inleiding && <p className="plan-inleiding">{s.inleiding}</p>}
                {comps.map((c) => (
                  <ComponentKaart
                    key={c.id}
                    c={c}
                    tekst={teksten.get(c.id) ?? c.tekst}
                    objecten={objecten}
                    elementen={elementen}
                    onWijzig={(w, sleutel, inhoud) => werkBij(c.id, w, sleutel, inhoud)}
                    onVerwijder={c.eigen ? () => zet({ ...plan, componenten: plan.componenten.filter((x) => x.id !== c.id) }) : undefined}
                  />
                ))}
                <button className="plan-eigen" onClick={() => eigenToevoegen(s.id)}>+ Eigen onderdeel in {s.titel.toLowerCase()}</button>
              </section>
            );
          })}
        </main>
      </div>
    </div>
  );
}

export function VraagRij({ vraag, titel, onAntwoord }: { vraag: Vraag; titel?: string; onAntwoord: (a: string) => void }) {
  const [w, setW] = useState("");
  const keuzes = vraag.soort === "keuze" && vraag.opties?.length ? vraag.opties : null;
  return (
    <div className="plan-vraag">
      <div>
        <span>{vraag.tekst}</span>
        {titel && vraag.veld && <small> — {titel}</small>}
      </div>
      {keuzes ? (
        <div className="plan-keuzes">{keuzes.map((o) => <button key={o} onClick={() => onAntwoord(o)}>{o}</button>)}</div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); onAntwoord(w); setW(""); }}>
          <input value={w} type={vraag.soort === "getal" ? "number" : vraag.soort === "datum" ? "date" : "text"} step="any" onChange={(e) => setW(e.target.value)} />
          <button className="oa-button" type="submit" disabled={!w.trim()}>Opslaan</button>
        </form>
      )}
    </div>
  );
}

const TOEPASSING: { w: Toepassing; label: string }[] = [
  { w: "ja", label: "Van toepassing" },
  { w: "nee", label: "N.v.t." },
  { w: "onbekend", label: "?" },
];

export function ComponentKaart({ c, tekst, objecten, elementen, onWijzig, onVerwijder, nummer, extra }: {
  c: PlanComponent;
  tekst: string;
  objecten: { id: string; soort: string; naam: string }[];
  elementen: { globalId: string; klasse: string }[];
  onWijzig: (w: Partial<PlanComponent>, sleutel?: string | null, inhoud?: boolean) => void;
  onVerwijder?: () => void;
  /** Het paragraafnummer in een bestek. */
  nummer?: string;
  /** Iets extra's onder de reden, zoals de hoeveelheden uit het model. */
  extra?: ReactNode;
}) {
  const [bewerk, setBewerk] = useState(false);
  const [open, setOpen] = useState(false);
  const passend = objecten.filter((o) => c.bouwplaats.includes(o.soort));
  const ifcPassend = c.ifc.length ? elementen.filter((e) => c.ifc.some((k) => k.toLowerCase() === e.klasse.toLowerCase())) : [];
  const ifcGekoppeld = c.koppelingen.filter((k) => ifcPassend.some((e) => e.globalId === k)).length;
  return (
    <article className={`plan-comp toepassing-${c.toepassing} status-${c.status}`}>
      <header>
        <button className="plan-comp-titel" onClick={() => setOpen(!open)}>{open ? "▾" : "▸"} {nummer ? `${nummer} ` : ""}{c.titel}</button>
        <div className="plan-toepassing">
          {TOEPASSING.map((t) => (
            <button key={t.w} className={c.toepassing === t.w ? "actief" : ""} onClick={() => onWijzig({ toepassing: t.w, handmatig: true, reden: "Zelf gekozen." })}>{t.label}</button>
          ))}
        </div>
        <select className="plan-status" value={c.status} onChange={(e) => onWijzig({ status: e.target.value as ComponentStatus }, null, false)}>
          {(Object.keys(STATUS_TEKST) as ComponentStatus[]).map((s) => <option key={s} value={s}>{STATUS_TEKST[s]}</option>)}
        </select>
      </header>
      {c.toepassing !== "nee" && <p className="plan-tekst">{tekst || <em>Nog geen tekst.</em>}</p>}
      <p className="plan-reden">{c.reden} {c.herkomst !== "bibliotheek" && `Laatst ${HERKOMST_TEKST[c.herkomst]}.`}{c.bron ? ` Bron: ${c.bron}.` : ""}</p>
      {extra}
      {open && (
        <div className="plan-details">
          {c.risico && (
            <dl className="plan-risico">
              <dt>Fase</dt><dd>{c.risico.fase}</dd>
              <dt>Categorie</dt><dd>{c.risico.categorie}</dd>
              <dt>Gevaar</dt><dd>{c.risico.gevaar}</dd>
              <dt>Maatregel in het ontwerp</dt><dd>{c.risico.maatregel_ontwerp}</dd>
              <dt>Restrisico en maatregel uitvoering</dt><dd>{c.risico.restrisico}</dd>
            </dl>
          )}
          {c.velden.map((v) => (
            <label key={v.id} className="plan-veld">
              <span>{v.label}{v.eenheid ? ` (${v.eenheid})` : ""}{v.verplicht ? " *" : ""}</span>
              {v.soort === "keuze" ? (
                <select value={c.waarden[v.id] ?? ""} onChange={(e) => onWijzig({ waarden: { ...c.waarden, [v.id]: e.target.value } }, `veld:${c.id}:${v.id}`)}>
                  <option value="">Kies…</option>
                  {(v.opties ?? []).map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : v.soort === "langetekst" ? (
                <textarea rows={3} value={c.waarden[v.id] ?? ""} onChange={(e) => onWijzig({ waarden: { ...c.waarden, [v.id]: e.target.value } }, `veld:${c.id}:${v.id}`)} />
              ) : (
                <input type={v.soort === "getal" ? "number" : v.soort === "datum" ? "date" : "text"} step="any" value={c.waarden[v.id] ?? ""} placeholder={v.vraag} onChange={(e) => onWijzig({ waarden: { ...c.waarden, [v.id]: e.target.value } }, `veld:${c.id}:${v.id}`)} />
              )}
            </label>
          ))}
          <label className="plan-veld">
            <span>Verantwoordelijke</span>
            <input value={c.verantwoordelijke} onChange={(e) => onWijzig({ verantwoordelijke: e.target.value }, `verantw:${c.id}`)} />
          </label>
          {c.eigen && (
            <label className="plan-veld">
              <span>Titel</span>
              <input value={c.titel} onChange={(e) => onWijzig({ titel: e.target.value }, `titel:${c.id}`)} />
            </label>
          )}
          {bewerk || c.eigen ? (
            <label className="plan-veld">
              <span>Eigen tekst (plaatshouders als {"{veld}"} en {"{gegeven:gemeente}"} blijven werken)</span>
              <textarea rows={5} value={c.uitwerking ?? c.tekst} onChange={(e) => onWijzig({ uitwerking: e.target.value }, `tekst:${c.id}`)} />
            </label>
          ) : null}
          <div className="plan-knoppen">
            {!c.eigen && <button className="oa-button" onClick={() => setBewerk(!bewerk)}>{bewerk ? "Klaar met tekst" : "Tekst aanpassen"}</button>}
            {c.uitwerking !== undefined && !c.eigen && <button className="oa-button" onClick={() => onWijzig({ uitwerking: undefined })}>Bibliotheektekst terugzetten</button>}
            {onVerwijder && <button className="oa-button" onClick={onVerwijder}>Verwijderen</button>}
          </div>
          {(passend.length > 0 || ifcPassend.length > 0) && (
            <div className="plan-koppelingen">
              <span>Koppelingen</span>
              {passend.map((o) => (
                <label key={o.id}>
                  <input
                    type="checkbox"
                    checked={c.koppelingen.includes(o.id)}
                    onChange={(e) => onWijzig({ koppelingen: e.target.checked ? [...c.koppelingen, o.id] : c.koppelingen.filter((k) => k !== o.id) }, null, false)}
                  />
                  {o.naam || soortVan(o.soort)?.naam}
                </label>
              ))}
              {ifcPassend.length > 0 && (
                <label>
                  <input
                    type="checkbox"
                    checked={ifcGekoppeld === ifcPassend.length}
                    onChange={(e) => {
                      const zonder = c.koppelingen.filter((k) => !ifcPassend.some((x) => x.globalId === k));
                      onWijzig({ koppelingen: e.target.checked ? [...zonder, ...ifcPassend.map((x) => x.globalId)] : zonder }, null, false);
                    }}
                  />
                  {ifcPassend.length} modelelementen ({[...new Set(ifcPassend.map((e) => e.klasse))].join(", ")})
                </label>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
