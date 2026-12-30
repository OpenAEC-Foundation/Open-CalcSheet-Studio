/**
 * Het programma van eisen in 3D: welke kleur elke ruimte van het model krijgt.
 *
 * De oordelen komen uit de Rust-kern (`PveToets.perRuimte`): per ruimte de eigen eisen
 * (oppervlakte, hoogte) samen met de oppervlakte van zijn ruimtesoort. De Bbl-toets
 * (`BblToets.perRuimte`) geeft dezelfde vorm, met de rol van de ruimte als eis. Hier staat alleen
 * de vertaling naar kleuren en tellingen, en welke weergave gekozen is.
 */
import { create } from "zustand";
import type { Oordeel, RuimteOordeel } from "../typen";

/** Een toetsing met een oordeel per ruimte: het programma van eisen of de Bbl-toets. */
export type ToetsPerRuimte = { perRuimte: RuimteOordeel[] };

/** De kleur van een ruimte: een oordeel, of "geen eis" voor een ruimte buiten het programma. */
export type Kleursoort = Oordeel | "geen_eis";

export const KLEURSOORTEN: readonly Kleursoort[] = ["voldoet", "voldoet_niet", "niet_te_bepalen", "niet_van_toepassing", "geen_eis"];

export const KLEUR_3D: Record<Kleursoort, string> = {
  voldoet: "#43a047",
  voldoet_niet: "#e53935",
  niet_te_bepalen: "#f9a825",
  niet_van_toepassing: "#78909c",
  geen_eis: "#7e57c2",
};

export const KLEUR_3D_TEKST: Record<Kleursoort, string> = {
  voldoet: "Voldoet",
  voldoet_niet: "Voldoet niet",
  niet_te_bepalen: "Niet te bepalen",
  niet_van_toepassing: "Geen ruimtelijke eis",
  geen_eis: "Bij geen eis",
};

export function kleursoort(r: RuimteOordeel): Kleursoort {
  return r.eis ? r.oordeel : "geen_eis";
}

/** De ruimten uit het model (met een GlobalId) op hun GlobalId; zonder toetsing leeg. */
export function opGlobalId(t: ToetsPerRuimte | null): Map<string, RuimteOordeel> {
  const uit = new Map<string, RuimteOordeel>();
  for (const r of t?.perRuimte ?? []) if (r.globalId) uit.set(r.globalId, r);
  return uit;
}

/** GlobalId → kleur, voor de ruimten op de gekozen bouwlaag (zonder keuze: alle). */
export function kleurenVoor(t: ToetsPerRuimte | null, bouwlaag: string | null = null): Map<string, string> {
  const uit = new Map<string, string>();
  for (const [gid, r] of opGlobalId(t)) {
    if (bouwlaag !== null && r.bouwlaag !== bouwlaag) continue;
    uit.set(gid, KLEUR_3D[kleursoort(r)]);
  }
  return uit;
}

/** Hoeveel ruimten uit het model van elke soort er zijn, op de gekozen bouwlaag. */
export function tellingVoor(t: ToetsPerRuimte | null, bouwlaag: string | null = null): Record<Kleursoort, number> {
  const uit = Object.fromEntries(KLEURSOORTEN.map((k) => [k, 0])) as Record<Kleursoort, number>;
  for (const r of t?.perRuimte ?? []) {
    if (!r.globalId || (bouwlaag !== null && r.bouwlaag !== bouwlaag)) continue;
    uit[kleursoort(r)]++;
  }
  return uit;
}

/** De bouwlagen van de ruimten, in de volgorde waarin ze voorkomen. */
export function bouwlagenVan(t: ToetsPerRuimte | null): string[] {
  return [...new Set((t?.perRuimte ?? []).map((r) => r.bouwlaag))];
}

interface Pve3dKeuze {
  /** Het PvE- of Bbl-blad waarvan de oordelen in 3D staan; null: uit. */
  blad: string | null;
  bouwlaag: string | null;
  /** De gekozen ruimte (GlobalId). */
  ruimte: string | null;
  zet: (w: Partial<Pve3dKeuze>) => void;
}

/** Wat de 3D-weergave van het programma van eisen toont; niet opgeslagen. */
export const usePve3d = create<Pve3dKeuze>((set) => ({
  blad: null,
  bouwlaag: null,
  ruimte: null,
  zet: (w) => set(w),
}));
