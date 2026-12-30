# Rapporttemplates (Requirements)

Rapporten beginnen in de bibliotheek, die opent met **Rapport toevoegen** op de linttab
**Rapporten en Requirements**. Een template is een kant-en-klaar begin: één blad, of meer
bladen tegelijk. Elk ingebouwd template maakt **rekenbladen**: tekst, tabellen, invoervelden,
formules en toetsen in de [rekentaal](rekentaal.md). Er zijn geen ingebouwde formulieren. Het
lint heeft geen knop per rapportsoort.

Niet te verwarren met de **rapportopzet** (voorblad, huisstijl, hoofdstukken van het
afgedrukte rapport, `store/rapportTemplates.ts`): die gaat over
hoe het rapport eruitziet, een rapporttemplate over welke bladen erin staan.

## Rapport toevoegen

**Rapport toevoegen** (in het lint op de tab **Rapporten en Requirements** en onder de bladen
in het projectpaneel) opent de bibliotheek met alle rapporten: het tabblad **Rapporten** van het scherm Module toevoegen.
Zoek op naam, kies het **land** (standaard het land van het project; een rapport zonder land
hoort bij elk land) en klik op een rapport: bovenaan staan de uitleg en de bladen die het in
het project zet. **Toevoegen**, dubbelklikken of Enter zet ze erin. Een rapport met het merk
**concept** heeft zijn opzet, maar de inhoud is nog niet nagekeken.

Een rapport is een gewoon **rekenblad**: de rekentekst staat in het template, en het blad
heeft invoervelden, uitwerking en afdruk zoals elk ander rekenblad. Een nieuw soort rapport
toevoegen is zo een stuk rekentekst schrijven; er is geen eigen bladsoort of scherm voor nodig.

De bladsoorten van [Requirements](requirements.md) met een formulier (plan, quickscan,
programma van eisen, Bbl-toets op ruimten, oppervlakte, energie, opleverdossier) komen niet
meer uit de bibliotheek. Een project dat ze heeft, opent en werkt zoals voorheen, en een eigen
template kan ze nog maken.

Eén keer **ongedaan maken** haalt alle bladen van een rapport weer weg.

## Complete rapporten

Bovenaan de bibliotheek staan de **complete rapporten**: een module met al zijn toetsen, plus het
rapport eromheen. De titel, de projectomschrijving, de beschrijving van de constructie, de
aandachtspunten voor de uitvoering en de belastingklassen zijn dan al ingevuld; de rest houdt de
standaard van een nieuw rapport. Alles blijft gewoon te wijzigen. Voeg je het rapport toe aan een
rapport waar al bladen in staan, dan komen alleen de rekenbladen erbij.

De bedrijfsvloer op palen is ingebouwd. Een modulebestand kan er een meebrengen met het veld
`rapport` (`store/moduleRapport.ts`): `titel`, `teksten` per tekst-id van de rapportopzet,
`bestaand` voor een verbouwing en `klassen` voor hoofdstuk Belastingen. Lees zo'n bestand in met
**Module van schijf…** op hetzelfde tabblad.

## De tab Rapporten en Requirements

De extensie heeft één tab in het lint, met één knop voor rapporten: **Rapport toevoegen**.
Er is geen knop per rapportsoort en geen aparte lijst in het projectpaneel: welk rapport het
wordt (een V&G-plan, een bestek, een Bbl-toets), kiest u in de bibliotheek die dan opent.
Daarnaast staat **Normpakketten** (het venster, zie [normen.md](normen.md)), omdat die voor
het hele project gelden. Het model staat in het projectpaneel onder **Model**.

Eigen templates beheert u in dezelfde bibliotheek: kies een eigen template om het een naam
te geven, te exporteren of te verwijderen; onderaan staan **Rapport bewaren als template**
en **Templates importeren**.

## Ingebouwde templates

Elk template hieronder is één rekenblad, als concept. Waar het Nederlandse regels betreft,
hoort het bij land NL.

