import { createContext } from "react";
import type { Resultaat } from "./bladLezen";

/**
 * De bladen die bij de gemaakte keuzes niet voorkomen ("Eindoordeel: vervalt", bladLezen.ts):
 * de gording bij een plat dak. Ze komen niet op papier en niet in de inhoudsopgave. De uitdraai
 * weet ze al (PrintDocument.tsx); op het scherm is de waarde `null` en telt het eigen resultaat.
 */
export const VervallenBladen = createContext<ReadonlySet<string> | null>(null);

/**
 * De uitkomsten van de uitdraai, op id van het blad. De tabel met onderdelen (GroepOverzicht.tsx)
 * leest ze op papier hier, zodat hij hetzelfde zegt als de bladen zelf; op het scherm komen ze uit
 * de doorrekening op de achtergrond, en die kan bij het afdrukken nog bezig zijn.
 */
export const PapierUitkomsten = createContext<ReadonlyMap<string, Resultaat> | null>(null);
