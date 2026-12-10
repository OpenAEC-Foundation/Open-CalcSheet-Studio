# Rapporttemplates (Requirements)

De bladen van de extensie [Requirements](requirements.md) komen uit de bibliotheek met
rapporten, die opent met **Rapport toevoegen** op de linttab **Rapporten en Requirements**.
Een template is een kant-en-klaar begin: één blad met een voorinstelling, of meer bladen
tegelijk. Het lint heeft geen knop per rapportsoort.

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

Een rapport is een van de bladsoorten van Requirements, of een gewoon **rekenblad**: de
rekentekst staat dan in het template, en het blad heeft invoervelden, uitwerking en afdruk
zoals elk ander rekenblad. Een nieuw soort rapport toevoegen is zo een stuk rekentekst
schrijven; er is geen eigen bladsoort of scherm voor nodig.

Eén keer **ongedaan maken** haalt alle bladen van een rapport weer weg.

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

| Groep | Template | Bladen |
|---|---|---|
| Rapporten | Haalbaarheid woningbouw | PvE (sjabloon woning), oppervlakteberekening, Bbl-toets, BENG grondgebonden woning |
| Rapporten | Bouwaanvraag woning | oppervlakteberekening, Bbl-toets, BENG grondgebonden woning |
| Rapporten | Omgevingstoets graafwerk | quickscans stikstof, archeologie, ontplofbare oorlogsresten, bodem, ecologie |
| Rapporten | Uitvoering | BLVC-plan, V&G-plan |
| Rapporten | Bestek en oplevering | bestek, opleverdossier |
| Gebouw en ontwerp | Oppervlakteberekening | oppervlakteberekening |
| Gebouw en ontwerp | Programma van eisen | PvE leeg, of uit het sjabloon woning, appartement of kantoor (vier templates) |
| Gebouw en ontwerp | Bestek | planblad met de bibliotheek bestek |
| Regelgeving | Bbl-toets, nieuwbouw woonfunctie | Bbl-toets op ruimten |
| Omgeving | Stikstof-quickscan | met het sjabloon nieuwbouw, groot (utiliteitsbouw of appartementen) of verbouw (drie templates) |
| Omgeving | Archeologische toets, quickscan ontplofbare oorlogsresten, bodem-quickscan, ecologische quickscan | één quickscan met dat thema |
| Uitvoering | BLVC-plan, V&G-plan | planblad met die bibliotheek |
| Energie | BENG | grondgebonden woning, appartementengebouw of kantoor (drie templates) |
| Oplevering | Opleverdossier | opleverdossier |

Daarnaast vijf rapporten die een rekenblad zijn, alle als concept:

| Groep | Rapport | Land | Wat |
|---|---|---|---|
| Gebouw en ontwerp | Kostenraming op elementniveau | elk | bouwkosten uit het BVO en kengetallen per m², met opslagen |
| Uitvoering | Grondbalans | elk | vast en los volume, hergebruik, afvoer, aanvoer en vrachten |
| Regelgeving | Parkeerbalans | NL | parkeerbehoefte uit de normen van de gemeente, getoetst aan het eigen terrein |
| Regelgeving | Stellplatznachweis | DE | benodigde parkeerplaatsen uit de richtgetallen, getoetst aan het perceel |
| Omgeving | Hemelwater: put en infiltratie | BE | vereist putvolume, buffervolume en infiltratieoppervlakte, getoetst |

Deze bladen bevatten geen normwaarden: de kengetallen, normen en eisen vult u zelf in, met de
bron. De waarden die erin staan zijn voorbeelden.

Samen 30: 5 samengestelde en 25 enkele. Elke bladsoort, planbibliotheek en elk quickscanthema
heeft een template. De sjablonen (PvE, stikstof), planbibliotheken en gebouwfuncties zijn die
van de kern en van `@openaec/energie`; een template verzint geen eigen regels of eisen. Een
Bbl-template voor bestaande bouw of utiliteit is er niet, omdat het ingebouwde normpakket
alleen nieuwbouw woonfunctie dekt.

In een samengesteld template wijzen een PvE en een Bbl-toets naar de oppervlakteberekening van
hetzelfde template, ook als er al een andere in het project staat. De stikstof-quickscan in
de omgevingstoets heeft geen sjabloon: de kern kiest dan zelf op grond van de projectgegevens.

## Genereren uit het model

Een template met `uitModel` is geen leeg formulier: het rapport wordt gemaakt uit het
IFC-model van het project en blijft eraan gekoppeld. In de bibliotheek heeft zo'n rapport het
merk **uit model**. Nu geldt dit voor de **Bbl-toets, nieuwbouw woonfunctie**.

