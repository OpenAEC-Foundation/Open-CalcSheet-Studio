/**
 * Een bestek lezen uit en schrijven naar het uitwisselformaat voor bestekken in de
 * werksoortenindeling (.s01). Een tekstbestand in Windows-1252: een kop met regels die met `#`
 * beginnen, en tussen `@ST_BEGIN:` en `@ST_END` per artikel een blok met codes en ingesprongen
 * tekst.
 *
 *   223110a.000 BUITENBLAD BAKSTEEN                  het artikel (`.000`: eigen tekst)
 *   223110a.S00.000.V999999.000.c01.000 TITEL        een onderdeel, met eigen specificatie
 *   223110a.S00.000.V999999.000.c01.000-I01-S01      de tekst van dat onderdeel, ingesprongen
 *   223110a.B01.000.D999999.000.c01.000 PLAATS       een plaats in het werk (bouwdeel)
 *   223110a.000-END
 *
 * `bekend`: titels van hoofdstukken en paragrafen voor een bestand dat ze niet zelf noemt.
 *
 * Schrijven gebruikt alleen eigen teksten (groep V999999, bouwdeel D999999): wie het bestand
 * inleest, heeft er geen catalogus voor nodig. Lezen neemt de teksten over die in het bestand
 * staan; een verwijzing naar een catalogustekst zonder tekst erbij komt als lege kop binnen.
 */
import { gegevenTekst, nodeVerwijzingen, type GegevenNode } from "@ifc-calc/core";

const BREEDTE = 50;
const INSPRING = "    ";

/** Een regel zonder opmaak en met de gegevens ingevuld; wat nog open staat, tussen haken. */
function plat(regel: string, nodes: ReadonlyMap<string, GegevenNode>, taal: string): string {
  let t = regel.replace(/<span class="rb-merk[^"]*">(.*?)<\/span>/g, "[$1]").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
  for (const v of nodeVerwijzingen(t).sort((a, b) => b.veld.length - a.veld.length || b.naam.length - a.naam.length)) {
    const u = gegevenTekst(nodes, v.naam, v.veld, taal);
    t = t.replace(`@${v.naam}${v.veld ? `.${v.veld}` : ""}`, u.open ? `[in te vullen: ${u.tekst}]` : u.tekst);
  }
  return t.replace(/’/g, "'").trim();
}

/** Afbreken op woorden, zoals de regels in het formaat. */
function breek(tekst: string): string[] {
  const uit: string[] = [];
  let regel = "";
  for (const woord of tekst.split(/\s+/).filter(Boolean)) {
    if (regel && (regel + " " + woord).length > BREEDTE) {
      uit.push(regel);
      regel = woord;
    } else regel = regel ? `${regel} ${woord}` : woord;
  }
  if (regel || !uit.length) uit.push(regel);
  return uit;
}

/** 22.31.10-a → 223110a; 01.02.100 (§ 10 van de UAV) → 010210 met een spatie: zes cijfers. */
function sufCode(code: string): string | null {
  const m = /^(\d\d)\.(\d\d)\.(\d{2,3})(?:-([a-z]))?$/.exec(code);
  if (!m) return null;
  const nr = m[1] === "01" && m[2] === "02" && !m[4] && m[3].length === 3 ? String(Math.floor(Number(m[3]) / 10)).padStart(2, "0") : m[3].slice(-2);
  return `${m[1]}${m[2]}${nr}${m[4] ?? " "}`;
}

export interface SufProject { naam: string; nummer: string; auteur: string }

