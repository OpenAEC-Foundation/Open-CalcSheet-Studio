# Verankerings- en overlappingslengte — wat het blad rekent

Dit document legt vast wat de module *Verankerings- en overlappingslengte* (Engels: *Anchorage
and lap length*) rekent, welke keuzes erin zitten en wat er niet in zit. Het rekenblad staat in
[`templates/laplengte.ts`](../packages/desktop/src/templates/laplengte.ts), de handberekeningen in
[`scripts/check-laplengte.mjs`](../scripts/check-laplengte.mjs).

Het blad geeft twee lengtes voor een staaf betonstaal B500 in beton, volgens NEN-EN 1992-1-1 met de
Nederlandse nationale bijlage: de rekenwaarde van de verankeringslengte `l_bd` (8.4) en de
overlappingslengte `l_0` (8.7.3). Bij elk staat de maat om toe te passen, naar boven afgerond op
10 mm. Het is geen toets: er is geen UC en geen oordeel.

## 1. Invoer

| Invoer | Keuze of eenheid | Waarvoor |
|---|---|---|
| Betonsterkteklasse | C20/25 tot en met C50/60 | `f_ctk;0,05` uit tabel 3.1 |
| Staafdiameter | ø6 tot en met ø40 | `ø`, en `η_2` boven ø32 |
| Aanhechtingsomstandigheden | goed of slecht | `η_1` = 1,0 of 0,7 (figuur 8.2) |
| Staaf op | trek of druk | tabel 8.2 en `l_b,min` |
| Vorm van de verankering | recht, of haak, bocht of lus | `α_1` en `α_2` |
| Gestoten staven in één doorsnede | minder dan 25 %, 33 %, 50 %, meer dan 50 % | `α_6` = 1,0, 1,15, 1,4 of 1,5 (tabel 8.3) |
| `c` | mm | de kleinste betondekking, voor `c_d` |
| `a` | mm | de vrije afstand tussen de staven, voor `c_d` |
| `u_s` | 0 tot en met 1 | de benutting `σ_sd/f_yd`, of `A_s,nodig/A_s,aanwezig` |
| `p` | N/mm² | de dwarsdruk langs de verankering, voor `α_5`; 0 = geen |

Het staal is B500: `f_yk` = 500 N/mm².

## 2. Rekenregels

| Stap | Formule | Artikel |
|---|---|---|
| Rekenwaarde van de treksterkte | `f_ctd = α_ct·f_ctk;0,05/γ_c` | 3.1.6(2) |
| Aanhechtsterkte | `f_bd = 2,25·η_1·η_2·f_ctd` | 8.4.2, (8.2) |
| | `η_2` = 1,0 tot en met ø32, daarboven (132 − ø)/100 | 8.4.2(2) |
| Staalspanning | `σ_sd = u_s·f_yd`, met `f_yd = f_yk/γ_s` | |
| Basislengte | `l_b,rqd = (ø/4)·σ_sd/f_bd` | 8.4.3, (8.3) |
| Dekking | `c_d = min(a/2; c)` | figuur 8.3 |
| Vorm | `α_1` = 0,7 bij een haak, bocht of lus op trek met `c_d > 3ø`, anders 1,0 | tabel 8.2 |
| Dekking | `α_2 = 1 − 0,15·(c_d − ø)/ø` (recht) of `1 − 0,15·(c_d − 3ø)/ø` (haak, bocht, lus), tussen 0,7 en 1,0 | tabel 8.2 |
| Dwarsdruk | `α_5 = 1 − 0,04·p`, tussen 0,7 en 1,0 | tabel 8.2 |
| Product | `α_2·α_3·α_5 ≥ 0,7` | (8.5) |
| Kleinste verankeringslengte | trek: `max(0,3·l_b,rqd; 10ø; 100 mm)`; druk: `max(0,6·l_b,rqd; 10ø; 100 mm)` | (8.6), (8.7) |
| Verankeringslengte | `l_bd = α_1·α_2·α_3·α_4·α_5·l_b,rqd ≥ l_b,min` | 8.4.4, (8.4) |
| Kleinste overlappingslengte | `l_0,min = max(0,3·α_6·l_b,rqd; 15ø; 200 mm)` | (8.11) |
| Overlappingslengte | `l_0 = α_1·α_2·α_3·α_5·α_6·l_b,rqd ≥ l_0,min` | 8.7.3, (8.10) |

