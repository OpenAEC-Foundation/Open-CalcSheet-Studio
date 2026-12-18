# Een paalberekening uit Open Geotechniek Studio

Een rekenblad leest een berekening uit de Open Geotechniek Studio die op dezelfde computer
open staat. Het paaldraagvermogen hoeft dan niet overgetikt te worden uit het
funderingsadvies: het blad haalt het op, en haalt het opnieuw op als de paalberekening
verandert.

## In de bedrijfsvloer op palen

Bij de paalreactie staat de keuze **Paaldraagvermogen**:

- *invullen, uit het paalfunderingsadvies*: het veld `R_cd`, zoals voorheen;
- *uit Open Geotechniek Studio*: het blad vraagt de paalberekening op die daar open staat.
  `R_cd` is dan het netto draagvermogen (`rcNetD`, na aftrek van de negatieve kleef), en
  het blad toont het paalpuntniveau en de veerstijfheid van de paal uit dezelfde
  berekening. De toets `UC_Rcd` rekent met die waarde.

Staat Geotechniek Studio niet open, of heeft het project daar geen berekening van het
paaldraagvermogen, dan zegt het blad dat en rekent het met de ingevulde waarde tot het
antwoord er is.

## In een eigen blad

```text
@kern geo = studio_get_calculation
  id = "actief"
@end
R_cd = geo.result.summary.rcNetD*kN
L_paal = (geo.instance.input.pileTopNap - geo.instance.input.pileToeNap)*m
k_paal = geo.result.spring.kSlsKnPerM*kN/m to MN/m
```

Het blok is een `@kern`-blok ([rekentaal.md](rekentaal.md)): de uitkomsten staan als
`naam.pad` in het blad, zonder eenheid. Een ander blad verwijst ernaar met `#2.R_cd`.

- **Welke berekening:** `id` is `"actief"`, de naam van de berekening in Geotechniek
  Studio, of haar id. `actief` is de berekening die daar open staat als dat een
  paaldraagvermogen is, en anders het paaldraagvermogen dat het laatst gewijzigd is.
- **Wat er terugkomt** bij een paaldraagvermogen: onder `instance.input` de invoer (het
  paaltype, de maat, `pileTopNap`, `pileToeNap`), en onder `result` de uitkomst:
  `summary` (`rcCal`, `rcK`, `rcD`, `rcNetD`, `xi3`, `xi4`), `negKleef` (`fnkD`), `base`
  (`rbCalMax`), `shaft` (`rsCalMax`) en `spring` (`kSlsKnPerM`, `kUlsKnPerM`). Krachten in
  kN, niveaus in m NAP. Lijsten langer dan veertig waarden (de sondeerkromme, de
  last-zakkingslijn) gaan niet mee: die horen in Geotechniek Studio.
- **Andere tools:** `studio_get_state` (wat er open staat) en `studio_get_capacity_table`
  (het draagvermogen per paalmaat en paalpuntniveau). Meer mag een blad niet: het kan in
  Geotechniek Studio niets openen, wijzigen, opslaan of exporteren.

## Een momentopname

Het antwoord wordt bij het blad bewaard, met de datum. Een project rekent daarna ook
zonder Geotechniek Studio, en op papier staat wat is opgehaald. Verandert de
paalberekening, klik dan in het blad op **Opnieuw ophalen**: het blad haalt niet uit
zichzelf opnieuw op.

Het rekenen zelf gebeurt in Geotechniek Studio. CalcSheet rekent het paaldraagvermogen
niet na: wat de berekening waard is, hangt af van de sondering, de grondlagen en de
keuzes daar.

## Hoe het werkt

Geotechniek Studio heeft een live server achter de vlag `--mcp-studio`. De app start dat
programma per vraag (`src-tauri/src/geo_studio.rs`, opdracht `geo_studio_aanroep`), en het
geeft de vraag door aan het venster dat open staat. De tools die mogen staan in de
rekenkern (`GEO_TOOLS` in `packages/core/src/toetsBlok.ts`) en in de app; de controle
vergelijkt de twee lijsten. De webkant staat in `rekenen/geoStudio.ts`.

Waar het programma staat: de geïnstalleerde Open Geotechniek Studio, of het pad in
`OCSS_GEO_STUDIO`. Alleen in de desktop-app: de rekendienst en de MCP-server van
CalcSheet halen niet op en rekenen met het antwoord dat bij het blad bewaard is.

## Proberen

1. Open in Open Geotechniek Studio een project met een sondering en een berekening van het
   paaldraagvermogen.
2. Voeg in CalcSheet de bedrijfsvloer op palen toe en kies bij Paaldraagvermogen *uit Open
   Geotechniek Studio*.
3. `R_cd` in het blad is het netto draagvermogen uit Geotechniek Studio.

De controle zonder de app: `node scripts/check-geo-koppeling.mjs`.
