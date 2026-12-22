import { Fragment, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore, type Exemplaar } from "../../../store/projectStore";
import { projectScope } from "../../../store/projectGegevens";
import { evalOptiesVan } from "../../../store/projectEenheden";
import { variantInvoer, type Variant, type Zoektocht } from "../../../store/varianten";
import { groepNaam, groepVan, oordeelVan, papierTabellen, rekenVariant, type VariantUitkomst } from "../../../rekenen/varianten";
import { metToetsingen } from "../../../rekenen/toetsCache";
import { isLosBlad } from "../../../store/spreadsheetBlad";
import { useToetsVersie } from "../../../rekenen/femToetsing";
import { ucTekst } from "../bladLezen";
import { leesBlad } from "../bladResultaat";
import { bronVoorUitvoer } from "../../../templates/vertalingen";
import { variantVelden, type VariantVeld } from "./velden";
import { bladTekst } from "./VariantenTabel";
import { doelVan, getalTekst, grafiekGegevens, spreidingSvg, verloopSvg } from "./grafiek";
import "./VariantenAfdruk.css";

/** Zoveel varianten naast de kolom Blad passen leesbaar op A4 staand. */
const PER_TABEL = 8;

/**
 * De varianten van een blad op papier, onder zijn uitwerking (PrintBlad.tsx): beknopt,
 * met alleen de velden die verschillen, de gekozen uitkomsten, de maatgevende UC en het
 * oordeel. Meer varianten dan er naast elkaar passen: een tweede tabel eronder. Elke
 * tabel is een eigen blok voor de verdeling over vellen (`print-varianten` is een
 * wikkel in paginering.ts).
 *
 * Rekent direct, zoals de afdruk elk blad direct rekent, met de vastgelegde antwoorden
 * van FEM Studio: op papier wordt niets gevraagd.
 *
 * Met `samenvatting` volgt onder de tabellen hoe het optimum gevonden is: per zoektocht
 * een regel, de grafiek kosten tegen UC en bij het genetisch algoritme het verloop per
 * generatie (grafiek.ts). Die komen uit de bewaarde zoektochten: op papier rekent er
 * niets opnieuw.
 */
