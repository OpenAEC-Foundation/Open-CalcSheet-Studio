/**
 * De bestekstool: het bestek als genummerde hoofdstukken en paragrafen, met de staat van
 * hoeveelheden uit het IFC-model, de open vragen en de bestekschrijver (BestekSchrijver.tsx).
 *
 * Een bestek is een plan met de bibliotheek `bestek` (crates/ors-core/bibliotheek/bestek.toml):
 * samenstellen, vragen, statussen en koppelingen werken zoals bij elk plan. De kern geeft
 * daarnaast de nummering, de staat van hoeveelheden (aantallen per IFC-klasse en de maten die
 * het model meegeeft), voorstellen voor aantalvelden en het bestek als Markdown (bestek.rs).
 * De knoppen staan in het eigen lint van het bestek.
 */
import { useEffect, useMemo, useState } from "react";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import { useModuleLintVoor } from "../../store/moduleLint";
import { usePrintStore } from "../../store/printStore";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import { kernApi, useKern } from "../kern";
import type { BestekPost, BestekStaat, PlanComponent, PlanDocument, PlanStatus, Vraag } from "../typen";
import { ComponentKaart, PLANSTATUS_TEKST, VraagRij, usePlanContext } from "../plan/PlanEditor";
import { useIfcGeheugen, zorgVoorIfc } from "../model/ifcGeheugen";
import "../plan/PlanEditor.css";
import { BestekSchrijver, useSchrijfstand, volgendeOpen } from "./BestekSchrijver";
import "./BestekEditor.css";

export const maat = (x: number | undefined, eenheid: string) => (x === undefined ? "—" : `${x.toLocaleString("nl-NL", { maximumFractionDigits: 2 })} ${eenheid}`);

/** De staat van hoeveelheden van een bestek; null zolang de kern laadt. */
export function useBestekStaat(plan: PlanDocument | undefined): BestekStaat | null {
  const klaar = useKern((s) => s.klaar);
  const elementen = useIfcGeheugen((s) => s.elementen);
  return useMemo(() => (klaar && plan ? kernApi.bestekHoeveelheden(plan, elementen) : null), [klaar, plan, elementen]);
}

/** Projectgegevens in een inleiding; een leeg gegeven blijft zichtbaar als [naam], zoals in de paragrafen. */
export function vulGegevens(tekst: string, gegevens: Record<string, string>): string {
  return tekst.replace(/\{gegeven:([a-z_]+)\}/g, (_, n: string) => gegevens[n]?.trim() || `[${n.replace(/_/g, " ")}]`);
}

export function postTekst(posten: BestekPost[]): string {
  return posten
    .map((p) => [`${p.aantal} × ${p.klasse}`, p.lengteM !== undefined && maat(p.lengteM, "m"), p.oppervlakteM2 !== undefined && maat(p.oppervlakteM2, "m²"), p.volumeM3 !== undefined && maat(p.volumeM3, "m³")].filter(Boolean).join(" · "))
    .join("; ");
}

type Tab = "schrijver" | "paragrafen" | "staat" | "vragen";

