# Een blad insluiten in een website

De webversie (https://open-calculations-studio.open-aec.com/) kan één rekenblad tonen in
een andere website, bijvoorbeeld een leerpagina. De lezer verandert de invoer, ziet de
uitwerking en de tekening meebewegen, en kan de rekentekst openen om te zien hoe het blad
rekent. Er wordt niets bewaard: na herladen staat het blad er weer zoals het was.

## Zo sluit je in

```html
<iframe
  src="https://open-calculations-studio.open-aec.com/?insluiten&voorbeeld=drijvende-woning&taal=nl"
  style="width:100%; height:760px; border:0"
  title="Drijvende woning: diepgang en stabiliteit"
  loading="lazy">
</iframe>
```

## Als component: `<ocs-blad>`

Korter dan een frame met de hand: laad het script van de webversie en zet het element in de
pagina. Het maakt zelf het frame, met de breedte van de kolom.

```html
<script src="https://open-calculations-studio.open-aec.com/ocs-blad.js" defer></script>
<ocs-blad voorbeeld="drijvende-woning" taal="nl" hoogte="760px"></ocs-blad>
```

De attributen zijn de delen van het adres hieronder (`voorbeeld`, `module`, `project`,
`blad`, `taal`, `code`, `thema`), plus `hoogte` (standaard 760px), `titel` (de naam van het
frame voor schermlezers) en `bron` (de map van de webversie, als die niet naast het script
staat). Een attribuut wijzigen laadt het frame opnieuw. Code: `packages/desktop/public/ocs-blad.js`,
zonder afhankelijkheden.

## Zelf hosten uit de release

Bij elke release staat `Open.CalcSheet.Studio_<versie>_web.zip`: de webversie met relatieve
paden, het component en een `LEESMIJ.txt`. Pak hem uit in een eigen map op een webserver,
bijvoorbeeld `/calcsheet/`, en sluit in met dat pad:

```html
<script src="/calcsheet/ocs-blad.js" defer></script>
<ocs-blad voorbeeld="drijvende-woning" taal="nl"></ocs-blad>
```

Zo hangt de leerpagina niet af van de website van de webversie, blijft een les bij de versie
waarmee hij gemaakt is, en speelt `frame-ancestors` van een andere server geen rol. Er is geen
server-code nodig: het zijn alleen statische bestanden. Bouwen: `node scripts/bouw-web.mjs`
(map `packages/desktop/dist-web/`); de release doet dat in de job `web` van
`.github/workflows/desktop-ondertekend.yml`, en `scripts/release/assets-klaarzetten.sh` eist
de zip. `SHA256SUMS.txt` dekt hem (docs/ondertekening.md).

## Wat het adres zegt

| Deel | Betekenis |
| --- | --- |
| `insluiten` | Alleen het blad: invoer en uitwerking naast elkaar, op een smal scherm onder elkaar. Zonder dit deel opent de hele app met hetzelfde blad. |
| `voorbeeld=<naam>` | Een lesblad uit `packages/desktop/src/insluiten/voorbeelden/`, in de taal van de app. Nu: `drijvende-woning`. |
| `module=<id>` | Een module uit de app, zoals `balklaag` of `laplengte` (`templates/index.ts`). |
| `project=<url>` | Een projectbestand van een webadres. De server van dat bestand moet CORS toestaan. |
| `blad=<naam>` | Bij `project=`: welk blad open gaat; anders het eerste. |
| `code=ja` | De rekentekst meteen tonen in plaats van de invoer. |
| `taal=nl` | De taal van de app (`nl`, `en`, `lt`). Zonder: de taal van de browser. |
| `thema=donker` | Donker thema; standaard licht. |

## De knoppen

- **Rekentekst / Invoer:** wisselt links tussen het invoerscherm en de code. In de code
  verander je ook de berekening zelf.
- **Opnieuw beginnen:** zet invoer en rekentekst terug zoals het adres ze gaf.
- **Openen in Open CalcSheet Studio:** opent de hele webversie met hetzelfde blad, in een
  nieuw tabblad.

## Een lesblad toevoegen

1. Zet de rekentekst in `insluiten/voorbeelden/<naam>.ts` en de Engelse in `<naam>.en.ts`.
   Uitleg voor de lezer staat cursief (`'<i>…</i>`): op het scherm, niet op papier.
2. Neem het op in `VOORBEELDEN` in `insluiten/insluiten.ts`.
3. Schrijf een controlescript met een handberekening, zoals `scripts/check-insluiten.mjs`.

Een lesblad rekent natuurkunde voor, geen toets aan een norm, tenzij het blad de norm
noemt en de waarden daaruit komen.

## Het lesblad Drijvende woning

Een woning op een holle betonnen bak:
- **Diepgang:** volgt uit de wet van Archimedes, T = W / (γ<sub>w</sub> · L · B).
- **Aanvangsstabiliteit:** volgt uit het metacentrum, GM = KB + BM − KG, met BM = I / V.
- **Scheefstand:** door een last op afstand e, tan φ = P · e / (W · GM). Een draaibaar 3D-model
  (`@3d`) toont de woning zo scheef als berekend, met het water als vlak op de waterlijn. Het
  blok kent geen draaiing: de delen zijn prisma's dwars op de lengteas, en hun punten zijn
  met cos φ en sin φ gedraaid. Die volgen uit tan φ, zodat de hoekeenheid van de app niet
  uitmaakt.
- **Wapening van de bodem:** Open FEM Studio rekent die met een `@fem`-plaatmodel en het
  drielagenmodel (`@kern … solve_native_fem`, `threeLayer`), net als de Vloer op palen. Het
  model is de bodem als plaat, aan vier randen opgelegd op de wanden. Hij krijgt de waterdruk
  omhoog en zijn eigen gewicht omlaag. De belastingfactoren volgen uit de gevolgklasse van
  het project (NEN-EN 1990, 6.10a).
- **Wapening van de wanden:** bodem en wanden als één geheel van platen, stijf aan elkaar
  (`@kern bak = solve_open_fem_3d`). De bak is symmetrisch, dus het blad rekent een kwart.
  - De waterdruk loopt van de waterlijn recht af tot onderaan de wand. Alle wanden krijgen de
    waterdiepte van de lage kant bij scheefstand.
  - De bovenrand staat verticaal vast onder de woning. Horizontaal is hij vrij, of gesteund
    door de vloer van de woning (een keuze in de invoer).
  - In elk punt van de wanden en de bodem bepaalt het drielagenmodel de wapening
    (`threeLayerBatch`). Trek in het vlak van de plaat telt mee, druk niet.
  - De wanden hebben de wapening van de bodem, of eigen staven.
  - De dwarskracht onderaan de wand toetst het blad zelf (NEN-EN 1992-1-1, 6.2.2).
- **Bodem, twee modellen:** vrij opgelegd voor het midden, vast aan de wanden voor de rand.
- **Niet getoetst bij de bak:** scheurwijdte en waterdichtheid, verankering in de hoeken,
  sparingen, en stoten door boten of ijs.
- **Transport met een duwboot** (uit te zetten in de invoer), in twee situaties: de lege bak, en de bak
  met de woning erop zonder inrichting en bewoners. Een bodem zonder wanden drijft niet.
  - De weerstand van het water is F = ½ · k · ρ · T · B · v² met k = 1,44 (NEN-EN 1991-1-6, 4.9). De
    snelheid v is de vaarsnelheid plus de stroming tegen. Voor de bak stuwt het water v²/2g op.
  - De duwkracht is die weerstand keer een toeslag voor optrekken, remmen, golven en kleine stoten.
    De toeslag (1,5) en de maat en plek van de duwblokken zijn aannames in de invoer.
  - Het blad geeft per situatie de diepgang, de duwkracht, het vermogen, het vrijboord aan de boeg
    boven het opgestuwde water en GM, met een tekening van de duwboot en de bak.
  - Het model (`@kern tr`) is de halve bak over de hele lengte, twee keer in één berekening. Hij drijft:
    de bodem ligt op veren van γ<sub>w</sub>. De bovenrand is vrij.
  - Wapening per wand en van de bodem, dwarskracht in de voorwand (6.2.2) en pons bij een duwblok (6.4).
  - **Niet meegenomen:** golven, aanvaring, slepen aan bolders, hijsen, wind, en smal of ondiep vaarwater.
- **Niet getoetst:** de eisen aan vrijboord en helling, want die verschillen per project.

De doorsnede tekent de bak in het water en kantelt mee.

**In de browser rekent FEM Studio niet.** Daar zegt het blad dat de wapening nog niet
gerekend is. In de desktop-app, en in de rekendienst, staat de uitkomst er wel. Met de
standaardinvoer (CC2, bodem 250 mm, C30/37, ø12-100) gaf FEM Studio 2026.46.3:
- m<sub>y</sub> = −55,7 kNm/m in het midden;
- m<sub>x</sub> = −25,0 kNm/m in het midden;
- m<sub>xy</sub> = 24,3 kNm/m bij de hoek;
- een benutting van de wapening van 0,73.

Ter controle: een vrij opgelegde plaat met zijden 12 × 7 m heeft β ≈ 0,090. Dat geeft
0,090 · 12,7 kN/m² · 7² ≈ 56 kNm/m, met de netto rekendruk 1,35 · (14,29 − 6,25) + 1,5 · 1,24 = 12,7 kN/m².

De wanden (200 mm, bovenrand vrij, wapening zoals de bodem), met dezelfde invoer:
- waterdruk onderaan 22,2 kN/m² (rekenwaarde), bij een waterdiepte van 1,66 m;
- staand moment onderaan de lange wand −15,1 kNm/m;
- een benutting van 0,40 voor de wanden, 0,52 voor de bodem vast aan de wanden, en 0,18 voor
  de dwarskracht. Met een gesteunde bovenrand is het 0,62 voor de wanden.

Ter controle:
- De reacties zijn in alle richtingen gelijk aan de lasten.
- Midden in een bak van 60 m draagt de lange wand alleen staand. Het voetmoment is dan
  p · d² / 6 = 5,14 kNm/m; het model geeft 4,99, het moment halverwege de onderste strook van 4 cm.
- Een net met drie keer zoveel knopen geeft dezelfde benutting (0,396).

Het transport bij 12 km/u, met dezelfde invoer:
- duwkracht 58 kN leeg en 82 kN met woning, zonder toeslag;
- een benutting van de wapening van 0,45 leeg en 0,73 met woning, in de achterwand bij de duwblokken;
- 0,36 voor de dwarskracht in de voorwand en 0,26 voor de pons;
- met woning een vrijboord aan de boeg van −0,06 m: het water komt over de rand, tot ongeveer 11 km/u gaat het goed.

Ter controle:
- De reacties zijn gelijk aan de lasten, en verticaal is de bak zonder oplegging in evenwicht.
- Een net met ongeveer vier keer zoveel knopen geeft 0,47 leeg en 0,77 met woning, 5% meer.

De controle staat in `scripts/check-insluiten.mjs`: alles behalve de antwoorden van FEM
Studio.

## Code

- `packages/desktop/src/insluiten/insluiten.ts`: het adres lezen en de lesbladen.
- `insluiten/laden.ts`: het blad, de module of het project laden.
- `insluiten/InsluitSchil.tsx`: de schil met kop en twee vakken.
- `App.tsx` toont die schil als het adres `insluiten` bevat; `i18n/config.ts` neemt de taal
  uit het adres.

## Nog na te gaan bij de website

De server van de webversie moet insluiten toestaan: geen `X-Frame-Options: DENY` of
`SAMEORIGIN`, en geen `frame-ancestors` in de Content-Security-Policy die de leerpagina
uitsluit.
