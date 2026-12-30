/**
 * Een tekstblok op het canvas: een eenheid met alleen tekstregels (`'…`), zoals een alinea
 * of een tabel in html. Zo'n blok bewerk je op het vel zelf (components/calc/TekstBlokBewerker.tsx):
 * je typt in de tekst en in de cellen, in plaats van in de html.
 *
 * Een tekstregel is html, met tussen twee apostrofs een uitdrukking van de rekentaal
 * (`'q_k:F1'`). In de bewerker is zo'n uitdrukking een vast vakje; een apostrof die je typt,
 * wordt `&#39;`, zodat hij geen uitdrukking begint.
 *
 * Wat de bewerker niet kent (een tekening, een invoerveld, een uitdrukking binnen een
 * element) blijft tekst om te typen: `isTekstBlok` zegt dan nee.
 *
 * Zonder React; het lezen en schrijven van de html vraagt een DOM (de app, of jsdom in de
 * controlescripts).
 */

/** De elementen die de bewerker kent. Staat er iets anders in het blok, dan blijft het rekentekst. */
const BEKEND = new Set([
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col",
  "p", "div", "span", "b", "strong", "i", "em", "u", "sub", "sup", "br", "hr", "small",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li",
]);

/** Een tekstregel die zelf een blok is en letterlijk in de uitwerking komt (renderer.ts in de kern). */
const BLOKREGEL = /^\s*<\/?(div|section|h[1-6]|table|figure|ul|ol)\b/i;
/** Een regel die bij een tabel hoort: ook die staat niet in een alinea. */
const TABELREGEL = /^\s*<\/?(thead|tbody|tfoot|tr|th|td|caption|colgroup|col)\b/i;

/** Een regel die zelf al een alinea is (`'<p style="…">…</p>`): die krijgt er geen alinea omheen. */
const ALINEAREGEL = /^\s*<p[\s>]/i;

/** Tekens die in de html van de bewerker een uitdrukking omsluiten; ze komen in tekst niet voor. */
const OPEN = "\u0001";
const DICHT = "\u0002";

/** Het vakje van een uitdrukking in de bewerker. */
export const UITDRUKKING = "tb-uitdrukking";

const regelsVan = (tekst: string) => tekst.split(/\r\n|\r|\n/).filter((r) => r.trim() !== "");

const codeer = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * De stukken van een tekstregel: afwisselend letterlijke html en een uitdrukking. Null als een
 * apostrof niet sluit of een uitdrukking binnen een element staat (`<td width='b'>`).
 */
function stukken(regel: string): { html: string; uitdrukking: boolean }[] | null {
  const delen = regel.split("'");
  if (delen.length % 2 === 0) return null;
  let voor = "";
  const uit: { html: string; uitdrukking: boolean }[] = [];
  for (let i = 0; i < delen.length; i++) {
    const uitdrukking = i % 2 === 1;
    if (uitdrukking && voor.lastIndexOf("<") > voor.lastIndexOf(">")) return null;
    if (uitdrukking && (delen[i].trim() === "" || /[<>]/.test(delen[i]))) return null;
    uit.push({ html: delen[i], uitdrukking });
    if (!uitdrukking) voor += delen[i];
  }
  return uit;
}

/**
 * Is deze eenheid een tekstblok dat op het vel te bewerken is? Alleen tekstregels, alleen
 * elementen die de bewerker kent, en elke uitdrukking in de tekst zelf. Niet de plek van een
 * hoofdstuk: die heeft zijn eigen bewerker.
 */
export function isTekstBlok(tekst: string): boolean {
  const regels = regelsVan(tekst);
  if (regels.length === 0 || tekst.includes("data-hoofdstuk=")) return false;
  for (const r of regels) {
    if (!r.startsWith("'")) return false;
    const delen = stukken(r.slice(1));
    if (!delen) return false;
    const html = delen.filter((d) => !d.uitdrukking).map((d) => d.html).join("");
    if (/<!|<\?/.test(html)) return false;
    for (const m of html.matchAll(/<\/?([a-zA-Z][\w:-]*)/g)) if (!BEKEND.has(m[1].toLowerCase())) return false;
    if (/\son[a-z]+\s*=/i.test(html)) return false;
  }
  return true;
}

/**
 * De html van een tekstblok voor de bewerker: elke regel zoals de uitwerking hem zet (een blok
 * letterlijk, de rest in een alinea), met elke uitdrukking als vakje. Alleen voor een blok
 * waar `isTekstBlok` ja op zegt.
 */
