/**
 * Een rapport samenstellen uit meer modules: de eerste stap van de wizard. Links wat je kunt kiezen
 * (de templates van meer bladen, zoals een aanbouw of een dakkapel, en daarna elke rekenmodule), rechts
 * wat er in het rapport komt, op volgorde en met een eigen naam. Hetzelfde onderdeel mag er vaker
 * in: een dakkapel voor en een dakkapel achter. Daarna loopt de wizard (RapportWizard.tsx) alle
 * onderdelen langs.
 */
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Modal from "../components/Modal";
import ModuleAfbeelding from "../components/calc/ModuleAfbeelding";
import { groepNaam, moduleNaam } from "../components/calc/moduleNaam";
import { moduleCatalogus, type TreeNode } from "../components/calc/projectTree";
import { componenten, moduleRapporten } from "../store/componenten";
import { HOOFDSTUK_MODULES } from "../store/hoofdstukMaken";
import { useModuleBibliotheek } from "../store/moduleBibliotheek";
import { useProjectStore } from "../store/projectStore";
import { stelRapportSamen } from "../requirements/templates/inApp";
import { templates } from "../templates";
import { useWizard } from "./wizardStand";
import "./modules.css";

interface Keus { templateId: string; naam: string; groep: string; delen: number; template?: boolean; onderdelen?: string; beeldUrl?: string | null }
interface Gekozen { sleutel: number; templateId: string; naam: string }

const zonderHaken = (naam: string) => naam.replace(/\s*\([^)]*\)\s*$/, "").trim() || naam;

/** De rekenmodules uit de catalogus, met hun groep; de hoofdstukken van het rapport staan er al omheen. */
function losseModules(nodes: readonly TreeNode[], groep: string): Keus[] {
  return nodes.flatMap((n): Keus[] => {
    if (n.kind === "category") return losseModules(n.children, groepNaam(n.id, n.label));
    if (n.kind !== "item" || !n.templateId || !templates[n.templateId] || HOOFDSTUK_MODULES[n.templateId] || moduleRapporten[n.templateId]) return [];
    return [{ templateId: n.templateId, naam: zonderHaken(moduleNaam(n.templateId) ?? n.label), groep, delen: componenten[n.templateId]?.delen.length ?? 1 }];
  });
}

export default function RapportSamenstellen() {
  const open = useWizard((s) => s.samenstellen);
  return open ? <Inhoud /> : null;
}

