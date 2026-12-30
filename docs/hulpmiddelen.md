# Naslag en rekenhulpen

In *Module toevoegen* staat de groep **Naslag en rekenhulpen**: tabellen en korte
normformules die een constructeur dagelijks nodig heeft, elk als klein rekenblad. Je voegt
een hulpmiddel toe zoals een module; het blad heeft invoer, de uitkomst, de formule met
het artikel- of tabelnummer en waar dat helpt een tekening. Een hulpmiddel toetst niets en
geeft geen oordeel: het heeft daarom geen status in de kiezer.

De bladen staan in `packages/desktop/src/templates/hulpmiddelen/`, één `.cpd` per
hulpmiddel, met het register in `index.ts` en de vertalingen in `vertaling.ts`.

## Wat er is

| Hulpmiddel | Wat het geeft | Waar de getallen vandaan komen |
|---|---|---|
| Staalprofielen | maten, A, massa per meter, I, W_el, W_pl, i, A_v, I_t, I_w en de knikkromme van een profiel, met de doorsnede op schaal | de profielcatalogus uit Open FEM Studio |

## De profielcatalogus

De catalogus heeft de Europese reeksen IPE, HEA, HEB, HEM, INP, UNP, UPE, vierkante en
rechthoekige kokers, buizen, hoekstaal, rondstaal en strip. De getallen typt niemand over:
`node scripts/maak-profielcatalogus.mjs` vraagt ze op bij de server van Open FEM Studio die
de app meelevert (`list_steel_profiles`) en schrijft
`packages/core/src/profielCatalogusGegevens.ts`. Bij IPE, HEA, HEB en HEM zijn het de
afgeronde waarden van de profieltabel (EN 10365), met I_w uit de doorsnedemotor van de
server; de andere reeksen zijn berekend uit de genormeerde maten.

De catalogus is op vier plekken te gebruiken:

- **Het hulpmiddel Staalprofielen.** Boven de invoer staat de tabel, te doorzoeken op naam
  (`hea 2`, `200x100`) en te beperken tot één reeks. Een klik op een rij zet het profiel in
  het blad.
- **In een eigen blad:** `profiel("HEA 340"; "I_y")` geeft 276900000 mm⁴, met de eenheid
  erbij. De grootheden: `h`, `b`, `t_w`, `t_f`, `r`, `A`, `I_y`, `I_z`, `W_el,y`, `W_el,z`,
  `W_pl,y`, `W_pl,z`, `i_y`, `i_z`, `A_v,y`, `A_v,z`, `I_t`, `I_w`, en bij hoekstaal `I_u`,
  `I_v`, `y_c`, `z_c` en `I_yz`. `knik_y` en `knik_z` geven de knikkromme als tekst,
  `soort_nr` de soort als getal (1 = I, 2 = U, 3 = koker, 4 = buis, 5 = hoekstaal, 6 = rond,
  7 = strip) en `bestaat` 1 of 0. `profiel_svg(naam; x; y; schaal)` geeft de omtrek als pad
  voor een tekening.
- **In een `@fem`-blok:** `doorsnede HEA340`, `doorsnede RHS 200x100x8` of
  `staaf A; B; IPE500` neemt A, I_y, I_z en I_t uit de catalogus. De 27 profielen die de
  staalmodules al hadden (HEA en HEB 100 tot 300, IPE 200 tot 400) houden de getallen van
  `profielTabel.ts`: een bestaand blad rekent dus precies zoals het deed.
- **In de tekenbibliotheek:** de maten van de I-, H- en UNP-profielen die de rekenbladen niet
  zelf kennen, komen uit de catalogus (`components/tekenen/staalprofielen.ts`). Kokers en
  hoeklijnen houden daar hun eigen maten: die reeksen verschillen van de catalogus.

De knikkromme is die van EN 1993-1-1 tabel 6.2 zoals de server hem bij het profiel geeft:
voor S235 tot en met S420, en kokers en buizen als warmgewalst.

Na een nieuwe versie van de server: `node scripts/maak-profielcatalogus.mjs`, de core
bouwen, en `node scripts/check-profielcatalogus.mjs`. Met `--controleer` schrijft het
script niets en zakt het als het gegevensbestand afwijkt van wat de server geeft.

## Talen

De rekentekst van een hulpmiddel is Nederlands en is de bron, zoals bij de modules. De
uitwerking volgt de taal van de app: `vertaling.ts` heeft per blad elke tekst één keer, met
de Engelse en de Litouwse vertaling ernaast. De hulpmiddelen zijn de eerste bladen met een
eigen Litouwse uitwerking; `templates/vertalingen.ts` kiest de tabel van de taal en valt
anders terug op het Engels.

## Een hulpmiddel toevoegen

1. Schrijf het blad als `templates/hulpmiddelen/<naam>.cpd`: kort, met het artikel- of
   tabelnummer bij elke formule en elke tabelwaarde, en uitleg alleen op het scherm
   (`alleen-scherm` of een cursieve regel). Geen normtekst, alleen de getallen die het blad
   nodig heeft. Een normtoets of een FEM-berekening die Open FEM Studio kan, loopt via
   `@toets` of `@kern` en wordt niet nagebouwd.
2. Meld het aan in `templates/hulpmiddelen/index.ts` (het id begint met `hm-`), in de groep
   `cat-hulpmiddelen` van `components/calc/projectTree.ts` en met zijn naam in
   `i18n/locales/{en,nl,lt}/werkruimte.json`.
3. Zet elke tekst van het blad in `vertaling.ts`, in drie talen.
4. Teken het beeld voor de kiezer in `scripts/maak-modulebeelden.mjs`.
5. Leg de uitkomsten vast in `scripts/check-hulpmiddelen.mjs`, met de handberekening of het
   gepubliceerde rekenvoorbeeld als commentaar erbij.

## Controle

- `scripts/check-profielcatalogus.mjs`: de opbouw van de catalogus, elk profiel nagerekend
  uit zijn nominale maten, een greep gepubliceerde tabelwaarden, `profiel(…)`, `@fem` en het
  zoeken in de tabel.
- `scripts/check-hulpmiddelen.mjs`: de aanmelding, de vertaling in het Engels en het
  Litouws, het rekenen met elke keuze in drie talen, de lengte op papier en de uitkomsten
  tegen een handberekening.