export function blokHtml(tekst: string): string {
  return regelsVan(tekst).map((r) => {
    const regel = r.slice(1);
    const html = (stukken(regel) ?? [{ html: codeer(regel), uitdrukking: false }])
      .map((d) => (d.uitdrukking ? `<span class="${UITDRUKKING}" data-uitdrukking="${codeer(d.html)}">${codeer(d.html)}</span>` : d.html))
      .join("");
    return BLOKREGEL.test(regel) || TABELREGEL.test(regel) || ALINEAREGEL.test(regel) ? html : `<p>${html}</p>`;
  }).join("\n");
}

/** De begin-tag van een element met zijn attributen, zonder wat de bewerker erbij zette. */
function beginTag(el: Element): string {
  const attrs = Array.from(el.attributes)
    .filter((a) => a.name !== "contenteditable" && a.name !== "spellcheck" && !(a.name === "class" && a.value.trim() === ""))
    .map((a) => ` ${a.name}="${codeer(a.value)}"`)
    .join("");
  return `<${el.localName}${attrs}>`;
}

/** Eén regel rekentekst van een stuk html: zonder regeleinden, getypte apostrofs als teken, uitdrukkingen terug. */
function alsRegel(html: string): string {
  const plat = html.replace(/\s*\n\s*/g, " ").replace(/'/g, "&#39;");
  return `'${plat.split(OPEN).join("'").split(DICHT).join("'")}`;
}

const leeg = (html: string) => html.replace(/<br\s*\/?>/gi, "").replace(/&nbsp;/g, " ").trim() === "";

/**
 * De rekentekst van wat er in de bewerker staat: een regel per alinea, en een tabel als een
 * regel voor de tabel, een regel per rij en een regel om hem te sluiten. `wortel` verandert niet.
 */
export function regelsUitHtml(wortel: Element): string {
  const kopie = wortel.cloneNode(true) as Element;
  for (const vak of Array.from(kopie.querySelectorAll(`.${UITDRUKKING}`))) {
    const uitdrukking = vak.getAttribute("data-uitdrukking") ?? vak.textContent ?? "";
    vak.replaceWith(kopie.ownerDocument.createTextNode(`${OPEN}${uitdrukking}${DICHT}`));
  }
  const regels: string[] = [];
  const tabel = (t: Element) => {
    regels.push(alsRegel(beginTag(t)));
    for (const deel of Array.from(t.children)) {
      const naam = deel.localName;
      if (naam === "tr") regels.push(alsRegel(deel.outerHTML));
      else if (naam === "tbody") for (const rij of Array.from(deel.children)) regels.push(alsRegel(rij.outerHTML));
      else if (naam === "thead" || naam === "tfoot") {
        regels.push(alsRegel(beginTag(deel)));
        for (const rij of Array.from(deel.children)) regels.push(alsRegel(rij.outerHTML));
        regels.push(`'</${naam}>`);
      } else regels.push(alsRegel(deel.outerHTML));
    }
    regels.push("'</table>");
  };
  for (const kind of Array.from(kopie.childNodes)) {
    if (kind.nodeType === 3) {
      const t = (kind.textContent ?? "").trim();
      if (t) regels.push(alsRegel(codeer(t).replace(/&quot;/g, '"')));
      continue;
    }
    if (kind.nodeType !== 1) continue;
    const el = kind as Element;
    if (el.localName === "table") tabel(el);
    else if (el.localName === "p") {
      // Een lege alinea is een lege regel in het blok; de rekentaal slaat een lege tekstregel over.
      // Een alinea met eigen opmaak (een marge, een klasse) houdt zijn tag; een kale alinea is alleen zijn tekst.
      const eigen = beginTag(el) !== "<p>";
      if (eigen) regels.push(alsRegel(`${beginTag(el)}${leeg(el.innerHTML) ? "&nbsp;" : el.innerHTML}</p>`));
      else regels.push(leeg(el.innerHTML) ? "'&nbsp;" : alsRegel(el.innerHTML));
    } else if (!(el.localName === "br")) regels.push(alsRegel(el.outerHTML));
  }
  return regels.join("\n");
}

/** Een nieuwe tabel van twee bij twee, met een koprij, in de opmaak van de uitwerking. */
export function nieuweTabelHtml(): string {
  const cel = "padding:3px 8px;border:1px solid #bbb;vertical-align:top";
  const kop = `${cel};text-align:left;background:#f0f0f0`;
  return [
    '<table style="border-collapse:collapse;margin:4px 0 8px 0">',
    `<tr><th style="${kop}"><br></th><th style="${kop}"><br></th></tr>`,
    `<tr><td style="${cel}"><br></td><td style="${cel}"><br></td></tr>`,
    "</table>",
  ].join("");
}
