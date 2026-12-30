/**
 * De stand van het open project op deze computer, zodat de app opent waar je hem achterliet.
 *
 * De stand staat in delen: een kleine kop, en per blad, per ander rapport en voor het rapport en
 * het bouwmodel een eigen sleutel. Na een wijziging gaat alleen het deel dat anders is naar de
 * opslag. In één stuk ging na elke toets het hele project over de lijn naar de opslag, met alle
 * beelden erin: bij een project van 50 MB stond het venster daar bijna een seconde op stil.
 *
 * Een stand van vóór deze opzet (alles onder één sleutel) leest nog; bij de eerste wijziging
 * wordt hij in delen geschreven. In de werkplek blijft de stand in één stuk: daar staat hij
 * alleen in het geheugen.
 */
import { getSetting, setSetting } from "../store";
import { IN_WERKPLEK } from "../werkplek/werkplek";

const SLEUTEL = "projectState";
const deel = (naam: string) => `${SLEUTEL}:${naam}`;

interface Stand {
  exemplaren: { id: string }[];
  rapport?: unknown;
  rapporten?: { actief: string; lijst: { id: string }[] };
  bouwmodel?: unknown;
  vreemd?: unknown;
  [veld: string]: unknown;
}

interface Kop {
  inDelen: true;
  bladen: string[];
  rapporten?: { actief: string; ids: string[] };
  [veld: string]: unknown;
}

/** Wat er het laatst per deel geschreven is: hetzelfde object hoeft niet opnieuw. */
const geschreven = new Map<string, unknown>();
let kopTekst = "";
let rij: Promise<void> = Promise.resolve();

async function schrijf(s: Stand): Promise<void> {
  const { exemplaren, rapport, rapporten, bouwmodel, vreemd, ...klein } = s;
  const delen = new Map<string, unknown>([["rapport", rapport], ["bouwmodel", bouwmodel], ["vreemd", vreemd]]);
  for (const e of exemplaren) delen.set(`blad:${e.id}`, e);
  // De bladen van het open rapport staan al als bladen; van de andere rapporten elk zijn eigen deel.
  for (const r of rapporten?.lijst ?? []) if (r.id !== rapporten!.actief) delen.set(`rapportdeel:${r.id}`, r);
  for (const [naam, waarde] of delen) {
    if (geschreven.has(naam) && geschreven.get(naam) === waarde) continue;
    geschreven.set(naam, waarde);
    await setSetting(deel(naam), waarde ?? null);
  }
  for (const naam of [...geschreven.keys()]) {
    if (delen.has(naam)) continue;
    geschreven.delete(naam);
    await setSetting(deel(naam), null);
  }
  const kop: Kop = {
    ...klein,
    inDelen: true,
    bladen: exemplaren.map((e) => e.id),
    ...(rapporten ? { rapporten: { actief: rapporten.actief, ids: rapporten.lijst.map((r) => r.id) } } : {}),
  };
  const tekst = JSON.stringify(kop);
  if (tekst === kopTekst) return;
  kopTekst = tekst;
  await setSetting(SLEUTEL, kop);
}

/** Bewaart de stand; de schrijfbeurten lopen na elkaar, zodat een oudere een nieuwere niet inhaalt. */
export function bewaarProjectStand(s: Stand): void {
  if (IN_WERKPLEK) {
    void setSetting(SLEUTEL, s);
    return;
  }
  rij = rij.then(() => schrijf(s)).catch((err) => console.warn("De stand van het project is niet bewaard:", err));
}

/** De bewaarde stand, weer als één geheel; null als er geen is. */
export async function leesProjectStand<T>(): Promise<T | null> {
  const kop = await getSetting<(Kop & Partial<Stand>) | null>(SLEUTEL, null);
  if (!kop || typeof kop !== "object") return null;
  if (kop.inDelen !== true || !Array.isArray(kop.bladen)) return kop as unknown as T;
  const lees = async (naam: string) => {
    const waarde = await getSetting<unknown>(deel(naam), null);
    // Wat er staat, hoeft de eerste keer niet opnieuw geschreven te worden.
    geschreven.set(naam, waarde);
    return waarde ?? undefined;
  };
  const { inDelen: _inDelen, bladen, rapporten, ...klein } = kop;
  const exemplaren = (await Promise.all(bladen.map((id) => lees(`blad:${id}`)))).filter((e) => e && typeof e === "object");
  const lijst = rapporten ? await Promise.all(rapporten.ids.map(async (id) => (id === rapporten.actief ? { id } : ((await lees(`rapportdeel:${id}`)) ?? { id })))) : undefined;
  return {
    ...klein,
    exemplaren,
    rapport: await lees("rapport"),
    bouwmodel: await lees("bouwmodel"),
    vreemd: await lees("vreemd"),
    ...(rapporten && lijst ? { rapporten: { actief: rapporten.actief, lijst } } : {}),
  } as unknown as T;
}
