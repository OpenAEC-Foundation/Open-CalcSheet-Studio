/**
 * Een aanzicht op het model in de tekst van een blad (`@aanzicht "Naam"`, core:
 * aanzichtBlok.ts). De rekenkern schrijft een lege `<figure class="calc-aanzicht"
 * data-aanzicht="…">`; hier komt het beeld erin, op het scherm (Preview.tsx) en op papier
 * (UitwerkingHtml.tsx): het bewaarde aanzicht met die naam uit het scherm Model
 * (store/aanzichten.ts), getekend door model/plekbeeld.ts, met de naam, de soort en het
 * model eronder. De elementen waar het blad over gaat, zijn erin gekleurd.
 *
 * Beschrijft het blad het aanzicht zelf (`@aanzicht plattegrond` met `snede`, `toon` en
 * `verberg`, in `data-def`), dan maakt store/aanzichtDefinitie.ts er met het gelezen model een
 * aanzicht van. Wat daarbij niet te vinden was (een bouwlaag, een stramienlijn), staat als
 * regel onder het beeld. De maten (`maat`) liggen als vectorlaag over het beeld heen
 * (store/aanzichtMaten.ts): scherp op papier, en uitgerekend uit het model.
 *
 * De figuur heeft zijn maat al voordat het beeld er is, zodat de verdeling over de vellen
 * niet verschuift. Zolang een model gelezen of het beeld getekend wordt, draagt de figuur
 * `data-afdruk-laadt`: het afdrukken wacht daarop. Een naam die geen aanzicht is, of een
 * project zonder model, geeft een regel met die melding.
 */
