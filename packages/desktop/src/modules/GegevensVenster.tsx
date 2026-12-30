/**
 * Het venster met de gegevens van het project (`@node`): alle nodes met hun velden, hoe vaak ze
 * gebruikt worden en wat nog open staat. Wie hier een waarde wijzigt, wijzigt de rekentekst van
 * het blad waar de node staat; elke tekst die ernaar verwijst, volgt.
 */
import { Fragment, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { gegevenTekst, nodeVerwijzingen } from "@ifc-calc/core";
import Modal from "../components/Modal";
import { useProjectStore } from "../store/projectStore";
import { bladVanNode, useGegevensVenster, useNodes, zetNode } from "./nodes";
import "./modules.css";

export default function GegevensVenster() {
  const open = useGegevensVenster((s) => s.open);
  return open ? <Inhoud /> : null;
}

function Inhoud() {
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  const { zoek, alleenOpen, toon, sluit } = useGegevensVenster();
  const nodes = useNodes();
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const [concept, setConcept] = useState<Record<string, string>>({});
  const gebruik = useMemo(() => {
    const uit = new Map<string, number>();
    for (const e of exemplaren) for (const v of nodeVerwijzingen(e.source)) {
      const eerste = nodes.get(v.naam)?.velden[0]?.naam ?? "";
      const k = `${v.naam}.${v.veld || eerste}`;
      uit.set(k, (uit.get(k) ?? 0) + 1);
    }
    return uit;
  }, [exemplaren, nodes]);
  const z = zoek.trim().toLowerCase();
  const rijen = [...nodes.values()].flatMap((n) => {
    const eigen = !!bladVanNode(n.naam);
    return n.velden.map((v, i) => {
      const sleutel = i === 0 ? n.naam : `${n.naam}.${v.naam}`;
      const u = gegevenTekst(nodes, n.naam, v.naam, i18n.language);
      return { n, v, sleutel, vol: `${n.naam}.${v.naam}`, u, eigen };
    });
  }).filter((r) => (!alleenOpen || r.u.open) && (!z || `${r.vol} ${r.n.titel} ${r.u.tekst}`.toLowerCase().includes(z)));
  const openAantal = [...nodes.values()].reduce((s, n) => s + n.velden.filter((v) => gegevenTekst(nodes, n.naam, v.naam).open).length, 0);
  const bewaar = (naam: string, veld: string, vol: string) => {
    const w = concept[vol];
    if (w === undefined) return;
    zetNode(naam, veld, w);
    setConcept(({ [vol]: _weg, ...rest }) => rest);
  };
  return (
    <Modal open onClose={sluit} title={nl ? "Gegevens" : "Data"} width={860} height="78vh">
      <div className="gegevens-venster">
        <div className="gegevens-balk">
          <input autoFocus={rijen.length !== 1} value={zoek} placeholder={nl ? "Zoek op naam of waarde" : "Search by name or value"} onChange={(e) => toon(e.target.value, alleenOpen)} />
          <label><input type="checkbox" checked={alleenOpen} onChange={(e) => toon(zoek, e.target.checked)} /> {nl ? `Alleen nog open (${openAantal})` : `Only open (${openAantal})`}</label>
        </div>
        <div className="gegevens-lijst">
          <table>
            <thead><tr><th>{nl ? "Gegeven" : "Item"}</th><th>{nl ? "Waarde" : "Value"}</th><th>{nl ? "Gebruikt" : "Used"}</th></tr></thead>
            <tbody>
              {rijen.map(({ n, v, sleutel, vol, u, eigen }, i) => (
                <Fragment key={vol}>
                  {/* Per gegeven een kop: de velden van de opdrachtgever staan bij elkaar. */}
                  {rijen[i - 1]?.n !== n && (
                    <tr className="gegevens-groep"><th colSpan={3}>{n.titel || n.naam}<code>@{n.naam}</code></th></tr>
                  )}
                  <tr className={u.open ? "is-open" : undefined}>
                    <td>{v.naam.replace(/_/g, " ")}<small><code>@{sleutel}</code></small></td>
                    <td>
                      {eigen ? (
                        <input autoFocus={rijen.length === 1} value={concept[vol] ?? (v.waarde.startsWith("?") ? "" : v.waarde)} placeholder={u.open ? u.tekst : ""}
                          onChange={(e) => setConcept((c) => ({ ...c, [vol]: e.target.value }))}
                          onBlur={() => bewaar(n.naam, v.naam, vol)}
                          onKeyDown={(e) => { if (e.key === "Enter") { bewaar(n.naam, v.naam, vol); if (rijen.length === 1) sluit(); } }} />
                      ) : u.tekst}
                    </td>
                    <td>{gebruik.get(vol) ?? 0}×</td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
          {rijen.length === 0 && <p>{nl ? "Geen gegevens gevonden." : "No data found."}</p>}
        </div>
      </div>
    </Modal>
  );
}
