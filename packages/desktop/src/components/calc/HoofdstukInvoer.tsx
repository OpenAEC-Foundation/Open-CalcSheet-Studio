import { useTranslation } from "react-i18next";
import { useProjectStore } from "../../store/projectStore";
import { opzetVan, titelVan } from "../../rapport/opzet";
import { gekoppeld, hoofdstukStukkenHtml, useWeergaveInvoer } from "./HoofdstukBlad";
import { paneelGroepen } from "../rapport/paneel/hulp";
import { OpzetBron, useOpzetStand } from "../rapport/paneel/velden";
import { GroepInvoer } from "../rapport/RapportPanel";
import { ProjectVelden } from "./ProjectGegevensPanel";
import NormenEditor from "./NormenEditor";
import "../rapport/RapportPanel.css";
import "./ProjectGegevensPanel.css";

/** De velden van de projectgegevens die de teksten van het rapport invullen ({projectnaam} …). */
const INVUL_VELDEN = ["project_nummer", "project_naam", "opdrachtgever", "locatie"] as const;

/**
 * De projectgegevens waar hoofdstuk Uitgangspunten op rust: land en generatie van de normen,
 * gevolgklasse, betrouwbaarheidsklasse en ontwerplevensduur. Wat daaruit volgt (β, K_FI, de
 * factoren) rekent het hoofdstuk zelf uit.
 */
const GRONDSLAG_VELDEN = ["land", "eurocode_generatie", "CC", "RC", "DesignLife"] as const;

/** De projectgegevens waar 5.2 Wind op rust; buiten de Nederlandse bijlage staan ze er niet. */
const WIND_VELDEN = ["windgebied", "terreincategorie"] as const;

/**
 * Het invoerscherm van het blad van een hoofdstuk (rapport/hoofdstukPlek.ts): het formulier
 * van dat hoofdstuk uit het rapportpaneel, met dezelfde velden, keuzelijsten met
 * standaardteksten, tabellen en afbeeldingen. Het schrijft naar het rapport en de
 * projectgegevens zelf; het blad toont wat hier staat.
 *
 * `letterlijk`: het blad heeft de opmaak van het hoofdstuk nog als kopie in zijn tekst (van
 * vóór de plek). Dan staat erboven dat het formulier het blad pas vult na koppelen.
 */
export default function HoofdstukInvoer({ anker, letterlijk = false }: { anker: string; letterlijk?: boolean }) {
  const { t } = useTranslation("rapport");
  const rapport = useProjectStore((s) => s.rapport);
  const knoop = opzetVan(rapport).find((k) => k.id === anker);
  const groep = knoop ? paneelGroepen([knoop])[0] : undefined;
  return (
    <div className="rapport-panel hoofdstuk-invoer">
      <OpzetBron>
        <Kop anker={anker} titel={knoop ? titelVan(knoop, rapport) : anker} />
        {letterlijk && <Koppelen anker={anker} />}
        {!groep && <p className="rapport-melding-blok">{t("hoofdstukBlad.nietInOpzet")}</p>}
        {groep?.soort === "teksten" && (
          <section className="rapport-groep" data-sectie="projectgegevens">
            <div className="rapport-groep-kop"><h2>{t("hoofdstukBlad.gegevens")}</h2></div>
            <p className="rapport-intro">{t("hoofdstukBlad.gegevensIntro")}</p>
            <ProjectVelden namen={INVUL_VELDEN} twee />
          </section>
        )}
        {groep?.soort === "uitgangspunten" && (
          <section className="rapport-groep" data-sectie="projectgegevens">
            <div className="rapport-groep-kop"><h2>{t("hoofdstukBlad.grondslagen")}</h2></div>
            <p className="rapport-intro">{t("hoofdstukBlad.grondslagenIntro")}</p>
            <ProjectVelden namen={GRONDSLAG_VELDEN} />
            <h3 className="rapport-subkop">{t("hoofdstukBlad.normen")}</h3>
            <NormenEditor />
          </section>
        )}
        {groep?.soort === "belastingen" && (
          <section className="rapport-groep" data-sectie="projectgegevens">
            <div className="rapport-groep-kop"><h2>{t("hoofdstukBlad.wind")}</h2></div>
            <p className="rapport-intro">{t("hoofdstukBlad.windIntro")}</p>
            <ProjectVelden namen={WIND_VELDEN} />
          </section>
        )}
        {/* Een hoofdstuk met een eigen sectie (Uitgangspunten, Belastingen) zet zijn nummer voor de titel: dan de titel van het hoofdstuk. */}
        {groep && knoop && (
          <GroepInvoer groep={groep} titel={groep.soort === "teksten" ? t("hoofdstukBlad.formulier") : titelVan(knoop, rapport)} metInvulvelden={groep.soort === "teksten"} />
        )}
      </OpzetBron>
    </div>
  );
}

/** De kop van het scherm: het hoofdstuk met zijn nummer in het rapport, en wat het scherm doet. */
function Kop({ anker, titel }: { anker: string; titel: string }) {
  const { t } = useTranslation("rapport");
  const nummer = useOpzetStand().nummer(anker);
  return (
    <div className="rapport-kop">
      <h1>{nummer ? `${nummer} ${titel}` : titel}</h1>
      <p>{t("hoofdstukBlad.intro")}</p>
    </div>
  );
}

/**
 * Een blad met de opmaak van het hoofdstuk als kopie: het formulier vult het pas als het blad
 * een plek wordt. Koppelen vervangt de kopie; dat is één stap in ongedaan maken.
 */
function Koppelen({ anker }: { anker: string }) {
  const { t } = useTranslation("rapport");
  const invoer = useWeergaveInvoer(true);
  const koppel = () => {
    const s = useProjectStore.getState();
    const bladId = s.activeId;
    const ex = s.exemplaren.find((e) => e.id === bladId);
    if (!ex || !invoer || !confirm(t("hoofdstukBlad.koppelVraag"))) return;
    s.zetBron(bladId, gekoppeld(ex.source, anker, hoofdstukStukkenHtml(invoer).get(anker) ?? []));
  };
  return (
    <div className="rapport-melding-blok">
      <p>{t("hoofdstukBlad.kopie")}</p>
      <button type="button" className="oa-button rapport-knop oa-button--primary rapport-knop-primair" onClick={koppel}>{t("hoofdstukBlad.koppel")}</button>
    </div>
  );
}
