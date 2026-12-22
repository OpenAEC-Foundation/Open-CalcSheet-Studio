# Stikstof-quickscan

De stikstof-quickscan geeft vroeg in een project antwoord op de vraag of de bouw stikstof
neerlegt op Natura 2000-gebieden, en dus of de officiële depositieberekening of een
vergunning voor een Natura 2000-activiteit nodig is. Hij rekent de uitstoot van het
materieel en het transport tijdens de bouw uit, zoekt de Natura 2000-gebieden binnen 25 km
met hun stikstofgevoelige habitats, schat de depositie en geeft per gebied een oordeel.

De quickscan is indicatief. Beslissend is de officiële depositieberekening met het
wettelijk voorgeschreven rekeninstrument; het rapport bevat de invoer daarvoor.

## Werkwijze

1. **Werkgebied.** Een cirkel om het adres uit de projectgegevens (`rd_x`, `rd_y`),
   standaard met een straal van 25 m, of het kadastrale perceel op dat adres. Via de
   AI-assistent kan ook een eigen omtrek in RD worden gezet. De coördinaten van de plek vult u
   in op de tab Werkgebied (**Coördinaten vastleggen**); ze gaan als `rd_x` en `rd_y` naar de
   projectgegevens en gelden dan voor elke quickscan in het project.
2. **Inzet.** Het materieel (machinesoort, vermogen, Stage, draaiuren), het transport
   (voertuigklasse, bewegingen, kilometers tot het verkeer opgaat in het gewone verkeer,
   euroklasse) en eigen bronnen, zoals verkeer en installaties in de gebruiksfase. Een nieuw
   blad begint met een sjabloon: nieuwbouw, een groter project of verbouw, gekozen uit de
   projectgegevens. Onderdelen voor sloop en een paalfundering vallen weg als die gegevens
   op "nee" staan. Het sjabloon is een schatting; vervang het door de planning van de
   aannemer.
3. **Gegevens ophalen.** De app bevraagt open kaartdiensten en bewaart elk antwoord met bron
   en datum:
   - de begrenzing van de Natura 2000-gebieden (RVO via PDOK);
   - per gebied of het stikstofgevoelige natuur bevat, en het bevoegd gezag (RIVM);
   - het dichtstbijzijnde stikstofgevoelige habitattype in de dichtstbijzijnde gebieden
     (habitattypenkaart van BIJ12);
   - de totale stikstofdepositie op dat habitat (RIVM, 1 x 1 km), voor de overschrijding
     van de kritische depositiewaarde (KDW).
4. **Toets.** De kern rekent de uitstoot uit, de indicatieve depositie op het habitat (of op
   de grens van het gebied als er geen habitat is gevonden) en het oordeel per gebied. Het
   zwaarste oordeel is de conclusie.

## Rekenregels

- **Uitstoot per draaiuur** volgt TNO 2022 R10527v2: Stage V uit tabel D, anders tabel B
  (per kW) maal het vermogen; Stage II tot en met IIIB is Stage V maal 1,85 voor NOx en
  gedeeld door 16 voor NH3; een onbekende Stage telt met het vlootgemiddelde van 2021
  (tabel C); elektrisch materieel stoot niets uit. Voertuigen met een hulpfunctie
  (betonpomp, betonmixer, kraanwagen) rekenen met de uurwaarden van tabel G en H. Een
  verreiker staat niet in de TNO-tabellen en telt als ruw terrein heftruck.
- **Transport** rekent met de emissie per kilometer van tabel G (vlootgemiddelde) of H
  (Euro 6/VI) per voertuigklasse, maal bewegingen en kilometers per beweging (standaard 2 km).
- **Per jaar.** De officiële berekening telt de uitstoot per jaar. Een bouw korter dan een
  jaar valt in één jaar; een langere bouw wordt gelijk over de jaren verdeeld.
