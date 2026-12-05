# Varianten

Een blad met andere invoer naast het blad zelf, in één keer doorgerekend: dezelfde
ligger in C24 en C30, of bij vijf overspanningen met per overspanning de kleinste
hoogte die voldoet. Varianten werken bij elk rekenblad en elke module, omdat ze alleen
gebruiken wat elk blad heeft: invoervelden (`?` en `@select`), de uitkomst en de
getallen. Een module hoeft er niets voor te doen. Het ontwerp staat in
[superpowers/specs/2026-11-11-varianten-design.md](superpowers/specs/2026-11-11-varianten-design.md).

## De tab

Een rekenblad, een module of een canvas heeft naast de weergaven en het afdrukvoorbeeld de
tab **Varianten** (`components/calc/varianten/`).

- **Velden kiezen.** De eerste keer vraagt de tab welke invoer varieert. Alle invoervelden
  van het blad staan onder hun koppen, met hun label en waarde (`velden.ts`). Een veld dat
  in meer takken staat met een ander label, toont die labels allemaal.
- **De tabel.** De kolommen zijn het blad en de varianten, de rijen de gekozen velden en de
  uitkomsten. Een lege cel volgt het blad en toont diens waarde grijs.
  - Typen gaat zoals in een invoerveld van het blad: met een eenheid, een komma of een
    verwijzing `#2.R_paal`. Een eenheid die niet past, krijgt een rode rand en wordt niet
    opgeslagen.
  - Een blok uit een werkmap plakken vult vanaf de gekozen cel; er komen varianten bij als
    het blok verder loopt.
  - Enter en de pijltjes gaan naar de volgende rij.
- **Knoppen.**
  - *＋ Variant* en *Kopie*;
  - *Plakken uit werkmap*;
  - *Reeks…*: van–tot–stap, hoogstens 50; zijn de varianten nog leeg, dan komt de reeks in
    hun plaats;
  - *Optimaliseren…*;
  - *＋ Invoerveld* en *＋ Uitkomst*;
  - het vinkje *In de afdruk en het rapport*;
  - *Alle varianten weghalen*.
- **Het menu van een variant:**
  - *Uitwerking bekijken*, alleen lezen, met het parametrische beeld;
  - *Overnemen in het blad*: één stap ongedaan maken;
  - *Als nieuw blad toevoegen*: een kopie direct na het blad, met een eigen kenmerk en zonder
    varianten;
  - *Kopiëren*, *Hernoemen* en *Verwijderen*.

De tab rekent in een eigen worker (`rekenen/variantWorker.ts`). De wachtrij en de bewaarde
uitkomsten staan in `rekenen/variantRekenen.ts`: alleen een kolom die veranderde, rekent
opnieuw. Wat de tabel niet meer vraagt, vervalt. Tot een nieuwe uitkomst er is, blijft de
vorige staan. De worker heeft geen eigen cache voor de antwoorden van FEM Studio: die komen
mee in de opties.

## Op papier

Met het vinkje komt onder de uitwerking van het blad de tabel **Varianten**
(`VariantenAfdruk.tsx`), in de losse afdruk en in het rapport. De tabel is beknopt
(`papierTabellen`):

- de velden waarin minstens één variant verschilt van het blad, waarbij 3,0 hetzelfde is
  als 3;
- de gekozen uitkomsten;
- de maatgevende UC en het oordeel.

De losse UC's staan alleen op het scherm. Elke tabel begint met de kolom Blad en heeft
hoogstens acht varianten; meer varianten krijgen een tweede tabel eronder. Elke tabel is
een eigen blok voor de verdeling over vellen: `print-varianten` is een wikkel in
`paginering.ts`.

De afdruk rekent de varianten direct uit, met de vastgelegde antwoorden van FEM Studio.
Op papier wordt niets gevraagd. Vóór het afdrukken toetst `werkToetsingenBij` ook de
`@toets`-blokken van de varianten van een blad waarbij het vinkje aan staat.
`scripts/check-rapport-pdf.mjs` zoekt in een echte PDF de naam van een variant op de pagina
van zijn blad.

