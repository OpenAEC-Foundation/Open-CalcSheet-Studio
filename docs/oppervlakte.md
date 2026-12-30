# Oppervlakteberekening

Een oppervlakteberekening is een blad in het project (uit een eerder project of een eigen
template; de [bibliotheek met rapporten](rapporttemplates.md) maakt hiervan een rekenblad). De ruimten komen uit het IFC-model of voert u zelf in. De
Rust-kern (`crates/ors-core/src/oppervlakte.rs`) rekent de maten uit per ruimte, bouwlaag,
gebruiksfunctie en verblijfsobject:

| Maat | Wat de app telt |
|---|---|
| BVO | Per bouwlaag: de bovenkant van de vloeren in het model, of uw eigen opgave. Ontbreekt die, dan is de BVO "niet bekend"; hij wordt nooit uit andere maten geschat. |
| GO | Verblijfs-, overige, verkeers-, technische en gemeenschappelijke ruimten. Niet mee: delen lager dan 1,5 m, liftschachten, vides en trapgaten vanaf 4 m², schachten en vrijstaande constructies vanaf 0,5 m². Afgerond zoals IPLO aangeeft. |
| NVO | Als GO, plus externe bergruimte. |
| VVO | Indicatief: verblijfs-, overige en verkeersruimten binnen het object. |
| Buitenruimte, externe berging | Apart, zoals de meetinstructie voor woningen het doet. |
| BAG | Per object: de GO in hele m², minimaal 1, zonder gedeelde ruimten. |

De regels staan in eigen woorden, naar openbare bronnen: de stappen voor de
gebruiksoppervlakte bij het Bbl (IPLO), de Meetinstructie Gebruiksoppervlakte Woningen
(Waarderingskamer) en de BAG-catalogus. De grenswaarden en de Bbl-waarden komen uit de
[normenbibliotheek](normen.md) (onderwerpen `oppervlakte` en `bbl`); een project kan er
een eigen pakket voor kiezen. Teksten uit betaalde normen staan niet in de repository.

## Ruimten uit het IFC-model

**Ruimten uit model overnemen** leest de ruimten (IfcSpace) van het model in *Model en
bouwplaats*:

- oppervlakte: `NetFloorArea` uit `Qto_SpaceBaseQuantities` (of `BaseQuantities`) als die er
  is, anders de vloer van de ruimtevorm;
- bouwlaag via de ruimtelijke structuur, verblijfsobject via een `IfcZone`;
- buitenruimte via `Pset_SpaceCommon.IsExternal`, en anders een voorstel voor de categorie uit
  naam, LongName en ObjectType (woonkamer → verblijf, hal → verkeer, meterkast → technisch,
  vide → vide …); ruimten zonder functie erven die van hun object;
- de vloer als vlakken voor de oppervlaktetekening.

Wat u zelf aanpast (naam, categorie, functie, object, oppervlakte, BVO) blijft staan bij een
nieuwe import. Ruimten die niet meer in het model staan, blijven zichtbaar als vervallen en
tellen niet mee.

Let op: een ruimte uit een model is netto tussen zijn wanden gemeten. De gebruiksoppervlakte
volgens de meetregels telt niet-dragende binnenwanden mee en ligt daardoor wat hoger; de app
meldt dat bij elke berekening met modelruimten.

## Meldingen en Bbl

De berekening meldt ruimten zonder categorie of oppervlakte, ruimten lager dan 1,5 m zonder
opgegeven laag deel, bouwlagen zonder BVO en ruimten die samen groter zijn dan de BVO. Per
woning toetst ze indicatief het aandeel verblijfsruimte (Bbl art. 4.163 lid 2: minstens 55%
verblijfsgebied) en de grootste verblijfsruimte (art. 4.164: minstens 11 m²). "Indicatief",
omdat het verblijfsgebied zelf nog niet wordt bepaald; die toets komt in de Bbl-toetsroute.

Vaststellen (definitief of ingediend) kan pas als elke ruimte een categorie en oppervlakte heeft
en van elke bouwlaag met ruimten de BVO bekend is.

## Afdruk en MCP

Op papier: de totalen per bouwlaag en per object, en per bouwlaag de oppervlaktetekening met
de ruimtestaat. Via MCP: `areas_create`, `areas_read`, `areas_import`, `areas_space_set`,
`areas_storey_set` en `areas_status_set`.