| Groep | Template | Wat het blad rekent |
|---|---|---|
| Gebouw en ontwerp | Oppervlakteberekening | de ruimten uit het model, bruto, netto en gebruiksoppervlakte, toets aan de gevraagde oppervlakte |
| Gebouw en ontwerp | Programma van eisen: leeg, woning, appartement, kantoor (vier templates) | de som van de ruimten, toets aan het ontwerp |
| Gebouw en ontwerp | Technische omschrijving | de vrije hoogte uit de vloerdikte, toets aan de eis |
| Gebouw en ontwerp | Bestek | zekerheid en korting; verder 41 hoofdstukken naar werksoort met artikelen in eigen woorden, in het Nederlands |
| Regelgeving | Bbl-toets, nieuwbouw woonfunctie | negentien toetsen aan het Bbl, elk met zijn artikel; komt uit het model (zie hieronder) |
| Omgeving | Stikstofberekening: nieuwbouw, groot, verbouw (drie templates) | uitstoot per machine, verkeer en gebruik, en de toets van de neerslag aan de rekengrens |
| Omgeving | Archeologische toets | oppervlak en diepte aan de vrijstelling van het omgevingsplan |
| Omgeving | Quickscan ontplofbare oorlogsresten | werkdiepte tegen de grond die na de oorlog is geroerd |
| Omgeving | Bodem-quickscan | vrijkomende grond tegen de meldgrens |
| Omgeving | Ecologische quickscan | startmaand tegen het broedseizoen |
| Omgeving | Quickscan water en klimaat | waterberging bij meer verharding |
| Omgeving | Quickscan veiligheid, geluid en lucht | gevelbelasting en luchtkwaliteit aan de standaardwaarden |
| Uitvoering | BLVC-plan | vrachtverkeer, dagen met geluid aan het Bbl, veiligheidszone |
| Uitvoering | V&G-plan | kennisgeving nodig of niet, hijslast aan het hijsvermogen, weging van een gevaar |
| Energie | BENG: woning, appartementengebouw, kantoor (drie templates) | de eisen bij de vormfactor, toets van de ingevulde uitkomst |
| Oplevering | Opleverdossier | hoe ver het dossier en de opleverpunten zijn |

Samengesteld, uit de rekenbladen hierboven:

| Template | Rekenbladen |
|---|---|
| Haalbaarheid woningbouw | programma van eisen woning, oppervlakteberekening, Bbl-toets, BENG woning |
| Bouwaanvraag woning | technische omschrijving, oppervlakteberekening, Bbl-toets, BENG woning |
| Omgevingstoets graafwerk | stikstof, archeologie, ontplofbare oorlogsresten, bodem, ecologie, water en klimaat, veiligheid, geluid en lucht |
| Uitvoering | BLVC-plan, V&G-plan |
| Bestek en oplevering | technische omschrijving, bestek, opleverdossier |

En vijf rekenbladen met een berekening:

| Groep | Rapport | Land | Wat |
|---|---|---|---|
| Gebouw en ontwerp | Kostenraming op elementniveau | elk | bouwkosten uit het BVO en kengetallen per m², met opslagen |
| Uitvoering | Grondbalans | elk | vast en los volume, hergebruik, afvoer, aanvoer en vrachten |
| Regelgeving | Parkeerbalans | NL | parkeerbehoefte uit de normen van de gemeente, getoetst aan het eigen terrein |
| Regelgeving | Stellplatznachweis | DE | benodigde parkeerplaatsen uit de richtgetallen, getoetst aan het perceel |
| Omgeving | Hemelwater: put en infiltratie | BE | vereist putvolume, buffervolume en infiltratieoppervlakte, getoetst |

Samen 33: 28 enkele en 5 samengestelde.

**Wat nog moet worden ingevuld** staat in de tekst gemarkeerd ("in te vullen: …"), of is een
invoerveld. Een veld met 0 is nog niet ingevuld: het blad zegt dan "nog niet getoetst" en geeft
geen oordeel. De Bbl-toets geeft zijn oordeel pas als alle toetsen zijn ingevuld, of zodra er
één niet voldoet.

