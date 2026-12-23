/**
 * Een huisstijl uit een gekozen map lezen. Het briefpapier mag pdf zijn: de eerste pagina
 * wordt een afbeelding.
 */
import { leesHuisstijlpakket, type Huisstijlpakket, type Pakketbestanden } from "../rapport/huisstijlPakket";

/** 200 dpi: op papier scherp, en een vel met vlakken blijft klein. */
const SCHAAL = 200 / 72;

function bytesNaarUrl(b: Uint8Array, type: string, pad: string): Promise<string> {
  return new Promise((ok, mis) => {
    const l = new FileReader();
    l.onload = () => ok(String(l.result));
    l.onerror = () => mis(l.error ?? new Error(pad));
    l.readAsDataURL(new Blob([b as BlobPart], { type }));
  });
}

async function beeld(pad: string, inhoud: Uint8Array): Promise<string> {
  const ext = pad.split(".").pop()?.toLowerCase() ?? "";
  if (ext !== "pdf") return bytesNaarUrl(inhoud, ext === "svg" ? "image/svg+xml" : ext === "png" ? "image/png" : "image/jpeg", pad);
  const [lib, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  const taak = lib.getDocument({ data: inhoud.slice(), verbosity: lib.VerbosityLevel.ERRORS });
  try {
    const pagina = await (await taak.promise).getPage(1);
    const v = pagina.getViewport({ scale: SCHAAL });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.width);
    canvas.height = Math.round(v.height);
    // "print" tekent zonder op een beeldverversing te wachten: het werkt ook met het venster uit beeld.
    await pagina.render({ canvas, viewport: v, intent: "print" }).promise;
    return canvas.toDataURL("image/png");
  } finally {
    await taak.destroy();
  }
}

/** Alleen wat een pakket gebruikt; een map met van alles erin kost dan geen geheugen. */
const NODIG = /(^|\/)(brand\.yaml|(fonts|stationery|templates|logos)\/[^/]+)$/i;

export async function huisstijlUitBestanden(lijst: Iterable<File>): Promise<Huisstijlpakket> {
  const bestanden: Pakketbestanden = new Map();
  for (const f of lijst) {
    const pad = f.webkitRelativePath || f.name;
    if (NODIG.test(pad)) bestanden.set(pad, new Uint8Array(await f.arrayBuffer()));
  }
  return leesHuisstijlpakket(bestanden, beeld);
}
