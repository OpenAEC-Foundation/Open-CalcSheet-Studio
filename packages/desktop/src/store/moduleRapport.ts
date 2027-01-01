/**
 * Een compleet rapport bij een module: wie een dakkapel, een doorbraak of een aanbouw in één keer
 * wil, krijgt niet alleen de rekenbladen maar ook het rapport eromheen, met de titel, de
 * projectomschrijving, de uitvoering en de belastingklassen al ingevuld. Het staat bij de module
 * (`rapport` in een modulebestand, of templates/onderdelen.ts voor een ingebouwde) en verschijnt
 * bij Rapport toevoegen onder Complete rapporten.
 *
 * Wat niet genoemd is, houdt de standaard van een nieuw rapport. Los van de store, zodat de
 * controles het in Node laden.
 */
import type { Bladveld, Opbouw, Rapport, Tekstbron } from "../rapport/model";

interface Tweetalig { nl: string; en: string }

/**
 * Een opbouw in 5.5. `veld` is de last in het bovenste blad waar de som bij hoort (`g_d`). Een
 * laag heeft een gewicht `p`, of een dikte en een volumegewicht; die mogen ook een veld zijn:
 * `d: "@t"`, `rho: "@ρ_m"`.
 */
export interface ModuleOpbouw {
  groep: "vloerenDaken" | "wanden";
  naam: Tweetalig;
  veld?: string;
  /** Alleen bij deze keuze in het bovenste blad: `"wand=2"`. */
  als?: string;
  lagen: { naam: Tweetalig; p?: string; d?: string; rho?: string }[];
}

export interface ModuleRapport {
  /** De naam van het rapport, en zijn titel op het voorblad. */
  titel: Tweetalig;
  /**
   * Per tekst-id van het rapport (rapport/opzet.ts) de tekst. Een regel die met een voorwaarde
   * begint (`[fundering=2|4] …`), staat er alleen bij die keuze in het bovenste blad, en volgt haar.
   */
  teksten?: Record<string, Tweetalig>;
  /** Een verbouwing: de paragraaf over de bestaande situatie staat erin. */
  bestaand?: boolean;
  /**
   * De belastingklassen in hoofdstuk Belastingen, als code (rapport/normwaarden.ts), met de dakhelling
   * of de lichte scheidingswanden. Een waarde met een @ ervoor is een veld van het bovenste blad: `qk: "@q_v"`.
   */
  klassen?: { categorie: string; symbool: string; als?: string; qk?: string; lichteScheidingswanden?: string; dakhelling?: string; qlast?: string }[];
  /** 5.5 Blijvende belastingen. */
  opbouwen?: ModuleOpbouw[];
  /** Het veld met de hoogte van het gebouw, voor 5.2 Wind. */
  gebouwhoogte?: string;
  /** CC1, CC2 of CC3; geldt in een nieuw project, en is in de wizard te wijzigen. */
  gevolgklasse?: "1" | "2" | "3";
  soortBouwwerk?: Tweetalig;
}

/** Een module in het rapport, met het bovenste blad waar haar velden in staan. */
export interface ModuleInRapport { rapport: ModuleRapport; bladId: string; naam?: string }

const tweetalig = (x: unknown): x is Tweetalig => typeof (x as Tweetalig)?.nl === "string" && typeof (x as Tweetalig)?.en === "string";

/** De voorwaarde `dak=2|3 & bedek=1` als velden en waarden: `dak&bedek` en `2|3&1`. */
function alsUit(als: string | undefined): { veld: string; waarde: string } | undefined {
  const delen = als?.split("&").map((d) => d.split("=").map((x) => x.trim()));
  return delen?.every((d) => d.length === 2) ? { veld: delen.map((d) => d[0]).join("&"), waarde: delen.map((d) => d[1]).join("&") } : undefined;
}