**Normwaarden** zijn invoervelden met hun bron ernaast. Waarden uit landelijke regels (het Bbl,
het Bal, het Bkl) staan er al in; wat per gemeente, waterschap of omgevingsplan verschilt, staat
op 0. Controleer of de waarde nog geldt. De neerslag van stikstof en de uitkomst van BENG rekent
een blad niet zelf: die komen uit de officiële berekening, en het blad toetst ze.

## Genereren uit het model

Een template met `uitModel` wordt gemaakt uit het IFC-model van het project. In de bibliotheek
heeft zo'n rapport het merk **uit model**. Nu geldt dit voor de **Bbl-toets, nieuwbouw
woonfunctie**.

Het is een rapport van meerdere rekenbladen. Vóór de toets zelf komen bladen met tekst die u
kunt aanpassen en met plattegronden en tabellen die het model volgen
(`@aanzicht` en `@tabel`, zie [rekentaal.md](rekentaal.md)):

| Blad | Wat erin staat |
|---|---|
| Uitgangspunten | uit welk model en wanneer, een 3D-beeld, de bouwlagen en alle ruimten |
| Plattegrond per bouwlaag | de bouwlaag gesneden op 1,2 m boven de vloer, met in elke ruimte haar naam, oppervlakte en maten, en de tabel van die ruimten |
| Doorsnede | een doorsnede door het midden van het gebouw, met de ruimten en de peilen |
| Toets vrije hoogte | een tabel die de vrije hoogte van elke ruimte toetst aan een grens in een invoerveld; het blad krijgt daarmee zijn UC en zijn oordeel |
| Bbl-toets | ruimten, daglicht, verse lucht, isolatie, trap en doorgangen, met de plattegrond en de ruimten uit het model; de waarden van het ontwerp vult u in |

De gegenereerde bladen bevatten geen eigen grenswaarden; in de Bbl-toets staat elke eis als
invoerveld of met zijn artikel. De grens van de vrije hoogte komt bij het
genereren uit het normpakket van het project, met zijn bron op het blad; zonder zo'n pakket
staat het veld op 0 en is er niet getoetst tot u de grens invult. De tabel toetst elke ruimte
van het model, terwijl de grens voor het verblijfsgebied geldt: laat andere ruimten met een
regel `waar` uit de tabel weg. Wie in een andere tabel wil toetsen, zet er een regel
`toets` bij. Kies in Rapport toevoegen **Als nieuw
rapport in het project** om de bladen bij elkaar in een eigen rapport te krijgen.

Alles komt erin als één stap (één keer Ongedaan maken). De tabellen en plattegronden lezen het
model bij het openen en volgen het dus. Heeft het project nog geen model, of een model zonder
ruimten, dan komt alleen het blad met de Bbl-toets.

Daglicht, luchtverversing en spuien per ruimte en de indeling in verblijfsgebieden vult u zelf
in: een rekenblad leest uit het model alleen wat `@tabel` kent.

### De Bbl-toets op ruimten, als formulier

Een project met een blad **Bbl-toets op ruimten** (de bladsoort met een formulier, uit een
ouder project of een eigen template) houdt zijn koppeling met het model. Bij **Genereren uit
model** gebeurt in één stap:

- de ruimten (IfcSpace) gaan naar de oppervlakteberekening waaraan de toets toetst, met naam,
  bouwlaag, oppervlakte, hoogte en verblijfsobject. Is er nog geen oppervlakteberekening, dan
  komt die erbij;
- de toets krijgt de **breedte** van elke ruimte die in het model een rechthoek langs de assen
  is. Bij een andere vorm blijft het veld leeg;
- de toets krijgt de **ramen** in de buitengevel van elke ruimte, met de kozijnmaat boven
  0,6 m. De factoren C_b en C_u blijven leeg: het daglicht is "niet te bepalen" tot u het
  glasoppervlak hebt nagekeken en de factoren volgens NEN 2057 hebt ingevuld;
