# Extensie Requirements

Requirements brengt de modules van Open Requirements Studio naar Open CalcSheet Studio: eisen,
plannen, toetsen en quickscans die bij een bouwproject horen naast de constructieve
berekening. Elke module is een eigen bladsoort in het project. Hij wordt opgeslagen in
hetzelfde IFCX-bestand, staat in de geschiedenis (ongedaan maken en opnieuw), drukt af en
komt in het rapport zoals elk ander blad.

## Openen

Rapporten komen uit de bibliotheek: **Rapport toevoegen** op de linttab **Rapporten en
Requirements** (zie [rapporttemplates.md](rapporttemplates.md)). Alles wat daaruit komt, is een
gewoon rekenblad: een programma van eisen, een stikstofberekening, een V&G-plan. De bladsoorten
hieronder hebben een eigen formulier. Ze openen en werken in projecten die ze al hebben, en een
eigen template kan ze nog maken, maar de bibliotheek maakt ze niet meer. Het lint heeft geen eigen tab Requirements; een open
Requirements-blad krijgt wel een tab met de knoppen van die module (importeren, vaststellen,
**Bewaar als template** en dergelijke).

| Bladsoort | Wat | Documentatie |
|---|---|---|
| Oppervlakteberekening | oppervlakten per ruimte, bouwlaag, gebruiksfunctie en verblijfsobject | [oppervlakte.md](oppervlakte.md) |
| Programma van eisen | eisen per ruimtesoort, getoetst aan een oppervlakteberekening | [pve.md](pve.md) |
| Bestek | bestek met nummering, staat van hoeveelheden en bestekschrijver | [bestek.md](bestek.md) |
| Bbl-toets op ruimten | de ruimten van een oppervlakteberekening getoetst aan het Bbl | [bbl.md](bbl.md) |
| Quickscans: stikstof, archeologie, ontplofbare oorlogsresten, bodem, ecologie | een quickscan van de omgeving met dat thema | [stikstof.md](stikstof.md), [archeologie.md](archeologie.md), [oo.md](oo.md), [bodem.md](bodem.md), [ecologie.md](ecologie.md) |
| BLVC-plan, V&G-plan | een plan uit de bibliotheek, met vragen en de bouwplaats | [plannen.md](plannen.md) |
| Energie (BENG) | BENG 1, 2 en 3, TOjuli en het energielabel (NTA 8800) | [energie.md](energie.md) |
| Opleverdossier | de stukken van het opleverdossier per bouwdeel | [oplevering.md](oplevering.md) |