import { useLayoutEffect, useMemo, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { AanzichtDefinitie } from "@ifc-calc/core";
import { useProjectStore } from "../../store/projectStore";
import { aanzichtStand, grenzenVan, inAanzicht, kaderVan, type Aanzicht } from "../../store/aanzichten";
import { RUIMTE_VOOR_MATEN, doosVan, halveHoogteBijSchaal, ingepast, maatSvg, vloerOppervlak, type MaatMelding, type MaatVorm } from "../../store/aanzichtMaten";
import { aanzichtUitDefinitie, type AanzichtMelding, type ModelKennis } from "../../store/aanzichtDefinitie";
import { categorie } from "../../model/categorie";
import type { PlekModel } from "../../model/plekbeeld";
import { useGelezenModellen } from "./useGelezenModellen";
import { isModelBlad } from "../../model/useRekenModellen";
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

/** De regel voor de rekentekst die dit aanzicht toont, in de taal van de app: `@aanzicht` of `@view`. */
export const aanzichtRegel = (naam: string, taal = "nl") => `${taal.toLowerCase().startsWith("nl") ? "@aanzicht" : "@view"} "${naam.replace(/"/g, "'")}"`;

/** De beschrijving in `data-def`, of null als de figuur er geen heeft of ze niet te lezen is. */
function leesDefinitie(blok: HTMLElement): AanzichtDefinitie | null {
  const tekst = blok.dataset.def;
  if (!tekst) return null;
  try {
    const d = JSON.parse(tekst) as AanzichtDefinitie;
    return d && typeof d === "object" && Array.isArray(d.verberg) && Array.isArray(d.onbekend) ? d : null;
  } catch {
    return null;
  }
}

/** Wat de gelezen modellen samen weten, voor een beschrijving die ernaar vraagt. */
export function modelKennis(modellen: readonly PlekModel[]): ModelKennis {
  const elementen = modellen.flatMap((m) => m.model.elementen);
  return {
    grenzen: grenzenVan(elementen),
    peilen: modellen.flatMap((m) => m.model.peilen),
    stramien: modellen.flatMap((m) => m.model.stramien),
    // Ruimten zijn geen bouwdeel, maar een beschrijving kan ze wel noemen.
    categorieen: [...new Set(elementen.map((e) => categorie(e.klasse))), ...(modellen.some((m) => m.model.ruimten?.length) ? ["IfcSpace"] : [])],
    bouwlagen: [...new Set(elementen.map((e) => e.bouwlaag ?? ""))],
  };
}

type T = TFunction<"beelden">;

/** De soort van het aanzicht in woorden: plattegrond, 3D of de kant. */
const soortTekst = (a: Pick<Aanzicht, "soort" | "richting">, t: T) => t(`afdruk.aanzichtSoort.${a.soort === "aanzicht" ? a.richting ?? "voor" : a.soort}`);

/** De snede in woorden, voor het bijschrift; leeg zonder snede. */
function snedeTekst(def: AanzichtDefinitie | null, t: T, taal: string): string {
  const s = def?.snede;
  if (!s) return "";
  const maat = (m: number) => m.toLocaleString(taal, { maximumFractionDigits: 3 });
  if (s.vlak === "as") return t("afdruk.aanzichtSnede.as", { as: s.as });
  if (s.vlak === "z") return s.boven === null ? t("afdruk.aanzichtSnede.op", { as: "z", maat: maat(s.hoogte) }) : t("afdruk.aanzichtSnede.boven", { hoogte: maat(s.hoogte), laag: s.boven });
  return t("afdruk.aanzichtSnede.op", { as: s.vlak, maat: maat(s.op) });
}

const nootTekst = (m: AanzichtMelding, t: T) =>
  m.soort === "onbekend" ? t("afdruk.aanzichtNoot.onbekend", { tekst: m.tekst })
    : m.soort === "kant" ? t("afdruk.aanzichtNoot.kant", { kant: t(`afdruk.aanzichtSoort.${m.kant}`) })
      : t(`afdruk.aanzichtNoot.${m.soort}`, { naam: m.naam });

const maatNootTekst = (m: MaatMelding, t: T) =>
  m.soort === "as" ? t("afdruk.aanzichtNoot.as", { naam: m.naam })
    : m.soort === "element" ? t("afdruk.aanzichtNoot.element", { naam: m.naam })
    : m.soort === "assenKruisen" ? t("afdruk.aanzichtNoot.assenKruisen", { van: m.van, naar: m.naar })
      : t(`afdruk.aanzichtNoot.${m.soort}`);

/** Zet onder het beeld wat van de beschrijving niet uitgevoerd kon worden. */
function zetNoten(blok: HTMLElement, noten: readonly string[]) {
  for (const tekst of noten) {
    const p = document.createElement("p");
    p.className = "calc-aanzicht-melding calc-aanzicht-noot";
    p.textContent = tekst;
    blok.appendChild(p);
  }
}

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

/** Het beeld, met de maten eroverheen als die er zijn. */
function zetBeeld(vak: HTMLElement, url: string, alt: string, maten = "") {
  const img = document.createElement("img");
  img.src = url;
  img.alt = alt;
  vak.replaceChildren(img);
  // De laag bestaat uit getallen en uit namen die als tekst zijn gecodeerd (maatSvg).
  if (maten) vak.insertAdjacentHTML("beforeend", maten);
}

/**
 * Tekent de aanzichten in de uitwerking van een blad. `bladId`: het blad, voor de elementen
 * die in het beeld gekleurd zijn.
 */
export function useAanzichtBlokken(ref: RefObject<HTMLElement | null>, html: string, bladId?: string) {
  const heeft = html.includes("calc-aanzicht");
  const aanzichten = useProjectStore((s) => (heeft ? s.aanzichten : LEEG));
  const elementen = useProjectStore((s) => (heeft && bladId ? s.exemplaren.find((e) => e.id === bladId)?.elementen : undefined));
  const heeftModel = useProjectStore((s) => s.modellen.length > 0 || s.exemplaren.some(isModelBlad));
  const ids = useMemo(() => (elementen ?? []).map((e) => e.id), [elementen]);
  const { laadt, klaar } = useGelezenModellen(heeft);
  const { t, i18n } = useTranslation("beelden");

  useLayoutEffect(() => {
    const wortel = ref.current;
    if (!wortel || !heeft) return;
    for (const blok of wortel.querySelectorAll<HTMLElement>("figure.calc-aanzicht[data-aanzicht]")) {
      const naam = blok.dataset.aanzicht ?? "";
      const def = leesDefinitie(blok);
      if (!naam && !def) {
        melding(blok, t("afdruk.aanzichtZonderNaam"));
        continue;
      }
      // In een melding heet een aanzicht zonder naam naar zijn soort.
      const noem = naam || t("afdruk.aanzichtUitBlad");
      if (!heeftModel) {
        melding(blok, t("afdruk.aanzichtGeenModel", { naam: noem }));
        continue;
      }
      const basis = naam ? aanzichtMetNaam(aanzichten, naam) : undefined;
      if (naam && !basis) {
        melding(blok, t("afdruk.aanzichtOnbekend", { naam }));
        continue;
      }
      const breedteMm = Number(blok.dataset.breedte) || TEKSTBREEDTE;
      if (laadt) {
        if (blok.dataset.sleutel !== "laadt") {
          opzet(blok, breedteMm, basis?.naam ?? "", basis ? soortTekst(basis, t) : "");
          blok.dataset.sleutel = "laadt";
        }
        blok.setAttribute("data-afdruk-laadt", "");
        continue;
      }
      // Een aanzicht kan een deel van de modellen tonen; staat geen daarvan er meer, dan alle.
      const deel = basis?.modellen ? klaar.filter((m) => basis.modellen!.includes(m.id)) : klaar;
      const eigen = deel.length ? deel : klaar;
      if (eigen.length === 0) {
        melding(blok, t("afdruk.aanzichtGeenModel", { naam: noem }));
        continue;
      }
      // Met een beschrijving in het blad: het aanzicht dat daaruit volgt, over het bewaarde heen.
      const uit = def ? aanzichtUitDefinitie(def, basis, modelKennis(eigen)) : null;
      let aanzicht = uit?.aanzicht ?? basis!;
      const noten = (uit?.meldingen ?? []).map((m) => nootTekst(m, t));
      // Maten en schaal: het beeld krijgt de maat die bij de schaal hoort, of ruimte voor de maatlijnen.
      let maten = "";
      let schaal = "";
      if (def && (def.maten.length > 0 || def.schaal !== null || def.labels.length > 0)) {
        const zichtbaar = eigen.flatMap((m) => m.model.elementen.filter((e) => inAanzicht(aanzicht, e.bouwlaag, categorie(e.klasse))));
        const kader = kaderVan(aanzicht.doos, grenzenVan(zichtbaar));
        if (aanzicht.soort === "3d" || !kader) {
          noten.push(maatNootTekst({ soort: "maat3d" }, t));
        } else {
          const halveHoogte = def.schaal !== null
            ? halveHoogteBijSchaal(def.schaal, VERHOUDING, breedteMm)
            : aanzichtStand(aanzicht, kader, VERHOUDING).halveHoogte * (def.maten.some((m) => m.soort !== "ruimten") ? RUIMTE_VOOR_MATEN : 1);
          aanzicht = { ...aanzicht, halveHoogte };
          if (def.schaal !== null) schaal = t("afdruk.aanzichtSchaal", { schaal: def.schaal.toLocaleString(i18n.language) });
          if (def.maten.length > 0 || def.labels.length > 0) {
            // Wat van een doos in beeld is: zij overlapt het kader in alle drie de richtingen.
            const inBeeld = (d: MaatVorm["doos"]) => d.min.every((v, i) => v < kader.max[i]) && d.max.every((v, i) => v > kader.min[i]);
            const plattegrond = aanzicht.soort === "plattegrond";
            const ruimten: MaatVorm[] = eigen.flatMap((m) => m.model.ruimten ?? []).flatMap((r) => {
              const doos = doosVan(r.posities);
              if (!doos || !inBeeld(doos) || aanzicht.lagenUit?.includes(r.bouwlaag ?? "")) return [];
              const m2 = plattegrond ? vloerOppervlak(r.posities, r.indices) : 0;
              const onder = m2 > 0 ? `${m2.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²` : undefined;
              return [{ id: r.id, naam: r.naam, doos, ...(onder ? { onder } : {}) }];
            });
            // Alleen de elementen waar een maat om vraagt: bij een groot model is dat een handvol.
            const namen = def.maten.flatMap((m) => (m.soort === "element" ? [m.naam.trim().toLowerCase()] : []));
            const elementen: MaatVorm[] = namen.length === 0 ? [] : zichtbaar.flatMap((e) => {
              if (!namen.includes(e.naam.trim().toLowerCase()) && !namen.includes(e.id.toLowerCase())) return [];
              const doos = doosVan(e.posities);
              return doos && inBeeld(doos) ? [{ id: e.id, naam: e.naam, doos }] : [];
            });
            // De tekening schuift op zodat zij met haar maatlijnen midden in het beeld staat.
            const { tekening, midden, past } = ingepast({
              maten: def.maten, stand: aanzichtStand(aanzicht, kader, VERHOUDING), verhouding: VERHOUDING, breedteMm, inhoud: kader,
              peilen: eigen.flatMap((m) => m.model.peilen), stramien: eigen.flatMap((m) => m.model.stramien),
              ruimten, elementen, labels: def.labels,
            });
            aanzicht = { ...aanzicht, midden };
            noten.push(...tekening.meldingen.map((m) => maatNootTekst(m, t)));
            if (!past) noten.push(maatNootTekst({ soort: "pastNiet" }, t));
            maten = maatSvg(tekening, breedteMm, VERHOUDING);
          }
        }
      }
      const soort = soortTekst(aanzicht, t);
      const kop = aanzicht.naam || soort;
      const stijl = aanzicht.weergave ? t(`afdruk.aanzichtWeergave.${aanzicht.weergave}`) : "";
      const onder = [aanzicht.naam ? soort : "", snedeTekst(def, t, i18n.language), schaal, stijl, eigen.map((m) => m.naam).join(", ")].filter(Boolean).join(" · ");
      const breedte = Math.round(breedteMm * PX);
      const hoogte = Math.round(breedte / VERHOUDING);
      const sleutel = `${eigen.map((m) => m.hash).join(" ")}|${ids.join(" ")}|${breedte}|${JSON.stringify({ ...aanzicht, naam: "" })}|${kop}|${onder}|${noten.join("|")}|${maten}`;
      if (blok.dataset.sleutel === sleutel) continue;
      const vak = opzet(blok, breedteMm, kop, onder);
      zetNoten(blok, noten);
      blok.dataset.sleutel = sleutel;
      const alt = t("afdruk.aanzichtAlt", { naam: kop });
      const klaarBeeld = beelden.get(sleutel);
      if (klaarBeeld) {
        zetBeeld(vak, klaarBeeld, alt, maten);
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
          zetBeeld(vak, url, alt, maten);
          blok.removeAttribute("data-afdruk-laadt");
        })
        .catch((err) => {
          console.warn("Aanzicht tekenen mislukt:", err);
          if (blok.isConnected && blok.dataset.sleutel === sleutel) melding(blok, t("afdruk.aanzichtMislukt", { naam: noem }));
        });
    }
    // Zonder lijst van afhankelijkheden: de uitwerking wordt ook om andere redenen opnieuw
    // neergezet (een naam van een blad, het decimaalteken), en dan zijn de figuren weer leeg.
    // Een figuur die zijn beeld al heeft, wordt overgeslagen.
  });
}
