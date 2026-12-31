import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useHoofdstukMaken } from "../../store/hoofdstukMaken";
import { useModuleKiezer } from "../../store/moduleKiezer";
import i18next from "../../i18n/config";
import Icoon from "../../components/Icoon";
import { useProjectStore } from "../../store/projectStore";
import { useWizard } from "../../modules/wizardStand";
import { useEigenTemplates } from "./eigenTemplates";
import { bewaarRapportAlsTemplate, heeftRequirementsBladen, voegCompleetRapportToe, voegTemplateToe } from "./inApp";
import { componenten, moduleRapporten } from "../../store/componenten";
import { useModuleBibliotheek } from "../../store/moduleBibliotheek";
import ModuleAfbeelding from "../../components/calc/ModuleAfbeelding";
import { GROEPEN, INGEBOUWD, inTaal, isEigen, naarBestand, pastBijLand, uitBestand, type RapportTemplate } from "./rapporttemplates";
import { bewaarTemplateBestand, kiesTemplateBestand } from "./templateBestand";
import { bladOmschrijving, templateIcoon, templatePast } from "./templateTeksten";
import "../../components/settings/SettingsDialog.css";
import "../../components/calc/LibrarySectie.css";
import "./RapporttemplatesSectie.css";

/**
 * De rapporten in Rapport toevoegen (het tabblad Rapporten van components/calc/ModuleKiezer.tsx):
 * dezelfde templates als in de bibliotheek in het projectpaneel, als tegels per groep, met het
 * zoekveld van het scherm en een keuze voor het land. Een klik kiest en toont de uitleg en de
 * bladen, een dubbelklik, Enter of Toevoegen past het template toe.
 *
 * Dit is ook de plek voor de eigen templates: een gekozen eigen template geef je hier een naam,
 * exporteer of verwijder je, en onderaan bewaar je het rapport van het project als template of
 * lees je templates uit een bestand in.
 */

/** Het voorvoegsel van een keuze in de kiezer; de rest is het id van het template. */
export const TEMPLATE_KEUZE = "rapporttemplate:";

/** Een compleet rapport van een module (store/moduleRapport.ts); de rest is het id van de module. */
export const COMPLEET_KEUZE = `${TEMPLATE_KEUZE}compleet/`;

/** De complete rapporten die bij de zoektekst en het land passen. De modules rekenen naar de Nederlandse bijlagen. */
function useComplete(zoek: string, land: string | null) {
  const { t, i18n } = useTranslation("rapporttemplates");
  const geinstalleerd = useModuleBibliotheek((s) => s.geinstalleerd);
  const z = zoek.trim().toLowerCase();
  if (land && land !== "NL") return [];
  return Object.entries(moduleRapporten).filter(([id]) => componenten[id]).map(([id, r]) => ({
    id, naam: inTaal(r.titel, i18n.language), delen: componenten[id].delen, beeldUrl: geinstalleerd[id]?.beeldData,
  })).filter((x) => !z || [x.naam, t("compleet.kop"), ...x.delen.map((d) => inTaal(d.naam, i18n.language))].some((w) => w.toLowerCase().includes(z)));
}

/** Het template achter een keuze uit de kiezer, of undefined. */
export function templateVanKeuze(keuze: string): RapportTemplate | undefined {
  if (!keuze.startsWith(TEMPLATE_KEUZE)) return undefined;
  const id = keuze.slice(TEMPLATE_KEUZE.length);
  return [...INGEBOUWD, ...useEigenTemplates.getState().lijst].find((t) => t.id === id);
}

/**
 * Past de gekozen template toe; een fout komt als melding, het project blijft dan zoals het was.
 * `alsRapport`: de bladen komen in een nieuw rapport in het project, met de naam van het template.
 * Geeft de bladen terug die erbij kwamen.
 */