Op druk zijn `α_1`, `α_2` en `α_5` gelijk aan 1,0; `α_6` geldt voor trek en druk.

De tabel onderaan het blad geeft `l_b,rqd`, `l_bd` en `l_0` voor ø8, ø10, ø12, ø16, ø20, ø25 en
ø32 bij volle benutting, met de betonklasse, de omstandigheden, `c`, `a` en `p` van het blad. De
tabel rekent met dezelfde regels; `check-laplengte.mjs` legt elke rij naast het blad met die
diameter.

## 3. Keuzes

- **Nationale bijlage.** `α_ct` = 1,0 (3.1.6(2)), `γ_c` = 1,5 en `γ_s` = 1,15 (2.4.2.4(1)): de
  aanbevolen waarden, die de Nederlandse nationale bijlage overneemt. Ze staan in de tabel
  *Gekozen waarden uit de nationale bijlage* onder het blad. Voor 8.4 en 8.7.3 zelf rekent het
  blad met de tekst en de tabellen van de norm.
- **`α_3` en `α_4` zijn 1,0.** Dwarswapening en gelaste dwarsstaven tellen niet mee. Dat is aan de
  veilige kant: beide factoren kunnen de lengte alleen korter maken.
- **`c_d` is voor elke vorm `min(a/2; c)`.** `c` is de kleinste dekking, naar de zijkant en naar
  de onder- of bovenkant. Bij een haak of bocht telt volgens figuur 8.3 naast `a/2` alleen de
  dekking naar de zijkant, en bij een lus alleen de dekking; die waarden zijn nooit kleiner dan
  wat het blad neemt.
- **Afronden.** De maat om toe te passen is de rekenwaarde naar boven op 10 mm. Een rekenwaarde
  die al een veelvoud van 10 mm is, blijft staan.
- **Haak, bocht of lus.** De lengte loopt langs de hartlijn van de staaf. De vorm en de
  doorndiameter volgens 8.3 en figuur 8.1 toetst het blad niet.

## 4. Ongeldige invoer

Een dekking of vrije afstand van 0 of minder, een benutting buiten 0 tot en met 1 of een negatieve
dwarsdruk geeft een melding en *Eindoordeel: ongeldige invoer, niet getoetst*. Er wordt dan niets
gerekend. Is de vrije afstand kleiner dan de staafdiameter of 20 mm (8.2(2)), dan rekent het blad
wel en staat er een waarschuwing.

## 5. Wat er niet in zit

Het blad zegt dit ook zelf, ook op papier.

- Bundels (8.9) en gelaste verankeringen of gelaste dwarsstaven (8.6, `α_4`).
- De bijdrage van dwarswapening (`α_3`).
- De aanvullende regels voor staven boven ø32 (8.8); alleen `η_2` zit erin.
- De regels voor de plaats van stoten: verspringen, de vrije afstand tussen gestoten staven
  (8.7.2) en de dwarswapening in de overlappingszone (8.7.4).
- De kleinste vrije afstand tussen staven (8.2), behalve de waarschuwing.
- Ander staal dan B500, beton boven C50/60, lichtbeton, en netten van gelaste staven (8.7.5).
- Verankering van beugels en dwarskrachtwapening (8.5).

## 6. Controle

`node scripts/check-laplengte.mjs` rekent vier gevallen met de hand na (in het commentaar
uitgeschreven), toetst de ondergrenzen en legt alle keuzes van het blad naast een eigen
uitwerking van dezelfde artikelen, buiten de rekenkern om. De module heeft de status
*nog controleren*: er is geen referentieberekening van buiten naast gelegd.
