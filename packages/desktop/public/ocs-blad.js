/**
 * <ocs-blad>: een rekenblad van Open CalcSheet Studio in een andere website, zoals een
 * leerpagina van de academy (docs/insluiten.md).
 *
 *   <script src="/calcsheet/ocs-blad.js" defer></script>
 *   <ocs-blad voorbeeld="drijvende-woning" taal="nl"></ocs-blad>
 *
 * Het script staat naast de webversie: op de website van de webversie, of in de map waar de
 * zip uit de release is uitgepakt (hier /calcsheet/). Het adres van de website staat in
 * docs/insluiten.md; niet hier, want dit bestand gaat ook mee in de platformbouw, en die
 * laadt niets van een absoluut adres (check-platformbouw.mjs).
 *
 * Het element zet een frame met de webversie in de pagina, in de stand `?insluiten`: alleen
 * het blad, met de invoer en de uitwerking. De webversie komt van dezelfde plek als dit
 * script; met `bron` kan het een andere zijn, zoals een eigen kopie uit de release
 * (`*_web.zip`).
 *
 * Attributen, gelijk aan de delen van het adres (insluiten.ts):
 *   voorbeeld  een lesblad, zoals drijvende-woning
 *   module     een module uit de app, zoals balklaag
 *   project    het webadres van een projectbestand (de server moet CORS toestaan)
 *   blad       bij een project: de naam van het blad dat open gaat
 *   taal       nl, en of lt; zonder: de taal van de browser
 *   code       aanwezig: de rekentekst meteen tonen
 *   thema      licht of donker
 *   hoogte     de hoogte van het frame, zoals 760px of 80vh (standaard 760px)
 *   bron       de map van de webversie, als die niet naast dit script staat
 *   titel      de toegankelijke naam van het frame (standaard de naam van het blad)
 *
 * Geen afhankelijkheden, geen bouwstap: een gewoon script. Een attribuut wijzigen laadt het
 * frame opnieuw.
 */
(() => {
  if (typeof window === "undefined" || !window.customElements || customElements.get("ocs-blad")) return;

  // De map waar dit script staat: daar staat ook de webversie.
  const eigenMap = (() => {
    const script = document.currentScript;
    try {
      return new URL(".", script && script.src ? script.src : window.location.href).href;
    } catch {
      return "./";
    }
  })();

  const DOORGEVEN = ["voorbeeld", "module", "project", "blad", "taal", "thema"];

  class OcsBlad extends HTMLElement {
    static get observedAttributes() {
      return [...DOORGEVEN, "code", "hoogte", "bron", "titel"];
    }

    constructor() {
      super();
      const schaduw = this.attachShadow({ mode: "open" });
      schaduw.innerHTML =
        "<style>:host{display:block;width:100%;}iframe{display:block;width:100%;border:0;border-radius:6px;background:#dcdce0;}</style>" +
        '<iframe loading="lazy" referrerpolicy="no-referrer" allow="clipboard-write"></iframe>';
      this.frame = schaduw.querySelector("iframe");
    }

    /** Het adres van het frame, uit de attributen. */
    adres() {
      const basis = new URL(this.getAttribute("bron") || eigenMap, window.location.href);
      if (!basis.pathname.endsWith("/")) basis.pathname += "/";
      const url = new URL("index.html", basis);
      url.search = "";
      url.searchParams.set("insluiten", "");
      for (const naam of DOORGEVEN) {
        const waarde = this.getAttribute(naam);
        if (waarde) url.searchParams.set(naam, waarde);
      }
      if (this.hasAttribute("code")) url.searchParams.set("code", "ja");
      // `insluiten=` wordt `insluiten`: zo leest het adres als in de documentatie.
      return url.href.replace("insluiten=&", "insluiten&").replace(/insluiten=$/, "insluiten");
    }

    toon() {
      if (!this.frame) return;
      const naam = this.getAttribute("voorbeeld") || this.getAttribute("module") || this.getAttribute("blad") || "Open CalcSheet Studio";
      this.frame.title = this.getAttribute("titel") || naam;
      this.frame.style.height = this.getAttribute("hoogte") || "760px";
      const nieuw = this.adres();
      if (this.frame.getAttribute("src") !== nieuw) this.frame.setAttribute("src", nieuw);
    }

    connectedCallback() {
      this.toon();
    }

    attributeChangedCallback() {
      if (this.isConnected) this.toon();
    }
  }

  customElements.define("ocs-blad", OcsBlad);
})();