/** Wat er mis is met het rapport van een module uit een bestand; null als het klopt. */
export function moduleRapportFout(x: unknown): string | null {
  const r = x as ModuleRapport | null;
  if (!r || typeof r !== "object" || !tweetalig(r.titel) || !r.titel.nl.trim() || !r.titel.en.trim()) return "rapport: titel";
  if (r.teksten !== undefined && (typeof r.teksten !== "object" || r.teksten === null)) return "rapport: teksten";
  for (const [id, t] of Object.entries(r.teksten ?? {})) if (!tweetalig(t)) return `rapport: ${id}`;
  if (r.klassen !== undefined && !(Array.isArray(r.klassen) && r.klassen.every((k) =>
    k && typeof k.categorie === "string" && typeof k.symbool === "string" && Object.values(k).every((w) => typeof w === "string")))) return "rapport: klassen";
  if (r.opbouwen !== undefined && !(Array.isArray(r.opbouwen) && r.opbouwen.every((o) => o && (o.groep === "vloerenDaken" || o.groep === "wanden") && tweetalig(o.naam) && (o.als === undefined || /^[^=&]+=[^=&]+(&[^=&]+=[^=&]+)*$/.test(o.als))
    && Array.isArray(o.lagen) && o.lagen.length > 0 && o.lagen.every((l) => l && tweetalig(l.naam) && (typeof l.p === "string" || (typeof l.d === "string" && typeof l.rho === "string")))))) return "rapport: opbouwen";
  if (r.gevolgklasse !== undefined && !["1", "2", "3"].includes(r.gevolgklasse)) return "rapport: gevolgklasse";
  if (r.soortBouwwerk !== undefined && !tweetalig(r.soortBouwwerk)) return "rapport: soortBouwwerk";
  return null;
}

/** De titels als één titel: "Aanbouw en dakkapel", "Aanbouw, dakkapel en doorbraak". */
function samenTitel(titels: string[], en: string): string {
  const uniek = [...new Set(titels)].map((t, i) => (i && /^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t));
  return uniek.length < 2 ? uniek[0] ?? "" : `${uniek.slice(0, -1).join(", ")} ${en} ${uniek[uniek.length - 1]}`;
}

/** Teksten van meer modules onder elkaar; een regel die er al staat, komt niet nog eens. */
function samenTekst(teksten: string[]): string {
  const uit: string[] = [];
  for (const regel of teksten.flatMap((t) => t.split(/\r?\n/))) if (!regel.trim() || !uit.includes(regel)) uit.push(regel);
  return uit.join("\n").trim();
}

/**
 * Eén rapport voor meer modules (de aanbouw én de dakkapel van dezelfde woning): de teksten per
 * onderdeel van het rapport onder elkaar, zonder dubbele regels, en elke belastingklasse één keer.
 * Twee verschillende klassen met hetzelfde symbool krijgen elk een eigen nummer.
 */
export function moduleRapportenSamen(lijst: readonly ModuleRapport[]): ModuleRapport | null {
  if (lijst.length < 2) return lijst[0] ?? null;
  const ids = [...new Set(lijst.flatMap((m) => Object.keys(m.teksten ?? {})))];
  const klassen: NonNullable<ModuleRapport["klassen"]> = [];
  for (const k of lijst.flatMap((m) => m.klassen ?? [])) {
    const zonder = ({ symbool: _s, ...rest }: typeof k) => JSON.stringify(Object.entries(rest).sort());
    if (klassen.some((x) => zonder(x) === zonder(k))) continue;
    let symbool = k.symbool;
    for (let n = 1; klassen.some((x) => x.symbool === symbool); n++) symbool = `q_k${n}`;
    klassen.push({ ...k, symbool });
  }
  const klasse = lijst.map((m) => m.gevolgklasse).filter((k) => k !== undefined).sort().pop();
  const soort = lijst.find((m) => m.soortBouwwerk)?.soortBouwwerk;
  const bestaand = lijst.map((m) => m.bestaand).filter((b) => b !== undefined);
  return {
    titel: { nl: samenTitel(lijst.map((m) => m.titel.nl), "en"), en: samenTitel(lijst.map((m) => m.titel.en), "and") },
    teksten: Object.fromEntries(ids.map((id) => {
      const t = lijst.flatMap((m) => m.teksten?.[id] ?? []);
      return [id, { nl: samenTekst(t.map((x) => x.nl)), en: samenTekst(t.map((x) => x.en)) }];
    })),
    ...(bestaand.length ? { bestaand: bestaand.some(Boolean) } : {}),
    ...(klassen.length ? { klassen } : {}),
    ...(klasse ? { gevolgklasse: klasse } : {}),
    ...(soort ? { soortBouwwerk: soort } : {}),
  };
}

