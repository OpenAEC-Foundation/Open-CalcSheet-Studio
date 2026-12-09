# Plannen, model en bouwplaats

Dit hoort bij de extensie Requirements (zie [requirements.md](requirements.md)). Drie
samenhangende delen:

- **Projectgegevens:** de gegevens van het project in Open CalcSheet Studio, aangevuld met wat
  de plannen vragen.
- **Model en bouwplaats:** het IFC-model van het bouwwerk in 3D, met daaromheen de inrichting van de bouwplaats.
- **Plannen:** BLVC-plan, V&G-plan en bestek, als bladen in het project. Ze zijn opgebouwd uit componenten uit een bibliotheek.

Alles wordt in het projectbestand (IFCX) bewaard: het IFC-bestand zelf, de afgeleide feiten, de bouwplaatsobjecten met hun IFC-klasse en de plannen met hun eigen uitwerking.

## Projectgegevens

Een plan vraagt wat het nodig heeft (aannemer, start en oplevering, werktijden, werk op of aan
het water, bestaande bouw, sloop, mensdagen, de V&G-coördinatoren en dergelijke). Het antwoord
op zo'n vraag in de editor van het plan gaat naar de projectgegevens, zodat een volgend plan
het niet opnieuw vraagt.

Overnemen uit ERPNext en het zoeken van een adres bij de Locatieserver horen nog niet bij de
extensie (zie [requirements.md](requirements.md), "Volgt"). Een AI-assistent kan
projectgegevens wel via MCP doorgeven (`requirements_project_set`).

## Model en bouwplaats

