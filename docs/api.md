# REST-API

Naast de MCP-server (`POST /mcp`, zie [mcp.md](mcp.md)) heeft de desktop-app
een REST-API: dezelfde functies als JSON over HTTP, voor scripts en andere
programma's. Beide draaien op **dezelfde brug**: zelfde poort (standaard
3879), zelfde Bearer-token, alleen op 127.0.0.1, zelfde Origin-weigering en
zelfde alleen-lezen/pauze uit **Instellingen › API en AI-assistent**.

- Basisadres: `http://127.0.0.1:3879/api/v1`
- OpenAPI 3.1: `http://127.0.0.1:3879/api/v1/openapi.json`
- Header: `Authorization: Bearer <token>` (het token staat op de tab)

**Alle functies.** Elke REST-route en elke MCP-tool is dezelfde tool uit één
registry (`packages/desktop/src/mcp/tools.ts`), uitgevoerd via dezelfde code
(`uitvoeren.ts`). Een nieuwe tool komt daardoor vanzelf in MCP, REST,
`GET /api/v1/tools` en de OpenAPI-specificatie. Elke tool is ook aan te roepen
als `POST /api/v1/tools/{naam}` met de MCP-argumenten als body.

## Voorbeelden (curl)

In Windows PowerShell `curl.exe` in plaats van `curl`. `$T` is het token.

```sh
T=<token>
API=http://127.0.0.1:3879/api/v1

# Het open project: projectgegevens en bladen
curl -H "Authorization: Bearer $T" $API/project

# Gevolgklasse CC3 en windgebied I
curl -X PATCH -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"values": {"CC": "CC3", "windgebied": "1"}}' $API/project/gegevens

# Een ligger toevoegen (201 met de id en de invoervelden)
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"templateId": "ligger", "name": "Ligger dak"}' $API/sheets

# Invoer zetten en doorrekenen
curl -X PATCH -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"values": {"materiaal": "Staal"}}' $API/sheets/<id>/inputs
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"names": ["UC_max"]}' $API/sheets/<id>/evaluate

# Een losse berekening, zonder het project te raken
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"source": "q = 5 kN/m\nL = 6 m\nM = q*L^2/8"}' $API/evaluate

# Een formule uit de formulebibliotheek zoeken en in een blad zetten
curl -H "Authorization: Bearer $T" "$API/formulas?query=moment&includeCode=true"
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"formulaId": "<formule-id>", "position": "end"}' $API/sheets/<id>/formulas

# Een PDF-blad uit een bestand
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"path": "C:/projecten/hal/fem-rapport.pdf"}' $API/sheets/pdf

# Een afbeelding onder de tekst van een rapportparagraaf (PNG of JPEG; breedte in % van de tekst)
curl -X PATCH -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"path": "beelden.projectomschrijving", "value": [{"path": "C:/projecten/hal/situatie.png", "bijschrift": "Situatie", "breedte": 80}]}' $API/report

# Opslaan als, IFC exporteren
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"path": "C:/projecten/hal/hal"}' $API/project/save-as
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"format": "ifc", "path": "C:/projecten/hal/hal.ifc"}' $API/export/ifc

# Ongedaan maken
curl -X POST -H "Authorization: Bearer $T" $API/undo

# Elke tool generiek, en de lijst met schema's
curl -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d '{"id": "<id>", "evaluate": false}' $API/tools/sheet_get
curl -H "Authorization: Bearer $T" $API/tools

# De specificatie: zonder token
curl $API/openapi.json
```

## Routes

Paden onder `/api/v1`. **Vet** = verplicht. Padparameters (`{id}`) komen uit
het pad; bij GET en DELETE de overige argumenten uit de query (`?evaluate=true`,
lijsten komma-gescheiden), bij POST, PUT en PATCH uit de JSON-body. Soort:
*lezen*, *wijzigen* (project of app), *bestand* (schrijft een bestand) of
*beeld* (alleen wat er in beeld staat). Wijzigen en bestand zijn geblokkeerd in
de alleen-lezenstand.

