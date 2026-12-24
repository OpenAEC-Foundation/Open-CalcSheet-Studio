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
  - het vinkje *In de afdruk en het rapport*, en als dat aan staat *Met samenvatting en
    grafiek*;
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

### Samenvatting met grafiek

Met het tweede vinkje *Met samenvatting en grafiek* (`Varianten.samenvatting`) komt onder
de tabellen hoe het optimum gevonden is:

- per variant met een zoektocht een regel: de methode, het aantal berekeningen, bij het
  genetisch algoritme de generaties en de startwaarde, en wat gevonden is, met het doel
  en de UC;
- de grafiek **doel tegen de maatgevende UC**: elke doorgerekende combinatie als rondje,
  het blad en elke variant als vierkantje met zijn naam. Gevuld voldoet, open voldoet
  niet. De streeplijn is de grens van de UC; links ervan is licht getint. De ring is het
  optimum: de laagste waarde van het doel die voldoet. Een UC boven drie keer de grens
  staat op de rand;
- bij het genetisch algoritme de grafiek **beste doel per generatie**: per generatie het
  laagste doel dat tot dan voldoet, als trap.

Het doel is dat van de laatste zoekopdracht; zonder zoekopdracht de eerste uitkomst in de
tabel met een getal. Zonder doel is er geen samenvatting. De grafieken zijn inline SVG
zonder bibliotheek (`grafiek.ts`), zwart en grijs met één accent; de vorm zegt wat de
kleur zegt, zodat ze ook zwart-wit leesbaar zijn. De teksten volgen de taal van de app.
Ze komen uit de bewaarde zoektochten: op papier rekent er niets opnieuw. Elke figuur is
een eigen blok voor de verdeling over vellen.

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
| `lijst` | de varianten: `id`, `naam` (V1, V2, …), `waarden`, `gezocht` en `zoektocht` |
| `opPapier` | de tabel in de afdruk en het rapport |
| `samenvatting` | op papier ook de samenvatting met grafiek |
| `zoek` | de laatste optimalisatie, voor de dialoog: ook de methode en de instellingen van het genetisch algoritme |

De **zoektocht** van een variant is hoe optimaliseren op een doel hem vond: elke
doorgerekende combinatie met haar UC, doel en oordeel, de index van het optimum en bij het
genetisch algoritme het verloop per generatie en de startwaarde. Hoogstens
`MAX_BEREKENINGEN` combinaties. Typt iemand zelf een andere waarde in de variant, of haalt
hij een veld van de zoektocht uit de tabel, dan vervalt de zoektocht: hij hoort dan niet
meer bij de variant.

Een variant bewaart alleen zijn **eigen** waarden. Zijn invoer is die van het blad, met
daaroverheen de eigen waarden van de velden in `velden` (`variantInvoer`). Een lege
eigen waarde volgt het blad: verandert het blad, dan verandert de variant mee. Zo
blijven de uitgangspunten van alle varianten gelijk. Haal je een veld uit `velden`,
dan vervallen de eigen waarden ervan (`zetVelden`).

Varianten horen bij het blad, net als de invoer (zie [projectmodel.md](projectmodel.md)).
Ze gaan dus vanzelf mee bij dupliceren, opslaan, in het herstelbestand, bij ongedaan
maken en in een versie van het project. In het bestand staan ze als
`openaec::calcsheet::blad::varianten`, met de eigen waarden in paren zoals `openaec::calcsheet::blad::invoer`. De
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

De zoekopdracht bewaart het doel en het tweede veld (`zoek.doel`, `zoek.tweede`). Elke
doorgerekende combinatie komt in de zoektocht van de variant, voor de grafiek op papier.

### Met het genetisch algoritme

Bovenaan het venster staat de **methode**: *Rooster* is het zoeken hierboven, met één of
twee velden. *Genetisch algoritme* zoekt met veel velden tegelijk, zoals bij de vloer op
palen de paalafstanden, de vloerdikte, de wapening (diameters en h.o.h.) en de paalkop.
Elke combinatie doorrekenen gaat dan niet meer: vijf velden met tien waarden zijn 100 000
combinaties. Het algoritme (`rekenen/genetisch.ts`, `zoekGenetisch`) rekent er een deel
van door en zoekt de laagste waarde van het **doel**, zoals het totaal `K` van een
`@kosten`-blok, waarbij het blad voldoet. Een doel is hier verplicht.

- **Velden.** Elk veld uit de tabel staat in het venster met een vinkje. Een getal krijgt
  van–tot–stap (hoogstens 200 waarden), een keuzelijst een vinkje per keuze. Een veld dat
  niet meezoekt, houdt de waarde van de variant.
