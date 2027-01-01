/**
 * De uitwerking van een blad zonder zijn begroting (`@kosten`), voor bijlage A van het rapport:
 * de kop waar het kostenblok onder staat, en alles tot de volgende kop van dat niveau. Zonder
 * kostenblok of kop dezelfde html.
 */
export function zonderKosten(html: string): string {
  if (!html.includes("calc-kosten")) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const blok of doc.querySelectorAll(".calc-kosten")) {
    if (!blok.isConnected) continue;
    let kop: Element | null = blok;
    while (kop && !/^H[1-3]$/.test(kop.tagName)) kop = kop.previousElementSibling;
    if (!kop) { blok.remove(); continue; }
    const niveau = kop.tagName;
    let nu: ChildNode | null = kop;
    while (nu) {
      const volgende: ChildNode | null = nu.nextSibling;
      nu.remove();
      if (volgende instanceof Element && /^H[1-3]$/.test(volgende.tagName) && volgende.tagName <= niveau) break;
      nu = volgende;
    }
  }
  return doc.body.innerHTML;
}
