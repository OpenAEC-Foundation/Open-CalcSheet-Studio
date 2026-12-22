# Energie (BENG)

Een energieblad is een blad in het project (uit een eerder project of een eigen
template; de [bibliotheek met rapporten](rapporttemplates.md) maakt hiervan een rekenblad). Het berekent de energieprestatie van een gebouw volgens
**NTA 8800**, met de maandmethode: BENG 1, 2 en 3 met hun grenswaarden, de
oververhittingsindicator TOjuli en het energielabel. De rekenkern is het werkruimtepakket
`packages/energie` (`@openaec/energie`); hij was eerst een losse app, Open Energy Studio, en
rekent hier ongewijzigd. Het blad bewaart het energiemodel in het IFCX-projectbestand, net
als de andere bladen.

De berekening is een hulpmiddel bij het ontwerp. Het is geen erkende
energieprestatieberekening en geen EP-registratie: voor een aanvraag of een label geldt de
berekening met een daarvoor erkend pakket.

## Het blad

Links staat de boom van het model: zones met hun vlakken, ramen en koudebruggen, de
constructies, de installaties en de hernieuwbare opwekking. In het midden het gekozen
scherm, rechts het voorbeeldpaneel met BENG 1, 2 en 3, of de eigenschappen van het onderdeel
dat in de boom gekozen is. De knoppen staan in de tab **Energie** van het lint:

| Groep | Knoppen |
|---|---|
| Project | Projectgegevens (naam, adres, gebruiksfunctie), Berekenen (naar de resultaten), Zones uit oppervlakte, Importeren |
| Gebouwschil | Zone, constructie, vlak, raam en koudebrug toevoegen, luchtdichtheid (qv;10) |
| Installaties | Verwarming, ventilatie, koeling en warm tapwater toevoegen |
| Hernieuwbaar | Zonnepanelen (PV) en zonneboiler toevoegen |
| Selectie | Het gekozen onderdeel bewerken of verwijderen |
| Weergave | Project, gebouwschil, resultaten, rapport, 3D-model, voorbeeldpaneel aan of uit |
| Gereedschap | U-waardecalculator, koudebrugcalculator, warmtepompdimensionering |
| Uitvoer | Afdrukvoorbeeld, rapport als HTML, IFC met BENG, IFC 3D-model, energie-uitwisselingsbestand, gebouwmodelbestand |

De uitkomst rekent bij elke wijziging opnieuw; ongedaan maken werkt zoals bij de andere
bladen.

## De berekening

**Maandmethode NTA 8800.** Per maand en per zone de warmte- en koudebehoefte uit
transmissie (vlakken, ramen, koudebruggen), ventilatie en infiltratie, zonnewinst per raam
(met helling, glasaandeel, belemmering en zonwering) en interne warmte, met de
benuttingsfactoren en het klimaat van De Bilt. Daarna de geleverde energie per installatie
(rendement of COP en dekkingsgraad, ventilatoren, verlichting en hulpenergie) en de opwekking
van PV en zonneboilers.

| Indicator | Betekenis | Eenheid |
|---|---|---|
| BENG 1 | Energiebehoefte voor verwarming en koeling per m² gebruiksoppervlakte | kWh/m²·jr |
| BENG 2 | Primair fossiel energiegebruik per m² gebruiksoppervlakte | kWh/m²·jr |
| BENG 3 | Aandeel hernieuwbare energie | % |
| TOjuli | Temperatuuroverschrijding in juli, per gevelrichting; het maximum telt | K |

**Grenswaarden.** De grenswaarden volgen uit de gebruiksfunctie (Bbl, artikel 4.149) en voor
BENG 1 uit de vormfactor A_ls/A_g. Een industriefunctie en een overige gebruiksfunctie hebben
geen BENG-eis: het blad toont dan de waarden zonder oordeel.

**TOjuli.** De eis van 1,20 K geldt voor een woonfunctie zonder actieve koeling. Een
woonfunctie met koeling en elke andere functie zijn vrijgesteld; het blad zegt waarom.

**Energielabel.** De labelklasse volgt uit BENG 2 en de gebruiksfunctie, van A+++++ tot G.

## Rekenhulpen

- **U-waardecalculator**: een constructie laag voor laag met dikte en λ, met R_si en R_se
  per soort vlak, de Rc en de U-waarde en een doorsnede.
- **Koudebrugcalculator**: een vereenvoudigde ψ-waarde voor acht soorten aansluitingen
  (gevel-vloer, gevel-dak, fundering, kozijn, buitenhoek, binnenwand, balkon), vergeleken met
  de forfaitaire waarde.
