/**
 * De werkruimte van een blad van de extensie Requirements (docs/requirements.md): per
 * bladsoort de editor. App.tsx toont dit onder de tabbalk van het blad; zo krijgt App er
 * geen haken bij en blijft de hookvolgorde daar gelijk.
 */
import type { Exemplaar } from "../store/projectStore";
import { isPlanBlad } from "../store/planBlad";
import { isOppervlakteBlad } from "../store/oppervlakteBlad";
import { isPveBlad } from "../store/pveBlad";
import { isBblBlad } from "../store/bblBlad";
import { isEnergieBlad } from "../store/energieBlad";
import { isOpleverBlad } from "../store/opleverBlad";
import { isQuickscanBlad } from "../store/quickscanBlad";
import PlanEditor from "./plan/PlanEditor";
import BestekEditor from "./bestek/BestekEditor";
import OppervlakteEditor from "./oppervlakte/OppervlakteEditor";
import PveEditor from "./pve/PveEditor";
import BblEditor from "./bbl/BblEditor";
import OpleverEditor from "./oplevering/OpleverEditor";
import QuickscanEditor from "./quickscan/QuickscanEditor";
import EnergieEditor from "../energie/EnergieEditor";

/** De sleutel (werkruimte) van de eerste tab boven het blad: de naam van de editor. */
export function requirementsTabSleutel(ex: Exemplaar): string {
  if (isPlanBlad(ex)) return ex.plan?.bibliotheek === "bestek" ? "requirements.tabBestek" : "requirements.tabPlan";
  if (isOppervlakteBlad(ex)) return "requirements.tabOppervlakte";
  if (isPveBlad(ex)) return "requirements.tabPve";
  if (isBblBlad(ex)) return "requirements.tabBbl";
  if (isEnergieBlad(ex)) return "requirements.tabEnergie";
  if (isOpleverBlad(ex)) return "requirements.tabOplevering";
  return "requirements.tabQuickscan";
}

/** De editor van het blad; `key` op het blad, zodat een ander blad met een schone editor begint. */
export default function RequirementsBlad({ ex }: { ex: Exemplaar }) {
  if (isPlanBlad(ex)) return ex.plan?.bibliotheek === "bestek" ? <BestekEditor key={ex.id} ex={ex} /> : <PlanEditor key={ex.id} ex={ex} />;
  if (isOppervlakteBlad(ex)) return <OppervlakteEditor key={ex.id} ex={ex} />;
  if (isPveBlad(ex)) return <PveEditor key={ex.id} ex={ex} />;
  if (isBblBlad(ex)) return <BblEditor key={ex.id} ex={ex} />;
  if (isEnergieBlad(ex)) return <EnergieEditor key={ex.id} ex={ex} />;
  if (isOpleverBlad(ex)) return <OpleverEditor key={ex.id} ex={ex} />;
  if (isQuickscanBlad(ex)) return <QuickscanEditor key={ex.id} ex={ex} />;
  return null;
}
