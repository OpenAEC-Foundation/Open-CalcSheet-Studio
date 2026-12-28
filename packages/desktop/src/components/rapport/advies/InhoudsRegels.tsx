import i18next from "i18next";
import { ucTekst, type Resultaat } from "../../calc/bladResultaat";

/**
 * De inhoudsopgave van elk rapport: nummer, titel, bij een berekening de uitslag, en het
 * paginanummer. Het nummer vult het afdrukvoorbeeld in als de vellen zijn verdeeld
 * (`data-inhoud-doel`).
 */
export interface Regel {
  id: string;
  nr: string;
  tekst: string;
  /** Een paragraaf onder een hoofdstuk. */
  diep?: boolean;
  /** De kop van een deel, boven zijn eerste hoofdstuk. */
  deel?: string;
  uc?: string;
  oordeel?: string;
  goed?: boolean;
  /** Een bijlage die niet in dit rapport zit, heeft geen pagina. */
  zonderPagina?: boolean;
}

/** De uitslag van een berekening achter haar naam, in de taal van het rapport. */
export function uitslagRegel(u: Resultaat | undefined, taal: string): Pick<Regel, "uc" | "oordeel" | "goed"> {
  if (!u) return {};
  const op = i18next.getFixedT(taal, "beelden");
  if (u.nietGetoetst) return { oordeel: op("kit.nietGetoetst") };
  return {
    ...(u.uc !== null ? { uc: `UC ${ucTekst(u.uc, taal)}` } : {}),
    ...(u.voldoet !== null ? { oordeel: op(u.voldoet ? "afdruk.voldoet" : "afdruk.voldoetNiet"), goed: u.voldoet } : {}),
  };
}

export default function InhoudsRegels({ regels }: { regels: readonly Regel[] }) {
  const heeftDiep = regels.some((k) => k.diep);
  return (
    <>
      {regels.flatMap((k) => [
        k.deel && <div className="adv-toc-deel" key={`deel-${k.id}`}>{k.deel}</div>,
        <div className={`adv-toc-regel${k.diep ? " adv-toc-diep" : heeftDiep ? " adv-toc-hoofd" : ""}`} key={k.id}>
          <i>{k.nr}</i>
          <span>{k.tekst}</span>
          {(k.uc || k.oordeel) && <em className={k.goed === undefined ? "" : k.goed ? "goed" : "fout"}>{[k.uc, k.oordeel].filter(Boolean).join(" · ")}</em>}
          {k.zonderPagina ? <b /> : <b data-inhoud-doel={k.id} />}
        </div>,
      ])}
    </>
  );
}