- het blad onthoudt uit welk bestand het komt, wanneer, en hoe de ruimten toen waren.

Boven de tabel van de toets staat die herkomst. Verandert het model, dan meldt het blad dat,
met de ruimten die nieuw, gewijzigd of vervallen zijn, en werkt **Bijwerken uit model** de
toets bij. Wat u zelf hebt ingevuld of aangepast, blijft daarbij staan: een veld volgt het
model alleen zolang het nog de waarde heeft die er uit het model kwam. Verandert er iets aan
een vastgestelde toets, dan is hij weer een concept.

Per ruimte springt **in model** naar het scherm Model met die ruimte gekozen; **Bbl-toets
openen** daar brengt u terug bij dezelfde regel.

Zonder model, of met een model zonder ruimten, biedt het blad zelf **Genereren uit model**
aan. Dat kan ook bij een Bbl-toets die u eerder met de hand hebt gemaakt.

Wat (nog) niet uit het model komt: het equivalent daglichtoppervlak zelf, de
luchtverversing en de doorgang. Een eigen template neemt de herkomst niet mee.
`scripts/fixtures/ruimten-ramen.ifc` is een klein model om dit mee te proberen.

## Eigen templates

- **Een blad bewaren:** open een Requirements-blad en kies in zijn tab van het lint
  **Bewaar als template**.
- **Het rapport bewaren:** **Rapport bewaren als template** in de groep Eigen bewaart alle
  Requirements-bladen van het project, in volgorde, als één samengesteld template.

Het nieuwe template opent in de bibliotheek met de naam klaar om te wijzigen. In het vak van
een eigen template kunt u het hernoemen, verwijderen en exporteren. **Templates importeren…**
in de groep Eigen leest een bestand in.

Een eigen template neemt de inhoud van het blad mee, maar niet wat bij dit project hoort:

- de status gaat terug naar concept, revisies vallen weg, en vastgestelde onderdelen van een
  plan worden weer concept;
- de koppeling van een PvE of Bbl-toets met een oppervlakteberekening valt weg (binnen een
  bewaard rapport wordt hij bij het toepassen opnieuw gelegd);
- van een energieblad niet het adres en de plaats, van een opleverdossier niet de
  opleverdatum;
- van een quickscan alleen het thema, de uitvoering, de toelichting en de invoer van het werk
  (inzet, verstoring en dergelijke); het werkgebied en de opgehaalde gegevens komen bij het
  toepassen uit het nieuwe project.

Eigen templates staan in de **instellingen van de app** (sleutel
`requirementsRapporttemplates`), niet in het project: ze zijn er in elk project op deze
computer. Een eigen template heeft een id dat begint met `eigen-`. Een eigen template heeft
geen uitleg; de naam wordt bij het hernoemen in alle talen gelijk gezet.

## Bestand

Exporteren geeft een `.json`-bestand:

```json
{
  "soort": "openaec-rapporttemplates",
  "formaat": 1,
  "templates": [ … ]
}
```

Importeren leest zo'n bestand, of een los template (zoals de bestanden in
`requirements/templates/ingebouwd/`). Is één template in het bestand ongeldig, dan wordt het
hele bestand geweigerd, met het nummer en de reden. Ingelezen templates worden eigen
templates met een nieuw id, zodat ze nooit een ingebouwd of bestaand eigen template
vervangen.

## Formaat van een template

```json
{
  "formaat": 1,
  "id": "haalbaarheid-woningbouw",
  "groep": "rapporten",
  "naam": { "nl": "Haalbaarheid woningbouw", "en": "Feasibility, housing", "lt": "…" },
  "uitleg": { "nl": "…", "en": "…", "lt": "…" },
  "bladen": [
    { "soort": "rekenblad", "template": "pve-woning" },
    { "soort": "rekenblad", "template": "oppervlakte" },
    { "soort": "rekenblad", "naam": { "nl": "Notitie", "en": "Note" }, "bron": { "nl": "# Notitie", "en": "# Note" } }
  ]
}
```

