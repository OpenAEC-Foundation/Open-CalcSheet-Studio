# Bodem-quickscan

De bodem-quickscan beantwoordt vroeg in een project de vraag hoe de grond die wordt ontgraven
er milieuhygiënisch voor staat: schoon, licht verontreinigd, verdacht of onbekend. Daaruit
volgen de waarschijnlijke veiligheidsklasse (CROW 400), aanwijzingen voor asbest en teer, het
grondwater, en welk onderzoek en welke melding of informatie bij het graven horen.

Het is een verwachting uit bureaugegevens. Hij vervangt geen vooronderzoek volgens NEN 5725
en geen veldonderzoek.

## Werkwijze

1. **Werkgebied.** Zoals bij elke quickscan: een cirkel om het adres, het kadastrale perceel
   of een eigen omtrek in RD (zie [stikstof.md](stikstof.md)).
2. **Ontgraving.** De oppervlakte (zonder waarde het hele werkgebied; een nieuwe quickscan
   neemt het bebouwde oppervlak uit het model over), de diepte in cm onder het maaiveld en of
   de grond wordt afgevoerd of teruggezet.
3. **Gegevens ophalen.** De kern bepaalt welke diensten de app bevraagt:
   - het Bodemloket: locaties met bodeminformatie, de dekking op deze plek en het bevoegd gezag;
   - de publiekrechtelijke beperkingen van het Kadaster met een grondslag over bodem;
   - in Noord-Brabant de provinciale bodemlagen: verontreinigingscontouren, onderzoeken met
     conclusie, analyses, historische activiteiten en voormalige stortplaatsen;
   - de digitale bodemkwaliteitskaart (ontgravingskaart bovengrond) en het bodembeleid van de
     gemeente;
   - de bodemkaart en de gemiddeld hoogste grondwaterstand uit de BRO, op het midden en zo
     nodig op ringen van 150 en 400 m (bebouwd gebied is niet gekarteerd);
   - geotechnische boringen uit de BRO binnen 300 m: eerst zoeken, dan per boring (de tien
     dichtstbijzijnde) de lagen;
   - spoor, wegen en verharding uit de BGT en het bouwjaar van panden uit de BAG.
4. **Toets.** Het werkgebied is één toetsvak. Elke aanwijzing krijgt een score; de hoogste
   bepaalt de verwachting.

## Scores

| Score | Aanwijzingen |
|---|---|
| verdacht | Bodemloket ernstig, potentieel verontreinigd zonder voldoende onderzoek, plaatselijk sterk, historie bekend of lopende sanering; contour boven de interventiewaarde; historische activiteit zonder onderzoek op die plek; stortplaats; beperking met sanering, nazorg of een gebruiksbeperking; spoor binnen 15 m; een boring binnen 50 m met puin, slak, sintels, asfalt of andere bijmenging boven de ontgravingsdiepte |
| licht verontreinigd | Bodemloket niet ernstig of gesaneerd; onderzoek boven de achtergrondwaarde; kwaliteitskaart wonen, industrie of lokale maximale waarde; vroeg bebouwd (mediaan bouwjaar voor 1930, minstens vijf panden binnen 50 m); berm van een drukke weg binnen 10 m; opgebrachte grond zonder bijmenging; spoor op 15 tot 30 m |
| schoon | Kwaliteitskaart achtergrondwaarde, of geen aanwijzingen terwijl er voor het gebied bodeminformatie is |
| onbekend | Geen aanwijzingen en geen bodeminformatie voor het gebied |

Een aanwijzing telt binnen 5 m van het werkgebied (een beperking binnen 10 m, een boring
binnen 50 m); een verdachte locatie op 5 tot 25 m telt als licht.

## Uitkomst en advies

- **Veiligheidsklasse:** schoon of licht verontreinigd geeft basishygiëne; verdacht geeft
  waarschijnlijk Oranje of Rood, vast te stellen na onderzoek. Puin in een boring of een spoor
  binnen 15 m voegt asbestmaatregelen toe.
- **Asbest:** verdacht bij puin in een boring of een spoorberm dichtbij; panden uit 1945 tot
  en met 1993 binnen 10 m zijn een aandachtspunt.
- **Teer:** gesloten verharding in het werkgebied in een omgeving van voor 1995 is verdacht.
- **Grondwater:** ligt de GHG minder dan 50 cm onder de ontgraving, dan is bemaling
  waarschijnlijk.
- **Volume:** boven 25 m³ gelden de rijksregels voor graven in de bodem en is een
  vooronderzoek volgens NEN 5725 nodig. Bij een verdenking: verkennend onderzoek (NEN 5740)
  en de melding boven de interventiewaarde; anders de informatieplicht. Afvoeren vraagt een
  partijkeuring met PFAS; asbest NEN 5707; teer een PAK-onderzoek.

## Wat de quickscan niet doet

- Gebieden waar de omgevingsdienst niet aan het Bodemloket levert; daar steunt de uitkomst op
  indirecte aanwijzingen of is hij onbekend.
- Provinciale lagen buiten Noord-Brabant.
- Grondwaterkwaliteit, archieven van de gemeente, dempingen, bestaande sleuven van kabels en
  leidingen en wegfunderingen.

## Editor en rapport

De tabs **Conclusie**, **Werkgebied** en **Bronnen** zijn gelijk aan die van de andere
quickscans. Daartussen staan **Ontgraving en aanwijzingen** (de ontgraving, de uitkomst, de
kaart en de aanwijzingen met bron, afstand en score) en **Bodeminformatie** (Bodemloket,
kwaliteitskaart en beleid, bodemkaart, grondwater, boringen en omgeving).

## MCP

`quickscan_create` met `theme: "bodem"`, `quickscan_read`, `quickscan_area_set`,
`quickscan_fetch` en `quickscan_status_set` zijn gedeeld met de andere quickscans. Voor bodem
komt daar `soil_work_set` bij (oppervlakte, diepte, afvoeren of terugzetten).

## Opslag

Het document staat in `openaec::calcsheet::blad::quickscan` met `thema` `bodem`: de ontgraving, de
aanwijzingen met hun score en omtrek, de bodeminformatie, de boringen met hun lagen, de
omgeving en de bevragingen met datum.