- **Depositie** komt uit de depositie per kilogram naar afstand van het RIVM (briefrapport
  2021-0115), logaritmisch geïnterpoleerd, met alle uitstoot op het punt van het werkgebied
  dat het dichtst bij ligt. De bovengrens is de bovenkant van de bandbreedte maal 2.
- **Oordeel per gebied:**
  - *vergunning* als het werkgebied in het gebied ligt, of de centrale waarde ten minste
    0,005 mol/ha/jr is op stikstofgevoelig habitat waar de KDW (mogelijk) wordt overschreden;
  - *berekening* als de bovengrens ten minste 0,005 is, of de gevoelige natuur binnen 1 km
    ligt;
  - *geen* in alle andere gevallen, en voor gebieden zonder stikstofgevoelige natuur.
- **KDW** per habitattype uit Van Dobben e.a. (2012). Een code zonder exacte KDW krijgt de
  laagste van de subtypen met dezelfde stam.

De tabellen staan in `crates/ors-core/bibliotheek/stikstof/` (emissiefactoren, depositie
naar afstand, KDW per habitattype); het juridische kader en de sjablonen in
`crates/ors-core/bibliotheek/stikstof.toml`. De logica staat in
`crates/ors-core/src/quickscan/stikstof.rs`, de meetkunde in RD in `quickscan/geo.rs`.

## Wat de quickscan niet doet

- De officiële depositieberekening. Die gaat alleen met een eigen account; de knop
  **Invoer officiële berekening** levert de bronnen met jaaruitstoot en ligging als CSV.
- Depositie per hexagoon van 1 ha met de werkelijke bronkenmerken en meteorologie.
- Stikstofgevoelige leefgebieden van soorten (Lg-codes): alleen de habitattypenkaart wordt
  bevraagd.
- De gebruiksfase, tenzij die als eigen bron is ingevoerd.

Het rapport noemt deze punten altijd, met het juridische kader per datum.

## Editor en rapport

Het blad heeft vijf tabs: **Conclusie** (oordeel, bevindingen, advies, eigen toelichting),
**Werkgebied** (adres of perceel op de luchtfoto, en de uitvoeringsperiode), **Materieel en
transport**, **Natura 2000** (kaart en tabel per gebied) en **Bronnen en kader**. Het lint van
de module heeft *Gegevens ophalen*, *Perceel als werkgebied*, *Adres als werkgebied*, regels
toevoegen, het afdrukvoorbeeld en de CSV-export.

Op papier staan de conclusie, het project en het werkgebied met kaart, de uitstoot per fase
en per regel, de Natura 2000-gebieden met kaart en tabel, de toets, het advies, het
juridische kader, de beperkingen, de invoer voor de officiële berekening en de bevraagde
bronnen. De kaarten staan in RD op de achtergrondkaart en de luchtfoto van PDOK.

Een regel uit het sjabloon die u wijzigt, wordt een eigen regel: een ander sjabloon laat
hem staan. Opnieuw ophalen laat de inzet en de eigen toelichting staan; een ander
werkgebied maakt de opgehaalde gegevens ongeldig.

## MCP

`quickscan_create` (met `fetch: true` meteen ophalen), `quickscan_read`,
`quickscan_area_set` (adres, perceel of eigen omtrek), `quickscan_fetch`,
`nitrogen_item_set` en `nitrogen_item_remove` (materieel, transport, eigen bronnen),
`nitrogen_settings_set` (sjabloon, standaard-Stage en -euroklasse, rijafstand, bouwjaren,
toelichting), `nitrogen_catalog`, `nitrogen_input_export` en `quickscan_status_set`.

## Opslag

Een quickscanblad heeft `templateId` `quickscan` en bewaart zijn document in
`openaec::calcsheet::blad::quickscan`: het thema, het werkgebied, de inzet, de opgehaalde gebieden met
vereenvoudigde omtrekken, de bevragingen met datum, de toelichting, de status en de
revisies. Vaststellen (definitief of ingediend) kan pas als het werkgebied er is, de
gegevens zijn opgehaald, geen bevraging is mislukt en de inzet compleet is.
