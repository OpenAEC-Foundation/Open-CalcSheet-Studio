/**
 * Oppervlaktetekening van één bouwlaag: de vloer van elke ruimte als kleurvlak naar
 * categorie, met naam en oppervlakte. Voor het scherm en voor de afdruk.
 */
import type { Ruimte, RuimteCategorie } from "../typen";

export const CATEGORIE_TEKST: Record<RuimteCategorie, string> = {
  verblijf: "Verblijfsruimte",
  functioneel: "Overige ruimte",
  verkeer: "Verkeersruimte",
  technisch: "Technische ruimte",
  gemeenschappelijk: "Gemeenschappelijke ruimte",
  buitenruimte: "Buitenruimte",
  externe_berging: "Externe berging",
  schacht: "Schacht of constructie",
  liftschacht: "Liftschacht",
  vide: "Vide of trapgat",
  onbekend: "Nog onbekend",
};

export const CATEGORIE_KLEUR: Record<RuimteCategorie, string> = {
  verblijf: "#9ccc65",
  functioneel: "#4fc3f7",
  verkeer: "#ffd54f",
  technisch: "#ba68c8",
  gemeenschappelijk: "#ffb74d",
  buitenruimte: "#bcaaa4",
  externe_berging: "#90a4ae",
  schacht: "#9e9e9e",
  liftschacht: "#757575",
  vide: "#eeeeee",
  onbekend: "#ef5350",
};

const m2 = (x: number) => x.toLocaleString("nl-NL", { maximumFractionDigits: 2 });

/** Randen van een verzameling driehoeken: de zijden die maar bij één driehoek horen. */
function randen(vlak: [number, number][][]): [[number, number], [number, number]][] {
  const sleutel = (p: [number, number]) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  const teller = new Map<string, { n: number; a: [number, number]; b: [number, number] }>();
  for (const d of vlak) {
    for (let i = 0; i < 3; i++) {
      const a = d[i];
      const b = d[(i + 1) % 3];
      const k = [sleutel(a), sleutel(b)].sort().join("|");
      const t = teller.get(k);
      if (t) t.n++;
      else teller.set(k, { n: 1, a, b });
    }
  }
  return [...teller.values()].filter((t) => t.n === 1).map((t) => [t.a, t.b]);
}

export default function Oppervlaktetekening({ ruimten, breedte, hoogte, papier }: { ruimten: Ruimte[]; breedte: number; hoogte: number; papier?: boolean }) {
  const metVlak = ruimten.filter((r) => r.vlak && r.vlak.length > 0 && !r.vervallen);
  if (metVlak.length === 0) return null;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of metVlak) for (const d of r.vlak!) for (const [x, y] of d) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  const rand = Math.max(0.5, (x1 - x0 + y1 - y0) * 0.03);
  [x0, y0, x1, y1] = [x0 - rand, y0 - rand, x1 + rand, y1 + rand];
  const legenda = papier ? 10 : 0;
  const k = Math.min(breedte / (x1 - x0), (hoogte - legenda) / (y1 - y0));
  const X = (x: number) => (x - x0) * k;
  const Y = (y: number) => (hoogte - legenda) - (y - y0) * k;
  const lijn = papier ? 0.2 : 1;
  const tekst = papier ? 2.2 : 11;
  const categorieen = [...new Set(metVlak.map((r) => r.categorie))];
  return (
    <svg className="oppervlakte-tekening" width={papier ? `${breedte}mm` : breedte} height={papier ? `${hoogte}mm` : hoogte} viewBox={`0 0 ${breedte} ${hoogte}`} role="img">
      <rect width={breedte} height={hoogte} fill="#fff" />
      {metVlak.map((r) => (
        <g key={r.id}>
          {r.vlak!.map((d, i) => (
            <polygon key={i} points={d.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(" ")} fill={CATEGORIE_KLEUR[r.categorie]} stroke={CATEGORIE_KLEUR[r.categorie]} strokeWidth={lijn * 0.4} />
          ))}
          {randen(r.vlak!).map(([a, b], i) => (
            <line key={`r${i}`} x1={X(a[0])} y1={Y(a[1])} x2={X(b[0])} y2={Y(b[1])} stroke="#37474f" strokeWidth={lijn} />
          ))}
        </g>
      ))}
      {metVlak.map((r) => {
        const pts = r.vlak!.flat();
        const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        return (
          <text key={`t${r.id}`} x={X(cx)} y={Y(cy)} fontSize={tekst} textAnchor="middle" fill="#111">
            <tspan x={X(cx)} dy={-tekst * 0.2}>{r.naam}</tspan>
            <tspan x={X(cx)} dy={tekst * 1.1}>{m2(r.oppervlakteM2)} m²</tspan>
          </text>
        );
      })}
      {papier && (
        <g transform={`translate(2 ${hoogte - legenda + 3})`}>
          {categorieen.map((c, i) => (
            <g key={c} transform={`translate(${i * 32} 0)`}>
              <rect width={3} height={3} fill={CATEGORIE_KLEUR[c]} stroke="#555" strokeWidth={0.15} />
              <text x={4.5} y={2.6} fontSize={2.2}>{CATEGORIE_TEKST[c]}</text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
