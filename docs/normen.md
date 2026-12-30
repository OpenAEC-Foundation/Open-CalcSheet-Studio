# Normenbibliotheek

De app rekent met **normpakketten**: per onderwerp de waarden en tabellen uit een norm of
richtlijn, met versie, uitgever, licentie en bronnen. De Rust-kern
(`crates/ors-core/src/normen.rs`) leest ze; de oppervlakteberekening en de toetsing van de
bouwplaats rekenen met het pakket dat het project kiest.

| Onderwerp | Ingebouwd pakket | Vereiste waarden en tabellen |
|---|---|---|
| `oppervlakte` | Meetregels gebruiksoppervlakte (openbare bronnen) | `min_hoogte_m`, `schacht_grens_m2`, `vide_grens_m2` |
| `bouwveiligheid` | Landelijke richtlijn bouw- en sloopveiligheid 2.15 | `hijs_gevel_factor`, `droge_blusleiding_hoogte_m`, `keet_afstand_m`, `boom_beschermzone_m`; tabel `bvz` (hoogte, zone) |
| `bbl` | Bbl, verblijfsgebied woonfunctie | `verblijfsgebied_aandeel`, `verblijfsgebied_min_m2`, `verblijfsruimte_min_m2` |
| `bbl-ruimten` | Bbl, ruimten van een nieuwe woonfunctie ([Bbl-toets op ruimten](bbl.md)) | verblijfsgebied, verblijfsruimte en grote verblijfsruimte, `daglicht_aandeel`, `daglicht_min_m2`, de luchtverversing per rol en de vrije doorgang |

De ingebouwde pakketten staan als TOML in `crates/ors-core/normen/` en bevatten alleen
openbare waarden.

## Eigen pakketten

Een eigen pakket is een TOML- of JSON-bestand in hetzelfde formaat; zie
[het sjabloon](voorbeelden/normpakket-oppervlakte.toml). Lees het in via **Module toevoegen →
Normpakketten → Eigen normpakket inlezen**. De kern controleert eerst of het compleet is:
een bekend onderwerp, alle vereiste waarden en tabellen, eindige getallen en een oplopende
eerste kolom in elke tabel. Een onvolledig pakket wordt geweigerd, met de reden.

Eigen pakketten blijven in de instellingen op deze computer en komen nooit in de
repository. Gebruikt een project een eigen pakket, dan gaat er een kopie mee in het
projectbestand (`openaec::calcsheet::normpakketten` op de projectknoop), zodat het project op elke computer
hetzelfde rekent. Met `document = { nummer, editie }` koppelt u het pakket aan uw eigen
norm-PDF in **Normbestanden**; de bibliotheek opent die dan met **Norm openen**.

## Keuze per project

In het venster **Normpakketten** (linttab Rapporten en Requirements) kiest u per onderwerp het pakket; daar
staat ook de normenbibliotheek.
Zonder keuze geldt het ingebouwde. Onder elke berekening staat met welk pakket en welke
versie is gerekend.

## MCP

`norms_list` toont de pakketten en de keuze, `norms_set` kiest een pakket voor een
onderwerp en `norms_import` leest een eigen pakket in uit de tekst die de gebruiker geeft.
