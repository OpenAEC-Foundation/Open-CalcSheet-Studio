import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import Icoon from "../../components/Icoon";
import { useProjectStore } from "../../store/projectStore";
import { BOUWMODEL_ID } from "../../store/bouwmodel";
import { browserVoorkeur } from "../../werkplek/werkplek";
import { useNormpakkettenVenster } from "../normen/NormpakkettenVenster";
import { useEigenTemplates } from "./eigenTemplates";
import { bewaarRapportAlsTemplate, heeftRequirementsBladen, voegTemplateToe } from "./inApp";
import { GROEPEN, INGEBOUWD, inTaal, isEigen, naarBestand, uitBestand, type RapportTemplate } from "./rapporttemplates";
import { bewaarTemplateBestand, kiesTemplateBestand } from "./templateBestand";
import { bladOmschrijving, templateIcoon } from "./templateTeksten";
import "../../components/settings/SettingsDialog.css";
import "../../components/calc/LibrarySectie.css";
import "./RapporttemplatesSectie.css";

/**
 * De bibliotheek Rapporttemplates in het projectpaneel, in dezelfde vorm als de Library: groepen
 * die open- en dichtklappen, een klik toont een vak naast het paneel met de uitleg, de bladen die
 * het template maakt en Toevoegen. Een dubbelklik voegt meteen toe. Eigen templates staan onder
 * Eigen, met hernoemen, verwijderen, exporteren en importeren. Onderaan de twee schermen van
 * Requirements die geen blad zijn: Model en bouwplaats en Normpakketten.
 */

function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={`panel-section-chevron${open ? " open" : ""}`} width="10" height="10" viewBox="0 0 10 10"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="2,3 5,6 8,3" />
    </svg>
  );
}

// ─── Welke delen dicht staan: alleen voor deze gebruiker, niet in het project ──

const SLEUTEL = "openaec.calcsheet.rapporttemplates";

interface Stand {
  sectieDicht: boolean;
  groepenDicht: string[];
}

function leesStand(): Stand {
  try {
    const s = JSON.parse(browserVoorkeur.lees(SLEUTEL) ?? "{}") as Partial<Stand>;
    return {
      sectieDicht: s.sectieDicht === true,
      // Standaard dicht: de enkele bladen; open: de rapporten en wat van het bureau is.
      groepenDicht: Array.isArray(s.groepenDicht) ? s.groepenDicht : ["gebouw", "regelgeving", "omgeving", "uitvoering", "energie", "oplevering", "project"],
    };
  } catch {
    return { sectieDicht: false, groepenDicht: [] };
  }
}

const bewaarStand = (s: Stand) => browserVoorkeur.bewaar(SLEUTEL, JSON.stringify(s));

/** Maat en plaats van het vak: naast het paneel, met de onderkant gelijk (als de Library). */
function meetPlek(paneel: Element | null | undefined) {
  const r = paneel?.getBoundingClientRect();
  const links = (r?.right ?? 240) + 6;
  return {
    left: links,
    bottom: Math.max(window.innerHeight - (r?.bottom ?? window.innerHeight) + 6, 6),
    maxHeight: Math.max((r?.height ?? window.innerHeight) - 12, 200),
    width: Math.min(440, Math.max(window.innerWidth - links - 8, 260)),
  };
}

// ─── Het vak naast het paneel ───────────────────────────────────────────────

