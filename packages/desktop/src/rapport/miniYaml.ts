/**
 * Het deel van YAML dat huisstijlpakketten gebruiken: geneste blokken met spaties, lijsten
 * met streepjes, { } en [ ] op één regel, tekst met en zonder aanhalingstekens, getallen,
 * ja/nee, leeg en commentaar. Geen ankers, geen blokteksten. Puur.
 */
export type Yaml = string | number | boolean | null | Yaml[] | { [sleutel: string]: Yaml };

interface Regel { diep: number; tekst: string }

/** Commentaar weg; een # binnen aanhalingstekens of zonder spatie ervoor hoort bij de tekst. */
function zonderCommentaar(s: string): string {
  let q = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = ""; }
    else if (c === '"' || c === "'") q = c;
    else if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i);
  }
  return s;
}

function scalar(ruw: string): Yaml {
  const s = ruw.trim();
  if (s === "" || s === "~" || s === "null") return null;
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return Number(s);
  const d = /^"((?:[^"\\]|\\.)*)"$/.exec(s);
  if (d) { try { return JSON.parse(s) as string; } catch { return d[1]; } }
  const e = /^'((?:[^']|'')*)'$/.exec(s);
  return e ? e[1].replace(/''/g, "'") : s;
}

/** Splitst op een teken, buiten aanhalingstekens en haakjes. */
function splits(s: string, teken: string): string[] {
  const uit: string[] = [];
  let q = "", diep = 0, begin = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = ""; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === "[" || c === "{") diep++;
    else if (c === "]" || c === "}") diep--;
    else if (c === teken && diep === 0) { uit.push(s.slice(begin, i)); begin = i + 1; }
  }
  uit.push(s.slice(begin));
  return uit;
}

function waarde(ruw: string): Yaml {
  const s = ruw.trim();
  if (s.startsWith("[") && s.endsWith("]")) return s.slice(1, -1).trim() ? splits(s.slice(1, -1), ",").map(waarde) : [];
  if (s.startsWith("{") && s.endsWith("}")) {
    const o: { [k: string]: Yaml } = {};
    for (const deel of splits(s.slice(1, -1), ",")) {
      const [k, ...rest] = splits(deel, ":");
      if (k.trim()) o[String(scalar(k))] = waarde(rest.join(":"));
    }
    return o;
  }
  return scalar(s);
}

/** "sleutel: rest" of null; een dubbele punt telt alleen met een spatie of het einde erachter. */
function paar(s: string): [string, string] | null {
  const m = /^("[^"]*"|'[^']*'|[^\s"'[{][^:]*?)\s*:(?:\s+(.*))?$/.exec(s);
  return m ? [String(scalar(m[1])), m[2] ?? ""] : null;
}

export function leesYaml(bron: string): Yaml {
  const regels: Regel[] = [];
  for (const r of bron.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const t = zonderCommentaar(r).trimEnd();
    if (!t.trim() || /^---\s*$/.test(t)) continue;
    regels.push({ diep: t.length - t.trimStart().length, tekst: t.trim() });
  }
  let i = 0;
  const blok = (diep: number): Yaml => {
    if (regels[i].tekst === "-" || regels[i].tekst.startsWith("- ")) {
      const uit: Yaml[] = [];
      while (i < regels.length && regels[i].diep === diep && /^-( |$)/.test(regels[i].tekst)) {
        const rest = regels[i].tekst.slice(1).trim();
        if (!rest) {
          i++;
          uit.push(i < regels.length && regels[i].diep > diep ? blok(regels[i].diep) : null);
        } else if (!/^[[{"']/.test(rest) && paar(rest)) {
          // "- a: 1" met eronder "  b: 2": het streepje telt als inspringing.
          const extra = regels[i].tekst.length - rest.length;
          regels[i] = { diep: diep + extra, tekst: rest };
          uit.push(blok(diep + extra));
        } else {
          i++;
          uit.push(waarde(rest));
        }
      }
      return uit;
    }
    const uit: { [k: string]: Yaml } = {};
    while (i < regels.length && regels[i].diep === diep) {
      const p = paar(regels[i].tekst);
      if (!p) throw new Error(`Onleesbare regel: ${regels[i].tekst}`);
      i++;
      if (p[1] !== "") uit[p[0]] = waarde(p[1]);
      else if (i < regels.length && (regels[i].diep > diep || (regels[i].diep === diep && /^-( |$)/.test(regels[i].tekst)))) uit[p[0]] = blok(regels[i].diep);
      else uit[p[0]] = null;
    }
    return uit;
  };
  if (regels.length === 0) return null;
  const uit = blok(regels[0].diep);
  if (i < regels.length) throw new Error(`Onverwachte inspringing: ${regels[i].tekst}`);
  return uit;
}
