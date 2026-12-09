# MCP-server: de app bedienen met een AI-assistent

De desktop-app heeft een ingebouwde MCP-server (Model Context Protocol). Een
AI-assistent, bijvoorbeeld Claude Code, kan daarmee met het open project
werken: alles wat de gebruiker in de app kan, van project openen en opslaan tot
bladen toevoegen, invoer zetten, doorrekenen, exporteren en afdrukken. Op
dezelfde brug draait een REST-API met precies dezelfde functies: zie
[api.md](api.md).

## Aanzetten en vinden

De server staat **standaard aan** en start vanzelf met de app. Alles staat in
**Instellingen › API en AI-assistent**:

| Instelling | Standaard | Toelichting |
|---|---|---|
| Server aan (MCP en REST-API) | aan | Uit = de app luistert op geen enkele poort. |
| Poort | **3879** | Vaste, hoge poort (Open Planner Studio gebruikt 3877). Na een wijziging de client opnieuw instellen. |
| Adres | `http://127.0.0.1:3879/mcp` | Alleen op deze computer bereikbaar. |
| Token | bij de eerste start gemaakt | 64 hextekens. Tonen, kopiëren en "Nieuw token" (verbreekt bestaande koppelingen). |
| Alleen lezen | uit | Lezen en doorrekenen mag; project, instellingen en bestanden wijzigen niet. |
| Pauzeren | uit | Tijdelijk (tot de app sluit): elke tool geeft een melding in plaats van een antwoord. |
| REST-API | — | Basisadres `http://127.0.0.1:3879/api/v1`, OpenAPI en een curl-voorbeeld om te kopiëren. |

De tab werkt direct, buiten Opslaan en Annuleren om. De statusbalk toont de
toestand klein rechtsonder: `MCP: live`, `uit`, `poort bezet`, `fout`, met
"gepauzeerd" of "alleen lezen" erachter als dat zo staat. In een gewone
browser (`npm run dev` zonder Tauri) bestaat de server niet; de app toont dan
"alleen desktop".

