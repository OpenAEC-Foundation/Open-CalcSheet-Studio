# Archeologische toets

De archeologische toets beantwoordt vroeg in een project twee vragen: ligt het werk in een
zone met archeologische waarde, en overschrijdt de bodemverstoring de grenzen uit de regels
van het bestemmingsplan? Is dat zo, dan vraagt de gemeente bij de aanvraag van de
omgevingsvergunning een rapport van archeologisch onderzoek.

De toets is een eerste beoordeling op basis van openbare gegevens. De regels van het plan
en het oordeel van het bevoegd gezag zijn beslissend; de toets vervangt geen archeologisch
onderzoek.

## Werkwijze

1. **Werkgebied.** Zoals bij elke quickscan: een cirkel om het adres, het kadastrale perceel
   of een eigen omtrek in RD (zie [stikstof.md](stikstof.md)).
2. **Bodemverstoring.** De oppervlakte (zonder waarde het hele werkgebied), de diepte in cm
   onder het maaiveld (de diepste van fundering, kelder en bouwput) en of er wordt geheid. Een
   nieuwe toets neemt het bebouwde oppervlak uit het model over als dat er is, en heiwerk uit
   het projectgegeven `paalfundering`.
3. **Gegevens ophalen.** De app bevraagt open diensten en bewaart elk antwoord met bron en
   datum:
   - de ruimtelijke plannen (PDOK) op een rooster van punten in het werkgebied: de
     dubbelbestemmingen en gebiedsaanduidingen met "archeologie" in de naam, zonder
     historische plannen;
   - per zone het artikel waar het plan naar verwijst;
   - bij de Rijksdienst voor het Cultureel Erfgoed: de Archeologische Monumentenkaart (AMK),
     de archeologische rijksmonumenten, eerdere onderzoeksmeldingen, de indicatieve
     verwachtingskaart en de wegwijzer naar het beleid en de kaarten van de gemeente.
4. **Toets.** De kern leest de grenzen uit de regeltekst, bepaalt per zone de oppervlakte van
   het werkgebied in de zone en geeft per zone een uitkomst. De zwaarste is de conclusie.

## De regels lezen

De kern (`crates/ors-core/src/quickscan/archeologie.rs`) zoekt in het artikel het lid
Bouwregels en het lid over werken en werkzaamheden, en leest daaruit:
- de oppervlaktegrens in m² en de dieptegrens in cm of m (alleen een maat die bij diepte,
  maaiveld of peil staat);
- of de plicht vanaf de grens zelf geldt ("kleiner dan 100 m²" is vrijgesteld) of erboven
  ("tot ten hoogste 30 m²");
- of het artikel heiwerk noemt: heien telt dan als dieper dan de grens;
- of er een uitzondering staat voor bestaande bebouwing of reeds verstoorde grond.

De gevonden zinnen staan er letterlijk bij, met de link naar het artikel. Staan er meerdere
grenzen in het artikel, dan gebruikt de toets de strengste en meldt hij dat de lezing onzeker
is.

**Een eigen regel gaat altijd voor.** Lees het artikel na en leg de grenzen per zone vast:
de oppervlakte en de diepte, of beide moeten worden overschreden (*en*, de gebruikelijke
lezing) of een van beide (*of*), of dat elke bodemingreep onderzoek vraagt. De eigen regel
blijft bij zijn zone, ook na opnieuw ophalen of een ander werkgebied.

## Uitkomst

| Uitkomst | Betekenis |
|---|---|
| rijksmonument | Het werkgebied raakt een archeologisch rijksmonument: vergunning van het Rijk |
| onderzoek nodig | De verstoring overschrijdt de grenzen van een zone |
| regels nalezen | De grenzen zijn niet uit de regels te halen; leg een eigen regel vast |
| vrijgesteld | De verstoring blijft binnen de grenzen |
| geen belemmering | Er ligt geen archeologische zone op het werkgebied |

Onderzoek is nodig als de oppervlakte én de diepte de grens overschrijden. Een verstoring
die kleiner is dan het werkgebied, telt per zone met zijn eigen oppervlakte. Ligt het werk
in of binnen 25 m van een AMK-terrein, dan is dat een aandachtspunt, ook als het plan
vrijstelling geeft. Onderzoeksmeldingen binnen 100 m en de klasse van de verwachtingskaart
staan erbij als achtergrond.

Vaststellen (definitief of ingediend) kan pas als de plannen zijn bevraagd, de diepte is
ingevuld en elke zone een leesbare of eigen regel heeft.

## Wat de toets niet doet

- Het nieuwe deel van het omgevingsplan: controleer in het Omgevingsloket of er al nieuwe
  archeologieregels gelden.
- Een gemeentelijke beleidskaart zonder open kaartdienst; de wegwijzer geeft waar mogelijk
  de link.
- Paraplu- en herzieningsplannen die de regels wijzigen zonder zelf een zone te leggen.
- Vondsten en waarnemingen uit het landelijke archeologische informatiesysteem en
  historische kaarten.

## Editor en rapport

De tabs **Conclusie**, **Werkgebied** en **Bronnen** zijn gelijk aan die van de
stikstof-quickscan. Daartussen staan **Verstoring en zones** (de verstoring, de kaart met de
zones, per zone de grens, de gevonden zinnen, de link en de eigen regel) en **Gegevens van
het Rijk**.

Op papier staan de conclusie, het project en het werkgebied met de luchtfoto, de
bodemverstoring, de zones met kaart en tabel, per zone de gelezen of eigen regel met de
citaten, de toets, de gegevens van het Rijk, het advies, wat de toets niet doet en de
bevraagde bronnen.

## MCP

`quickscan_create` met `theme: "archeologie"`, `quickscan_read`, `quickscan_area_set`,
`quickscan_fetch` en `quickscan_status_set` zijn gedeeld met de andere quickscans. Voor
archeologie komen daar `archaeology_disturbance_set` (oppervlakte, diepte, heiwerk) en
`archaeology_rule_set` (een nagelezen regel per zone, of terug naar de machinale lezing) bij.

## Opslag

Het document staat in `openaec::calcsheet::blad::quickscan` met `thema` `archeologie`: de verstoring, de
zones met hun gelezen en eigen regel en een vereenvoudigde omtrek, de gegevens van het Rijk
en de bevragingen met datum.