export default function BestekEditor({ ex }: { ex: Exemplaar }) {
  const klaar = useKern((s) => s.klaar);
  const kernFout = useKern((s) => s.fout);
  const zetPlan = useProjectStore((s) => s.zetPlan);
  const zetGegevens = useProjectStore((s) => s.zetGegevens);
  const objecten = useProjectStore((s) => s.bouwmodel.bouwplaats.objecten);
  const heeftIfc = useProjectStore((s) => !!s.bouwmodel.ifc);
  const elementen = useIfcGeheugen((s) => s.elementen);
  const ctx = usePlanContext();
  const plan = ex.plan;
  // De bestekschrijver is het begin: paragraaf voor paragraaf invullen.
  const [tab, setTab] = useState<Tab>("schrijver");
  const [hoofdstuk, setHoofdstuk] = useState<string | null>(null);
  const [nietVanToepassing, setNietVanToepassing] = useState(false);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [gekozen, setGekozen] = useState<string | null>(null);

  useEffect(() => {
    if (heeftIfc) void zorgVoorIfc();
  }, [heeftIfc]);

  // Een nieuw bestek: samenstellen zodra de kern er is.
  useEffect(() => {
    if (!klaar || !plan || plan.componenten.length > 0) return;
    try {
      zetPlan(ex.id, kernApi.samenstellen(plan.bibliotheek, ctx));
    } catch (err) {
      setFout((err as Error).message);
    }
  }, [klaar, plan, ex.id, ctx, zetPlan]);

  const indeling = useMemo(() => (klaar && plan ? kernApi.bestekIndeling(plan) : null), [klaar, plan]);
  const staat = useBestekStaat(plan);
  const voorstellen = useMemo(() => (klaar && plan ? kernApi.bestekVoorstellen(plan, elementen) : []), [klaar, plan, elementen]);
  const teksten = useMemo(() => {
    if (!klaar || !plan) return new Map<string, string>();
    try {
      return new Map(kernApi.teksten(plan, ctx).map((t) => [t.id, t.tekst]));
    } catch {
      return new Map<string, string>();
    }
  }, [klaar, plan, ctx]);
  const vragen = useMemo<Vraag[]>(() => (klaar && plan ? kernApi.vragen(plan, ctx) : []), [klaar, plan, ctx]);
  const schrijfstand = useSchrijfstand(plan, ctx, elementen, klaar);
  const naarVolgende = () => {
    if (!schrijfstand) return;
    setTab("schrijver");
    setGekozen(volgendeOpen(schrijfstand, gekozen));
  };
  const voorstellenOvernemen = () => {
    if (!plan) return;
    const uit = kernApi.bestekVoorstellenOvernemen(plan, ctx, elementen);
    zet(uit.plan);
    setMelding(`${uit.overgenomen} voorstellen uit het model en de regelgeving overgenomen; controleer ze in de bestekschrijver.`);
  };

  const zet = (p: PlanDocument, sleutel: string | null = null) => {
    setFout("");
    zetPlan(ex.id, p, sleutel);
  };
  const opnieuw = () => {
    if (!plan) return;
    try {
      zet(kernApi.samenstellen(plan.bibliotheek, ctx, plan));
      setMelding("Opnieuw samengesteld: nieuwe paragrafen staan erbij, uw eigen tekst en keuzes zijn bewaard.");
    } catch (err) {
      setFout((err as Error).message);
    }
  };
  const eigenParagraaf = () => {
    if (!plan) return;
    const sectie = hoofdstuk ?? plan.secties[0]?.id ?? "algemeen";
    const c: PlanComponent = {
      id: `eigen-${Date.now().toString(36)}`, sectie, titel: "Eigen paragraaf", tekst: "", uitwerking: "Omschrijving: \nMaterialen: \nUitvoering: \nOplevering: ",
      toepassing: "ja", reden: "Zelf toegevoegd.", handmatig: true, waarden: {}, verantwoordelijke: "", status: "concept", herkomst: "gebruiker",
      koppelingen: [], eigen: true, velden: [], tags: [], bouwplaats: [], ifc: [], wanneer: [],
    };
    zet({ ...plan, componenten: [...plan.componenten, c] });
    setTab("paragrafen");
  };
  const aantallenInvullen = () => {
    if (!plan || voorstellen.length === 0) return;
    zet({
      ...plan,
      componenten: plan.componenten.map((c) => {
        const hier = voorstellen.filter((v) => v.component === c.id);
        if (!hier.length) return c;
        const waarden = { ...c.waarden };
        for (const v of hier) waarden[v.veld] = v.waarde;
        return { ...c, waarden, herkomst: "regel" as const, status: c.status === "open" ? ("voorstel" as const) : c.status };
      }),
    });
    setMelding(`${voorstellen.length} aantallen uit het model ingevuld: ${voorstellen.map((v) => v.uitleg).join("; ")}.`);
  };
  const alsMarkdown = () => {
    if (!plan) return;
    const tekst = kernApi.bestekMarkdown(plan, ctx, elementen, ex.naam);
    useProjectStore.getState().voegMarkdownToe(`${ex.naam} (tekst)`, { bestandsnaam: "", tekst });
  };

  useModuleLintVoor(ex.id, "Bestek", [
    {
      label: "Schrijven",
      knoppen: [
        { id: "schrijver", label: "Bestekschrijver", icoon: "report.template", sprite: "standard", titel: "Paragraaf voor paragraaf invullen, met bepalingen, producten en voorstellen", actief: tab === "schrijver", uitgeschakeld: !plan, doe: () => setTab("schrijver") },
        { id: "volgende", label: "Volgende open", icoon: "nav.forward", sprite: "spreadsheet", klein: true, uitgeschakeld: !schrijfstand, doe: naarVolgende },
        { id: "voorstellen", label: `Voorstellen overnemen${schrijfstand?.telling.voorstellen ? ` (${schrijfstand.telling.voorstellen})` : ""}`, icoon: "data.apply", klein: true, titel: "Lege velden vullen met voorstellen uit het model en de regelgeving", uitgeschakeld: !schrijfstand?.telling.voorstellen, doe: voorstellenOvernemen },
      ],
    },
    {
      label: "Paragrafen",
      knoppen: [
        { id: "eigen", label: "Eigen paragraaf", icoon: "file.new", titel: "Een eigen paragraaf in het gekozen hoofdstuk", uitgeschakeld: !plan, doe: eigenParagraaf },
        { id: "opnieuw", label: "Opnieuw samenstellen", icoon: "calculation.recalculate", titel: "Nieuwe bibliotheekparagrafen toevoegen en de regels opnieuw toepassen; eigen tekst en keuzes blijven staan.", uitgeschakeld: !klaar, doe: opnieuw },
        { id: "goed", label: "Alles gecontroleerd", icoon: "status.success", titel: "Zet alle beoordeelde paragrafen op gecontroleerd.", uitgeschakeld: !klaar, doe: () => plan && zet(kernApi.keurGoed(plan)) },
      ],
    },
    {
      label: "Model",
      knoppen: [
        { id: "aantallen", label: "Aantallen uit model", icoon: "calc.quantities-visible", titel: voorstellen.length ? voorstellen.map((v) => v.uitleg).join("; ") : "Geen lege aantalvelden met elementen in het model", uitgeschakeld: voorstellen.length === 0, doe: aantallenInvullen },
        { id: "staat", label: "Staat van hoeveelheden", icoon: "data.table", sprite: "standard", actief: tab === "staat", doe: () => setTab(tab === "staat" ? "paragrafen" : "staat") },
        { id: "model", label: "Model en bouwplaats", icoon: "view.orbit", sprite: "standard", doe: () => useProjectStore.getState().selecteer(BOUWMODEL_ID) },
      ],
    },
    {
      label: "Uitvoer",
      knoppen: [
        { id: "voorbeeld", label: "Afdrukvoorbeeld", icoon: "view.report-preview", sprite: "standard", doe: () => usePrintStore.getState().toonVoorbeeld([ex.id], "bladen") },
        { id: "markdown", label: "Als Markdown-blad", icoon: "file.export", titel: "Het bestek als bewerkbaar Markdown-blad in het project, met de staat van hoeveelheden", uitgeschakeld: !klaar, doe: alsMarkdown },
      ],
    },
  ]);

  if (!plan) return <div className="plan-editor"><p>Dit blad bevat geen bestek.</p></div>;
  if (!klaar || !indeling || !staat) return <div className="plan-editor"><p>{kernFout ? `De rekenkern kon niet laden: ${kernFout}` : "De rekenkern wordt geladen…"}</p></div>;

  const werkBij = (id: string, w: Partial<PlanComponent>, sleutel: string | null = null, inhoud = true) =>
    zet({
      ...plan,
      componenten: plan.componenten.map((c) => {
        if (c.id !== id) return c;
        const nieuw = { ...c, ...w };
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
  const zetStatus = (status: PlanStatus) => {
    try {
      const revisie = status === "definitief" || status === "ingediend"
        ? { versie: String.fromCharCode(65 + plan.revisies.length), datum: new Date().toISOString().slice(0, 10), omschrijving: PLANSTATUS_TEKST[status] }
        : undefined;
      zet(kernApi.zetStatus(plan, status, ctx, revisie));
    } catch (err) {
      setFout((err as Error).message);
    }
  };

  const nummerVan = new Map(indeling.paragrafen.map((p) => [p.component, p.nummer]));
  const postenVan = (id: string) => staat.posten.filter((p) => p.component === id);
  const open = plan.componenten.filter((c) => c.toepassing === "onbekend").length;

  return (
    <div className="plan-editor bestek-editor">
      <header className="plan-kop">
        <div>
          <h2>{ex.naam}</h2>
          <p className="plan-sub">
            {indeling.hoofdstukken.filter((h) => h.paragrafen > 0).length} hoofdstukken · {indeling.paragrafen.length} paragrafen · {open} nog te beoordelen · {vragen.length} open vragen
            {staat.heeftModel ? ` · ${staat.posten.length} posten uit het model` : " · geen IFC-model"}
          </p>
        </div>
        <div className="plan-acties">
          <label>
            Status{" "}
            <select value={plan.status} onChange={(e) => zetStatus(e.target.value as PlanStatus)}>
              {(Object.keys(PLANSTATUS_TEKST) as PlanStatus[]).map((s) => <option key={s} value={s}>{PLANSTATUS_TEKST[s]}</option>)}
            </select>
          </label>
        </div>
      </header>
      {fout && <p className="plan-fout">{fout}</p>}
      {melding && <p className="plan-sub bestek-melding">{melding}</p>}
      <nav className="bestek-tabs">
        {(["schrijver", "paragrafen", "staat", "vragen"] as Tab[]).map((x) => (
          <button key={x} className={tab === x ? "actief" : ""} onClick={() => setTab(x)}>
            {{ schrijver: schrijfstand ? `Bestekschrijver (${Math.round(schrijfstand.voortgang * 100)}%)` : "Bestekschrijver", paragrafen: "Paragrafen", staat: `Staat van hoeveelheden (${staat.posten.length})`, vragen: `Vragen (${vragen.length})` }[x]}
          </button>
        ))}
        {tab === "paragrafen" && (
          <label className="plan-sub"><input type="checkbox" checked={nietVanToepassing} onChange={(e) => setNietVanToepassing(e.target.checked)} /> ook wat niet van toepassing is</label>
        )}
      </nav>

      <div className="plan-indeling">
        <nav className="plan-secties">
          <button className={!hoofdstuk ? "actief" : ""} onClick={() => setHoofdstuk(null)}>Alle hoofdstukken</button>
          {indeling.hoofdstukken.map((h) => {
            const opeen = plan.componenten.filter((c) => c.sectie === h.sectie && c.toepassing === "onbekend").length;
            return (
              <button key={h.sectie} className={hoofdstuk === h.sectie ? "actief" : ""} onClick={() => { setHoofdstuk(h.sectie); if (tab !== "schrijver") setTab("paragrafen"); }}>
                <span><b className="bestek-nr">{h.nummer}</b> {h.titel}</span>
                <small>{h.paragrafen}{opeen ? ` · ${opeen} ?` : ""}</small>
              </button>
            );
          })}
        </nav>

        <main className="plan-inhoud">
          {tab === "paragrafen" && indeling.hoofdstukken.filter((h) => !hoofdstuk || h.sectie === hoofdstuk).map((h) => {
            const sectie = plan.secties.find((s) => s.id === h.sectie);
            const comps = plan.componenten
              .filter((c) => c.sectie === h.sectie && (c.toepassing !== "nee" || nietVanToepassing))
              .sort((a, b) => (nummerVan.get(a.id) ?? "zz").localeCompare(nummerVan.get(b.id) ?? "zz"));
            if (comps.length === 0 && hoofdstuk !== h.sectie) return null;
            return (
              <section key={h.sectie} className="plan-sectie">
                <h3><span className="bestek-nr">{h.nummer}</span> {h.titel}</h3>
                {sectie?.inleiding && <p className="plan-inleiding">{vulGegevens(sectie.inleiding, ctx.gegevens)}</p>}
                {comps.map((c) => {
                  const posten = postenVan(c.id);
                  return (
                    <ComponentKaart
                      key={c.id}
                      c={c}
                      nummer={nummerVan.get(c.id)}
                      tekst={teksten.get(c.id) ?? c.tekst}
                      objecten={objecten}
                      elementen={elementen}
                      onWijzig={(w, sleutel, inhoud) => werkBij(c.id, w, sleutel, inhoud)}
                      onVerwijder={c.eigen ? () => zet({ ...plan, componenten: plan.componenten.filter((x) => x.id !== c.id) }) : undefined}
                      extra={posten.length > 0 ? <p className="bestek-hoeveelheid">Uit het model: {postTekst(posten)}{posten.some((p) => p.bron === "gekoppeld") ? " (gekoppelde elementen)" : ""}</p> : undefined}
                    />
                  );
                })}
              </section>
            );
          })}

          {tab === "schrijver" && schrijfstand && (
            <BestekSchrijver
              plan={plan}
              stand={schrijfstand}
              ctx={ctx}
              elementen={elementen}
              teksten={teksten}
              gekozen={gekozen}
              kies={setGekozen}
              hoofdstuk={hoofdstuk}
              zet={zet}
              werkBij={werkBij}
              melding={setMelding}
              fout={setFout}
            />
          )}

          {tab === "staat" && (
            <section className="plan-sectie">
              <h3>Staat van hoeveelheden</h3>
              {staat.meldingen.length > 0 && <ul className="plan-meldingen">{staat.meldingen.map((m, i) => <li key={i} className={m.niveau}>{m.tekst}</li>)}</ul>}
              {staat.posten.length > 0 ? (
                <table className="bestek-staat">
                  <thead><tr><th>Nr</th><th>Paragraaf</th><th>IFC-klasse</th><th className="getal">Aantal</th><th className="getal">Lengte</th><th className="getal">Oppervlakte</th><th className="getal">Volume</th><th>Bron</th></tr></thead>
                  <tbody>
                    {staat.posten.map((p) => (
                      <tr key={`${p.component}-${p.klasse}`}>
                        <td>{p.nummer}</td>
                        <td>{p.titel}</td>
                        <td>{p.klasse}</td>
                        <td className="getal">{p.aantal}</td>
                        <td className="getal">{maat(p.lengteM, "m")}</td>
                        <td className="getal">{maat(p.oppervlakteM2, "m²")}</td>
                        <td className="getal">{maat(p.volumeM3, "m³")}</td>
                        <td className="plan-sub">{p.bron === "gekoppeld" ? "gekoppeld" : "hele klasse"}{p.metMaten < p.aantal ? ` · ${p.metMaten} met maten` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="plan-sub">{staat.heeftModel ? "Geen paragraaf van toepassing noemt een IFC-klasse die in het model staat." : "Lees in Model en bouwplaats een IFC-model in: dan komen hier de aantallen en maten per paragraaf."}</p>
              )}
              {voorstellen.length > 0 && (
                <p><button className="oa-button" onClick={aantallenInvullen}>{voorstellen.length} aantallen uit het model invullen</button> <span className="plan-sub">{voorstellen.map((v) => v.uitleg).join("; ")}</span></p>
              )}
            </section>
          )}

          {tab === "vragen" && (
            <section className="plan-vragen">
              {vragen.length === 0 && <p className="plan-sub">Geen open vragen.</p>}
              {vragen.slice(0, 60).map((v) => <VraagRij key={v.id} vraag={v} titel={plan.componenten.find((c) => c.id === v.component)?.titel} onAntwoord={(a) => beantwoord(v, a)} />)}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
