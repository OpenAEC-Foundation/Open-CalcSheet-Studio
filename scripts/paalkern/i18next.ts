/** De kern vertaalt meldingen met i18next; los gebundeld geeft hij zijn Nederlandse brontekst. */
export default {
  language: "nl",
  resolvedLanguage: "nl",
  t(_sleutel: string, o: Record<string, unknown> = {}): string {
    return String(o.defaultValue ?? "").replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(o[k] ?? ""));
  },
};
