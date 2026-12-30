# Talen

De app spreekt Engels, Nederlands en Litouws. Engels is de bron: elke tekst bestaat in
het Engels, elke andere taal is een vertaling. Ontbreekt een vertaling, dan staat er
Engels.

Een rapport heeft een eigen taal (`rapport.taal`). Een nieuw rapport neemt de taal van
de app over; in het rapportpaneel kies je een andere. Wisselen zet wat de app meelevert
in de nieuwe taal en laat eigen tekst staan; het paneel meldt welke teksten nog in een
andere taal staan (`rapport/taalwissel.ts`).

## Waar de teksten staan

Alles staat in `packages/desktop/src/i18n/locales/<taal>/`, één bestand per namespace:

| Bestand | Wat |
|---|---|
| `common.json`, `ribbon.json`, `backstage.json`, `settings.json`, `feedback.json` | de schil van de app |
| `werkruimte.json`, `rekentaal.json`, `beelden.json`, `tekenen.json`, `library.json`, `gewichten.json` | de onderdelen van de app |
| `rapport.json` | het rapportpaneel en de vaste woorden op papier |
| `rapportteksten.json` | wat het rapport meelevert: de koppen, de standaardwaarden en suggesties, de standaardteksten met hun label, de labels van de normwaarden en de korte gewichtenlijst |

De code noemt alleen sleutels. Voor de schil is dat `t("…")` van i18next; voor de
meegeleverde inhoud van het rapport `mt("koppen.inleiding")` (`rapport/meertalig.ts`),
die de tekst in elke taal uit het register van `i18n/talen.ts` haalt.

## Een taal toevoegen

1. Kopieer `locales/en/` naar `locales/<code>/`, met de taalcode als naam (`de`, `fr`, `pt-BR`).
2. Vertaal de waarden. Laat de sleutels, `{{…}}` en `{…}` (invulvelden), HTML en code
   staan. Een lijst in `rapportteksten.json` houdt zijn lengte en volgorde.
3. Meervouden volgen de regels van de taal (`Intl.PluralRules`): staat er in het Engels
   `x_one` en `x_other`, schrijf dan alle vormen van de nieuwe taal, bijvoorbeeld
   `x_one`, `x_few`, `x_many` en `x_other` in het Litouws.
4. Zet één regel in `TALEN` in `i18n/talen.ts`: de code, de naam van de taal in die taal,
   of de taal een decimale komma schrijft, en de landcode voor datums.

Meer hoeft niet. De taal staat daarna in de keuzelijst bij Instellingen en in het
rapportpaneel; `i18n/bundels.ts` vindt de map vanzelf, en in Node doet
`scripts/lib/talen.mjs` dat.

## Controleren

- `node scripts/check-schermtekst.mjs` meldt per taal uit de lijst elke sleutel die
  ontbreekt of te veel is, en Nederlandse woorden in een andere taal dan het Nederlands.
  Ook zoekt het in alle bronmappen van de app naar letterlijke tekst die niet uit de
  vertaalbestanden komt: in JSX, in `title`, `placeholder` en `aria-label`, als
  terugvaltekst in `t()`, in `alert` en `confirm`, in de naam van een bestandsfilter en in
  een Nederlandse `new Error`.
- `node scripts/check-uitvoer-taal.mjs` controleert de uitwerking van de modules in het
  Engels, en dat elke module in `templates/index.ts` een vertaaltabel heeft.
- `node scripts/check-rapport-talen.mjs` controleert per taal of elke meegeleverde tekst
  van het rapport vertaald is, of wisselen heen en terug klopt, of de getallen de notatie
  van de taal hebben, en zet een compleet rapport in die taal op papier om het te
  doorzoeken op Nederlandse woorden.

## Wat nog niet vertaald wordt

- De uitwerking van de modules (balklaag, ligger, tweepaalspoer, meerpaalspoer, doorsnede,
  voorgespannen paal, vloer op palen, laplengte, demoblad) heeft een Nederlandse bron en een Engelse
  vertaaltabel (`templates/*.en.ts`). In een andere taal staat die uitwerking in het Engels.
  De hulpmiddelen ([hulpmiddelen.md](hulpmiddelen.md)) hebben ook een Litouwse tabel; een nieuwe
  taal voor de uitwerking komt erbij in `EIGEN_TAAL` in `templates/vertalingen.ts`.
  Een nieuwe module krijgt zijn tabel mee; `NOG_ZONDER_VERTALING` in
  `scripts/check-uitvoer-taal.mjs` is leeg en laat een module zonder tabel zakken.
- De namen die andere bladen aanroepen blijven Nederlands: de projectvariabelen, `R_binnen`,
  `R_rand`, `R_hoek` en `R_paal` van de vloer op palen, en de naam van een `@fem`-model
  (`vloer`).
- De meldingen van de rekenkern bij een fout in een blok (`@fem`, `@kern`, `@last`, `@kosten`, `@3d`,
  `#for`, matrices, `@iframe`, `@js`) staan in het Nederlands. De meldingen van de
  rekenkern zelf (zoals een onbekend symbool of een eenheid die niet past) zijn Engels.
- De namen van de projectvariabelen (`opdrachtgever`, `constructeur`, `locatie`, `onderdeel`)
  en de sleutels in het IFCX-bestand zijn Nederlands: bladen en bestanden gebruiken ze.
- De formulebibliotheek, de voorbeelden van de Library en de modulekiezer hebben teksten
  in het Nederlands en het Engels; een andere taal krijgt het Engels.
- De gewichtenbibliotheek in `library/gewichten/` heeft namen per taal in elke regel. Een
  regel zonder de nieuwe taal toont het Engels.