Het is een rapport van meerdere bladen. Vóór de toets zelf komen gewone rekenbladen, met
tekst die u kunt aanpassen en met plattegronden en tabellen die het model volgen
(`@aanzicht` en `@tabel`, zie [rekentaal.md](rekentaal.md)):

| Blad | Wat erin staat |
|---|---|
| Uitgangspunten | uit welk model en wanneer, een 3D-beeld, de bouwlagen en alle ruimten |
| Plattegrond per bouwlaag | de bouwlaag gesneden op 1,2 m boven de vloer, met in elke ruimte haar naam, oppervlakte en maten, en de tabel van die ruimten |
| Doorsnede | een doorsnede door het midden van het gebouw, met de ruimten en de peilen |
| Toets vrije hoogte | een tabel die de vrije hoogte van elke ruimte toetst aan een grens in een invoerveld; het blad krijgt daarmee zijn UC en zijn oordeel |
| Bbl-toets op ruimten | de toets met het normpakket van het project |
| Oppervlakteberekening | de ruimten waaraan de toets toetst |

De rekenbladen bevatten geen eigen grenswaarden. De grens van de vrije hoogte komt bij het
genereren uit het normpakket van het project, met zijn bron op het blad; zonder zo'n pakket
staat het veld op 0 en is er niet getoetst tot u de grens invult. De tabel toetst elke ruimte
van het model, terwijl de grens voor het verblijfsgebied geldt: welke ruimten verblijfsgebied
zijn, staat in de Bbl-toets op ruimten. Wie in een andere tabel wil toetsen, zet er een regel
`toets` bij. Kies in Rapport toevoegen **Als nieuw
rapport in het project** om de bladen bij elkaar in een eigen rapport te krijgen.

Bij het toevoegen gebeurt in één stap (één keer Ongedaan maken):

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

Heeft het project nog geen model, of een model zonder ruimten, dan komt het blad er leeg en
biedt het zelf **Genereren uit model** aan. Dat kan ook bij een Bbl-toets die u eerder met
de hand hebt gemaakt.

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
    { "soort": "pve", "sjabloon": "woning" },
    { "soort": "oppervlakte" },
    { "soort": "bbl" },
    { "soort": "energie", "gebouwfunctie": "residential_detached" }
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
| `uitModel` | optioneel: `true`, voor een rapport dat uit het IFC-model wordt gegenereerd (zie hieronder). Vraagt een Bbl-toets in `bladen`. |

Een blad:

| Veld | Bij soort | Wat |
|---|---|---|
| `soort` | alle | `oppervlakte`, `pve`, `bbl`, `plan`, `energie`, `oplevering`, `quickscan` of `rekenblad` |
| `bron` | `rekenblad` (verplicht) | de rekentekst ([rekentaal.md](rekentaal.md)), als tekst of per taal (`nl`, `en`, optioneel `lt`) |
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
  (`requirements/templates/ingebouwd/*.json`, ingelezen in `ingebouwd.ts`). Ze verwijzen naar
  bladsoorten en sjablonen van de kern die bij deze app-versie hoort; een template van elders
  kan naar iets wijzen dat deze versie niet kent. Wat een bureau zelf wil, gaat via eigen
  templates en een bestand.
- **Geen tweede kiezer.** Rapport toevoegen toont dezelfde templates als de bibliotheek.
- **Een rapport is bij voorkeur een rekenblad.** Zo is er één manier om een rapport op te
  zetten, te bekijken en af te drukken, en kan een bureau zelf rapporten maken en per land
  uitbreiden. De eigen bladsoorten van Requirements blijven voor wat een rekenblad niet kan
  (een kaart met kaartdiensten, een bestek met een bibliotheek).
- **Een eigen template bewaart nog geen rekenbladen.** Een blad of het rapport bewaren als
  template neemt alleen de Requirements-bladen mee; een eigen rapport als rekenblad gaat via
  een bestand met `soort: "rekenblad"`.

## Een template toevoegen aan de app

Voor een rapport als rekenblad: schrijf de rekentekst, zet hem per taal in `bron`, en geef het
template een `land` als het bij één land hoort en `"status": "concept"` zolang de inhoud niet
is nagekeken. De controle rekent elk rekenblad in elke taal door; een toets (`UC`) moet met de
voorbeeldwaarden slagen.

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
Engels en Litouws (namespace `rapporttemplates`). De Litouwse teksten zijn niet nagelezen.

## Controle

`scripts/check-rapporttemplates.mjs`: de rapporten die een rekenblad zijn rekenen door in elke
taal en kloppen met een handberekening; het land filtert; elk ingebouwd template is geldig en maakt de juiste
bladen met hun voorinstelling als één stap; een template dat niet kan, verandert niets; eigen
templates bewaren, lezen, hernoemen, verwijderen, exporteren en importeren; ongeldige invoer
wordt geweigerd; de MCP-tools; en het lint heeft geen tab Requirements meer.