export async function voegKeuzeToe(keuze: string, alsRapport = false): Promise<string[]> {
  if (keuze.startsWith(COMPLEET_KEUZE)) {
    const id = voegCompleetRapportToe(keuze.slice(COMPLEET_KEUZE.length), alsRapport);
    return id ? [id] : [];
  }
  const tpl = templateVanKeuze(keuze);
  if (!tpl) return [];
  try {
    return (await voegTemplateToe(tpl, alsRapport ? inTaal(tpl.naam, i18next.language) : undefined)).map((b) => b.id);
  } catch (err) {
    alert(i18next.t("rapporttemplates:fout", { fout: (err as Error)?.message ?? String(err) }));
    return [];
  }
}

/** De templates die bij de zoektekst en het land passen, per groep (eigen als laatste). */
function useGevonden(zoek: string, land: string | null) {
  const { t, i18n } = useTranslation("rapporttemplates");
  const eigen = useEigenTemplates((s) => s.lijst);
  return [...GROEPEN, "eigen" as const]
    .map((g) => ({
      g,
      lijst: (g === "eigen" ? eigen : INGEBOUWD.filter((x) => x.groep === g && !isEigen(x)))
        .filter((x) => pastBijLand(x, land) && templatePast(x, zoek, t, i18n.language)),
    }))
    .filter((x) => x.lijst.length > 0);
}

/** Of er templates bij de zoektekst en het land passen; dan is "niets gevonden" in de kiezer niet waar. */
export const useTemplateTreffers = (zoek: string, land: string | null = null) => {
  const templates = useGevonden(zoek, land);
  const complete = useComplete(zoek, land);
  return templates.length > 0 || complete.length > 0;
};

type Melding = { fout: boolean; tekst: string } | null;

/** Naam, exporteren en verwijderen van het gekozen eigen template. */
function EigenBeheer({ tpl, onWeg, onMelding }: { tpl: RapportTemplate; onWeg: () => void; onMelding: (m: Melding) => void }) {
  const { t, i18n } = useTranslation("rapporttemplates");
  const taal = i18n.language;
  const naam = inTaal(tpl.naam, taal);
  const exporteren = async () => {
    onMelding(null);
    try {
      await bewaarTemplateBestand(naarBestand([tpl]), naam, { titel: t("dialoogBewaren"), filter: t("filter") });
    } catch (err) {
      onMelding({ fout: true, tekst: t("bestandFout", { fout: (err as Error)?.message ?? String(err) }) });
    }
  };
  return (
    <div className="rt-eigen-beheer">
      <label className="rt-naam">
        <span>{t("naam")}</span>
        <input key={tpl.id} defaultValue={naam} maxLength={200}
          onBlur={(e) => {
            const nieuw = e.target.value.trim();
            if (nieuw && nieuw !== naam) useEigenTemplates.getState().hernoem(tpl.id, nieuw, taal);
          }}
          onKeyDown={(e) => {
            // Enter legt de naam vast en voegt het template niet toe.
            if (e.key === "Enter") {
              e.stopPropagation();
              (e.target as HTMLInputElement).blur();
            }
          }} />
      </label>
      <button type="button" className="oa-button settings-btn settings-btn-secondary" title={t("exporterenUitleg")} onClick={() => void exporteren()}>{t("exporteren")}</button>
      <button type="button" className="oa-button settings-btn settings-btn-secondary" onClick={() => {
        if (!confirm(t("verwijderVraag", { naam }))) return;
        useEigenTemplates.getState().verwijder(tpl.id);
        onWeg();
      }}>{t("verwijderen")}</button>
    </div>
  );
}

