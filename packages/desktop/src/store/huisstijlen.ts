/**
 * De huisstijlpakketten van de gebruiker en welke er nu geldt. Bewaard in de instellingen,
 * niet in een project: een pakket draagt letters en briefpapier en is van het bureau.
 *
 * Waar een pakket vandaan komt (een map op schijf, of de klantomgeving) weet alleen wie het
 * ophaalt; hier komt het klaar binnen.
 */
import { create } from "zustand";
import { getSetting, setSetting } from "../store";
import { letterFamilie, normaliseerPakket, pakketFamilie, type Huisstijlpakket } from "../rapport/huisstijlPakket";

const SLEUTEL = "huisstijlen";

interface Huisstijlen {
  pakketten: Huisstijlpakket[];
  /** De slug van het pakket dat geldt; leeg is de gewone opmaak van de app. */
  gekozen: string;
  /** Een nieuw pakket vervangt het pakket met dezelfde slug, en geldt meteen. */
  voegToe: (p: Huisstijlpakket) => void;
  kies: (slug: string) => void;
  verwijder: (slug: string) => void;
}

const BEGIN: Huisstijlpakket[] = [];

export const useHuisstijlen = create<Huisstijlen>((set) => ({
  pakketten: BEGIN,
  gekozen: "",
  voegToe: (p) => set((s) => ({ pakketten: [...s.pakketten.filter((x) => x.slug !== p.slug), p], gekozen: p.slug })),
  kies: (slug) => set({ gekozen: slug }),
  verwijder: (slug) => set((s) => ({ pakketten: s.pakketten.filter((x) => x.slug !== slug), gekozen: s.gekozen === slug ? "" : s.gekozen })),
}));

/** Het pakket dat nu geldt. */
export const useHuisstijl = (): Huisstijlpakket | null => useHuisstijlen((s) => s.pakketten.find((p) => p.slug === s.gekozen) ?? null);

const geladen = new Set<string>();

/** De letters van een pakket bij de browser aanmelden; één keer per letter. */
export function laadLetters(p: Huisstijlpakket): void {
  if (typeof FontFace === "undefined") return;
  // Elke letter onder zijn eigen naam, en de gewone, vette en cursieve ook samen als één familie.
  const aan: [string, string, FontFaceDescriptors][] = Object.keys(p.letters).map((l) => [l, letterFamilie(p, l), {}]);
  if (p.gewoon) aan.push([p.gewoon, pakketFamilie(p), { weight: "400" }]);
  if (p.vet && p.vet !== p.gewoon) aan.push([p.vet, pakketFamilie(p), { weight: "700" }]);
  if (p.cursief && p.cursief !== p.gewoon) aan.push([p.cursief, pakketFamilie(p), { weight: "400", style: "italic" }]);
  for (const [letter, familie, soort] of aan) {
    const data = p.letters[letter];
    if (!data) continue;
    const sleutel = `${familie}|${soort.weight ?? ""}${soort.style ?? ""}|${data.length}`;
    if (geladen.has(sleutel)) continue;
    geladen.add(sleutel);
    // Als bytes: een data-adres houdt het beveiligingsbeleid van de app tegen.
    const f = new FontFace(familie, Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), (c) => c.charCodeAt(0)), soort);
    document.fonts.add(f);
    f.load().catch((err) => console.error(`Letter ${letter} laden mislukt:`, err));
  }
}

const laadGekozen = () => {
  const s = useHuisstijlen.getState();
  const p = s.pakketten.find((x) => x.slug === s.gekozen);
  if (p) laadLetters(p);
};

void getSetting<unknown>(SLEUTEL, null).then((x) => {
  const o = x && typeof x === "object" ? (x as { pakketten?: unknown; gekozen?: unknown }) : {};
  // Wat de gebruiker intussen al koos, wint.
  if (useHuisstijlen.getState().pakketten === BEGIN && Array.isArray(o.pakketten)) {
    useHuisstijlen.setState({ pakketten: o.pakketten.map(normaliseerPakket).filter((p): p is Huisstijlpakket => p !== null), gekozen: typeof o.gekozen === "string" ? o.gekozen : "" });
  }
  laadGekozen();
  useHuisstijlen.subscribe((s) => {
    laadGekozen();
    void setSetting(SLEUTEL, { pakketten: s.pakketten, gekozen: s.gekozen });
  });
});
