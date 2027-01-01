# Een parametrisch 3D-model uit een rekenblad

Een rekenblad kan een bouwmodel leveren: de balken, muren en stroken op hun plaats, met de
maten uit de berekening. Het staat in het scherm **Model**, in de uitwerking van het blad, op
papier en in de IFC van het project. Wijzigt een maat, dan wijzigt het model mee.

## In het scherm Model

Een module met een 3D-model opent na het toevoegen in dit scherm.

- **Oordeel.** Bovenaan staat of de constructie voldoet, de hoogste unity check en het onderdeel
  dat die geeft. Het geheel voldoet pas als elk onderdeel is getoetst.
- **Onderdelen.** Elk onderdeel met zijn maat en zijn unity check; een toetsblad telt mee in de rij
  erboven. Een klik kiest het onderdeel in het beeld, de knop ernaast opent zijn blad.
- **Lichtste maten.** Kiest per onderdeel de lichtste maat die voldoet, uit de regels `//@maten`
  van de bladen. Met *Na elke wijziging* gebeurt dat opnieuw zodra een maat, een last of de
  gevolgklasse verandert. Een maat die u zelf kiest, blijft staan tot de volgende wijziging.
- **Slepen.** Een maatlijn die bij een invoerveld hoort, heeft aan beide einden een greep. Slepen
  gaat per 5 cm, met Shift per centimeter; het andere einde blijft op zijn plek in beeld. Alles
  samen is één stap ongedaan maken.
- **Keuzes als plaatjes.** De plaatjes staan per module en keuzelijst in
  `packages/desktop/src/components/keuze/beelden.ts`; ze komen in het scherm Model, in de wizard en
  in het invoerscherm. De keuzes die de vorm bepalen (`HOOFDKEUZES` in dat bestand) staan in het
  scherm Model boven de onderdelen, de andere bij de maten en de lasten. Een keuzelijst zonder
  plaatjes blijft een gewone lijst. Past een keuze niet bij de maten, dan zoekt
  de app de kleinste aanpassing en meldt die.
- **Gevolgklasse.** Geldt voor het hele project; de betrouwbaarheidsklasse gaat mee.
- **Lasten en overige invoer.** De rest van de invoer van het bovenste blad.
- **Maten.** Rechts staan de maten van het hele model: de invoer van het blad waar het model
  onder hangt. Een wijziging gaat naar dat blad, dus de berekening rekent er meteen mee. Enter
  en de pijltjes omhoog en omlaag werken ook.
- **Maatlijnen.** Een klik op een maat in het beeld zet de cursor in dat veld. Onder *Weergave*
  gaan de maatlijnen uit.
- **Een onderdeel.** Een klik op een balk toont het blad dat hem toetst, de unity check en de
  maten van zijn doorsnede. Door een doorzichtig onderdeel heen (dakbeschot, glas) kies je wat
  erachter zit. Staat er *niet getoetst*, dan is het onderdeel alleen ter oriëntatie getekend.
- **Aanzichten.** Een plattegrond, een doorsnede of een aanzicht van het model komt met
  `@aanzicht` in een blad, zoals bij een gekoppeld IFC-model ([projectmodel.md](projectmodel.md)).
- **Meer modellen.** Een volgend model komt 10 m ernaast te staan. De plaats en de draaiing zijn
  invoer van het blad met het model.

## In de rekentekst

Een `@3d`-blok met een regel `model` is een bouwmodel:

```
@3d
eenheid m
model "Dakkapel"
plaats {{x_0}} {{y_0}} 0 {{δ_0}}
deel ligger "Raveelspoor" van b_r materiaal "Hout"
balk 0 0 0 0 {{x_t}} {{z_n}} {{b_r}} {{h_r}} hout
deel wand "Gevel met pui" materiaal "Metselwerk"
veelhoek 0.1 0 0 0 1 0 0 1 0 2 3 0 2 3 0 0 4 0 0 4 0 3 0 0 3 metselwerk
deel dak "Dakbeschot" dekking 0.35
veelhoek 0.018 0 0 3 4 0 3 4 3 3 0 3 3
deel
maat 0 -1 0 {{B}} -1 0 B
@end
```

| Regel | Wat |
|---|---|
| `model "naam"` | maakt van het blok een bouwmodel |
| `plaats x y z [draai]` | waar het model in het project staat, en gedraaid om z in graden |
| `deel soort "naam"` | elke vorm hierna is een onderdeel met deze soort en naam; bij meer dan één komt er een nummer achter. Een kaal `deel` sluit af |
| `… van b_r` | de naam in het blad waar de maat vandaan komt; daaruit volgt het blad dat het onderdeel toetst |
| `… materiaal "Hout"` | het materiaal, ook in de IFC |
| `… dekking 0.35` | doorzichtig: van 0 tot 1 |
| `… kleur hout` | de kleur van elke vorm hierna zonder eigen kleur |
| `veelhoek t x1 y1 z1 x2 y2 z2 …` | een plaat met een vrije vorm: drie of meer hoeken in één vlak, met dikte t naar de kant waar de hoeken tegen de klok in lopen; een negatieve t gaat de andere kant op |

De soorten: `ligger`, `kolom`, `staaf`, `wand`, `vloer`, `dak`, `plaat`, `fundering`, `paal`,
`afwerking` en `overig`. Een onderdeel is een `balk`, `ibalk`, `kolom`, `buis`, `plaat`, `doos`
of `veelhoek`. Lijnen, teksten, lasten en maten horen niet bij het model.

De Engelse woorden werken ook: `part`, `place`, `polygon`, `from`, `material`, `opacity`, en
`beam`, `column`, `member`, `wall`, `slab`, `roof`, `plate`, `footing`, `pile`, `covering`,
`other`.

### In een component

Bij een component (een module van meer bladen) krijgt het model een eigen blad onder het
bovenste blad. Dat blad heeft invoervelden die allemaal een waarde uit een ander blad overnemen:
`B` uit het bovenste blad, `b_r` uit het blad van de raveelspoor. Het bovenste blad kan het model
zelf niet tekenen: het zou dan waarden vragen van bladen die op hun beurt van hem afhangen.

- Een veld uit een blad boven het modelblad is een maat van het hele model.
- Het blad achter `van b_r` is het blad van het onderdeel. Van dat blad staan de velden uit de
  regels `//@maten` ([maten-kiezen.md](maten-kiezen.md)) bij het onderdeel.
- Een model dat zijn plaats met `plaats {{x_0}} …` uit een invoerveld neemt, komt bij een
  volgende component vanzelf naast de andere te staan.

## In de IFC

Het model is een `IfcElementAssembly` met zijn onderdelen, elk met naam, klasse, materiaal,
doorsnede en vorm. De GlobalId volgt uit het blad en de naam van het onderdeel, en blijft gelijk
als een maat wijzigt.

## Wat het niet doet

- Verslepen in het beeld: een maat wijzig je in een veld.
- Verbindingen, inkepingen en wapening tekenen, tenzij het blad ze zelf beschrijft.
- Een model uit een ander rapport van het project tonen: het scherm Model toont de bladen van het
  open rapport.
