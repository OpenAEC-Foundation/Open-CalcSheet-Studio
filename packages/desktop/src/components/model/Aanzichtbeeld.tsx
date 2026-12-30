/**
 * De aanzichten van een rekenblad op papier: de blikken op het model die bij het blad
 * horen (`aanzichten` op het blad, aangewezen in het scherm Model), elk als figuur met de
 * naam van het aanzicht en van het model eronder. Staat onder de kop van het blad, direct
 * na het plekbeeld, in de losse uitdraai en in bijlage A van het rapport.
 *
 * Een aanzicht is een 3D-beeld, een plattegrond of een aanzicht van opzij, afgesneden op
 * zijn doos (store/aanzichten.ts); getekend door model/plekbeeld.ts. De elementen waar
 * het blad over gaat, zijn erin gekleurd zoals in het plekbeeld.
 *
 * Een aanzicht waarvan geen model gelezen is, toont niets. Zolang een model nog gelezen
 * of een beeld nog getekend wordt, draagt het blok `data-afdruk-laadt`: het afdrukken
 * wacht daarop.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore, type Exemplaar } from "../../store/projectStore";
import type { Aanzicht } from "../../store/aanzichten";
import { useGelezenModellen, type GelezenProjectModel } from "./useGelezenModellen";
import "./Plekbeeld.css";

/** De maat van een beeld in CSS-pixels: 82 × 56 mm op papier, twee naast elkaar op een staand vel. */
const BREEDTE = 310;
const HOOGTE = 212;

function EenAanzicht({ aanzicht, modellen, ids }: { aanzicht: Aanzicht; modellen: readonly GelezenProjectModel[]; ids: readonly string[] }) {
  const { t } = useTranslation("beelden");
  const [beeld, zetBeeld] = useState<{ sleutel: string; url: string | null } | null>(null);
  // Een aanzicht kan een deel van de modellen tonen; staat geen daarvan er meer, dan alle.
  const eigen = useMemo(() => {
    const deel = aanzicht.modellen ? modellen.filter((m) => aanzicht.modellen!.includes(m.id)) : modellen;
    return deel.length ? deel : modellen;
  }, [aanzicht.modellen, modellen]);
  const sleutel = `${eigen.map((m) => m.hash).join(" ")}|${ids.join(" ")}|${JSON.stringify({ ...aanzicht, naam: "" })}`;

  useEffect(() => {
    if (eigen.length === 0) return;
    let weg = false;
    void import("../../model/plekbeeld")
      .then((m) => m.modelbeeld(eigen, ids, BREEDTE, HOOGTE, aanzicht))
      .then((url) => !weg && zetBeeld({ sleutel, url }))
      .catch((err) => {
        console.warn("Aanzicht tekenen mislukt:", err);
        if (!weg) zetBeeld({ sleutel, url: null });
      });
    return () => {
      weg = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel]);

  if (eigen.length === 0) return null;
  const nu = beeld?.sleutel === sleutel ? beeld : null;
  if (!nu) return <figure className="print-aanzicht" data-afdruk-laadt="" />;
  if (!nu.url) return null;
  return (
    <figure className="print-aanzicht" data-aanzicht={aanzicht.id} data-soort={aanzicht.soort}>
      <img src={nu.url} width={BREEDTE} height={HOOGTE} alt={t("afdruk.aanzichtAlt", { naam: aanzicht.naam })} />
      <figcaption>
        <span className="print-plek-kop">{aanzicht.naam}</span>
        <span>
          {t(`afdruk.aanzichtSoort.${aanzicht.soort === "aanzicht" ? aanzicht.richting ?? "voor" : aanzicht.soort}`)}
          {" · "}
          {eigen.map((m) => m.naam).join(", ")}
        </span>
      </figcaption>
    </figure>
  );
}

export default function Aanzichtbeeld({ ex }: { ex: Exemplaar }) {
  const alle = useProjectStore((s) => s.aanzichten);
  // Op de volgorde van het blad; een aanzicht dat niet meer bestaat, valt weg.
  const eigen = useMemo(
    () => (ex.aanzichten ?? []).flatMap((id) => alle.filter((a) => a.id === id)),
    [ex.aanzichten, alle],
  );
  const ids = useMemo(() => (ex.elementen ?? []).map((e) => e.id), [ex.elementen]);
  const { laadt, klaar } = useGelezenModellen(eigen.length > 0);

  if (eigen.length === 0) return null;
  if (laadt) return <div className="print-aanzichten" data-afdruk-laadt="" />;
  if (klaar.length === 0) return null;
  return (
    <div className="print-aanzichten">
      {eigen.map((a) => <EenAanzicht key={a.id} aanzicht={a} modellen={klaar} ids={ids} />)}
    </div>
  );
}
