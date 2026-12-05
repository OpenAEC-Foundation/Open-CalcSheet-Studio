/**
 * De server van Open FEM Studio over stdin/stdout, voor een proef of het vastleggen van
 * antwoorden (scripts/check-vloer-ifcx.mjs --schrijf). Niet voor de controles zelf: die
 * rekenen met de vastgelegde antwoorden in scripts/fixtures/fem/.
 *
 * Waar de server staat: OCSS_FEM_SERVER, of de geïnstalleerde FEM Studio.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { alsAntwoord, femArgumenten, femBewaar, kernAanroepen, kernVerzoekBewaard } from "../../packages/core/dist/index.js";

/** Het pad van de server, of null. */
export function vindFemServer() {
  const kandidaten = [
    process.env.OCSS_FEM_SERVER,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Open FEM Studio", "openaec-mcp-server.exe"),
    process.env.ProgramFiles && join(process.env.ProgramFiles, "Open FEM Studio", "openaec-mcp-server.exe"),
    "/Applications/Open FEM Studio.app/Contents/MacOS/openaec-mcp-server",
    "/usr/bin/openaec-mcp-server",
  ].filter(Boolean);
  return kandidaten.find((p) => existsSync(p)) ?? null;
}

/**
 * Start de server en geeft `rekenTot`: rekent een blad door tot het niets meer vraagt, en
 * legt elk antwoord vast zoals de app dat bij een blad doet (VastgelegdeToets).
 */
export async function startFemServer(pad, klant = "ocss-proef") {
  const kind = spawn(pad, [], { stdio: ["pipe", "pipe", "ignore"] });
  const wacht = new Map();
  let buffer = "";
  kind.stdout.on("data", (d) => {
    buffer += d.toString("utf8");
    let i;
    while ((i = buffer.indexOf("\n")) >= 0) {
      const regel = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!regel) continue;
      let v;
      try {
        v = JSON.parse(regel);
      } catch {
        continue;
      }
      if (v.id != null && wacht.has(v.id)) {
        wacht.get(v.id)(v);
        wacht.delete(v.id);
      }
    }
  });
  let id = 0;
  const roep = (method, params) =>
    new Promise((klaar) => {
      const n = ++id;
      wacht.set(n, klaar);
      kind.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n");
    });
  const init = await roep("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: klant, version: "1" } });
  const herkomst = { versie: init.result?.serverInfo?.version ?? "" };

  async function aanroep(tool, argumenten) {
    const r = await roep("tools/call", { name: tool, arguments: argumenten });
    if (r.error || r.result?.isError) throw new Error(r.error?.message ?? r.result.content?.[0]?.text ?? "fout van de server");
    return r.result.structuredContent ?? JSON.parse(r.result.content[0].text);
  }

  /**
   * `reken(antwoorden)` rekent het blad door met deze antwoorden en geeft de open
   * verzoeken (ToetsVerzoek[]). Geeft de vastgelegde antwoorden, op hash.
   */
  async function rekenTot(reken, rondes = 8) {
    const vast = {};
    const antwoorden = {};
    for (let ronde = 0; ronde < rondes; ronde++) {
      const open = reken(antwoorden).filter((v) => !antwoorden[v.hash]);
      if (open.length === 0) return vast;
      for (const v of open) {
        const ruw = v.bewaar ? await aanroep(v.tool, femArgumenten(v.bewaar)) : await kernAanroepen(v, aanroep);
        vast[v.hash] = { tool: v.tool, verzoek: v.bewaar ?? kernVerzoekBewaard(v), uitkomst: v.bewaar ? femBewaar(v.bewaar, ruw) : ruw, datum: new Date().toISOString(), herkomst };
        antwoorden[v.hash] = alsAntwoord(vast[v.hash]);
      }
    }
    throw new Error("het blad blijft om antwoorden vragen");
  }

  return { herkomst, aanroep, rekenTot, stop: () => kind.kill() };
}