export default function VariantenAfdruk({ ex }: { ex: Exemplaar }) {
  const { t, i18n } = useTranslation("beelden");
  const taal = i18n.language;
  const gegevens = useProjectStore((s) => s.gegevens);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const toetsV = useToetsVersie();
  const vs = ex.varianten;
  const uitvoer = useMemo(() => bronVoorUitvoer(ex.source, taal), [ex.source, taal]);
  const toon = (naam: string) => groepNaam(naam, exemplaren, (n) => uitvoer.namen?.[n] ?? n);
  const velden = useMemo(() => {
    try {
      return variantVelden(leesBlad(uitvoer.bron), uitvoer.namen);
    } catch {
      return [];
    }
  }, [uitvoer]);
  const uitkomsten = useMemo(() => {
    const kaart = new Map<string, VariantUitkomst | null>();
    if (!vs?.opPapier) return kaart;
    const scope = projectScope(gegevens);
    const evalOpties = metToetsingen(evalOptiesVan(gegevens), "lezen", taal);
    const reken = (id: string, waarden: Record<string, string>) => {
      try {
        kaart.set(id, rekenVariant(ex.source, waarden, scope, ex.naam, { evalOpties, ...groepVan(ex, waarden, exemplaren, (b) => !isLosBlad(b)) }));
      } catch {
        kaart.set(id, null);
      }
    };
    reken("", ex.waarden);
    for (const v of vs.lijst) reken(v.id, variantInvoer(ex.waarden, v, vs.velden));
    return kaart;
    // toetsV: een nieuw vastgelegd antwoord van FEM Studio
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex, vs, gegevens, exemplaren, taal, toetsV]);
  if (!vs?.opPapier || vs.lijst.length === 0) return null;

  const tabellen = papierTabellen(velden, vs, ex.waarden, PER_TABEL);
  const veldNaam = (naam: string) => {
    const v = velden.find((x) => x.naam === naam);
    if (!v) return naam;
    if (v.soort === "keuze") return v.label || v.toonNaam;
    return v.eenheid ? `${v.toonNaam} [${v.eenheid}]` : v.toonNaam;
  };
  const invoer = (naam: string, id: string) => {
    const veld = velden.find((x) => x.naam === naam)!;
    const u = uitkomsten.get(id);
    if (u && !u.actief.includes(naam)) return "—";
    const v = vs.lijst.find((x) => x.id === id);
    return bladTekst(veld, v ? variantInvoer(ex.waarden, v, vs.velden) : ex.waarden);
  };
  // Een regel met een fout is nooit "voldoet" (oordeelVan): dan niet getoetst.
  const oordeel = (u: VariantUitkomst | null | undefined) => {
    const o = oordeelVan(u);
    if (o === "nietGetoetst") return t("kit.nietGetoetst");
    if (o === "geen") return "—";
    return t(o === "voldoet" ? "afdruk.voldoet" : "afdruk.voldoetNiet");
  };

  return (
    <div className="print-varianten">
      <h3 className="print-varianten-kop">{t("afdruk.varianten.kop")}</h3>
      {tabellen.map((tabel, i) => (
        <table key={i} className="print-varianten-tabel">
          {i === 0 && <caption>{t("afdruk.varianten.uitleg", { naam: ex.naam })}</caption>}
          <thead>
            <tr>
              <th />
              {tabel.kolommen.map((v) => <th key={v?.id ?? "blad"}>{v ? v.naam : t("afdruk.varianten.blad")}</th>)}
            </tr>
          </thead>
          <tbody>
            {tabel.rijen.map((naam) => (
              <tr key={naam}>
                <th>{veldNaam(naam)}</th>
                {tabel.kolommen.map((v) => <td key={v?.id ?? "blad"}>{invoer(naam, v?.id ?? "")}</td>)}
              </tr>
            ))}
            {vs.uitkomsten.map((naam, j) => (
              <tr key={`u-${naam}`} className={j === 0 ? "print-varianten-scheiding" : undefined}>
                <th>{toon(naam)}</th>
                {tabel.kolommen.map((v) => <td key={v?.id ?? "blad"}>{uitkomsten.get(v?.id ?? "")?.teksten[naam] ?? "—"}</td>)}
              </tr>
            ))}
            <tr className={vs.uitkomsten.length ? "print-varianten-sterk" : "print-varianten-sterk print-varianten-scheiding"}>
              <th>{t("afdruk.varianten.uc")}</th>
              {tabel.kolommen.map((v) => {
                const uc = uitkomsten.get(v?.id ?? "")?.resultaat.uc;
                return <td key={v?.id ?? "blad"}>{uc === null || uc === undefined ? "—" : ucTekst(uc, taal)}</td>;
              })}
            </tr>
            <tr className="print-varianten-oordeel">
              <th>{t("afdruk.varianten.oordeel")}</th>
              {tabel.kolommen.map((v) => (
                <Fragment key={v?.id ?? "blad"}>
                  <td>{oordeel(uitkomsten.get(v?.id ?? ""))}</td>
                </Fragment>
              ))}
            </tr>
          </tbody>
        </table>
      ))}
      {vs.samenvatting && <Samenvatting ex={ex} uitkomsten={uitkomsten} velden={velden} toon={toon} />}
    </div>
  );
}

/** Een gevonden combinatie in woorden: "h = 375 mm, Betonklasse = C20/25". */
function waardenTekst(velden: readonly VariantVeld[], waarden: Record<string, string>): string {
  return Object.entries(waarden).map(([naam, w]) => {
    const v = velden.find((x) => x.naam === naam);
    if (!v) return `${naam} = ${w}`;
    if (v.soort === "keuze") return `${v.label || v.toonNaam} = ${v.keuzes.find((k) => k.value === w)?.text ?? w}`;
    return `${v.toonNaam} = ${w}${v.eenheid ? ` ${v.eenheid}` : ""}`;
  }).join(", ");
}

