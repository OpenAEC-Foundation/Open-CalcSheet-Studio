/**
 * Een quickscan op papier. Voor stikstof: de conclusie, het project en het werkgebied, de
 * uitstoot tijdens de bouw, de Natura 2000-gebieden met de indicatieve depositie, de toets,
 * het advies, het juridische kader, wat de quickscan niet doet, de invoer voor de officiële
 * berekening en de bevraagde bronnen.
 */
import type { ReactElement } from "react";
import type { Exemplaar } from "../../store/projectStore";
import type { Maten } from "../../components/calc/paginering";
import { PLANSTATUS_TEKST, usePlanContext } from "../plan/PlanEditor";
import { GebiedenTabel, Overzichtskaart, Werkgebiedkaart } from "./QuickscanEditor";
import { RijkLijst, ZoneTabel, Zonekaart } from "./ArcheologiePanelen";
import { AchtergrondLijst, DelenTabel, GemeentenLijst, OoKaart, VlakkenTabel } from "./OoPanelen";
import { AanwijzingenTabel, BodemInformatie, BodemKaart, BodemUitkomst } from "./BodemPanelen";
import { AntwoordenLijst, EcoKaart, PlanningTabel, ThemasTabel, WaarnemingenLijst } from "./EcologiePanelen";
import { inleidingBlokken } from "../rapport/InleidingBlokken";
import { useModelBlokken } from "../model/ModelBeelden";
import { EURO_TEKST, OORDEEL_KLEUR, STAGE_TEKST, VOERTUIG_TEKST, afstand, datum, nl, useQuickscanUitkomst } from "./quickscanTeksten";
import "../oppervlakte/OppervlakteEditor.css";
import "../plan/PlanAfdruk.css";
import "./QuickscanEditor.css";

/** Na een schuine streep mag een naam afbreken; anders drukt hij een tabel te breed. */
const breek = (s: string) => s.replace(/[/]/g, `/${String.fromCharCode(0x200b)}`);

