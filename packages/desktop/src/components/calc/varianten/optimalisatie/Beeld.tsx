import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useProjectStore, type Exemplaar } from "../../../../store/projectStore";
import { ExemplaarContext } from "../../../../store/actiefBlad";
import { projectScope } from "../../../../store/projectGegevens";
import { evalOptiesVan } from "../../../../store/projectEenheden";
import { metToetsingen } from "../../../../rekenen/toetsCache";
import { rekenBladDoor, zorgVoorKernstijlen } from "../../bladDoorrekenen";
import { designerVoor } from "../../designerKeuze";

/** De eerste tekening uit de uitwerking: een `<svg>` of een `<img>`; leeg zonder tekening. */
function eersteTekening(html: string): string {
  const svg = /<svg\b[\s\S]*?<\/svg>/i.exec(html);
  if (svg) return svg[0];
  const img = /<img\b[^>]*>/i.exec(html);
  return img ? img[0] : "";
}

/**
 * Het beeld van het blad met de invoer van een combinatie: het parametrische beeld van een
 * module als het blad er een heeft, anders de eerste tekening uit de uitwerking. Alleen
 * lezen, met een eigen id, zodat het blad zelf niet verandert.
 */
export default function Beeld({ ex, waarden }: { ex: Exemplaar; waarden: Record<string, string> | undefined }) {
  const { t, i18n } = useTranslation("werkruimte");
  const gegevens = useProjectStore((s) => s.gegevens);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  useEffect(() => zorgVoorKernstijlen(), []);
  const virtueel = useMemo<Exemplaar>(() => {
    const { varianten: _weg, ...rest } = ex;
    return { ...rest, id: `${ex.id}~optimalisatie`, waarden: { ...ex.waarden, ...(waarden ?? {}) } };
  }, [ex, waarden]);
  const beeld = designerVoor(ex.source);
  const tekening = useMemo(() => {
    if (beeld) return "";
    try {
      const blad = rekenBladDoor(virtueel, projectScope(gegevens), i18n.language, metToetsingen(evalOptiesVan(gegevens), "lezen", i18n.language), exemplaren);
      return eersteTekening(blad.html);
    } catch {
      return "";
    }
  }, [beeld, virtueel, gegevens, exemplaren, i18n.language]);
  if (beeld) {
    return (
      <div className="opt-beeld-vlak" data-oa-theme="light">
        <ExemplaarContext.Provider value={{ exemplaar: virtueel, alleenLezen: true }}>{beeld}</ExemplaarContext.Provider>
      </div>
    );
  }
  if (tekening) return <div className="opt-beeld-vlak" data-oa-theme="light" dangerouslySetInnerHTML={{ __html: tekening }} />;
  return <div className="opt-beeld-vlak leeg">{t("optimalisatie.geenBeeld")}</div>;
}
