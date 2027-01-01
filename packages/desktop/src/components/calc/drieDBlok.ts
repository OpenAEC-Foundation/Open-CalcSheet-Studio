/**
 * Het 3D-blok (`@3d … @end`) in de app.
 *
 * De rekenkern schrijft per blok `<div class="calc-3d" data-scene="…">` met
 * de scène als JSON en een stilstaande projectie als SVG (packages/core/src/
 * drieD.ts). Hier komt daar het beeld van de app overheen:
 *
 *   uitwerking      een draaibaar beeld (Preview.tsx, `DrieDBeelden`). Het
 *                   blijft bestaan over herberekeningen heen: typen in een
 *                   invoerveld vervangt de hele uitwerking, en het beeld
 *                   verhuist dan naar het nieuwe blok in plaats van opnieuw te
 *                   beginnen. Opgeruimd wordt pas als het blok verdwijnt.
 *   afdruk          een stilstaande afbeelding (PNG) op de plaats van de
 *                   projectie (`useDrieDAfdruk`, in PrintBlad en het rapport).
 *                   Zolang die getekend wordt, draagt het blok
 *                   `data-afdruk-laadt`; het afdrukken wacht daarop
 *                   (rapport/afdruk/drukvellen.ts). Het afdrukvoorbeeld ziet
 *                   de afbeelding zelf komen en zet het blok opnieuw op zijn vel.
 *
 * three.js wordt pas geladen bij het eerste 3D-blok (drieDWeergave.ts). Zonder
 * WebGL blijft de projectie van de kern staan, op het scherm en op papier.
 */
import { useLayoutEffect, type RefObject } from "react";
import { taalMetKomma, type DrieDScene } from "@ifc-calc/core";
import { useAfdrukTaal } from "./afdrukTaal";
import type { DrieDTeksten, Kijker, MaatPlek } from "./drieDWeergave";

type Weergave = typeof import("./drieDWeergave");

let weergave: Weergave | null = null;
let laden: Promise<Weergave> | null = null;
/** WebGL ontbreekt of weigert: dan niet bij elke herberekening opnieuw proberen. */
let geenWebGL = false;

function laadWeergave(): Promise<Weergave> {
  laden ??= import("./drieDWeergave")
    .then((m) => (weergave = m))
    .catch((err) => {
      // Een volgende poging mag het opnieuw proberen.
      laden = null;
      throw err;
    });
  return laden;
}

function leesScene(blok: HTMLElement): DrieDScene | null {
  try {
    return JSON.parse(blok.dataset.scene ?? "") as DrieDScene;
  } catch {
    return null;
  }
}

/**
 * De draaibare beelden van één uitwerking, op volgorde van de blokken. Na
 * elke doorrekening `koppel`; bij het sluiten van de uitwerking `sluit`.
 */
export class DrieDBeelden {
  private kijkers: (Kijker | null)[] = [];
  /** Het blad waarvan de beelden zijn; een ander blad begint met verse beelden. */
  private blad: string | undefined;
  private generatie = 0;
  private gesloten = false;
  private readonly teksten: () => DrieDTeksten;
  private readonly opMaten?: (maten: MaatPlek[]) => void;

  /** `opMaten`: alleen in het invoerscherm (invoer/BladBeeld.tsx), voor de velden op de maatlijnen. */
  constructor(teksten: () => DrieDTeksten, opMaten?: (maten: MaatPlek[]) => void) {
    this.teksten = teksten;
    this.opMaten = opMaten;
  }

  /**
   * Geeft elk `.calc-3d` onder `wortel` een draaibaar beeld. `blad`: welk
   * blad er openstaat; bij een ander blad beginnen de beelden opnieuw, met
   * het standpunt uit dat blad.
   */
  koppel(wortel: HTMLElement | null, blad?: string) {
    const generatie = ++this.generatie;
    if (blad !== this.blad) {
      this.ruimOp(0);
      this.blad = blad;
    }
    const blokken = wortel ? [...wortel.querySelectorAll<HTMLElement>(".calc-3d")] : [];
    if (blokken.length === 0 || geenWebGL) {
      this.ruimOp(0);
      return;
    }
    if (!weergave) {
      // Eerst three.js laden; tot dan staat de projectie er.
      laadWeergave()
        .then(() => {
          if (generatie === this.generatie && !this.gesloten && wortel?.isConnected) this.koppel(wortel, blad);
        })
        .catch((err) => console.error("3D-weergave laden mislukt:", err));
      return;
    }
    blokken.forEach((blok, i) => {
      const scene = leesScene(blok);
      const vak = blok.querySelector<HTMLElement>(".calc-3d-beeld");
      if (!scene || !vak || geenWebGL) return;
      const json = blok.dataset.scene ?? "";
      const kijker = this.kijkers[i];
      if (kijker) {
        kijker.verhuis(vak, scene, json);
        return;
      }
      try {
        this.kijkers[i] = new weergave!.Kijker(vak, scene, json, this.teksten(), this.opMaten);
      } catch (err) {
        console.warn("Geen WebGL; het 3D-blok blijft een stilstaande projectie.", err);
        geenWebGL = true;
        this.kijkers[i] = null;
      }
    });
    this.ruimOp(blokken.length);
  }

