/**
 * Het venster Normpakketten (lint, tab Requirements): per onderwerp het pakket dat in dit
 * project geldt (NormKeuze), en daaronder de normenbibliotheek om pakketten te bekijken en
 * eigen pakketten in te lezen (NormBibliotheek). Zie docs/normen.md.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import Modal from "../../components/Modal";
import { laadKern } from "../kern";
import NormKeuze from "./NormKeuze";
import NormBibliotheek from "./NormBibliotheek";

export const useNormpakkettenVenster = create<{ open: boolean }>(() => ({ open: false }));

export default function NormpakkettenVenster() {
  const open = useNormpakkettenVenster((s) => s.open);
  const [zoek, setZoek] = useState("");
  const { i18n } = useTranslation();
  const nl = i18n.language.startsWith("nl");
  // Een project zonder Requirements-blad heeft de kern nog niet geladen (kernOpAfroep.ts).
  useEffect(() => {
    if (open) laadKern().catch((err) => console.error("Requirements-kern laden mislukt:", err));
  }, [open]);
  if (!open) return null;
  return (
    <Modal open onClose={() => useNormpakkettenVenster.setState({ open: false })} title={nl ? "Normpakketten" : "Norm packages"} width={980} height="85vh">
      <div className="norm-venster">
      <NormKeuze />
      <h2 className="norm-bieb-kop">{nl ? "Normenbibliotheek" : "Norm library"}</h2>
      <input className="norm-zoek" type="search" placeholder={nl ? "Zoeken…" : "Search…"} value={zoek} onChange={(e) => setZoek(e.target.value)} />
      <NormBibliotheek zoek={zoek} />
      </div>
    </Modal>
  );
}