function Inhoud() {
  const { t, i18n } = useTranslation("rapporttemplates");
  const sluit = useWizard((s) => s.sluit);
  const geinstalleerd = useModuleBibliotheek((s) => s.geinstalleerd);
  const metBladen = useProjectStore((s) => s.exemplaren.length > 0);
  const [zoek, setZoek] = useState("");
  const [gekozen, setGekozen] = useState<Gekozen[]>([]);
  const [alsRapport, setAlsRapport] = useState(metBladen);
  const keuzes = useMemo(() => {
    const nl = i18n.language.startsWith("nl");
    const compleet = Object.entries(moduleRapporten).filter(([id]) => componenten[id])
      .map(([id, r]): Keus => ({ templateId: id, naam: nl ? r.titel.nl : r.titel.en, groep: t("samen.templates"), delen: componenten[id].delen.length, template: true,
        onderdelen: componenten[id].delen.slice(1).map((d) => (nl ? d.naam.nl : d.naam.en)).join(", "), beeldUrl: geinstalleerd[id]?.beeldData }));
    const eigen = Object.values(geinstalleerd).filter((m) => !moduleRapporten[m.id] && templates[m.id])
      .map((m): Keus => ({ templateId: m.id, naam: zonderHaken((nl ? m.naam.nl : m.naam.en) || m.naam.nl), groep: t("samen.geinstalleerd"), delen: componenten[m.id]?.delen.length ?? 1 }));
    const los = losseModules(moduleCatalogus, "").filter((k) => !geinstalleerd[k.templateId]);
    return [...compleet, ...eigen, ...los];
  }, [geinstalleerd, i18n.language, t]);
  const bestand = useRef<HTMLInputElement>(null);
  const [melding, setMelding] = useState("");
  /** Templates en modules van schijf (`.ocsmodule`), meer tegelijk; daarna staan ze in de lijst. */
  const leesBestanden = async (lijst: FileList | null) => {
    const fouten: string[] = [];
    for (const f of [...(lijst ?? [])]) {
      const uit = useModuleBibliotheek.getState().installeerBestand(await f.text());
      if ("fout" in uit) fouten.push(`${f.name}: ${uit.fout}`);
    }
    setMelding(fouten.join("; "));
    if (bestand.current) bestand.current.value = "";
  };
  const z = zoek.trim().toLowerCase();
  const zichtbaar = keuzes.filter((k) => !z || `${k.naam} ${k.groep} ${k.onderdelen ?? ""}`.toLowerCase().includes(z));
  const groepen = [...new Set(zichtbaar.map((k) => k.groep))];

  const voegToe = (k: Keus) => setGekozen((g) => {
    const zelfde = g.filter((x) => x.templateId === k.templateId).length;
    return [...g, { sleutel: Math.max(0, ...g.map((x) => x.sleutel)) + 1, templateId: k.templateId, naam: zelfde ? `${k.naam} ${zelfde + 1}` : k.naam }];
  });
  const verplaats = (i: number, d: -1 | 1) => setGekozen((g) => {
    const n = [...g];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    return n;
  });
  const maak = () => {
    const ids = stelRapportSamen(gekozen.map((g) => ({ templateId: g.templateId, naam: g.naam.trim() || keuzes.find((k) => k.templateId === g.templateId)?.naam || g.templateId })), alsRapport);
    if (ids.length) useWizard.getState().toon(ids, "project", true);
    else sluit();
  };

  return (
    <Modal open onClose={sluit} title={t("samen.titel")} width={Math.min(1040, window.innerWidth - 32)} height="84vh" className="wizard"
      footer={<>
        <span className="wizard-voortgang">{t("samen.aantal", { count: gekozen.length })}</span>
        <button type="button" className="oa-button settings-btn settings-btn-secondary" onClick={sluit}>{t("samen.annuleren")}</button>
        <button type="button" className="oa-button settings-btn oa-button--primary settings-btn-primary" data-samen="maak" disabled={!gekozen.length} onClick={maak}>{t("samen.verder")}</button>
      </>}>
      <div className="samen-venster">
        <div className="wizard-inhoud">
          <h2>{t("samen.kop")}</h2>
          <p>{t("samen.uitleg")}</p>
          <input className="mk-zoek" type="search" aria-label={t("samen.zoek")} placeholder={t("samen.zoek")} value={zoek} autoFocus onChange={(e) => setZoek(e.target.value)} />
          {groepen.map((g) => (
            <section key={g} className="samen-groep">
              <h3>{g}</h3>
              {zichtbaar.filter((k) => k.groep === g).map((k) => {
                const n = gekozen.filter((x) => x.templateId === k.templateId).length;
                return (
                  <button key={k.templateId} type="button" data-module={k.templateId} className={`${k.template ? "samen-tegel" : ""}${n ? " gekozen" : ""}`} title={k.onderdelen} onClick={() => voegToe(k)}>
                    {k.template && <ModuleAfbeelding templateId={k.templateId} beeldUrl={k.beeldUrl} />}
                    <b aria-hidden="true">+</b><span>{k.naam}</span>
                    <small>{[k.delen > 1 ? t("aantalBladen", { count: k.delen }) : "", n ? `${n}×` : ""].filter(Boolean).join(" · ")}</small>
                  </button>
                );
              })}
            </section>
          ))}
          {!zichtbaar.length && <p>{t("samen.niets")}</p>}
          <p className="samen-schijf">
            <button type="button" className="oa-button" title={t("samen.vanSchijfUitleg")} onClick={() => bestand.current?.click()}>{t("samen.vanSchijf")}</button>
            <input ref={bestand} type="file" accept=".ocsmodule,.json" multiple hidden onChange={(e) => void leesBestanden(e.target.files)} />
            {melding && <em role="alert">{t("samen.vanSchijfFout", { fout: melding })}</em>}
          </p>
        </div>
        <aside className="samen-lijst">
          <h3>{t("samen.inRapport")}</h3>
          {!gekozen.length && <p>{t("samen.leeg")}</p>}
          <ol>
            {gekozen.map((g, i) => (
              <li key={g.sleutel}>
                <input value={g.naam} aria-label={t("samen.naam", { nr: i + 1 })} onChange={(e) => setGekozen((l) => l.map((x) => (x === g ? { ...x, naam: e.target.value } : x)))} />
                <button type="button" title={t("samen.omhoog")} aria-label={t("samen.omhoog")} disabled={i === 0} onClick={() => verplaats(i, -1)}>↑</button>
                <button type="button" title={t("samen.omlaag")} aria-label={t("samen.omlaag")} disabled={i === gekozen.length - 1} onClick={() => verplaats(i, 1)}>↓</button>
                <button type="button" title={t("samen.weg")} aria-label={t("samen.weg")} onClick={() => setGekozen((l) => l.filter((x) => x !== g))}>×</button>
              </li>
            ))}
          </ol>
          {metBladen && (
            <label className="samen-nieuw"><input type="checkbox" checked={alsRapport} onChange={(e) => setAlsRapport(e.target.checked)} /> {t("samen.alsRapport")}</label>
          )}
        </aside>
      </div>
    </Modal>
  );
}
