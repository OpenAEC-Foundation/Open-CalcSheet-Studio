/**
 * Het plekbeeld van een rekenblad op papier: waar in het model de elementen staan waar het
 * blad over gaat (`elementen` op het blad, aangewezen in het scherm Model). Staat onder de
 * kop van het blad, in de losse uitdraai en in bijlage A van het rapport.
 *
 * Een blad zonder gekoppelde elementen, of waarvan geen element in een gelezen model
 * staat, toont niets. Zolang een model nog gelezen of het beeld nog getekend wordt, draagt
 * het blok `data-afdruk-laadt`: het afdrukken wacht daarop.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Exemplaar } from "../../store/projectStore";
import type { PlekModel } from "../../model/plekbeeld";
import { useGelezenModellen } from "./useGelezenModellen";
import type { ModelElement } from "../../model/ifcLezen";
import "./Plekbeeld.css";

/** De maat van het beeld in CSS-pixels: 64 × 44 mm op papier. */
const BREEDTE = 242;
const HOOGTE = 166;

/** De elementen van de modellen met een van deze id's (GlobalId of IFCX-pad). */
function gekoppeldeElementen(modellen: readonly PlekModel[], ids: readonly string[]): ModelElement[] {
  const set = new Set(ids);
  return modellen.flatMap((m) => m.model.elementen.filter((e) => set.has(e.id)));
}

export default function Plekbeeld({ ex }: { ex: Exemplaar }) {
  const { t } = useTranslation("beelden");
  const ids = useMemo(() => (ex.elementen ?? []).map((e) => e.id), [ex.elementen]);
  const [beeld, zetBeeld] = useState<{ sleutel: string; url: string | null } | null>(null);
  const { laadt, klaar } = useGelezenModellen(ids.length > 0);
  const actief = ids.length > 0 && (laadt || klaar.length > 0);
  const elementen = useMemo(() => (actief ? gekoppeldeElementen(klaar, ids) : []), [actief, klaar, ids]);
  const sleutel = `${klaar.map((m) => m.hash).join(" ")}|${ids.join(" ")}`;

  useEffect(() => {
    if (laadt || elementen.length === 0) return;
    let weg = false;
    void import("../../model/plekbeeld")
      .then((m) => m.plekbeeld(klaar, ids, BREEDTE, HOOGTE))
      .then((url) => !weg && zetBeeld({ sleutel, url }))
      .catch((err) => {
        console.warn("Plekbeeld tekenen mislukt:", err);
        if (!weg) zetBeeld({ sleutel, url: null });
      });
    return () => {
      weg = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laadt, sleutel, elementen.length]);

  if (!actief) return null;
  if (laadt) return <figure className="print-plek" data-afdruk-laadt="" />;
  if (elementen.length === 0) return null;
  const nu = beeld?.sleutel === sleutel ? beeld : null;
  if (!nu) return <figure className="print-plek" data-afdruk-laadt="" />;
  if (!nu.url) return null;
  const namen = elementen.map((e) => e.naam || e.id);
  return (
    <figure className="print-plek">
      <img src={nu.url} width={BREEDTE} height={HOOGTE} alt={t("afdruk.plekAlt")} />
      <figcaption>
        <span className="print-plek-kop">{t("afdruk.plek")}</span>
        {namen.slice(0, 6).map((n, i) => <span key={i}>{n}</span>)}
        {namen.length > 6 && <span>{t("afdruk.plekMeer", { aantal: namen.length - 6 })}</span>}
      </figcaption>
    </figure>
  );
}
