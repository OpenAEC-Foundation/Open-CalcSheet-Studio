/** Kleine lijntekens voor de knoppen van de optimalisatie: getekend, zodat ze niet van een lettertype afhangen. */
const PADEN = {
  start: "M5 3.5v9l7.5-4.5z",
  stop: "M4 4h8v8H4z",
  pauze: "M5.5 3.5v9M10.5 3.5v9",
  weg: "M4 4l8 8M12 4l-8 8",
  plus: "M8 3v10M3 8h10",
  omhoog: "M8 13V3.5M4 7.5l4-4 4 4",
  terug: "M3 3v4h4M3.4 7a5 5 0 1 1-.2 3",
  open: "M4 6l4 4 4-4",
  lus: "M12.6 9.5a5 5 0 1 1 .2-3.5M13 2.5V6H9.5",
  goed: "M3.5 8.5l3 3 6-7",
  fout: "M4.5 4.5l7 7M11.5 4.5l-7 7",
  doel: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  maten: "M2 5h9M13.5 5H14M2 11h2.5M7 11h7M12 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5.75 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  eisen: "M2.5 4.5l1.2 1.2 2-2.4M2.5 10.8l1.2 1.2 2-2.4M8 5h6M8 11h6",
  kosten: "M12.5 4.2a5 5 0 1 0 0 7.6M2 6.8h6.5M2 9.2h6.5",
  beton: "M2 5.5h12v5H2zM4.5 8h.01M8 7.2h.01M11 8.8h.01M6.3 9h.01",
  wapening: "M2 4.5h12M2 8h12M2 11.5h12M5 2.5v11M11 2.5v11",
  co2: "M13.5 2.5C6 2.5 3 6 3 9.5c0 1.6 1.2 3 3 3 4.5 0 7-4 7.5-10zM2.5 14c1-3 3.5-5.5 6.5-7",
  zoeken: "M2.5 13V3M2.5 13h11M5 5.5c1.5 4 4 5 8.5 5",
} as const;

export type TekenNaam = keyof typeof PADEN;

export default function Teken({ naam }: { naam: TekenNaam }) {
  return (
    <svg className="opt-teken" viewBox="0 0 16 16" width={14} height={14} aria-hidden="true">
      <path d={PADEN[naam]} fill={naam === "start" || naam === "stop" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