| Veld | Wat |
|---|---|
| `formaat` | `1`. Een nieuwer formaat wordt geweigerd. |
| `id` | kleine letters, cijfers en streepjes; uniek. Bij een ingebouwd template gelijk aan de bestandsnaam. |
| `groep` | `rapporten`, `gebouw`, `regelgeving`, `omgeving`, `uitvoering`, `energie` of `oplevering`. Eigen templates staan altijd onder Eigen. |
| `naam`, `uitleg` | tekst per taal: `nl` en `en` verplicht, `lt` mag ontbreken (dan Engels). |
| `bladen` | 1 tot 20 bladen, in de volgorde waarin ze in het project komen. Eén blad: enkel; meer: samengesteld. |
| `land` | optioneel: het land waar het rapport bij hoort, als code uit de projectgegevens (`NL`, `BE`, `DE`, …). Zonder: elk land. |
| `status` | optioneel: `concept`, voor een rapport waarvan de inhoud nog niet is nagekeken. |
| `uitModel` | optioneel: `true`, voor een rapport dat uit het IFC-model wordt gegenereerd (zie hieronder). Vraagt een rekenblad of een Bbl-toets in `bladen`. |

Een blad:

| Veld | Bij soort | Wat |
|---|---|---|
| `soort` | alle | `oppervlakte`, `pve`, `bbl`, `plan`, `energie`, `oplevering`, `quickscan` of `rekenblad` |
| `template` | `rekenblad` | in plaats van `bron`: het id van een ingebouwd template van één rekenblad, waarvan de tekst (en zonder `naam` ook de naam) wordt overgenomen |
| `bron` | `rekenblad` (of `template`) | de rekentekst ([rekentaal.md](rekentaal.md)), als tekst of per taal (`nl`, `en`, optioneel `lt`) |
| `naam` | alle | naam van het blad, als tekst of per taal; zonder naam de standaardnaam van de soort |
| `bibliotheek` | `plan` (verplicht) | `blvc`, `vg` of `bestek` |
| `thema` | `quickscan` (verplicht) | `stikstof`, `archeologie`, `oo`, `bodem` of `ecologie` |
| `sjabloon` | `pve`, quickscan `stikstof` | een PvE-sjabloon of stikstofsjabloon van de kern |
| `gebouwfunctie` | `energie` | een gebouwfunctie van `@openaec/energie` |
| `document` | alle | de inhoud van het blad (eigen templates); moet een object zijn, bij een quickscan of plan met hetzelfde thema of dezelfde bibliotheek |

Alles wat binnenkomt (ingebouwd, uit de instellingen, uit een bestand, via MCP) gaat door
dezelfde controle (`leesTemplate` in `requirements/templates/rapporttemplates.ts`): onbekende
velden, een onbekende groep, soort, bibliotheek, thema of gebouwfunctie, een veld bij de
verkeerde soort, ontbrekende teksten en een template groter dan 4 MB worden geweigerd, met de
reden. Of een sjabloon in de kern bestaat, blijkt bij het toepassen: eerst worden alle bladen
voorbereid, en kan één ervan niet, dan komt er niets in het project.

## Keuzes

- **In het open rapport, of als nieuw rapport.** Een project kan meer rapporten hebben
  ([projectmodel.md](projectmodel.md)). In Rapport toevoegen staat de keuze **Als nieuw
  rapport in het project**: aan komen de bladen in een nieuw rapport met de naam van het
  gekozen rapport als titel, uit komen ze achteraan in het rapport dat open staat. De keuze
  staat standaard aan als het open rapport al bladen heeft. Het is in beide gevallen één
  stap in de geschiedenis. De MCP-tool zet de bladen in het open
  rapport. **Leeg rapport toevoegen**, onder de rapporten in het
  projectpaneel, maakt een rapport zonder bladen.