export function naarSuf(bron: string, nodes: ReadonlyMap<string, GegevenNode>, project: SufProject, taal = "nl", nu = new Date()): string {
  const twee = (n: number) => String(n).padStart(2, "0");
  const datum = `${twee(nu.getDate())}-${twee(nu.getMonth() + 1)}-${nu.getFullYear()}`;
  const kop = [`#${project.nummer || "bestek"}.s01  STABU UITWISSELFORMAAT`, "#102", "#Open CalcSheet Studio", "#", "#00.00.00.E", "#", `#Datum: ${datum}`, "#BESTEK", "#", "#", `#  ${project.auteur}`, "#", `#  Project: ${[project.nummer, project.naam].filter(Boolean).join(" ")}`, "#", "#", "@ST_BEGIN:"];
  const tekst = (regels: string[]) => regels.flatMap((r) => breek(r).map((x) => INSPRING + x));
  const inhoud: string[] = [];
  const index: string[] = [];
  let artikel: { code: string; regels: string[]; delen: number; tekstNa: string | null } | null = null;
  const sluit = () => {
    if (!artikel) return;
    inhoud.push(...artikel.regels, `${artikel.code}.000-END`, "");
    artikel = null;
  };
  let onderdeel: string[] | null = null;
  const nieuwDeel = (regel: string, tekstcode: string, plaats: boolean) => {
    if (!artikel) return;
    artikel.regels.push(regel);
    if (plaats) artikel.regels.push(`${INSPRING}(           ) 000000.00`);
    onderdeel = [];
    artikel.tekstNa = tekstcode;
  };
  const leegDeel = () => {
    if (artikel && onderdeel && artikel.tekstNa) {
      if (onderdeel.length) artikel.regels.push(artikel.tekstNa, ...tekst(onderdeel));
    }
    onderdeel = null;
  };
  for (const ruw of bron.replace(/\r\n/g, "\n").split("\n")) {
    const r = ruw.trim();
    if (/^# (?:Bijlage|Annex|Appendix) /.test(r)) break;
    const h = /^# (\d\d) (.+)$/.exec(r);
    const p = /^## (\d\d)\.(\d\d) (.+)$/.exec(r);
    const a = /^(?:###|@article|@object article) (\d\d\.\d\d\.\d{2,3}(?:-[a-z])?) (.+)$/i.exec(r);
    if (h || p || a) { leegDeel(); sluit(); }
    if (h) { index.push(`01.${h[1]}--.000 ${plat(h[2], nodes, taal)}`); continue; }
    if (p) { index.push(`01.${p[1]}${p[2]}.000 ${plat(p[3], nodes, taal)}`); continue; }
    if (a) {
      const code = sufCode(a[1]);
      if (!code) continue;
      artikel = { code, regels: [`${code}.000 ${plat(a[2], nodes, taal)}`], delen: 0, tekstNa: null };
      continue;
    }
    if (!artikel) continue;
    const huidig: { code: string; regels: string[]; delen: number; tekstNa: string | null } = artikel;
    const soort = /[a-z]$/.test(huidig.code) ? "c" : "a";
    const d = /^#### (\d{1,2})\. (.+)$/.exec(r);
    const w = /^##### \.(\d\d) (.+)$/.exec(r);
    if (d) {
      leegDeel();
      const s = `${huidig.code}.S${twee(Number(d[1]))}.000.V999999.000.${soort}01.000`;
      nieuwDeel(`${s} ${plat(d[2], nodes, taal)}`, `${s}-I01-S01`, false);
      huidig.delen++;
    } else if (w) {
      leegDeel();
      const s = `${huidig.code}.B${w[1]}.000.D999999.000.c01.000`;
      nieuwDeel(`${s} ${plat(w[2], nodes, taal)}`, `${s}-I01-S01`, true);
    } else if (r.startsWith("'")) {
      if (!onderdeel) {
        const s = `${huidig.code}.S01.000.V999999.000.${soort}01.000`;
        nieuwDeel(`${s} ${huidig.regels[0].slice(huidig.code.length + 5)}`, `${s}-I01-S01`, false);
      }
      const t = plat(r.slice(1), nodes, taal);
      if (t) (onderdeel as string[] | null)?.push(t);
    }
  }
  leegDeel();
  sluit();
  return [...kop, "B00.10.105", "B00.10.105-I01-S01", ...tekst([`${project.naam}.`]), "B00.10.105-I05-S01", ...tekst([datum]), "B00.10.105-END", "",
    "B00.30.000", ...index, "B00.30.000-END", "", ...inhoud, "@ST_END", ""].join("\r\n");
}

/** Is dit een bestek in dit formaat? */
export const isSuf = (tekst: string) => /^﻿?#[^\r\n]*UITWISSELFORMAAT/i.test(tekst) || /^@ST_BEGIN:/m.test(tekst.slice(0, 4000));

/** Een bestek in dit formaat als rekentekst. Gooit bij een bestand dat het niet is. */
export function uitSuf(tekst: string, bekend: ReadonlyMap<string, string> = new Map()): { project: string; bron: string } {
  const regels = tekst.replace(/\r\n?/g, "\n").split("\n");
  const begin = regels.findIndex((r) => r.startsWith("@ST_BEGIN"));
  if (begin < 0) throw new Error("SUF");
  const project = regels.slice(0, begin).map((r) => /^#\s*Project:\s*(.+)$/i.exec(r)?.[1]?.trim()).find(Boolean) ?? "";
  const titels = new Map<string, string>();
  // Rekentekst: geen rechte aanhalingstekens (die openen een formule) en geen html.
  const veilig = (t: string) => t.replace(/'/g, "’").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\s+/g, " ").trim();
  for (const r of regels) {
    const m = /^\d\d\.(\d\d)(--|\d\d)\.\d{3}\s+(.+)$/.exec(r.trim());
    if (m) titels.set(m[2] === "--" ? m[1] : `${m[1]}.${m[2]}`, veilig(m[3]));
  }
  const uit: string[] = ["@style specification"];
  const gezien = new Set<string>();
  const koppen = (h: string, p: string) => {
    if (!gezien.has(h)) { gezien.add(h); uit.push("", `# ${h} ${titels.get(h) ?? bekend.get(h) ?? ""}`.trimEnd()); }
    const hp = `${h}.${p}`;
    if (!gezien.has(hp)) { gezien.add(hp); uit.push("", `## ${hp} ${titels.get(hp) ?? bekend.get(hp) ?? ""}`.trimEnd()); }
  };
  let open = false;
  let alinea: string[] = [];
  const schrijfAlinea = () => {
    // Afgebroken regels weer samen; een regel die een zin of opsomming afsluit, blijft een regel.
    let regel = "";
    for (const t of alinea) {
      const nieuw = /^[-*•]\s/.test(t) || /[.;!?]$/.test(regel) || (/:$/.test(regel) && !/^[a-z]/.test(t));
      if (regel && nieuw) { uit.push(`'${veilig(regel)}`); regel = ""; }
      regel = regel ? `${regel} ${t}` : t;
    }
    if (regel) uit.push(`'${veilig(regel)}`);
    alinea = [];
  };
  for (let i = begin + 1; i < regels.length; i++) {
    const ruw = regels[i];
    if (ruw.startsWith("@ST_END")) break;
    if (/^\s/.test(ruw) || ruw === "") {
      const t = ruw.trim();
      if (open && t && !/^\([^)]*\)\s*[\d.]+/.test(t)) alinea.push(t);
      continue;
    }
    const r = ruw.trim();
    // Het werk, de opdrachtgever en de bijlagen (B00…) en de lijst van hoofdstukken slaan we over.
    if (/^B\d\d\./.test(r) || /^\d\d\.\S{4}\.\d{3}/.test(r)) { schrijfAlinea(); continue; }
    const kop = /^(\d\d)(\d\d)(\d\d)([a-z ])\.(\d{3})(?:\s+(.*))?$/.exec(r);
    if (kop) {
      schrijfAlinea();
      if (open) uit.push("@end");
      const code = `${kop[1]}.${kop[2]}.${kop[3]}${kop[4].trim() ? `-${kop[4]}` : ""}`;
      koppen(kop[1], kop[2]);
      const eerste = regels.slice(i + 1, i + 4).map((x) => /^\d{6}[a-z ]\.[SB]\d\d\.[^-\s]+\s+(.+)$/.exec(x.trim())?.[1]).find(Boolean);
      uit.push("", `@article ${code} ${veilig(kop[6] ?? "") || veilig(eerste ?? "") || code}`);
      open = true;
      continue;
    }
    if (/^\d{6}[a-z ]\.\d{3}-END$/.test(r)) { schrijfAlinea(); if (open) uit.push("@end"); open = false; continue; }
    const deel = /^\d{6}[a-z ]\.([SB])(\d\d)\.\d{3}\.[A-Z]\d{6}\.\d{3}\.[a-zX]\d\d\.\d{3}(-I\d\d-S\d\d)?!?(?:\s+(.*))?$/.exec(r);
    if (deel && open) {
      schrijfAlinea();
      if (deel[3]) continue; // de tekst van een onderdeel volgt ingesprongen
      const titel = veilig(deel[4] ?? "");
      // Een verwijzing naar een catalogustekst zonder titel en tekst: daar staat niets van in het bestand.
      if (!titel && !/^\s/.test(regels[i + 1] ?? "") && !/-I\d\d-S\d\d/.test(regels[i + 1] ?? "")) continue;
      uit.push(deel[1] === "S" ? `#### ${Number(deel[2])}. ${titel || "ONDERDEEL"}` : `##### .${deel[2]} ${titel || "PLAATS IN HET WERK"}`);
    }
  }
  schrijfAlinea();
  if (open) uit.push("@end");
  if (uit.length === 1) throw new Error("SUF");
  return { project, bron: `${uit.join("\n")}\n` };
}

/** Tekst naar Windows-1252, de tekenset van het formaat; wat daar niet in past, wordt een vraagteken. */
export function naarWindows1252(tekst: string): Uint8Array {
  const extra: Record<string, number> = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };
  const uit = new Uint8Array(tekst.length);
  let n = 0;
  for (const c of tekst) {
    const k = c.codePointAt(0)!;
    uit[n++] = k < 0x80 || (k >= 0xa0 && k <= 0xff) ? k : extra[c] ?? (c === "²" ? 0xb2 : c === "³" ? 0xb3 : c === "×" ? 0xd7 : 0x3f);
  }
  return uit.slice(0, n);
}

/** De tekst van een bestand: dit formaat in Windows-1252, de rest in UTF-8. */
export function leesBestandTekst(bytes: Uint8Array, naam: string): string {
  return new TextDecoder(/\.(?:s01|suf)$/i.test(naam) ? "windows-1252" : "utf-8").decode(bytes);
}
