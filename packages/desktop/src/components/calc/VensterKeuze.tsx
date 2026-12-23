import { useTranslation } from "react-i18next";
import type { Sprite } from "../ribbon/calcIcons";
import Icoon from "../Icoon";
import type { SplitModus, Venster } from "../../mcp/appKoppeling";
import { wisselVenster } from "./vensters";
import "./VensterKeuze.css";

const ICOON: Record<Venster, [string, Sprite]> = {
  c: ["category.code", "graaf"],
  v: ["section.box", "standard"],
  u: ["calculation.audit", "calculations"],
};

/**
 * De vensters van een rekenblad: code, beeld en uitwerking, elk los aan of uit. Staat er iets
 * anders open (een canvas, varianten, een voorbeeld), dan brengt een klik de vensters terug.
 */
export default function VensterKeuze({ modus, open, metBeeld, beeldNaam, kies }: {
  modus: SplitModus;
  /** De vensters staan nu in beeld. */
  open: boolean;
  metBeeld: boolean;
  beeldNaam: string;
  kies: (m: SplitModus) => void;
}) {
  const { t } = useTranslation("werkruimte");
  const naam: Record<Venster, string> = { c: t("paneel.code"), v: beeldNaam, u: t("paneel.uitwerking") };
  return (
    <div className="venster-keuze" role="group" aria-label={t("weergave.vensters")}>
      {(["c", "v", "u"] as const).filter((v) => v !== "v" || metBeeld).map((v) => (
        <button key={v} type="button" className="venster-knop" aria-pressed={open && modus.includes(v)} title={t("weergave.vensterUitleg")}
          onClick={() => kies(wisselVenster(modus, v, open))}>
          <Icoon id={ICOON[v][0]} uit={ICOON[v][1]} />{naam[v]}
        </button>
      ))}
    </div>
  );
}
