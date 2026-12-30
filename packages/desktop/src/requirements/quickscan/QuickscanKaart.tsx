/**
 * Een kaart in RD (EPSG:28992) voor de quickscans: een SVG met de PDOK-achtergrondkaart
 * (WMTS-tegels, grijs) of de luchtfoto (WMS) eronder en de vlakken, lijnen en labels erop.
 * Zonder projectie: alles staat in meters, de y-as omgekeerd. Werkt zo ook op papier.
 */
import type { Punt } from "../typen";

export type Kader = [number, number, number, number];

export interface KaartLaag {
  ringen: Punt[][];
  kleur: string;
  /** Dekking van de vulling, 0 tot 1; zonder: geen vulling. */
  vulling?: number;
  dikte?: number;
  streep?: boolean;
}

export interface KaartProps {
  kader: Kader;
  achtergrond?: "kaart" | "luchtfoto";
  lagen: KaartLaag[];
  lijnen?: { van: Punt; naar: Punt; kleur: string; tekst?: string }[];
  labels?: { punt: Punt; tekst: string; kleur?: string }[];
  cirkels?: { midden: Punt; straal: number; tekst?: string }[];
  /** Breedte in beeldpunten waarvoor de tegels worden gekozen. */
  breedte?: number;
  titel?: string;
  className?: string;
}

// De tegelindeling van PDOK in RD: oorsprong linksboven, 256 beeldpunten per tegel.
const OORSPRONG_X = -285401.92;
const OORSPRONG_Y = 903401.92;
const RESOLUTIE_0 = 3440.64;
const WMTS = "https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:28992";
const LUCHTFOTO = "https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0";

/** Een kader om punten, met marge, minstens `minimaal` breed en in de verhouding 4:3. */
export function kaderOm(punten: Punt[], marge: number, minimaal = 0, verhouding = 4 / 3): Kader {
  if (punten.length === 0) return [0, 0, 1, 1];
  let [a, b, c, d] = [Math.min(...punten.map((p) => p[0])), Math.min(...punten.map((p) => p[1])), Math.max(...punten.map((p) => p[0])), Math.max(...punten.map((p) => p[1]))];
  a -= marge; b -= marge; c += marge; d += marge;
  const mx = (a + c) / 2;
  const my = (b + d) / 2;
  let w = Math.max(c - a, minimaal);
  let h = Math.max(d - b, minimaal / verhouding);
  if (w / h > verhouding) h = w / verhouding;
  else w = h * verhouding;
  return [mx - w / 2, my - h / 2, mx + w / 2, my + h / 2];
}

function tegels(k: Kader, breedte: number) {
  const meterPerPunt = (k[2] - k[0]) / breedte;
  let z = 0;
  while (z < 14 && RESOLUTIE_0 / 2 ** (z + 1) >= meterPerPunt * 0.9) z++;
  const span = 256 * (RESOLUTIE_0 / 2 ** z);
  const uit: { href: string; x: number; y: number; span: number }[] = [];
  const kol0 = Math.floor((k[0] - OORSPRONG_X) / span);
  const kol1 = Math.floor((k[2] - OORSPRONG_X) / span);
  const rij0 = Math.floor((OORSPRONG_Y - k[3]) / span);
  const rij1 = Math.floor((OORSPRONG_Y - k[1]) / span);
  if ((kol1 - kol0 + 1) * (rij1 - rij0 + 1) > 64) return uit;
  for (let kol = kol0; kol <= kol1; kol++) {
    for (let rij = rij0; rij <= rij1; rij++) {
      uit.push({ href: `${WMTS}/${z}/${kol}/${rij}.png`, x: OORSPRONG_X + kol * span, y: OORSPRONG_Y - rij * span, span });
    }
  }
  return uit;
}

/** Een mooie lengte voor de schaalstok. */
function schaal(m: number): number {
  const stap = 10 ** Math.floor(Math.log10(m));
  for (const f of [5, 2, 1]) if (f * stap <= m) return f * stap;
  return stap;
}