/** Onder de rapporten: het rapport van het project als eigen template bewaren, en templates inlezen. */
function EigenActies({ onMelding, onBewaard }: { onMelding: (m: Melding) => void; onBewaard: (t: RapportTemplate) => void }) {
  const { t } = useTranslation("rapporttemplates");
  const kanBewaren = useProjectStore((s) => heeftRequirementsBladen(s.exemplaren));
  const importeren = async () => {
    onMelding(null);
    try {
      const tekst = await kiesTemplateBestand({ titel: t("dialoogOpenen"), filter: t("filter") });
      if (tekst === null) return;
      const ids = [...INGEBOUWD, ...useEigenTemplates.getState().lijst].map((x) => x.id);
      const u = uitBestand(tekst, ids);
      if (u.fout !== null) onMelding({ fout: true, tekst: t("importFout", { fout: u.fout }) });
      else {
        useEigenTemplates.getState().voegToe(u.templates);
        onMelding({ fout: false, tekst: t("geimporteerd", { count: u.templates.length }) });
      }
    } catch (err) {
      onMelding({ fout: true, tekst: t("bestandFout", { fout: (err as Error)?.message ?? String(err) }) });
    }
  };
  return (
    <div className="rt-eigen-acties">
      <button type="button" className="oa-button settings-btn settings-btn-secondary" disabled={!kanBewaren} title={t("bewaarRapportUitleg")}
        onClick={() => {
          onMelding(null);
          const nieuw = bewaarRapportAlsTemplate(useProjectStore.getState().projectNaam || t("titel"));
          if (nieuw) {
            useEigenTemplates.getState().nieuwGezien();
            onBewaard(nieuw);
            onMelding({ fout: false, tekst: t("bewaard") });
          }
        }}>{t("bewaarRapport")}</button>
      <button type="button" className="oa-button settings-btn settings-btn-secondary" title={t("importerenUitleg")} onClick={() => void importeren()}>{t("importeren")}</button>
    </div>
  );
}

