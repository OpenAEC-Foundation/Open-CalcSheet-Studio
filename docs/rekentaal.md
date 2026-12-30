# De rekentaal

Een rekenblad is tekst: elke regel is een toewijzing, een tekstregel of een opdracht. De
kern (`packages/core`) rekent de regels van boven naar beneden door en toont bij elke
uitkomst `naam = formule = ingevulde waarden = resultaat`. Bestanden met de extensie `.cpd`
zijn in deze taal geschreven.

## Referentieversie

Referentieversie: **1.0** (26-11-2026, kern 2026.48.0).

Wat de rekentaal doet, ligt vast in een openbare set gevallen:
`scripts/fixtures/rekentaal-referentie/`. Elk geval is een `.cpd` met de rekentekst en een
`.json` met de verwachte uitkomst: de uitkomst als tekst (`"22.5 kN m"`), de eenheid, het
onafgeronde getal, een foutmelding, of wat er in de uitwerking staat. Versie 1.0 heeft 59
gevallen over tekst en koppen, rekenen, eenheden, invoervelden en keuzelijsten,
voorwaarden, herhalingen, functies, macro's en `#include`, matrices, opzoeken, namen,
opmaak, verwijzingen naar een ander blad, `@last`, grafieken en fouten. Bij elk geval staat
in de omschrijving de handberekening.

- **Controle:** `scripts/check-rekentaal-referentie.mjs` draait alle gevallen, bij elke
  wijziging (onderdeel van `check-alles` en dus van CI). Een ander programma dat deze
  rekentaal leest, kan dezelfde gevallen gebruiken.
- **De versie:** `referentie.json` in de map houdt de versies bij, elk met de sha256 van
  de gevallen. Verandert er een geval of komt er een bij, dan zakt de controle tot er een
  nieuwe versie in `referentie.json` staat, met dezelfde versie hierboven. Een verwachting
  wijzigen betekent dat de taal anders rekent: een nieuwe referentieversie, met in
  `wijziging` wat er anders is. `--hash` geeft de hash van de gevallen zoals ze nu zijn.
- **Wat de set vastlegt dat je misschien niet verwacht:** een uitkomst staat op vier
  significante cijfers (`666700 mm^3`), `:F2` verandert alleen de weergave, een
  variabele gaat voor een eenheid met dezelfde naam (met `m = 2` is `10 m` gelijk aan 20),
  een regel binnen `#hide` komt niet in de uitwerking, en `1/0` is `∞` en geen fout.

## Rekenen

- **Formules met eenheden:** `mm`, `kN`, `N/mm²`, `mm⁴`, … via de eenheden van mathjs.
- **Eenheden vereenvoudigen vanzelf:** `b*h` geeft direct `mm²`, zonder `to`.
- **Wiskundige opmaak:** KaTeX, met echte breuken, superscripts, subscripts en Griekse letters.
- **Lange regels breken af**, op het scherm en op papier: liefst na een `=`, anders na een `+`,
  `−` of `·` op het hoogste niveau. De vervolgregels springen in, de uitkomst blijft aan het
  eind. Een breuk of matrix breekt niet binnen zichzelf.
- **Live:** de editor is CodeMirror 6, de uitkomst volgt terwijl je typt.
- **Meerdere bladen:** dezelfde module kan er meerdere keren in, elk met eigen invoer; de
  projectgegevens gelden voor alle bladen.

## Eenheden

- **Metrisch en Amerikaans:** naast de eenheden van mathjs (`mm`, `kN`, `in`, `ft`, `lbf`,
  `kip`, `psi`, …) kent de kern `ksi`, `psf`, `ksf`, `plf`, `klf` en `pcf`. `lb` is massa;
  kracht is `lbf` of `kip`. Alle eenheden staan in `packages/core/src/eenheden.ts`.
- **Eigen eenheden:** `.naam = uitdrukking`, zoals in het `.cpd`-formaat. `.EUR = 1` maakt een
  nieuwe basiseenheid, `.kipf = 1000 lbf` een eenheid uit een andere. De eenheid geldt vanaf
  die regel tot het einde van het blad. Een naam die al een eenheid of variabele is, of een
  getal zonder eenheid anders dan 1, geeft een fout.
- **Eigen eenheden van het project:** in de projectgegevens, onder Units. Ze gelden in elk
  blad zonder `.naam =`. Een blad kan zo'n eenheid niet opnieuw maken: `.naam =` met
  dezelfde naam geeft de fout dat hij al bestaat.
- **Invoervelden (`?`):** je kunt een eenheid meetypen. `5 m` in een veld in mm wordt
  5000 mm, `3/4` geldt in de eenheid naast het veld, en een eenheid die niet past of nog
  niet af is, krijgt een rode rand en wordt niet opgeslagen. Opgeslagen wordt altijd in de
  eenheid van de bladtekst.