- **Gebundeld, niet opgehaald.** De ingebouwde templates zitten in de app
  (`requirements/templates/ingebouwd/*.json`, ingelezen in `ingebouwd.ts`). Hun rekentekst hoort
  bij de rekentaal van deze app-versie. Wat een bureau zelf wil, gaat via eigen
  templates en een bestand.
- **Geen tweede kiezer.** Rapport toevoegen toont dezelfde templates als de bibliotheek.
- **Een rapport is een rekenblad.** Zo is er één manier om een rapport op te zetten, te
  bekijken en af te drukken, en kan een bureau zelf rapporten maken en per land uitbreiden.
  De controle weigert een ingebouwd template met een formulier. De bladsoorten met een
  formulier blijven bestaan, zodat oude projecten opengaan.
- **De rekentekst staat op één plek.** Een samengesteld template noemt de rekenbladen bij hun
  id (`template`) in plaats van de tekst te herhalen.
- **Het bestek is in het Nederlands, in elke taal van de app.** Het is een Nederlands
  contractstuk onder de UAV; een vertaling heeft daar geen waarde.
- **Een eigen template bewaart nog geen rekenbladen.** Een blad of het rapport bewaren als
  template neemt alleen de bladen met een formulier mee, dus niet wat nu uit de bibliotheek komt; een eigen rapport als rekenblad gaat via
  een bestand met `soort: "rekenblad"`.

## Een template toevoegen aan de app

Voor een rapport als rekenblad: schrijf de rekentekst, zet hem per taal in `bron`, en geef het
template een `land` als het bij één land hoort en `"status": "concept"` zolang de inhoud niet
is nagekeken. De opdrachten en de namen van variabelen zijn Engels, ook op een Nederlands blad;
de formules zijn in elke taal dezelfde. Wat per project verschilt, is een invoerveld of een
gemarkeerde plek (`<span class="rb-merk rb-open">in te vullen: …</span>`); een grenswaarde is
een invoerveld met zijn bron. De controle rekent elk rekenblad in elke taal door; een toets
(`UC`) moet met de voorbeeldwaarden slagen, of wegblijven zolang de invoer er niet is.

Zet een bestand `<id>.json` in `packages/desktop/src/requirements/templates/ingebouwd/` (JSON,
inspringing 2), importeer het in `ingebouwd.ts` op de plek waar het in de bibliotheek moet
staan, en draai `node scripts/check-rapporttemplates.mjs`.

## MCP

| Tool | REST | Wat |
|---|---|---|
| `requirements_templates_list` | `GET /api/v1/requirements/templates` | ingebouwde en eigen templates, met hun bladen; filter op `group`, teksten in `language` (nl, en, lt) |
| `requirements_template_apply` | `POST /api/v1/requirements/templates/{id}/apply` | voegt de bladen toe als één stap ongedaan maken en geeft hun ids |

Ze draaien alleen in de app, zoals de andere Requirements-tools (zie [mcp.md](mcp.md#tools)).

## Talen

Namen en uitleg van de templates en de teksten van de bibliotheek zijn er in het Nederlands,
Engels en Litouws (namespace `rapporttemplates`); de rekenbladen zelf in het Nederlands en
Engels (een app in het Litouws krijgt Engels). De Litouwse teksten zijn niet nagelezen.

## Controle

`scripts/check-rapporttemplates.mjs`: elk ingebouwd template maakt alleen rekenbladen; die
rekenen door in elke taal en kloppen met ingevulde waarden met een handberekening, en geven
zonder invoer geen oordeel; het land filtert; elk ingebouwd template is geldig en maakt de juiste
bladen met hun voorinstelling als één stap; een template dat niet kan, verandert niets; eigen
templates bewaren, lezen, hernoemen, verwijderen, exporteren en importeren; ongeldige invoer
wordt geweigerd; de MCP-tools; en het lint heeft geen tab Requirements meer.
