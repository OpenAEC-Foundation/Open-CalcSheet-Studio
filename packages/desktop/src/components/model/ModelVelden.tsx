/**
 * De invoer van een parametrisch model in het paneel van het scherm Model (model/rekenModel.ts):
 * een rij per veld, met de naam, de uitleg en het getal of de keuzelijst. Een getal gaat naar het
 * blad met Enter, met de pijltjes en als het veld de focus verliest; een foute invoer blijft
 * staan en wordt niet opgeslagen.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DUBBELZINNIG, leesCel } from "../calc/varianten/velden";
import { naamDelen } from "../calc/invoer/velden";
import { useProjectStore } from "../../store/projectStore";
import type { ModelVeld } from "../../model/rekenModel";
import { beeldenVan } from "../keuze/beelden";
import KeuzePlaatjes from "../keuze/KeuzePlaatjes";

/** Hoeveel een pijltje het getal verandert, per eenheid. */
const STAP: Record<string, number> = { m: 0.1, cm: 1, mm: 10, deg: 1 };

/** De sleutel van een veld in de DOM: een klik op een maat in het beeld zet daar de focus. */
export const veldSleutel = (v: Pick<ModelVeld, "bladId" | "veld">) => `${v.bladId}.${v.veld.naam}`;

/** Een keuzelijst met plaatjes. */
function PlaatjesRij({ v, beelden }: { v: ModelVeld; beelden: NonNullable<ReturnType<typeof beeldenVan>> }) {
  const zetWaarde = useProjectStore((s) => s.zetWaarde);
  const label = v.veld.label || v.veld.toonNaam;
  return (
    <div className="model-plaatjes" data-veld={veldSleutel(v)}>
      <span className="model-veld-label">{label}</span>
      <KeuzePlaatjes naam={v.veld.naam} label={label} beelden={beelden} waarde={v.waarde}
        keuzes={v.veld.keuzes.map((k) => ({ waarde: k.value, tekst: k.text }))} kies={(w) => zetWaarde(v.bladId, v.veld.naam, w)} />
    </div>
  );
}

function Rij({ v }: { v: ModelVeld }) {
  const { t, i18n } = useTranslation("werkruimte");
  const zetWaarde = useProjectStore((s) => s.zetWaarde);
  const komma = !i18n.language.startsWith("en");
  const rust = komma ? v.waarde.replace(".", ",") : v.waarde;
  const [tekst, zetTekst] = useState(rust);
  const [fout, zetFout] = useState("");
  const ongedaan = useRef(false);
  useEffect(() => {
    zetTekst(rust);
    zetFout("");
  }, [rust]);
  const { basis, index } = naamDelen(v.veld.toonNaam);
  const eenheid = v.veld.eenheid === "deg" ? "°" : v.veld.eenheid;

  const bewaar = (nu: string) => {
    if (nu.trim() === rust) {
      zetFout("");
      return;
    }
    const gelezen = nu.trim() ? leesCel(v.veld, nu) : { fout: nu };
    if ("fout" in gelezen) zetFout(gelezen.fout === DUBBELZINNIG ? t("model.reken.dubbelzinnig") : t("model.reken.geenGetal"));
    else zetWaarde(v.bladId, v.veld.naam, gelezen.waarde.replace(/^(\s*-?\d+),(\d+\s*)$/, "$1.$2"));
  };

  return (
    <label className="model-veld" title={v.veld.label || v.veld.toonNaam}>
      <span className="model-veld-naam">{v.veld.soort === "keuze" ? "" : <i>{basis}{index && <sub>{index}</sub>}</i>}</span>
      <span className="model-veld-label">{v.veld.label || v.veld.toonNaam}</span>
      {v.veld.soort === "keuze" ? (
        <select data-veld={veldSleutel(v)} value={v.waarde} onChange={(e) => zetWaarde(v.bladId, v.veld.naam, e.target.value)}>
          {v.veld.keuzes.map((k) => <option key={k.value} value={k.value}>{k.text}</option>)}
        </select>
      ) : (
        <span className="model-veld-getal">
          <input data-veld={veldSleutel(v)} type="text" inputMode="decimal" autoComplete="off" value={tekst} aria-invalid={!!fout}
            onChange={(e) => zetTekst(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => {
              // Uit het veld zelf: is de app druk, dan loopt de stand van React achter op wat er staat.
              if (ongedaan.current) ongedaan.current = false;
              else bewaar(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") bewaar(e.currentTarget.value);
              if (e.key === "Escape") {
                e.stopPropagation();
                ongedaan.current = true;
                zetTekst(rust);
                zetFout("");
                e.currentTarget.blur();
              }
              const stap = STAP[v.veld.eenheid];
              const getal = Number(tekst.replace(",", "."));
              if (stap && Number.isFinite(getal) && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                e.preventDefault();
                const nu = String(Math.round((getal + (e.key === "ArrowUp" ? stap : -stap)) * 1000) / 1000);
                zetTekst(komma ? nu.replace(".", ",") : nu);
                bewaar(nu);
              }
            }} />
          <span>{eenheid}</span>
        </span>
      )}
      {fout && <span className="model-veld-fout" role="alert">{fout}</span>}
    </label>
  );
}

export default function ModelVelden({ velden }: { velden: readonly ModelVeld[] }) {
  const exemplaren = useProjectStore((s) => s.exemplaren);
  return (
    <div className="model-velden">
      {velden.map((v) => {
        const beelden = v.veld.soort === "keuze" ? beeldenVan(exemplaren.find((e) => e.id === v.bladId)?.templateId, v.veld.naam) : null;
        return beelden ? <PlaatjesRij key={veldSleutel(v)} v={v} beelden={beelden} /> : <Rij key={veldSleutel(v)} v={v} />;
      })}
    </div>
  );
}
