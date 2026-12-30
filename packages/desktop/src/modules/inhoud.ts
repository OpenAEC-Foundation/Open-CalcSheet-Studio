/**
 * De inhoud van een rapporttekst als boom (hoofdstuk, paragraaf, artikel), met per onderdeel wat
 * er nog open staat, en de controle op fouten. Het inhoudspaneel (InhoudPaneel.tsx) toont beide.
 *
 * De onderdelen zijn de blokken van het canvas (store/canvasBlad.ts): een klik gaat naar zijn blok.
 *
 * Zuiver, zonder React of stores: scripts/check-inhoud.mjs laadt dit.
 */
import { gegevenTekst, nodeVerwijzingen, type GegevenNode } from "@ifc-calc/core";
import { eenhedenVan } from "../store/canvasBlad.ts";
import { PLEK_RE, VRAAG_RE, kaal } from "./invulplekTekst.ts";

export interface Onderdeel {
  /** Het blok op het canvas. */
  eenheid: string;
  niveau: 1 | 2 | 3;
  code: string;
  titel: string;
  /** Nog in te vullen, alleen in dit onderdeel zelf. */
  open: number;
  /** Het onderdeel heeft zelf tekst. */
  heeftTekst: boolean;
}

export interface Melding {
  ernst: "fout" | "open";
  eenheid: string;
  waar: string;
  soort: "open" | "dubbel" | "leeg" | "plaats" | "volgorde" | "onbekend";
  /** Een aantal, een code of een naam: wat er bij de melding hoort. */
  wat: string;
}

