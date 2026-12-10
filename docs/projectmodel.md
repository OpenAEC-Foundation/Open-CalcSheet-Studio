# Het projectmodel

Een project is een lijst rekenbladen die naast elkaar bestaan, met één laag
gedeelde projectgegevens erboven. Dit document legt vast hoe die scheiding
loopt en waarom hij zo strikt is.

## De kern in één regel

**Projectgegevens zijn gedeeld en expliciet. Al het andere hoort bij het blad
waar het staat.**

## Exemplaren

Een module uit de catalogus (`components/calc/projectTree.ts`) kan zo vaak in
een project voorkomen als je wilt. Elke invoeging maakt een **exemplaar**
(`store/projectStore.ts`):

```ts
interface Exemplaar {
  id: string;
  ref?: string;                        // kenmerk voor #ref.naam uit een ander blad
  naam: string;                        // "Balklaag 1", te hernoemen
  templateId: string;                  // herkomst, alleen ter informatie
  source: string;                      // eigen kopie van de rekentekst
  waarden: Record<string, string>;     // eigen invoer
  elementen?: ElementRef[];            // elementen in een bronmodel; leeg = losstaand
  aanzichten?: string[];               // aanzichten op het model die het blad op papier toont
}
```

Twee dingen zijn hier bewust zo:

**Eigen kopie van de tekst.** Een exemplaar volgt zijn sjabloon niet. Verbeter
je het sjabloon, dan verandert een berekening die je vorig jaar hebt
opgeleverd níét — een opgeleverd stuk moet over vijf jaar hetzelfde uitrekenen.
En je mag de tekst van dít exemplaar aanpassen (een extra toetsing, een
aangepaste aanname) zonder de andere exemplaren te raken.

**Eigen waardenmap.** `N_Ed` in de kolom en `N_Ed` in de wand zijn verschillende
vakjes. Dat lijkt vanzelfsprekend, maar was het niet: tot 25-08-2026 was er één
platte waardenmap voor de hele app, waarin de variabelenaam de enige sleutel
was. Negentien namen werden gedeeld tussen bladen, en het blad dat als eerste
opende bepaalde de waarde voor alle volgende. In de praktijk betekende dat
bijvoorbeeld dat je na het openen van *Dragende metselwerkwand* in *Oplegging
op metselwerk* een unity check van 3,95 kreeg in plaats van 12,66 — een factor
3,2, de onveilige kant op, zonder enig teken in de UI. Die hele klasse fouten is
met de per-exemplaar-opslag onmogelijk geworden.

## Projectgegevens

De velden staan in `store/projectGegevens.ts` en worden ingevuld in het
formulier *Projectgegevens* (`components/calc/ProjectGegevensPanel.tsx`):

| veld | variabele | wat het is |
|---|---|---|
| Projectnummer, -naam, opdrachtgever, constructeur, locatie, onderdeel | `project_nummer`, `project_naam`, `opdrachtgever`, `constructeur`, `locatie`, `onderdeel` | de kop van de berekening |
| Gevolgklasse | `CC` (1/2/3) | plus de afgeleide `K_FI` (0,90 / 1,00 / 1,10) |
| Betrouwbaarheidsklasse | `RC` | |
| Ontwerplevensduur | `DesignLife` | in jaren |
| Windgebied | `windgebied` | volgt uit de gemeente (Tabel NB.1) |
| Terreincategorie | `terreincategorie` | volgt uit de omgeving (Tabel NB.3-4.1) |
| Land of regio | `land` | code uit `rapport/normen/landen.ts`; geen variabele voor de bladen |
| Generatie Eurocodes | `eurocode_generatie` | 1 of 2 |

Deze waarden gaan als **`initialScope`** de evaluator in, vóór de eerste regel
van het blad draait (`packages/core/src/evaluator.ts`). Een blad gebruikt ze
gewoon als variabele:

```text
γ_G = 1.2*K_FI
#if CC ≡ 1
```

Er is dus geen `@select gevolgklasse` meer in de bladen, en geen invoerveld in
de designers. Een blad mág de naam overschrijven met een eigen toekenning — de
normbladen EN 1990 en EN 1997 doen dat, omdat ze de tabel juist uitwerken —
maar het mag er geen tweede *invoerveld* voor neerzetten.

### Wat hoort er níét in

Alles wat per constructiedeel verschilt: belastingen, afmetingen, profielen,
materiaalklassen. Beton C30/37 in de fundering en C45/55 in de kern is een
normaal geval, dus de betonklasse hoort bij het blad.

Grensgeval: de **referentiehoogte** voor wind. Windgebied en terreincategorie
zijn eigenschappen van de locatie en staan dus op projectniveau; z_e hoort bij
het constructiedeel (een gording op 9 m, een gevelkolom op 4 m) en staat dus in
het blad. Zie `docs/backlog.md` voor wat daar nog aan open staat.

### Land en normen

`land` bepaalt welke normen gelden. De lijst staat in `rapport/normen/landen.ts`: alleen
gegevens, per land per onderwerp de norm, de uitgever, de editie en de officiële bron, en
welke grootheid de locatie levert. Een bestaand project kent het veld niet en is daarmee
Nederlands; een nieuw project krijgt de regio van het systeem (`landVoorLocale`), of als die
niet in de lijst staat de Eurocode zonder nationale bijlage. Niets wordt opgehaald bij een
externe dienst: het scherm geeft alleen een link.

De grens loopt bij `nlTabellen` (`normkeuzeVan` in `rapport/normen/keuze.ts`): alleen Nederland
met de eerste generatie rekent met de tabellen uit `rapport/normwaarden.ts` en toont de
windkaart. Daarbuiten komt daar geen getal uit, ook niet als standaardwaarde. De invoer staat
in het rapport, per land apart (`Rapport.lokaal`), zodat een waarde niet stil meegaat naar een
ander land; een Nederlands rapport heeft dat veld niet en verandert dus niet.

Een rapporttemplate kan het land vastleggen (`Template.land`). Toepassen en een nieuw rapport
zetten dat land in de projectgegevens (`pasTemplateToeOpProject`, `metLandUit`), en een bewaard
template neemt het huidige land mee. Een template zonder land verandert het land van het project
niet.

