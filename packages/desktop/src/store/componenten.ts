import type { Component } from "./bladBoom";
import type { ModuleRapport } from "./moduleRapport";
import { ingebouwdeComponenten, ingebouwdeRapporten } from "../templates/onderdelen";

/**
 * De componenten die de app kent, op het id van hun module: een module van meer bladen in lagen
 * (store/bladBoom.ts). De ingebouwde staan er al in (templates/onderdelen.ts);
 * store/moduleBibliotheek.ts vult hem aan met wat geïnstalleerd is.
 */
export const componenten: Record<string, Component> = { ...ingebouwdeComponenten };

/** De complete rapporten (store/moduleRapport.ts), op het id van de module die de rekenbladen levert. */
export const moduleRapporten: Record<string, ModuleRapport> = { ...ingebouwdeRapporten };
