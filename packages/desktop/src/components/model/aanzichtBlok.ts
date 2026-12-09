/**
 * Een aanzicht op het model in de tekst van een blad (`@aanzicht "Naam"`, core:
 * aanzichtBlok.ts). De rekenkern schrijft een lege `<figure class="calc-aanzicht"
 * data-aanzicht="…">`; hier komt het beeld erin, op het scherm (Preview.tsx) en op papier
 * (UitwerkingHtml.tsx): het bewaarde aanzicht met die naam uit het scherm Model
 * (store/aanzichten.ts), getekend door model/plekbeeld.ts, met de naam, de soort en het
 * model eronder. De elementen waar het blad over gaat, zijn erin gekleurd.
 *
 * De figuur heeft zijn maat al voordat het beeld er is, zodat de verdeling over de vellen
 * niet verschuift. Zolang een model gelezen of het beeld getekend wordt, draagt de figuur
 * `data-afdruk-laadt`: het afdrukken wacht daarop. Een naam die geen aanzicht is, of een
 * project zonder model, geeft een regel met die melding.
 */
import { useLayoutEffect, useMemo, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore } from "../../store/projectStore";
import type { Aanzicht } from "../../store/aanzichten";
import { useGelezenModellen } from "./useGelezenModellen";
import "./Plekbeeld.css";

/** De breedte van de tekst op een staand vel in mm, en de verhouding van het beeld. */
const TEKSTBREEDTE = 170;
const VERHOUDING = 3 / 2;
/** CSS-pixels per mm. */
const PX = 96 / 25.4;

const LEEG: readonly Aanzicht[] = [];

/** De laatst getekende beelden; hetzelfde aanzicht staat op het scherm en op papier. */
const beelden = new Map<string, string>();
const BEWAARD = 24;

/** Het aanzicht met deze naam: precies, anders zonder op hoofdletters te letten, anders op id. */
export function aanzichtMetNaam(aanzichten: readonly Aanzicht[], naam: string): Aanzicht | undefined {
  const n = naam.trim();
  return aanzichten.find((a) => a.naam === n) ?? aanzichten.find((a) => a.naam.toLowerCase() === n.toLowerCase()) ?? aanzichten.find((a) => a.id === n);
}

/** De regel voor de rekentekst die dit aanzicht toont. */
export const aanzichtRegel = (naam: string) => `@aanzicht "${naam.replace(/"/g, "'")}"`;

function melding(blok: HTMLElement, tekst: string) {
  blok.removeAttribute("data-afdruk-laadt");
  blok.replaceChildren();
  const p = document.createElement("p");
  p.className = "calc-aanzicht-melding";
  p.textContent = tekst;
  blok.appendChild(p);
  blok.dataset.sleutel = `melding:${tekst}`;
}

/** Het vak van het beeld en het bijschrift; het beeld zelf komt er later in. */
function opzet(blok: HTMLElement, breedteMm: number, kop: string, onder: string): HTMLElement {
  blok.replaceChildren();
  blok.style.width = `${breedteMm}mm`;
  const vak = document.createElement("div");
  vak.className = "calc-aanzicht-beeld";
  const bijschrift = document.createElement("figcaption");
  const naam = document.createElement("span");
  naam.className = "print-plek-kop";
  naam.textContent = kop;
  const rest = document.createElement("span");
  rest.textContent = onder;
  bijschrift.append(naam, rest);
  blok.append(vak, bijschrift);
  return vak;
}

function zetBeeld(vak: HTMLElement, url: string, alt: string) {
  const img = document.createElement("img");
  img.src = url;
  img.alt = alt;
  vak.replaceChildren(img);
}

/**
 * Tekent de aanzichten in de uitwerking van een blad. `bladId`: het blad, voor de elementen
 * die in het beeld gekleurd zijn.
 */