| Route | Tool | Soort | Argumenten |
|---|---|---|---|
| `GET /info` | `app_info` | lezen | — |
| `GET /project` | `project_get` | lezen | evaluate |
| `POST /project/new` | `project_new` | wijzigen | force |
| `POST /project/open` | `project_open` | wijzigen | **path**, force |
| `POST /project/save` | `project_save` | bestand | path |
| `POST /project/save-as` | `project_save_as` | bestand | **path** |
| `GET /project/recent` | `recent_files` | lezen | — |
| `PUT /project/name` | `project_set_name` | wijzigen | **name** |
| `PATCH /project/data`<br>`PATCH /project/gegevens` | `project_set_data` | wijzigen | name, value, values |
| `PUT /project/visibility` | `project_set_visibility` | wijzigen | **part**, **visible** |
| `GET /report` | `report_get` | lezen | path |
| `PATCH /report` | `report_set` | wijzigen | path, value, values |
| `POST /undo` | `undo` | wijzigen | — |
| `POST /redo` | `redo` | wijzigen | — |
| `GET /modules` | `modules_list` | lezen | — |
| `GET /sheets` | `sheets_list` | lezen | evaluate |
| `POST /sheets` | `sheet_add` | wijzigen | templateId, name, source |
| `POST /sheets/pdf` | `sheet_add_pdf` | wijzigen | path, base64, fileName, force, name |
| `GET /sheets/{id}` | `sheet_get` | lezen | id, evaluate |
| `PUT /sheets/{id}/source` | `sheet_set_source` | wijzigen | **id**, **source** |
| `PATCH /sheets/{id}/inputs` | `sheet_set_input` | wijzigen | **id**, name, value, values |
| `PUT /sheets/{id}/pdf` | `sheet_set_pdf` | wijzigen | **id**, path, base64, fileName, force |
| `PUT /sheets/{id}/images/{name}` | `sheet_set_image` | wijzigen | **id**, **name**, data, path, title |
| `GET /sheets/{id}/images` | `sheet_get_images` | lezen | **id**, name, includeData |
| `DELETE /sheets/{id}/images/{name}` | `sheet_remove_image` | wijzigen | **id**, **name** |
| `POST /requirements` | `requirements_add` | wijzigen | name |
| `GET /sheets/{id}/requirements` | `requirements_get` | lezen | id |
| `PUT /sheets/{id}/requirements` | `requirements_set` | wijzigen | **id**, **requirements** |
| `POST /sheets/{id}/requirements` | `requirement_add` | wijzigen | **id**, code, text, source, sheetId, result, comparison, limit, unit |
| `PATCH /sheets/{id}/requirements/{requirementId}` | `requirement_update` | wijzigen | **id**, **requirementId**, code, text, source, sheetId, result, comparison, limit, unit |
| `DELETE /sheets/{id}/requirements/{requirementId}` | `requirement_remove` | wijzigen | **id**, **requirementId** |
| `GET /sheets/{id}/proves` | `requirements_for_sheet` | lezen | id |
| `PATCH /sheets/{id}` | `sheet_rename` | wijzigen | **id**, **name** |
| `POST /sheets/{id}/duplicate` | `sheet_duplicate` | wijzigen | **id**, name |
| `POST /sheets/{id}/move` | `sheet_move` | wijzigen | **id**, **direction**, steps |
| `DELETE /sheets/{id}` | `sheet_remove` | wijzigen | **id** |
| `POST /sheets/{id}/select` | `sheet_select` | beeld | **id** (ook `project`, `report`) |
| `POST /sheets/{id}/evaluate` | `sheet_evaluate` | lezen | id, numbers, names |
| `POST /sheets/{id}/formulas` | `sheet_insert_formula` | wijzigen | **id**, **formulaId**, position, language |
| `POST /evaluate` | `calc_evaluate` | lezen | **source**, values, useProjectData, maxLines |
| `GET /library` | `library_list` | lezen | refresh |
| `POST /library/{id}/install` | `library_install` | wijzigen | **id** |
| `DELETE /library/{id}` | `library_remove` | wijzigen | **id** |
| `GET /formulas` | `formulas_list` | lezen | query, group, includeCode |
| `GET /formulas/{id}` | `formula_get` | lezen | **id** |
| `GET /export/ifc` | `ifc_get` | lezen | **format** (`ifc`/`ifcx`), id |
| `POST /export/ifc` | `export_ifc` | bestand | **format**, **path**, id |
| `POST /export/pdf` | `export_pdf` | bestand | **path**, ids |
| `POST /report/export/pdf` | `report_export_pdf` | bestand | **path** |
| `POST /print` | `print` | beeld | **what** (`report`/`sheets`), ids |
| `GET /view` | `view_get` | lezen | — |
| `PUT /view` | `view_set` | beeld | **view** |
| `GET /settings` | `settings_get` | lezen | — |
| `PATCH /settings` | `settings_set` | wijzigen | theme, language, textSize, units |