  /** Ruimt de beelden vanaf `vanaf` op (de blokken die er niet meer zijn). */
  private ruimOp(vanaf: number) {
    for (const k of this.kijkers.slice(vanaf)) k?.dispose();
    this.kijkers.length = Math.min(this.kijkers.length, vanaf);
  }

  sluit() {
    this.gesloten = true;
    this.generatie++;
    this.ruimOp(0);
  }
}

// ── Afdruk ────────────────────────────────────────────────────────────────────

/**
 * De afbeelding op papier: de bladbreedte (178 mm ≈ 680 px) en hooguit
 * 260 px (≈ 68 mm) hoog, zodat een beeld geen half vel kost.
 */
const AFDRUK_BREEDTE = 680;
const AFDRUK_MAX_HOOGTE = 260;
/** Een bouwmodel (docs/parametrisch-model.md) is het hele blad: dat krijgt meer ruimte. */
const AFDRUK_HOOGTE_MODEL = 460;

/** Getekende afbeeldingen per scène; een herhaalde opbouw van de afdruk tekent ze niet opnieuw. */
const afbeeldingen = new Map<string, string>();
const BEWAARD = 24;

function zetAfbeelding(vak: HTMLElement, url: string, scene: DrieDScene) {
  const img = document.createElement("img");
  img.className = "calc-3d-afbeelding";
  img.alt = "3D";
  img.src = url;
  // De grens van 70 mm (PrintDocument.css) geldt niet voor een bouwmodel.
  if (scene.model) img.style.maxHeight = "none";
  vak.replaceChildren(img);
  vak.style.height = "auto";
}

/** De maten van een bouwmodel op papier: "5,4 m" en niet "B = 5.4 m"; de namen staan in de bladen. */
function opPapier(scene: DrieDScene, komma: boolean): DrieDScene {
  const tekst = (t: string, kort: boolean) => {
    const waarde = kort ? t.replace(/^.*?=\s*/, "") : t;
    return komma ? waarde.replace(/(\d)\.(\d)/g, "$1,$2") : waarde;
  };
  return { ...scene, elementen: scene.elementen.map((e) => (e.soort === "maat" ? { ...e, tekst: tekst(e.tekst, !!scene.model) } : e)) };
}

/**
 * In een afdruk (PrintBlad, het rapport): elk 3D-blok onder `ref` wordt een
 * stilstaande afbeelding uit het standpunt van het blok. Lukt dat niet (geen
 * WebGL), dan blijft de projectie van de kern staan. Aanroepen met de html
 * die in `ref` staat: bij nieuwe html begint het opnieuw.
 */
export function useDrieDAfdruk(ref: RefObject<HTMLElement | null>, html: string) {
  const komma = taalMetKomma(useAfdrukTaal());
  useLayoutEffect(() => {
    const wortel = ref.current;
    if (!wortel || !html.includes("calc-3d")) return;
    const open: { blok: HTMLElement; vak: HTMLElement; scene: DrieDScene; sleutel: string; hoogte: number }[] = [];
    for (const blok of wortel.querySelectorAll<HTMLElement>(".calc-3d")) {
      const gelezen = leesScene(blok);
      const vak = blok.querySelector<HTMLElement>(".calc-3d-beeld");
      if (!gelezen || !vak) continue;
      const scene = opPapier(gelezen, komma);
      const hoogte = Math.min(scene.hoogte, scene.model ? AFDRUK_HOOGTE_MODEL : AFDRUK_MAX_HOOGTE);
      const sleutel = `${hoogte}|${komma}|${blok.dataset.scene}`;
      const klaar = afbeeldingen.get(sleutel);
      if (klaar) {
        zetAfbeelding(vak, klaar, scene);
        continue;
      }
      if (geenWebGL) continue;
      // Vóór het eerste verdelen en vóór het afdrukken: dit blok is nog niet klaar.
      blok.setAttribute("data-afdruk-laadt", "");
      open.push({ blok, vak, scene, sleutel, hoogte });
    }
    if (open.length === 0) return;
    let weg = false;
    void (async () => {
      let w: Weergave | null = null;
      try {
        w = await laadWeergave();
      } catch (err) {
        console.error("3D-weergave laden mislukt:", err);
      }
      for (const { blok, vak, scene, sleutel, hoogte } of open) {
        let url = afbeeldingen.get(sleutel);
        if (!url && w && !geenWebGL) {
          try {
            url = await w.naarAfbeelding(scene, AFDRUK_BREEDTE, hoogte);
            afbeeldingen.set(sleutel, url);
            while (afbeeldingen.size > BEWAARD) afbeeldingen.delete(afbeeldingen.keys().next().value!);
          } catch (err) {
            console.warn("3D-afbeelding voor de afdruk mislukt; de projectie blijft staan.", err);
            geenWebGL = true;
          }
        }
        // Opgeruimd: dit blok is weg (nieuwe html), of een nieuwe ronde neemt
        // het over (React tekent in de ontwikkelstand alles twee keer).
        if (weg) continue;
        if (url) zetAfbeelding(vak, url, scene);
        blok.removeAttribute("data-afdruk-laadt");
      }
    })();
    return () => {
      weg = true;
    };
  }, [ref, html, komma]);
}
