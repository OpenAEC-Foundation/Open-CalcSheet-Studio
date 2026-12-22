# Quickscan ontplofbare oorlogsresten

De quickscan ontplofbare oorlogsresten (OO) beantwoordt vroeg in een project twee vragen:
ligt het werk in een gebied dat volgens de gemeente verdacht is, en reikt het werk tot in de
verdachte laag? Is dat zo, dan volgt een projectgebonden risicoanalyse en waar nodig
opsporing voordat het werk begint.

De quickscan is een eerste beoordeling op basis van open kaarten. Hij vervangt geen
vooronderzoek of risicoanalyse.

## Werkwijze

1. **Werkgebied.** Zoals bij elke quickscan: een cirkel om het adres, het kadastrale perceel
   of een eigen omtrek in RD (zie [stikstof.md](stikstof.md)).
2. **Werk.** De werkdiepte in cm onder het maaiveld (standaard 125 cm), of er wordt geboord
   en tot welke diepte, en of het werk in de sleuf van bestaande kabels en leidingen of binnen
   bestaande funderingen ligt.
3. **Gegevens ophalen.** De kern bepaalt welke diensten de app bevraagt, in twee stappen:
   - eerst de gemeentegrenzen, de bebouwde kom (CBS-kernen), verharding en panden (BGT), de
     open registers van eerder onderzoek en de regionale kaarten;
   - daarna de open kaarten van de gemeenten op het werkgebied.
   Elk antwoord staat met bron en datum in het document.
4. **Toets.** De kern verdeelt het werkgebied op een fijn raster over de statussen en geeft
   per deel en per vlak een oordeel. De zwaarste is de conclusie.

## Het register

De open kaarten staan in `crates/ors-core/bibliotheek/oo.toml`: per gemeente of regio de
dienst, de lagen en de rol van elke laag (verdacht, vrijgegeven, onverdacht, of een
besliskaart), met de velden voor de verticale begrenzing of een vaste grens. Zonder velden
leest de kern de grens uit de omschrijving ("van 0,6 tot 2 m-mv", "vanaf maaiveld").

Een gemeente waarvan bekend is dat de kaart bestaat maar niet open is, staat onder
`gesloten` met een toelichting. Een nieuwe dienst: toevoegen in het register, testen met een
adres in de gemeente en de datum bij `getest` bijwerken.

Registers van private partijen staan er niet in.

## Statussen en uitkomst

| Status | Betekenis | Oordeel |
|---|---|---|
| verdacht | In een verdacht gebied van een open kaart | onderzoek als het werk tot in de verdachte laag reikt, anders geen |
| vrijgegeven | Vrijgegeven na opsporing | geen; onbekend als de vrijgave minder diep reikt dan het werk |
| onverdacht | Volgens de kaart onverdacht | geen |
| niet aangemerkt | De gemeente heeft een open kaart die hier niets aanwijst | aandacht: laat de gemeente het bevestigen |
| geen open kaart | Er is geen open kaart | onbekend, niet onverdacht: kaart opvragen of vooronderzoek |

Een vrijgave gaat voor een verdacht gebied, een verdacht gebied voor onverdacht. Bij een
boring telt de boordiepte: een verdachte laag onder de graafdiepte maar binnen de boordiepte
vraagt vervolgonderzoek.

## Advies

- **Verdacht:** een projectgebonden risicoanalyse op basis van het vooronderzoek van de
  gemeente, daarna waar nodig opsporing door een gecertificeerd bedrijf en vrijgave tot de
  werkdiepte. Bij een boring: de boorlijn vooraf vrijgeven tot de boordiepte.
- **Geen open kaart:** de kaart opvragen bij de gemeente; is die er niet, een historisch
  vooronderzoek volgens het certificatieschema.
- **Niet aangemerkt:** een schriftelijke bevestiging van de gemeente.
- Altijd: wat te doen bij een onverwachte vondst (werk stilleggen, niet aanraken, afzetten,
  politie bellen).

## Wat de quickscan niet doet

- Gemeenten zonder open kaart; daar is de status onbekend.
- De conclusie van eerder onderzoek: alleen de omtrek en het kenmerk zijn open.
- Gegevens over eerdere ruimingen; die zijn niet openbaar.
- Regels over ontplofbare oorlogsresten in het omgevingsplan.

## Editor en rapport

De tabs **Conclusie**, **Werkgebied** en **Bronnen** zijn gelijk aan die van de andere
quickscans. Daartussen staan **Werk en kaarten** (het werk, de kaart met de vlakken, de
verdeling van het werkgebied, de vlakken met diepte en oordeel en de gemeenten met de stand
van hun kaart) en **Eerder onderzoek en omgeving**.

Op papier staan de conclusie, het project en het werkgebied, het werk, de kaarten met de
verdeling en de vlakken, de toets, eerder onderzoek en omgeving, het advies, wat de quickscan
niet doet en de bevraagde bronnen.

## MCP

`quickscan_create` met `theme: "oo"`, `quickscan_read`, `quickscan_area_set`,
`quickscan_fetch` en `quickscan_status_set` zijn gedeeld met de andere quickscans. Voor OO
komt daar `oo_work_set` bij (werkdiepte, boring met boordiepte, bestaande kabels en
leidingen, funderingen).

## Opslag

Het document staat in `openaec::calcsheet::blad::quickscan` met `thema` `oo`: het werk, de gemeenten met de
stand van hun kaart, de vlakken met hun diepte en een vereenvoudigde omtrek, eerder
onderzoek, de omgeving, de verdeling van het werkgebied en de bevragingen met datum.
