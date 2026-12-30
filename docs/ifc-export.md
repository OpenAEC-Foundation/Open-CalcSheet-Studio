# De IFC-opslag en -export

## Waarom dit meer is dan een exportknop

Binnen het OpenAEC-ecosysteem is **IFCX de centrale drager**. De stichting
schrijft het zelf zo op: *"Within the OpenAEC ecosystem, IFCX is the central
data format. Each tool reads and writes IFCX"* — zodat data door de hele
AEC-keten stroomt *"without conversion or data loss"*.

Dit programma is daarin de constructieve rekenschakel. Wat hier niet in de
IFCX belandt, bestaat voor de rest van de keten niet: de geotechniekstudio
levert de sondering, dit levert de toetsing, een viewer toont het. Daarom is het
projectbestand zelf IFCX, en staat elk blad erin.

Zie [projectmodel.md](projectmodel.md) voor hoe een project is opgebouwd.

## Het bestand

Een `.ifccalculation` is **zuiver IFCX**, volgens `schema/ifcx.tsp` van
[buildingSMART/IFC5-development](https://github.com/buildingSMART/IFC5-development):
op het hoogste niveau alleen `header`, `imports`, `schemas` en `data`. Dezelfde
inhoud met de extensie `.ifcx` is hetzelfde bestand. De code staat in
`packages/core/src/ifcx/`.

```jsonc
{
  "header": {
    "id": "ocss:project:6b0c…",
    "ifcxVersion": "ifcx_alpha",
    "dataVersion": "2.0.0",          // de formaatversie van het projectbestand
    "author": "Ir. Voorbeeld",
    "timestamp": "2026-11-02T08:00:00.000Z"
  },
  "imports": [
    { "uri": "https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v2026.52.1/openaec.ifcx" },
    { "uri": "https://ifcx.dev/@standards.buildingsmart.org/ifc/core/ifc@v5a.ifcx" },
    { "uri": "https://ifcx.dev/@standards.buildingsmart.org/ifc/core/prop@v5a.ifcx" }
  ],
  "schemas": { "openaec::calcsheet::blad": { "value": { "dataType": "Object", "objectRestrictions": { … } } }, … },
  "data": [
    { "path": "6b0c…", "children": { "Site": "…", "Rekenbladen": "…", "Constructierapport": "…" },
      "attributes": {
        "bsi::ifc::class": { "code": "IfcProject", "uri": "https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/class/IfcProject" },
        "bsi::ifc::prop::Name": "Proefproject",
        "openaec::calcsheet::project": { "formaatversie": 2, "gegevens": [{ "naam": "CC", "waarde": "2" }, …], "verborgen": { "rapport": true } } } },
    { "path": "a41f…", "children": { "Figuur_1": "…" },
      "attributes": {
        "bsi::ifc::class": { "code": "IfcGroup", … },
        "bsi::ifc::prop::Name": "BL-01 begane grond",
        "openaec::calcsheet::blad": { "id": "ex-…", "volgorde": 0, "templateId": "balklaag", "soort": "rekenblad", "bronVersie": "abc1234" },
        "openaec::calcsheet::blad::rekentekst": "# Balklaag — EN 1995\n…",
        "openaec::calcsheet::blad::invoer": [{ "naam": "b_balk", "waarde": "75" }, …],
        "openaec::calcsheet::blad::uitkomst": {
          "status": "voldoet", "titel": "Balklaag", "norm": "EN 1995", "uc": 0.82,
          "invoervelden": [{ "naam": "b_balk", "label": "Breedte", "soort": "veld", "waarde": "75", "getal": 75, "eenheid": "mm" }, …],
          "variabelen": [{ "naam": "f_m_d", "tekst": "13.62 N / mm^2", "waarde": 13.62497, "eenheid": "N / mm^2", "formule": "k_mod*f_m_k/γ_M", "invulling": "0.9*(19.68 N / mm^2)/1.3", "kop": "Sterkte" }, …],
          "unityChecks": [{ "naam": "UC_buiging", "tekst": "0.82", "waarde": 0.82, "voldoet": true }, …] } } }
  ]
}
```

### De boom

```
Project (IfcProject)                openaec::calcsheet::project
├─ Site (IfcSite)
│  └─ Hoofdgebouw (IfcBuilding)
│     └─ Begane grond (IfcBuildingStorey)
│        ├─ BL-01 (IfcBeam)         openaec::calcsheet::element, met verwijzingen naar zijn toetsing
│        └─ geometrie van een blad  zie hieronder
├─ Rekenbladen
│  └─ blad (IfcGroup)               openaec::calcsheet::blad, ::rekentekst, ::invoer, ::elementen, ::pdf, ::markdown, ::uitkomst
│     └─ figuur                     openaec::calcsheet::figuur: svg, plot, 3d, afbeelding, iframe, ifcx
└─ Constructierapport               openaec::calcsheet::rapport
   └─ belasting                     openaec::calcsheet::belasting: symbool, soort (G of Q), waarde en eenheid
```

Paden zijn UUID's, afgeleid van de plek in het project, dus gelijk bij elke
opslag. De namen onder `children` zijn leesbaar en zonder `/`; de echte naam
staat in `bsi::ifc::prop::Name`. De volgorde van de bladen staat in
`openaec::calcsheet::blad.volgorde`, niet in de volgorde van de knopen.

**Elk blad staat erin**, herkend of niet. Een blad is een `IfcGroup` en geen
element, want een kruipfactor of een bout is geen bouwdeel. Een `IfcBeam` hangt
alleen in de ruimtelijke boom als het blad een balk beschrijft of als de
constructeur een element heeft aangewezen.

### Wat telt en wat afgeleid is

Bij het openen telt: de projectnaam, de gegevens, de verborgen onderdelen, het
rapport, en per blad zijn naam, id, `templateId`, `bronVersie`, rekentekst,
invoer, elementen, PDF, werkmap en Markdown-tekst (met de koppeling van een gekoppeld blad: soort, pad, relatief pad, verwijzing, moment en hash van de laatste lezing), en de antwoorden van Open FEM
Studio op de `@toets`-blokken (`openaec::calcsheet::blad::toetsing`). Die antwoorden zijn geen
afleiding: de app kan ze niet zelf opnieuw maken. Per hash van de invoer op het
blad staan er de tool, de datum, de herkomst (`versie`, `sha256`, `schema`) en het
verzoek en het antwoord als JSON-tekst.

Afgeleid, en alleen voor andere lezers: `openaec::calcsheet::blad::uitkomst`, `openaec::calcsheet::figuur`,
`openaec::calcsheet::belasting`, de elementen in de ruimtelijke boom en de geometrie. De app rekent die bij het
openen opnieuw uit de tekst en de invoer. Zo kan een andere lezer de resultaten
gebruiken zonder de rekentaal te kennen, en blijft de tekst de waarheid.

Opslaan, openen en opslaan geeft dezelfde inhoud, afgezien van het tijdstempel.
Een andere lezer die een knoop aanvult (dezelfde `path` nog een keer, zoals IFCX
dat bedoelt), wordt gelezen zoals IFCX het samenstelt: de laatste wint per
attribuut.

### Gegevens van een andere Studio

Wat een ander programma in het projectbestand zet, blijft bij opnieuw opslaan
staan zoals het was (`packages/core/src/ifcx/vreemd.ts`). Bij het openen bouwt de
app het document opnieuw op uit wat ze heeft gelezen, doorgerekend zoals bij het
opslaan; wat het bestand meer heeft, is van een ander en gaat apart mee
(`vreemd` in de projectstore). Bij het opslaan komt het terug:

- een **knoop** met een pad dat de app niet schrijft en zonder attribuut `openaec::calcsheet::`,
  met al zijn attributen, `children` en `inherits`;
- een **attribuut** dat de app op een van haar eigen paden niet zet, buiten
  `openaec::calcsheet::`, zoals een categorie of een materiaalverwijzing op een gekoppelde balk;
- een **naam** onder `children` of `inherits` die de app op dat pad niet gebruikt;
- de **schema's** die de app niet schrijft, en de **imports** die ze zelf nooit
  schrijft; de imports van de standaard die vreemde attributen nodig hebben, komen
  erbij.

Wat de app zelf schrijft gaat voor: krijgt een vreemd attribuut later dezelfde
naam als iets van de app, dan wint de app. Een knoop met `openaec::calcsheet::` die de app niet
meer schrijft (een verwijderd blad), vervalt; vreemde attributen op een pad dat de
app niet meer schrijft (een ontkoppelde balk), blijven als eigen knoop staan.
Meerdere knopen met hetzelfde pad komen samengesteld terug in één knoop.

Grenzen: de vergelijking is met wat deze versie van de app schrijft. De paden van
de app hangen aan de identiteit van het project (hieronder), niet aan naam of
nummer: na hernoemen zitten vreemde attributen nog op hetzelfde blad en hetzelfde
element. Op een gekoppeld element komt het pad uit het bronmodel.

### De identiteit van het project

Elk project heeft een eigen, blijvende id: een UUID. Die id is het pad van de
wortel (het `IfcProject`) en staat in de kop als `ocss:project:<id>`. Alle andere
paden worden ervan afgeleid (`uuidVan` in `packages/core/src/ifcx/identiteit.ts`),
en elke GlobalId in de STEP is de korte vorm van zo'n pad. Een blad hangt daaronder
aan zijn eigen id, niet aan zijn plaats in de lijst. Dus:

- Een andere projectnaam of een ander projectnummer verandert geen pad en geen
  GlobalId.
- Twee projecten die los van elkaar zijn gemaakt, met dezelfde naam en hetzelfde
  nummer, hebben elk een andere id.
- Eén blad los exporteren (via MCP of de API) geeft dat blad hetzelfde pad en
  dezelfde GlobalId als in de export van het hele project.

Wanneer de id blijft en wanneer er een nieuwe komt:

| Handeling | Id |
|---|---|
| Nieuw project | nieuw, willekeurig (UUID versie 4) |
| Opslaan, openen, opnieuw opslaan | blijft: hij staat in het bestand |
| Opslaan als | blijft: het is hetzelfde project, op een andere plek |
| Hernoemen, ander projectnummer | blijft |
| Een bestand buiten de app kopiëren | blijft: de kopie is voor IFC hetzelfde project. Wil je er een ander project van maken, begin dan een nieuw project en zet de bladen erin |
| Een blad dupliceren | het project houdt zijn id; het nieuwe blad krijgt een eigen blad-id en dus eigen paden |
| Een ouder bestand openen | de wortel die al in het bestand staat (zie hieronder) |

Een **ouder bestand** heeft geen eigen id: daar is de wortel afgeleid uit nummer en
naam, als `uuidVan("project/<nummer>/<naam>")` (`afgeleideProjectId`). Bij het
openen wordt die wortel de id van het project. Zo houdt het zijn paden en
GlobalId's, en kloppen eerdere exports en de vreemde gegevens van een andere Studio
nog. Vanaf dat moment hangt de id niet meer aan naam en nummer. Een bestand van
versie 1, een los blad en een `.cpd` hebben geen wortel: daar wordt de id op
dezelfde manier uit nummer en naam bij het openen gemaakt, dus reproduceerbaar en
gelijk aan wat hun export voorheen gaf. De bewaarde stand van de app (waar de app
opent waar je hem achterliet) krijgt zonder id op dezelfde manier een id uit zijn
huidige nummer en naam. Alleen een export die een eerdere versie van de app maakte
nadat het project hernoemd was, maar voordat het zo werd opgeslagen, heeft andere
paden; die moet opnieuw gekoppeld worden.

### De namespace `openaec::calcsheet::`

Wat de standaard al kent, gaat daar: `bsi::ifc::class`, `bsi::ifc::prop::Name`,
`Length`, `Width`, `Height`, `RefElevation`, en `usd::…` voor geometrie. Maten
onder `bsi::ifc::prop::` staan in meter, zoals in de voorbeelden van
buildingSMART. De uitkomsten dragen hun eigen eenheid.

De eigen namen volgen het gedeelde IFCX-schema van OpenAEC
([ifcx-schema](https://github.com/OpenAEC-Foundation/ifcx-schema)):
`openaec::<tool>::<begrip>`. Alles van deze app staat dus onder `openaec::calcsheet::`, en
staat zelf ook in dat schema, als `parts/Open-CalcSheet-Studio.ifcx`. Verandert hier een
definitie, werk dat deel dan bij.

Wat meer programma's kennen, komt uit de gedeelde begrippen:

| Wat | Gedeeld begrip | Wat de app er zelf bij zet |
|---|---|---|
| De inhoud van een PDF, een werkmap of een Jupyter-werkmap | `openaec::source::embeddedFile` | `blad::pdf` (aantekeningen), `blad::jupyter` (keuzes) |
| Naam, nummer, opdrachtgever en constructeur van het project | `openaec::project::metadata` | `project` met alle gegevens |
| Prijs en bedrag van een kostenpost | `openaec::cost::estimateItem` | `kostenpost` (soort, naam in het blad) |
| De hoeveelheid van die post, als eigen knoop | `openaec::quantity` | — |

`imports` noemt de release van het gedeelde schema waar het bestand mee geschreven is
(`SCHEMA_VERSIE` in `namespace.ts`). De gedeelde begrippen staan daarom niet nog eens onder
`schemas`. De namen onder `openaec::calcsheet::` wel, compleet: die release kent ze nog niet.

Tot en met 2026.52 heette de namespace `ocss::`, en daarvoor `oscs::`. De app leest die
bestanden nog en schrijft bij opslaan de huidige namen. Andersom gaat het niet: een versie
tot en met 2026.52 opent een nieuw bestand niet.

Schrijvers van attributen buiten die lijst (de geometrie van een blad) krijgen
automatisch een beschrijving in het bestand, want de lezer van buildingSMART
keurt een attribuut zonder schema af.

### Twee dingen die de specificatie anders zegt dan de voorbeelden

- `ifcx.tsp` geeft `path` het patroon `</[A-Za-z0-9_/.:]+>`, maar alle voorbeelden
  van buildingSMART gebruiken UUID's en hun eigen lezer controleert dat patroon
  niet. Dit bestand volgt de voorbeelden.
- Het type `Blob` staat in de specificatie, maar de lezer van buildingSMART kent
  het niet en keurt het af. Een PDF staat daarom als `String` (base64), met
  `mediaType` en `byteLength` erbij.

## Oude bestanden

Openen gaat nog steeds voor:

- versie 1: een eigen documentvorm (`@context`, `header`, `data`) met `source` en
  `project` ernaast, of alleen `project`;
- een los blad: JSON met `source.content`;
- een `.cpd`: kale rekentekst.

Bij opnieuw opslaan worden ze versie 2. Het eerste opslaan over een oud bestand
heen laat in de app een kopie achter: `<naam>.v1.bak` in dezelfde map, één keer
(`bewaarOudeVersie` in `tauri/fileOps.ts`). In de browser kan dat niet: een pagina
kan niet naast een gekozen bestand schrijven.

Een oudere versie van de app kan versie 2 niet lezen; die zou het bestand als
rekentekst openen. Open het dus met een nieuwe versie.

IFCX van een ander programma opent niet als project: dat geeft een melding.

## STEP

`bouwProjectStep` maakt IFC4X3_ADD2 **uit het IFCX-document**. Er is één bouwer,
dus de twee vertellen hetzelfde.

- `IfcProject` → `IfcSite` → `IfcBuilding` → `IfcBuildingStorey` via
  `IfcRelAggregates`, de elementen via `IfcRelContainedInSpatialStructure`, met
  plaatsingen, eenheden en `IfcOwnerHistory`. Lengtes in millimeter.
- De GlobalId van een object is de korte vorm van de UUID van zijn knoop. Een
  aangewezen element houdt zijn GlobalId uit het bronmodel.
- Elk blad is een `IfcDocumentInformation` met `IfcRelAssociatesDocument`: een
  rekenblad ís een document, met een kenmerk, een naam en een versie. `Location`
  wijst naar de knoop in het IFCX. De rekentekst en een PDF staan alleen in het
  IFCX; een veld in STEP is daar niet voor bedoeld.
- Een property set moet aan een object hangen, en een blad zonder element heeft
  er geen. Daarom is elk blad ook een `IfcGroup`. Een elementproxy zou een bouwdeel
  verzinnen dat er niet is; een groep is de verzameling die dit blad toetst. De
  elementen horen via `IfcRelAssignsToGroup` bij de groep en krijgen dezelfde sets
  en hetzelfde document, want daar kijkt iemand die in een viewer op een balk
  klikt.
- De sets heten `OCSS_Toetsing` (oordeel, norm, unity checks), `OCSS_Invoer`,
  `OCSS_Uitkomsten` (elke variabele, met de formule in `Specification`),
  `OCSS_Projectgegevens` en `OCSS_Element`. Niet `Pset_…`: dat voorvoegsel is van
  de standaard. Staat een element aan twee bladen, dan krijgt de tweede
  `OCSS_Toetsing_2`.
- Een waarde krijgt het maattype dat bij zijn eenheid hoort: `N / mm^2` is een
  `IfcPressureMeasure`, `kN m` een `IfcTorqueMeasure`, `mm^4` een
  `IfcMomentOfInertiaMeasure`, `kN / m` een `IfcLinearForceMeasure`, enzovoort. Het
  getal blijft dat van het blad; de eenheid staat erbij in `Unit`, tenzij het de
  eenheid van het project is. W en S in `mm^3` zijn weerstandsmomenten, E en G
  moduli. Een eenheid die niet te herkennen is, wordt een
  `IfcContextDependentUnit` met de tekst zoals hij er staat.

## Geometrie

`IfcCalcSheet.geometrie` is een lijst IFCX-knopen (`IfcxKnoop`). De wortels ervan
komen onder de bouwlaag, en elke knoop met `bsi::ifc::class` verwijst naar de
toetsing van dat blad. In de STEP wordt zo'n knoop een element, met
`usd::usdgeom::mesh` en `usd::xformop` als `IfcTriangulatedFaceSet` (ook via
`inherits`), `bsi::ifc::material` als `IfcMaterial`, en de delen van een
samenstelling via `IfcRelAggregates`. Een klasse die niet in de lijst in `step.ts`
staat, wordt een proxy met de klasse als `ObjectType`.

Vier modules leveren geometrie: de balklaag (`packages/core/src/balklaagIfcx.ts`), de
tweepaalspoer (`components/calc/poerIfcx.ts`), de poer op drie of vier palen
(`components/calc/meerpaalIfcx.ts`) en de bedrijfsvloer op palen
(`packages/core/src/vloerOpPalenIfcx.ts`, zie hieronder). Een poer is een `IfcFooting` met zijn palen
(`IfcPile`), een `IfcColumn` en een samenstelling met de korf: elke staaf een
`IfcReinforcingBar` met een buis langs de hartlijn als geometrie, zijn diameter
(`NominalDiameter`), zijn merk uit de staaflijst (`openaec::calcsheet::calc::merk`) en zijn lengte.
Palen en kolom zijn alleen de aanzet; hun lengte staat niet in het blad. Het document van
de tweepaalspoer is ook het 3D-model in het beeld van de poer.

De samenstelling van een poer draagt het revisienummer van zijn detail (`openaec::calcsheet::revisie`,
geheel getal, zie [tweepaalspoer-toetsing.md](tweepaalspoer-toetsing.md), §10). Komt de
poer uit een palenplan, dan dragen de samenstelling en de `IfcFooting` de vaste id van de
poer (`openaec::calcsheet::poer::id`) en elke `IfcPile` die van zijn paal (`openaec::calcsheet::paal::id`), en staat
de samenstelling met `usd::xformop` op zijn plaats en in zijn draaiing in het plan. Zonder
palenplan staat de poer op de oorsprong en zijn er alleen de vaste paden van het blad.

### Voeg geometrie toe aan IFC

Een module zegt in haar rekentekst welke geometrie zij levert, met het blok `@ifcx`
(`packages/core/src/ifcxBlok.ts`, zie [rekentaal.md](rekentaal.md)):

```
#pre
@select ifc_geometrie "Voeg geometrie toe aan IFC"
  nee = 0
  ja = 1
@end
#if ifc_geometrie ≡ 1
@ifcx vloer-op-palen ifc=ja hoogte=360
#end if
#post
```

De bron (`vloer-op-palen`) is een generator die uit de waarden van het blad op die plek een
IFCX-document maakt. Met `ifc=ja` gaan de elementen van dat document ook in de IFC van het
project: `store/projectIfcx.ts` zoekt in elk doorgerekend blad de blokken met `ifc=ja`
(`ifcGeometrieUitNodes` in `packages/core/src/ifcxStuk.ts`), leidt hun paden opnieuw af van
het blad en laat de ruimtelijke boom van het losse document weg. Het stuk komt in
`IfcCalcSheet.geometrie`, dus onder de bouwlaag, met de verwijzing naar de toetsing, en
in de STEP. Het 3D-beeld in de uitwerking en de IFC lezen hetzelfde document.

**De schakelaar staat in het blad**, als een keuze zoals elke andere optie van een blad
(`toon_3d` en `druk_3d` bij de balklaag). Zo bewaart hij zich met de invoer, gaat hij
mee met *Opslaan*, varianten en de API (`sheet_set_input ifc_geometrie=1`), en werkt hij
zonder iets in de werkruimte. Standaard uit. In een `#pre`-stuk staat het beeld alleen
op het scherm; `beeld=nee` laat het beeld weg, en een blok in een `#hide`-stuk levert
alleen het IFC-stuk. De paden zijn vaste UUID's, afgeleid van het blad: elke export geeft
dezelfde GlobalId's.

**Eigenschappensets.** Wat bij elkaar hoort (de belastingen, de toetsen, de paalreactie)
staat op een element als één attribuut `openaec::calcsheet::set::<Naam>`: een object met per naam een
getal, tekst of ja/nee, of `{ waarde, eenheid, omschrijving }`. In de STEP wordt dat een
property set `OCSS_<Naam>`, met de omschrijving in `Description` en het maattype bij de
eenheid (`kN / m^2` een `IfcPlanarForceMeasure`, `kN` een `IfcForceMeasure`). Het
viewerpaneel van het 3D-beeld toont een set als een kop met een rij per eigenschap.

**Een andere module overnemen.** Schrijf een generator die uit de scope van het blad een
document maakt, met `ifcxStukDocument` voor de ruimtelijke boom en `ifcxSet` voor de sets
(`ifcxStuk.ts`), zet hem met één regel in `IFCX_BRONNEN` (`ifcxBlok.ts`), en zet de keuze
en het blok `@ifcx <bron> ifc=ja` aan het eind van de module. Het blok staat bij voorkeur
aan het eind: daar bestaan alle uitkomsten. De balklaag en de poeren gaan nog langs hun
eigen route (op `templateId` in `projectIfcx.ts`, altijd aan); een bestaand blad heeft de
schakelaar niet in zijn tekst.

### De bedrijfsvloer op palen

`@ifcx vloer-op-palen` (`packages/core/src/vloerOpPalenIfcx.ts`) maakt het rekenmodel van
het blad: n × n velden met de rand, x en y vanaf de hoek van het model, de eerste paal op
(a_r, a_r), z = 0 op de bovenkant van de vloer.

| Element | Klasse | Wat erin staat |
|---|---|---|
| Vloerplaat | `IfcSlab` | B_x × B_y × h, beton met sterkteklasse, maatgevende UC; de sets hieronder |
| Ponskop n | `IfcSlab` | onder de vloer tot t_kd, b_k × b_k, aan de rand tot de vloerrand |
| Strook x/y n | `IfcSlab` | onder de vloer tot t_sd, over de paalrij, over de hele vloer |
| Paal n | `IfcPile` | Ø d_kop, de paallengte uit de begroting, onder de ponskop of strook; set `Paal`: soort, R_d (grootste over de UGT-combinaties), R_k (BGT), k_paal |
| Net onder, Net boven | `IfcReinforcingMesh` | elke staaf, binnen de dekking, x buiten; in de STEP MeshLength, MeshWidth, diameter en h.o.h. langs en dwars |
| Bijleg boven paal n | `IfcReinforcingBar` | Ø_bb-s_bb over de kolomstrook, l_bx × l_by, in de lagen van het net boven |
| Bijleg onder strook n | `IfcReinforcingBar` | Ø_bs-s_bs onder in de strook |

Op de vloerplaat de sets `Belastingen` (g_afw, q_k, ψ_1, het volumiek gewicht, de
heftruck met Q_wk, a_ht, c_w en ψ_qh, en γ_Gd en γ_Q), `Toetsen` (de UC per toets van de
samenvatting, de maatgevende UC en het oordeel), `Krachtsverdeling` (de momenten per zone
in kNm/m en de doorbuiging), `Paalreacties` (R_binnen, R_rand, R_hoek, R_paal) en
`Wapening` (netten, bijleg, ponswapening, dekking).

Zonder antwoord van FEM Studio staan er de vloer, de koppen en stroken, de palen, de
netten, de bijleg onder, de belastingen en het oordeel *niet gerekend*; de bijleg boven,
de krachtsverdeling en de reacties volgen pas uit de krachtsverdeling. Het net onder is
getekend op de dekking tot de onderkant van de vloer, ook waar een kop of strook ligt; dat
staat als opmerking op het net. Een staaf is een balkje met de diameter als zijde, en de
staven van één net of bijleg zijn één element met één vorm. Een h.o.h. die tijdens het
typen naar 1 mm gaat, geeft een gelijk verdeelde selectie van hooguit 400 staven per
richting, met het echte aantal erbij (`aantalStaven`, `aantalGetoond`).

## Koppelen aan een bestaand model

Een exemplaar kan vastleggen over wélke elementen in een bronmodel het gaat:

```ts
elementen?: ElementRef[]   // { id: GlobalId of IFCX-pad, naam?: string }
```

- **Leeg** — losstaande berekening. Dit is de normale gang van zaken en blijft
  dat: een kruipfactor of een boutberekening heeft geen model nodig.
- **Gevuld** — de toetsing hoort bij díé elementen. Eén balklaagberekening kan zo
  aan alle balken van die laag hangen; dat is precies hoe je toetst.

Een GlobalId wordt in IFCX de UUID van dat element, zo heet het in de IFCX van het
bronmodel. Een IFCX-pad blijft staan zoals het is, ook met `/`
(`/elements/0900…`; `padVanElement` in `ifcx/identiteit.ts`). Bij het samenstellen
van de twee komt de toetsing dus op het echte element terecht.

### Proef: een funderingsbalk in IFCX Explorer

`scripts/fixtures/ifcx-pilot/` legt de koppeling vast met één balk uit het
referentiemodel van IFCX Explorer, `/elements/0900886be4fa5a0fab2c5a3b2c6282be`
(een funderingsbalk 400×500):

- `funderingsbalk-buiging.cpd` — een klein rekenblad, geen module: de buigtoets
  van een gewapendbetonnen balk volgens EN 1992-1-1 (3.1.7), zonder FEM. Bij een
  te grote drukzone geeft het blad geen oordeel ("niet getoetst").
- `funderingsbalk.ifccalculation` — een project met dat blad, `elementen` op het
  pad van de balk en M_Ed = 180 kNm (UC 0,81, voldoet). Een andere Studio heeft er
  het materiaal van de balk als eigen knoop in gezet, en op de balk een categorie
  en een verwijzing naar dat materiaal, met hun schema's en de import
  `urn:openaec:school:schema`.
- `funderingsbalk-gewijzigd.ifccalculation` — hetzelfde bestand na openen, M_Ed
  naar 240 kNm en opslaan: UC 1,08, voldoet niet.

`scripts/check-ifcx-pilot.mjs` controleert dat openen, wijzigen en opslaan de
vreemde knoop, de vreemde attributen, hun waarden, paden, verwijzingen, schema's
en imports ongewijzigd laat, dat het blad en de balk hun pad houden, en dat
`openaec::calcsheet::blad::uitkomst` en de verwijzing in `openaec::calcsheet::element` de nieuwe uitkomst
tonen. Met `--schrijf` maakt het de twee projectbestanden opnieuw.

Een lezer vindt de toetsing van een element langs twee wegen: het blad met
`openaec::calcsheet::blad::elementen` waarin het pad staat, of `openaec::calcsheet::element.toetsingen[].ref`
op het element. Uit `openaec::calcsheet::blad::uitkomst` leest hij de norm (`norm`), de
maatgevende UC (`uc`, zonder eenheid), de invoer met eenheid (`invoervelden`) en
het oordeel (`status`). Alleen `voldoet` is voldoet; `geen_oordeel` en
`niet_doorgerekend` zijn niet getoetst. IFCX Explorer toont dat bij het selecteren
van de balk, na het openen van het projectbestand.

De koppeling wordt **nooit geraden**. De herkenning in `ifcx/herkenning.ts` herkent
hoogstens het *soort* element aan de variabelenamen: paal, fundering of balk. Wélk
element een toetsing beschrijft weet alleen de constructeur, dus dat wordt
aangewezen, niet afgeleid. Het veld is er, maar er is nog geen manier om het in de
app te vullen: het inladen van een model en het aanklikken van elementen is een
eigen feature.

## Waar je het ziet

De tab IFC toont het hele project: de boom, de inhoud van de gekozen knoop, en de
IFCX en de STEP. Exporteren en kopiëren gaan via het lint, en via de API
(`ifc_get`, `export_ifc`; zie [api.md](api.md)). Op het scherm zijn lange teksten
ingekort; de export bevat alles.

## Controleren

`scripts/check-ifcx.mjs` loopt mee in de controles en werkt zonder netwerk: de
vorm volgens de specificatie, elk attribuut tegen zijn schema, heen en terug, oude
bestanden, de STEP tegen het IFCX en de identiteit van het project: hernoemen en
een ander nummer geven dezelfde paden en GlobalId's, een ouder bestand houdt de
zijne, een nieuw project krijgt een andere id. `scripts/check-ifcx-pilot.mjs`
controleert de proef met de funderingsbalk en de gegevens van een andere Studio,
ook na hernoemen.

`scripts/check-vloer-ifcx.mjs` controleert *Voeg geometrie toe aan IFC* bij de vloer op
palen: de schakelaar en de opties van het blok, de specificatie op vijf combinaties, het
raster, de maten, de netten en de belastingen zonder FEM-antwoord, en met de vastgelegde
antwoorden (`scripts/fixtures/fem/vloer-op-palen-ifc.json.gz`) de UC per toets, de
momenten, de reactie per paal tegen R_binnen, R_rand en R_hoek van het blad en de bijleg
boven. Daarna de IFC van het project, de STEP met zijn sets, het projectbestand, de
MCP-tool `export_ifc` en de Engelse namen. Met `--schrijf` en een geïnstalleerde FEM
Studio maakt het de antwoorden opnieuw.

Daarnaast, met de hand en lokaal, want er komt software van buiten bij kijken:

- de lezer van buildingSMART (`src/ifcx-core`, `IfcxLayerStackBuilder`) over het
  bestand, die de schema's onder `imports` ophaalt en elk attribuut controleert;
- IfcOpenShell over de STEP: `python -m ifcopenshell.validate --rules bestand.ifc`
  (`--rules` vraagt ook `pytest` in dezelfde omgeving).

Zet een projectbestand nooit in een online validator.

## Wat nog open staat

**Herkenning.** Er zijn drie soorten (paal, fundering, balk). Kolommen, wanden en
verbindingen worden niet herkend. Dat uitbreiden vraagt domeinkennis over welke
variabelenaam wat betekent. Een blad dat niet wordt herkend staat er wel in, als
blad.

**Plaats.** De meeste bladen weten niet waar hun onderdeel staat: een balklaag kent
zijn overspanning en profiel. Elementen zonder geometrie staan daarom op de
oorsprong van de bouwlaag.

**Bladen uit het ontwerpbeeld.** Tekeningen die een parametrisch beeld op het
scherm tekent, staan niet in het bestand als figuur; alleen wat de rekentekst zelf
tekent.

## Opslaan zonder verlies

De desktop-app onthoudt het bestand waar het open project uit kwam: de tekst zoals die op
schijf stond, en wat de app er zelf meteen na het openen van zou schrijven
(`packages/desktop/src/tauri/geopendBestand.ts`). Bij het opslaan gaat alleen het verschil
tussen toen en nu in het bestand zoals het dan op schijf staat. Dat doet de crate
`openaec-file` uit de OpenAEC Blueprint (`openaec/crates`, aangeroepen in
`src-tauri/src/ifcx_bestand.rs`):

- wat een ander programma in het bestand zette, blijft staan, met elk cijfer van een getal;
- wat een collega intussen opsloeg, blijft staan; wijzigden beide dezelfde plek, dan wordt er
  niets geschreven en noemt de melding die plek;
- opslaan zonder wijziging verandert geen byte;
- een IFCX-bestand van een ander programma opent als leeg project, en opslaan zet het deel van
  deze app erbij.

De map `openaec/` komt uit de Blueprint (`scripts/take_over.py` daar ververst hem); wijzig hem
hier niet. `node scripts/check-ifcx-zonder-verlies.mjs` draait de controle van de Blueprint
(`openaec/check/check_ifcx_lossless.py`) op `openaec/check/shared.ifcx`. De browserversie en de
werkplek schrijven het hele document, met de gegevens van anderen die de app bij het openen
apart hield.
