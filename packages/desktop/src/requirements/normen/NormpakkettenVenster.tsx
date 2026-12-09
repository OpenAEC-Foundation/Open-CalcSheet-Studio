/**
 * Het venster Normpakketten (lint, tab Requirements): per onderwerp het pakket dat in dit
 * project geldt (NormKeuze), en daaronder de normenbibliotheek om pakketten te bekijken en
 * eigen pakketten in te lezen (NormBibliotheek). Zie docs/normen.md.
 */
import { useState } from "react";
import { create } from "zustand";
import Modal from "../../components/Modal";
import NormKeuze from "./NormKeuze";
import NormBibliotheek from "./NormBibliotheek";

export const useNormpakkettenVenster = create<{ open: boolean }>(() => ({ open: false }));

export default function NormpakkettenVenster() {
  const open = useNormpakkettenVenster((s) => s.open);
  const [zoek, setZoek] = useState("");
  if (!open) return null;
  return (
    <Modal open onClose={() => useNormpakkettenVenster.setState({ open: false })} title="Normpakketten" width={980} height="85vh">
      <NormKeuze />
      <h2 className="norm-bieb-kop">Normenbibliotheek</h2>
      <input className="norm-zoek" type="search" placeholder="Zoeken…" value={zoek} onChange={(e) => setZoek(e.target.value)} />
      <NormBibliotheek zoek={zoek} />
    </Modal>
  );
}