const KOP_RES: [RegExp, 1 | 2 | 3][] = [
  [/^'\s*<h1\b[^>]*>([\s\S]*?)<\/h1>\s*$/i, 1], [/^#\s+(.+?)\s*$/, 1], [/^##\s+(.+?)\s*$/, 2], [/^@article\s+(.+?)\s*$/, 3],
];
const CODE_RE = /^(\d\d(?:\.\d\d(?:\.\d{2,3}(?:-[a-z])?)?)?)\s+(.+)$/;

/** De tekst zonder de blokken `@node` en `@project`. */
const zonderGegevens = (t: string) => t.replace(/^[ \t]*@(?:node\b(?!.*=)|project\b)[\s\S]*?^[ \t]*@end[ \t]*$/gm, "").replace(/^[ \t]*@node\b.*$/gm, "");

function openIn(tekst: string, nodes: ReadonlyMap<string, GegevenNode>): number {
  let n = 0;
  for (const m of tekst.matchAll(PLEK_RE)) if (VRAAG_RE.test(kaal(m[1]))) n++;
  for (const v of new Set(nodeVerwijzingen(tekst).map((x) => `${x.naam}.${x.veld}`))) {
    const [naam, veld] = v.split(".");
    if (nodes.has(naam) && gegevenTekst(nodes, naam, veld).open) n++;
  }
  return n;
}

export function leesInhoud(bron: string, nodes: ReadonlyMap<string, GegevenNode>): Onderdeel[] {
  const uit: Onderdeel[] = [];
  for (const e of eenhedenVan(bron)) {
    const regels = zonderGegevens(e.tekst).split("\n");
    let nu: Onderdeel | null = null;
    let stuk: string[] = [];
    const sluit = () => {
      if (nu) {
        nu.open = openIn(stuk.join("\n"), nodes);
        nu.heeftTekst = stuk.some((r) => /^\s*'\s*\S/.test(r) || /^\s*[\p{L}_][\p{L}\p{N}_,]*(?:\([^)]*\))?\s*=/u.test(r) || /^\s*(?:@(?!end\b)|#{3,}\s|image\()/.test(r));
        uit.push(nu);
      }
      stuk = [];
    };
    for (const r of regels) {
      const treffer = KOP_RES.map(([re, niveau]) => ({ m: re.exec(r), niveau })).find((x) => x.m);
      if (treffer?.m) {
        sluit();
        const heel = kaal(treffer.m[1]);
        const c = CODE_RE.exec(heel);
        nu = { eenheid: e.id, niveau: treffer.niveau, code: c?.[1] ?? "", titel: c?.[2] ?? heel, open: 0, heeftTekst: false };
      } else stuk.push(r);
    }
    sluit();
  }
  return uit;
}

/** Wat er nog open staat en wat er niet klopt, in de volgorde van de tekst. */
export function controleer(bron: string, nodes: ReadonlyMap<string, GegevenNode>, inhoud = leesInhoud(bron, nodes)): Melding[] {
  const uit: Melding[] = [];
  const gezien = new Set<string>();
  let vorige = "";
  inhoud.forEach((o, i) => {
    const waar = o.code ? `${o.code} ${o.titel}` : o.titel;
    const meld = (soort: Melding["soort"], wat = "", ernst: Melding["ernst"] = "fout") => uit.push({ ernst, eenheid: o.eenheid, waar, soort, wat });
    if (o.niveau === 3 && o.code) {
      if (gezien.has(o.code)) meld("dubbel", o.code);
      gezien.add(o.code);
      const boven = inhoud.slice(0, i).reverse().find((x) => x.niveau < 3);
      if (boven?.code && !o.code.startsWith(`${boven.code}.`)) meld("plaats", boven.code);
    }
    if (o.code) {
      // Per deel als getal: 01.02.90 staat vóór 01.02.100.
      if (vorige && o.code.localeCompare(vorige, "nl", { numeric: true }) < 0) meld("volgorde", vorige);
      vorige = o.code;
    }
    const volgende = inhoud[i + 1];
    if (!o.heeftTekst && (!volgende || volgende.niveau <= o.niveau)) meld("leeg");
    if (o.open) meld("open", String(o.open), "open");
  });
  const onbekend = new Set<string>();
  for (const e of eenhedenVan(bron)) for (const v of nodeVerwijzingen(zonderGegevens(e.tekst))) {
    const node = nodes.get(v.naam);
    const sleutel = v.veld ? `${v.naam}.${v.veld}` : v.naam;
    if ((node && (!v.veld || node.velden.some((x) => x.naam === v.veld))) || onbekend.has(sleutel)) continue;
    onbekend.add(sleutel);
    const o = inhoud.find((x) => x.eenheid === e.id);
    uit.push({ ernst: "fout", eenheid: e.id, waar: o ? `${o.code} ${o.titel}`.trim() : "", soort: "onbekend", wat: `@${sleutel}` });
  }
  return uit.sort((a, b) => Number(a.ernst === "open") - Number(b.ernst === "open"));
}

/**
 * Zet een stuk rekentekst (een hoofdstuk, een artikel, een tabel) in een rapporttekst, na het blok
 * `na`. Een hoofdstuk komt na het hele hoofdstuk waar `na` in staat, een paragraaf na de paragraaf.
 * Geeft de tekst en het nieuwe blok terug. De plekhouders ⟨…⟩ worden gewone tekst.
 */
export function voegBlokIn(bron: string, tekst: string, na: string | null): { eenheden: ReturnType<typeof eenhedenVan>; nieuw: string } {
  const delen = eenhedenVan(bron);
  const kaalBlok = tekst.replace(/⟨([^⟩]*)⟩/g, "$1");
  const niveau = KOP_RES.find(([re]) => re.test(kaalBlok.split("\n")[0]))?.[1] ?? 3;
  let plek = na ? delen.findIndex((e) => e.id === na) : delen.length - 1;
  if (plek < 0) plek = delen.length - 1;
  const niveauVan = (t: string) => Math.min(9, ...t.split("\n").map((r) => KOP_RES.find(([re]) => re.test(r))?.[1] ?? 9));
  if (niveau < 3) while (plek + 1 < delen.length && niveauVan(delen[plek + 1].tekst) > niveau && !/^\s*(?:@node\b|\/\/)/.test(delen[plek + 1].tekst)) plek++;
  const nieuw = "nieuw";
  return { eenheden: [...delen.slice(0, plek + 1), { id: nieuw, x: 0, y: 0, tekst: kaalBlok, vast: true }, ...delen.slice(plek + 1)], nieuw };
}
