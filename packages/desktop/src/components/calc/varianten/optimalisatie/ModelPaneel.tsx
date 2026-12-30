import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  BLOK_STANDAARD,
  automatischeBlokken,
  dimensies,
  leesModel,
  modelTekst,
  ruimteVan,
  type OptBlok,
  type OptModel,
  type OptVariabele,
} from "../../../../rekenen/optimalisatie";
import type { VariantVeld } from "../velden";
import { getalTekst } from "../grafiek";
import Icoon from "../../../Icoon";
import { LETTERS, beginVariabele, doelenVan, groepenVan, laagVan, perKeuzeVan, staafmaatVan } from "./modelHulp";
import Teken from "./Teken";
import WapeningKeuze, { type Maat } from "./WapeningKeuze";

interface Props {
  model: OptModel;
  zet: (m: OptModel) => void;
  /** De module van het blad: die bepaalt de groepen van de variabelen. */
  module: string | undefined;
  eenheden: Record<string, string>;
  doelNaam: (naam: string) => string;
  velden: VariantVeld[];
  waarden: Record<string, string>;
  /** De uitkomsten van het blad die een getal zijn. */
  uitkomsten: string[];
  toon: (naam: string) => string;
  bezig: boolean;
  onStart: () => void;
  onAfbreken: () => void;
  onVerloop: () => void;
}

/** Een blok van het model dat in- en uitklapt, met titel en een korte samenvatting. */
function Sectie({ icoon, titel, samenvatting, open, wissel, children }: {
  icoon: ReactNode;
  titel: string;
  samenvatting: string;
  open: boolean;
  wissel: () => void;
  children: ReactNode;
}) {
  return (
    <section className={`opt-sectie${open ? " open" : ""}`}>
      <button className="opt-sectie-kop" onClick={wissel} aria-expanded={open}>
        <span className="opt-sectie-icoon" aria-hidden>{icoon}</span>
        <span className="opt-sectie-titel">
          <b>{titel}</b>
          <small>{samenvatting}</small>
        </span>
        <span className="opt-chevron" aria-hidden><Teken naam="open" /></span>
      </button>
      {open && <div className="opt-sectie-inhoud">{children}</div>}
    </section>
  );
}

/**
 * Het optimalisatiemodel, links in de tab: doelen, ontwerpvariabelen, randvoorwaarden en
 * zoekstrategieën. *Visueel* en *Code* bewerken hetzelfde model; de code is de tekstvorm
 * uit rekenen/optimalisatie.ts.
 */