Onder **Project** in dezelfde bibliotheek staan **Model en bouwplaats** (het IFC-model van het
bouwwerk in 3D met de inrichting van de bouwplaats; één scherm per project, geen blad, zie
[plannen.md](plannen.md#model-en-bouwplaats)) en **Normpakketten** (venster: per onderwerp het
normpakket kiezen, zie [normen.md](normen.md)).

Een AI-assistent bereikt dezelfde modules met 69 MCP-tools (zie [mcp.md](mcp.md#tools)),
waaronder `requirements_templates_list` en `requirements_template_apply`. Ze draaien alleen in
de app, niet in de rekendienst.

## De kern

De regels van de modules staan in Rust, in de repository van Open Requirements Studio
(`crates/ors-core`). Waar de documentatie van een module naar `crates/…` verwijst, is dat die
repository. `crates/ors-wasm` bouwt er WebAssembly van; deze app neemt die bouw ongewijzigd
over als `packages/desktop/src/requirements/orsKernWasm.ts` (ongeveer 7 MB, met
`requirements/kern.ts` als ingang en `requirements/typen.ts` voor de typen). Bijwerken gaat
door die twee bestanden opnieuw over te nemen uit een bouw van de kern; draai daarna de
controles hieronder.

De kern laadt niet bij het starten van de app. `requirements/kernOpAfroep.ts` laadt hem op de
achtergrond zodra het project een Requirements-blad heeft of het scherm Model en bouwplaats
opengaat. Een project zonder Requirements laadt hem dus nooit. De editors en afdrukken wachten
tot hij er is.

Het energieblad rekent niet met deze kern maar met het werkruimtepakket `packages/energie`
(`@openaec/energie`), dat met de kern van het project mee wordt gebouwd.

## Wat er in gedeelde bestanden van de app is veranderd

Alleen toevoegingen; bestaande vormen blijven gelijk en een ontbrekend veld krijgt een
standaardwaarde, zodat een oud project en een draaiende app (HMR) blijven werken.

- **Projectbestand (core, `ifcx/namespace.ts`, `ifcx/document.ts`):** zeven bladattributen
  (`openaec::calcsheet::blad::plan`, `…::oppervlakte`, `…::pve`, `…::bbl`, `…::energie`, `…::oplevering`,
  `…::quickscan`), de soorten van die bladen in `openaec::calcsheet::blad`, de bouwplaats als knoop
  `openaec::calcsheet::bouwplaats` onder de site met objecten `openaec::calcsheet::bouwplaats::object`, en
  `openaec::calcsheet::normpakketten` op de projectknoop.
- **Projectstore:** de velden `plan`, `oppervlakte`, `pve`, `bbl`, `energie`, `oplevering` en
  `quickscan` op een blad, `bouwmodel` en `normpakketten` op het project, met hun acties
  (`voeg…Toe`, `zet…`, `zetBouwmodel`, `kiesNormpakket`). Ze lopen mee in de geschiedenis,
  in het bewaren tussen sessies, in nieuw, openen en opslaan.
- **Lint:** de tab Rapporten en Requirements met Rapport toevoegen en Normpakketten
  (`components/ribbon/RapportenTab.tsx`), en een tab per open module (`store/moduleLint.ts`).
- **Rapport toevoegen:** de bibliotheek met rapporten
  (`requirements/templates/`), en de eigen templates in de instellingen van de app
  (`requirementsRapporttemplates`).
- **Werkruimte (`App.tsx`):** een Requirements-blad opent in zijn editor, Model en bouwplaats
  als eigen scherm, en het venster Normpakketten. Er zijn geen hooks aan `App` toegevoegd.
- **Projectboom (`ProjectBrowser.tsx`):** een Requirements-blad krijgt een eigen icoon en
  zijn soort in de tooltip.
- **Afdruk:** de zeven soorten in `bladSoorten.tsx` (zie [bladsoorten.md](bladsoorten.md#requirements)).
- **MCP:** `McpRequirements` in de omgeving, de tools in `mcp/tools/` en in de lijst van de
  rekendienst als niet gedeeld.
- **Bouw:** `packages/energie` als werkruimte; `dev`, `build`, `check` en de workflows bouwen
  het na de core.

## Botsingen met bestaand werk

In andere takken van deze app staan een scherm **Model** (de constructieve modellen uit IFC,
`MODEL_ID = "__model__"`, `modellen` in de store) en een bladsoort **Eisen**
(`openaec::calcsheet::blad::eisen`). Requirements neemt die niet over en botst er niet mee:

- **Model en bouwplaats** heet hier `bouwmodel` (store `bouwmodel`, `zetBouwmodel`,
  `BOUWMODEL_ID = "__bouwmodel__"`, `store/bouwmodel.ts`) en staat in het IFCX als
  `openaec::calcsheet::bouwplaats` in plaats van `openaec::calcsheet::model`. Het blijft een eigen scherm naast het
  scherm Model; samenvoegen kan later, als beide op main staan.
- **Normpakketten** heten `normpakketten` (store, `store/normpakketten.ts`,
  `openaec::calcsheet::normpakketten`), zodat ze niet verward worden met de normen van de rekenbladen.
- **Programma van eisen** is een eigen soort (`pve`, `openaec::calcsheet::blad::pve`) naast het blad Eisen:
  het PvE toetst ruimten aan eisen per ruimtesoort, het blad Eisen toetst rekenuitkomsten.
- Een bestand uit Open Requirements Studio met `openaec::calcsheet::model` of `openaec::calcsheet::normen` wordt nog
  gelezen.

## Quickscans en externe diensten

De quickscans halen openbare kaartgegevens op, rechtstreeks vanuit de app en alleen als de
gebruiker op ophalen drukt (of een assistent `quickscan_fetch` roept). Er gaat alleen een
werkgebied (coördinaten) mee, geen projectgegevens. Ze zijn ongewijzigd overgenomen.

| Thema | Diensten |
|---|---|
| Alle | PDOK: kadastrale kaart (perceel als werkgebied), luchtfoto en achtergrondkaart |
| Stikstof | PDOK (Natura 2000-begrenzing van RVO), RIVM (stikstofgevoelige gebieden, totale depositie), BIJ12 (habitattypenkaart) |
| Archeologie | PDOK (ruimtelijke plannen), ruimtelijkeplannen.nl (planregels), RCE (AMK, rijksmonumenten, onderzoeksmeldingen, verwachtingskaart, gemeentelijke wegwijzer) |
| Ontplofbare oorlogsresten | PDOK (gemeentegrenzen, bebouwde kom, BGT), open OO-kaarten van gemeenten en regio's (kaartdiensten van die gemeenten), open registers van eerder onderzoek |
| Bodem | Bodemloket, PDOK (Wkpb, BRO-bodemkaart, grondwaterspiegeldiepte, BGT, BAG), bodemkwaliteitskaarten, BRO (geotechnische boringen), provinciale bodemlagen |
| Ecologie | PDOK en BIJ12 (Natura 2000, Natuurnetwerk Nederland, ganzenrustgebieden), provinciale natuurlagen, BGT en BAG, GBIF (open waarnemingen) |

De precieze adressen staan in `requirements/quickscan/bronnen.ts` en, per gemeente, in de
bibliotheek van de kern. Het rapport noemt per bevraging de bron en de datum.

## Volgt

Nog niet overgenomen; daar staat ook geen template of knop voor:

- **Rapportwizard:** een plan of quickscan in stappen aanmaken. Hier komt een blad meteen in
  het project en staan de vragen in de editor.
- **ERPNext:** projectgegevens overnemen uit ERPNext. Een assistent kan ze wel doorgeven met
  `requirements_project_set`.
- **Locatie en omgeving:** een adres zoeken bij de Locatieserver en daaruit de
  projectgegevens vullen. Tot dan vult u bij een quickscan op de tab Werkgebied de
  RD-coördinaten van de plek in (**Coördinaten vastleggen**); ze gaan als `rd_x` en `rd_y`
  naar de projectgegevens. Daarna kan het werkgebied een cirkel om die plek of het
  kadastrale perceel zijn.
- **Model en bouwplaats** is de tab Bouwplaats van het scherm Model in de projectboom
  ([projectmodel.md](projectmodel.md#eén-model-twee-tabs)); het model komt uit de gekoppelde
  modellen van het project.
- **Talen:** de editors, de afdrukken en de standaardnamen van de bladen zijn Nederlands. Het
  lint, de tabs, de soortnamen en de rapporttemplates zijn Nederlands, Engels en Litouws; de
  Litouwse teksten (ook van het energieblad en de templates) zijn niet nagelezen.
- **Rekendienst:** de rekendienst neemt bouwmodel en normpakketten nog niet mee; een project
  dat daar wordt geopend en opgeslagen, verliest ze. De Requirements-tools draaien er niet.
- **IFC-export:** de export van het project als IFC neemt het bouwmodel nog niet op.
- **Energie uit een bestand toevoegen:** een `.oes` wordt ingelezen met Importeren in het lint
  van een energieblad, nog niet als nieuw blad uit het menu.

## Controles

| Script | Wat |
|---|---|
| `scripts/check-plannen.mjs` | kern, plannen, bouwplaats, oppervlakte, normpakketten, PvE, opleverdossier, bestek, lint per module, en de MCP-tools daarvan |
| `scripts/check-bestekschrijver.mjs` | de bestekschrijver |
| `scripts/check-bbl.mjs` | de Bbl-toets |
| `scripts/check-rapport-genereren.mjs` | een Bbl-toets genereren uit het IFC-model: afleiden, herkomst, gewijzigd model, opnieuw genereren |
| `scripts/check-energie.mjs` | het energieblad en `@openaec/energie` |
| `scripts/check-quickscan.mjs` | de vijf quickscans, met nagebootste antwoorden van de diensten (geen netwerk) |
| `scripts/check-rapporttemplates.mjs` | de rapporttemplates: elk ingebouwd template geldig en met de juiste bladen, eigen templates, bestanden, ongeldige invoer, de MCP-tools, en dat het lint geen tab Requirements meer heeft |

Ze draaien mee in `npm run check`. `npm run test:energie` draait de tests van het
energiepakket.