- **Temperatuur** rekent niet om naar een ander stelsel: in een blad is het bijna altijd
  een verschil. Voet-en-inch met breuken (5'-6 ½") komt later.
  - `20 degC to K` is 293,15 K, `68 degF to degC` is 20 °C, en `20 degC + 10 K` is 30 °C.
  - In een product geldt een temperatuur als verschil: `α_T*(30 degC - 10 degC)` met
    `α_T = 1.2e-5/K` is 2,4·10⁻⁴, met α in 1/K of in 1/degC.
  - Let op: `30 degC - 10 degC` blijft 20 °C, en `to K` maakt daar 293,15 K van, een
    absolute temperatuur. Schrijf een verschil daarom in K (`ΔT = 20 K`).
- **Toerental:** `rpm` is een frequentie, omwentelingen per minuut: `1500 rpm to Hz` is
  25 Hz. Een hoeksnelheid schrijf je als `ω = 2*pi*n to 1/s` (157,1 1/s), zonder `rad`:
  dat heeft in de rekenbibliotheek een eigen dimensie, en dan rekent `M*ω` niet meer naar
  kW (0,5 kNm · 157,1 1/s = 78,54 kW).
- **Elektrisch:** `V`, `A`, `W`, `VA`, `ohm` (met voorvoegsels: `kohm`), `C` en `kWh`, ook met
  voorvoegsels als `mA` en `kV`. Het teken Ω kan niet als eenheid: schrijf `ohm`. Pas op met
  een variabele die zo heet: een variabele gaat voor een eenheid met dezelfde naam, dus na
  `A = 300 mm^2` is `10 A` geen stroom meer.
- **Nul:** `0 kN` blijft een kracht en rekent overal mee (`0 kN to N`, `0 kN/(2 m)`); een
  deling door nul geeft ∞ en `0/0` geeft NaN, geen fout.
- **Controle:** `scripts/check-eenheden-randgevallen.mjs` (nul, temperatuur, toerental,
  elektrisch, met de handberekeningen bovenin).
- **Eenhedenstelsel:** `evaluate(nodes, waarden, scope, { stelsel })` toont elke waarde in de
  eenheid van zijn grootheid (`STELSELS` in `eenheidstelsel.ts`: SI (mm), SI (m) en US
  customary). Alleen de weergave verandert: `result`, `unit` en `waarde` blijven in de
  eenheid van het blad, de omgerekende vorm staat in `inStelsel`. Zie
  [het ontwerp](superpowers/specs/2026-11-06-eenheden-design.md).

## Waarden uit een ander blad

- **Het kenmerk:** elk blad in een project heeft een kort, vast kenmerk, een nummer dat
  de app geeft bij het toevoegen. Het staat in de projectboom naast de naam (`#2`) en
  verandert niet als je bladen verplaatst of verwijdert.
- **Verwijzen:** `#2.R_paal` in een formule neemt de waarde `R_paal` uit blad 2 over, met
  zijn eenheid: `V_Ed = 1.1*#2.R_paal`. Een naam met een komma-index mag ook
  (`#2.V_b,0`). In beeld en op papier staat de verwijzing als `#2.R_paal`.
- **In een invoerveld:** typ `#2.R_paal` in plaats van een getal. Het veld rekent de
  waarde om naar zijn eigen eenheid; past die niet, of bestaat blad 2 of de naam daarin
  niet, dan rekent het veld met zijn standaardwaarde en staat er een melding onder.
- **Koppelen zonder typen:** in het invoerscherm staat naast elk getalveld een
  koppelknopje. Kies *Uitkomst van een rekenblad*, dan het blad en een van zijn
  uitkomsten. De kiezer toont alleen uitkomsten waarvan de eenheid bij het veld past (een
  lengte in een veld in mm, geen oppervlak), met de waarde waarmee het veld dan rekent, en
  zet bij *Koppelen* de verwijzing in het veld. Een blad dat zelf (via via) naar dit blad
  verwijst, staat er niet bij: dat zou een kring geven. Onder een gekoppeld veld staat uit
  welk blad de waarde komt en met welke waarde het rekent; *Koppeling verwijderen* laat het
  veld de laatste waarde houden. De kiezer rekent het gekozen blad zelf door, zonder Open FEM
  Studio: een uitkomst die daarop wacht, staat er nog niet in. Code:
  `packages/desktop/src/rekenen/bladUitkomsten.ts` en de kiezer in
  `components/calc/invoer/InvoerPaneel.tsx`; controle: `scripts/check-bladkoppeling.mjs`.
- **Doorrekenen:** de app rekent het blad waarnaar verwezen wordt eerst door, met zijn
  eigen invoer, ook via via (blad 3 vraagt iets van 2, en 2 van 1). Verandert de invoer
  van blad 2, dan rekent het blad dat ernaar verwijst vanzelf opnieuw. Een kring (1 vraagt
  iets van 2, en 2 van 1) rekent niet rond en geeft een foutmelding.
- **Waar:** de kern zet `#2.R_paal` bij het inlezen om in de naam `ref__2__R_paal`
  (`packages/core/src/verwijzing.ts`); de app zet de waarde onder die naam in de scope
  (`packages/desktop/src/rekenen/verwijzingen.ts`). Een losse module verwijst nooit naar
  een ander blad: dat doet de constructeur in zijn eigen project.
- **Een blad in een ander rapport:** heeft het project meer dan één rapport, dan staat het
  id van het rapport voor het kenmerk van het blad: `#r2_1.R_paal` is `R_paal` uit blad 1
  van rapport r2. Het id staat in de projectboom achter de titel van het rapport. Dat blad
  rekent met de belastingen van zijn eigen rapport. Zie `docs/projectmodel.md`.
- **Een cel uit een spreadsheet-blad:** typ in een invoerveld `#3.Blad1!B4`: blad 3,
  werkblad Blad1, cel B4. Een werkblad met een spatie of leesteken staat tussen enkele
  aanhalingstekens, zoals in een spreadsheet: `#3.'Lasten vloer'!B4`. Het invoerscherm
  heeft naast elk veld een knop om het blad, het werkblad en de cel te kiezen; daar staan
  ook de bron, de waarde waarmee gerekend is en *Koppeling verwijderen* (het veld houdt
  dan het laatste getal uit de cel). Alleen in een invoerveld, niet in een formule, en
  alleen van de spreadsheet naar het rekenblad.
- **Eenheid van de cel:** zet de eenheid van het getal in de cel achter de verwijzing:
  `#3.Blad1!B4 kN`. Het veld rekent het dan om naar zijn eigen eenheid (12,5 kN in een
  veld in N wordt 12 500 N). Zonder eenheid achter de verwijzing krijgt het getal de
  eenheid van het veld, en in een veld zonder eenheid blijft het een kaal getal. Past de
  eenheid niet (12,5 m in een veld in kN), of staat er een eenheid bij een veld zonder,
  dan is dat een fout: er wordt nooit stil omgerekend.
- **Wat er uit de cel komt:** een getal, of de uitkomst van een formule zoals de
  spreadsheet die bij het bewaren in de werkmap zette. Een lege cel, tekst, een ja/nee-
  waarde, een formulefout (`#DIV/0!`), een formule zonder uitkomst (uit een bestand van
  elders: open het spreadsheet-blad één keer), een werkblad dat er niet is of een blad dat
  er niet (meer) is of geen spreadsheet is, geeft een melding onder het veld, op het blad
  en in het rapport. Anders dan bij `#2.R_paal` rekent het veld dan niet met zijn
  standaardwaarde: het staat niet in de scope, wat ervan afhangt rekent niet, en het blad
  krijgt geen UC en geen oordeel.
- **Verandert de cel:** het blad rekent opnieuw; de waarde van de cel hoort bij de
  doorrekening zoals de invoer. Een cel die nog openstaat in de spreadsheet gaat eerst
  naar het project zodra je het blad verlaat, opslaat of de kiezer opent. Het kenmerk van
  het blad (`#3`) blijft bij een nieuwe naam van het blad. De editor kan een werkblad niet
  hernoemen; een andere werkmap inlezen vraagt eerst bevestiging als er velden aan het blad
  hangen, en een werkblad dat daarna ontbreekt geeft de melding hierboven.
- **Waar:** de kern leest de verwijzing (`leesCelVerwijzing` in
  `packages/core/src/verwijzing.ts`) en maakt het veld (`celInvoer` in `evaluator.ts`); de app
  leest de cel uit de XLSX (`packages/desktop/src/rekenen/spreadsheetCellen.ts`) en zet de
  waarde of de fout onder `celNaam` in de scope (`verwijzingen.ts`). Controle:
  `scripts/check-spreadsheet-invoer.mjs`.

## Plaat op palen

Dit is de eigen kern van CalcSheet, alleen nog als terugval en ter vergelijking. Een
plaat van verschillende dikten, met veren, lijnsteunen en combinaties, rekent het blok
`@fem` hieronder door Open FEM Studio.

- **Model:** een vlakke plaat op verende palen in een regelmatig raster, `n_x × n_y` velden van
  `L_x × L_y`, met een paal op elk snijpunt; de rand van het model is vrij. De plaat rekent met
  driehoekige DKT-elementen (Batoz, Bathe & Ho, 1980), de veer van een paal is verdeeld over
  de knopen binnen de paalkop. Elk veld heeft een eigen belasting, dus volle belasting en
  schaakbord zijn dezelfde som (`packages/core/src/plaat.ts`).
- **Invoer:** `geo = [L_x; L_y; n_x; n_y; t; E; ν; k; d_kop; n_el]` (een maat met eenheid wordt
  omgerekend; kaal in m, kN/m² en kN/m) en `last`, een matrix met per veld de belasting in
  kN/m², een rij per veld in y (de onderste eerst).
- **Functies:** `plaat_palen(geo; last)` geeft [m<sub>x,veld</sub>; m<sub>y,veld</sub>; m<sub>x,steun</sub>; m<sub>y,steun</sub>;
  m<sub>x,ks</sub>; m<sub>y,ks</sub>; w<sub>max</sub>; R<sub>max</sub>; R<sub>midden</sub>] in kNm/m, mm en kN, met de
  momenten uit de binnenste velden en m<sub>ks</sub> gemiddeld over de kolomstrook;
  `plaat_R` de reactie per paal, `plaat_w(geo; last; x; y)` de doorbuiging op een punt en
  `plaat_svg(geo; last; grootheid; x0; y0; schaal)` een kleurenbeeld (1 = w, 2 = m<sub>x</sub>,
  3 = m<sub>y</sub>) om in een `<svg>` te zetten.
- **Controle:** `scripts/check-plaat.mjs` (Navier, evenwicht, symmetrie en een binnenveld).

## Syntax

- `"Title`, `'tekst`, `// commentaar`
- `#if … #else if … #else … #end if`, `#hide / #show / #pre / #post`
- `and(…)`, `or(…)` en `xor(…)` met twee of meer delen, gelijk aan `And(…)`, `Or(…)` en `Xor(…)`:
  `#if and(a ≡ 1; b ≡ 2; c ≠ 4)` is onwaar zodra één deel onwaar is, op welke plaats ook
- `#repeat n … #end repeat` en `#for var = lo : hi … #loop`, ook genest
- `#def name(p1; p2; …) … #end def` voor macro's, `#def Name$ = literal` voor constanten
- `#include bestand.cpd` voegt een ander rekentaalbestand in: een ingebouwd bestand of een
  bestand op schijf (zie hieronder)
- `$Plot{ … @ x = lo : hi }` voor grafieken in het blad
- Komma's in een index (`V_b,0`, `n_Int,support,points`), `$`-verwijzingen, matrix `[a;b|c;d]`
- Opmaak (`:F2`), namen met punt of procent (`Cs.Cd`, `F_0.9G50%TotalWeight`). Een procent
  hoort bij de naam: `F_1%50` en `F_1_50` zijn twee variabelen, en in de uitwerking staat
  F<sub>1%50</sub>. Een komma of punt in een naam wordt wél een liggend streepje
  (`V_b,0` is `V_b_0`, `Cs.Cd` is `Cs_Cd`). Een procent zonder letter of cijfer direct
  erna blijft een operator: `50%` is 0,5 en `n % 5` is de rest na delen. Ook een waarde
  uit een ander blad mag een procent hebben: `#1.F_1%50`. (In de scope staat het procent
  als de letter `ǂ`, zie `packages/core/src/naam.ts`; typ die niet zelf.)
- `take`, `hlookup`, `hlookup_ge`, `hlookup_le`, `vlookup`, `get`, ook op matrices
- `profiel("HEA 340"; "I_y")` voor een grootheid van een staalprofiel uit de profielcatalogus, met
  zijn eenheid; `profiel_svg(naam; x; y; schaal)` voor de omtrek in een tekening. De reeksen en de
  grootheden staan in [hulpmiddelen.md](hulpmiddelen.md#de-profielcatalogus)
- `@select var "Label" … @end` voor een keuzelijst, bijvoorbeeld een materiaal
- `@bron #4 p. 57 "NEN-EN 1995-1-1, 6.1.7"` voor een verwijzing naar een pagina in een eigen PDF
- `@aanzicht "Begane grond"` voor een bewaarde blik op het 3D-model van het project, als figuur op die plek
- `@tabel ruimten` voor een tabel die uit het model komt, met een filter, kolommen, een toets en een som
- `beeld("vl_mxx")` voor een beeld uit de beelden van het blad, met zijn onderschrift; `@fembeeld` haalt beelden van een plaatmodel uit Open FEM Studio

## Tekst, tabellen en projectgegevens

- **Tabel:** tekstregels tussen rechte strepen vormen een tabel. De streepjesregel zet de kop
  erboven, met als u wilt de breedte van een kolom in procenten. `{{naam}}` vult de waarde van
  een variabele in, zonder eenheid:

  ```text
  '| Machine | Uitstoot |
  '|--- 70|---|
  '| Kraan | {{E_crane}} kg |
  ```

  Een tabel met meer dan vier rijen mag op papier tussen de rijen over twee vellen.
- **Opsomming:** opeenvolgende tekstregels die met een streepje beginnen: `'- eerste punt`.
- **Projectgegevens:** het blok `@project … @end` zet de gegevens van het project, met een
  regel `naam = waarde` per gegeven (`name`, `number`, `client`, `location`, `municipality`,
  `province`, `phase`, `x`, `y`, `country`, of de naam van een projectgegeven zoals `CC`). Het
  blok staat op een blad naar keuze en komt niet in de uitwerking.
- **Beelden van het model:** `image("model_front"; 165)`, `model_back`, `model_top` en
  `model_plan` tekenen het gekoppelde IFC-model, met een uitbreiding in kleur als het model
  nieuw en bestaand onderscheidt.
- **Huisstijl:** met een huisstijl gekozen (Instellingen, Bureau en huisstijl) komt een blad op
  papier met de omslag, het colofon, de inhoudsopgave, kop en voet en het achterblad van het
  bureau. De koppen met één `#` zijn de hoofdstukken.

## Een view uit het 3D-model: `@aanzicht`

Een regel `@aanzicht` zet een bewaarde blik op het model van het project als figuur op die
plek in het blad, op het scherm en op papier:

```text
'De constructie in 3D:
@aanzicht "Overzicht 3D"
'De plattegrond van de begane grond:
@aanzicht "Begane grond" breedte=120
```

- **De naam** is die van een aanzicht uit het scherm Model
  ([projectmodel.md](projectmodel.md#aanzichten)): een 3D-beeld, een plattegrond of een
  aanzicht van opzij, met zijn doorsnededoos. Met spaties tussen aanhalingstekens;
  hoofdletters maken niet uit. `@view` doet hetzelfde.
- **`breedte=`** is de breedte van de figuur op papier in mm (30 tot 180); zonder: de
  breedte van de tekst. De figuur is anderhalf keer zo breed als hoog.
- **Bijschrift:** de naam van het aanzicht, de soort en het model. De elementen waar het
  blad aan gekoppeld is, zijn in het beeld gekleurd.
- **Vanuit het scherm Model:** kies een aanzicht en dan *In de tekst van een blad zetten…*;
  de regel komt onderaan de rekentekst van dat blad. Verplaats hem naar de plek waar de
  figuur hoort.
- Een naam die geen aanzicht is, of een project zonder model, geeft op die plek een regel
  met de melding. Hernoem je een aanzicht, dan pas je de naam in de rekentekst zelf aan.
- **Waar:** `packages/core/src/aanzichtBlok.ts` (lezen en de lege figuur), in de app
  `components/model/aanzichtBlok.ts` (het beeld tekenen). Controle: `scripts/check-model.mjs`.

### Nederlands en Engels

Elke regel van `@aanzicht` en `@tabel` heeft een Engelse schrijfwijze, en de rekentaal leest
beide door elkaar. Wat de app zelf schrijft (een gegenereerd rapport, *In de tekst van een blad
zetten…*), volgt de taal van de app: Nederlands bij een Nederlandse app, anders Engels. Namen
uit het model (een bouwlaag, een ruimte, een stramienlijn) blijven zoals ze in het model staan.

| Nederlands | Engels |
|---|---|
| `@aanzicht`, `@tabel` | `@view`, `@table` |
| `plattegrond`, `doorsnede`, `voor`, `achter`, `links`, `rechts` | `plan`, `section`, `front`, `back`, `left`, `right` |
| `breedte=160` | `width=160` |
| `snede 1,2 m boven "…"`, `snede door as B`, `snede y = 2 m` | `section 1.2 m above "…"`, `section through axis B`, `section at y = 2 m` |
| `vanaf links`, `diepte 1,5 m` | `from left`, `depth 1.5 m` |
| `toon wanden, ramen`, `verberg meubels`, `toon alles` | `show walls, windows`, `hide furniture`, `show all` |
| `bouwlaag "…"` | `storey "…"` |
| `weergave draadmodel`, `verborgen lijnen`, `geschaduwd`, `kleuren` | `style wireframe`, `hidden line`, `shaded`, `colours` |
| `maat stramien`, `maat as A tot as C`, `maat totaal`, `maat peilen` | `dimension grid`, `dimension axis A to axis C`, `dimension overall`, `dimension levels` |
| `maat ruimten`, `maat element "…"`, `label ruimten` | `dimension spaces`, `dimension element "…"`, `label spaces` |
| `schaal 1:100` | `scale 1:100` |
| `waar bouwlaag = "…"`, `kolom "Kop" = naam`, `toets hoogte >= 2,6 m`, `totaal oppervlakte` | `where storey = "…"`, `column "Header" = name`, `check height >= 2.6 m`, `total area` |
| `totaal A = oppervlakte`, `aantal n`, `kleinste h_min = hoogte`, `grootste h_max = hoogte` | `total A = area`, `count n`, `smallest h_min = height`, `largest h_max = height` |
| `ruimten`, `bouwlagen` | `spaces`, `storeys` |
| `naam`, `bouwlaag`, `klasse`, `oppervlakte`, `hoogte`, `breedte`, `lengte`, `onderkant`, `bovenkant`, `peil` | `name`, `storey`, `class`, `area`, `height`, `width`, `length`, `bottom`, `top`, `elevation` |

Een getal mag met een komma of met een punt.

### Een aanzicht in het blad zelf beschrijven

Een aanzicht hoeft niet eerst bewaard te zijn. Noem in plaats van een naam de soort, en zet
daaronder, ingesprongen, de snede en wat er te zien is:

```text
@aanzicht plattegrond breedte=150
  snede 1,2 m boven "00 begane grond"
  verberg meubels

@aanzicht doorsnede
  snede door as B vanaf links diepte 1,5 m

@aanzicht voor
  toon wanden, ramen, deuren

@aanzicht 3d
  toon bouwlaag "01 verdieping"
```

- **De soort:** `plattegrond`, `3d`, `doorsnede`, of een kant voor een aanzicht van opzij:
  `voor`, `achter`, `links`, `rechts`. In het Engels `plan`, `section`, `front`, `back`,
  `left`, `right`. Heet een bewaard aanzicht zo, zet de naam dan tussen aanhalingstekens.
- **`snede`** zet één snijvlak:

  | Regel | Wat |
  |---|---|
  | `snede 1,2 m boven "00 begane grond"` | horizontaal, gemeten vanaf het peil van die bouwlaag. Wat erboven ligt valt weg, en het beeld reikt tot 0,5 m onder dat peil |
  | `snede z = 4 m` | horizontaal, op een hoogte in het model |
  | `snede x = 3,5 m`, `snede y = 2 m` | verticaal, loodrecht op die as |
  | `snede door as B` | verticaal, langs een stramienlijn van het model |

  Achter een verticale snede mag `vanaf links` (of `rechts`, `voor`, `achter`): de kant waar
  u staat; wat tussen u en het snijvlak ligt, valt weg. Zonder: van links bij een snede
  loodrecht op x, van voren bij een snede loodrecht op y. Met `diepte 1,5 m` reikt het beeld
  niet verder dan die maat achter de snede. Maten zijn in m, of met `mm` of `cm` erachter.
- **`toon`** laat alleen de genoemde soorten zien, **`verberg`** zet soorten uit; `toon alles`
  zet alles weer aan. Een soort is een gewoon woord (`wanden`, `vloeren`, `daken`, `ramen`,
  `deuren`, `kolommen`, `balken`, `trappen`, `ruimten`, `funderingen`, `palen`, `wapening`,
  `meubels`, en hun Engelse namen), een IFC-klasse (`IfcWall`), of `bouwlaag "naam"` voor een
  hele bouwlaag. Meer soorten op één regel met komma's.
- **`maat`** zet een maat op een plattegrond, een aanzicht van opzij of een doorsnede. De maat
  hangt aan het model en loopt mee als het model verandert:

  | Regel | Wat |
  |---|---|
  | `maat stramien` | de maten tussen de stramienlijnen, het totaal eronder, en de bollen met de namen |
  | `maat as A tot as C` | de maat tussen twee stramienlijnen |
  | `maat totaal` | de buitenmaten van wat in beeld is, liggend en staand |
  | `maat peilen` | in een aanzicht of doorsnede: de peilen van de bouwlagen, met de maat ertussen |
  | `maat (2,3; 0) tot (4,7; 0)` | tussen twee punten in het model, in m. In een plattegrond (x; y), in een aanzicht (langs het beeld; z), of met drie getallen (x; y; z) |
  | `maat ruimten` | in elke ruimte (IfcSpace) haar breedte en diepte, in de ruimte zelf |
  | `maat element "Tafel"` | de maten van de elementen met die naam (of die GlobalId), hooguit zes |

  De waarden staan in mm, zoals op een bouwtekening. Liggende maten staan onder de tekening,
  staande links ervan, elke regel in een eigen rij, in de volgorde van het blad. Het beeld
  wordt kleiner zodat de maatlijnen eromheen passen. De maten zijn lijnen over het beeld
  heen, geen deel van de afbeelding: op papier blijven ze scherp.
- **`label ruimten`** zet in elke ruimte haar naam, en in een plattegrond haar vloeroppervlak
  eronder. Liggen er ruimten achter elkaar, dan krijgt alleen de voorste een naam en een maat:
  in een doorsnede de doorgesneden ruimte, in een plattegrond de bovenste.
- **Ruimten in beeld:** het model toont zijn ruimten niet, behalve als het blad ze noemt.
  `toon wanden, ramen, ruimten` tekent ze als lichtblauwe volumes over de bouwdelen heen; in
  een lijntekening alleen hun randen. Labels en maten aan ruimten werken ook zonder.
- **`schaal 1:100`** zet het beeld op die schaal; het bijschrift noemt hem. Past het model bij
  die schaal niet in de figuur, kies dan een kleinere schaal of een grotere `breedte`. Zonder
  de regel vult het model de figuur, en staat er geen schaal bij.
- In een 3D-beeld kunnen maten en een schaal niet: een afstand op het vel is daar geen
  afstand in het model. Er staat dan een regel onder de figuur.
- **`weergave`** kiest hoe het beeld getekend wordt:

  | Regel | Wat |
  |---|---|
  | `weergave draadmodel` | alleen de randen, ook van wat erachter ligt |
  | `weergave verborgen lijnen` | de randen in zwart op wit; wat achter een vlak ligt, is niet te zien. De gewone lijntekening van een plattegrond of doorsnede |
  | `weergave geschaduwd` | grijs met licht en randen; de standaard |
  | `weergave kleuren` | elk element in de kleur die het in het model heeft |

  In het Engels `wireframe`, `hidden line`, `shaded` en `colours`. Elementen waar het blad aan
  gekoppeld is, houden in elke weergave hun accentkleur.
- **Over een bewaard aanzicht heen:** dezelfde regels mogen onder `@aanzicht "Naam"` staan.
  De camera, de doos en de modellen komen dan van het bewaarde aanzicht, en de regels passen
  dat aan.
- **Wat niet in het model staat** (een bouwlaag, een stramienlijn, een woord dat geen soort
  is), staat als regel onder de figuur. Het beeld blijft dan zoals het zonder die regel was.
  Een stramienlijn die schuin loopt, kan geen snede zijn: een snede ligt langs x of y.
- **Bijschrift:** de soort, de snede, de schaal, de weergave als het niet de standaard is, en
  het model.
- **De snede is gevuld:** wat doorgesneden wordt (een wand, een vloer, een meubel) is op het
  snijvlak donker ingekleurd. Dat vraagt gesloten vormen in het model; een vorm met een gat
  kan verkeerd gevuld worden. Bij een draadmodel en bij een heel groot model blijft de snede
  open. Een bewaard aanzicht met alleen een doorsnededoos blijft open, zoals het was.
- **3D opengesneden:** onder `@aanzicht 3d` snijdt een verticale snede het model open naar de
  kijker toe; het blijft een 3D-beeld. Met `@aanzicht doorsnede` kijkt u recht op de snede.
- **Waar:** de schrijfwijze in `packages/core/src/aanzichtBlok.ts`, de vertaling naar een
  aanzicht in `packages/desktop/src/store/aanzichtDefinitie.ts`, de maatvoering in
  `packages/desktop/src/store/aanzichtMaten.ts`. Controle:
  `scripts/check-aanzicht-snede.mjs`; `scripts/fixtures/model/woning.ifc` is een kleine
  woning om het mee te proberen.

Zo haalt een rapport dat een rekenblad is zijn figuren uit het model: een toets van de
regelgeving met de plattegrond erbij, of een berekening met het element in beeld.

## Een tabel uit het model: `@tabel`

Een regel `@tabel` zet een tabel op het blad die uit het model van het project komt. De tabel
wordt bij het tonen uit het model gelezen: verandert het model, dan verandert de tabel mee.

```text
@tabel ruimten "Ruimten begane grond"
  waar bouwlaag = "00 begane grond"
  kolom "Ruimte" = naam
  kolom oppervlakte
  kolom "Vrije hoogte" = hoogte
  toets hoogte >= 2,6 m
  totaal oppervlakte
```

- **De eerste regel** noemt wat er in de tabel staat: `ruimten` (IfcSpace), een soort bouwdeel
  (`wanden`, `vloeren`, `ramen`, `deuren`, `kolommen`, `balken`, … of een IFC-klasse zoals
  `IfcWall`) of `bouwlagen`. Daarachter mag een titel tussen aanhalingstekens. `@table` doet
  hetzelfde.
- **`waar bouwlaag = "naam"`** laat alleen de rijen zien waar dat veld die tekst heeft. Het kan
  op `naam`, `bouwlaag` en `klasse`; meer regels gelden samen. Hoofdletters maken niet uit.
- **`kolom "Kop" = veld`** is een kolom; `kolom veld` neemt de naam van het veld als kop.
  Achter een maat mag een eenheid: `kolom hoogte mm`. Zonder kolommen krijgt de tabel de
  naam, de bouwlaag en de oppervlakte.
- **`toets veld >= maat`** stelt een eis aan elke rij (`>=`, `<=`, `>`, `<`). Er komen twee
  kolommen bij: de eis en het oordeel, voldoet in groen of voldoet niet in rood. De grenswaarde
  schrijft u zelf op; het blad kiest er geen. De grens mag ook een uitdrukking van het blad
  zijn, zoals een invoerveld: `toets hoogte >= h_eis`.
- **`totaal veld`** zet onderaan de som van dat veld.
- **`totaal A = veld`**, **`aantal n`**, **`kleinste h_min = veld`** en **`grootste h_max = veld`**
  geven een uitkomst van de tabel een naam. Die naam rekent door in de formules eronder.

### Rekenen met de tabel

```text
h_eis = ?{2,6} m

@tabel ruimten "Vrije hoogte per ruimte"
  kolom "Ruimte" = naam
  kolom "Vrije hoogte" = hoogte
  toets hoogte >= h_eis
  totaal A_tot = oppervlakte
  aantal n
  kleinste h_min = hoogte

A_gem = A_tot/n
UC_max = h_eis/h_min
```

- **Namen.** Een som en een kleinste of grootste waarde hebben de eenheid van het veld (m of
  m²), een aantal is een getal. Zonder rijen is er geen kleinste of grootste: die naam bestaat
  dan niet.
- **UC en oordeel.** Een toets telt mee in het oordeel van het blad, in de projectboom en op
  papier. Per rij is de UC de eis gedeeld door de waarde (bij `>=` en `>`) of de waarde gedeeld
  door de eis (bij `<=` en `<`); de hoogste telt. Eén rij die niet voldoet, keurt het blad af,
  ook als de formules van het blad wel voldoen.
- **Niet getoetst.** Rekent de grens niet, of is hij 0 of kleiner, dan staat er *niet getoetst*
  in de tabel en heeft het blad geen oordeel. Zo ook zonder model, en zolang het model nog
  gelezen wordt: de namen bestaan dan niet en de formules eronder geven een fout.
- **Elke rij telt.** De toets geldt voor elke rij van de tabel. Wie een deel wil toetsen, kiest
  de rijen met `waar`.

De velden:

| Veld | Wat |
|---|---|
| `naam`, `bouwlaag`, `klasse` | de naam van het element, zijn bouwlaag en zijn IFC-klasse |
| `oppervlakte` | het grondvlak van de vorm, in m² |
| `hoogte` | van onderkant tot bovenkant van de vorm |
| `breedte`, `lengte` | de korte en de lange zijde van de omhullende rechthoek in het grondvlak |
| `onderkant`, `bovenkant` | de hoogte in het model |
| `peil` | bij `bouwlagen`: het peil van de bouwlaag |

De getallen komen uit de vorm van het element in het model, niet uit hoeveelheden die het
tekenpakket erbij zette. Voor een ruimte met rechte wanden langs de assen is dat hetzelfde;
bij een schuin dak is de hoogte die van het hoogste punt, en bij een ruimte die schuin ligt
is de breedte die van de omhullende rechthoek.

- Wat niet te lezen is (een onbekend veld, een bron die niet bestaat), staat als regel onder
  de tabel. Zonder model staat er een regel met die melding.
- **Waar:** de schrijfwijze, de namen en de toets in `packages/core/src/modelTabelBlok.ts`
  (de app geeft het model mee als gegevens: `model/modelVoorRekenen.ts` en
  `rekenen/modelCache.ts`), het tekenen van de tabel in `packages/desktop/src/store/modelTabel.ts`
  en `components/model/modelTabelBlok.ts`, het oordeel van het blad in
  `components/calc/bladLezen.ts`. Controle: `scripts/check-model-tabel.mjs`.

## De beelden van een blad: `beeld()`

Een rekenblad heeft een eigen verzameling beelden op naam: een PNG, JPEG of SVG, met een
onderschrift. Ze gaan mee in het projectbestand ([projectmodel.md](projectmodel.md),
`openaec::calcsheet::blad::beelden`). Een beeld komt uit Open FEM Studio (`@fembeeld`, hieronder), van de
API (`sheet_set_image`, [mcp.md](mcp.md)) of van de gebruiker. De regel `beeld` zet er een
op het blad, op het scherm en op papier:

```text
beeld("vl_mxx")
beeld("schets"; 120)
```

- **De naam** staat tussen aanhalingstekens: letters, cijfers en `_`, niet beginnend met een
  cijfer, ten hoogste 64 tekens. `image("…")` doet hetzelfde.
- **De breedte** op papier in mm (30 tot 180, ook `12 cm`); zonder: de breedte van de tekst.
- **Onderschrift:** de titel van het beeld; bij een beeld van een `@fembeeld`-blok de titel
  van nu, in de taal van het blad, met de versie van FEM Studio erachter.
- **Ontbreekt het beeld**, dan staat er een nette melding ("Beeld "vl_mxx" ontbreekt."); het
  blad rekent gewoon verder. Een fout in de regel zelf is ook een melding op die plek.
- **Verouderd:** een beeld uit FEM Studio heeft de sleutel van het model en de view waaruit
  het kwam. Is het model sindsdien veranderd, dan staat het beeld er met de melding dat het
  verouderd is, ook op papier, tot de app het nieuwe beeld heeft.
- **Waar:** `packages/core/src/bladBeeld.ts` (de figuur, het nalezen en het invullen); de app
  vult de figuur na het opschonen van de uitwerking (`rekenen/femBeelden.ts`), net als de
  bronvermelding van `@bron`. Controle: `scripts/check-blad-beelden.mjs`.

## Beelden uit Open FEM Studio: `@fembeeld`

Het blok `@fembeeld` vraagt beelden van een `@fem`-plaatmodel aan Open FEM Studio: de
belastingen in 3D, de vervorming, de reacties, of een uitkomst van de plaat in kleur
(`w`, `mxx`, `myy`, `mxy`, `vx`, `vy`). Per regel één beeld:

```text
@fembeeld vloer
  vl_last_G: lasten; G
  #if heftruck ≥ 1
  vl_last_HT: lasten; HT1
  #end if
  vl_mxx_max: mxx; max:UGT_1|UGT_2
  vl_vx: vx; concat("absmax:"; kc_U); boven
  vl_w: vervorming; BGT; iso; "Vervorming BGT"
@end
beeld("vl_mxx_max"; 120)
```

`naam: wat; bron [; aanzicht] [; "titel"]`:

- **naam**: de naam van het beeld in het blad. Namen gelden per blad: kies een voorvoegsel
  per blok.
- **wat**: `lasten`, `vervorming`, `reacties`, of `w`, `mxx`, `myy`, `mxy`, `vx`, `vy`
  (`mx` en `my` mogen ook). Engels: `loads`, `deformation`, `reactions`.
- **bron**: een belastinggeval of combinatie van het model, of een omhullende over
  combinaties: `max:`, `min:` of `absmax:` met de namen, gescheiden door `|`. Zonder namen
  na de dubbele punt: alle combinaties. Een omhullende hoort bij een uitkomst van de plaat,
  niet bij lasten of vervorming. Ook een uitdrukking die zo'n tekst geeft, zoals
  `concat("max:"; kc_U)`. Gebruik `|` en geen komma: een komma wordt in de rekentaal een
  liggend streepje.
- **aanzicht**: `iso`, `boven`, `voor` of `zij` (`top`, `front`, `side`). Zonder: `iso` bij
  lasten, vervorming en reacties, `boven` bij een uitkomst van de plaat.
- **titel**: het onderschrift, tussen aanhalingstekens. Zonder: een onderschrift in de taal
  van het blad, zoals "Moment m_xx [kNm/m] — omhullende (max) over UGT_1, UGT_2, bovenaanzicht".
- `#if … #else … #end if` kiest regels, net als in een `@fem`-blok; `// …` is commentaar.

Het blok rekent niets. Het gebruikt het model zoals het `@fem`-blok erboven het gerekend
heeft; is dat er (nog) niet, dan staat er dat de beelden op het model wachten, en tonen de
figuren wat het blad al heeft. Elk beeld krijgt een **sleutel**: de hash van de gevallen van
het model (met hun invoer), de factoren van de combinaties die het beeld gebruikt en de view.
Een andere last of maas geeft voor elk beeld een andere sleutel; een andere factor alleen
voor de beelden die die combinatie gebruiken.

**Ophalen.** De desktop-app haalt de beelden die ontbreken of verouderd zijn op zodra het
model gerekend is, in elke weergave van het blad (ook visueel + uitvoer en het
afdrukvoorbeeld, dat zelf alleen leest), en vóór het afdrukken. Het actieve blad rekent
daarvoor in de werkruimte door met dezelfde sleutel als de uitwerking: geen extra rekenwerk,
en bij snel typen alleen de laatste stand. Eerst `gui_start_app` met `render_only: true`: een
eigen, onzichtbare app van FEM Studio alleen voor beelden, naast de FEM Studio die de
gebruiker misschien open heeft (een oudere server zonder dat veld: dan zonder). Dan één
`gui_render_views` per blok met alleen die beelden. Het model gaat mee als de invoer van
`solve_open_fem_3d` zonder lasten, met per geval de lasten (`cases`), de gebruikte
combinaties en de views. Een vlaklast op een rechthoek (of op een plaat met een naam) en
een puntlast rekent het model als knooplasten; voor een beeld met lasten gaan ze daarnaast
mee als vlak en punt (`cases[].displayLoads`, omlaag positief), zodat het beeld vlakken en
punten tekent in plaats van honderden pijltjes. Een vlaklast op alle platen en het eigen
gewicht blijven een gewone vlaklast. Die vlakken en punten tellen mee in de sleutel van een
lastbeeld. De beelden komen bij
het blad, met bron `fem-studio`, de sleutel, de datum en de versie van FEM Studio. Wat deze
sessie al ophaalde, komt na ongedaan maken uit de sessie terug. Gaat het mis, dan staat de
melding op het scherm bij het beeld en vraagt de app het niet bij elke ronde opnieuw; de knop
*Beelden opnieuw ophalen* onder het blok (in het afdrukvoorbeeld: in de balk bovenaan)
probeert het weer. Draait de FEM Studio van de gebruiker al zonder stuurkanaal
(`APP_DRAAIT_ZONDER_KANAAL`), dan zegt de melding wat te doen: het stuurkanaal aanzetten
onder Instellingen › AI-assistent (MCP), of FEM Studio sluiten. Buiten de desktop-app (de
browserversie, de controlescripts, de rekendienst) is er geen FEM Studio: dan staat er dat de
beelden alleen in de desktop-app beschikbaar zijn.

**Waarom apart.** `gui_render_views` werkt alleen in de draaiende app van FEM Studio. Een
rekenblad (`@toets`, `@kern`, `@fem`) mag die app nooit aansturen: de FEM-brug weigert `gui_*`
daar. De beelden gaan via een eigen opdracht (`fem_studio_beelden`) met een eigen, kleine
lijst: `gui_status`, `gui_start_app` en `gui_render_views`. De tool en de argumenten komen
niet uit de rekentekst maar van de app.

**Waar:** `packages/core/src/femBeeldBlok.ts` (lezen, sleutels, argumenten, tonen); in de app
`rekenen/femBeeldenOphalen.ts` (ophalen, zuiver) en `rekenen/femBeelden.ts` (de brug en de
store); de brug in `src-tauri/fem-brug/src/lib.rs` (`BEELD_TOOLS`). Controle:
`scripts/check-blad-beelden.mjs`, met een nagebootste FEM-brug en het schema van
`gui_render_views` in `scripts/fixtures/fem/gui_render_views.schema.json`.

## Een normartikel in een eigen PDF: `@bron`

Een regel koppelt een normartikel aan de pagina in een PDF van de gebruiker:

```text
@bron #4 p. 57 "NEN-EN 1995-1-1, 6.1.7(2)"
@bron "D:\Normen\NEN-EN 1993-1-1.pdf" p. 41 "NEN-EN 1993-1-1, 6.2.5"
@bron https://voorbeeld.nl/norm.pdf p. 3 "Norm"
```

- **Het doel:** het kenmerk van een PDF-blad in het project (`#4`), een pad op schijf of een
  adres (http of https). Een pad met spaties staat tussen dubbele aanhalingstekens. Daarna
  de pagina (`p. 57`, `p.57`, `pagina 57`, `page 57`) en tussen aanhalingstekens de norm en
  het artikel. Pagina en omschrijving mogen weg. Alleen nummers en een eigen omschrijving:
  geen normtekst in het blad.
- **Op het scherm** staat *Bron:* met de omschrijving als link, en erachter het PDF-blad met
  zijn naam (of de bestandsnaam) en de pagina. Een klik op een PDF-blad opent dat blad op
  die pagina; een adres opent in de browser met `#page=`; een pad op schijf opent in de
  app in een venster op die pagina (alleen een `.pdf`, en alleen in de app op de computer:
  de browser kan geen pad lezen). Een blad dat er niet is of geen PDF is, geeft een melding.
- **Op papier** staat dezelfde regel als bronvermelding, zonder link:
  *Bron: NEN-EN 1995-1-1, 6.1.7(2) (blad #4 Normtekst hout, p. 57)*.
- **Rekenen** verandert er niet door; binnen `#hide` staat de regel er niet. Het pad of adres
  blijft letterlijk (de kern leest er geen namen of verwijzingen in).
- **Samenhang met de normbestanden:** het tabblad *Normbestanden* bewaart PDF's alleen op
  deze computer; een PDF-blad gaat mee in het projectbestand. Voor een verwijzing die bij
  een collega ook werkt: een PDF-blad (let op het auteursrecht van de norm), of een pad op
  een gedeelde schijf.
- **Waar:** `packages/core/src/bronBlok.ts` (lezen en de html), in de app
  `components/calc/bronnen.ts` (invullen en openen) en `BronVenster.tsx`. Controle:
  `scripts/check-bronnen.mjs`.

## Keuzes uit de nationale bijlage: `//@nb`

Een blad merkt een waarde die uit de nationale bijlage komt met een commentaarregel:

```text
γ_M0 = 1.0
//@nb γ_M0 6.1(1)
```

- **De regel:** `//@nb naam artikel`, op een eigen regel, meestal direct onder de toekenning.
  Voor de rekentaal is het commentaar (zoals `//@eenheid` van het canvas-blad): het rekenen
  verandert er niet door. Schrijf in het artikel alleen nummers (`6.1(1)`, `NB.2 – A1.1`),
  geen normtekst.
- **De waarde** is de laatste uitkomst van die naam, ook als hij verborgen staat (`#hide`).
  Een merkteken in een tak van `#if` die niet geldt, of bij een naam die het blad niet
  uitrekent, telt niet mee: zo merkt de ligger γ_M0 en γ_M1 voor staal, en staan ze bij hout
  niet in de tabel. Een verkeerd gespelde naam verdwijnt daardoor ook uit de tabel.
- **Uit de projectgegevens** komen erbij: `K_FI`, `windgebied` en `terreincategorie`, als de
  rekentekst ze noemt (niet in commentaar).
- **In beeld:** onder de uitwerking een tabel *Gekozen waarden uit de nationale bijlage*
  (symbool, waarde, artikel), met daarboven de nationale bijlage die de projectgegevens voor
  de normen van het blad vastleggen ([projectmodel.md](projectmodel.md#normen-en-nationale-bijlagen)).
  Op papier staat de tabel onder het blad, alleen bij een blad met een merkteken: een blad
  zonder blijft op papier gelijk.
- **In de modules:** de ligger merkt γ_M0 en γ_M1 (staal), de balklaag ψ_0 en ψ_2.
- **Samenhang met de landenkeuze (pull request #30):** #30 zegt per blad of het op een andere
  norm of bijlage rust dan het land van het project. Deze tabel laat zien wélke waarden uit
  een bijlage komen; met #30 erbij is dat het lijstje dat in een ander land opnieuw moet
  worden bekeken.
- **Waar:** `components/calc/nbKeuzes.ts` (lezen, ook in de rekenworker) en `NbKeuzesTabel`
  in `components/calc/BladNormen.tsx`. Controle: `scripts/check-nb-keuzes.mjs`.

## `#include` van een bestand op schijf

Vaste waarden en macro's in een eigen `.cpd`-bestand, voor meerdere bladen:

```text
project/
├── main.ifcx
└── lib/
    ├── constants.cpd
    └── more.cpd
```

```text
#include lib/constants.cpd
my_pi
```

- **Pad:** een relatief pad geldt vanaf de map van het projectbestand; in een ingevoegd
  bestand vanaf de map van dat bestand (`#include more.cpd` in `lib/constants.cpd` leest
  `lib/more.cpd`). Een absoluut pad (`C:\data\x.cpd`, `/home/…/x.cpd`) geldt zoals het er
  staat. De ingebouwde bestanden van de app gaan voor.
- **Genest** mag; elk bestand komt één keer in het blad. Een kring (a voegt b in, b voegt a
  in) wordt herkend: de tweede keer komt er een melding in plaats van het bestand.
- **Opslaan:** de `#include` blijft een verwijzing; het bestand op schijf is de bron. Het
  project bewaart van elk ingevoegd bestand wel een kopie van de laatst gelezen tekst
  (`openaec::calcsheet::blad::includes`, [projectmodel.md](projectmodel.md)). Zo opent en rekent het
  project ook zonder het bestand.
- **Bijwerken:** de desktop-app leest de bestanden bij openen, bij focus van het venster,
  vóór afdrukken en elke twee seconden (dezelfde wachter als de gekoppelde bestanden).
- **Meldingen**, op het scherm en op papier, in de taal van de uitvoer:
  - een bestand dat niet bestaat en geen kopie heeft: een rode regel met het gevraagde pad
    en waar gezocht is;
  - een kring: een rode regel met de keten;
  - het bestand is weg, het blad staat in de webversie (die leest niets van schijf) of het
    project is nog niet opgeslagen: met een kopie rekent het blad daarmee en zegt een gele
    regel van wanneer de kopie is; zonder kopie een rode regel met wat te doen.
- **Code:** `packages/core/src/include.ts` (sleutels, invoegen, meldingen),
  `packages/desktop/src/store/includes.ts` (lezen en kopieën) en
  `packages/desktop/src/components/calc/includeBestanden.ts` (de wachter in de app).
  Controle: `scripts/check-include.mjs`.

## Tekeningen in het blad

- **SVG met waarden uit het blad:** `'<line x1="'a'" y1="'b'"/>`
- **`@svg … @end`:** handgeschreven SVG
- **Maten intypen in een tekening:** zet `data-invoer="L"` op de `<text>` bij een maat in
  een `@svg`, of in een `@3d` een regel `maat x1 y1 z1 x2 y2 z2 L` (maatlijn) of
  `veld x y z L` (alleen het getal). Is `L` een invoerveld, dan staat de tekening boven het
  invoerformulier en wijzig je de maat door erop te klikken. `<svg data-titel="Aanzicht">`
  geeft het tabje een naam. Is de tekening een tabel, zet dan `data-tabel="ja"` op de `<svg>`:
  elk getal staat in zijn cel zonder de naam ervoor. `balk … b h draai` draait de doorsnede om de as, in graden.
- **`@img(file.svg)`:** een SVG-bestand komt in het blad, via dezelfde weg als `#include`
- **`@img(file.png|jpg|…)`:** een afbeelding
- **`@iframe https://… hoogte=120mm`:** een externe pagina, laadt pas na bevestiging, in een
  sandbox
- **`@js hoogte=90mm titel="…" bibliotheek=three … @end`:** JavaScript met de waarden van het
  blad als `calc`, pas na bevestiging, afgeschermd en zonder netwerk. Een draaibaar model kan
  met `calc.wereld3d()`, een knop met `addEventListener` (geen `onclick=`)
- **`@ifcx <bron> hoogte=340 papier=ja ifc=ja beeld=ja taal=en`:** het 3D-model van een
  module als IFCX-document, gemaakt door een generator uit de waarden van het blad op die
  plek (bronnen: `balklaag`, `vloer-op-palen`). Een draaibaar beeld, met de attributen bij
  een klik. `ifc=ja` (of `{{…}}`) zet de elementen ook in de IFC van het project: *Voeg
  geometrie toe aan IFC*. `beeld=nee` laat het beeld weg; in een `#hide`-stuk levert het blok
  alleen het IFC-stuk. Zie [ifc-export.md](ifc-export.md)

## Een lijnlast of puntlast uit belastingen: `@last`

Een blad rekent de last op een ligger of kolom uit door belastingen te vermenigvuldigen
met een belastingbreedte, oppervlak of lengte en ze op te tellen, gescheiden in blijvend
(G) en veranderlijk (Q). De belastingen uit hoofdstuk 5 van het rapport bestaan in elk
blad onder hun symbool (`g_v3 = 7.75 kN/m^2`); een regel mag ook een eigen uitdrukking
zijn.

```text
@last q_L1 "Ligger L1, as 2" lijn
  g_v3; 3.6 m
  g_w1; 1
  Q: q_k1; 3.6 m; "vloer, categorie A"
  25 kN/m^3*0.3 m*0.5 m
@end
q_Ed = 1.2*q_L1,G + 1.5*q_L1,Q
```

- **De kop:** `@last symbool "naam" lijn` of `… punt`. De naam en de soort mogen weg;
  zonder soort is het een lijnlast. `lijn` geeft een kracht per lengte (kN/m), `punt` een
  kracht (kN).
- **Een regel:** `[G:|Q:] bron; factor; …; "omschrijving"`. De bron en elke factor zijn
  uitdrukkingen met eenheden; hun product is de bijdrage van de regel. Zonder voorvoegsel
  is een regel blijvend, met `Q:` veranderlijk. Een laatste deel tussen aanhalingstekens
  is de omschrijving. Zonder omschrijving staat bij een belasting uit het project haar
  naam uit hoofdstuk 5 (`EvalOpties.project.namen`). Lege regels en regels met `//` tellen
  niet; `#if` en `#for` werken in dit blok niet. Een waarde uit een ander blad mag:
  `#2.R_A; 1`.
- **De uitkomst:** `q_L1` is de som, `q_L1,G` het blijvende en `q_L1,Q` het veranderlijke
  deel. Een symbool zonder liggend streepje krijgt `_G` en `_Q` (`Gk_G`, `Gk_Q`). Beide
  delen bestaan altijd, ook als ze 0 zijn.
- **Controle:** het product van elke regel moet een kracht per lengte zijn (lijn) of een
  kracht (punt). Klopt dat niet, is een naam onbekend of rekent een regel niet, dan staat
  het blok als NIET GEREKEND met het regelnummer en de reden, en bestaan de uitkomsten
  niet.
- **Op het blad:** een tabel met een raster en een gekleurde kop. In de kop staat het
  symbool, daarna de kolommen b, l, p_rep, G en Q. Per regel: de omschrijving, de eerste
  maat (b), de tweede (l; bij een lijnlast zonder tweede maat een 1), de belasting (p_rep)
  en de bijdrage in de kolom G of Q. Een kolom zet zijn eenheid in de kop als elke cel
  dezelfde heeft; anders staat de eenheid bij de cel. Een regel zonder omschrijving die
  geen belasting uit het project is, heeft een witte cel. Getallen in een kolom staan met
  hun decimaalteken onder elkaar. Onder de tabel staat de som: Σ, G, Q
  en de eenheid. De tabel staat ook op papier en in het eenhedenstelsel.
- **Waar:** `packages/core/src/lastBlok.ts`; `leesLastBlok` en `schrijfLastBlok` lezen en
  schrijven het blok als structuur, zonder te rekenen. De controle:
  `scripts/check-last-blok.mjs`.

## De kosten van wat het blad uitrekent: `@kosten`

Een blad zet naast zijn toetsing de kosten: posten met een hoeveelheid uit het blad, een
eenheid en een prijs. Verandert de vloerdikte, dan veranderen het beton, de wapening en
het totaal mee.

```text
@kosten K "Vloer op palen, per m² vloer"
  "Beton C30/37"; h*1 m^2; m^3; 145
  "Wapening B500B"; m_s; kg; 1.35
  "Vlechten"; m_s; kg; 0.45; arbeid
  "Prefab paal"; 1 m^2/(L_x*L_y); st; 950
@end
K_vloer = K*A_vloer
```

- **De kop:** `@kosten symbool "naam"`. De naam mag weg.
- **Een regel:** `"omschrijving"; hoeveelheid; eenheid; prijs`, met daarachter als het
  geen materiaal is de kostensoort: `arbeid`, `materieel`, `onderaannemer` of `stelpost`.
  De hoeveelheid en de prijs zijn uitdrukkingen uit het blad. Lege regels en regels met
  `//` tellen niet; `#if` en `#for` werken in dit blok niet. Een waarde uit een ander blad
  mag: `"Palen"; #2.n_palen; st; 950`.
- **De hoeveelheid:** heeft ze een eenheid, dan rekent het blok haar om naar de eenheid
  van de post (`0.25 m*1 m^2` is 0,25 m³). Een kaal getal geldt in de eenheid van de post.
  Een eenheid die de rekenkern niet kent, zoals `st` of `post`, is een telling: daar hoort
  een kaal getal bij.
- **De prijs:** een getal, in euro per eenheid.
- **De uitkomst:** `K` is het totaal en `K_1`, `K_2`, … het bedrag van elke post, in de
  volgorde van het blok, als getallen in euro. Heeft het symbool een liggend streepje,
  dan `K_v,1`. Het blad rekent ermee verder, en het totaal telt als uitkomst van het blad:
  een variant kan het als uitkomst tonen.
- **Rekenen:** het blok rekent met de rekenkern van Open Calc Studio. Elke regel is daar
  een post: het bedrag is hoeveelheid maal prijs, half omhoog afgerond op centen, en het
  totaal is de som van de afgeronde bedragen. Een begroting met dezelfde posten komt zo op
  hetzelfde bedrag.
- **Controle:** past een hoeveelheid niet bij de eenheid van de post, is een naam
  onbekend of is de prijs geen getal, dan staat het blok als NIET GEREKEND met het
  regelnummer en de reden, en bestaan de uitkomsten niet.
- **Op het blad:** op het scherm één regel met het bedrag en de knop **Kosten openen**. Op
  papier een tabel met per post de omschrijving, de hoeveelheid, de eenheid, de prijs en het
  bedrag, en eronder het totaal.
- **Het venster Kosten:** de knop opent het recept van het blok als tabel die je invult
  (`components/calc/KostenVenster.tsx`). Per post de omschrijving, de hoeveelheid, de
  eenheid, de prijs en de kostensoort. De hoeveelheid en de prijs zijn uitdrukkingen: met ƒ
  zet je een invoerveld of een uitkomst van het blad in de hoeveelheid, of je typt zelf een
  formule. **＋ Post** voegt een regel toe, **＋ Artikel uit prijslijst** een artikel van het
  project. Elke wijziging gaat als gewone rekentekst naar het blad
  (`store/kostenRecept.ts`, `zetKostenBlok`): het blad rekent mee, ongedaan maken werkt,
  en de rest van de bladtekst blijft letter voor letter staan. Een post die nog niet af
  is, staat alleen in het venster. Het bedrag per post en het totaal komen uit het blad.
- **Een recept bewaren:** **Bewaren als recept…** bewaart de posten onder een naam op deze
  computer; **Recept laden…** zet ze in het blok van een ander blad of project. De
  formules rekenen met de namen van het blad waar het recept in komt: heet iets daar
  anders, pas de formule dan aan.
- **In het model:** elk blok dat rekent staat in het IFCX-document van het project als
  begroting (`IfcCostSchedule`, attribuut `openaec::calcsheet::kosten`: het totaal in euro en het bedrag
  per kostensoort) onder zijn blad, met een post per regel (`IfcCostItem`, attribuut
  `openaec::calcsheet::kostenpost`: de kostensoort en de naam uit het blad; de prijs en het bedrag in
  `openaec::cost::estimateItem`, de hoeveelheid in `openaec::quantity`). Afgeleid, zoals de uitkomst: bij het openen rekent de app opnieuw uit de tekst.
  De controle: `scripts/check-kosten-venster.mjs`.
- **In de modules:** de tweepaalspoer, de poer op drie of vier palen, de vloer op palen
  en de balklaag hebben een sectie Kosten met zo een blok. De hoeveelheden komen uit de
  invoer van het blad, de prijzen zijn invoervelden (`P_bet`, `P_wap`, `P_bek`, `P_paal`) met een
  beginwaarde, en `f_wap` is de toeslag op de wapening in procenten. Bij de vloer op palen
  volgt de prijs van de paal uit het paaltype en de maat: een prijs per meter, geleverd en
  aangebracht, maal de paallengte `L_paal`, plus wat elke paal los kost (uitzetten,
  doormeten, schroefpunt). De aan- en afvoer van de stelling (`P_st`) verdeelt het blad over
  de vloer van het hele werk (`A_werk`); met `f_pl` schaal je de paalprijs naar een offerte.
  De tabel volgt het CROW Handboek Funderingen (prijspeil 2008) en de inputprijsindex van
  het CBS. Het blad telt ook de CO₂-uitstoot van de materialen per m² vloer (`CO2`, alleen
  A1 tot en met A3). De balklaag rekent per m² vloer: het
  hout van de balken (b × h maal de lengte, gedeeld door h.o.h. maal de lengte van de
  vloer) tegen een prijs per m³ die bij de sterkteklasse hoort (`P_C18` tot en met
  `P_GL28h`), de vloerplaat (`P_pl` per m³), oplegging en bevestiging per steunpunt
  (`P_opl`), het stellen per balk (`P_stel`) en het leggen van de plaat per m² (`P_leg`);
  met de trillingstoets aan kent het blad de breedte van het vloerveld en staat het totaal
  voor dat veld erbij (`K_vloer`). Een onderslag en een raveelbalk rekenen per ligger. De
  prijzen zijn voorbeelden, geen prijslijst: vul de prijzen van het werk in. Het totaal
  `K` is het doel bij optimaliseren ([varianten.md](varianten.md)): de goedkoopste
  afmeting die voldoet. Wat elke module telt, staat in haar eigen document en op het
  scherm onder de tabel. De controle: `scripts/check-kosten-onderdelen.mjs`.
- **Een eigen post:** zet in de code van het blad een regel in het blok, bijvoorbeeld
  `"Werkvloer"; l_poer*b_poer; m^2; 12`. Het blad rekent hem mee in `K`. Een blad uit een
  module blijft van die module, met zijn beeld en zijn invoer; het heet dan aangepast, en
  Bladen bijwerken slaat het standaard over, omdat bijwerken de eigen regel zou wegvagen.
  Zonder de code te openen gaat dat met **＋ Post** in het venster Kosten.
- **Nog niet:** opslagen en btw, prijzen uit een prijsbibliotheek, en een recept dat
  meer bladen delen.
- **Waar:** `packages/core/src/kostenBlok.ts`; `leesKostenBlok` en `schrijfKostenBlok`
  lezen en schrijven het blok als structuur, zonder te rekenen. De rekenkern staat in
  `packages/core/src/kostenkern/` (zie de LEESMIJ daar). De controle:
  `scripts/check-kosten-blok.mjs`.

### Artikelen uit de prijslijst

Een regel mag naar een artikel in de **prijslijst van het project** verwijzen in plaats
van zelf een prijs te noemen:

```
@kosten K "Vloer op palen, per m² vloer"
  artikel NL.BOUW.B.002; h*1 m^2
  artikel NL.BOUW.B.003; m_wap*1 m^2
  "Vlechten"; m_wap*1 m^2; kg; 0.45; arbeid
@end
```

- **De regel:** `artikel code; hoeveelheid`. De omschrijving, de eenheid, de prijs en de
  kostensoort komen uit de lijst. De hoeveelheid werkt zoals bij een gewone post: ze
  wordt omgerekend naar de eenheid van het artikel. Artikelen en gewone posten mogen door
  elkaar staan. De code mag ook het artikel-ID uit de bibliotheek zijn.
- **De lijst:** staat in het scherm met de projectgegevens, onder **Prijslijst**, en wordt
  met het project bewaard. Wie daar een prijs verandert, verandert hem in elk blad en in
  elk recept dat het artikel gebruikt.
- **Een prijsbibliotheek inlezen:** de knop leest een bibliotheek in het JSON-formaat van
  Open Calc Studio (`resources` met `code`, `description`, `unit`, `resourceType` en
  `defaultUnitPrice`). Een voorbeeld staat in `docs/voorbeelden/prijsbibliotheek.json`.
  Een artikel met een code die er al staat, wordt bijgewerkt. Een bibliotheek in een
  andere valuta dan de euro wordt geweigerd.
- **Indicaties:** alleen `defaultUnitPrice` is een prijs. Een `referenceUnitPrice` is een
  indicatie zonder bron en peildatum: hij staat als voorstel in de lijst en rekent pas
  mee als de gebruiker hem overneemt of een eigen prijs invult. Een prijs die zo is
  vastgesteld, blijft staan als een nieuwe versie van de bibliotheek alleen een indicatie
  heeft.
- **Controle:** staat een artikel niet in de lijst, of heeft het daar geen prijs, dan
  staat het blok als NIET GEREKEND met het regelnummer en de code.
- **Op het blad:** de tabel noemt de code van het artikel achter de omschrijving.
- **Waar:** `packages/core/src/prijslijst.ts`; de lijst gaat als `EvalOpties.prijzen` naar
  de rekenkern (`store/projectPrijzen.ts`, `evalOptiesVan`). De controle:
  `scripts/check-kosten-recept.mjs`.

### Recepten

Een **recept** is een rekentaalbestand met een `@kosten`-blok, dat een blad invoegt met
`#include`. Zo delen meer bladen dezelfde opbouw van de kosten:

```
h = ?{250}*(mm)
L_x = 3.6 m
L_y = 3.6 m
m_wap = 22.5 kg/m^2
l_paal = 18 m
#include recept/vloer-op-palen.cpd
K_vloer = K*120
```

- **De namen:** het recept rekent met de namen van het blad. Welke het nodig heeft, staat
  als commentaar in het blok. Heet iets in het blad anders, zet er dan een regel voor,
  zoals `m_wap = m_s`.
- **Meegeleverd:** `recept/vloer-op-palen.cpd` geeft de kosten per m² vloer uit beton,
  wapening, palen en heiwerk, met `h`, `L_x`, `L_y`, `m_wap` (kg/m²) en `l_paal`. De
  artikelen hebben de codes van de Nederlandse prijsbibliotheek van Open Calc Studio; de
  prijzen staan in de prijslijst van het project.
- **Een eigen recept:** een `.cpd`-bestand naast het projectbestand, bijvoorbeeld
  `recepten/poer.cpd`, werkt hetzelfde. Voor zo'n bestand gelden de regels van `#include`:
  het project bewaart een kopie.
- **Waar:** `packages/desktop/src/templates/rekentaal-includes.ts` (`RECEPTEN`).

## Een plaatmodel: `@fem`

Een blad bouwt een plaatmodel op en laat het door Open FEM Studio rekenen
(`solve_open_fem_3d`): platen van verschillende dikte die tegen elkaar liggen, veren,
lijnsteunen, belastinggevallen en combinaties. Daarna rekent het blad verder met de
uitersten per combinatie, de veerreacties en de waarde op een punt of over een strook.
Alles staat in [fem-model.md](fem-model.md); in het kort:

```text
@fem vloer
  materiaal 33 GPa; 0.2
  maas 0.5 m
  plaat 0; 0; 10 m; 10 m; 250 mm
  plaat 4.5 m; 4.5 m; 1 m; 1 m; 450 mm
  veren 0; 0; 3; 3; 5 m; 5 m; 200 MN/m; 400 mm
  geval G
    eigengewicht 25 kN/m^3
  geval Q
    vlaklast 5 kN/m^2; 0; 0; 5 m; 10 m
  combinatie UGT = 1.2*G + 1.5*Q
  beeld UGT mx
@end
m_Ed = vloer.UGT.mx_max
m_ks = -fem_strook(vloer; "UGT"; "mx"; 5 m; 3.75 m; 5 m; 6.25 m)
```

Het antwoord wordt opgezocht en vastgelegd zoals bij `@toets` hieronder; zonder antwoord
staat het blok als NIET GEREKEND, nooit met een uitkomst.

## Een staafwerk: `@fem` met staven

Hetzelfde blok rekent een staafwerk, vlak (x en z) of ruimtelijk: een ligger, een
portaal, een kap. Het blad schrijft de doorsneden, de knopen en staven met hun
scharnieren, de opleggingen en de lasten; Open FEM Studio rekent alle gevallen in één
aanroep (`solve_open_fem_3d_batch`) en het blad rekent verder met N, V, M, de doorbuiging,
de reacties en de knikfactor. Alles staat in
[fem-model.md](fem-model.md#een-staafwerk-staven-in-fem). Een ligger kan in vijf regels:
een profiel (`doorsnede HEA200`, staal), twee knopen, een staaf, twee steunen en een
lijnlast, zonder geval; het blok tekent dan zelf de lasten, M, V en de doorbuiging, en
`ligger.s1.M_max` is het grootste moment. De woorden mogen ook in het Engels (`node`,
`beam`, `support`, `pin`, `roller`, `lineload`). Een groter voorbeeld:

```text
@fem kap
  materiaal 11000 N/mm^2; 690 N/mm^2
  rechthoek spoor: 59 mm; 156 mm
  knoop A: 0; 0
  knoop B: L; 0
  knoop nok: L/2; h_nok
  staaf spoor_l: A; nok; spoor; scharnier eind
  staaf spoor_r: nok; B; spoor
  steun A; scharnier
  steun B; scharnier
  geval G
    eigengewicht 4.2 kN/m^3
  geval S
    lijnlast spoor_l; q_s; projectie
    lijnlast spoor_r; q_s; projectie
  combinatie UGT = 1.2*G + 1.5*S
  beeld UGT M
@end
M_Ed = kap.UGT.spoor_l.M_max
H = kap.UGT.A.Rx
V_2 = fem_staaf(kap; "UGT"; "spoor_l"; "V"; 2 m)
```

- Een staaf loopt door over een knoop op zijn as: een hanenbalk hangt zo aan een spoor.
- Een lijnlast gaat omlaag (`z`), langs `x`, loodrecht op de staaf (`lokaal`) of per meter
  grondvlak (`projectie`, voor sneeuw); een puntlast staat op een knoop of op een staaf.
- `analyse tweede-orde` rekent elke combinatie apart; `knikvormen n` geeft
  `kap.UGT.alpha_cr`.
- `fem_krachten(kap; "spoor_l"; "UGT")` geeft de snedekrachten van een staaf als
  `forces_envelope` voor een `@toets`-blok, bijvoorbeeld de houttoets
  `check_timber_beams`.

## Een rekentool met geneste invoer: `@kern`

Een rekentool van Open FEM Studio waarvan de uitkomst uit getallen bestaat, zoals de
rekenkernen van `solve_native_fem` (het drielagenmodel voor de wapening van een plaat, de
scheurwijdte volgens NEN-EN 1992-1-1 7.3.4). Elke regel is `pad = uitdrukking`; een pad
met punten bouwt de geneste invoer op. Daarna rekent het blad verder met de getallen uit
het antwoord. Alles staat in [fem-kernen.md](fem-kernen.md); in het kort:

```text
@kern drie = solve_native_fem
  inputs.kind = "threeLayer"
  inputs.input.forces = {nx: 0, ny: 0, nxy: 0, mx: m_x/(1 kN), my: 0, mxy: 0, vx: 0, vy: 0}
  inputs.input.thicknessMm = h
  inputs.input.topSkinMm = 2*a_b
  inputs.input.bottomSkinMm = 2*a_o
  inputs.input.topReinforcement = {asX: 524, asY: 524}
  inputs.input.bottomReinforcement = {asX: 754, asY: 754}
  inputs.input.fcdMpa = f_cd
  inputs.input.fydMpa = f_yd
  inputs.input.nuPrime = 0.88
  inputs.input.compressionModel = "ec2AnnexF"
@end
A_sx = drie.result.bottom.requiredAsXmm2PerM*mm^2
```

- Eenheden volgen het einde van de naam van het veld (`thicknessMm`, `fcdMpa`,
  `length_m`); een veld zonder eenheid in zijn naam krijgt een getal.
- Met `per k = 1 : n` doet het blok een reeks aanroepen, en is elke uitkomst een vector
  met een waarde per aanroep. Een k zonder velden wordt overgeslagen.
- `lijst[k].veld = …` met `#for … #loop` bouwt een lijst van objecten op.
- Het blok geeft geen oordeel en rekent niets zelf. Het antwoord wordt opgezocht en
  vastgelegd zoals bij `@toets`; zonder antwoord staat het blok als NIET GEREKEND en
  bestaan de uitkomsten niet.

## Normtoetsen: `@toets`

Een normtoets komt uit één bron: Open FEM Studio, dat headless in CalcSheet zit. Een
blad schrijft de toets niet zelf, maar laat hem doen:

```text
@toets kolom = check_steel_beam
  beam_id = 1
  profile_name = "HEA200"
  steel_grade = "S235"
  length_m = h
  forces_envelope = [1; 0; N_Ed; 0; V_Ed; 0; M_Ed; 0 | 1; h; N_Ed; 0; V_Ed; 0; M_Ed; 0]
  lateral_bracing = {top_flange_positions: [0; 1], bottom_flange_positions: [0; 1]}
  deflection_limit_class = "Roof"
  deflection_limit_numerator = 250
  deflection_actual_max_mm = w_max
  is_cantilever = false
  consequence_class = "CC2"
@end
UC_max = kolom.uc_max
```

- **De velden.** Na `@toets` komen de naam van de uitkomst en een tool van FEM Studio. Elke
  rekentool uit `tools/list` van de server mag, ook een die er later bij komt
  (`check_*`, `concrete_*`, `compute_*`, `list_*`, `solve_*`, `validate_fem_model`, …). Niet:
  de tools die de app van FEM Studio sturen of het project en het model in die app
  bijhouden (`gui_*`, `app_*`, `project_*`, `model3d_*`, `extensions_*`), en de tools die
  bestanden lezen of schrijven (`load_*`, `generate_*`, de IFC-import en -export). De
  lijst staat als `TOETS_UITGESLOTEN` in `toetsBlok.ts`, en gelijk in de Rust-kant. Elke regel is
  `veld = uitdrukking`, met de veldnamen uit het schema van die tool. Een uitdrukking
  rekent met het blad: invoer, projectgegevens en `#id`-verwijzingen. Tekst staat tussen
  dubbele aanhalingstekens, ja en nee zijn `true` en `false`, en een object schrijf je als
  `{naam: waarde, …}`.
- **Eenheden.** Die volgen het einde van de veldnaam: `_m`, `_mm`, `_mm2`, `_mm4`, `_mm6`,
  `_kn`, `_knm`, `_mpa`, `_n_per_mm`, `_kn_per_m`. `length_m = 6000 mm` gaat als 6.
  - Een getal zonder eenheid gaat zoals het is.
  - Een grootheid in een veld zonder eenheid in de naam is een fout op die regel.
  - `forces_envelope` mag een matrix zijn, met per rij één station: combinatie, x (mm),
    N, V_y, V_z (kN), M_t, M_y, M_z (kNm). Ook in een staaf van een lijst
    (`inputs = [{…, forces_envelope: …}]`, zoals `check_timber_beams` die neemt), en
    `fem_krachten` geeft die matrix uit een staafwerk.
- **Een veld over meer regels.** Een veld loopt door op de volgende regels zolang er een
  haak openstaat, met commentaar (`//`) ertussen. Zo staat een staaf van `inputs` met één
  veld per regel in het blok; zie het voorbeeld van de houttoets in
  [fem-model.md](fem-model.md#de-houttoets-check_timber_beams).
- **De uitkomst.** Na het blok gelden de volgende variabelen. Een punt in een naam is in
  de rekentaal een liggend streepje, dus `kolom.uc_max` is `kolom_uc_max`.
  - `kolom.uc_max`: de hoogste UC.
  - `kolom.voldoet`: 1 of 0.
  - `kolom.status`: `Ok`, `NotOk` of `NotApplicable` (niet volledig getoetst).
  - Per toets `kolom.uc_6_3_2_ltb`: de punten in het id worden liggende streepjes.
  - Bij een model `kolom.uc_staaf`: een vector met een UC per staaf.
- **Op het blad.** Het blok staat als tabel: per toets het artikel, de titel, de UC en het
  oordeel, met de maatgevende rij vet. Een toets die niet van toepassing is, staat grijs.
  De afleiding (formule, waarden, toelichting) staat alleen op het scherm.
- **Rekenen in rondes.** De werkruimte stuurt het verzoek naar FEM Studio en rekent het
  blad opnieuw zodra het antwoord er is. Wat van het blok afhangt, is tot dan onbekend.
- **Niet getoetst.** Het rapportpaneel, de API en de export vragen zelf niets aan FEM
  Studio. Een blok zonder antwoord staat daar als NIET GETOETST, nooit als "voldoet". Zo
  staat het ook als FEM Studio een fout gaf, bijvoorbeeld een profiel dat het niet kent.
- **Vóór het afdrukken** toetst de app eerst de blokken die nog geen antwoord hebben, en
  wacht daarop (hoogstens twee minuten). Een blok dat dan nog geen antwoord heeft, staat
  als NIET GETOETST op papier.
- **Hetzelfde antwoord.** Het antwoord hoort bij de invoer op het blad, niet bij de eenheid
  waarin die getypt is: `h = 6 m` en `h = 6000 mm` vinden hetzelfde antwoord.
- **Vastgelegd bij het blad.** Elk antwoord gaat mee in het projectbestand, bij het blad
  (`openaec::calcsheet::blad::toetsing`): het verzoek, het antwoord, de datum en waarmee getoetst is (de
  versie en de sha256 van de server, en een hash van het schema van de tool). Bij het
  openen rekent het blad met die antwoorden, en gaat er niets naar FEM Studio zolang de
  invoer gelijk blijft. Een opgeleverd blad toont zo zijn uitkomst ook op een computer
  zonder FEM Studio.
  - Verandert de invoer, dan gaat er een nieuw verzoek uit. Een antwoord dat het blad
    niet meer gebruikt, valt bij het opslaan weg.
  - Een fout wordt niet vastgelegd: na opnieuw openen mag het weer.
  - Twee bladen met dezelfde invoer delen hun antwoord.
- **Opnieuw toetsen.** Is een antwoord gemaakt met een andere versie van FEM Studio, of
  met een ander schema van de tool, dan blijft het gelden. Op het scherm staat dan wel
  "Getoetst met versie 2026.44.2; deze CalcSheet heeft FEM Studio 2026.46.1." en de knop
  **Opnieuw toetsen**. Die knop staat ook bij een blok met een fout. Opnieuw toetsen
  gebeurt nooit vanzelf. Lukt het niet, dan blijft het oude antwoord staan, met de fout
  erbij.
- **Op papier** staat de versie van FEM Studio één keer bij het eerste blok, als alle
  blokken van het blad dezelfde versie hebben, en anders bij elk blok. De datum staat
  alleen op het scherm.

## Voorbeeld

```text
"Voorbeeldproject

#include svg_drawing.cpd

# 1. Invoer
b = 300 mm
h = 500 mm
N_Ed = ?*(kN)
fck = 30 N/mm^2

# 2. Geometrie
A = b*h          // mm² — automatisch
W_y = b*h^2/6    // mm³

# 3. Toetsing
sigma = N_Ed/A to N/mm^2

#if sigma ≤ fck/1.5
    'Voldoet ✓
#else
    'Voldoet NIET ✗
#end if

# 4. Detail-tekening
@img(detail-D1.svg)

# 5. Belasting-diagram
$Plot{f(x) @ x = 0 : L}
```