`units.stelsel` kiest het eenhedenstelsel voor een nieuw project: `blad`, `si-mm`, `si-m`,
`us` of `eigen`. Het stelsel van het open project is het projectgegeven `eenheden`
(`project_data_set`). Uitkomsten van `sheet_evaluate`, `calc_evaluate` en `sheet_get` blijven in de
eenheden van het blad; zie [projectmodel.md](projectmodel.md#eenheden).

Vaste routes: `GET /api/v1` (overzicht met alle routes), `GET /api/v1/tools`
(elke tool met JSON-schema en routes), `POST /api/v1/tools/{naam}` en
`GET /api/v1/openapi.json`.

De 69 tools van de extensie Requirements (zie [mcp.md](mcp.md#tools)) staan niet in de tabel
hierboven. Hun routes beginnen met `/api/v1/requirements` (bijvoorbeeld `GET /requirements`
voor `requirements_context`); `GET /api/v1` en de OpenAPI-beschrijving noemen ze allemaal, en
de generieke route `POST /api/v1/tools/{naam}` werkt ook.

## Statussen

| Status | Wanneer |
|---|---|
| 200 / 201 | Gelukt; 201 bij iets nieuws (`POST /sheets`, `/sheets/pdf`, `…/duplicate`). |
| 400 | Ongeldige argumenten, onleesbare body (`VALIDATION`). |
| 401 | Geen of een verkeerd token (Rust). |
| 403 | Request met een `Origin`-header: browsers worden geweigerd (Rust). |
| 404 | Onbekende route, blad, module, formule, rapportpad of bestand (`NOT_FOUND`). |
| 405 | Bekende route, andere methode (met de toegestane in de melding). |
| 409 | Niet opgeslagen werk zou verloren gaan (`project_new`, `project_open`); geef `force: true` (`CONFLICT`). |
| 413 | Body groter dan 50 MiB (Rust). |
| 422 | Een berekening rekent niet door (`CALC_ERROR`). |
| 423 | Alleen-lezen staat aan (`READ_ONLY`). |
| 500 | Interne fout, met de melding (`INTERNAL`). |
| 501 | Niet beschikbaar: in de browser in plaats van de desktop-app, geen internet, of geen rapportengine (`NOT_AVAILABLE`). |
| 503 | De gebruiker heeft de API gepauzeerd (`PAUSED`). |
| 504 | Geen antwoord binnen 120 s (Rust). |

Een fout is altijd `{"error": {"code": "...", "message": "...", "data": ...}}`.

## De OpenAPI-specificatie zonder token

`GET /api/v1/openapi.json` is als enige route **zonder token** te lezen, zodat
een client de API kan ontdekken zonder eerst het token te hebben. Hij bevat
alleen de beschrijving van de routes, geen projectgegevens en geen token. De
Origin-weigering en de binding aan 127.0.0.1 gelden ook voor deze route.

## Wat er niet (helemaal) kan

- **PDF naar een pad.** Op Windows en Linux schrijft `POST /api/v1/report/export/pdf`
  het volledige constructierapport met tekeningen rechtstreeks naar een bestand.
  Ook de knop Rapport gebruikt deze afdrukfunctie. De route `print` opent de
  systeemdialoog. De afzonderlijke route `export_pdf` vereist de optionele
  rapportengine en levert een PDF zonder tekeningen.
- **Dialogen en vragen.** De API vraagt nooit iets: waar de app een vraag stelt
  (wijzigingen weggooien, een PDF boven 20 MB) geeft de API 409 of 400 en
  verwacht hij `force: true`.
- **IFC.** `ifc_get` en `export_ifc` geven zonder `id` het hele project. `ifcx` is
  hetzelfde zuivere IFCX-document als het projectbestand, `ifc` de STEP
  (IFC4X3_ADD2) die daaruit volgt; zie [ifc-export.md](ifc-export.md). Met `id`
  staat alleen dat blad erin, zonder het rapport. Een blad dat niet doorrekent
  blijft in het document, met `status: "niet_doorgerekend"` en de fout.
- **Weergave.** `view_set` kiest code/visueel/uitwerking, afdrukvoorbeeld of IFC
  in de werkruimte; het lint springt daarbij niet mee naar de tab IFC.
- **Bureauprofiel en sneltoetsen** zijn (nog) niet via de API te zetten.

## Windows zonder zichtbaar venster

Start de geïnstalleerde executable met `--headless` in een aangemelde Windows-sessie.
De WebView blijft actief. De REST- en MCP-instellingen, poort en autorisatie zijn
dezelfde als bij een gewone start. Sluit eerst de interactieve instantie als
die de ingestelde poort gebruikt. Vraag `GET /api/v1/openapi.json` op zodra de
brug gereed is. Open een project via de API en gebruik
`POST /api/v1/report/export/pdf` met het absolute uitvoerpad in het veld
`path`. Beëindig na de export het gestarte proces.

## Een server zonder app: de rekendienst

Voor een server, een pijplijn of de OpenAEC SuperCloud is er een losse rekendienst in
Node, zonder WebView: [rekendienst.md](rekendienst.md). Hij heeft dezelfde routes en
schema's onder `/api/v1` (en dezelfde onder `/v1`), met API-sleutels in plaats van het
token van de app, een project per MCP-sessie of per verzoek, en geen paden op de server:
een project gaat als inhoud mee. De tools die het venster of bestanden op paden nodig
hebben, zitten er niet in; daarvoor in de plaats komen `project_load`,
`project_export`, `project_evaluate`, `evaluate_sheet`, `list_includes` en `report_pdf`.

## Linux zonder zichtbaar venster

Gebruik op een Linux-server met Xvfb en xauth
`xvfb-run -a open-calcsheet-studio --headless`. De WebView krijgt een virtueel
scherm. Gebruik dezelfde REST-route als op Windows voor het openen van het project
en vervolgens `POST /api/v1/report/export/pdf` met een absoluut bestandspad.
WebKitGTK schrijft de afdruk naar dat pad met de virtuele GTK-bestandsprinter.