`windgebied` en `terreincategorie` blijven in de gegevens staan, maar staan alleen op het
formulier als de Nederlandse tabellen gelden. De rekenbladen rusten op de Eurocodes met de
Nederlandse bijlage en veranderen niet mee: `bladNormUit` leest uit de rekentekst op welke norm
een blad rust, en `normAfwijking` zegt of dat afwijkt van het land. Dat staat dan op het scherm
en op papier; bij een ander stelsel dan de Eurocode staat er "niet getoetst" in plaats van een
oordeel.

## De grens wordt bewaakt

`scripts/check-projectvariabelen.mjs` (onderdeel van `npm run check`) faalt
zodra een rekenblad of designer zélf een invoerveld neerzet met de naam van een
projectvariabele. Zonder die controle sluipt de oude dubbeling er bij de
volgende module zo weer in.

## Het bestand

Eén project is één `.ifccalculation`-bestand (`store/projectBestand.ts`). Het is
zuiver IFCX: alleen `header`, `imports`, `schemas` en `data`, en alles staat als
attribuut op een knoop. Dezelfde inhoud met de extensie `.ifcx` is hetzelfde
bestand. De opbouw staat in [ifc-export.md](ifc-export.md).

| wat | waar in het bestand | |
|---|---|---|
| Identiteit van het project (UUID) | het pad van het project, ook in `header.id` | bron |
| Projectnaam | `bsi::ifc::prop::Name` op het project | bron |
| Projectgegevens (ook de normen met editie en NB), verborgen onderdelen, de gekoppelde modellen en de aanzichten erop | `ocss::project` | bron |
| Constructierapport | `ocss::rapport` | bron |
| Naam van een blad | `bsi::ifc::prop::Name` op het blad | bron |
| Id, volgorde, `templateId`, `bronVersie`, `ref` | `ocss::blad` | bron |
| Rekentekst | `ocss::blad::rekentekst` | bron |
| Invoer | `ocss::blad::invoer` | bron |
| Elementen uit een bronmodel | `ocss::blad::elementen` | bron |
| Aanzichten op het model die het blad op papier toont (ids) | `ocss::blad::aanzichten` | bron |
| PDF | `ocss::blad::pdf` | bron |
| Werkmap | `ocss::blad::xlsx` | bron |
| Markdown-tekst, met de afbeeldingen die naast het bestand stonden | `ocss::blad::markdown` | bron |
| Eisenlijst: per eis de code, de tekst, de bron, het rekenblad en de uitkomst die hem aantonen, en de grens | `ocss::blad::eisen` | bron |
| Antwoorden van Open FEM Studio op `@toets`-blokken, met verzoek, datum en herkomst | `ocss::blad::toetsing` | bron |
| Beelden van het blad op naam: PNG, JPEG of SVG als data-URL met base64, titel, bron (`fem-studio`, `api` of `gebruiker`), sleutel, datum en de versie van FEM Studio ([rekentaal.md](rekentaal.md#de-beelden-van-een-blad-beeld)) | `ocss::blad::beelden` | bron |
| Varianten: andere invoer naast die van het blad ([varianten.md](varianten.md)) | `ocss::blad::varianten` | bron |
| Toetsregistratie (vier ogen): controleur, datum, uitkomst, opmerkingen, vrijgave met sha256 | `ocss::blad::controle` | bron |
| Bestanden op schijf die het blad met `#include` invoegt: sleutel, pad en een kopie van de laatst gelezen tekst ([rekentaal.md](rekentaal.md#include-van-een-bestand-op-schijf)) | `ocss::blad::includes` | bron |
| Uitkomsten, oordeel, unity checks | `ocss::blad::uitkomst` | afgeleid |
| Tekeningen en 3D-beelden | `ocss::figuur` op een kind van het blad | afgeleid |
| Elementen in de ruimtelijke boom | `ocss::element` | afgeleid |

Wat afgeleid is, rekent de app bij het openen opnieuw uit de tekst en de invoer;
het staat er voor andere lezers. Opslaan, openen en opslaan geeft dezelfde inhoud,
afgezien van het tijdstempel.

De formaatversie (`PROJECT_FORMAAT_VERSIE`, nu 2) staat in `header.dataVersion`.
Oudere vormen blijven openen en worden bij opnieuw opslaan versie 2: een bestand
met `project` als eigen veld, een los blad, of een `.cpd`. Een bestand zonder
`project` wordt geopend als een project met één exemplaar, zodat er nooit werk
verloren gaat. Het eerste opslaan over een oud bestand laat in de app een kopie
`<naam>.v1.bak` achter.

## Meerdere rapporten

Een project heeft één of meer rapporten (`store/rapporten.ts`). Elk rapport heeft zijn eigen
titel, kenmerk, revisies, teksten, uitgangspunten, belastingen en bladen. De
projectgegevens zijn van het project en gelden voor alle rapporten.

Eén rapport staat open. `rapport`, `exemplaren` en `activeId` in de store zijn die van het
open rapport. Alles wat met een rapport werkt (de werkruimte, de afdruk, de inhoudsopgave,
de nummering, de export, MCP) werkt daardoor met het open rapport en hoeft van de andere
niets te weten. De andere staan in `rapporten`, op de volgorde van de projectbrowser. Het
open rapport heeft daar ook een regel, maar alleen voor zijn plek: lees de lijst met
`rapportenVan`.

| handeling | in de store | geschiedenis |
|---|---|---|
| Rapport toevoegen | `voegRapportToe(titel)`: leeg, staat meteen open | één stap |
| Ander rapport openen | `kiesRapport(id, bladId?)` | geen stap, geen wijziging van het project |
| Titel wijzigen | `hernoemRapport(id, titel)`, ook van een rapport dat niet open staat | één stap |
| Rapport verwijderen | `verwijderRapport(id)`, met zijn bladen; het laatste blijft | één stap |

Ongedaan maken gaat over een wissel heen: de stap gaat terug in het rapport waar hij gezet
is, en dat rapport staat daarna open.

In de projectbrowser staan de bladen van een project met één rapport direct onder het
project. Vanaf het tweede rapport staan de rapporten onder elkaar, met de bladen onder het
open rapport; een klik op een ander rapport opent het, een klik op het open rapport klapt
zijn bladen in of uit.

In het bestand staat het open rapport zoals altijd: het rapport en zijn bladen als knopen,
met hun uitkomsten. De andere staan in `ocss::project` onder `rapporten`: `actief` (het id
van het open rapport) en `lijst`, op volgorde, met per rapport zijn `rapport` en zijn
`bladen`. Die hebben geen uitkomsten in het bestand; de app rekent ze bij het openen. Een
project met één rapport schrijft de lijst niet, en zijn bestand is hetzelfde als voorheen.

### Verwijzen naar een ander rapport

Een blad neemt een waarde uit een blad in een ander rapport met het id van dat rapport voor
het kenmerk van het blad: `#r2_1.R_paal` is `R_paal` uit blad 1 van rapport r2. Het id staat
in de projectbrowser achter de titel van het rapport. Het werkt in een formule en in een
invoerveld, ook voor een cel uit een spreadsheet-blad (`#r2_3.Blad1!B4`).

Het blad uit het andere rapport rekent zoals in zijn eigen rapport: met de belastingen uit
hoofdstuk 5 en de `#global` van dat rapport, en zijn eigen verwijzingen (`#1.x`) blijven
naar zijn eigen rapport wijzen. Een kenmerk dat in het eigen rapport bestaat, gaat voor. Een
kring over rapporten heen rekent niet rond, net als binnen één rapport.

De store zet de bladen van alle rapporten klaar voor `rekenen/verwijzingen.ts`
(`zetRapportBladen`); bij één rapport is die lijst leeg. Het venster met het 3D-projectmodel
en de rekendienst kennen de andere rapporten niet: een verwijzing naar een ander rapport
geeft daar geen waarde.

Wat nog niet kan:

- Een blad verhuist niet van het ene rapport naar het andere.
- Een andere lezer van het bestand, en een versie van de app van vóór de rapporten, ziet
  alleen het open rapport.
- Een ander land of een ander template past alleen het open rapport aan.
- MCP en de REST-API werken met het open rapport; er is nog geen tool om van rapport te
  wisselen. De rekendienst bewaart de andere rapporten ongewijzigd.

## 3D-modellen van het project

Een project kan één of meer IFC-modellen hebben (`store/modellen.ts`): een `.ifc` of een
`.ifcx`. Een model is van het project en geldt voor alle rapporten. Het staat in de
projectbrowser onder **Model**; dat scherm toont de modellen in de standaard 3D-weergave
van de OpenAEC Blueprint, met de kubus rechtsboven voor het aanzicht.

Een model wordt gekoppeld, niet ingesloten. Het project bewaart:

- waar het bestand staat: absoluut, en relatief tot het projectbestand, zodat een
  verplaatste projectmap met het model erin blijft werken;
- wanneer het laatst gelezen is, en de hash van die lezing;
- of het model in beeld staat;
- de peilen (de bouwlagen met hun hoogte) en het stramien uit het model, in meters.

De geometrie staat niet in het project. De app leest haar uit het bestand als het scherm
Model opent, eerst op de plek naast het project en dan op het absolute pad, en opnieuw als
het bestand gewijzigd is (bekeken bij focus van het venster). Staat het bestand er niet,
dan zegt het scherm dat en kun je het opnieuw aanwijzen. In de browser is er geen
bestandstoegang: daar kies je het bestand na het openen van het project opnieuw.

Rechts in het scherm staat een paneel in secties. Daarin staat wat er aan en uit kan:

| wat | bewaard |
|---|---|
| een model | in het project (`zichtbaar`), één stap ongedaan maken |
| het stramien en de peilen | alleen zolang de app open is |
| een bouwlaag, een categorie (liggers, kolommen, …) | alleen zolang de app open is |
| de doorsnededoos | alleen zolang de app open is; in een bewaard aanzicht in het project |

Een klik op een element selecteert het: het kleurt in de accentkleur en de sectie
Eigenschappen toont de naam, de categorie, de bouwlaag, het model en de GlobalId. Een klik
naast het model of Escape heft de selectie op. Een categorie is de IFC-klasse met een
leesbare naam; varianten van dezelfde soort vallen samen (`categorie` in
`components/model/ModelPaneel.tsx`).

Het lezen staat in `model/ifcLezen.ts` en loopt in een worker (`model/ifcWorker.ts`). Een
`.ifc` gaat door web-ifc, een `.ifcx` door de lezer van de kern. Alles komt eruit in meters
met z omhoog. Per element: de GlobalId (bij IFCX het pad), de naam, de klasse, de bouwlaag
en de vorm in driehoeken. De bouwlaag komt uit `IfcRelContainedInSpatialStructure`, ook
voor een deel van een geheel (`IfcRelAggregates`). De peilen komen uit `IfcBuildingStorey`,
het stramien uit `IfcGrid` met zijn plaatsing. De weergave staat in `model/modelKijker.ts`
(camera, besturing, belichting en grondraster van de Blueprint) en `model/ViewCube.ts`
(de kubus, ongewijzigd overgenomen). De weergave heeft y omhoog; de inhoud van het model
staat in een gedraaide groep.

### Eén model, twee tabs

Het scherm **Model** heeft twee tabs (`components/model/ModelScherm.tsx`):

| Tab | Wat |
|---|---|
| **Model** | de gekoppelde modellen in 3D, stramien en peilen, elementen en hun maten, rekenbladen koppelen en aanzichten bewaren (dit hoofdstuk) |
| **Bouwplaats** | het model met de inrichting van de bouwplaats, het programma van eisen en de Bbl-toets in 3D, en de toetsing van de bouwplaats ([plannen.md](plannen.md#model-en-bouwplaats)) |

Beide tabs werken met hetzelfde model: je haalt het één keer binnen, met **Model koppelen** in
een van beide tabs (`model/modelEnBouwplaats.ts`).

- De tab Model leest een gekoppeld model uit zijn bestand op schijf. De tab Bouwplaats en de
  toetsen van Requirements (hoogte, contour, bouwlagen, ruimten) werken met een kopie van één
  IFC-model in het project zelf, zodat het projectbestand overdraagbaar blijft en de feiten
  er ook zonder het bestand zijn.
- Het eerste IFC-model dat je koppelt, wordt vanzelf het model van de bouwplaats. Verandert
  het bestand, dan volgt de kopie bij de volgende lezing. Een model groter dan 40 MB wordt
  niet vanzelf overgenomen, omdat de kopie het projectbestand zoveel groter maakt: kies het
  dan zelf in de tab Bouwplaats (**Een gekoppeld model gebruiken**). Daar wissel je ook naar
  een ander gekoppeld model, of zet je het gebruik uit (**Niet gebruiken**; het model blijft
  gekoppeld).
- Een project met alleen de kopie (van vóór deze samenvoeging, of uit de losse
  Requirements-app) krijgt die bij het openen van het scherm Model als gekoppeld model.
- Staat het bestand van een gekoppeld model nergens meer, dan leest de tab Model de kopie in
  het project, als dat hetzelfde bestand is. Zo opent een project met zijn model op een
  andere computer.
- Een `.ifcx`-model kan gekoppeld worden, maar niet het model van de bouwplaats zijn.

De twee tabs hebben elk nog hun eigen 3D-beeld: de aanzichten en de doorsnededoos zitten in
de tab Model, de bouwplaatsobjecten en de zones in de tab Bouwplaats.

### Een blad bij een element

Bij een gekozen element staat de sectie **Rekenbladen**: de bladen die over dat element
gaan. Daar koppel je een rekenblad aan het element en haal je de koppeling weer weg; een
klik op de naam opent het blad. De koppeling staat op het blad, in `elementen` (zie
hieronder): de GlobalId of het IFCX-pad, met de naam ter herkenning. Eén blad kan bij
meer elementen horen, en één element bij meer bladen. Koppelen is één stap ongedaan maken.

Op papier krijgt een gekoppeld blad onder zijn kop een **plekbeeld**
(`components/model/Plekbeeld.tsx`, getekend door `model/plekbeeld.ts`): de modellen van
het project in grijs, de elementen van het blad in de accentkleur, met ernaast hun namen.
Dat geldt voor de losse uitdraai en voor bijlage A van het rapport. Het beeld is 64 × 44 mm
en heeft het standaardaanzicht van het scherm Model. Staat geen van de elementen in een
gelezen model (het bestand is weg, of de app draait in de browser en het bestand is nog
niet gekozen), dan staat er geen beeld. Zolang een model gelezen wordt, wacht het
afdrukken (`data-afdruk-laadt`).

### Een maat uit het model als invoer

De sectie Eigenschappen toont ook de maten van het gekozen element, uit zijn vorm
(`model/elementMaten.ts`): lengte, breedte, hoogte, onderkant, bovenkant en volume, in
meters. De lengte loopt langs de hoofdrichting van het element, dus ook een schuine ligger
krijgt zijn eigen lengte. Dwars daarop is de hoogte de verticale maat en de breedte de
horizontale; bij een staand element is de hoogte de grootste van de twee.

Is er een blad aan het element gekoppeld, dan staat er de sectie **Maat overnemen**: kies
een maat (lengte, breedte of hoogte) en een invoerveld van het blad, en de knop zet de
waarde in dat veld, omgerekend naar de eenheid van het veld (m, cm of mm) en afgerond op
een tiende millimeter. Alleen invoervelden met zo'n eenheid staan in de lijst. Het is een
gewone wijziging van de invoer: één stap ongedaan maken, en het blad rekent opnieuw. De
waarde staat daarna in het blad zelf; verandert het model, dan verandert het blad niet mee.

Elementen waar een rekenblad over gaat, hebben in het beeld een lichte accentkleur; dat
staat uit te zetten onder Weergave.

### Aanzichten

Een aanzicht is een bewaarde blik op het model, om bij een rekenblad op papier te zetten:
welk deel van het gebouw, welke ruimte, welke kant. Zo is bij een berekening te zien waar ze
over gaat en hoe ze tot stand kwam. Een aanzicht is van het project en geldt voor alle
rapporten (`store/aanzichten.ts`).

```ts
interface Aanzicht {
  id: string;                          // a1, a2, …
  naam: string;
  soort: "3d" | "plattegrond" | "aanzicht";
  richting?: "voor" | "achter" | "links" | "rechts";   // alleen bij een aanzicht van opzij
  camera?: { positie: Punt3; doel: Punt3 };            // alleen bij 3d
  doos?: { min: Punt3; max: Punt3 };   // de doorsnededoos; ontbreekt = het hele model
  modellen?: string[];                 // de modellen die meedoen; ontbreekt = alle
  lagenUit?: string[];                 // bouwlagen die uit staan
  soortenUit?: string[];               // categorieën die uit staan
}
```

Alle punten staan in de coördinaten van het model: meters, z omhoog.

| soort | camera |
|---|---|
| `3d` | perspectief, in de kijkrichting van de bewaarde stand |
| `plattegrond` | orthografisch, recht van boven, met +y boven in het beeld |
| `aanzicht` | orthografisch, horizontaal, met z boven; de voorkant is de kant van −y, zoals op de kubus |

**De doos.** Onder **Aanzichten** in het paneel zet je de doorsnededoos aan. Hij begint om het
gekozen element met een halve meter marge, of zonder selectie om het hele model; de knoppen
*Om de selectie* en *Om het model* zetten hem opnieuw. De zes getallen (van en tot langs x,
y en z, in meters) pas je met de hand aan. De doos staat als draadmodel in het beeld. Met
*Beeld afsnijden* is alleen wat binnen de doos valt nog te zien, en is wat is afgesneden
ook niet aan te klikken. De doos snijdt alleen de elementen af, niet het raster, het
stramien en de peilen.

**Bewaren.** *Bewaar als aanzicht* legt vast wat nu in beeld is: de naam, de soort (en bij
een aanzicht van opzij de kijkrichting), de doos als die aan staat, welke modellen in beeld
staan, en welke bouwlagen en categorieën uit staan. Bij 3D ook de stand van de camera. De
lijst eronder toont de bewaarde aanzichten. Een klik zet het scherm in die stand: de doos,
wat er aan staat, en de camera. Het scherm heeft altijd perspectief: een plattegrond of
een aanzicht van opzij zie je daar vanuit de goede richting, en pas op papier
orthografisch. Onder de lijst hernoem je het gekozen aanzicht; de prullenbak verwijdert
het, ook bij de bladen die het tonen. Bewaren, hernoemen en verwijderen zijn elk één stap
ongedaan maken.

**In het rapport.** Bij het gekozen aanzicht staat *In de uitdraai van*: daar zet je het
bij een rekenblad en haal je het weer weg. De koppeling staat op het blad, in `aanzichten`
(de ids, op volgorde), zoals `elementen`. Een blad kan meer aanzichten hebben, bijvoorbeeld
een 3D-beeld en een plattegrond, en één aanzicht kan bij meer bladen staan. Op papier staan
ze onder de kop van het blad, direct na het plekbeeld
(`components/model/Aanzichtbeeld.tsx`): elk 82 × 56 mm, twee naast elkaar, met eronder de
naam van het aanzicht, de soort en de naam van het model. Dat geldt voor de losse uitdraai
en voor bijlage A van het rapport. Gaat het blad over elementen, dan zijn die in het
aanzicht gekleurd en is de rest doorschijnend grijs, zoals in het plekbeeld; anders is het
model egaal grijs met zijn randen.

Het beeld wordt buiten het scherm getekend door `model/plekbeeld.ts`, dezelfde tekenaar als
het plekbeeld: `modelbeeld(modellen, ids, breedte, hoogte, aanzicht)`. De camera komt uit
`aanzichtStand` en past het kader in het beeld: het deel van het model binnen de doos
(`kaderVan`). Een 3D-aanzicht houdt dus zijn kijkrichting, maar niet zijn afstand: het
beeld op papier heeft een andere verhouding dan het scherm. De doos snijdt af met zes
vlakken (`doosVlakken`), dezelfde als in het scherm Model. De meetkunde staat in
`store/aanzichten.ts` in gewone getallen, zonder three.js, en wordt zo getoetst
(`scripts/check-model.mjs`).

**Op een plek in de tekst.** *In de tekst van een blad zetten…* bij het gekozen aanzicht zet
onderaan de rekentekst van dat blad de regel `@aanzicht "Naam"`. De figuur staat dan op die
plek in de uitwerking, op het scherm en op papier, zo breed als de tekst of met `breedte=` in
mm ([rekentaal.md](rekentaal.md#een-view-uit-het-3d-model-aanzicht)). Dat kan in elk blad met
rekentekst, ook in een blad in de opmaak van het rapport. De regel noemt het aanzicht bij zijn
naam; de koppeling hierboven (onder de kop van het blad) staat daar los van.

Een aanzicht waarvan geen model gelezen is, staat niet op papier, net als het plekbeeld. Een
blad dat een aanzicht noemt dat niet meer bestaat, toont het niet.

In het bestand staan de modellen in `ocss::project` onder `modellen` en de aanzichten onder
`aanzichten`; een blad noemt zijn aanzichten in `ocss::blad::aanzichten`. Een project zonder
modellen of zonder aanzichten schrijft die lijsten niet.

Wat nog niet kan:

- Een overgenomen maat volgt het model niet: na een wijziging van het model neem je hem
  opnieuw over. Eigenschappen uit het model (materiaal, profiel, property sets) worden niet
  gelezen; alleen de maten uit de vorm.
- Het plekbeeld heeft één vast aanzicht en één vaste maat; een blad in de opmaak van het
  rapport (H1 … H6) en een canvasblad in die opmaak krijgen er geen, en ook geen aanzichten.
- Een aanzicht heeft geen gevulde snijvlakken: waar de doos een element doorsnijdt, kijk je
  erin. Er is geen maatvoering, geen schaal en geen noordpijl, en het stramien en de peilen
  staan niet in het beeld op papier. De maat van het beeld ligt vast.
- De doos stel je in met getallen; slepen in het beeld kan niet. Hij ligt langs de assen
  van het model en kan niet draaien.
- Een aanzicht kijkt naar de geometrie van een gekoppeld model, een `.ifc` of een `.ifcx`.
  Het wordt niet als view in een IFCX-document geschreven dat een ander programma kan
  openen, en het scherm Model is geen volledige 3D-viewer: er is geen orthografische
  weergave op het scherm en geen doorsnede langs een vrij vlak.
- Een aanzicht tonen zet geen model aan of uit: dat is een wijziging van het project.
- Een stramienlijn die een boog is, wordt overgeslagen. Een IFCX-document levert geen
  peilen of stramien.
- Elk element is een eigen vorm in het beeld. Bij een model met tienduizenden elementen
  wordt draaien traag.
- MCP en de REST-API kennen de modellen niet; de rekendienst bewaart ze ongewijzigd.

## Koppeling met een model

`elementen` legt vast over welke elementen in een bronmodel dit blad gaat. Leeg
is de normale toestand: een losstaande berekening. Zie
[ifc-export.md](ifc-export.md) — daar staat waarom die koppeling wordt aangewezen
en niet geraden, en wat er nog voor nodig is.

## Exporteren

`Opslaan` schrijft het hele project als één IFCX-document, want dat is wat de
rest van het OpenAEC-ecosysteem van dit programma verwacht. De tab IFC toont dat
document en de STEP die eruit volgt, en exporteert ze. Details in
[ifc-export.md](ifc-export.md). Een blad met de keuze *Voeg geometrie toe aan IFC* (nu
de bedrijfsvloer op palen) zet daar ook zijn elementen in, onder de bouwlaag, met de
belastingen en de uitkomsten als eigenschappen.

`PDF opslaan` (en de Print-knop, en Ctrl+P) bouwt het hele project op als één
afdrukbaar document: een voorblad uit de projectgegevens, een inhoudsopgave,
daarna elk blad op een eigen pagina — met **het parametrische beeld** erboven en
de uitwerking eronder. Drie balklagen leveren dus drie hoofdstukken op, niet
alleen degene die toevallig openstond. In de printdialoog kies je "Opslaan als
PDF". De knop Rapport slaat die dialoog in de app op Windows over: je kiest een
bestandsnaam en de PDF staat er.

Met **Voorbeeld** zie je diezelfde weergave op het scherm. Dat is geen luxe: de
afdrukopmaak hangt aan een klasse (`html.afdrukmodus`) in plaats van aan
`@media print`, juist zodat hij te controleren is zonder hem uit te draaien.

Het beeld dat elk blad meekrijgt komt van zijn eigen exemplaar, niet van het
blad dat openstaat. Dat loopt via `ExemplaarContext` in `store/actiefBlad.ts`:
de designers lezen normaal het actieve blad, en de afdruk zet er per blad een
ander voor in de plaats. `alleenLezen` staat daarbij aan — een afdruk hoort niets
aan je project te veranderen, ook geen standaardwaarden aan te vullen.

Dat gaat bewust via de browser en niet via de Rust-rapportengine — zie
`docs/backlog.md`. De engine slaat tekeningen over, en zonder de
`openaec-reports`-repo is de app niet eens te bouwen.

## Twee versies vergelijken

De knop **Vergelijken** (tab Start, groep Uitvoer) zet het project dat openstaat naast een
gekozen bestand: een ander projectbestand (`.ifccalculation`, `.ifcx`), een oudere versie
van hetzelfde project, of een los blad (`.cpd`). Het bestand wordt alleen gelezen en
doorgerekend, nooit geopend of veranderd.

- **De bladen** worden gekoppeld op id (een opgeslagen versie van hetzelfde project), dan op
  kenmerk (`#4`), dan op naam. Per blad staat erbij of het gelijk is, gewijzigd, of alleen
  aan één kant staat.
- **Per blad** het oordeel (UC en voldoet/voldoet niet), de rekentekst regel voor regel naast
  elkaar (een minimaal verschil, met de gewijzigde regels tegenover elkaar), de invoer en de
  uitkomsten per naam. Standaard alleen de verschillen, met twee regels eromheen; met een
  vinkje de hele tekst en alle namen. Bij twee getallen met dezelfde eenheid staat het
  relatieve verschil erbij.
- **De projectgegevens** die verschillen, staan bovenaan.
- **Elke kant rekent met zijn eigen project:** de uitkomsten van het bestand komen uit de
  projectgegevens, de belastingen en de bladen van dat bestand. Zo is een andere gevolgklasse
  in de uitkomsten te zien, ook als de rekentekst gelijk is.
- **Waar:** `store/vergelijken.ts` (koppelen, regelverschil, tabellen; zonder React) en
  `components/calc/VergelijkVenster.tsx`. Controle: `scripts/check-vergelijken.mjs`.
- **Nog niet:** twee bladen binnen hetzelfde project naast elkaar zetten, of een versie uit
  de geschiedenis van ongedaan maken; vergelijken gaat altijd tegen een bestand.

## Toetsregistratie (vier ogen)

Elk blad met rekentekst heeft een tab **Controle**. Een tweede constructeur legt daar een
controle vast: controleur, datum, uitkomst (*akkoord*, *akkoord met opmerkingen* of
*afgekeurd*) en opmerkingen, en of het blad daarmee is **vrijgegeven**. Een afgekeurd blad
wordt nooit vrijgegeven. Eerdere controles blijven staan; de laatste telt.

- **De hash:** elke controle bewaart de sha256 van de rekentekst (met `\n` als regeleinde),
  de invoer (op naam gesorteerd), de uitkomst (de UC, het oordeel en elk getal van de
  uitwerking op 12 significante cijfers) en van die drie samen (`store/controle.ts`). De app
  rekent het blad daarvoor door zoals de uitwerking, met de projectgegevens, de belastingen
  van het rapport, de bladen waarnaar het verwijst en de vastgelegde antwoorden van FEM
  Studio, altijd op de bron (de Nederlandse rekentekst): in elke taal dezelfde hash.
- **Vergrendelen** gebeurt met die hash, niet door het blad dicht te zetten. Verandert na
  een vrijgave de rekentekst, de invoer of de uitkomst (ook door een andere gevolgklasse in
  de projectgegevens), dan zegt de tab Controle, het label in de tabbalk en de kop op
  papier dat de vrijgave niet meer geldt, en wat er veranderd is. Het label in de tabbalk
  vergelijkt alleen rekentekst en invoer (snel, bij elke toetsaanslag); de tab en de kop op
  papier rekenen ook de uitkomst na.
- **Op papier:** in de kop van het blad wie het controleerde, wanneer, en of de vrijgave
  nog geldt, met de eerste 12 tekens van de hash. Alleen bij een blad met een controle.
- **Exporteren:** de tab Controle exporteert alle controles van het project als CSV
  (puntkomma, UTF-8 met BOM) of JSON, met per blad of de vrijgave nog geldt.
- **In het bestand:** `ocss::blad::controle`. Een kopie van een blad (dupliceren, een
  variant als blad) neemt de controle niet mee.
- **Controle:** `scripts/check-controle.mjs` (ook de sha256 tegen `node:crypto`).

## Normen en nationale bijlagen

Welke editie van een norm en welke nationale bijlage in een project gelden, staat in de
projectgegevens onder de sleutel `normen_editie`, als JSON-lijst
`[{"onderwerp":"hout","norm":"NEN-EN 1995-1-1","editie":"…","nb":"…"}]`
(`store/projectNormen.ts`, ingevuld in het vak *Normen en nationale bijlagen* van de
projectgegevens). Zo gaat de vastlegging mee in het bestand (`ocss::project`), het
herstelbestand, ongedaan maken en `project_data_set`. Het is geen variabele in de bladen.

- **Op papier:** het voorblad van de losse bladen heeft een tabel met norm, editie en
  nationale bijlage, of de zin dat ze niet zijn vastgelegd. In de kop van elk blad (ook in
  bijlage A van het rapport) staan de editie en de bijlage van elke Eurocode die het blad
  noemt; een norm die het project niet vastlegt, staat er als niet vastgelegd. Legt het
  project niets vast, dan blijft de kop zoals hij was.
- **Welke normen een blad noemt:** elke `EN 199x(-y-z)` in de rekentekst, en EN 1990 als
  het blad `K_FI` gebruikt. Een regel `NEN-EN 1991` dekt alle delen van EN 1991.
- **Uit de bladen:** de knop zet de Eurocodes die de bladen noemen in de lijst, zonder
  editie en bijlage. De app vult zelf nooit een editie in.
- **Samenhang met de landenkeuze (pull request #30):** de onderwerpen zijn dezelfde sleutels
  als `Onderwerp` in `rapport/normen/landen.ts` van #30, en het lezen van de normen van een
  blad is dat van `bladNormUit` daar. #30 kiest een land en noemt de normen met hun editie
  per land; deze vastlegging legt vast wat in dít project geldt. Na samenvoegen kan de lijst
  uit de normen van het gekozen land worden gevuld, en blijft deze lijst de bron voor de
  afdruk. De velden van #30 (`land`, `eurocode_generatie`) en deze sleutel zitten elkaar niet
  in de weg.
- **Nog niet:** het voorblad van het rapport houdt zijn eigen tekstveld *Toegepaste normen*;
  de vastlegging staat daar (nog) niet in, wel in de kop van elk blad in bijlage A.
- **Controle:** `scripts/check-projectnormen.mjs`.

## Eenheden

Het eenhedenstelsel hoort bij het project en staat in de projectgegevens, zodat opslaan,
het herstelbestand, IFCX en ongedaan maken vanzelf meewerken (`store/projectEenheden.ts`):

| Sleutel | Inhoud |
| --- | --- |
| `eenheden` | `blad` (zoals in het blad, de standaard), `si-mm`, `si-m`, `us` of `eigen`; een keuzeveld in `PROJECT_VELDEN`, maar geen variabele in de bladen |
| `eenheden_eigen` | bij `eigen`: de eenheid per grootheid, als JSON (`{"kracht":"N"}`) |
| `eenheden_lijst` | de eigen eenheden van het project, als JSON (`[{"naam":"kipf","uitdrukking":"1000 lbf"}]`) |

Het stelsel raakt alleen de weergave, overal waar een waarde in beeld komt:

- **De uitwerking en het afdrukvoorbeeld:** `ex.waarden` blijven in de eenheid van de
  bladtekst. Een invoerveld toont de waarde in het stelsel en rekent terug wat je typt.
- **De parametrische beelden:** ze rekenen in de eenheden van het blad en tonen maten, lasten
  en spanningen in het stelsel (`components/calc/beeldEenheden.ts`). Wat je in een beeld
  typt, gaat terug in de eenheid van het blad.
- **Het rapport:** het slaat zijn invoer op in zijn eigen eenheid (m, kN/m², kN/m³), op zes
  cijfers en met de decimale komma van zijn taal (`rapport/paneel/EenheidInvoer.tsx`).
  Op papier staan de waarden in het stelsel (`fe` en `ne` in `useRapportWeergave.ts`).
- **De IFCX-export** blijft in de eenheden van het blad.

Een nieuw project krijgt het stelsel uit Instellingen, tab Units. Dat is `units.stelsel` in
de instellingen, ook via `settings_set`. Het stelsel van het open project is het
projectgegeven `eenheden`, ook via `project_data_set`. Zie
[het ontwerp](superpowers/specs/2026-11-06-eenheden-design.md).

## Papier

Het projectgegeven `papierformaat` kiest het papier van de uitdraai: `a4` (de standaard) of
`letter` (8,5 × 11 inch). Het geldt voor de rekenbladen en het rapport, in het
afdrukvoorbeeld en op papier. Een tekenblad heeft zijn eigen formaat. Het is een keuzeveld in
`PROJECT_VELDEN`, maar geen variabele in de bladen, en een project zonder dit veld staat op A4.

- **Maten:** `matenVoor(papier)` in `components/calc/paginering.ts`. Letter geeft de rekenbladen
  een bladspiegel van 183,9 × 235,4 mm. Het rapport houdt zijn raster van 6,6 mm: 38 regels,
  met een ondermarge van 22 mm.
- **Koppeling:** `store/papierKoppeling.ts` zet de keuze bij elke wijziging op alle plekken: de
  maten van de paginering, de CSS-variabelen `--vel-breedte` en `--vel-hoogte` voor het vel, en
  een stijlblad met `@page` dat de A4-regels overschrijft. Bij A4 staat er geen stijlblad bij,
  zodat een bestaand project en de gouden rapportbestanden gelijk blijven.
- **macOS:** de knop PDF / afdrukken opent de afdrukdialoog van het systeem met dit papier
  (`systeem_afdrukken` in `src-tauri/src/rapport_pdf.rs`). De web view van macOS kent geen
  benoemde pagina's en rekent een vel anders te hoog uit; zie `zetPaginaStijl` in
  `tauri/rapportPdf.ts`.
- **Nog niet:** de export naar Word en ODT (`rapport/document`) staat vast op A4.
- **Controle:** `scripts/check-paginering.mjs`.

## Locatie

De plek van het project voor de situatiekaart staat in de projectgegevens onder de sleutel
`locatie_punt`, als JSON `{"lat":52.0907,"lon":5.1214}` met 6 decimalen (`kaart/punt.ts`).
De LocatieKiezer onder het veld Locatie schrijft hem (`components/calc/LocatieKiezer.tsx`).
Ontbreekt de sleutel of is de waarde ongeldig (geen JSON, lat buiten ±90, lon buiten ±180),
dan heeft het project geen locatie.

De kaarten van die plek staan in het rapport, als `rapport.situatie`: vaste kaartbeelden
(`gebied`, `omgeving`, `locatie`) als JPEG met zoomniveau, het punt en de datum waarvoor ze zijn
gemaakt, het vinkje `tonen` en het gemeten `water`. Ze worden bewaard in het
project en veranderen niet meer tot de gebruiker ze vernieuwt. Op papier verschijnt de pagina
alleen als het project een geldige locatie heeft. `water` is `{afstand, naam, punt}` (afstand in meters, `punt` het dichtstbijzijnde punt van het
water). Ontbreekt `water`, dan is er niet gemeten en staat er op papier "—". Is `water` `null`, dan
is er gemeten en ligt er geen open water binnen 10 km. Is het dichtstbijzijnde water de kustlijn, dan staat `soort: "kust"` in `water` (de kust heeft zelden een naam) en volgt "(kust)" op papier. Beperking: een rivier die in OpenStreetMap alleen als lijn (`waterway=river`, zonder vlak) staat, telt niet mee. De omgevingskaart toont bij een meting de
lijn naar het water. Een nieuwe meting is een handeling van de gebruiker (de knop bij de locatie);
bij het vernieuwen van de kaarten blijft `water` alleen staan als het punt gelijk is gebleven.
`report_get` en `report_set` geven per kaart
alleen `{id, zoom, bytes}` terug, niet de JPEG.

Bij de locatie staat de knop "Overnemen uit ERPNext", als de ERPNext-instellingen (adres, API-sleutel,
veldnaam) gevuld zijn, er een API-geheim is voor dat adres en `project_nummer` gevuld is. De knop leest dat
veld bij het project met die naam in ERPNext (standaard `custom_location`). Coördinaten gaan direct,
een adres gaat via de zoekdienst; het punt vervangt `locatie_punt` pas als het gevonden is, en de kaarten
worden daarna opnieuw gemaakt. Het geheim staat in de sleutelbos van het besturingssysteem, per
herkomst (schema, host en poort) van het adres, en komt nooit in het project. Het veld bestaat niet standaard
in ERPNext: een beheerder maakt een Custom Field `custom_location` (Data) op Project. De tekst die de laatste keer uit ERPNext kwam staat als `locatie_erp` in de projectgegevens; alleen een leeg veld Locatie, of een gelijk aan `locatie_erp`, wordt door een nieuwe tekst vervangen.

## Taal van het rapport

Het rapport heeft een eigen taal, `Rapport.taal` in `ocss::rapport`, los van de taal
van de app. Een nieuw rapport neemt de taal van de app over; een rapport van vóór
versie 5 van de rapportopbouw krijgt `nl`, want zijn inhoud is Nederlands. Op papier
volgt alles die taal: de vaste woorden (`rapport.json`, onder `afdruk`), de koppen, de
rekenbladen en de getallen. Op het scherm volgt de uitwerking de taal van de app.

Wat de app meelevert is meertalig (`rapport/meertalig.ts`), met Engels als bron. Een
rapport bewaart de tekst in zijn eigen taal. Wisselen (`rapport/taalwissel.ts`) zet wat
gelijk is aan een meegeleverde waarde om; eigen tekst blijft staan, en
`Rapport.tekstTaal` onthoudt per tekst-id de taal waarin hij is getypt. De tekst-id's en
de ankers op papier veranderen niet met de taal. `scripts/check-rapport-talen.mjs` legt
een oud rapport naast de html van vóór de talen (`scripts/fixtures/rapport-oud-*.html`)
en doorzoekt een compleet Engels rapport op Nederlandse woorden.

De rekentekst van een blad (`source`) is altijd de bron, in de taal van de module.
De tab Code toont hem in de taal van de app en zet een bewerking regel voor regel terug
(`bronNaBewerking` in `components/calc/uitvoerTaal.ts`). De rekenversie, `bronVersie`,
de invoersleutels en de beelden lezen dus de bron, in elke taal hetzelfde.

## Rapporttemplate

De hoofdstukindeling van een rapport is een boom knopen (`Knoop` in `rapport/opzet.ts`).
`OPZET` is het ingebouwde template "Standard report": vast in de app en niet te
overschrijven. Een rapport kan een eigen kopie hebben, `Rapport.opzet` in `ocss::rapport`,
zoals het een kopie van het bureau heeft. Ontbreekt die, dan geldt het ingebouwde template,
dus een bestaand project blijft tot op de letter hetzelfde; een gewijzigd template verandert
geen bestaand rapport. `bouwOpzet` leest de opzet van het rapport en blijft de enige bron
van de nummers voor het paneel, de inhoudsopgave, het zijpaneel en de afdruk.

Een template is een bestand `*.reporttemplate` (`rapport/template.ts`), JSON:

| veld | |
|---|---|
| `formaat` | `open-calcsheet-report-template` |
| `versie` | 1 |
| `naam` | de naam per taal; Engels ontbreekt nooit |
| `opzet` | de knopen: `id`, `titel` per taal, `niveau`, `inhoud`, `optioneel`, `nieuwePagina`, `inspringen`, `kinderen` |
| `teksten` | per tekst-id de varianten (`label`, `tekst`), zoals `rapport/standaardteksten.ts`; de eerste is de tekst waarmee een nieuw rapport begint |
| `leeg` | tekst-id's die leeg beginnen, al hebben ze varianten om uit te kiezen (optioneel) |
| `opmaak` | `constructieprincipe`, `subkoppen`, `bladenInInhoud` |
| `huisstijl` | gaat in het rapport boven de huisstijl van het bureau (optioneel) |
| `land` | wordt bewaard en doorgegeven in `Rapport.template` (optioneel) |

Een template is onbetrouwbare invoer. `leesTemplate` controleert elk veld: een bestand dat
geen template is, geeft een melding en verandert niets; wat in een geldig template niet klopt,
wordt hersteld en gemeld. Elk id komt één keer voor en is veilig als sleutel en als anker, het
niveau volgt de diepte, en een onbekende `inhoud` bereikt de afdruk niet.

Een onderdeel is tekst (`inhoud: "tekst"`), alleen een kop (geen `inhoud`), of een rekenblok
(`REKENBLOKKEN`): de app vult dat zelf. Een rekenblok plaats je uit een lijst, hooguit één keer,
onder zijn vaste id: daar hangen zijn tekst en keuzes aan. Het heeft geen kinderen. Berekeningen
staat altijd op het hoogste niveau, omdat de bladen eronder komen. Ontbreekt dat hoofdstuk, dan
staan alle bladen in bijlage A (`bladenInBijlage`).

Wat je uit de opzet haalt, verdwijnt niet: de tekst blijft in `Rapport.teksten`, het onderdeel
staat in `Rapport.weggehaald` en komt met zijn tekst terug als je het terugzet. Een getypte
titel hoort bij de taal van het rapport; een andere taal valt terug op Engels of op wat er wel
staat. Een template toepassen laat getypte tekst staan; alleen wat niemand aanraakte, volgt het
template. Eigen templates staan in de instellingen (`store/rapportTemplates.ts`), en één daarvan
kan de standaard voor nieuwe rapporten zijn. `scripts/check-rapporttemplate.mjs` toetst dit alles,
ook in de echte afdruk en het echte paneel.

## Ongedaan maken

Eén stapel voor het hele project (`verleden` / `toekomst` in `projectStore.ts`),
niet één per onderdeel. Ctrl+Z draait dus hetzelfde terug of je nu in de
rekentekst typt, een maat in het parametrische beeld versleept, een blad
hernoemt of er een verwijdert.

De editor heeft zijn eigen geschiedenis daarom **uit** (`basicSetup.history:
false`). Twee stapels naast elkaar geeft een onvoorspelbare volgorde: dezelfde
toets zou dan eens een letter en dan weer een verwijderd blad terugdraaien.

Doortypen in hetzelfde veld telt als één stap (700 ms samenvoegvenster).
Handelingen die je los wilt kunnen terugdraaien — invoegen, verwijderen,
hernoemen, verplaatsen — krijgen altijd hun eigen stap. Automatisch seeden van
standaardwaarden komt níét in de geschiedenis: dat is geen handeling van jou.

Een momentopname bewaart alleen verwijzingen naar `exemplaren` en `gegevens`.
Omdat elke mutatie een nieuw object maakt en de rest ongemoeid laat, delen
opeenvolgende stappen bijna alles; tweehonderd stappen kosten daardoor
nauwelijks geheugen. De geschiedenis wordt niet opgeslagen — hij geldt per
sessie en wordt gewist bij Nieuw en bij het openen van een bestand.

## Wat er verdwenen is

De belastinggeval-laag (`loadCaseStore`, `LoadCaseTabs`) is weg. De tabbalk werd
nergens gerenderd — het component was nooit geïmporteerd — terwijl de store
eronder wél de waarden van alle bladen door elkaar husselde. UGT en BGT worden
per blad volgens de norm berekend; dat is geen invoerlaag.
