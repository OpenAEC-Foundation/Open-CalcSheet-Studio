/**
 * De teksten van de energieschermen, uit de namespace `energie` van de vertalingen van
 * deze app (i18n/locales/{nl,en}/energie.json). Dezelfde vorm als de haak waarmee de
 * schermen in de losse energie-app hun teksten lazen.
 */
import { useTranslation } from "react-i18next";

export function useI18n() {
  const { t, i18n } = useTranslation("energie");
  return { t: t as (key: string, opties?: Record<string, unknown>) => string, locale: i18n.language };
}