const MET_KEUZE = /^\[([^\]=]+=[^\]]+)\]\s*(.*)$/;

/** De teksten van de modules als regels met hun voorwaarde; alleen de teksten die er een hebben. */
function tekstBronnen(modules: readonly ModuleInRapport[], taal: "nl" | "en"): Record<string, Tekstbron["regels"]> {
  const uit: Record<string, Tekstbron["regels"]> = {};
  for (const { rapport, bladId } of modules) {
    for (const [id, t] of Object.entries(rapport.teksten ?? {})) {
      for (const regel of t[taal].split(/\r?\n/)) {
        const m = MET_KEUZE.exec(regel);
        const als = m ? alsUit(m[1]) : undefined;
        (uit[id] ??= []).push(m && als ? { tekst: m[2], als: { blad: bladId, ...als } } : { tekst: regel });
      }
    }
  }
  return Object.fromEntries(Object.entries(uit).filter(([, r]) => r.some((x) => x.als)));
}

const ruw = (x: string | undefined) => (x?.startsWith("@") ? "" : x ?? "");

/**
 * De belastingen van hoofdstuk 5 bij deze modules: de opbouwen, de klassen en de gebouwhoogte, elk
 * gekoppeld aan het veld van het blad (rapport/bladKoppeling.ts). Dezelfde opbouw of klasse bij twee
 * modules (het platte dak van twee dakkapellen) staat er één keer, met beide bladen eraan. Een
 * opbouw met een dikte uit het blad (een muur) hoort bij dat ene blad en wordt niet gedeeld.
 */
export function lastenVan(modules: readonly ModuleInRapport[], taal: "nl" | "en"): Pick<Rapport["belastingen"], "vloerenDaken" | "wanden" | "klassen"> & { hoogte: Bladveld[] } {
  const notatie = (s: string) => (taal === "nl" ? s : s.replace(/(\d),(\d)/g, "$1.$2"));
  const uit = { vloerenDaken: [] as Opbouw[], wanden: [] as Opbouw[], klassen: [] as Rapport["belastingen"]["klassen"], hoogte: [] as Bladveld[] };
  const gezien = new Map<string, Opbouw | Rapport["belastingen"]["klassen"][number]>();
  for (const { rapport: m, bladId, naam } of modules) {
    const veld = (x: string | undefined): Bladveld[] => (x?.startsWith("@") ? [{ blad: bladId, veld: x.slice(1) }] : []);
    for (const o of m.opbouwen ?? []) {
      const eigen = o.lagen.some((l) => l.d?.startsWith("@"));
      const sleutel = JSON.stringify([o.groep, o.naam.nl, o.lagen, eigen || o.als ? bladId : ""]);
      const als = alsUit(o.als);
      const dubbel = eigen && naam && uit[o.groep].some((x) => x.naam === o.naam[taal]);
      const al = gezien.get(sleutel) as Extract<Opbouw, { soort: "vlak" }> | undefined;
      if (al) {
        if (o.veld) (al.uit ??= []).push({ blad: bladId, veld: o.veld });
        o.lagen.forEach((l, i) => {
          al.lagen[i].dUit?.push(...veld(l.d));
          al.lagen[i].rhoUit?.push(...veld(l.rho));
          al.lagen[i].pUit?.push(...veld(l.p));
        });
        continue;
      }
      const nieuw: Opbouw = {
        soort: "vlak", naam: dubbel ? `${o.naam[taal]}, ${naam}` : o.naam[taal], ...(o.veld ? { uit: [{ blad: bladId, veld: o.veld }] } : {}),
        ...(als ? { als: { blad: bladId, ...als } } : {}),
        lagen: o.lagen.map((l) => ({
          naam: l.naam[taal], p: notatie(ruw(l.p)), d: notatie(ruw(l.d)), rho: notatie(ruw(l.rho)),
          ...(veld(l.d).length ? { dUit: veld(l.d) } : {}), ...(veld(l.rho).length ? { rhoUit: veld(l.rho) } : {}), ...(veld(l.p).length ? { pUit: veld(l.p) } : {}),
        })),
      };
      gezien.set(sleutel, nieuw);
      uit[o.groep].push(nieuw);
    }
    for (const k of m.klassen ?? []) {
      const { symbool, ...rest } = k;
      const sleutel = JSON.stringify([...Object.entries(rest).sort(), k.als ? bladId : ""]);
      const als = alsUit(k.als);
      const koppel = { qk: veld(k.qk), lichteScheidingswanden: veld(k.lichteScheidingswanden), dakhelling: veld(k.dakhelling) };
      const al = gezien.get(sleutel) as Rapport["belastingen"]["klassen"][number] | undefined;
      if (al) {
        for (const [n, v] of Object.entries(koppel)) if (v.length) (al.uit ??= {})[n as keyof typeof koppel] = [...(al.uit[n as keyof typeof koppel] ?? []), ...v];
        continue;
      }
      let vrij = symbool;
      for (let n = 1; uit.klassen.some((x) => x.symbool === vrij); n++) vrij = `q_k${n}`;
      const gekoppeld = Object.fromEntries(Object.entries(koppel).filter(([, v]) => v.length));
      const nieuw: Rapport["belastingen"]["klassen"][number] = {
        categorie: k.categorie, symbool: vrij, lichteScheidingswanden: notatie(ruw(k.lichteScheidingswanden)), dakhelling: notatie(ruw(k.dakhelling)), qlast: notatie(k.qlast ?? ""),
        ...(ruw(k.qk) ? { qk: notatie(ruw(k.qk)) } : {}), ...(als ? { als: { blad: bladId, ...als } } : {}), ...(Object.keys(gekoppeld).length ? { uit: gekoppeld } : {}),
      };
      gezien.set(sleutel, nieuw);
      uit.klassen.push(nieuw);
    }
    if (m.gebouwhoogte) uit.hoogte.push({ blad: bladId, veld: m.gebouwhoogte });
  }
  return uit;
}