- **Warmtepompdimensionering**: het transmissie- en ventilatieverlies per zone bij de
  ontwerpbuitentemperatuur, en het vermogen dat de warmtepomp daarvoor nodig heeft.

## Zones uit de oppervlakteberekening

**Zones uit oppervlakte** maakt rekenzones uit een [oppervlakteberekening](oppervlakte.md)
van hetzelfde project: per verblijfsobject en gebruiksfunctie één zone. De
gebruiksoppervlakte is die van de oppervlakteberekening (zonder lage delen, schachten en
vides); het volume is de som van oppervlakte × hoogte van de ruimten. Buitenruimte en externe
berging liggen buiten de schil en tellen niet mee.

Heeft een ruimte geen hoogte, dan vraagt het venster met welke hoogte gerekend moet worden,
standaard 2,6 m, en de melding na afloop zegt hoeveel ruimten dat waren. Nieuwe zones komen
erbij. Een zone met dezelfde naam blijft zoals hij is, tenzij u **bijwerken** aanvinkt; dan
veranderen alleen oppervlakte, volume en hoogte. Vlakken, ramen, koudebruggen en de
luchtdichtheid blijven altijd staan.

## Bestanden van de losse app en uitwisseling

- **Importeren** in het lint van het energieblad leest een bestand van de losse app (`.oes`,
  `.oes.json`, ook in het formaat van de voorbeeldprojecten met `meta` en `project`) in het
  open blad. Een ouder bestand wordt bij het lezen bijgewerkt (gebruiksfunctie, ventilatie,
  ramen), zoals de losse app dat deed. Het leest ook een
  energie-uitwisselingsbestand (`.oesx`) of een gebouwmodelbestand van een extern pakket
  (`.epa`, `.zip` of het losse `.xml`). Heeft het blad al een model, dan vraagt de app eerst of
  het vervangen mag; ongedaan maken zet het terug. Kon de gebruiksfunctie niet exact uit het
  bestand worden bepaald, dan zegt een melding welke is gekozen.
- **Uitvoer**: het rapport als losse HTML, IFC met de BENG-uitkomst, het 3D-model als IFC,
  en het model als energie-uitwisselingsbestand of gebouwmodelbestand.

## Rapport

Het blad komt als hoofdstuk in het projectrapport en in het afdrukvoorbeeld:
projectgegevens, BENG 1, 2 en 3 met grenswaarde en oordeel, TOjuli met de reden van een
vrijstelling, het energielabel, de energieverdeling per post (per jaar, per m² en als aandeel)
en de maandwaarden.

## MCP

| Tool | Wat |
|---|---|
| `energy_create` | Een energieblad maken, leeg of met een model |
| `energy_read` | Het model en de BENG-samenvatting lezen |
| `energy_set` | Projectvelden en hele lijsten (zones, constructies, installaties, PV, ...) zetten; de rest blijft |
| `energy_calculate` | BENG 1, 2 en 3 met grenswaarde en oordeel, TOjuli, label, energieverdeling en maandwaarden |
| `energy_zones_from_areas` | Zones uit een oppervlakteberekening, met `dryRun`, `defaultHeightM` en `update` |

## Opslag

Het model staat op het blad in `energie`, in het bestand als `openaec::calcsheet::blad::energie`: het model
met versie en soort, zoals de losse app het opsloeg (`serializeProject`). Bij het lezen gaat
het door `deserializeProject`, zodat een ouder model wordt bijgewerkt; heen en terug is
verliesvrij. Het blad heeft geen rekentekst en geen invoer; `scripts/check-energie.mjs`
controleert de referentieprojecten, het heen en terug in IFCX, de zones uit de
oppervlakteberekening en de MCP-tools.

## Beperkingen

- Zomernachtventilatie is nog niet gemodelleerd; TOjuli is daardoor aan de veilige kant.
- Het klimaat is dat van De Bilt; er is geen keuze van klimaatgebied of kavelligging.
- De vormfactor volgt uit de gemodelleerde vlakken. Ontbreken er vlakken ten opzichte van de
  werkelijke geometrie, dan is de grenswaarde van BENG 1 strenger dan die van een volledige
  berekening.
- Installaties zijn vereenvoudigd tot een rendement of COP met een dekkingsgraad, zonder
  de volledige opwekkings- en distributiemodellen van de norm.
- De drie referentieprojecten in `packages/energie/referentie` liggen binnen de
  toleranties van de pakkettests (BENG 1 ±10 %, BENG 2 ±35 %, BENG 3 ±12 procentpunt), met de
  daar beschreven bekende afwijkingen.