- **Instellingen.**
  - *Populatie*: zoveel combinaties per generatie (standaard 20);
  - *Generaties*: zoveel generaties na de beginpopulatie (15);
  - *Mutatie*: de kans dat een veld van een kind verandert (0,15). Een getal schuift een
    of twee stappen, een keuzelijst kiest een andere keuze;
  - *Kruising*: de kans dat een kind per veld de waarde van de ene of de andere ouder
    krijgt (0,8); anders is het een kopie van één ouder. Elke ouder is de beste van drie
    willekeurige combinaties uit de generatie;
  - *Elitisme*: zoveel beste combinaties gaan ongewijzigd door (2);
  - *Startwaarde*: de toevalsgenerator begint hiermee. Dezelfde startwaarde, dezelfde
    velden en hetzelfde blad geven dezelfde zoektocht, berekening voor berekening;
  - *Hoogstens berekeningen* per variant (200, hoogstens 1000);
  - de grens van de maatgevende UC en voor welke varianten.
- **Straf.** Een combinatie die niet voldoet, wint nooit van een die wel voldoet, hoe
  laag haar doel ook is (`vergelijk`). Onderling wint bij voldoen het laagste doel, en bij
  niet voldoen de kleinste UC: zo zoekt het algoritme in een generatie zonder voldoende
  combinatie naar de grens toe. Een blad dat niet doorrekent of een regel met een fout
  heeft, telt als het slechtst.
- **Niet dubbel.** Elke combinatie rekent hoogstens één keer: wat al gerekend is, komt uit
  de bewaarde uitkomsten en telt niet mee. Een kind dat er al is, muteert eerst harder.
  Is de hele zoekruimte gerekend, dan stopt het zoeken.
- **Voortgang en afbreken.** Het venster toont de zoekruimte en het hoogste aantal
  berekeningen vooraf, en tijdens het zoeken de generatie, het aantal berekeningen met een
  balk en het beste tot dan. *Afbreken* stopt vóór de volgende berekening; de beste
  combinatie tot dan komt in de variant.
- **Het resultaat.** De waarden van de beste combinatie komen als eigen waarden met het
  teken ⚙ in de variant, het doel komt als uitkomst in de tabel, en de zoektocht wordt
  bewaard voor de samenvatting op papier. Er staat een melding met het doel, de UC en het
  aantal berekeningen.

Bladen met `@fem`, `@kern` of `@toets` rekenen via Open FEM Studio. Elke combinatie gaat
daar door dezelfde rij als het rooster (`rekenEenmalig`): de worker rekent, de verzoeken
gaan naar FEM Studio, en na het antwoord rekent het blad opnieuw. Eén berekening kan dan
seconden duren; het venster zegt dat, en het aantal berekeningen is begrensd. Houd bij
zo'n blad de populatie en het aantal berekeningen klein, en de bereiken ruim van stap.

Een genetisch algoritme vindt niet gegarandeerd het optimum. Op het proefblad van
`check-varianten.mjs` (drie velden, 1482 combinaties) vindt het met 300 berekeningen het
optimum, en met tien startwaarden steeds een combinatie binnen 1 % ervan. Wil je zeker
zijn, zoek dan daarna met het rooster rond de gevonden waarden, of reken met een andere
startwaarde nog eens.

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

## Optimalisatie

Bovenaan de tab staat *Tabel* of *Optimalisatie*. De weergave Optimalisatie zoekt met de
invoer en de toetsen van het blad naar de beste combinatie, zonder het blad te wijzigen.

**Links staat het model**, in vier blokken die je in- en uitklapt:

- *Optimalisatiedoelen*: uitkomsten van het blad die een getal zijn, elk te minimaliseren
  of te maximaliseren. Het eerste is het hoofddoel: daarop zoeken de zoekblokken. De andere
  doelen tellen mee voor het Pareto-front. Heeft het blad kosten (`K`), dan staan die er
  al. Een uitkomst met CO₂ in de naam komt erbij als tweede doel.
  De bedrijfsvloer op palen biedt vier hoofddoelen met een klik: kosten, beton, wapening en
  CO₂. Is het hoofddoel niet de kosten, dan wint bij gelijke uitkomst het goedkoopste ontwerp.
- *Ontwerpvariabelen*: invoervelden van het blad. Een getal heeft van, tot en stap; een
  keuzelijst een rij keuzes die je aan- en uitzet. Een getal kan ook een vaste lijst hebben
  (`variabele ø_o binnen keuzes 8 | 10 | 12`): de wapening kies je zo uit standaarddiameters en
  vaste afstanden, met een klik per maat of slepend over een reeks. Het aantal combinaties
  staat erboven.
- *Randvoorwaarden*: de grens voor de maatgevende UC van het blad, en per deel-UC (of een
  andere uitkomst) een grens die je aan- of uitzet. Elke `UC_…` van het blad staat er al.
