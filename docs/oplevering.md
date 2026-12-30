# Opleverdossier

Een opleverdossier is een blad in het project (uit een eerder project of een eigen
template; de [bibliotheek met rapporten](rapporttemplates.md) maakt hiervan een rekenblad). Het houdt per bouwdeel bij
welke documenten, keuringen en metingen bij de oplevering horen, voor wie ze zijn en hoe ver
ze zijn. De regels staan in de Rust-kern (`crates/ors-core/src/oplevering.rs`).

## Samenstellen

Een nieuw dossier wordt bij het openen samengesteld uit drie bronnen:

1. **De bibliotheek** `crates/ors-core/bibliotheek/oplevering.toml`. Ruim veertig stukken in
   eigen woorden, zoals:
   - het proces-verbaal van oplevering;
   - de gereedmelding en de verklaring van de kwaliteitsborger;
   - revisietekeningen;
   - de paalregistratie;
   - het inregelrapport van de ventilatie;
   - de keuring van de elektrische installatie;
   - het energielabel;
   - het onderhoudsplan.

   Elk stuk heeft voorwaarden, net als de plancomponenten:
   - op projectgegevens: de gevolgklasse volgens de Wet kwaliteitsborging, of de
     opdrachtgever een particulier is, werk op het water, sloop;
   - op feiten uit het model: dakranden, of er een model is;
   - op IFC-klassen: palen, kozijnen, liften. De elementen van die klassen worden aan het
     stuk gekoppeld.
2. **Het bestek.** Per bestekparagraaf van een bouwdeel die van toepassing is, een stuk met de
   productinformatie, garanties en onderhoudsvoorschriften van wat erin is verwerkt. Het stuk
   volgt de toepasselijkheid van de paragraaf en neemt zijn koppelingen met het model over.
3. **Het [programma van eisen](pve.md).** Elke eis die bij de oplevering wordt getoetst, wordt
   een verplicht stuk: het bewijs dat aan de eis is voldaan.

Waar een gegeven ontbreekt, blijft het stuk "nog te beslissen". De editor stelt de vragen die
dat oplossen. Een antwoord op een projectgegeven werkt meteen door in het hele dossier.

**Bijwerken uit project** stelt opnieuw samen:
- nieuwe stukken komen erbij;
- de toepasselijkheid volgt de nieuwe gegevens;
- status, uitslag, bewijs, opmerkingen, eigen stukken en een zelf gekozen toepasselijkheid
  blijven staan, net als titels en omschrijvingen die u aanpaste.

Een stuk waarvan de bron verdwenen is, verdwijnt alleen als er niets mee gedaan is.

## Per stuk

| Veld | Betekenis |
|---|---|
| Soort | Tekening, berekening, productinformatie, garantie, keuring, meting, verklaring, handleiding, onderhoud, foto's of overig |
| Voor | Opdrachtgever, bevoegd gezag, beheerder |
| Verplicht | Hoort er in ieder geval bij als het van toepassing is |
| Status | Ontbreekt, aangevraagd, ontvangen, gecontroleerd |
| Uitslag | Bij een keuring of meting: goedgekeurd, met voorbehoud, afgekeurd |
| Bewijs | Een PDF die als blad in het project komt, of een verwijzing (pad, link, kenmerk) |
| Verantwoordelijke, datum, opmerking | Wie het levert, wanneer, en wat er nog speelt |

Het overzicht telt per bouwdeel en per ontvanger hoeveel stukken gecontroleerd zijn. Meldingen:
- een afgekeurde keuring;
- een keuring met voorbehoud;
- een gecontroleerd stuk zonder uitslag;
- verplichte stukken die nog open zijn;
- ontvangen stukken zonder bewijs.

## Vaststellen

**Definitief** of **ingediend** kan pas als:
- van elk stuk beslist is of het nodig is;
- elk verplicht stuk dat van toepassing is, gecontroleerd is;
- geen keuring is afgekeurd.

## Afdruk en MCP

Op papier staan:
- de stand en de aandachtspunten;
- het overzicht per bouwdeel;
- per bouwdeel de stukken met soort, ontvanger, status, uitslag en bewijs.

Via MCP werkt een assistent met deze tools:
- `handover_create`, `handover_read`;
- `handover_item_set`, `handover_recompose`, `handover_status_set`.

De assistent zet geen stuk op "gecontroleerd": dat doet de gebruiker na het nakijken.