De tab **Bouwplaats** van het scherm **Model** (in de projectboom; ook te openen met **Model en bouwplaats** in de bibliotheek Rapporttemplates, groep Project) toont het IFC-model in 3D (web-ifc) met de bouwplaats eromheen. Het model is het model dat aan het project gekoppeld is: koppel het in een van de twee tabs, zie [projectmodel.md](projectmodel.md#eén-model-twee-tabs). Een model in landelijke coördinaten krijgt een oorsprong, afgerond op 100 m. De Rust-kern leidt uit de elementen de volgende feiten af:

- hoogte en aantal bouwlagen;
- of er een kelder is;
- omtrek en footprint;
- het grootste hijsbare element;
- dakranden en open vloersparingen;
- aantallen per IFC-klasse.

Zonder model vult u de bouwhoogte zelf in.

Met een [programma van eisen](pve.md#in-3d) erbij kleurt de weergave de ruimten van het model
naar hun oordeel.

**Bouwplaatsobjecten**, elk met de IFC-klasse tussen haakjes:

- torenkraan, mobiele kraan en kraanschip (`IfcTransportElement`);
- bouwlift;
- steiger;
- hekwerk (`IfcRailing` FENCE);
- poort;
- keet;
- container;
- silo;
- opslag en laad- en losplaats (`IfcSpatialZone`);
- route;
- verkeersmaatregel;
- bouwbord;
- boom (`IfcGeographicElement`);
- brandkraan;
- aggregaat;
- ponton;
- een eigen zone.

Plaats een object door het te kiezen en op het maaiveld te klikken. Een lijn, zoals hekwerk of een route, teken je door punten te klikken en dan op **Klaar** te drukken. Een gekozen object versleep je in 3D of zet je met de velden op zijn plek.

**Toetsing.** Bron: Landelijke richtlijn bouw- en sloopveiligheid 2.15, §6.2 en tabel 1. De tabel en de andere waarden staan in de [normenbibliotheek](normen.md) (onderwerp `bouwveiligheid`); een project kan een ander pakket kiezen.

- **Bouwveiligheidszone (BVZ):** volgt tabel 1 bij de bouwhoogte. Een tussenliggende hoogte rondt af naar de hogere zone. Boven 300 m is de zone niet te bepalen. De zone ligt als contour rond het bouwwerk.
- **Per kraan:**
  - draaicirkel: de gieklengte;
  - hijszone: de grootste afmeting van de last;
  - hijsgebied: de hijszone plus de BVZ bij de hijshoogte, met een derde van die BVZ extra bij hijsen langs een gevel;
  - valgebied: de draaicirkel plus de halve last plus de BVZ bij de hijshoogte.
- **Meldingen:**
  - geen gesloten hekwerk;
  - BVZ buiten het hekwerk;
  - kraan buiten de afscheiding;
  - draaicirkel buiten de afscheiding, wat zwenkbegrenzing vraagt;
  - keet binnen 5 m van de gevel;
  - opslag binnen de beschermzone van een boom;
  - een droge blusleiding bij een bouwhoogte boven 20 m.

## Plannen

Voeg een plan toe met een template uit de [bibliotheek Rapporttemplates](rapporttemplates.md):
**BLVC-plan**, **V&G-plan** of **Bestek**, of samen in **Uitvoering** en **Bestek en oplevering**. Het blad komt meteen in het project; de vragen
die de bibliotheek heeft, staan in de editor van het plan. Een nieuw plan wordt samengesteld
uit zijn bibliotheek (in de Rust-kern, `crates/ors-core/bibliotheek/` in de repository van
Open Requirements Studio):

| Bibliotheek | Inhoud |
|---|---|
| `blvc.toml` | Algemeen, bereikbaarheid, leefbaarheid, veiligheid, communicatie, tekeningen; ook werk op het water (kraanschip, nautische toestemming, BVZ op de kade) |
| `vg.toml` | Arbobesluit afdeling 2.5: organisatie, ontwerpkeuzes, risico-inventarisatie per fase, uitvoering en dossier |
| `bestek.toml` | Eigen paragrafen per bouwdeel (omschrijving, materialen, uitvoering, oplevering); geen licentieplichtige standaardteksten. Een bestek opent in de [bestekstool](bestek.md), met nummering en een staat van hoeveelheden |

Per component:

- **Toepasselijkheid** (ja, n.v.t. of ?): volgt uit voorwaarden op feiten en projectgegevens. Wat niet te beslissen is, blijft `?` en levert een vraag op.
- **Tekst:** met invulvelden. U kunt de tekst aanpassen; de plaatshouders blijven werken.
- **Verantwoordelijke**.
- **Status:** open, voorstel, concept, gecontroleerd of definitief.
- **Herkomst:** bibliotheek, regel, AI of gebruiker.
- **Koppelingen:** met bouwplaatsobjecten en IFC-elementen. Een V&G-risico op een dakrand hangt zo aan de dakelementen in het model.

**Opnieuw samenstellen** voegt nieuwe bibliotheekonderdelen toe en past de regels opnieuw toe. Uw eigen tekst, ingevulde velden, handmatige keuzes en gecontroleerde onderdelen blijven staan. Een plan kan pas op **definitief** of **ingediend** als:

- geen onderdeel meer onbekend is;
- geen vragen meer openstaan;
- elk onderdeel dat van toepassing is, is gecontroleerd.

De afdruk toont openstaande punten altijd. Een BLVC-plan neemt de bouwplaatsinrichtingstekening op, op schaal, met de kraantabel.

## AI-assistent

De MCP-server van de app heeft tools voor plannen en bouwplaats:

- `requirements_context`
- `requirements_project_set`
- `site_object_set`, `site_settings_set`, `site_object_remove`
- `plan_library`, `plan_create`, `plan_read`, `plan_component_set`
- `plan_questions`, `plan_answer`, `plan_status_set`, `plan_recompose`

De werkwijze van de assistent:

1. leest de context;
2. maakt het plan;
3. vult in wat zeker is;
4. stelt een bouwplaatsinrichting voor;
5. stelt de gebruiker de overige vragen, een paar tegelijk.

Wat de assistent schrijft, krijgt herkomst `ai` en blijft een voorstel tot de gebruiker het controleert.

## Rekenkern

De regels staan één keer in Rust, in de repository van Open Requirements Studio
(`crates/ors-core`: `plan.rs`, `bouwplaats.rs`, `feiten.rs`, `bibliotheek.rs`, met `api.rs` als
JSON-ingang). `crates/ors-wasm` compileert ze naar WebAssembly; deze app neemt die bouw
ongewijzigd over in `packages/desktop/src/requirements/orsKernWasm.ts` (zie
[requirements.md](requirements.md)). De controle hier:

```bash
node scripts/check-plannen.mjs
```