## Het model

`Exemplaar.varianten` (`packages/desktop/src/store/varianten.ts`):

| veld | wat |
|---|---|
| `velden` | de invoervelden die variëren, in de volgorde van de tabel |
| `uitkomsten` | extra uitkomsten in de tabel, namen uit de uitwerking (`w_fin`) |
| `lijst` | de varianten: `id`, `naam` (V1, V2, …), `waarden` en `gezocht` |
| `opPapier` | de tabel in de afdruk en het rapport |
| `zoek` | de laatste optimalisatie, voor de dialoog |

Een variant bewaart alleen zijn **eigen** waarden. Zijn invoer is die van het blad, met
daaroverheen de eigen waarden van de velden in `velden` (`variantInvoer`). Een lege
eigen waarde volgt het blad: verandert het blad, dan verandert de variant mee. Zo
blijven de uitgangspunten van alle varianten gelijk. Haal je een veld uit `velden`,
dan vervallen de eigen waarden ervan (`zetVelden`).

Varianten horen bij het blad, net als de invoer (zie [projectmodel.md](projectmodel.md)).
Ze gaan dus vanzelf mee bij dupliceren, opslaan, in het herstelbestand, bij ongedaan
maken en in een versie van het project. In het bestand staan ze als
`ocss::blad::varianten`, met de eigen waarden in paren zoals `ocss::blad::invoer`. De
uitkomsten staan er niet in: de app rekent ze bij het openen opnieuw uit.

## Rekenen

`rekenVariant` (`packages/desktop/src/rekenen/varianten.ts`) rekent een variant langs
dezelfde route als het blad op papier en in de API: dezelfde includes, de
projectgegevens als scope, en eerst de bladen waarnaar verwezen wordt. Er komt geen
html uit. Wel deze uitkomsten:

- de maatgevende UC en het oordeel;
- de getallen en hun getoonde tekst met eenheid;
- welke invoervelden meedoen: niet in een tak van `#if` die niet gekozen is;
- de verzoeken en hashes van `@toets`-blokken;
- de eerste regel met een fout.

- **Verwijzingen.** `#2.R_paal` in een variant werkt. Andersom niet: een ander blad dat
  naar dit blad verwijst, rekent altijd met het blad zelf, nooit met een variant.
- **`@toets`.** Elke variant kan een eigen verzoek aan FEM Studio hebben, met een eigen
  hash. De antwoorden worden bij het blad vastgelegd, net als die van het blad zelf.
  Bij het opslaan blijven ook de antwoorden staan die de varianten gebruiken
  (`variantToetsHashes`, `gebruikteToetsingen`). Een opgeleverd blad toont zijn
  varianten dus ook zonder FEM Studio.

## Optimaliseren

Optimaliseren zoekt per variant de kleinste waarde van één veld waarmee het blad
voldoet (`kandidaten`, `zoekKleinste`). Het loopt de waarden op van klein naar groot en
stopt bij de eerste die voldoet. Bij een getal is dat van–tot–stap, bij een keuzelijst
de keuzes in de volgorde van het blad. Een waarde voldoet als:

- het blad zelf *voldoet* zegt;
- het blad niet *niet getoetst* is;
- de maatgevende UC hoogstens de grens is. Geeft het blad geen UC, dan alleen bij een
  grens van 1 of hoger (`voldoetAan`).

Elke gekozen waarde is dus echt doorgerekend. Voldoet er geen, dan verandert er niets.

### Op een doel

Met een **doel** zoekt optimaliseren niet de kleinste waarde, maar de waarde waarmee het
blad voldoet en een uitkomst het laagst is: de kosten van een `@kosten`-blok, een gewicht,
een hoeveelheid (`zoekLaagste`). Het doel is een uitkomst van het blad die een getal is.

- Elke waarde in het bereik wordt doorgerekend: de goedkoopste hoeft niet de kleinste te
  zijn. Een dunnere vloer vraagt minder beton en meer wapening.
