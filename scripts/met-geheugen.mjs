/**
 * Draait een opdracht met meer geheugen voor Node. De app is groot genoeg geworden dat de
 * typecontrole en het bundelen op een machine met weinig werkgeheugen (de macOS-runner van
 * GitHub) tegen de standaardgrens van Node aan lopen en afbreken met "heap out of memory".
 *
 * Gebruik:  node ../../scripts/met-geheugen.mjs vite build
 * Een grens die al in NODE_OPTIONS staat, blijft gelden.
 */
import { spawnSync } from "node:child_process";

const MB = 4096;
const [opdracht, ...rest] = process.argv.slice(2);
if (!opdracht) {
  console.error("met-geheugen: geen opdracht");
  process.exit(2);
}
const al = process.env.NODE_OPTIONS ?? "";
const opties = al.includes("--max-old-space-size") ? al : `${al} --max-old-space-size=${MB}`.trim();
const uit = spawnSync(opdracht, rest, { stdio: "inherit", shell: true, env: { ...process.env, NODE_OPTIONS: opties } });
process.exit(uit.status ?? 1);