/** Het rapport met de titel, de teksten en de belastingklassen van de module, in de taal van het rapport. */
export function vulRapport(r: Rapport, m: ModuleRapport, modules: readonly ModuleInRapport[] = []): Rapport {
  const taal = r.taal === "nl" ? "nl" : "en";
  const teksten = Object.entries(m.teksten ?? {});
  const lasten = lastenVan(modules, taal);
  const zonderKeuze = (t: string) => t.split("\n").map((x) => MET_KEUZE.exec(x)?.[2] ?? x).join("\n");
  const bronnen = Object.entries(tekstBronnen(modules, taal)).map(([id, regels]) => [id, { laatst: zonderKeuze(m.teksten?.[id]?.[taal] ?? ""), regels }] as const);
  return {
    ...r,
    titel: m.titel[taal],
    teksten: { ...r.teksten, ...Object.fromEntries(teksten.map(([id, t]) => [id, zonderKeuze(t[taal])])) },
    ...(bronnen.length ? { tekstBron: { ...r.tekstBron, ...Object.fromEntries(bronnen) } } : {}),
    tekstTaal: { ...r.tekstTaal, ...Object.fromEntries(teksten.map(([id]) => [id, taal])) },
    uitgangspunten: { ...r.uitgangspunten, ...(m.soortBouwwerk ? { soortBouwwerk: m.soortBouwwerk[taal] } : {}), bestaand: {
      ...r.uitgangspunten.bestaand, opnemen: m.bestaand ?? r.uitgangspunten.bestaand.opnemen,
      // Een verbouwing begint zonder archiefgegevens; wie ze heeft, zet het om.
      ...(m.bestaand ? { berekeningBeschikbaar: "Nee", materiaalgegevensBeschikbaar: "Nee" } : {}),
    } },
    belastingen: {
      ...r.belastingen,
      ...(lasten.hoogte.length ? { wind: { ...r.belastingen.wind, uit: lasten.hoogte } } : {}),
      ...(lasten.vloerenDaken.length ? { vloerenDaken: lasten.vloerenDaken } : {}),
      ...(lasten.wanden.length ? { wanden: lasten.wanden } : {}),
      klassen: lasten.klassen.length ? lasten.klassen : r.belastingen.klassen,
    },
  };
}
