/** Een bestek als bestand: het eigen bestektype (.ifcspecification, IFCX), .ifcx, .osf of .s01. */
export const BESTEK_EXTENSIES = ["ifcspecification", "ifcx", "osf", "s01"] as const;
export type BestekExtensie = (typeof BESTEK_EXTENSIES)[number];

const FILTERS = [
  { name: "Specification (IFCX)", extensions: ["ifcspecification"] },
  { name: "IFCX", extensions: ["ifcx"] },
  { name: "Open Specificaties Formaat", extensions: ["osf"] },
  { name: "SUF", extensions: ["s01"] },
];

export async function bewaarBestek(naam: string, maak: (extensie: BestekExtensie) => string | Uint8Array): Promise<void> {
  const schoon = naam.replace(/[\\/:*?"<>|]+/g, " ").trim() || "bestek";
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeFile, writeTextFile } = await import("@tauri-apps/plugin-fs");
    const pad = await save({ defaultPath: `${schoon}.ifcspecification`, filters: FILTERS });
    if (!pad) return;
    const e = /\.([a-z0-9]+)$/i.exec(pad)?.[1].toLowerCase() as BestekExtensie | undefined;
    const inhoud = maak(e && BESTEK_EXTENSIES.includes(e) ? e : "ifcspecification");
    if (typeof inhoud === "string") await writeTextFile(pad, inhoud);
    else await writeFile(pad, inhoud);
    return;
  }
  const inhoud = maak("ifcspecification");
  const url = URL.createObjectURL(new Blob([inhoud as BlobPart], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${schoon}.ifcspecification`;
  a.click();
  URL.revokeObjectURL(url);
}
