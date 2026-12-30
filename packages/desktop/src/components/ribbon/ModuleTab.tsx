import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import RibbonGroup from "./RibbonGroup";
import RibbonButton from "./RibbonButton";
import RibbonButtonStack from "./RibbonButtonStack";
import { Uitklap } from "./RekentaalTab";
import { b2 } from "./calcIcons";
import { useTranslation } from "react-i18next";
import { useModuleLint, type LintGroep, type LintKnop } from "../../store/moduleLint";
import { useProjectStore } from "../../store/projectStore";
import { isRequirementsBlad } from "../../store/spreadsheetBlad";
import { bewaarBladAlsTemplate } from "../../requirements/templates/inApp";

/** Kleine knoppen na elkaar staan per drie onder elkaar, zoals in de andere tabs. */
function inStapels(knoppen: LintKnop[]): (LintKnop | LintKnop[])[] {
  const uit: (LintKnop | LintKnop[])[] = [];
  for (const k of knoppen) {
    const laatste = uit[uit.length - 1];
    if (k.klein && Array.isArray(laatste) && laatste.length < 3) laatste.push(k);
    else uit.push(k.klein ? [k] : k);
  }
  return uit;
}

/** Een knop met keuzes: hij toont de keuze die geldt, en klapt de andere eronder uit. */
function KeuzeKnop({ k }: { k: LintKnop }) {
  const [open, setOpen] = useState(false);
  const anker = useRef<HTMLSpanElement>(null);
  const keuzes = k.keuzes ?? [];
  const nu = keuzes.find((x) => x.actief) ?? k;
  return (
    <span ref={anker} className="rekentaal-menu-anker">
      <button type="button" className={`ribbon-btn lint-keuze${k.klein ? " small" : ""}`} title={k.titel ?? k.label} disabled={k.uitgeschakeld}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <div className="ribbon-btn-icon" dangerouslySetInnerHTML={{ __html: b2(nu.icoon, nu.sprite ?? "calculations") }} />
        <span className="ribbon-btn-label">{nu.label}</span>
      </button>
      {open && anker.current && createPortal(
        <Uitklap anker={anker.current} onSluit={() => setOpen(false)} className="rekentaal-menu">
          <div className="rekentaal-menu-sectie" role="menu">
            {keuzes.map((x) => (
              <button key={x.id} type="button" role="menuitemradio" aria-checked={!!x.actief} disabled={x.uitgeschakeld} className={`rekentaal-menu-rij lint-keuze-rij${x.actief ? " gekozen" : ""}`}
                onClick={() => { x.doe(); setOpen(false); }}>
                <span className="ribbon-btn-icon" dangerouslySetInnerHTML={{ __html: b2(x.icoon, x.sprite ?? "calculations") }} />
                <span>{x.label}</span>
              </button>
            ))}
          </div>
        </Uitklap>,
        document.body,
      )}
    </span>
  );
}

function Knop({ k }: { k: LintKnop }) {
  if (k.keuzes) return <KeuzeKnop k={k} />;
  return (
    <RibbonButton
      icon={b2(k.icoon, k.sprite ?? "calculations")}
      label={k.label}
      title={k.titel}
      size={k.klein ? "small" : "large"}
      active={k.actief}
      disabled={k.uitgeschakeld}
      onClick={k.doe}
    />
  );
}

/**
 * Het lint van de module die openstaat: de groepen en knoppen die zijn editor aanmeldt
 * (store/moduleLint.ts). Is dat een Requirements-blad, dan komt er een groep Template bij om het
 * blad als eigen rapporttemplate te bewaren (requirements/templates/). Bij een rapport staan deze
 * groepen in de tab Rapporten en Requirements (RapportenTab.tsx).
 */
export function ModuleGroepen() {
  const { t } = useTranslation("rapporttemplates");
  const groepen = useModuleLint((s) => s.groepen);
  const eigenaar = useModuleLint((s) => s.eigenaar);
  const isBlad = useProjectStore((s) => s.exemplaren.some((e) => e.id === eigenaar && isRequirementsBlad(e)));
  const alle: LintGroep[] = isBlad && eigenaar
    ? [...groepen, {
        label: t("lint.groep"),
        knoppen: [{ id: "bewaar-als-template", label: t("lint.bewaar"), titel: t("lint.bewaarUitleg"), icoon: "file.save", sprite: "standard", doe: () => bewaarBladAlsTemplate(eigenaar) }],
      }]
    : groepen;
  return (
    <>
        {alle.map((g) => (
          <RibbonGroup key={g.label} label={g.label}>
            {inStapels(g.knoppen).map((x) =>
              Array.isArray(x) ? (
                <RibbonButtonStack key={x[0].id}>{x.map((k) => <Knop key={k.id} k={k} />)}</RibbonButtonStack>
              ) : (
                <Knop key={x.id} k={x} />
              ),
            )}
          </RibbonGroup>
        ))}
    </>
  );
}

/** De eigen tab van een scherm dat geen rapport is: Model, Bouwplaats. */
export default function ModuleTab() {
  return <div className="ribbon-content"><div className="ribbon-groups"><ModuleGroepen /></div></div>;
}
