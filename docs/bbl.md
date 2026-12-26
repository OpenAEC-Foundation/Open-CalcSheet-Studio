# Bbl-toets op ruimten

Een Bbl-toets op ruimten is een blad in het project (uit een eerder project of een eigen
template; de [bibliotheek met rapporten](rapporttemplates.md) maakt hiervan een rekenblad). Het toetst de ruimten van een
[oppervlakteberekening](oppervlakte.md) aan de eisen die het Besluit bouwwerken
leefomgeving (Bbl) stelt aan verblijfsgebied, verblijfsruimten, daglicht, luchtverversing en
vrije doorgang. De regels staan in de Rust-kern (`crates/ors-core/src/bbl.rs`), de
grenswaarden in een normpakket.

De toets is een hulpmiddel bij het ontwerp, geen gevalideerde toetsing voor een aanvraag:
controleer artikel en tabel in de geldende tekst van het Bbl.

## Gegevens per ruimte

Oppervlakte, hoogte, gebruiksfunctie en verblijfsobject komen uit de oppervlakteberekening.
Per ruimte vult u aan wat het Bbl extra vraagt:

| Gegeven | Betekenis |
|---|---|
| Verblijfsruimte | Ja of nee; op auto is elke ruimte met categorie verblijf een verblijfsruimte |
| Verblijfsgebied | De naam van het gebied waartoe de verblijfsruimte hoort. Ruimten met dezelfde naam vormen samen één verblijfsgebied, zoals woonkamer en open keuken; leeg is een eigen gebied |
| Sanitair | Geen, toilet, badruimte of toilet en bad; op auto afgeleid uit de naam ("toilet", "wc", "badkamer", "douche") |
| Kooktoestel | Een opstelplaats voor een kooktoestel; op auto een keuken, geen bijkeuken |
| Breedte | De kleinste breedte van de ruimte, in m |
| Lager deel | Het deel van de vloer met een vrije hoogte onder de hoogte van het verblijfsgebied, zoals onder een schuin dak; telt niet als verblijfsgebied |
| Daglicht | Het equivalent daglichtoppervlak A_e in m², rechtstreeks, of per raam met glasoppervlak boven 0,6 m, belemmeringsfactor C_b en reductiefactor C_u |
| Luchtverversing | De capaciteit in dm³/s; bij een keuken de afvoer |
| Doorgang | Vrije breedte × vrije hoogte van de toegang tot de verblijfsruimte |
| Opmerking | Eigen tekst, komt mee op papier |

**Het daglicht bepaalt u zelf.** Het equivalent daglichtoppervlak volgt uit NEN 2057:
glasoppervlak × belemmeringsfactor × reductiefactor. De tabellen van die norm zitten niet in
de app. Geef de A_e rechtstreeks op als u hem al hebt berekend, of per raam met de factoren
die u volgens de norm hebt bepaald. Een opgegeven A_e gaat voor de ramen; een raam zonder
factor maakt het daglicht van de ruimte onbekend.

## Wat wordt getoetst

**Per gebruiksfunctie** (per verblijfsobject):

- het aandeel verblijfsgebied in de gebruiksoppervlakte;
- de oppervlakte verblijfsgebied samen;
- minstens één grote verblijfsruimte met een minimale oppervlakte en breedte;
- per verblijfsgebied het daglicht: de som van de A_e van zijn ruimten tegen een aandeel van
  zijn oppervlakte.

**Per ruimte:**

- verblijfsruimte: oppervlakte, breedte, vrije hoogte, daglicht en doorgang;
- verblijfsruimte, toilet, badruimte en ruimte met kooktoestel: de luchtverversing. De eis
  is de grootste van wat de rollen vragen, bij een verblijfsruimte naar zijn oppervlakte.

Elke ruimte en elk onderdeel krijgt een oordeel: voldoet, voldoet niet, niet te bepalen of
niet van toepassing (een hal of berging zonder eis). De kleuren en woorden zijn die van het
[programma van eisen](pve.md).

**Ontbrekende gegevens geven "niet te bepalen", nooit "voldoet".** Zonder breedte, daglicht,
luchtverversing of doorgang, of zonder hoogte in de oppervlakteberekening, blijft dat deel
open. Ook de gebruiksfunctie is dan niet te bepalen.

## Normpakket

De grenswaarden komen uit een normpakket met onderwerp **Bbl-toets op ruimten**
(`bbl-ruimten`). Het ingebouwde pakket (`crates/ors-core/normen/bbl-ruimten-woonfunctie.toml`)
dekt **alleen nieuwbouw van een woonfunctie**. Ruimten van een andere gebruiksfunctie (kantoor,
bijeenkomst …) zijn niet te bepalen, met die reden erbij; een woning in hetzelfde project wordt
gewoon getoetst. Een ander of eigen pakket kiest u per project in de
[normenbibliotheek](normen.md). De bron van de waarden staat bij de toets en op papier.

## In 3D

Onder **Model en bouwplaats → Programma van eisen en Bbl-toets in 3D** kiest u een Bbl-toets;
**In 3D bekijken** in de toets doet hetzelfde. De ruimten (IfcSpace) uit het model krijgen de
kleur van hun oordeel, zoals bij het programma van eisen. Grijs is een ruimte waaraan het Bbl
hier geen eis stelt. Klik op een ruimte voor zijn rol en de redenen. Een ruimte heeft alleen
een kleur als hij uit het model in de oppervlakteberekening is overgenomen.

## Vaststellen

**Definitief** of **ingediend** kan pas als geen enkel oordeel meer "niet te bepalen" is. Dat
betekent dat de toets compleet is, niet dat het ontwerp voldoet.

## Afdruk en MCP

Op papier staan de status en het normpakket, per gebruiksfunctie de delen met het daglicht per
verblijfsgebied, per ruimte de delen met het gevraagde, het ontwerp en de toelichting, en de
opmerkingen.

Via MCP werkt een assistent met `bbl_create`, `bbl_read`, `bbl_space_set` en
`bbl_status_set`. `bbl_read` geeft ook `perSpace`: per ruimte het oordeel en de GlobalId,
zoals de 3D-weergave kleurt. Daglicht en luchtverversing vraagt de assistent aan de gebruiker
in plaats van ze te schatten.

## Opslag

Het blad bewaart zijn gegevens per ruimte in een eigen veld (`bbl` op het blad,
`openaec::calcsheet::blad::bbl` in het IFCX-bestand), met het oppervlakteblad waaraan getoetst wordt en de
status. De toetsing rekent de Rust-kern bij elke weergave opnieuw uit.
