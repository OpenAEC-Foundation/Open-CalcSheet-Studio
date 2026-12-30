# Bestekstool

Een bestek is een planblad met de bibliotheek `bestek` (uit een eerder project of een eigen
template; de [bibliotheek met rapporten](rapporttemplates.md) maakt hiervan een rekenblad). Het wordt samengesteld zoals elk plan (zie
[plannen.md](plannen.md)):
- paragrafen uit `crates/ors-core/bibliotheek/bestek.toml`, in eigen woorden;
- toepasselijkheid volgens het model en de projectgegevens;
- invulvelden, vragen, statussen per paragraaf en koppelingen met het model.

De bestekstool voegt daar het volgende aan toe. De regels staan in de Rust-kern
(`crates/ors-core/src/bestek.rs`).

## Bestekschrijver

De tab **Bestekschrijver** is het begin van het bestek: paragraaf voor paragraaf invullen. De
regels staan in `crates/ors-core/src/bestekschrijver.rs`, de bepalingen en minimumwaarden in
`crates/ors-core/bibliotheek/bestekschrijver.toml`.

- **Voortgang.** Elke paragraaf die van toepassing is, heeft een stand: *leeg*, *deels
  ingevuld*, *ingevuld* of *gecontroleerd*. Bovenaan staan de voortgang, het aantal open plekken
  en de paragrafen die nog moeten worden beslist. **Volgende open** gaat naar de eerstvolgende
  paragraaf die nog werk vraagt.
- **De tekst zoals hij in het bestek komt.** Lege plekken staan gemarkeerd als `[label]`.
  Projectgegevens die ontbreken, vul je hier in voor het hele project.
- **Voorstellen** voor lege velden, met hun bron:
  - aantallen uit de staat van hoeveelheden;
  - materialen en typen uit het IFC-model, zoals de gevelsteen van de buitenwanden, de houtsoort
    van de kozijnen of de keuze die past bij de materiaalnamen (aluminium, C30/37 …);
  - de brandwerendheid uit `FireRating` (Pset_…Common);
  - minimumwaarden uit de regelgeving: de Rc van gevel en dak bij nieuwbouw.

  Een voorstel wordt pas een waarde als je het overneemt. Een ingevuld veld wordt nooit
  overschreven.
- **Aanvullende bepalingen:** standaardzinnen die je per paragraaf aanzet. Voorbeelden zijn
  gelijkwaardige producten, productcertificaat, kleur, hout uit duurzaam beheerde bossen,
  brandklasse, monsters, werktekeningen, verwerking, maattoleranties, brandwerendheid,
  bestaande delen beschermen, afval scheiden, garantie, onderhoudsvoorschriften, keuring,
  inregelen, stelpost en compleet werk. Een bepaling komt achter de regel die hij noemt
  (Omschrijving, Materialen, Uitvoering of Oplevering) en kan eigen velden hebben. Welke
  bepalingen bij een paragraaf horen, volgt uit het hoofdstuk en de tags.
- **Producten:** referentieproducten met onderdeel, fabrikaat, type en eigenschappen, en of
  "of gelijkwaardig" erachter staat. Ze komen achter de regel Materialen.
- **Eigen tekst:** de paragraaf zelf herschrijven. Plaatshouders blijven werken, en bepalingen
  en producten komen er nog steeds achter. **Terug naar de bibliotheektekst** zet hem terug.
- **Controles:** een Rc onder het Bbl-minimum, bepalingen die niet meer in de bibliotheek
  staan, en meer dan één kozijnparagraaf.

Een paragraaf is pas **gecontroleerd** als er niets meer open staat. Wat de AI-assistent
invult, is een voorstel tot de gebruiker het controleert.

Het model levert daarvoor per element ook de materialen (`IfcRelAssociatesMaterial`, ook via
het type en de laagopbouw), de typenaam (`IfcRelDefinesByType`) en de eigenschappen
`IsExternal`, `LoadBearing`, `FireRating`, `ThermalTransmittance`, `AcousticRating` en
`Reference` uit de Pset_…Common-sets, ook als die aan het type hangen.

## Nummering

Hoofdstukken hebben het nummer van hun plaats in de bibliotheek: `00` Algemeen, `01`
Administratieve bepalingen, enzovoort. Zo houdt een hoofdstuk zijn nummer, ook als een ander
leeg raakt. Paragrafen die van toepassing zijn, tellen binnen hun hoofdstuk: `05.01`, `05.02`.

Wat nog beoordeeld moet worden, krijgt geen nummer en staat onderaan het hoofdstuk.

## Staat van hoeveelheden

Per paragraaf die van toepassing is en IFC-klassen noemt (palen, wanden, kozijnen …), en
per klasse:
- **Het aantal elementen** in het model. Zijn er elementen aan de paragraaf gekoppeld, dan
  alleen die.
- **De lengte, oppervlakte en het volume**, opgeteld uit de hoeveelheden die het model zelf
  meegeeft (de Qto-sets: `Qto_WallBaseQuantities`, `Qto_PileBaseQuantities` …). Een maat die
  het model niet geeft, wordt nooit uit de vorm geschat.

De staat meldt het als niet elk element maten heeft. Hij meldt ook een klasse die in meer
paragrafen meetelt: koppel de elementen dan aan één paragraaf, anders tel je dubbel.

**Aantallen uit model** vult lege aantalvelden (zoals `aantal_palen`) met het aantal
elementen in het model. Velden die al zijn ingevuld, blijven staan.

## Uitvoer

- **Afdrukvoorbeeld:** het bestek op papier, met een inhoud, de genummerde paragrafen en de
  staat van hoeveelheden.
- **Als Markdown-blad:** het hele bestek als bewerkbaar Markdown-blad in het project.

## Lint

Het bestek heeft een eigen tab in het lint, net als elke andere module:

| Groep | Knoppen |
|---|---|
| Schrijven | Bestekschrijver, Volgende open, Voorstellen overnemen |
| Paragrafen | Eigen paragraaf, Opnieuw samenstellen, Alles gecontroleerd |
| Model | Aantallen uit model, Staat van hoeveelheden, Model en bouwplaats |
| Uitvoer | Afdrukvoorbeeld, Als Markdown-blad |

Elke module meldt zijn knoppen aan bij `src/store/moduleLint.ts`. Het lint toont ze als een
tab met de naam van de module en springt ernaartoe zodra de module opengaat. Zo hebben ook
deze modules elk een eigen tab:
- de plannen;
- de oppervlakteberekening;
- het programma van eisen;
- het opleverdossier;
- Model en bouwplaats.

## MCP

- `specification_outline`: de genummerde indeling, de staat van hoeveelheden, de
  meldingen en de voorstellen voor aantallen.
- `specification_counts_apply`: aantallen uit het model invullen, als voorstel.
- `specification_export_markdown`: het bestek als Markdown-blad.
- `specification_writer_status`: per paragraaf de stand, de open plekken met de vraag erbij,
  de volgende paragraaf, de meldingen en de voorstellen.
- `specification_clauses` en `specification_clause_set`: aanvullende bepalingen bekijken en
  aan- of uitzetten, met hun velden.
- `specification_product_set`: referentieproducten toevoegen, wijzigen of verwijderen.
- `specification_proposals_apply`: voorstellen uit model en regelgeving overnemen in lege
  velden.

Paragrafen zelf zet de assistent met `plan_component_set`, zoals bij elk plan.