De instellingen staan in `preferences.json` in de app-gegevensmap
(`%APPDATA%\studio.openstructuralcalculation.app\` op Windows) onder
`mcpAan`, `mcpPoort`, `mcpToken` en `mcpAlleenLezen`.

Een dev-build (`npm run build:dev-exe`, `src-tauri/tauri.dev.conf.json`) heeft de
identifier `studio.openstructuralcalculation.dev`. Hij leest en schrijft daardoor
zijn eigen `preferences.json` (`%APPDATA%\studio.openstructuralcalculation.dev\`),
met een eigen token, en luistert standaard op poort 3880. Zo draait hij naast de
geïnstalleerde app, die op 3879 blijft.

## Verbinden

Op de tab staan beide regels kant-en-klaar, met het juiste token en de juiste
poort, en een knop Kopiëren.

**Claude Code** (de header moet achteraan: `--header` neemt meerdere waarden):

```
claude mcp add --transport http --scope user open-calcsheet-studio http://127.0.0.1:3879/mcp --header "Authorization: Bearer <token>"
```

**JSON** voor clients die een `mcpServers`-blok lezen:

```json
{
  "mcpServers": {
    "open-calcsheet-studio": {
      "type": "http",
      "url": "http://127.0.0.1:3879/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

De app moet draaien om bereikbaar te zijn. Het token staat in deze regels in
leesbare tekst: deel ze niet.

## Tools

124 tools, waarvan 69 van de extensie Requirements (onderaan de tabel; zie
[requirements.md](requirements.md)); beschrijvingen en veldnamen zijn Engels (de client vertaalt zelf).
De volledige lijst met argumenten en de bijbehorende REST-routes staat in
[api.md](api.md#routes). In het kort:

| Onderwerp | Tools |
|---|---|
| App | `app_info` |
| Project | `project_get`, `project_new`, `project_open`, `project_save`, `project_save_as`, `recent_files`, `project_set_name`, `project_set_data`, `project_set_visibility` |
| Rapport | `report_get`, `report_set` |
| Geschiedenis | `undo`, `redo` |
| Modules | `modules_list`, `library_list`, `library_install`, `library_remove` |
| Bladen | `sheets_list`, `sheet_add`, `sheet_add_pdf`, `sheet_get`, `sheet_set_source`, `sheet_set_input`, `sheet_set_pdf`, `sheet_set_image`, `sheet_get_images`, `sheet_remove_image`, `sheet_rename`, `sheet_duplicate`, `sheet_move`, `sheet_remove`, `sheet_select`, `sheet_evaluate`, `sheet_insert_formula` |
| Eisen | `requirements_add`, `requirements_get`, `requirements_set`, `requirement_add`, `requirement_update`, `requirement_remove`, `requirements_for_sheet` |
| Rekenen | `calc_evaluate` |
| Formules | `formulas_list`, `formula_get` |
| Export en afdrukken | `ifc_get`, `export_ifc`, `export_pdf`, `report_export_pdf`, `print` |
| Weergave en instellingen | `view_get`, `view_set`, `settings_get`, `settings_set` |
| Requirements: plannen en bouwplaats | `requirements_context`, `requirements_project_set`, `site_object_set`, `site_settings_set`, `site_object_remove`, `plan_library`, `plan_create`, `plan_read`, `plan_component_set`, `plan_questions`, `plan_answer`, `plan_status_set`, `plan_recompose` |
| Requirements: bestek | `specification_outline`, `specification_counts_apply`, `specification_export_markdown`, `specification_writer_status`, `specification_clauses`, `specification_clause_set`, `specification_product_set`, `specification_proposals_apply` |
| Requirements: oppervlakte | `areas_create`, `areas_read`, `areas_import`, `areas_space_set`, `areas_storey_set`, `areas_status_set` |
| Requirements: programma van eisen | `program_templates`, `program_create`, `program_read`, `program_requirement_set`, `program_quality_set`, `program_remove`, `program_settings_set`, `program_status_set` |
| Requirements: Bbl-toets | `bbl_create`, `bbl_read`, `bbl_space_set`, `bbl_status_set` |
| Requirements: normpakketten | `norms_list`, `norms_set`, `norms_import` |
| Requirements: energie | `energy_create`, `energy_read`, `energy_set`, `energy_calculate`, `energy_zones_from_areas` |
| Requirements: opleverdossier | `handover_create`, `handover_read`, `handover_item_set`, `handover_recompose`, `handover_status_set` |
| Requirements: quickscans | `quickscan_create`, `quickscan_read`, `quickscan_area_set`, `quickscan_fetch`, `quickscan_status_set`, `nitrogen_item_set`, `nitrogen_item_remove`, `nitrogen_settings_set`, `nitrogen_catalog`, `nitrogen_input_export`, `archaeology_disturbance_set`, `archaeology_rule_set`, `ecology_work_set`, `soil_work_set`, `oo_work_set` |
| Requirements: rapporttemplates | `requirements_templates_list`, `requirements_template_apply` |

De tools van Requirements draaien alleen in de app, niet in de rekendienst (ze hebben de
kern, het IFC-model en de kaartdiensten nodig). Hun REST-routes beginnen met
`/api/v1/requirements` (zie [api.md](api.md#routes)).

`id` is een blad-id uit `project_get` of `sheets_list`. Elke wijziging van het
project loopt via de bestaande acties van de projectstore: ze staat in de
geschiedenis (Ctrl+Z, of `undo`) en zet het project op "niet opgeslagen".
Opslaan blijft een aparte stap (`project_save`). Waar de app een vraag stelt
(wijzigingen weggooien bij nieuw of openen) weigert de tool met `CONFLICT`,
tenzij `force: true`.

Doorrekenen gaat synchroon via dezelfde route als de afdruk (inlezen met de
includes, `evaluate` met de invoer van het blad en de projectgegevens als
scope, `leesResultaat`/`leesGetallen`), niet via de rekenworker van de
werkruimte. Een UC in `project_get` is "bekend" als het blad via deze server is
doorgerekend en de invoer sindsdien niet veranderde.

**Beelden in een blad.** Elk blad heeft een eigen verzameling beelden op naam, die mee het
projectbestand in gaat; de regel `beeld("naam")` in de rekentekst toont er een, met de titel
als onderschrift ([rekentaal.md](rekentaal.md#de-beelden-van-een-blad-beeld)).

- `sheet_set_image` `{ id (of sheetId), name, data | path, title? }`: zet een PNG, JPEG of
  SVG onder een naam (letters, cijfers en `_`, ten hoogste 64 tekens). `data` is base64 of een
  data-URL met base64; `path` een bestand op deze computer (alleen de desktop-app). Ten
  hoogste 8 MB per beeld en 64 per blad; de soort volgt uit de bytes, een SVG met script wordt
  geweigerd. Dezelfde naam vervangt het beeld. Bron `api`.
- `sheet_get_images` `{ id (of sheetId), name?, includeData? }`: per beeld naam, titel,
  soort, grootte, bron (`fem-studio`, `api` of `user`), sleutel, datum, versie van FEM Studio
  en maat in pixels; de bytes alleen met `includeData: true` (als data-URL).
- `sheet_remove_image` `{ id (of sheetId), name }`: haalt een beeld weg.

Een beeld onder een naam die een `@fembeeld`-blok in het blad noemt, vervangt de app als hij
die view opnieuw ophaalt bij Open FEM Studio. Zetten en weghalen staan in de geschiedenis en
maken het project onbewaard, zoals elke andere wijziging.

Een fout komt terug als toolresultaat met `isError: true` en een code:
`VALIDATION`, `NOT_FOUND`, `CONFLICT`, `READ_ONLY`, `PAUSED`, `CALC_ERROR`,
`NOT_AVAILABLE` of `INTERNAL`. Een PDF schrijven naar een pad kan alleen met de
rapportengine; anders opent `print` de printdialoog (zie
[api.md](api.md#wat-er-niet-helemaal-kan)).

## In de app werken, niet eromheen

De server geeft de assistent bij het verbinden instructies mee (`MCP_INSTRUCTIES` in
`mcp/dispatcher.ts`). Daarin staat dat hij in het geopende project werkt, via de tools:
een nieuw blad met `sheet_add`, de tekst met `sheet_set_source`, de invoer met
`sheet_set_input` en een bestaand blad aanpassen in plaats van kopiëren. Hij schrijft
zelf geen `.ifccalculation`- of `.cpd`-bestanden en bouwt geen project met een eigen
script: dan opent de gebruiker een nieuw bestand en raakt hij de open stand, de
geschiedenis en de vastgelegde antwoorden van Open FEM Studio kwijt. Ontbreekt er een
tool, dan zegt hij dat in plaats van om de app heen te werken.

## Hoe het werkt

```
AI-client ──POST /mcp──────▶ Rust-brug (127.0.0.1:3879) ──event mcp://request──▶ webview
script    ──/api/v1/…──────▶                            ◀─event mcp://response──  src/mcp/
```

- **Rust** (`packages/desktop/src-tauri/src/mcp_bridge.rs`): een dun
  `tiny_http`-doorgeefluik zonder MCP-kennis. Bindt uitsluitend op 127.0.0.1,
  controleert het Bearer-token in constante tijd (401), weigert elk request met
  een `Origin`-header (403, tegen DNS-rebinding vanuit een browser), alleen
  `POST /mcp` en `/api/v1/…` (GET/POST/PUT/PATCH/DELETE; anders 405/404),
  body hooguit 50 MiB (413), requests strikt na elkaar, time-out 120 s (504).
  Een REST-request gaat met `kind: "rest"`, methode en pad naar de webview; de
  status die de webview kiest gaat terug. Alleen `GET /api/v1/openapi.json` mag
  zonder token. Elk antwoord met `Connection: close`. Commando's
  `mcp_bridge_start` / `mcp_bridge_stop`, status-event `mcp://status`.
- **TypeScript** (`packages/desktop/src/mcp/`):
  - `requestHandler.ts` — sessies volgens MCP streamable HTTP
    (`Mcp-Session-Id`: `initialize` geeft er een, zonder sessie 400, onbekend
    404) en een wachtrij;
  - `dispatcher.ts` — JSON-RPC (`initialize`, `ping`, `tools/list`,
    `tools/call`, notificaties); `rest.ts` — de REST-routes;
    `openapi.ts` — de OpenAPI-specificatie;
  - `uitvoeren.ts` — één tool uitvoeren (schema, pauze, alleen-lezen), voor
    MCP en REST;
  - `tools.ts` — de registry (`tools/project.ts`, `tools/bladen.ts`,
    `tools/overig.ts`), op een `McpOmgeving` (`omgeving.ts` koppelt die aan de
    stores en de Tauri-plugins); `rekenen.ts` — het synchrone doorrekenen;
  - `appKoppeling.ts` — weergave en thema uit de state van App, voor
    `view_get`/`view_set`/`settings_set`;
  - `brug.ts` — instellingen, starten/stoppen, de events; `useMcpBrug.ts` —
    de hook in `App.tsx` die de brug bij het opstarten start;
  - `koppeling.ts` — standaardpoort, adres, token, client-configuratie;
  - `status.ts` + `McpStatusItem.tsx` — de toestand en de statusbalk.
  - De instellingentab: `components/settings/McpTab.tsx`.

Herkomst: de Rust-brug en de opzet van de TS-laag komen uit Open Planner Studio
(OpenAEC Foundation, LGPL-3.0-or-later), ingekort tot wat deze app nodig heeft.

## Controle

- `node scripts/check-mcp.mjs` en `node scripts/check-api.mjs` (ook in
  `npm run check`): koppeling, dispatcher, schema, sessies, de REST-routes en
  statussen, de OpenAPI-specificatie, alle tools op een nagebouwde app
  (`scripts/lib/mcpproef.mjs`), MCP en REST gelijk, pauze en alleen-lezen —
  zonder webview.
- `cargo test --lib mcp_bridge` in `packages/desktop/src-tauri`: token
  (constante tijd), Origin, loopback-adres, sessie-id, antwoorden, welke paden
  REST zijn, de openbare specificatie, REST-statussen.
  Op Windows start een Tauri-testbinary zonder common-controls-manifest niet
  (`STATUS_ENTRYPOINT_NOT_FOUND`); zet dan een extern manifest met
  `Microsoft.Windows.Common-Controls` 6.0 naast een kopie van de testbinary.

## Zonder app: de rekendienst

Dezelfde tools, voor zover ze zonder venster en zonder bestanden op paden zinnig zijn,
biedt ook de rekendienst zonder venster aan, over HTTP (`POST /mcp`, met sessies) of
stdio, met API-sleutels: zie [rekendienst.md](rekendienst.md). Elke sessie heeft daar
een eigen project in het geheugen.

## In de werkplek van de OpenAEC SuperCloud

In de werkplek van een SuperCloud-omgeving draait de platformbouw van de app
(`npm run build:platform`, uitvoer in `packages/desktop/dist-platform/`) in een
afgeschermd frame; zie [supercloud-werkplek.md](supercloud-werkplek.md). De assistent van
de SuperCloud krijgt daar dezelfde tools als deze MCP-server, via
`window.__OPDS_APP__` (`src/mcp/werkplek.ts`): `tools()`, `definitions()` en
`run(naam, argumenten)`, door dezelfde `voerToolUit`.

- De tools die bestanden schrijven (soort `file`) staan er niet bij: openen en
  opslaan doet de gebruiker zelf, via Docs. `project_open` en `recent_files`
  ook niet: die werken met paden op deze computer. Een aanroep van een tool die
  er niet bij staat, geeft `niet_in_browser: <naam>`.
- Een tool die het project wijzigt (soort `mutate`) heeft `bevestigen: true`:
  de SuperCloud vraagt de gebruiker eerst om toestemming.
- De definities staan ook als bestand naast de bundel, `mcp-tools.json`
  (`packages/desktop/public/`). `node scripts/werkplek-tools.mjs` schrijft het;
  `check-werkplek-tools.mjs` in `check-alles` controleert dat het bijgewerkt is.

Openen, Opslaan en Opslaan als gaan in de werkplek naar Docs, via het
hostcontract `window.openaecHost` (`src/tauri/fileOps.ts`, paden `docs:<id>`).
De taal komt van de SuperCloud. Wat de platformbouw verder anders doet, staat
in [supercloud-werkplek.md](supercloud-werkplek.md). Het contract staat in de
OpenAEC Blueprint, `docs/supercloud-koppeling.md`.