export default function ModelPaneel({ model, zet, module, eenheden, doelNaam, velden, waarden, uitkomsten, toon, bezig, onStart, onAfbreken, onVerloop }: Props) {
  const { t, i18n } = useTranslation("werkruimte");
  const [weergave, setWeergave] = useState<"visueel" | "code">("visueel");
  const [open, setOpen] = useState<Record<string, boolean>>({ doelen: true, variabelen: true, voorwaarden: false, strategieen: false });
  const wissel = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const allesDicht = Object.values(open).every((x) => !x);

  const dims = dimensies(model, velden);
  const ruimte = ruimteVan(dims);
  const gelaagd = dims.some((d) => d.binnen);
  const SOORTEN: OptBlok["soort"][] = ["gelaagd", "convex", "genetisch", "afkoelen", "gradient", "patroon", "exact", "rooster", "verkennen"];
  const aantal = (n: number) => getalTekst(n, i18n.language, 0);
  const veldVan = (naam: string) => velden.find((v) => v.naam === naam);
  const label = (naam: string) => {
    const v = veldVan(naam);
    return v?.label ? v.label.charAt(0).toUpperCase() + v.label.slice(1) : v ? v.toonNaam : toon(naam);
  };

  // ── Doelen ──
  // De losse posten van een begroting (K_1, K_2 …) zijn geen doel naast hun totaal.
  const vrijeDoelen = uitkomsten.filter((u) => !(/^K_\d+$/.test(u) && uitkomsten.includes("K")) && !model.doelen.some((d) => d.uitkomst === u));
  const doelSamenvatting = model.doelen.length ? model.doelen.map((d) => `${doelNaam(d.uitkomst)}${eenheden[d.uitkomst] ? ` (${eenheden[d.uitkomst]})` : ""}`).join(" · ") : t("optimalisatie.geenDoel");

  /** De doelen met een klik; staat het hoofddoel daarbij, dan is er geen aparte regel voor nodig. */
  const snel = doelenVan(module).filter((d) => uitkomsten.includes(d.uitkomst));
  const snelDoel = snel.length > 1 && model.doelen[0]?.richting === "min" ? snel.find((d) => d.uitkomst === model.doelen[0].uitkomst) : undefined;

  // ── Variabelen ──
  const zetVariabele = (i: number, v: OptVariabele) => zet({ ...model, variabelen: model.variabelen.map((x, j) => (j === i ? v : x)) });
  const vrijeVelden = velden.filter((v) => !model.variabelen.some((x) => x.veld === v.naam));

  const leden = model.variabelen.map((v, i) => ({ v, i }));
  const vast = groepenVan(module).map((g) => ({ id: g.id, icoon: g.icoon, naam: t(`optimalisatie.groep.${g.id}`), leden: leden.filter((x) => g.velden.includes(x.v.veld)) }));
  const rest = leden.filter((x) => !vast.some((g) => g.leden.includes(x)));
  const groepen = [...vast, ...(rest.length ? [{ id: "overig", icoon: "", naam: vast.length ? t("optimalisatie.groep.overig") : "", leden: rest }] : [])].filter((g) => g.leden.length);

  /** Een wapeningslaag: de diameter en de afstand samen, als knoppen. Op de plaats van de eerste van de twee. */
  const wapening = (v: OptVariabele, i: number) => {
    const laag = laagVan(module, v.veld);
    const van = (veld: string) => model.variabelen.findIndex((x) => x.veld === veld && !x.gelijk && veldVan(veld)?.soort !== "keuze" && veldVan(veld));
    if (!laag || v.gelijk || !veldVan(v.veld)) return undefined;
    const [d, s] = [van(laag.diameter), van(laag.afstand)];
    if (i !== (d >= 0 ? d : s)) return null;
    const maat = (j: number): Maat | undefined => {
      if (j < 0) return undefined;
      const x = model.variabelen[j];
      return {
        v: x, soort: staafmaatVan(module, x.veld)!,
        aan: dims.find((q) => q.veld === x.veld)?.waarden ?? [],
        zet: (keuzes) => zetVariabele(j, { veld: x.veld, keuzes, ...(x.binnen ? { binnen: true } : {}) }),
      };
    };
    const weg = [d, s].filter((j) => j >= 0).map((j) => model.variabelen[j].veld);
    return (
      <WapeningKeuze key={v.veld} naam={label(v.veld).replace(/,[^,]*$/, "")} diameter={maat(d)} afstand={maat(s)}
        weg={() => zet({ ...model, variabelen: model.variabelen.filter((x) => !weg.includes(x.veld) && !weg.includes(x.gelijk ?? "")) })} />
    );
  };

  /** Eén variabele: naam, bereik met eenheid, en of hij aan een ander veld vastzit. */
  const variabele = (v: OptVariabele, i: number, groep?: { icoon: string; naam: string }) => {
    const veld = veldVan(v.veld);
    const dim = dims.find((d) => d.veld === v.veld);
    // Koppelen kan aan een getal in dezelfde eenheid dat zelf varieert.
    const koppelbaar = veld && veld.soort !== "keuze"
      ? model.variabelen.filter((x) => x.veld !== v.veld && !x.gelijk && !x.keuzes && veldVan(x.veld)?.eenheid === veld.eenheid)
      : [];
    const heeftVolgers = model.variabelen.some((x) => x.gelijk === v.veld);
    return (
      <div key={v.veld} className="opt-var">
        <div className="opt-rij">
          {groep?.icoon && <Icoon id={groep.icoon} uit="rapport" />}
          <span className={`opt-var-naam${groep?.icoon ? " kop" : ""}`} title={v.veld}>{groep?.icoon ? groep.naam : label(v.veld)}</span>
          {v.gelijk
            ? <span className="opt-gelijk">= {label(v.gelijk)}</span>
            : <span className="opt-teller" title={t("optimalisatie.aantalWaarden")}>{dim ? dim.waarden.length : 0}</span>}
          {!heeftVolgers && (v.gelijk || koppelbaar.length > 0) && (
            <select className={`opt-koppel${v.gelijk ? " aan" : ""}`} value={v.gelijk ?? ""} title={t("optimalisatie.koppelen")} aria-label={t("optimalisatie.koppelen")}
              onChange={(e) => zetVariabele(i, e.target.value ? { veld: v.veld, gelijk: e.target.value } : (veld ? beginVariabele(veld, waarden[veld.naam]) : { veld: v.veld }))}>
              <option value="">{t("optimalisatie.los")}</option>
              {(v.gelijk && !koppelbaar.some((k) => k.veld === v.gelijk) ? [{ veld: v.gelijk }, ...koppelbaar] : koppelbaar).map((k) => <option key={k.veld} value={k.veld}>= {label(k.veld)}</option>)}
            </select>
          )}
          <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.weg")}
            onClick={() => zet({ ...model, variabelen: model.variabelen.filter((x, j) => j !== i && x.gelijk !== v.veld) })}><Teken naam="weg" /></button>
        </div>
        {!veld ? (
          <p className="opt-fout">{t("optimalisatie.veldWeg")}</p>
        ) : v.gelijk ? null : veld.soort === "keuze" ? (
          <div className="opt-chips">
            {veld.keuzes.map((k) => {
              const aan = (v.keuzes ?? []).includes(k.value);
              return (
                <button key={k.value} className={`opt-chip${aan ? " aan" : ""}`} aria-pressed={aan}
                  onClick={() => zetVariabele(i, { ...v, keuzes: veld.keuzes.map((x) => x.value).filter((w) => (w === k.value ? !aan : (v.keuzes ?? []).includes(w))) })}>
                  {k.text}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="opt-bereik">
            {(["van", "tot", "stap"] as const).map((k) => (
              <label key={k}>
                <span>{t(`optimalisatie.${k}`)}</span>
                <span className="opt-met-eenheid">
                  <input inputMode="decimal" value={v[k] ?? ""} onChange={(e) => zetVariabele(i, { ...v, [k]: e.target.value })} />
                  {veld.eenheid && <em>{veld.eenheid}</em>}
                </span>
              </label>
            ))}
          </div>
        )}
      </div>
    );
  };

  /** Welke keuzes een kleiner raster krijgen, en welk: zo staat het bij de variabele. */
  const per = perKeuzeVan(module);
  const fijner = (() => {
    const f = per?.fijner;
    const v = f && model.variabelen.find((x) => x.veld === f.veld);
    const keuzes = f ? (model.variabelen.find((x) => x.veld === per!.veld)?.keuzes ?? []).filter((w) => f.keuzes.includes(w)) : [];
    if (!f || !v || !keuzes.length || !(Number((v.van ?? "").replace(",", ".")) > f.van) || !(model.strategieen.length === 1 && model.strategieen[0].automatisch)) return null;
    const naam = (w: string) => (veldVan(per!.veld)?.keuzes.find((k) => k.value === w)?.text ?? w).replace(/\s*\([^)]*\)\s*$/, "");
    return { veld: f.veld, keuzes: keuzes.map(naam).join(", "), van: getalTekst(f.van, i18n.language, 1), tot: v.van ?? "", stap: v.stap ?? "", eenheid: veldVan(f.veld)?.eenheid ?? "" };
  })();

  // ── Randvoorwaarden ──
  const actief = model.voorwaarden.filter((c) => !c.uit).length;
  const vrijeToetsen = uitkomsten.filter((u) => !model.voorwaarden.some((c) => c.uitkomst === u));

  // ── Strategieën ──
  const blokken = model.strategieen.reduce((n, s) => n + (s.automatisch ? automatischeBlokken(ruimte, gelaagd).length : s.blokken.length), 0);
  const zetBlokken = (si: number, b: OptBlok[]) => zet({ ...model, strategieen: model.strategieen.map((s, j) => (j === si ? { ...s, blokken: b } : s)) });

  return (
    <aside className="opt-model">
      <div className="opt-model-kop">
        <h3>{t("optimalisatie.model")}</h3>
        <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t(allesDicht ? "optimalisatie.allesOpen" : "optimalisatie.allesDicht")}
          onClick={() => setOpen(allesDicht ? { doelen: true, variabelen: true, voorwaarden: true, strategieen: true } : {})}>
          <Teken naam="open" />
        </button>
        <div className="opt-schakel" role="tablist">
          <button role="tab" aria-selected={weergave === "visueel"} className={weergave === "visueel" ? "aan" : ""} onClick={() => setWeergave("visueel")}>{t("optimalisatie.visueel")}</button>
          <button role="tab" aria-selected={weergave === "code"} className={weergave === "code" ? "aan" : ""} onClick={() => setWeergave("code")}>{t("optimalisatie.code.titel")}</button>
        </div>
      </div>

      {weergave === "code" ? (
        <CodeWeergave model={model} zet={zet} />
      ) : (
        <div className="opt-secties">
          <Sectie icoon={<Teken naam="doel" />} titel={t("optimalisatie.doelen")} samenvatting={doelSamenvatting} open={!!open.doelen} wissel={() => wissel("doelen")}>
            {snel.length > 1 && (
              <div className="opt-doelkeuze" role="radiogroup" aria-label={t("optimalisatie.hoofddoel")}>
                {snel.map((d) => {
                  const aan = model.doelen[0]?.uitkomst === d.uitkomst;
                  return (
                    <button key={d.id} type="button" role="radio" aria-checked={aan} className={aan ? "aan" : ""}
                      onClick={() => zet({ ...model, doelen: [{ uitkomst: d.uitkomst, richting: "min" }, ...model.doelen.slice(1).filter((x) => x.uitkomst !== d.uitkomst)] })}>
                      <Teken naam={d.id} />
                      <b>{t(`optimalisatie.minste.${d.id}`)}</b>
                      <small>{d.eenheid}</small>
                    </button>
                  );
                })}
              </div>
            )}
            {snelDoel && <p className="opt-uitleg">{t(`optimalisatie.minsteUitleg.${snelDoel.id}`)}</p>}
            {model.doelen.map((d, i) => i === 0 && snelDoel ? null : (
              <div key={d.uitkomst} className={`opt-doel${i === 0 ? " hoofd" : ""}`}>
                <span className="opt-doel-soort">
                  {t(i === 0 ? "optimalisatie.hoofddoel" : "optimalisatie.paretoDoel")} ·{" "}
                  <select className="opt-stil" value={d.richting} onChange={(e) => zet({ ...model, doelen: model.doelen.map((x, j) => (j === i ? { ...x, richting: e.target.value as "min" | "max" } : x)) })}>
                    <option value="min">{t("optimalisatie.minimaliseren")}</option>
                    <option value="max">{t("optimalisatie.maximaliseren")}</option>
                  </select>
                </span>
                <div className="opt-rij">
                  <select value={d.uitkomst} onChange={(e) => zet({ ...model, doelen: model.doelen.map((x, j) => (j === i ? { ...x, uitkomst: e.target.value } : x)) })}>
                    {[d.uitkomst, ...vrijeDoelen].map((u) => <option key={u} value={u}>{doelNaam(u) === toon(u) ? toon(u) : `${doelNaam(u)} (${toon(u)})`}{eenheden[u] ? `, ${eenheden[u]}` : ""}</option>)}
                  </select>
                  {i > 0 && (
                    <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.omhoog")} onClick={() => {
                      const l = [...model.doelen];
                      [l[i - 1], l[i]] = [l[i], l[i - 1]];
                      zet({ ...model, doelen: l });
                    }}><Teken naam="omhoog" /></button>
                  )}
                  <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.weg")} onClick={() => zet({ ...model, doelen: model.doelen.filter((_, j) => j !== i) })}><Teken naam="weg" /></button>
                </div>
              </div>
            ))}
            {vrijeDoelen.length > 0 && (
              <select className="opt-toevoegen" value="" onChange={(e) => e.target.value && zet({ ...model, doelen: [...model.doelen, { uitkomst: e.target.value, richting: "min" }] })}>
                <option value="">+ {t("optimalisatie.doelToevoegen")}</option>
                {[...vrijeDoelen].sort((a, b) => Number(snel.some((d) => d.uitkomst === b)) - Number(snel.some((d) => d.uitkomst === a))).map((u) => <option key={u} value={u}>{doelNaam(u)}</option>)}
              </select>
            )}
            {model.doelen.length > 0 && <p className="opt-uitleg">{t("optimalisatie.doelenUitleg", { count: model.doelen.length })}</p>}
          </Sectie>

          <Sectie icoon={<Teken naam="maten" />} titel={t("optimalisatie.variabelen")} samenvatting={t("optimalisatie.combinaties", { aantal: aantal(ruimte) })} open={!!open.variabelen} wissel={() => wissel("variabelen")}>
            {groepen.map((g) => (
              <div key={g.id} className="opt-groep">
                {g.naam && (g.leden.length > 1 || !g.icoon) && (
                  <div className="opt-groep-kop">
                    {g.icoon && <Icoon id={g.icoon} uit="rapport" />}
                    <b>{g.naam}</b>
                  </div>
                )}
                {g.leden.map(({ v, i }) => { const w = wapening(v, i); return w === undefined ? variabele(v, i, g.leden.length === 1 ? g : undefined) : w; })}
                {g.id === "paal" && <p className="opt-uitleg">{t("optimalisatie.paalUitleg")}</p>}
                {fijner && g.leden.some(({ v }) => v.veld === fijner.veld) && <p className="opt-uitleg">{t("optimalisatie.fijnerUitleg", fijner)}</p>}
              </div>
            ))}
            {vrijeVelden.length > 0 && (
              <select className="opt-toevoegen" value="" onChange={(e) => {
                const veld = veldVan(e.target.value);
                const maat = veld && staafmaatVan(module, veld.naam);
                const nieuw = veld && (maat ? { veld: veld.naam, keuzes: [...maat.begin], ...(gelaagd ? { binnen: true } : {}) } : beginVariabele(veld, waarden[veld.naam]));
                if (nieuw) zet({ ...model, variabelen: [...model.variabelen, nieuw] });
              }}>
                <option value="">+ {t("optimalisatie.variabeleToevoegen")}</option>
                {vrijeVelden.map((v) => <option key={v.naam} value={v.naam}>{v.label ? `${v.label} (${v.toonNaam})` : v.toonNaam}</option>)}
              </select>
            )}
          </Sectie>

          <Sectie icoon={<Teken naam="eisen" />} titel={t("optimalisatie.voorwaarden")} samenvatting={t("optimalisatie.actief", { actief, totaal: model.voorwaarden.length })} open={!!open.voorwaarden} wissel={() => wissel("voorwaarden")}>
            <label className="opt-rij opt-grens">
              <span>{t("optimalisatie.bladGrens")}</span>
              <input inputMode="decimal" value={String(model.grens).replace(".", i18n.language.startsWith("en") ? "." : ",")}
                onChange={(e) => {
                  const g = Number(e.target.value.replace(",", "."));
                  if (g > 0) zet({ ...model, grens: g });
                }} />
            </label>
            {model.voorwaarden.map((c, i) => (
              <div key={c.uitkomst} className={`opt-voorwaarde${c.uit ? " uit" : ""}`}>
                <input type="checkbox" checked={!c.uit} title={t("optimalisatie.aanUit")}
                  onChange={(e) => zet({ ...model, voorwaarden: model.voorwaarden.map((x, j) => (j === i ? { ...x, uit: e.target.checked ? undefined : true } : x)) })} />
                <span className="opt-var-naam">{toon(c.uitkomst)}</span>
                <select className="opt-stil" value={c.teken} onChange={(e) => zet({ ...model, voorwaarden: model.voorwaarden.map((x, j) => (j === i ? { ...x, teken: e.target.value as "<=" | ">=" } : x)) })}>
                  <option value="<=">≤</option>
                  <option value=">=">≥</option>
                </select>
                <input className="opt-klein" inputMode="decimal" defaultValue={String(c.grens)}
                  onBlur={(e) => {
                    const g = Number(e.target.value.replace(",", "."));
                    if (Number.isFinite(g)) zet({ ...model, voorwaarden: model.voorwaarden.map((x, j) => (j === i ? { ...x, grens: g } : x)) });
                  }} />
                <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.weg")} onClick={() => zet({ ...model, voorwaarden: model.voorwaarden.filter((_, j) => j !== i) })}><Teken naam="weg" /></button>
              </div>
            ))}
            {vrijeToetsen.length > 0 && (
              <select className="opt-toevoegen" value="" onChange={(e) => e.target.value && zet({ ...model, voorwaarden: [...model.voorwaarden, { uitkomst: e.target.value, teken: "<=", grens: 1 }] })}>
                <option value="">+ {t("optimalisatie.voorwaardeToevoegen")}</option>
                {vrijeToetsen.map((u) => <option key={u} value={u}>{toon(u)}</option>)}
              </select>
            )}
            <p className="opt-uitleg">{t("optimalisatie.voorwaardenUitleg")}</p>
          </Sectie>

          <Sectie icoon={<Teken naam="zoeken" />} titel={t("optimalisatie.strategieen")}
            samenvatting={t("optimalisatie.strategieAantal", { count: model.strategieen.length, blokken })}
            open={!!open.strategieen} wissel={() => wissel("strategieen")}>
            {model.strategieen.map((s, si) => {
              const getoond = s.automatisch ? automatischeBlokken(ruimte, gelaagd) : s.blokken;
              return (
                <div key={si} className="opt-strategie">
                  <div className="opt-rij">
                    <span className={`opt-letter l${si % 4}`}>{LETTERS[si] ?? "?"}</span>
                    <input className="opt-strategie-naam" value={s.naam} placeholder={t(s.automatisch ? "optimalisatie.automatisch" : "optimalisatie.strategie")}
                      onChange={(e) => zet({ ...model, strategieen: model.strategieen.map((x, j) => (j === si ? { ...x, naam: e.target.value } : x)) })} />
                    <label className="opt-auto" title={t("optimalisatie.automatischUitleg")}>
                      <input type="checkbox" checked={!!s.automatisch}
                        onChange={(e) => zet({ ...model, strategieen: model.strategieen.map((x, j) => (j === si ? { ...x, automatisch: e.target.checked || undefined, blokken: e.target.checked ? [] : automatischeBlokken(ruimte, gelaagd) } : x)) })} />
                      {t("optimalisatie.auto")}
                    </label>
                    {model.strategieen.length > 1 && (
                      <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.weg")} onClick={() => zet({ ...model, strategieen: model.strategieen.filter((_, j) => j !== si) })}><Teken naam="weg" /></button>
                    )}
                  </div>
                  <ol className="opt-blokken">
                    {getoond.map((b, bi) => (
                      <li key={bi}>
                        <span className="opt-blok-naam">{t(`optimalisatie.blok.${b.soort}`)}</span>
                        {!s.automatisch && <BlokInstellingen blok={b} zet={(nb) => zetBlokken(si, s.blokken.map((x, j) => (j === bi ? nb : x)))} />}
                        {!s.automatisch && (
                          <span className="opt-blok-knoppen">
                            {bi > 0 && <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.omhoog")} onClick={() => {
                              const l = [...s.blokken];
                              [l[bi - 1], l[bi]] = [l[bi], l[bi - 1]];
                              zetBlokken(si, l);
                            }}><Teken naam="omhoog" /></button>}
                            <button className="oa-icon-button oa-icon-button--small opt-icoonknop" title={t("optimalisatie.weg")} onClick={() => zetBlokken(si, s.blokken.filter((_, j) => j !== bi))}><Teken naam="weg" /></button>
                          </span>
                        )}
                        {!s.automatisch && <small className="opt-blok-uitleg">{t(`optimalisatie.blokUitleg.${b.soort}`)}</small>}
                      </li>
                    ))}
                  </ol>
                  {!s.automatisch && (
                    <select className="opt-toevoegen klein" value="" onChange={(e) => e.target.value && zetBlokken(si, [...s.blokken, BLOK_STANDAARD[e.target.value as OptBlok["soort"]]])}>
                      <option value="">+ {t("optimalisatie.blokToevoegen")}</option>
                      {SOORTEN.map((k) => <option key={k} value={k}>{t(`optimalisatie.blok.${k}`)}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
            {model.strategieen.length < LETTERS.length && (
              <select className="opt-toevoegen" value="" onChange={(e) => {
                const k = e.target.value;
                if (!k) return;
                const nieuw = k === "automatisch"
                  ? { naam: "", automatisch: true, blokken: [] }
                  : { naam: t(`optimalisatie.blok.${k}`), blokken: [BLOK_STANDAARD[k as OptBlok["soort"]]] };
                zet({ ...model, strategieen: [...model.strategieen, nieuw] });
              }}>
                <option value="">+ {t("optimalisatie.strategieToevoegen")}</option>
                <option value="automatisch">{t("optimalisatie.automatisch")}</option>
                {SOORTEN.map((k) => <option key={k} value={k}>{t(`optimalisatie.blok.${k}`)}</option>)}
              </select>
            )}
            <p className="opt-uitleg">{t("optimalisatie.strategieUitleg")}</p>
          </Sectie>
        </div>
      )}

      <div className="opt-model-voet">
        {bezig ? (
          <button className="oa-button oa-button--primary opt-knop hoofd" onClick={onAfbreken}><Teken naam="stop" /> {t("optimalisatie.afbreken")}</button>
        ) : (
          <button className="oa-button oa-button--primary opt-knop hoofd" disabled={!dims.length || !model.doelen.length} onClick={onStart}
            title={!model.doelen.length ? t("optimalisatie.eerstDoel") : !dims.length ? t("optimalisatie.eerstVariabele") : undefined}><Teken naam="start" /> {t(model.strategieen.length > 1 ? "optimalisatie.vergelijken" : "optimalisatie.optimaliseren")}</button>
        )}
        {!model.doelen.length && <p className="opt-uitleg opt-eerst" role="status">{t("optimalisatie.eerstDoel")}</p>}
        {model.doelen.length > 0 && !dims.length && <p className="opt-uitleg opt-eerst" role="status">{t("optimalisatie.eerstVariabele")}</p>}
        <button className="oa-button opt-knop" onClick={onVerloop}><Teken naam="zoeken" /> {t("optimalisatie.verloopBekijken")}</button>
      </div>
    </aside>
  );
}

/** De instellingen van één zoekblok, kort op een regel. */
function BlokInstellingen({ blok, zet }: { blok: OptBlok; zet: (b: OptBlok) => void }) {
  const { t } = useTranslation("werkruimte");
  const veld = (k: string, w: number) => (
    <label className="opt-blok-veld" key={k}>
      <span>{t(`optimalisatie.instelling.${k}`)}</span>
      <input inputMode="numeric" defaultValue={String(w)} onBlur={(e) => {
        const x = Math.round(Number(e.target.value));
        if (Number.isFinite(x) && x > 0) zet({ ...blok, [k]: x } as OptBlok);
      }} />
    </label>
  );
  if (blok.soort === "verkennen") return <span className="opt-blok-instellingen">{veld("aantal", blok.aantal)}{veld("zaad", blok.zaad)}</span>;
  if (blok.soort === "genetisch") return <span className="opt-blok-instellingen">{veld("populatie", blok.populatie)}{veld("generaties", blok.generaties)}{veld("zaad", blok.zaad)}</span>;
  if (blok.soort === "gelaagd") return <span className="opt-blok-instellingen">{veld("buiten", blok.buiten)}{veld("binnen", blok.binnen)}{veld("zaad", blok.zaad)}</span>;
  if (blok.soort === "afkoelen") return <span className="opt-blok-instellingen">{veld("max", blok.max)}{veld("zaad", blok.zaad)}</span>;
  if ("max" in blok) return <span className="opt-blok-instellingen">{veld("max", blok.max)}</span>;
  return null;
}

/** De tekstvorm: bij elke wijziging gelezen; een foute regel staat eronder en telt niet mee. */
function CodeWeergave({ model, zet }: { model: OptModel; zet: (m: OptModel) => void }) {
  const { t, i18n } = useTranslation("werkruimte");
  const taal = i18n.language;
  const [tekst, setTekst] = useState(() => modelTekst(model, taal));
  const [fouten, setFouten] = useState<{ regel: number; sleutel: string }[]>([]);
  // Verandert het model buiten deze weergave (Herstellen), dan de nieuwe tekst.
  useEffect(() => {
    if (leesModel(tekst).fouten.length === 0 && modelTekst(leesModel(tekst).model) !== modelTekst(model)) setTekst(modelTekst(model, taal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);
  return (
    <div className="opt-code">
      <textarea spellCheck={false} value={tekst} aria-label={t("optimalisatie.code.titel")}
        onChange={(e) => {
          setTekst(e.target.value);
          const r = leesModel(e.target.value);
          setFouten(r.fouten);
          zet(r.model);
        }} />
      {fouten.length > 0 && (
        <ul className="opt-code-fouten">
          {fouten.map((f) => <li key={f.regel}>{t("optimalisatie.code.regel", { regel: f.regel })}: {t(`optimalisatie.code.${f.sleutel}`)}</li>)}
        </ul>
      )}
      <p className="opt-uitleg">{t("optimalisatie.code.uitleg")}</p>
    </div>
  );
}