function TemplateVak({ tpl, anker, onSluit }: { tpl: RapportTemplate; anker: HTMLElement | null; onSluit: () => void }) {
  const { t, i18n } = useTranslation("rapporttemplates");
  const taal = i18n.language;
  const eigen = isEigen(tpl);
  const nieuw = useEigenTemplates((s) => s.nieuw === tpl.id);
  const vak = useRef<HTMLDivElement>(null);
  const toevoegKnop = useRef<HTMLButtonElement>(null);
  const naamVeld = useRef<HTMLInputElement>(null);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ fout: boolean; tekst: string } | null>(null);

  const [plek, setPlek] = useState(() => meetPlek(anker?.closest(".left-panel")));
  useEffect(() => {
    const opnieuw = () => setPlek(meetPlek(anker?.closest(".left-panel")));
    window.addEventListener("resize", opnieuw);
    return () => window.removeEventListener("resize", opnieuw);
  }, [anker]);

  // Net bewaard: meteen de naam geven. Anders: Enter voegt toe, Escape gaat terug naar de rij.
  useEffect(() => {
    if (nieuw) {
      naamVeld.current?.focus();
      naamVeld.current?.select();
      useEigenTemplates.getState().nieuwGezien();
    } else toevoegKnop.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const buiten = (e: PointerEvent) => {
      const doel = e.target as Element | null;
      if (doel && (vak.current?.contains(doel) || doel.closest?.("[data-rapporttemplate-rij]"))) return;
      onSluit();
    };
    const toets = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onSluit();
      anker?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", buiten, true);
    document.addEventListener("keydown", toets);
    return () => {
      document.removeEventListener("pointerdown", buiten, true);
      document.removeEventListener("keydown", toets);
    };
  }, [anker, onSluit]);

  const toevoegen = async () => {
    setBezig(true);
    setMelding(null);
    try {
      await voegTemplateToe(tpl);
      onSluit();
    } catch (err) {
      setMelding({ fout: true, tekst: t("fout", { fout: (err as Error)?.message ?? String(err) }) });
    } finally {
      setBezig(false);
    }
  };

  const exporteren = async () => {
    setMelding(null);
    try {
      await bewaarTemplateBestand(naarBestand([tpl]), inTaal(tpl.naam, taal), { titel: t("dialoogBewaren"), filter: t("filter") });
    } catch (err) {
      setMelding({ fout: true, tekst: t("bestandFout", { fout: (err as Error)?.message ?? String(err) }) });
    }
  };

  const hernoem = (naam: string) => {
    if (naam.trim() && naam.trim() !== inTaal(tpl.naam, taal)) useEigenTemplates.getState().hernoem(tpl.id, naam, taal);
  };

  return createPortal(
    <div className="lib-vak rt-vak" ref={vak} role="dialog" aria-label={inTaal(tpl.naam, taal)} style={plek}>
      <div className="lib-vak-kop">
        <span className="lib-vak-titel">
          {`${t(`groep.${eigen ? "eigen" : tpl.groep}`)} · ${t("aantalBladen", { count: tpl.bladen.length })}`}
        </span>
        <button className="lib-vak-sluit" onClick={onSluit} title={t("sluiten")} aria-label={t("sluiten")}>
          <Icoon id="ui.close" />
        </button>
      </div>
      <div className="rt-vak-inhoud">
        {eigen ? (
          <label className="rt-naam">
            <span>{t("naam")}</span>
            <input ref={naamVeld} key={tpl.id} defaultValue={inTaal(tpl.naam, taal)} maxLength={200}
              onBlur={(e) => hernoem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }} />
          </label>
        ) : (
          <h3 className="rt-vak-naam">{inTaal(tpl.naam, taal)}</h3>
        )}
        {nieuw && <p className="rt-vak-melding">{t("bewaard")}</p>}
        {inTaal(tpl.uitleg, taal) && <p className="rt-vak-uitleg">{inTaal(tpl.uitleg, taal)}</p>}
        <p className="rt-vak-kopje">{t("maaktBladen")}</p>
        <ol className="rt-vak-bladen">
          {tpl.bladen.map((b, i) => <li key={i}>{bladOmschrijving(b, t, taal)}</li>)}
        </ol>
        {eigen && <p className="rt-vak-noot">{t("eigenUitleg")}</p>}
        {melding && <p className={`rt-vak-melding${melding.fout ? " fout" : ""}`} role={melding.fout ? "alert" : "status"}>{melding.tekst}</p>}
      </div>
      <div className="lib-vak-voet">
        <span className="lib-vak-plek" />
        {eigen && (
          <>
            <button className="settings-btn settings-btn-secondary" onClick={() => {
              if (confirm(t("verwijderVraag", { naam: inTaal(tpl.naam, taal) }))) {
                useEigenTemplates.getState().verwijder(tpl.id);
                onSluit();
              }
            }}>
              {t("verwijderen")}
            </button>
            <button className="settings-btn settings-btn-secondary" title={t("exporterenUitleg")} onClick={() => void exporteren()}>
              {t("exporteren")}
            </button>
          </>
        )}
        <button ref={toevoegKnop} className="settings-btn settings-btn-primary" title={t("toevoegenUitleg")} disabled={bezig}
          onClick={() => void toevoegen()}>
          {bezig ? t("bezig") : t("toevoegen")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

// ─── De sectie in het paneel ────────────────────────────────────────────────

export default function RapporttemplatesSectie() {
  const { t, i18n } = useTranslation("rapporttemplates");
  const taal = i18n.language;
  const eigen = useEigenTemplates((s) => s.lijst);
  const nieuw = useEigenTemplates((s) => s.nieuw);
  const kanBewaren = useProjectStore((s) => heeftRequirementsBladen(s.exemplaren));
  const [stand, setStand] = useState(leesStand);
  const [gekozen, setGekozen] = useState<{ id: string; anker: HTMLElement } | null>(null);
  const [melding, setMelding] = useState<{ fout: boolean; tekst: string } | null>(null);
  const rijen = useRef(new Map<string, HTMLButtonElement>());
  const sluit = useCallback(() => setGekozen(null), []);

  const wijzig = (nieuweStand: Stand) => {
    setStand(nieuweStand);
    bewaarStand(nieuweStand);
  };
  const wisselGroep = (id: string) => {
    const dicht = stand.groepenDicht.includes(id);
    wijzig({ ...stand, groepenDicht: dicht ? stand.groepenDicht.filter((g) => g !== id) : [...stand.groepenDicht, id] });
  };
  const open = !stand.sectieDicht;

  // Een net bewaard eigen template: sectie en groep open, en het vak erbij om het een naam te geven.
  useEffect(() => {
    if (!nieuw) return;
    if (stand.sectieDicht || stand.groepenDicht.includes("eigen")) wijzig({ sectieDicht: false, groepenDicht: stand.groepenDicht.filter((g) => g !== "eigen") });
    const id = requestAnimationFrame(() => {
      const rij = rijen.current.get(nieuw);
      if (rij) {
        rij.scrollIntoView({ block: "nearest" });
        setGekozen({ id: nieuw, anker: rij });
      }
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nieuw]);

  const alle = [...INGEBOUWD, ...eigen];
  const tpl = gekozen ? alle.find((x) => x.id === gekozen.id) : undefined;

  const voegDirectToe = async (x: RapportTemplate) => {
    sluit();
    setMelding(null);
    try {
      await voegTemplateToe(x);
    } catch (err) {
      setMelding({ fout: true, tekst: t("fout", { fout: (err as Error)?.message ?? String(err) }) });
    }
  };

  const importeren = async () => {
    setMelding(null);
    try {
      const tekst = await kiesTemplateBestand({ titel: t("dialoogOpenen"), filter: t("filter") });
      if (tekst === null) return;
      const ids = [...INGEBOUWD, ...useEigenTemplates.getState().lijst].map((x) => x.id);
      const u = uitBestand(tekst, ids);
      if (u.fout !== null) setMelding({ fout: true, tekst: t("importFout", { fout: u.fout }) });
      else {
        useEigenTemplates.getState().voegToe(u.templates);
        setMelding({ fout: false, tekst: t("geimporteerd", { count: u.templates.length }) });
      }
    } catch (err) {
      setMelding({ fout: true, tekst: t("bestandFout", { fout: (err as Error)?.message ?? String(err) }) });
    }
  };

  const rij = (x: RapportTemplate) => {
    const icoon = templateIcoon(x);
    return (
      <button key={x.id} data-rapporttemplate-rij type="button" aria-haspopup="dialog" aria-expanded={gekozen?.id === x.id}
        ref={(el) => {
          if (el) rijen.current.set(x.id, el);
          else rijen.current.delete(x.id);
        }}
        className={`pb-rij lib-rij${gekozen?.id === x.id ? " gekozen" : ""}`}
        title={`${inTaal(x.naam, taal)}\n${t("aantalBladen", { count: x.bladen.length })}`}
        onClick={(e) => {
          const anker = e.currentTarget;
          setGekozen((g) => (g?.id === x.id ? null : { id: x.id, anker }));
        }}
        onDoubleClick={() => void voegDirectToe(x)}>
        <Icoon id={icoon.id} uit={icoon.uit} />
        <span className="pb-naam">{inTaal(x.naam, taal)}</span>
        {x.bladen.length > 1 && <span className="pb-teller">{x.bladen.length}</span>}
      </button>
    );
  };

  const groepKop = (id: string, inhoud: () => ReactNode) => {
    const groepOpen = !stand.groepenDicht.includes(id);
    return (
      <div className="lib-groep" key={id}>
        <button className="lib-groep-kop" aria-expanded={groepOpen} onClick={() => wisselGroep(id)}
          title={`${t(`groep.${id}`)}, ${t(`groepOnder.${id}`)}`}>
          <Chevron open={groepOpen} />
          <span className="lib-groep-naam">{t(`groep.${id}`)}</span>
          <span className="lib-groep-onder">{t(`groepOnder.${id}`)}</span>
        </button>
        {groepOpen && inhoud()}
      </div>
    );
  };

  return (
    <div className={`panel-section lib-sectie rt-sectie${open ? " open" : ""}`}>
      <button className="panel-section-header" aria-expanded={open} title={t("uitleg")}
        onClick={() => { sluit(); wijzig({ ...stand, sectieDicht: open }); }}>
        <Chevron open={open} />
        <span className="panel-section-title">{t("titel")}</span>
        <span className="pb-teller">{alle.length}</span>
      </button>
      {open && (
        <div className="lib-lijst">
          {melding && <p className={`lib-melding${melding.fout ? " rt-fout" : ""}`} role={melding.fout ? "alert" : "status"}>{melding.tekst}</p>}
          {GROEPEN.map((g) => groepKop(g, () => INGEBOUWD.filter((x) => x.groep === g).map(rij)))}
          {groepKop("eigen", () => (
            <>
              {eigen.length === 0 && <p className="lib-melding">{t("geenEigen")}</p>}
              {eigen.map(rij)}
              <button className="pb-rij pb-toevoegen lib-rij" disabled={!kanBewaren} title={t("bewaarRapportUitleg")}
                onClick={() => bewaarRapportAlsTemplate(useProjectStore.getState().projectNaam || t("titel"))}>
                <Icoon id="file.save" />
                <span className="pb-naam">{t("bewaarRapport")}</span>
              </button>
              <button className="pb-rij pb-toevoegen lib-rij" title={t("importerenUitleg")} onClick={() => void importeren()}>
                <Icoon id="file.open" />
                <span className="pb-naam">{t("importeren")}</span>
              </button>
            </>
          ))}
          {groepKop("project", () => (
            <>
              <button className="pb-rij pb-toevoegen lib-rij" title={t("modelUitleg")}
                onClick={() => useProjectStore.getState().selecteer(BOUWMODEL_ID)}>
                <Icoon id="view.orbit" />
                <span className="pb-naam">{t("model")}</span>
              </button>
              <button className="pb-rij pb-toevoegen lib-rij" title={t("normpakkettenUitleg")}
                onClick={() => useNormpakkettenVenster.setState({ open: true })}>
                <Icoon id="symbol.library-settings" uit="calculations" />
                <span className="pb-naam">{t("normpakketten")}</span>
              </button>
            </>
          ))}
        </div>
      )}
      {gekozen && tpl && <TemplateVak key={tpl.id} tpl={tpl} anker={gekozen.anker} onSluit={sluit} />}
    </div>
  );
}
