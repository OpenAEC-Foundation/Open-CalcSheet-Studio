/** Of het thema van de app donker is (`<html data-oa-theme>`, zie themes.css). */
export function isDarkTheme(): boolean {
  const thema = document.documentElement.getAttribute("data-oa-theme") ?? "light";
  return thema.includes("dark") || thema === "blueprint";
}
