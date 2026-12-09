/**
 * De bouwplaatsinrichting van boven, als SVG: voor het scherm en voor de afdruk van een
 * plan (bouwplaatsinrichtingstekening). Noord is boven (+y), maten in meter.
 */
import type { Analyse, BouwplaatsObject } from "../typen";
import type { BouwModel } from "../../store/bouwmodel";
import { eigenschap, soortVan } from "../../store/modelIfcx";

const SCHALEN = [100, 200, 250, 500, 1000, 2000, 5000];

interface Grenzen {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function rechthoek(o: BouwplaatsObject, l: number, b: number): [number, number][] {
  const [s, c] = [Math.sin((o.rotatie * Math.PI) / 180), Math.cos((o.rotatie * Math.PI) / 180)];
  return ([[-l / 2, -b / 2], [l / 2, -b / 2], [l / 2, b / 2], [-l / 2, b / 2]] as [number, number][]).map(([x, y]) => [o.x + x * c - y * s, o.y + x * s + y * c]);
}

function grenzenVan(model: BouwModel, analyse: Analyse | null): Grenzen {
  const g: Grenzen = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const neem = (x: number, y: number) => {
    g.x0 = Math.min(g.x0, x);
    g.y0 = Math.min(g.y0, y);
    g.x1 = Math.max(g.x1, x);
    g.y1 = Math.max(g.y1, y);
  };
  for (const [x, y] of analyse?.bvzContour ?? []) neem(x, y);
  for (const [x, y] of analyse?.contour ?? []) neem(x, y);
  for (const o of model.bouwplaats.objecten) {
    for (const [x, y] of o.punten) neem(x, y);
    const k = analyse?.kranen.find((k) => k.id === o.id);
    const r = k ? Math.max(k.straalM, k.omhullendeM ?? 0) : Math.max(1, Math.hypot(eigenschap(o, "lengte_m"), eigenschap(o, "breedte_m"), eigenschap(o, "diameter_m")) / 2);
    if (o.punten.length === 0) {
      neem(o.x - r, o.y - r);
      neem(o.x + r, o.y + r);
    }
  }
  if (!Number.isFinite(g.x0)) return { x0: -20, y0: -20, x1: 20, y1: 20 };
  const rand = Math.max(3, (g.x1 - g.x0 + g.y1 - g.y0) * 0.04);
  return { x0: g.x0 - rand, y0: g.y0 - rand, x1: g.x1 + rand, y1: g.y1 + rand };
}

export interface BovenaanzichtProps {
  model: BouwModel;
  analyse: Analyse | null;
  /** Breedte en hoogte van het tekenvlak in mm (afdruk) of px (scherm). */
  breedte: number;
  hoogte: number;
  /** Op papier: een schaal uit de reeks 1:100 … 1:5000 en een schaalstok. */
  papier?: boolean;
  gekozen?: string | null;
  onKies?: (id: string) => void;
}

export default function Bovenaanzicht({ model, analyse, breedte, hoogte, papier, gekozen, onKies }: BovenaanzichtProps) {
  const g = grenzenVan(model, analyse);
  const legendaHoogte = papier ? 14 : 0;
  const passend = Math.min(breedte / (g.x1 - g.x0), (hoogte - legendaHoogte) / (g.y1 - g.y0));
  // Op papier: mm per meter afgerond naar een gangbare schaal.
  const schaal = papier ? SCHALEN.find((s) => 1000 / s <= passend) ?? SCHALEN[SCHALEN.length - 1] : 0;
  const k = papier ? 1000 / schaal : passend;
  const mx = (g.x0 + g.x1) / 2;
  const my = (g.y0 + g.y1) / 2;
  const X = (x: number) => breedte / 2 + (x - mx) * k;
  const Y = (y: number) => (hoogte - legendaHoogte) / 2 - (y - my) * k;
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(" ");
  const lijnDikte = papier ? 0.25 : 1;
  const tekst = papier ? 2.2 : 11;
  const soorten = new Map<string, string>();

  const objecten = model.bouwplaats.objecten.map((o) => {
    const soort = soortVan(o.soort);
    if (soort) soorten.set(soort.id, soort.naam);
    const kleur = soort?.kleur ?? "#888";
    const kies = onKies ? () => onKies(o.id) : undefined;
    const accent = o.id === gekozen ? { stroke: "#1565c0", strokeWidth: lijnDikte * 3 } : {};
    const naam = o.naam || soort?.naam || o.soort;
    switch (soort?.vorm) {
      case "kraan": {
        const ka = analyse?.kranen.find((x) => x.id === o.id);
        return (
          <g key={o.id} onClick={kies} style={kies ? { cursor: "pointer" } : undefined}>
            {ka?.omhullendeM ? <circle cx={X(o.x)} cy={Y(o.y)} r={ka.omhullendeM * k} fill="#e53935" fillOpacity={0.05} stroke="#e53935" strokeWidth={lijnDikte} strokeDasharray={`${lijnDikte * 2} ${lijnDikte * 3}`} /> : null}
            <circle cx={X(o.x)} cy={Y(o.y)} r={eigenschap(o, "giek_m") * k} fill="none" stroke="#f9a825" strokeWidth={lijnDikte * 1.5} strokeDasharray={`${lijnDikte * 6} ${lijnDikte * 3}`} />
            <polygon points={pts(rechthoek(o, o.soort === "kraanschip" ? eigenschap(o, "lengte_m") || 30 : 4, o.soort === "kraanschip" ? eigenschap(o, "breedte_m") || 8 : 4))} fill={kleur} stroke="#333" strokeWidth={lijnDikte} {...accent} />
            <line x1={X(o.x)} y1={Y(o.y)} x2={X(o.x + eigenschap(o, "giek_m") * Math.cos((o.rotatie * Math.PI) / 180))} y2={Y(o.y + eigenschap(o, "giek_m") * Math.sin((o.rotatie * Math.PI) / 180))} stroke={kleur} strokeWidth={lijnDikte * 2} />
            <text x={X(o.x) + 3 * lijnDikte} y={Y(o.y) - 3 * lijnDikte} fontSize={tekst} fill="#222">{naam} · R {eigenschap(o, "giek_m").toLocaleString("nl-NL")} m</text>
          </g>
        );
      }
      case "blok":
      case "vlak":
        return (
          <g key={o.id} onClick={kies} style={kies ? { cursor: "pointer" } : undefined}>
            <polygon points={pts(rechthoek(o, eigenschap(o, "lengte_m"), eigenschap(o, "breedte_m")))} fill={kleur} fillOpacity={soort.vorm === "vlak" ? 0.35 : 0.85} stroke="#333" strokeWidth={lijnDikte} {...accent} />
            <text x={X(o.x)} y={Y(o.y)} fontSize={tekst * 0.9} textAnchor="middle" dominantBaseline="middle" fill="#111">{naam}</text>
          </g>
        );
      case "cilinder": {
        const r = (eigenschap(o, "diameter_m") / 2) * k;
        return (
          <g key={o.id} onClick={kies} style={kies ? { cursor: "pointer" } : undefined}>
            {o.soort === "boom" && <circle cx={X(o.x)} cy={Y(o.y)} r={r + k} fill="none" stroke="#2e7d32" strokeWidth={lijnDikte} strokeDasharray={`${lijnDikte * 3} ${lijnDikte * 2}`} />}
            <circle cx={X(o.x)} cy={Y(o.y)} r={r} fill={kleur} fillOpacity={0.6} stroke="#333" strokeWidth={lijnDikte} {...accent} />
          </g>
        );
      }
      case "lijn": {
        if (o.punten.length < 2) return null;
        const gesloten = o.soort === "hekwerk" || o.soort === "bouwveiligheidszone";
        const Tag = gesloten && o.punten.length > 2 ? "polygon" : "polyline";
        return (
          <g key={o.id} onClick={kies} style={kies ? { cursor: "pointer" } : undefined}>
            <Tag points={pts(o.punten)} fill={o.soort === "bouwveiligheidszone" ? kleur : "none"} fillOpacity={0.15} stroke={kleur} strokeWidth={lijnDikte * (o.soort === "hekwerk" ? 2.5 : o.soort === "route" ? 2 : 1.2)} strokeDasharray={o.soort === "route" ? `${lijnDikte * 8} ${lijnDikte * 4}` : undefined} {...accent} />
            {o.soort === "route" && o.punten.slice(0, -1).map((p, i) => {
              const q = o.punten[i + 1];
              const hoek = (Math.atan2(-(q[1] - p[1]), q[0] - p[0]) * 180) / Math.PI;
              return <path key={i} d={`M ${-4 * lijnDikte} ${-3 * lijnDikte} L ${4 * lijnDikte} 0 L ${-4 * lijnDikte} ${3 * lijnDikte} z`} fill={kleur} transform={`translate(${X((p[0] + q[0]) / 2)} ${Y((p[1] + q[1]) / 2)}) rotate(${hoek})`} />;
            })}
          </g>
        );
      }
      default:
        return (
          <g key={o.id} onClick={kies} style={kies ? { cursor: "pointer" } : undefined}>
            <path d={`M ${X(o.x)} ${Y(o.y) - 6 * lijnDikte} l ${5 * lijnDikte} ${9 * lijnDikte} l ${-10 * lijnDikte} 0 z`} fill={kleur} stroke="#333" strokeWidth={lijnDikte * 0.6} {...accent} />
            <text x={X(o.x) + 6 * lijnDikte} y={Y(o.y)} fontSize={tekst * 0.85} fill="#222">{naam}</text>
          </g>
        );
    }
  });

  const stok = papier ? Math.max(1, [1, 2, 5, 10, 20, 50, 100].find((m) => m * k >= breedte * 0.12) ?? 100) : 0;
  return (
    <svg className="bouwplaats-boven" width={papier ? `${breedte}mm` : breedte} height={papier ? `${hoogte}mm` : hoogte} viewBox={`0 0 ${breedte} ${hoogte}`} role="img">
      <rect x={0} y={0} width={breedte} height={hoogte} fill="#fff" />
      {analyse && analyse.bvzContour.length > 2 && (
        <polygon points={pts(analyse.bvzContour)} fill="#ff7043" fillOpacity={0.18} stroke="#e64a19" strokeWidth={lijnDikte} strokeDasharray={`${lijnDikte * 4} ${lijnDikte * 2}`} />
      )}
      {analyse && analyse.contour.length > 2 && <polygon points={pts(analyse.contour)} fill="#cfd8dc" stroke="#37474f" strokeWidth={lijnDikte * 1.5} />}
      {objecten}
      {analyse?.bvzM ? (
        <text x={4 * lijnDikte} y={(hoogte - legendaHoogte) - 4 * lijnDikte} fontSize={tekst} fill="#bf360c">BVZ {analyse.bvzM.toLocaleString("nl-NL")} m (tabel 1)</text>
      ) : null}
      {/* Noordpijl */}
      <g transform={`translate(${breedte - 12 * (papier ? 1 : 2)} ${12 * (papier ? 1 : 2)})`}>
        <path d={`M 0 ${-8 * (papier ? 0.6 : 1.2)} L ${4 * (papier ? 0.6 : 1.2)} ${6 * (papier ? 0.6 : 1.2)} L 0 ${3 * (papier ? 0.6 : 1.2)} L ${-4 * (papier ? 0.6 : 1.2)} ${6 * (papier ? 0.6 : 1.2)} z`} fill="#333" />
        <text y={12 * (papier ? 0.6 : 1.2)} fontSize={tekst} textAnchor="middle" fill="#333">N</text>
      </g>
      {papier && (
        <g transform={`translate(4 ${hoogte - legendaHoogte + 4})`}>
          <rect x={0} y={0} width={stok * k} height={1.2} fill="#333" />
          <text x={0} y={5} fontSize={tekst}>0</text>
          <text x={stok * k} y={5} fontSize={tekst} textAnchor="middle">{stok} m</text>
          <text x={stok * k + 8} y={2} fontSize={tekst}>schaal 1:{schaal}</text>
          <text x={stok * k + 40} y={2} fontSize={tekst * 0.9} fill="#555">
            {[...soorten.values()].join(" · ")}
          </text>
        </g>
      )}
    </svg>
  );
}