export function QuickscanPapier({ ex, maten }: { ex: Exemplaar; maten: Maten }) {
  const doc = ex.quickscan;
  const context = usePlanContext();
  const u = useQuickscanUitkomst(doc, context);
  const modelBlokken = useModelBlokken();
  if (!doc) return <p className="print-pdf-melding">Dit blad bevat geen quickscan.</p>;
  if (!u) return <p className="print-pdf-melding" data-afdruk-laadt="">De quickscan wordt opgebouwd…</p>;
  const vast = doc.status === "definitief" || doc.status === "ingediend";
  const s = doc.stikstof;
  const r = u.stikstof;
  // Tegels kiezen voor ongeveer 5 beeldpunten per millimeter papier.
  const breedte = Math.round((maten.inhoud.breedte || 170) * 5);
  const g = context.gegevens;
  const b: ReactElement[] = [];
  const kop = (id: string, tekst: string) => b.push(<h3 key={`k-${id}`} className="plan-papier-kop">{tekst}</h3>);

  b.push(
    <div key="status" className={`plan-papier-status${vast ? "" : " concept"}`}>
      Status: {PLANSTATUS_TEKST[doc.status]}{!vast && " · concept, niet vastgesteld"}
      {doc.opgehaald ? ` · gegevens van ${datum(doc.opgehaald)}` : " · gegevens nog niet opgehaald"}
    </div>,
  );
  b.push(
    <div key="conclusie" className="qs-papier-conclusie" style={{ borderColor: OORDEEL_KLEUR[u.conclusie] }}>
      <h3>{u.kop}</h3>
      {u.tekst.split("\n\n").map((p, i) => <p key={i}>{p}</p>)}
    </div>,
  );
  const aandacht = u.meldingen.filter((m) => m.niveau !== "info");
  if (aandacht.length > 0) {
    b.push(<div key="open" className="plan-papier-open"><strong>Aandachtspunten</strong>{aandacht.map((m, i) => <p key={i}>{m.tekst}</p>)}</div>);
  }

  b.push(...inleidingBlokken(doc.thema, g));

  kop("project", "Project en werk");
  b.push(
    <table key="t-project" className="plan-papier-risico">
      <tbody>
        {[
          ["Project", [g.project_naam, g.project_nummer].filter(Boolean).join(" · ")],
          ["Locatie", [g.locatie, g.gemeente, g.provincie].filter(Boolean).join(", ")],
          ["Werkgebied", `${doc.werkgebied.soort === "perceel" ? "kadastraal perceel" : doc.werkgebied.soort === "adres" ? `cirkel met een straal van ${nl(doc.werkgebied.straalM)} m om het adres` : "eigen omtrek"}${doc.werkgebied.omschrijving ? ` (${doc.werkgebied.omschrijving})` : ""}`],
          ["Midden (RD)", doc.werkgebied.midden ? `${nl(doc.werkgebied.midden[0])}, ${nl(doc.werkgebied.midden[1])}` : "—"],
          ["Uitvoering", doc.uitvoering || "—"],
          ["Opdrachtgever", g.opdrachtgever || "—"],
        ].map(([k, v]) => <tr key={k}><td><strong>{k}</strong></td><td>{v || "—"}</td></tr>)}
      </tbody>
    </table>,
  );
  b.push(<div key="kaart-werk" className="qs-papier-kaart"><Werkgebiedkaart doc={doc} breedte={breedte} /></div>);

  b.push(...modelBlokken);

  if (s?.officieel?.regels.length) {
    const o = s.officieel;
    const hoogste = Math.max(...o.regels.map((x) => x.depositie));
    kop("officieel", "De officiële berekening");
    b.push(
      <p key="p-officieel">
        {o.versie ? `Gerekend met ${o.versie}${o.datum ? ` op ${datum(o.datum)}` : ""}.` : ""}{" "}
        {hoogste > 0 ? `De hoogste toename is ${nl(hoogste, 2)} mol per hectare per jaar: daarvoor is nader onderzoek of een vergunning nodig.` : "Nergens is er een toename boven de rekengrens van 0,005 mol per hectare per jaar. Significante gevolgen voor Natura 2000-gebieden door stikstof zijn daarmee op voorhand uit te sluiten."}
        {" "}Deze uitkomst gaat voor de indicatie in de rest van dit rapport.
      </p>,
    );
    b.push(
      <table key="t-officieel" className="plan-papier-risico">
        <thead><tr><th>Fase</th><th>NOx (kg per jaar)</th><th>NH3 (kg per jaar)</th><th>Hoogste toename (mol/ha/jr)</th></tr></thead>
        <tbody>{o.regels.map((x, i) => <tr key={i}><td><strong>{x.naam}</strong></td><td>{nl(x.noxKg, 1)}</td><td>{nl(x.nh3Kg, 1)}</td><td>{x.depositie > 0 ? nl(x.depositie, 2) : "0,00"}</td></tr>)}</tbody>
      </table>,
    );
  }

  if (s && r) {
    const e = r.emissie;
    const gebruik = e.perFase.find((x) => x.fase.trim().toLowerCase() === "gebruik");
    kop("emissie", gebruik ? "Uitstoot van bouw en gebruik" : "Uitstoot tijdens de bouw");
    b.push(
      <p key="p-emissie">
        In totaal {nl(e.noxKg, 1)} kg NOx en {nl(e.nh3Kg, 2)} kg NH3{e.jaren > 1 ? `, verdeeld over ${nl(e.jaren, 1)} jaar: ${nl(e.noxKgJaar, 1)} kg NOx en ${nl(e.nh3KgJaar, 2)} kg NH3 per jaar` : "; de bouw valt in één jaar"}.
        {gebruik ? ` Daarvan komt ${nl(gebruik.noxKg, 1)} kg NOx per jaar van het gebruik na de bouw. Voorzichtig gerekend: alsof bouw en gebruik in hetzelfde jaar vallen.` : ""}{" "}
        Standaard Stage: {STAGE_TEKST[s.inzet.stage].toLowerCase()}; transport: {EURO_TEKST[s.inzet.euro].toLowerCase()}, {nl(s.inzet.rijafstandKm, 1)} km per beweging tot het verkeer opgaat in het gewone verkeer.
      </p>,
    );
    b.push(
      <table key="t-fase" className="plan-papier-risico">
        <thead><tr><th>Fase</th><th>NOx (kg)</th><th>NH3 (kg)</th></tr></thead>
        <tbody>
          {e.perFase.map((f) => <tr key={f.fase}><td>{f.fase}</td><td>{nl(f.noxKg, 1)}</td><td>{nl(f.nh3Kg, 3)}</td></tr>)}
          <tr><td><strong>Totaal</strong></td><td><strong>{nl(e.noxKg, 1)}</strong></td><td><strong>{nl(e.nh3Kg, 3)}</strong></td></tr>
        </tbody>
      </table>,
    );
    if (e.materieel.length) {
      b.push(
        <table key="t-materieel" className="plan-papier-risico">
          <thead><tr><th>Materieel</th><th>Soort</th><th>kW</th><th>Stage</th><th>Draaiuren</th><th>NOx g/uur</th><th>NOx (kg)</th><th>NH3 (kg)</th></tr></thead>
          <tbody>
            {e.materieel.map((m) => (
              <tr key={m.id}>
                <td>{breek(m.naam)}{m.aantal !== 1 && ` (${nl(m.aantal)}x)`}<br /><span className="qs-papier-klein">{m.fase}</span></td>
                <td>{breek(m.soort)}</td><td>{nl(m.vermogenKw)}</td><td>{STAGE_TEKST[m.stage]}</td><td>{nl(m.draaiuren)}</td><td>{nl(m.noxGUur, 1)}</td><td>{nl(m.noxKg, 1)}</td><td>{nl(m.nh3Kg, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>,
      );
    }
    if (e.transport.length) {
      b.push(
        <table key="t-transport" className="plan-papier-risico">
          <thead><tr><th>Transport</th><th>Voertuig</th><th>Euroklasse</th><th>Bewegingen</th><th>km</th><th>NOx (kg)</th><th>NH3 (kg)</th></tr></thead>
          <tbody>
            {e.transport.map((t) => (
              <tr key={t.id}><td>{t.naam}<br /><span className="qs-papier-klein">{t.fase}</span></td><td>{VOERTUIG_TEKST[t.categorie]}</td><td>{EURO_TEKST[t.euro]}</td><td>{nl(t.bewegingen)}</td><td>{nl(t.km)}</td><td>{nl(t.noxKg, 1)}</td><td>{nl(t.nh3Kg, 3)}</td></tr>
            ))}
          </tbody>
        </table>,
      );
    }
    if (e.eigen.length) {
      b.push(
        <table key="t-eigen" className="plan-papier-risico">
          <thead><tr><th>Eigen bron</th><th>Fase</th><th>NOx (kg)</th><th>NH3 (kg)</th><th>Toelichting</th></tr></thead>
          <tbody>{e.eigen.map((x) => <tr key={x.id}><td>{x.naam}</td><td>{x.fase}</td><td>{nl(x.noxKg, 1)}</td><td>{nl(x.nh3Kg, 3)}</td><td>{x.toelichting}</td></tr>)}</tbody>
        </table>,
      );
    }
    b.push(<p key="p-bron" className="qs-papier-klein">Emissiefactoren per draaiuur en per kilometer: TNO 2022 R10527v2. Materieel zonder bekende Stage telt met het vlootgemiddelde van 2021; een verreiker telt als ruw terrein heftruck.</p>);

    kop("n2k", "Natura 2000-gebieden binnen 25 km");
    if (!s.gebiedenOpgehaald) b.push(<p key="p-n2k">De Natura 2000-gebieden zijn nog niet opgehaald.</p>);
    else if (s.gebieden.length === 0) b.push(<p key="p-n2k">Er ligt geen Natura 2000-gebied binnen 25 km van het werkgebied.</p>);
    else {
      b.push(<div key="kaart-n2k" className="qs-papier-kaart"><Overzichtskaart doc={doc} uitkomst={u} breedte={breedte} /></div>);
      b.push(<div key="t-n2k" className="opp-papier"><GebiedenTabel uitkomst={u} /></div>);
    }

    kop("toets", "Toets");
    b.push(
      <p key="p-toets">
        De depositie is indicatief bepaald met de depositie per kilogram uitstoot naar afstand (RIVM 2021-0115), met alle uitstoot op het punt van het werkgebied dat het dichtst bij
        het stikstofgevoelige habitat ligt. Centraal is het gemiddelde over de windrichtingen; de bovengrens is de bovenkant van de bandbreedte maal {nl(r.veiligheid)}. Per gebied telt het
        zwaarste oordeel: <em>vergunning</em> als het werk in het gebied ligt, of de centrale waarde ten minste {nl(r.grens, 3)} mol/ha/jr is op stikstofgevoelig habitat waar de KDW
        (mogelijk) wordt overschreden; <em>berekening</em> als de bovengrens ten minste {nl(r.grens, 3)} is of de gevoelige natuur binnen 1 km ligt; anders <em>geen</em>.
        Hoogste indicatie: {nl(r.depCentraalMax, 4)} mol/ha/jr centraal, {nl(r.depBovenMax, 4)} bovengrens.
      </p>,
    );
  }

  const a = doc.archeologie;
  const ra = u.archeologie;
  if (a && ra) {
    kop("verstoring", "Bodemverstoring");
    b.push(
      <p key="p-verstoring">
        Getoetst is een verstoring van {nl(ra.verstoringM2)} m² tot {nl(a.verstoring.diepteCm)} cm onder het maaiveld
        {a.verstoring.heien === true ? ", met heiwerk" : a.verstoring.heien === false ? ", zonder heiwerk" : "; of er wordt geheid is nog niet bekend"}
        {a.verstoring.oppervlakteM2 === undefined ? ". Er is geen eigen oppervlakte opgegeven: het hele werkgebied telt als verstoord" : ""}.
        {a.verstoring.omschrijving && ` ${a.verstoring.omschrijving}`}
      </p>,
    );
    kop("zones", "Archeologische zones in het bestemmingsplan");
    if (!a.zonesOpgehaald) b.push(<p key="p-zones">De ruimtelijke plannen zijn nog niet bevraagd.</p>);
    else if (a.zones.length === 0) b.push(<p key="p-zones">Het werkgebied ligt niet in een archeologische zone{a.plannen.length ? ` van ${a.plannen.join(", ")}` : ""}.</p>);
    else {
      b.push(<div key="kaart-zones" className="qs-papier-kaart"><Zonekaart doc={doc} uitkomst={u} breedte={breedte} /></div>);
      b.push(<div key="t-zones" className="opp-papier"><ZoneTabel doc={doc} uitkomst={u} /></div>);
      for (const z of a.zones) {
        b.push(
          <div key={`regel-${z.id}`} className="qs-papier-regel">
            <strong>{z.naam}</strong>{z.regel?.titel && ` · ${z.regel.titel}`}
            {z.eigen
              ? <p>Zelf nagelezen{z.eigen.toelichting && `: ${z.eigen.toelichting}`}.</p>
              : z.regel
                ? <p>Machinaal gelezen{z.regel.zeker ? "" : ", onzeker"}. {z.regel.opmerking}</p>
                : <p>{z.regelFout || "Geen regeltekst gelezen."}</p>}
            {!z.eigen && z.regel?.citaten.map((c, i) => <blockquote key={i}>{c}</blockquote>)}
            {z.regelUrl && <p className="qs-papier-klein">{z.regelUrl}</p>}
          </div>,
        );
      }
    }
    kop("toets", "Toets");
    b.push(
      <p key="p-toets">
        Per zone is de oppervlakte van de verstoring binnen de zone en de diepte vergeleken met de grenzen uit de regels van het plan. Onderzoek is nodig als beide grenzen worden
        overschreden, tenzij een eigen regel anders zegt; noemt het artikel heiwerk, dan telt heien als dieper dan de grens. Een archeologisch rijksmonument gaat altijd voor.
        Kunnen de grenzen niet uit de regels worden gehaald, dan is de uitkomst "regels nalezen".
      </p>,
    );
    kop("rijk", "Gegevens van het Rijk");
    b.push(<RijkLijst key="l-rijk" doc={doc} />);
  }

  const o = doc.oo;
  const ro = u.oo;
  if (o && ro) {
    const w = o.werk;
    kop("oo-werk", "Werk");
    b.push(
      <p key="p-oo-werk">
        Getoetst is een werkdiepte van {nl(w.diepteCm)} cm onder het maaiveld{w.boring ? `, met een boring tot ${nl(w.boordiepteCm)} cm` : ""}
        {w.bestaandeKl ? ", in de sleuf van bestaande kabels en leidingen" : ""}{w.fundering ? ", binnen bestaande funderingen" : ""}.
      </p>,
    );
    kop("oo-kaarten", "Kaarten van ontplofbare oorlogsresten");
    if (!o.opgehaald) b.push(<p key="p-oo-kaarten">De kaarten zijn nog niet bevraagd.</p>);
    else {
      b.push(<div key="kaart-oo" className="qs-papier-kaart"><OoKaart doc={doc} breedte={breedte} /></div>);
      b.push(<div key="t-oo-delen" className="opp-papier"><DelenTabel uitkomst={u} /></div>);
      if (ro.vlakken.length) b.push(<div key="t-oo-vlakken" className="opp-papier"><VlakkenTabel doc={doc} uitkomst={u} /></div>);
      b.push(<GemeentenLijst key="l-oo-gemeenten" doc={doc} />);
    }
    kop("toets", "Toets");
    b.push(
      <p key="p-toets">
        Het werkgebied is op een fijn raster verdeeld over de statussen van de open gemeentelijke kaarten: een vrijgave gaat voor een verdacht gebied, een verdacht gebied voor
        onverdacht. Waar de gemeente een open kaart heeft die niets aanwijst, is het werkgebied niet als verdacht aangemerkt; waar geen open kaart is, is de status onbekend en
        niet onverdacht. Een verdachte laag telt alleen als het werk of de boring er tot in reikt; een vrijgave alleen tot de diepte waarvoor zij geldt.
      </p>,
    );
    kop("oo-achtergrond", "Eerder onderzoek en omgeving");
    b.push(<AchtergrondLijst key="l-oo-achtergrond" doc={doc} />);
  }

  const bo = doc.bodem;
  const rb = u.bodem;
  if (bo && rb) {
    kop("bodem-werk", "Ontgraving");
    b.push(
      <p key="p-bodem-werk">
        Getoetst is een ontgraving van {nl(rb.verstoringM2)} m² tot {nl(bo.werk.diepteCm)} cm onder het maaiveld, circa {nl(rb.volumeM3)} m³
        {bo.werk.oppervlakteM2 === undefined ? " (het hele werkgebied)" : ""}; de grond wordt {bo.werk.afvoeren ? "afgevoerd" : "teruggezet in dezelfde ontgraving"}.
      </p>,
    );
    kop("bodem-uitkomst", "Verwachte bodemkwaliteit");
    if (!bo.opgehaald) b.push(<p key="p-bodem-uitkomst">De bodemgegevens zijn nog niet opgehaald.</p>);
    else {
      b.push(<BodemUitkomst key="l-bodem-uitkomst" uitkomst={u} />);
      kop("bodem-aanwijzingen", "Aanwijzingen");
      if (bo.aanwijzingen.some((a) => a.omtrek.length)) b.push(<div key="kaart-bodem" className="qs-papier-kaart"><BodemKaart doc={doc} breedte={breedte} /></div>);
      b.push(<div key="t-bodem" className="opp-papier"><AanwijzingenTabel doc={doc} /></div>);
    }
    kop("toets", "Toets");
    b.push(
      <p key="p-toets">
        Het werkgebied is één toetsvak. Elke aanwijzing krijgt een score: verdacht, licht verontreinigd of schoon. Een aanwijzing telt binnen 5 m van het werkgebied, een
        publiekrechtelijke beperking binnen 10 m en een boring binnen 50 m; een verdachte locatie op 5 tot 25 m telt als licht. De hoogste score bepaalt de verwachting. Zonder
        aanwijzingen is de grond schoon als er voor het gebied bodeminformatie is, anders onbekend. De veiligheidsklasse, asbest, teer en grondwater volgen uit dezelfde gegevens.
      </p>,
    );
    kop("bodem-info", "Bodeminformatie");
    b.push(<BodemInformatie key="l-bodem-info" doc={doc} />);
  }

  const ec = doc.ecologie;
  const re = u.ecologie;
  if (ec && re) {
    kop("eco-werk", "Werk en vragenlijst");
    b.push(<p key="p-eco-werk">Ontgraving tot {nl(ec.werk.diepteCm)} cm; invloedszone {nl(ec.werk.invloedM)} m rond het werkgebied.</p>);
    b.push(<AntwoordenLijst key="l-eco-vragen" uitkomst={u} />);
    kop("eco-themas", "Gebieden en soorten");
    if (!ec.opgehaald) b.push(<p key="p-eco-themas">De natuurgegevens zijn nog niet opgehaald.</p>);
    else {
      b.push(<div key="kaart-eco" className="qs-papier-kaart"><EcoKaart doc={doc} breedte={breedte} /></div>);
      b.push(<div key="t-eco-themas" className="opp-papier"><ThemasTabel uitkomst={u} /></div>);
      kop("eco-planning", "Planning per soortgroep");
      b.push(<div key="t-eco-planning" className="opp-papier"><PlanningTabel uitkomst={u} /></div>);
      kop("eco-waarnemingen", "Waarnemingen (indicatie)");
      b.push(<div key="t-eco-waarnemingen" className="opp-papier"><WaarnemingenLijst doc={doc} /></div>);
    }
    kop("toets", "Toets");
    b.push(
      <p key="p-toets">
        Gebiedsbescherming: Natura 2000 tot 10 km, het Natuurnetwerk Nederland en (in Noord-Brabant) de provinciale natuurlagen en het natuurbeheerplan. Soortenbescherming: per
        soortgroep uit het terrein (water, oever, groen, bos, ruigte, bomen, panden), de vragenlijst over het werk en de open waarnemingen. Per thema geen belemmering, let op of
        nader onderzoek; de zwaarste is de conclusie. De kwetsbare maanden en de doorlooptijd van onderzoek zijn gangbare waarden, geen wettelijke termijnen.
      </p>,
    );
  }

  kop("advies", "Advies");
  b.push(<ul key="l-advies" className="qs-papier-lijst">{u.advies.map((a, i) => <li key={i}>{a}</li>)}</ul>);
  if (u.kader.length > 0) {
    kop("kader", "Juridisch kader");
    b.push(<dl key="l-kader" className="qs-papier-kader">{u.kader.map((k) => <div key={k.datum}><dt>{k.datum}</dt><dd>{k.tekst}</dd></div>)}</dl>);
  }
  kop("beperkingen", "Wat deze quickscan niet doet");
  b.push(<dl key="l-beperkingen" className="qs-papier-kader">{u.beperkingen.filter((x) => !(s?.officieel?.regels.length && /^Officiële/.test(x.onderwerp))).map((x) => <div key={x.onderwerp}><dt>{x.onderwerp}</dt><dd>{x.tekst}</dd></div>)}</dl>);

  if (s && r) {
    kop("invoer", "Invoer voor de officiële berekening");
    const m = doc.werkgebied.midden;
    const jr = (fase: string) => (fase.trim().toLowerCase() === "gebruik" ? 1 : r.emissie.jaren);
    b.push(
      <table key="t-invoer" className="plan-papier-risico">
        <thead><tr><th>Bron</th><th>Soort</th><th>NOx (kg/jr)</th><th>NH3 (kg/jr)</th><th>Ligging (RD)</th></tr></thead>
        <tbody>
          {r.emissie.materieel.map((x) => <tr key={x.id}><td>{breek(x.naam)}</td><td>mobiele werktuigen, {STAGE_TEKST[x.stage].toLowerCase()}, {nl(x.draaiuren)} uur</td><td>{nl(x.noxKg / jr(x.fase), 2)}</td><td>{nl(x.nh3Kg / jr(x.fase), 4)}</td><td>{m ? `${nl(m[0])}, ${nl(m[1])}` : "—"}</td></tr>)}
          {r.emissie.transport.map((x) => <tr key={x.id}><td>{x.naam}</td><td>verkeer, {VOERTUIG_TEKST[x.categorie].toLowerCase()}, {nl(x.km)} km</td><td>{nl(x.noxKg / jr(x.fase), 2)}</td><td>{nl(x.nh3Kg / jr(x.fase), 4)}</td><td>{m ? `${nl(m[0])}, ${nl(m[1])}` : "—"}</td></tr>)}
          {r.emissie.eigen.map((x) => <tr key={x.id}><td>{x.naam}</td><td>eigen bron</td><td>{nl(x.noxKg / jr(x.fase), 2)}</td><td>{nl(x.nh3Kg / jr(x.fase), 4)}</td><td>{m ? `${nl(m[0])}, ${nl(m[1])}` : "—"}</td></tr>)}
        </tbody>
      </table>,
    );
    b.push(<p key="p-invoer" className="qs-papier-klein">Uitstoothoogte mobiele werktuigen circa 5 m, geen warmte-inhoud. De tabel staat ook als CSV klaar (knop Invoer officiële berekening in het lint).</p>);
  }

  kop("bronnen", "Bronnen");
  b.push(
    <table key="t-bronnen" className="plan-papier-risico">
      <thead><tr><th>Bron</th><th>Bevraagd</th><th>Resultaat</th></tr></thead>
      <tbody>
        {doc.bevragingen.map((x) => <tr key={x.bron}><td>{x.bron}<br /><span className="qs-papier-klein">{x.url}</span></td><td>{datum(x.datum)}</td><td>{x.gelukt ? `${nl(x.aantal)} resultaten` : `niet gelukt: ${x.melding}`}</td></tr>)}
        {s && (
          <>
            <tr><td>Emissiefactoren mobiele werktuigen en bouwverkeer</td><td colSpan={2}>TNO 2022 R10527v2, tabellen B tot en met H</td></tr>
            <tr><td>Depositie naar afstand</td><td colSpan={2}>RIVM-briefrapport 2021-0115, tabel 1 en bijlage 1</td></tr>
            <tr><td>Kritische depositiewaarden</td><td colSpan={2}>Van Dobben e.a. (2012), Alterra-rapport 2397</td></tr>
          </>
        )}
      </tbody>
    </table>,
  );
  b.push(
    <p key="voet" className="plan-papier-nvt">
      {doc.thema === "archeologie"
        ? "Deze toets is een eerste beoordeling op basis van openbare gegevens. De regels van het plan en het oordeel van het bevoegd gezag zijn beslissend; de toets vervangt geen archeologisch onderzoek."
        : doc.thema === "oo"
        ? "Deze quickscan is een eerste beoordeling op basis van open gemeentelijke kaarten. Hij vervangt geen vooronderzoek of projectgebonden risicoanalyse naar ontplofbare oorlogsresten."
        : doc.thema === "bodem"
        ? "Deze quickscan is een verwachting uit bureaugegevens. Hij vervangt geen vooronderzoek volgens NEN 5725 en geen veldonderzoek."
        : doc.thema === "ecologie"
        ? "Deze quickscan is een kaartraadpleging zonder veldbezoek. Bij nader onderzoek beoordeelt een ecoloog de situatie ter plekke."
        : `Deze quickscan is indicatief en vervangt de officiële depositieberekening met het wettelijk voorgeschreven rekeninstrument niet. Afstanden: ${r ? afstand(r.zoekstraalM) : "25 km"} rekenafstand.`}
    </p>,
  );
  return <>{b}</>;
}