export function useAanzichtBlokken(ref: RefObject<HTMLElement | null>, html: string, bladId?: string) {
  const heeft = html.includes("calc-aanzicht");
  const aanzichten = useProjectStore((s) => (heeft ? s.aanzichten : LEEG));
  const elementen = useProjectStore((s) => (heeft && bladId ? s.exemplaren.find((e) => e.id === bladId)?.elementen : undefined));
  const heeftModel = useProjectStore((s) => s.modellen.length > 0);
  const ids = useMemo(() => (elementen ?? []).map((e) => e.id), [elementen]);
  const { laadt, klaar } = useGelezenModellen(heeft);
  const { t } = useTranslation("beelden");

  useLayoutEffect(() => {
    const wortel = ref.current;
    if (!wortel || !heeft) return;
    for (const blok of wortel.querySelectorAll<HTMLElement>("figure.calc-aanzicht[data-aanzicht]")) {
      const naam = blok.dataset.aanzicht ?? "";
      if (!naam) {
        melding(blok, t("afdruk.aanzichtZonderNaam"));
        continue;
      }
      if (!heeftModel) {
        melding(blok, t("afdruk.aanzichtGeenModel", { naam }));
        continue;
      }
      const aanzicht = aanzichtMetNaam(aanzichten, naam);
      if (!aanzicht) {
        melding(blok, t("afdruk.aanzichtOnbekend", { naam }));
        continue;
      }
      const breedteMm = Number(blok.dataset.breedte) || TEKSTBREEDTE;
      const soort = t(`afdruk.aanzichtSoort.${aanzicht.soort === "aanzicht" ? aanzicht.richting ?? "voor" : aanzicht.soort}`);
      if (laadt) {
        if (blok.dataset.sleutel !== "laadt") {
          opzet(blok, breedteMm, aanzicht.naam, soort);
          blok.dataset.sleutel = "laadt";
        }
        blok.setAttribute("data-afdruk-laadt", "");
        continue;
      }
      // Een aanzicht kan een deel van de modellen tonen; staat geen daarvan er meer, dan alle.
      const deel = aanzicht.modellen ? klaar.filter((m) => aanzicht.modellen!.includes(m.id)) : klaar;
      const eigen = deel.length ? deel : klaar;
      if (eigen.length === 0) {
        melding(blok, t("afdruk.aanzichtGeenModel", { naam }));
        continue;
      }
      const breedte = Math.round(breedteMm * PX);
      const hoogte = Math.round(breedte / VERHOUDING);
      const sleutel = `${eigen.map((m) => m.hash).join(" ")}|${ids.join(" ")}|${breedte}|${JSON.stringify({ ...aanzicht, naam: "" })}`;
      if (blok.dataset.sleutel === sleutel) continue;
      const vak = opzet(blok, breedteMm, aanzicht.naam, `${soort} · ${eigen.map((m) => m.naam).join(", ")}`);
      blok.dataset.sleutel = sleutel;
      const alt = t("afdruk.aanzichtAlt", { naam: aanzicht.naam });
      const klaarBeeld = beelden.get(sleutel);
      if (klaarBeeld) {
        zetBeeld(vak, klaarBeeld, alt);
        blok.removeAttribute("data-afdruk-laadt");
        continue;
      }
      blok.setAttribute("data-afdruk-laadt", "");
      void import("../../model/plekbeeld")
        .then((m) => m.modelbeeld(eigen, ids, breedte, hoogte, aanzicht))
        .then((url) => {
          beelden.set(sleutel, url);
          while (beelden.size > BEWAARD) beelden.delete(beelden.keys().next().value!);
          // Het blok kan intussen vervangen zijn of een ander aanzicht tonen.
          if (!blok.isConnected || blok.dataset.sleutel !== sleutel) return;
          zetBeeld(vak, url, alt);
          blok.removeAttribute("data-afdruk-laadt");
        })
        .catch((err) => {
          console.warn("Aanzicht tekenen mislukt:", err);
          if (blok.isConnected && blok.dataset.sleutel === sleutel) melding(blok, t("afdruk.aanzichtMislukt", { naam }));
        });
    }
    // Zonder lijst van afhankelijkheden: de uitwerking wordt ook om andere redenen opnieuw
    // neergezet (een naam van een blad, het decimaalteken), en dan zijn de figuren weer leeg.
    // Een figuur die zijn beeld al heeft, wordt overgeslagen.
  });
}
