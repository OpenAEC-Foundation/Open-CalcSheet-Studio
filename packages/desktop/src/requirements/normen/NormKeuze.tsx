/**
 * Per project: welk normpakket per onderwerp geldt. Zonder keuze rekent de app met het
 * ingebouwde pakket. Eigen pakketten komen uit de normenbibliotheek (het venster
 * Normpakketten, NormpakkettenVenster.tsx) of uit een eerder opgeslagen project.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore } from "../../store/projectStore";
import { kernApi, useKern } from "../kern";
import { laadEigenNormen, useEigenNormen, useIngebouwdeNormen } from "./normenBibliotheek";
import "./Normen.css";

export default function NormKeuze() {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const klaar = useKern((s) => s.klaar);
  const normen = useProjectStore((s) => s.normpakketten);
  const kies = useProjectStore((s) => s.kiesNormpakket);
  const eigen = useEigenNormen((s) => s.pakketten);
  const ingebouwd = useIngebouwdeNormen();
  const onderwerpen = useMemo(() => (klaar ? kernApi.normonderwerpen() : []), [klaar]);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    void laadEigenNormen();
  }, []);

  if (!klaar) return null;
  return (
    <div className="pg-groep norm-keuze">
      <h2>
        <button type="button" className="norm-kopknop" onClick={() => setOpen(!open)}>{open ? "▾" : "▸"} {nl ? "Normpakketten voor dit project" : "Norm packages for this project"}</button>
        {Object.keys(normen.keuze).length > 0 && <small> · {Object.keys(normen.keuze).length} {nl ? "eigen keuze" : "own choice"}</small>}
      </h2>
      {open && (
        <>
          {onderwerpen.map((o) => {
            const opties = [...ingebouwd, ...normen.pakketten, ...eigen].filter((p, i, lijst) => p.onderwerp === o.id && lijst.findIndex((q) => q.id === p.id && q.versie === p.versie) === i);
            const waarde = normen.keuze[o.id] ?? "";
            return (
              <label key={o.id} className="norm-keuze-rij">
                <span>{o.naam}</span>
                <select
                  value={waarde}
                  onChange={(e) => {
                    const p = opties.find((x) => x.id === e.target.value);
                    kies(o.id, !p || p.ingebouwd ? null : p);
                  }}
                >
                  {opties.map((p) => (
                    <option key={`${p.id}@${p.versie}`} value={p.ingebouwd ? "" : p.id}>
                      {p.titel} {p.versie}{p.ingebouwd ? (nl ? " (ingebouwd)" : " (built in)") : p.licentie === "eigen_licentie" ? (nl ? " (eigen licentie)" : " (own licence)") : ""}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
          <p className="norm-uitleg">
            {nl ? "Een eigen normpakket leest u hieronder in, onder Normenbibliotheek. Het gekozen pakket gaat als kopie mee in het projectbestand." : "Load your own norm package below, under Norm library. A copy of the chosen package is saved in the project file."}
          </p>
        </>
      )}
    </div>
  );
}
