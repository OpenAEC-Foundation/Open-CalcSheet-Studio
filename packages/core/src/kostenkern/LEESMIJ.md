# De rekenkern van de begroting

De drie bestanden in deze map komen uit Open Calc Studio, het begrotingsprogramma van
OpenAEC (LGPL-3.0-only, dezelfde licentie als dit pakket):

| Hier | Daar |
| --- | --- |
| `calculator.ts` | `src/services/calculation/calculator.ts` |
| `priceRounding.ts` | `src/services/calculation/priceRounding.ts` |
| `costModel.ts` | `src/types/costModel.ts` |

Het blok `@kosten` (`../kostenBlok.ts`) rekent ermee, zodat een rekenblad en een begroting
met dezelfde posten op hetzelfde bedrag komen. De stand waar ze van komen staat boven in
elk bestand.

## Niet hier aanpassen

Een wijziging in het rekenen hoort in Open Calc Studio. Hier komt alleen een nieuwe stand
binnen:

1. neem de drie bestanden over;
2. zet de importpaden om naar `./costModel.js` en `./priceRounding.js`;
3. vervang in `costModel.ts` de typen uit andere bestanden (`import('…').Naam`) door
   `unknown`: het blok gebruikt ze niet;
4. haal namen van andere pakketten uit het commentaar;
5. zet de nieuwe stand in de kop van elk bestand en draai `node scripts/check-kosten-blok.mjs`.

## Later

Open Calc Studio bouwt deze kern ook als ingang `/core` van zijn pakket. Is dat pakket
uitgebracht, dan kan deze map weg en komt de kern als afhankelijkheid binnen.