const pad = (r: Punt[]) => `M${r.map((p) => `${p[0].toFixed(1)},${(-p[1]).toFixed(1)}`).join("L")}Z`;

export function QuickscanKaart({ kader, achtergrond = "kaart", lagen, lijnen = [], labels = [], cirkels = [], breedte = 900, titel, className }: KaartProps) {
  const [a, b, c, d] = kader;
  const w = c - a;
  const h = d - b;
  const letter = w / 55;
  const stok = schaal(w / 5);
  const luchtfoto = `${LUCHTFOTO}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:28992&BBOX=${a.toFixed(1)},${b.toFixed(1)},${c.toFixed(1)},${d.toFixed(1)}&WIDTH=${Math.round(breedte)}&HEIGHT=${Math.round((breedte * h) / w)}&FORMAT=image/jpeg`;
  return (
    <figure className={`qs-kaart ${className ?? ""}`}>
      <svg viewBox={`${a} ${-d} ${w} ${h}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={titel}>
        <rect x={a} y={-d} width={w} height={h} fill="#eef0ee" />
        {achtergrond === "luchtfoto"
          ? <image href={luchtfoto} x={a} y={-d} width={w} height={h} preserveAspectRatio="none" />
          : tegels(kader, breedte).map((t) => <image key={t.href} href={t.href} x={t.x} y={-t.y} width={t.span} height={t.span} preserveAspectRatio="none" />)}
        {cirkels.map((k, i) => (
          <g key={`c${i}`}>
            <circle cx={k.midden[0]} cy={-k.midden[1]} r={k.straal} fill="none" stroke="#455a64" strokeDasharray="6 4" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            {k.tekst && <text x={k.midden[0]} y={-k.midden[1] - k.straal - letter * 0.3} fontSize={letter * 0.8} textAnchor="middle" fill="#37474f">{k.tekst}</text>}
          </g>
        ))}
        {lagen.map((l, i) => (
          <path
            key={`l${i}`}
            d={l.ringen.map(pad).join(" ")}
            fill={l.vulling ? l.kleur : "none"}
            fillOpacity={l.vulling ?? 0}
            fillRule="evenodd"
            stroke={l.kleur}
            strokeWidth={l.dikte ?? 1.5}
            strokeDasharray={l.streep ? "5 3" : undefined}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {lijnen.map((l, i) => (
          <g key={`s${i}`}>
            <line x1={l.van[0]} y1={-l.van[1]} x2={l.naar[0]} y2={-l.naar[1]} stroke={l.kleur} strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            {l.tekst && (
              <text x={(l.van[0] + l.naar[0]) / 2} y={-(l.van[1] + l.naar[1]) / 2 - letter * 0.4} fontSize={letter * 0.85} textAnchor="middle" fill={l.kleur} stroke="#fff" strokeWidth={letter * 0.18} paintOrder="stroke">{l.tekst}</text>
            )}
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={`t${i}`} x={l.punt[0]} y={-l.punt[1]} fontSize={letter} textAnchor="middle" fill={l.kleur ?? "#212121"} stroke="#fff" strokeWidth={letter * 0.2} paintOrder="stroke">{l.tekst}</text>
        ))}
        <g>
          <rect x={a + w * 0.03} y={-b - h * 0.06 - letter * 0.35} width={stok} height={letter * 0.35} fill="#212121" />
          <text x={a + w * 0.03 + stok / 2} y={-b - h * 0.06 - letter * 0.6} fontSize={letter * 0.8} textAnchor="middle" fill="#212121" stroke="#fff" strokeWidth={letter * 0.15} paintOrder="stroke">
            {stok >= 1000 ? `${stok / 1000} km` : `${stok} m`}
          </text>
        </g>
      </svg>
      {titel && <figcaption>{titel}</figcaption>}
    </figure>
  );
}