export default function TemplateKiezer({ zoek, land = null, gekozen, onKies, onVoegToe }: {
  zoek: string;
  /** Alleen de rapporten van dit land en die bij elk land horen; zonder: alle. */
  land?: string | null;
  gekozen: string | null;
  onKies: (keuze: string, naam: string) => void;
  onVoegToe: (keuze: string, naam: string) => void;
}) {
  const { t, i18n } = useTranslation("rapporttemplates");
  const { t: tw } = useTranslation("werkruimte");
  const { t: tr } = useTranslation("rapport");
  const sluit = useModuleKiezer((s) => s.sluiten);
  const taal = i18n.language;
  const groepen = useGevonden(zoek, land);
  const [melding, setMelding] = useState<Melding>(null);
  const complete = useComplete(zoek, land);
  if (groepen.length === 0 && complete.length === 0) return null;
  const aantal = groepen.reduce((s, x) => s + x.lijst.length, 0) + complete.length;
  const compleet = complete.find((x) => gekozen === `${COMPLEET_KEUZE}${x.id}`);
  const keus = gekozen ? templateVanKeuze(gekozen) : undefined;

  return (
    <section className="mk-groep mk-niveau-0">
      <h3>{t("kiezer.kop")} <span className="mk-aantal">{aantal}</span></h3>
      <p className="mk-norm-uitleg">{t("kiezer.uitleg")}</p>
      {/* Een rapport zonder template: leeg, of de hoofdstukken van het open rapport als bladen. */}
      <p className="rt-zonder">
        <button className="oa-button oa-button--primary" type="button" data-samenstellen title={t("samen.knopUitleg")} onClick={() => { sluit(); useWizard.getState().stelSamen(); }}>{t("samen.titel")}</button>
        <button className="oa-button" type="button" title={tw("rapporten.toevoegenUitleg")} onClick={() => { const s = useProjectStore.getState(); s.voegRapportToe(tw("rapporten.naamloos", { nr: s.rapporten.length + 1 })); sluit(); }}>{tw("rapporten.toevoegen")}</button>
        <button className="oa-button" type="button" title={tr("alsBladen.uitleg")} onClick={() => { useHoofdstukMaken.getState().maak([]); sluit(); }}>{tr("alsBladen.knop")}</button>
      </p>
      {compleet && (
        <div className="rt-keus" role="status">
          <strong>{compleet.naam}</strong>
          <p>{t("compleet.uitleg")}</p>
          <p className="rt-keus-bladen">{t("maaktBladen")} {compleet.delen.map((d) => inTaal(d.naam, taal)).join(" · ")}</p>
        </div>
      )}
      {/* Het gekozen rapport: wat het is en welke bladen het in het project zet. */}
      {keus && (
        <div className="rt-keus" role="status">
          <strong>{inTaal(keus.naam, taal)}</strong>
          {keus.status === "concept" && <span className="rt-merk rt-concept" title={t("conceptUitleg")}>{t("concept")}</span>}
          {keus.land && <span className="rt-merk">{keus.land}</span>}
          {keus.uitModel && <span className="rt-merk rt-model" title={t("uitModelUitleg")}>{t("uitModel")}</span>}
          {inTaal(keus.uitleg, taal) && <p>{inTaal(keus.uitleg, taal)}</p>}
          {keus.uitModel && <p>{t("uitModelUitleg")}</p>}
          <p className="rt-keus-bladen">{t("maaktBladen")} {keus.bladen.map((b) => bladOmschrijving(b, t, taal, keus.bladen.length === 1 ? inTaal(keus.naam, taal) : undefined)).join(" · ")}</p>
          {isEigen(keus) && <EigenBeheer tpl={keus} onMelding={setMelding} onWeg={() => onKies("", "")} />}
        </div>
      )}
      {melding && <p className={`lib-melding${melding.fout ? " rt-fout" : ""}`} role={melding.fout ? "alert" : "status"}>{melding.tekst}</p>}
      {complete.length > 0 && (
        <section className="mk-groep mk-niveau-1" data-groep="compleet">
          <h4>{t("compleet.kop")} <span className="mk-aantal">{complete.length}</span></h4>
          <div className="mk-tegels">
            {complete.map((x) => {
              const keuze = `${COMPLEET_KEUZE}${x.id}`;
              return (
                <button key={x.id} type="button" className={`mk-tegel${gekozen === keuze ? " gekozen" : ""}`} aria-pressed={gekozen === keuze}
                  title={`${x.naam}\n${t("compleet.uitleg")}`}
                  onClick={() => onKies(keuze, x.naam)} onDoubleClick={() => onVoegToe(keuze, x.naam)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onVoegToe(keuze, x.naam); } }}>
                  <ModuleAfbeelding templateId={x.id} beeldUrl={x.beeldUrl} />
                  <span className="mk-kop"><span className="mk-naam">{x.naam}</span></span>
                  <span className="mk-onder zonder-stip"><span className="mk-status">{t("aantalBladen", { count: x.delen.length })}</span><span className="rt-merk">NL</span></span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      {groepen.map(({ g, lijst }) => (
        <section key={g} className="mk-groep mk-niveau-1">
          <h4>{t(`groep.${g}`)} <span className="mk-aantal">{lijst.length}</span></h4>
          <div className="mk-tegels">
            {lijst.map((x) => {
              const keuze = `${TEMPLATE_KEUZE}${x.id}`;
              const naam = inTaal(x.naam, taal);
              const icoon = templateIcoon(x);
              return (
                <button key={x.id} type="button" className={`mk-tegel rt-tegel${gekozen === keuze ? " gekozen" : ""}`}
                  aria-pressed={gekozen === keuze}
                  title={[naam, inTaal(x.uitleg, taal)].filter(Boolean).join("\n")}
                  onClick={() => onKies(keuze, naam)}
                  onDoubleClick={() => onVoegToe(keuze, naam)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onVoegToe(keuze, naam);
                    }
                  }}>
                  <span className="mk-kop">
                    <span className="rt-icoon"><Icoon id={icoon.id} uit={icoon.uit} maat={24} /></span>
                    <span className="mk-naam">{naam}</span>
                  </span>
                  <span className="mk-onder zonder-stip">
                    <span className="mk-status">{t("aantalBladen", { count: x.bladen.length })}</span>
                    {x.land && <span className="rt-merk">{x.land}</span>}
                    {x.uitModel && <span className="rt-merk rt-model" title={t("uitModelUitleg")}>{t("uitModel")}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <EigenActies onMelding={setMelding} onBewaard={(nieuw) => onKies(`${TEMPLATE_KEUZE}${nieuw.id}`, inTaal(nieuw.naam, taal))} />
    </section>
  );
}
