/**
 * De hoofdkeuzes van een ontwerp als plaatjes boven de onderdelen: de vorm, de plek aan het huis,
 * de kap, de fundering. De plaatjes staan in components/keuze/beelden.ts. De andere keuzelijsten
 * met plaatjes staan onder Opties (ModelVelden.tsx).
 */
import type { ModelVeld } from "../../model/rekenModel";
import { beeldenVan, HOOFDKEUZES } from "../keuze/beelden";
import KeuzePlaatjes from "../keuze/KeuzePlaatjes";
import { veldSleutel } from "./ModelVelden";

export const isVormKeuze = (v: ModelVeld, top: { id: string; templateId?: string }) =>
  v.bladId === top.id && v.veld.soort === "keuze" && HOOFDKEUZES.includes(v.veld.naam) && !!beeldenVan(top.templateId, v.veld.naam);

const plek = (v: ModelVeld) => HOOFDKEUZES.indexOf(v.veld.naam);

/** Een keuzelijst met plaatjes die geen hoofdkeuze is. */
export const isOptie = (v: ModelVeld, top: { id: string; templateId?: string }) =>
  v.bladId === top.id && v.veld.soort === "keuze" && !HOOFDKEUZES.includes(v.veld.naam) && !!beeldenVan(top.templateId, v.veld.naam);

/** Om de hoek van het huis volgt de vorm uit de hoek: dan valt er geen vorm te kiezen. */
const doetNietMee = (v: ModelVeld, keuzes: readonly ModelVeld[]) => v.veld.naam === "vorm" && keuzes.some((k) => k.veld.naam === "plek" && k.waarde === "3");

export default function VormKeuze({ keuzes, templateId, zet }: { keuzes: readonly ModelVeld[]; templateId?: string; zet: (v: ModelVeld, waarde: string) => void }) {
  return (
    <div className="mv">
      {keuzes.filter((v) => !doetNietMee(v, keuzes)).sort((a, b) => plek(a) - plek(b)).map((v) => {
        const label = v.veld.label || v.veld.toonNaam;
        return (
          <div key={veldSleutel(v)} className="mv-rij" data-vorm={v.veld.naam}>
            <span>{label}</span>
            <KeuzePlaatjes naam={v.veld.naam} label={label} beelden={beeldenVan(templateId, v.veld.naam) ?? {}} waarde={v.waarde}
              keuzes={v.veld.keuzes.map((k) => ({ waarde: k.value, tekst: k.text }))} kies={(w) => zet(v, w)} />
          </div>
        );
      })}
    </div>
  );
}