- *Zoekstrategieën*: elke strategie is een rij zoekblokken: elk met zijn
  eigen instellingen (`rekenen/optimalisatie.ts` en `rekenen/zoekmethoden.ts`):
  - *In twee lagen*: eerst de hoofdmaten, en bij elk daarvan de lichtste wapening.
  - *Convex optimaliseren*: benadert het doel en elke toets rond het beste ontwerp met een
    machtsfunctie, bepaalt het optimum op de grens van wat voldoet en rekent de waarden
    eromheen na. Een keuzelijst, zoals een profiel,
    loopt hij na als de maten niet verder komen.
  - *Genetisch algoritme*: combineert de beste ontwerpen tot nieuwe.
  - *Simulated annealing*: neemt in het begin ook slechtere stappen, later bijna niet meer.
  - *Gradient descent*: stapt in de richting van de sterkste daling van het doel.
  - *Patroonzoeken*: vanaf de beste tot nu één stap per variabele, tot er niets beters is.
  - *Exacte controle*: rekent alle combinaties rond het beste ontwerp door, één waarde lager
    en hoger per variabele. Is er geen betere, dan is dat bewezen voor die omgeving, niet voor
    de hele zoekruimte.
  - *Alles doorrekenen* (brute force): elke combinatie, tot 2000. Alleen dan is het optimum bewezen.
  - *Verkennen*: willekeurige combinaties.

  Elke combinatie rekent het blad echt door; een benadering kiest alleen waar er gekeken wordt.
  Elk blok gaat verder vanaf de beste combinatie tot dan. *Automatisch* kiest zelf: tot 1000 combinaties
  alles doorrekenen, anders verkennen, genetisch zoeken en verfijnen.

*Visueel* en *Code* bewerken hetzelfde model. De code is één regel per onderdeel, in de
taal van de app; bewaard wordt het model bij het blad in de Nederlandse vorm:

```
doel min K
doel min CO2
variabele hoh van 300 tot 600 stap 50
variabele sterkteklasse keuzes 1 | 2 | 3
voorwaarde UC_doorbuiging <= 1
voorwaarde UC_trilling <= 1 uit
grens 1
strategie "Snel" automatisch
strategie "Alles"
  rooster
```

In het Engels: `objective`, `variable … from … to … step`, `choices`, `constraint`, `off`,
`limit`, `strategy`, `automatic`, `grid`, `explore`, `genetic`, `pattern`,
`layered`, `convex`, `anneal`, `gradient`, `exact`. Een regel die
niet klopt, staat met zijn nummer onder de tekst en telt niet mee.

**Rechts staat de uitkomst**: het hoofddoel en de eerste variabelen als kerncijfers, het
beeld van het blad met die invoer (het parametrische beeld van een module, anders de eerste
tekening uit de uitwerking) en elke UC als balk. Daaronder:

- *Ontwerpvarianten*: vastgezette combinaties naast elkaar, met het verschil ten opzichte
  van de eerste en de beste waarde per doel in groen. *Vergelijk uitersten* zet de beste
  per doel erbij.
- *Zoekverloop*: per strategie de zoekblokken, hoeveel combinaties elk vroeg en hoeveel
  nieuw waren, en het beste doel na elke berekening.
- *Zoekruimte*: twee variabelen tegen elkaar, de andere vast; geldig in de kleur van het
  hoofddoel, ongeldig gearceerd, niet doorgerekend leeg.
- *Pareto-front*: bij twee doelen elke geldige combinatie, met het front als lijn.

Een klik op een cel, een punt of een kolom kiest die combinatie. *Als variant* zet hem in
de tabel; *Overnemen in blad* zet de invoer van het blad, na bevestiging, en is ongedaan
te maken.

**Wat geldig is.** Elke combinatie rekent het blad echt door, langs dezelfde rij als de
tabel. Een combinatie telt alleen als het blad zelf voldoet, zonder fout, elke actieve
randvoorwaarde een getal binnen de grens heeft en het hoofddoel een getal is. Een toets
die ontbreekt of niet rekent, telt dus nooit als voldoet. Een combinatie die al gerekend
is, rekent niet opnieuw, ook niet in een andere strategie. *Optimum, alles doorgerekend*
staat er alleen als een strategie elke combinatie heeft doorgerekend; anders is het de
beste combinatie die gevonden is.

Hangen er bladen onder het blad (`store/bladBoom.ts`), dan rekenen die in elke variant en elke
combinatie mee (`groepVan` in `rekenen/varianten.ts`). Hun uitkomsten staan erbij als
`ref.naam`; op het scherm staat de naam van het blad ervoor. De UC van de variant is de hoogste
van de groep, en hij voldoet alleen als elk onderdeel voldoet. Een onderdeel dat vervalt, telt
niet mee. De ontwerpvariabelen zijn invoervelden van het bovenste blad.