- Een **tweede veld** mag meezoeken, zoals de vloerdikte en de paalafstand samen. Dan
  wordt elke combinatie doorgerekend (`rooster`), hoogstens 400 per variant.
- Bij een gelijk doel wint de eerste combinatie, dus de kleinste waarden.
- Het doel komt als uitkomst in de tabel te staan, als het er nog niet stond.
- Voldoet er geen combinatie, of heeft het doel daar geen getal, dan verandert de
  variant niet en staat er een melding.

De zoekopdracht bewaart het doel en het tweede veld (`zoek.doel`, `zoek.tweede`).

De tweepaalspoer, de poer op drie of vier palen, de vloer op palen en de balklaag hebben
een begroting met het totaal `K`: kies die als doel om de goedkoopste afmeting te vinden die
voldoet. De vloer op palen rekent met Open FEM Studio: elke combinatie vraagt daar een
berekening.

Bij de balklaag staat `K` per m² vloer, zodat een andere h.o.h. eerlijk te vergelijken is.
Zoek met het profiel en de h.o.h. samen: een grotere h.o.h. vraagt minder balken per m²,
maar eerder een hoger profiel. In het voorbeeld van `scripts/check-kosten-onderdelen.mjs`
(dagmaat 5000 mm, 1,0 en 1,75 kN/m², beschot 18 mm, C24, zonder trillingstoets, de
beginprijzen van het blad) voldoet 71×221 pas op h.o.h. 400 (62,87 €/m²), en is 71×271
op h.o.h. 700 de goedkoopste die voldoet (47,18 €/m²).

### Voorbeeld: de paalafstand van de vloer op palen

Bij de vloer op palen is de paalafstand een echte afweging. Een groter raster vraagt
minder palen per m², maar elke paal draagt meer en krijgt een zwaardere schacht, en de
vloer zelf moet meer overspannen. De begroting van de module volgt dat: de paalprijs hangt
af van de paalbelasting en de paallengte.

Met de beginwaarden van de module (vloer 250 mm, 20 kN/m², paal 18 m, vierkant raster):

| raster | UC | voldoet | paal | schacht | palen | wapening | totaal |
|---|---|---|---|---|---|---|---|
| 2,7 m | 0,74 | ja | 308 kN | 220 | 89,58 | 46,35 | 188,18 €/m² |
| 3,0 m | 0,89 | ja | 384 kN | 220 | 72,56 | 45,36 | 170,17 €/m² |
| 3,3 m | 1,07 | nee | 471 kN | 220 | 59,97 | 44,54 | 156,76 €/m² |
| 3,6 m | 1,29 | nee | 568 kN | 250 | 57,33 | 43,87 | 153,45 €/m² |
| 4,2 m | 1,80 | nee | 791 kN | 290 | 50,29 | 42,80 | 145,34 €/m² |
| 4,8 m | 2,40 | nee | 1052 kN | 320 | 43,97 | 42,22 | 138,44 €/m² |

Palen is de paal geleverd plus heien en koppensnellen. Optimaliseren kiest 3,0 m: de
goedkoopste afstand waarbij het blad voldoet. Groter is goedkoper maar voldoet niet; bij
4,2 m is te zien dat een groter raster niet altijd goedkoper is, omdat de paal daar een
schacht zwaarder wordt. Met de vloerdikte als tweede veld weegt de zoeker ook af of een
dikkere vloer op een groter raster het wint van een dunne vloer op een klein raster.

De proef die deze tabel maakt, met de echte server van Open FEM Studio:

```
node scripts/proef-vloer-optimaliseren.mjs [--snel]
```

Ze rekent elke combinatie door zoals Optimaliseren dat doet, toont de posten naast elkaar
en controleert dat de zoeker dezelfde combinatie kiest als de tabel. Het is geen controle
voor CI: zonder Open FEM Studio stopt ze.

## Controleren

```
node scripts/check-varianten.mjs
```

Het model, opslaan en openen, doorrekenen met een handberekening, optimaliseren en het
bewaren van de antwoorden van FEM Studio.
