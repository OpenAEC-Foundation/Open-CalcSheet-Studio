import { createContext } from "react";

/**
 * De bladen die bij de gemaakte keuzes niet voorkomen ("Eindoordeel: vervalt", bladLezen.ts):
 * de gording bij een plat dak. Ze komen niet op papier en niet in de inhoudsopgave. De uitdraai
 * weet ze al (PrintDocument.tsx); op het scherm is de waarde `null` en telt het eigen resultaat.
 */
export const VervallenBladen = createContext<ReadonlySet<string> | null>(null);