### Gelaagd zoeken

Een nieuw rekenmodel kost tijd, een andere wapening niet. Een variabele met `binnen` (de
wapening) vraagt geen nieuw model; de andere zijn de buitenste. Het blok `gelaagd` spreidt
eerst over de buitenste variabelen, volgt dan vanuit de beste de richting die helpt (één maat
tegelijk, daarna twee) en zoekt bij elk ontwerp de lichtste wapening die voldoet:

```
variabele h van 250 tot 350 stap 25
variabele L_y gelijk L_x
variabele s_o binnen van 100 tot 200 stap 25
strategie "Gelaagd"
  gelaagd buiten 40 binnen 24 zaad 1
```

`gelijk` koppelt een variabele aan een andere: hij krijgt dezelfde waarde en telt niet mee in
het aantal combinaties.

Een blad kan ondergrenzen geven vóór het rekenmodel, in namen op `_ogr`: `K_ogr` is nooit
groter dan `K`, `K_buiten_ogr` ook niet bij een andere wapening, en met `UC_max_ogr` boven de
grens voldoet het blad zeker niet. Een combinatie die daarop afvalt, rekent niet door. Het is
geen bewijs van het optimum: dat geeft alleen het blok `rooster`.

Het *zoekverloop* toont dit live. *Elke keuze apart zoeken* zoekt per waarde van een
variabele, zoals elk paaltype, zodat de ontwerpen eerlijk naast elkaar staan.

**Narekenen.** Het zoeken gebruikt het lineaire model. Heeft een module een zwaardere controle
(`controleVan` in `modelHulp.ts`; bij de bedrijfsvloer op palen de fysisch niet-lineaire), dan
rekent *Optimaliseren* daarna de ontwerpen die voldoen ermee na, het goedkoopste eerst, tot er
een voldoet, met een grens van vijftien. Tot vier ontwerpen rekenen tegelijk (`MAX_ZWAAR`), elk in
een eigen proces van Open FEM Studio: in één proces lopen ze elkaar in de weg, en alleen zo is
de controle af te breken. Elk vraagt tot ruim 1 GB geheugen; is dat er niet, dan wacht een
volgende. Dezelfde wachtrij (`zwareRij.ts`) geldt voor de niet-lineaire berekening van een blad en
van zijn varianten: die krijgen hoogstens de helft van de plekken, en het narekenen gaat voor. Een
ontwerp dat zakt rekent langer dan een dat voldoet, dus de volgende wachten daar niet op.
Ontwerpen die het zoeken oversloeg omdat ze duurder waren dan de beste van dat moment, doen op
volgorde van prijs weer mee: die rekenen eerst alsnog met het lineaire model (hoogstens zestig).
Het goedkoopste dat voldoet wordt de uitslag. Haalt het goedkoopste de controle niet, dan staat dat erbij en blijft het te kiezen. Geeft de controle geen uitkomst, dan
telt dat niet als voldoen. Het resultaat is het goedkoopste *gevonden* ontwerp dat beide haalt:
er wordt niet opnieuw gezocht met de zwaardere controle. *Overnemen in blad* zet de controle in
het blad mee aan. *Niet-lineair narekenen* doet hetzelfde voor één gekozen ontwerp. Staat de
controle in het blad al aan, bijvoorbeeld na het overnemen, dan zoekt *Optimaliseren* toch met het
lineaire model en rekent het daarna na. Alleen als de controle zelf een variabele van het model is,
rekent het zoeken haar bij elke stap en vervalt het narekenen.

De rekenkern van de optimalisatie staat in `packages/desktop/src/rekenen/optimalisatie.ts`,
zonder React; de tab in `components/calc/varianten/optimalisatie/`.

## Controleren

```
node scripts/check-varianten.mjs
```

Het model, opslaan en openen, doorrekenen met een handberekening, optimaliseren, het
genetisch algoritme op een blad met een bekende oplossing (het optimum, herhaalbaar,
niets dubbel, niet voldoen wint nooit), het bewaren van de antwoorden van FEM Studio en
de samenvatting op papier: een welgevormde SVG met de varianten en het optimum.

```
node scripts/check-optimalisatie.mjs
```

De optimalisatie: de tekstvorm heen en terug (ook in het Engels), de zoekruimte, het
rooster op een blad met een bekend optimum (gevonden en bewezen), randvoorwaarden (een
toets zonder getal is nooit geldig), de automatische strategie en het genetisch blok
binnen 1 % van het optimum zonder iets dubbel te rekenen, het Pareto-front en afbreken.