/**
 * De samenvatting onder de tabellen: per zoektocht hoe hij zocht en wat hij vond, de
 * grafiek kosten tegen UC met het blad, de varianten en elke doorgerekende combinatie, en
 * bij het genetisch algoritme het verloop. Elk deel is een eigen blok voor de verdeling
 * over vellen. Zonder doel met een getal: niets.
 */
function Samenvatting({ ex, uitkomsten, velden, toon }: {
  ex: Exemplaar;
  uitkomsten: Map<string, VariantUitkomst | null>;
  velden: VariantVeld[];
  toon: (naam: string) => string;
}) {
  const { t, i18n } = useTranslation("beelden");
  const taal = i18n.language;
  const vs = ex.varianten!;
  const blad = uitkomsten.get("");
  const doel = doelVan(vs, blad);
  if (!doel) return null;
  const g = grafiekGegevens(vs, uitkomsten, doel, t("afdruk.varianten.blad"));
  const euro = blad?.teksten[doel]?.startsWith("€");
  const doelNaam = toon(doel);
  const yAs = euro ? `${doelNaam} [€]` : doelNaam;
  const uc = (x: number | null) => (x === null ? "—" : ucTekst(x, taal));
  const spreiding = spreidingSvg(g, {
    titel: t("afdruk.varianten.grafiekTitel", { doel: doelNaam }),
    xAs: t("afdruk.varianten.uc"),
    yAs,
    voldoet: t("afdruk.varianten.legendaVoldoet"),
    voldoetNiet: t("afdruk.varianten.legendaVoldoetNiet"),
    variant: t("afdruk.varianten.legendaVariant"),
    optimum: t("afdruk.varianten.optimum"),
    grens: t("afdruk.varianten.grens", { grens: ucTekst(g.grens, taal) }),
  }, taal);
  const zoektochten = vs.lijst.filter((v): v is Variant & { zoektocht: Zoektocht } => v.zoektocht?.doel === doel);
  const regel = (v: Variant & { zoektocht: Zoektocht }) => {
    const z = v.zoektocht;
    const delen = [
      z.methode === "genetisch"
        ? t("afdruk.varianten.genetisch", { variant: v.naam, count: z.punten.length, generaties: Math.max(0, (z.generaties?.length ?? 1) - 1), zaad: z.zaad ?? 1 })
        : t("afdruk.varianten.rooster", { variant: v.naam, count: z.punten.length }),
    ];
    const p = z.optimum !== undefined ? z.punten[z.optimum] : undefined;
    delen.push(p && p.doel !== null
      ? t("afdruk.varianten.gevonden", { waarden: waardenTekst(velden, p.waarden), doel: doelNaam, waarde: getalTekst(p.doel, taal, 2), uc: uc(p.uc) })
      : t("afdruk.varianten.geenOptimum"));
    if (z.afgebroken) delen.push(t("afdruk.varianten.afgebroken"));
    return delen.join(" ");
  };
  return (
    <>
      <h4 className="print-varianten-kop2">{t("afdruk.varianten.samenvatting")}</h4>
      {zoektochten.map((v) => <p key={v.id} className="print-varianten-regel">{regel(v)}</p>)}
      {spreiding && (
        <figure className="print-varianten-figuur">
          <div dangerouslySetInnerHTML={{ __html: spreiding }} />
          <figcaption>{t("afdruk.varianten.grafiekUitleg", { doel: doelNaam })}</figcaption>
        </figure>
      )}
      {zoektochten.filter((v) => v.zoektocht.methode === "genetisch" && v.zoektocht.generaties?.length).map((v) => {
        const svg = verloopSvg(v.zoektocht.generaties!, {
          titel: t("afdruk.varianten.verloopTitel", { doel: doelNaam, variant: v.naam }),
          xAs: t("afdruk.varianten.generatie"),
          yAs: t("afdruk.varianten.besteDoel", { doel: yAs }),
        }, taal);
        return svg ? (
          <figure key={v.id} className="print-varianten-figuur">
            <div dangerouslySetInnerHTML={{ __html: svg }} />
            <figcaption>{t("afdruk.varianten.verloopTitel", { doel: doelNaam, variant: v.naam })}</figcaption>
          </figure>
        ) : null;
      })}
    </>
  );
}
