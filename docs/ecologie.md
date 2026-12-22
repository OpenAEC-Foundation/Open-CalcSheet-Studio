# Ecologische quickscan

De ecologische quickscan (flora en fauna) beantwoordt vroeg in een project of het werk
beschermde gebieden of soorten kan raken, welk onderzoek nodig is en in welke maanden het werk
kwetsbaar is. Hij combineert een kaartraadpleging met een vragenlijst over het werk.

Het is een kaartraadpleging zonder veldbezoek. Bij "nader onderzoek" beoordeelt een ecoloog
de situatie ter plekke.

## Werkwijze

1. **Werkgebied.** Zoals bij elke quickscan: een cirkel om het adres, het kadastrale perceel
   of een eigen omtrek in RD (zie [stikstof.md](stikstof.md)). De periode van uitvoering
   (tab Werkgebied) bepaalt welke maanden botsen met kwetsbare periodes.
2. **Werk en vragenlijst.** De ontgravingsdiepte, de invloedszone (standaard 50 m) en zes
   vragen: werk in of aan water, bomen kappen of snoeien, verlichting of nachtwerk, bemaling,
   braakliggend terrein of ruigte, en sloop of werk aan gebouwen. Een onbekend antwoord wordt
   afgeleid uit de kaart of aangenomen (dagwerk, geen kap, bemaling vanaf 150 cm diep); het
   rapport zegt per vraag of het antwoord is opgegeven of afgeleid.
3. **Gegevens ophalen.** De kern bepaalt welke diensten de app bevraagt:
   - Natura 2000 tot 10 km, het Natuurnetwerk Nederland en ganzenrustgebieden tot 600 m;
   - in Noord-Brabant de provinciale natuurlagen (Natuur Netwerk Brabant, verbindingszones,
     groenblauwe waarden, attentiezones, natte natuurparels, ganzengebieden, stedelijk gebied)
     en het natuurbeheerplan;
   - water, oevers, begroeid en onbegroeid terrein, bomen en bruggen (BGT) en panden (BAG)
     binnen de invloedszone;
   - open waarnemingen (GBIF) van de soorten in `crates/ors-core/bibliotheek/ecologie/`:
     nauwkeurige waarnemingen binnen 250 m en tellingen per gridvak van 0,05 graad.
4. **Toets.** Per thema geen belemmering, let op of nader onderzoek; de zwaarste is de
   conclusie. Per soortgroep met een aandachtspunt komen de kwetsbare maanden, het onderzoek
   en de doorlooptijd erbij, en de vroegste datum waarop nader onderzoek klaar kan zijn.

## Thema's

- **Gebieden:** Natura 2000 (in het gebied, of binnen 500 m met bemaling of nachtwerk: nader;
  binnen 5 km een stikstofsignaal), het NNN (natuurterrein in het werkgebied: nader; alleen
  verharding of berm: let op), de provinciale lagen (bemaling in een attentiezone of natte
  natuurparel: nader), het natuurbeheerplan, ganzen- en weidevogelgebieden.
- **Soorten:** broedvogels, vogels met jaarrond beschermde nesten (sloop of werk aan gebouwen:
  nader), vleermuizen (sloop, kap van bos: nader; nachtwerk bij groen: let op), amfibieën,
  reptielen, das, marters, bever en otter, vissen, beschermde planten, ongewervelden en
  invasieve exoten, steeds uit het terrein, de vragenlijst en de waarnemingen.
- **Overig:** kap van bomen (kapvergunning of melding) en bomen in de wortelzone.

De kwetsbare maanden, onderzoeksperiodes en doorlooptijden in `soortgroepen.json` zijn
gangbare waarden, geen wettelijke termijnen. Controleer ze per project in het ecologisch
advies.

## Wat de quickscan niet doet

- Een veldbezoek of een inspectie van gebouwen en bomen.
- De landelijke natuurdatabank (abonnement); open waarnemingen zijn een indicatie en
  afwezigheid bewijst niets.
- Provinciale natuurlagen buiten Noord-Brabant, gemeentelijk groenbeleid en de
  bomenverordening.

## Editor en rapport

De tabs **Conclusie**, **Werkgebied** en **Bronnen** zijn gelijk aan die van de andere
quickscans. Daartussen staan **Werk en thema's** (het werk, de vragenlijst, de kaart en de
uitkomst per thema) en **Planning en waarnemingen** (per soortgroep een balk van twaalf
maanden met de kwetsbare maanden, de botsingen met de uitvoering en de onderzoeksmaanden, en
de waarnemingen).

## MCP

`quickscan_create` met `theme: "ecologie"`, `quickscan_read`, `quickscan_area_set` (ook voor
de periode), `quickscan_fetch` en `quickscan_status_set` zijn gedeeld met de andere
quickscans. Voor ecologie komt daar `ecology_work_set` bij (diepte, invloedszone en de zes
vragen).

## Opslag

Het document staat in `openaec::calcsheet::blad::quickscan` met `thema` `ecologie`: het werk met de
vragenlijst, de gebieden, het terrein, de provinciale lagen, de waarnemingen en de
bevragingen met datum.
