/**
 * De normenbibliotheek: de normpakketten waarmee de kern rekent. Ingebouwde pakketten
 * bevatten alleen openbare waarden; eigen pakketten leest u van schijf in (TOML of JSON)
 * en blijven op deze computer. Per pakket ziet u de waarden, tabellen en bronnen, en kunt
 * u het voor dit project gebruiken. Heeft een pakket een normnummer en staat die norm in
 * de normbestanden, dan opent "Norm openen" de eigen PDF.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore } from "../../store/projectStore";
import { lijstLokaleNormen, leesLokaleNorm } from "../../normen/lokaleNormen";
import { kernApi, useKern } from "../kern";
import i18next from "i18next";
import type { NormPakket } from "../typen";
import { bewaarEigenPakket, laadEigenNormen, useEigenNormen, useIngebouwdeNormen, verwijderEigenPakket } from "./normenBibliotheek";
import "./Normen.css";

const getal = (x: number) => x.toLocaleString(i18next.language, { maximumFractionDigits: 4 });

export default function NormBibliotheek({ zoek }: { zoek: string }) {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const klaar = useKern((s) => s.klaar);
  const ingebouwd = useIngebouwdeNormen();
  const eigen = useEigenNormen((s) => s.pakketten);
  const keuze = useProjectStore((s) => s.normpakketten.keuze);
  const kies = useProjectStore((s) => s.kiesNormpakket);
  const onderwerpen = useMemo(() => (klaar ? kernApi.normonderwerpen() : []), [klaar]);
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [fout, setFout] = useState("");
  const [pdfs, setPdfs] = useState<{ id: string; nummer: string; editie: string }[]>([]);
  const [normPdf, setNormPdf] = useState<{ url: string; naam: string } | null>(null);
  useEffect(() => () => { if (normPdf) URL.revokeObjectURL(normPdf.url); }, [normPdf]);
  const bestand = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void laadEigenNormen();
    void lijstLokaleNormen().then(setPdfs).catch(() => setPdfs([]));
  }, []);

  const alle = [...ingebouwd, ...eigen];
  const z = zoek.trim().toLowerCase();
  const gefilterd = alle.filter((p) => !z || `${p.titel} ${p.versie} ${p.onderwerp} ${p.document?.nummer ?? ""}`.toLowerCase().includes(z));
  const sleutel = (p: NormPakket) => `${p.ingebouwd ? "i" : "e"}:${p.id}@${p.versie}`;
  const detail = alle.find((p) => sleutel(p) === gekozen) ?? null;

  const lees = async (f: File | undefined) => {
    if (!f) return;
    setFout("");
    try {
      const p = kernApi.normpakketLees(await f.text());
      await bewaarEigenPakket(p);
      setGekozen(`e:${p.id}@${p.versie}`);
    } catch (err) {
      setFout(`${f.name}: ${(err as Error).message}`);
    }
  };

  const openNorm = async (p: NormPakket) => {
    const doc = p.document;
    const pdf = doc && pdfs.find((x) => x.nummer.toLowerCase() === doc.nummer.toLowerCase() && (!doc.editie || x.editie.toLowerCase() === doc.editie.toLowerCase()));
    if (!pdf) return;
    const blob = await leesLokaleNorm(pdf.id);
    // Geen window.open (in de werkplek mag de app geen venster openen): een link, zoals de
    // normbestanden van de app dat doen (LokaleNormen.tsx).
    if (blob) setNormPdf({ url: URL.createObjectURL(blob), naam: `${pdf.nummer} ${pdf.editie}.pdf` });
  };

  if (!klaar) return <p className="norm-uitleg">{nl ? "De rekenkern wordt geladen…" : "Loading the calculation kernel…"}</p>;

  return (
    <div className="norm-bieb">
      <div className="norm-lijst">
        <p className="norm-uitleg">
          {nl ? "Normpakketten bevatten de waarden en tabellen waarmee de app rekent. De ingebouwde pakketten hebben alleen openbare waarden. Een eigen pakket (TOML of JSON, zie de documentatie) blijft op deze computer; als u het in een project gebruikt, gaat er een kopie mee." : "Norm packages hold the values and tables the app calculates with. The built-in packages only have public values. Your own package (TOML or JSON, see the documentation) stays on this computer; when you use it in a project, a copy goes along."}
        </p>
        <div className="norm-knoppen">
          <button className="oa-button" onClick={() => bestand.current?.click()}>{nl ? "Eigen normpakket inlezen…" : "Load your own norm package…"}</button>
          <input ref={bestand} type="file" accept=".toml,.json" hidden onChange={(e) => { void lees(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {fout && <p className="norm-fout">{fout}</p>}
        {onderwerpen.map((o) => {
          const lijst = gefilterd.filter((p) => p.onderwerp === o.id);
          if (lijst.length === 0) return null;
          return (
            <section key={o.id}>
              <h4>{o.naam}</h4>
              {lijst.map((p) => {
                const actief = (keuze[o.id] ?? "") === p.id || (!keuze[o.id] && p.ingebouwd);
                return (
                  <button key={sleutel(p)} className={`norm-rij${gekozen === sleutel(p) ? " gekozen" : ""}`} onClick={() => setGekozen(sleutel(p))}>
                    <strong>{p.titel}</strong>
                    <span>
                      {nl ? "versie" : "version"} {p.versie} · {p.licentie === "openbaar" ? (nl ? "openbaar" : "public") : nl ? "eigen licentie" : "own licence"}{p.ingebouwd ? (nl ? " · ingebouwd" : " · built in") : ""}
                      {actief && (nl ? " · in dit project" : " · in this project")}
                    </span>
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
      <div className="norm-detail">
        {!detail ? (
          <p className="norm-uitleg">{nl ? "Kies een normpakket om de waarden te zien." : "Choose a norm package to see its values."}</p>
        ) : (
          <>
            <h3>{detail.titel}</h3>
            <p className="norm-uitleg">{detail.omschrijving}</p>
            <dl className="norm-kop">
              <dt>{nl ? "Versie" : "Version"}</dt><dd>{detail.versie}{detail.geldig_vanaf ? `${nl ? ", geldig vanaf" : ", valid from"} ${detail.geldig_vanaf}` : ""}</dd>
              <dt>{nl ? "Uitgever" : "Publisher"}</dt><dd>{detail.uitgever || "—"}</dd>
              <dt>{nl ? "Licentie" : "Licence"}</dt><dd>{detail.licentie === "openbaar" ? (nl ? "Openbaar" : "Public") : nl ? "Eigen licentie: blijft op deze computer" : "Own licence: stays on this computer"}</dd>
              {detail.document && <><dt>{nl ? "Norm" : "Standard"}</dt><dd>{detail.document.nummer} {detail.document.editie}</dd></>}
            </dl>
            <div className="norm-knoppen">
              {(keuze[detail.onderwerp] ?? "") === detail.id || (!keuze[detail.onderwerp] && detail.ingebouwd) ? (
                <span className="norm-actief">{nl ? "Geldt in dit project" : "Applies to this project"}</span>
              ) : (
                <button className="oa-button" onClick={() => kies(detail.onderwerp, detail.ingebouwd ? null : detail)}>{nl ? "Gebruik in dit project" : "Use in this project"}</button>
              )}
              {detail.document && pdfs.some((x) => x.nummer.toLowerCase() === detail.document!.nummer.toLowerCase()) && (
                <button className="oa-button" onClick={() => void openNorm(detail)}>{nl ? "Norm openen" : "Open the standard"}</button>
              )}
              {normPdf && (
                <>
                  <a href={normPdf.url} target="_blank" rel="noopener noreferrer">{nl ? "PDF openen" : "Open PDF"}</a>
                  <a href={normPdf.url} download={normPdf.naam}>{nl ? "PDF downloaden" : "Download PDF"}</a>
                </>
              )}
              {!detail.ingebouwd && (
                <button className="oa-button" onClick={() => { void verwijderEigenPakket(detail.id, detail.versie); setGekozen(null); }}>{nl ? "Uit de bibliotheek verwijderen" : "Remove from the library"}</button>
              )}
            </div>
            <table className="norm-tabel">
              <thead><tr><th>{nl ? "Omschrijving" : "Description"}</th><th className="getal">{nl ? "Waarde" : "Value"}</th><th>{nl ? "Bron" : "Source"}</th></tr></thead>
              <tbody>
                {detail.waarden.map((w) => (
                  <tr key={w.id} title={w.toelichting}>
                    <td>{w.label}<br /><code>{w.id}</code></td>
                    <td className="getal">{getal(w.waarde)} {w.eenheid}</td>
                    <td>{w.bron ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {detail.tabellen.map((t) => (
              <details key={t.id} className="norm-tabel-blok">
                <summary>{t.label} ({t.rijen.length} {nl ? "rijen" : "rows"}){t.bron ? ` · ${t.bron}` : ""}</summary>
                <table className="norm-tabel">
                  <thead><tr>{t.kolommen.map((k) => <th key={k} className="getal">{k}</th>)}</tr></thead>
                  <tbody>{t.rijen.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="getal">{getal(v)}</td>)}</tr>)}</tbody>
                </table>
              </details>
            ))}
            {detail.bronnen.length > 0 && (
              <ul className="norm-bronnen">
                {detail.bronnen.map((b) => <li key={b.code}><strong>{b.code}</strong> {b.url ? <a href={b.url} target="_blank" rel="noreferrer">{b.titel}</a> : b.titel}</li>)}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
