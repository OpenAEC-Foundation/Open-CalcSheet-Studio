# De beelden in het scherm "Module toevoegen"

Elke tegel in het scherm heeft een eigen beeld in
`packages/desktop/src/assets/module-beelden`, op de plek en in de maat van de
rekenmodules: 180 × 104 pixels op het scherm. `scripts/check-modulebeelden.mjs`
bewaakt dat elke tegel er een heeft, dat de verhouding klopt en dat er geen beeld
over is.

Gemeenschappelijke stijl: een verfijnde isometrische architectuurvisualisatie in
3D, met geloofwaardige materialen en geometrie, een warme gebroken witte
studiogrond, donker leisteenblauw en spaarzame turquoise accenten, zachte
belichting, een centraal silhouet en genoeg marge voor het kaartje. Geen woorden,
getallen, maatlijnen, personen, logo's of watermerken. Illustratief, geen
uitvoeringsdetail.

## Gegenereerd

Deze beelden zijn met beeldgeneratie gemaakt; hierboven staat de prompt.

| Beeld | Onderwerp van de prompt |
|---|---|
| `ligger` | Vrij opgelegde ligger met gelijkmatig verdeelde belasting |
| `balklaag` | Houten balklaag met vloerplaat in doorsnede |

## Getekend

Deze beelden zijn getekend (SVG naar WebP, 540 × 312 pixels). De tekeningen van de
laatste vijftien staan in `scripts/maak-modulebeelden.mjs`; opnieuw draaien maakt ze
opnieuw. Dat script gebruikt de kleuren van `tweepaalspoer.webp`.

| Beeld | Tegel | Onderwerp |
|---|---|---|
| `tweepaalspoer` | Tweepaalspoer | Poer op twee palen met kolom, wapeningskorf zichtbaar |
| `meerpaalspoer` | Poer op drie of vier palen | Poer op vier palen met kolom en drukpijl, de trekbanden over de palen op het bovenvlak |
| `laplengte` | Verankerings- en overlappingslengte | Een strook beton met twee geribde staven die elkaar in het midden overlappen |
| `kolomvoetplaat` | Kolomvoetplaat | Een kolomstuk op een voetplaat met vier ankers, op een betonblok |
| `kopplaat-moment` | Kopplaatverbinding ligger-kolom | Een ligger met een uitstekende kopplaat aan een kolom, met de bouten boven en onder de flens |
| `ligger-dwarskracht` | Liggeraansluiting op dwarskracht | Een ligger met een korte kopplaat en drie bouten aan een kolom, met de dwarskracht als pijl |
| `trekstaaf-bouten` | Geboute trekverbinding | Een strip met zes bouten op een schetsplaat, met de trekkracht als pijl |
| `hoeklassen` | Hoeklassen | Een staande plaat op een grondplaat, de hoeklas als rups langs de aansluiting |
| `doorsnede-spanningen` | Spanningen in een doorsnede | Een stuk I-profiel met het spanningsveld op de snede en de spanningsdriehoeken ernaast |
| `staal-doorsnede` | Staaldoorsnede op spanningen | Een stuk H-profiel met de snede en het trapeziumvormige spanningsverloop (N met M) ernaast |
| `tekenblad` | Lege tekening | Een vel op de tekentafel met stempelveld, driehoek en potlood |
| `fem-project` | Open FEM Studio-project | Een raamwerk op een rastervloer, met knopen en de vervormde ligger |
| `jupyter` | Jupyter-notebook | Gestapelde cellen met regels code, de laatste met staven als uitvoer |
| `marimo` | Marimo-notebook | Een schuif die via lijnen de cellen en de grafiek stuurt |
| `markdown` | Markdown toevoegen | Een pagina met koppen, tekst en een lijst, met een plusteken erbij |
| `markdown-import` | Markdown inlezen | Dezelfde pagina die met een pijl in een bak zakt |
| `rekentaal-demo` | Open CalcSheet Studio-demo (Library) | Een rekenblad met invoervelden, een formule, een momentenlijn en een vinkje |

De naam van het bestand is het `templateId` van de tegel. Staat een tegel buiten de
catalogus, dan staat de naam in `TEGEL_BEELD` in `ModuleKiezer.tsx`.
