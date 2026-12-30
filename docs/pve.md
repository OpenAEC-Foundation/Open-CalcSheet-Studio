# Programma van eisen

Een programma van eisen (PvE) is een blad in het project (uit een eerder project of een eigen
template; de [bibliotheek met rapporten](rapporttemplates.md) maakt hiervan een rekenblad). Het legt vast wat de opdrachtgever
vraagt en toetst het ontwerp daaraan: de ruimten uit de [oppervlakteberekening](oppervlakte.md),
die op hun beurt uit het IFC-model komen of zelf zijn ingevoerd. De regels staan in de
Rust-kern (`crates/ors-core/src/pve.rs`).

## Opbouw

**Ruimtesoorten.** Per soort ruimte, zoals woonkamer, slaapkamers of vergaderruimten:

| Eis | Betekenis |
|---|---|
| Aantal | Hoeveel ruimten van deze soort, met een minimum en/of maximum |
| m² per ruimte | De gebruiksoppervlakte van elke ruimte, zonder het deel lager dan 1,5 m |
| m² samen | De oppervlakte van de ruimten van deze soort bij elkaar |
| Vrije hoogte | De minimale hoogte van elke ruimte |
| Kwaliteitseisen | Eisen in woorden per thema (daglicht, geluid, installaties …), met het moment van toetsen en een oordeel |

**Algemene eisen** gelden voor het hele project, per thema: duurzaamheid, binnenklimaat,
geluid, brandveiligheid, toegankelijkheid, oplevering. Elke eis heeft een moment van
toetsen: ontwerp, berekening, uitvoering of oplevering. Zo sluit het opleverdossier er later
op aan.

Elk onderdeel heeft een status (open, voorstel, concept, gecontroleerd, definitief) en een
herkomst (sjabloon, AI of gebruiker).

## Sjablonen

Een nieuw programma begint leeg of met een sjabloon uit `crates/ors-core/bibliotheek/pve.toml`:

- grondgebonden woning;
- appartement;
- kantoor.

De getallen in een sjabloon zijn **voorbeeldwaarden, geen normwaarden**: pas ze aan op het
programma van de opdrachtgever. Wettelijke eisen toetst de app apart, met de waarden uit de
[normenbibliotheek](normen.md). **Sjabloon aanvullen** voegt alleen eisen toe die er nog
niet zijn; wat er staat, blijft zoals het is.

## Toetsing aan het ontwerp

Het programma wordt getoetst aan de gekozen oppervlakteberekening, of aan de eerste van het
project.

1. **Welke ruimte bij welke eis.** Eerst tellen de ruimten die u vast aan een eis koppelt.
   Daarna gaat elke ruimte naar de eerste eis waarvan de herkenning past: een woord uit de
   naam ("slaapkamer"), een categorie (verkeer, buitenruimte …) en eventueel een
   gebruiksfunctie. Schachten, liftschachten en vides horen nooit vanzelf bij een eis.
2. **Per deel een oordeel:** voldoet, voldoet niet of niet te bepalen.
   - Ontbreekt een gegeven, zoals de hoogte van een ruimte, dan is het niet te bepalen.
   - Zonder oppervlakteberekening of zonder ruimten is alles niet te bepalen.
   - Een eis waarvoor geen ruimte is herkend, voldoet niet op aantal of oppervlakte samen:
     de ruimte ontbreekt in het ontwerp, of moet nog gekoppeld worden.
3. **Marge.** Een marge in procenten laat oppervlakten iets onder het minimum of boven het
   maximum toe. Zo'n ruimte voldoet, met de opmerking dat hij binnen de marge valt.
4. **Kwaliteitseisen** beoordeelt de gebruiker (of de assistent, met een toelichting). Tot
   dan zijn ze niet te bepalen, en daarmee de ruimtesoort als geheel ook.
5. **Ruimten die bij geen eis horen** staan apart. Koppel ze aan een ruimtesoort, of pas de
   herkenning aan.

## In 3D

Onder **Model en bouwplaats → Programma van eisen in 3D** kiest u een programma. De
ruimten (IfcSpace) van het model krijgen dan de kleur van hun oordeel; de rest van het model
wordt doorzichtig. **In 3D bekijken** in het programma doet hetzelfde.

| Kleur | Betekenis |
|---|---|
| Groen | Voldoet |
| Rood | Voldoet niet |
| Geel | Niet te bepalen, bijvoorbeeld omdat de hoogte onbekend is |
| Grijs | De ruimtesoort heeft geen eis aan oppervlakte of hoogte |
| Paars | De ruimte hoort bij geen eis van het programma |

Het oordeel per ruimte gaat over de ruimte zelf (oppervlakte, vrije hoogte) en over de
oppervlakte van zijn ruimtesoort samen. Het aantal telt niet mee: een ontbrekende slaapkamer
maakt de slaapkamers die er zijn niet rood. Kwaliteitseisen en aantallen staan in het
programma zelf. Schachten en vides zonder eis krijgen geen kleur.

Kies een bouwlaag om alleen die ruimten te kleuren. Klik op een ruimte voor zijn ruimtesoort,
het oordeel en de reden; de ruimten die niet voldoen, staan ook in een lijst. Een ruimte heeft
alleen een kleur als hij uit het model in de oppervlakteberekening is overgenomen: de
koppeling loopt via de GlobalId.

## Vaststellen

**Definitief** of **ingediend** betekent dat het programma vaststaat, niet dat het ontwerp
eraan voldoet. Het kan pas als:

- elk onderdeel gecontroleerd is;
- elke ruimtesoort iets heeft om aan te toetsen.

**Voorstellen goedkeuren** zet alle voorstellen en concepten in één keer op gecontroleerd.

## Afdruk en MCP

Op papier staan:

- de ruimtestaat, met per soort het gevraagde en het ontwerp;
- de kwaliteitseisen;
- de toetsing per deel;
- de ruimten buiten het programma;
- de algemene eisen.

Via MCP werkt een assistent met deze tools:

- `program_templates`, `program_create`, `program_read`;
- `program_requirement_set`, `program_quality_set`, `program_remove`;
- `program_settings_set`, `program_status_set`.

`program_read` geeft ook `perSpace`: per ruimte het oordeel en de GlobalId, zoals de
3D-weergave kleurt.

Wat de assistent zet, is een voorstel tot de gebruiker het controleert.
