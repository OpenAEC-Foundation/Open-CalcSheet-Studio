import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { catalogusProfielen, catalogusReeksen, profielSleutel, type CatalogusProfiel } from "@ifc-calc/core";
import type { BeeldProps } from "./InvoerPaneel";
import { PROFIEL_VELD, filterProfielen, profielUitInvoer } from "./profielKiezer";
import { standaardInvoer } from "./velden";

/**
 * De profieltabel boven het invoerformulier van het hulpmiddel Staalprofielen: alle
 * profielen van de catalogus (packages/core/src/profielCatalogus.ts), te doorzoeken op
 * naam en te beperken tot één reeks. Een klik op een rij zet dat profiel in het blad.
 *
 * De tabel toont de waarden zoals de profieltabellen ze schrijven (cm², cm⁴, cm³, kg/m);
 * het blad zelf leest dezelfde catalogus met de functie `profiel`.
 */

/** De kolommen na de naam: het symbool, zijn index en de eenheid. Symbolen en eenheden, in elke taal gelijk. */
const KOLOMMEN: readonly (readonly [symbool: string, index: string, eenheid: string])[] = [
  ["h", "", "mm"], ["b", "", "mm"], ["A", "", "cm²"], ["G", "", "kg/m"], ["I", "y", "cm⁴"], ["W", "el,y", "cm³"], ["I", "z", "cm⁴"],
];

const getal = (v: number, cijfers: number, taal: string) =>
  new Intl.NumberFormat(taal, { maximumSignificantDigits: cijfers, useGrouping: false }).format(v);

function Rij({ p, gekozen, taal, onKies }: { p: CatalogusProfiel; gekozen: boolean; taal: string; onKies: () => void }) {
  const ref = useRef<HTMLTableRowElement>(null);
  // Het gekozen profiel in beeld: bij het openen van het blad en na het wisselen van reeks.
  useEffect(() => {
    if (gekozen) ref.current?.scrollIntoView({ block: "nearest" });
  }, [gekozen]);
  return (
    <tr
      ref={ref}
      className={gekozen ? "ip-pk-gekozen" : undefined}
      tabIndex={0}
      aria-selected={gekozen}
      onClick={onKies}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onKies();
        }
      }}
    >
      <th scope="row">{p.naam}</th>
      <td>{getal(p.h, 5, taal)}</td>
      <td>{getal(p.b, 5, taal)}</td>
      <td>{getal(p.A / 100, 4, taal)}</td>
      <td>{getal((p.A * 7850) / 1e6, 3, taal)}</td>
      <td>{getal(p.Iy / 1e4, 4, taal)}</td>
      <td>{getal(p.Wely / 1e3, 4, taal)}</td>
      <td>{getal(p.Iz / 1e4, 4, taal)}</td>
    </tr>
  );
}

export default function ProfielKiezerBeeld({ source, lees, zet }: BeeldProps) {
  const { t, i18n } = useTranslation("beelden");
  const alle = useMemo(() => catalogusProfielen(), []);
  const reeksen = useMemo(() => catalogusReeksen(), []);
  // Zonder ingevulde waarde rekent het blad met zijn standaardprofiel: dat is dan het gekozen profiel.
  const gekozen = profielUitInvoer(lees(PROFIEL_VELD) ?? standaardInvoer(source)[PROFIEL_VELD]?.beginwaarde);
  const gekozenSleutel = gekozen ? profielSleutel(gekozen) : "";
  const gekozenReeks = alle.find((p) => profielSleutel(p.naam) === gekozenSleutel)?.reeks;
  const [zoek, setZoek] = useState("");
  // Begint bij de reeks van het gekozen profiel; zonder zoektekst is "alle reeksen" te veel om te overzien.
  const [reeks, setReeks] = useState<string>(gekozenReeks ?? reeksen[0] ?? "");
  const lijst = useMemo(() => filterProfielen(alle, zoek, reeks), [alle, zoek, reeks]);

  return (
    <div className="ip-pk">
      <div className="ip-pk-balk">
        <input
          type="search"
          className="ip-pk-zoek"
          value={zoek}
          placeholder={t("profielKiezer.zoek")}
          aria-label={t("profielKiezer.zoek")}
          onChange={(e) => {
            setZoek(e.target.value);
            // Zoeken gaat door alle reeksen: wie "IPE 3" typt, zoekt niet in de reeks die toevallig openstaat.
            if (e.target.value.trim()) setReeks("");
          }}
        />
        <select className="ip-pk-reeks" value={reeks} aria-label={t("profielKiezer.reeks")} onChange={(e) => setReeks(e.target.value)}>
          <option value="">{t("profielKiezer.alle")}</option>
          {reeksen.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <span className="ip-pk-aantal">{t("profielKiezer.aantal", { count: lijst.length })}</span>
      </div>
      <div className="ip-pk-tabel">
        {lijst.length === 0 ? (
          <p className="ip-leeg">{t("profielKiezer.geen")}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">{t("profielKiezer.profiel")}</th>
                {KOLOMMEN.map(([symbool, index, eenheid]) => (
                  <th key={symbool + index} scope="col">
                    {symbool}
                    {index && <sub>{index}</sub>}
                    <small>{` ${eenheid}`}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lijst.map((p) => (
                <Rij
                  key={p.naam}
                  p={p}
                  taal={i18n.language}
                  gekozen={profielSleutel(p.naam) === gekozenSleutel}
                  onKies={() => zet(PROFIEL_VELD, `"${p.naam}"`)}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="ip-pk-uitleg">{t("profielKiezer.klik")}</p>
    </div>
  );
}
