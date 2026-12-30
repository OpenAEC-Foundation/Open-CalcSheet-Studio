/** De inleiding van een rapport op papier (inleiding.ts): een los blok per onderdeel. */
import type { ReactElement } from "react";
import { inleidingVoor, type RapportSoort } from "./inleiding";
import "../plan/PlanAfdruk.css";

export function inleidingBlokken(soort: RapportSoort, gegevens: Record<string, string>): ReactElement[] {
  const i = inleidingVoor(soort, gegevens);
  return [
    <h3 key="inl-kop" className="plan-papier-kop">Inleiding</h3>,
    <p key="inl-aanleiding">{i.aanleiding}</p>,
    <p key="inl-doel">{i.doel} Het beantwoordt deze vragen:</p>,
    <ol key="inl-vragen" className="inleiding-papier-vragen">{i.vragen.map((v) => <li key={v}>{v}</li>)}</ol>,
    <p key="inl-lees">{i.leeswijzer}</p>,
  ];
}
