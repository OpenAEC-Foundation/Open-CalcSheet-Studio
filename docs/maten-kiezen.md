# Maten kiezen

Bij een groep bladen (een dakkapel met al zijn balken, een aanbouw met liggers en fundering) zoekt
de app per onderdeel de lichtste maat die alle toetsen haalt. De knop *Maten kiezen* staat bij de
onderdelen in het invoerscherm van het bovenste blad, en als stap in de wizard van een samengesteld
rapport.

## Een blad laten meedoen

Een regel commentaar in de rekentekst zegt welke velden de maat vormen en waaruit te kiezen is, van
licht naar zwaar:

```
b = ?{71}*(mm)', breedte'
h = ?{196}*(mm)', hoogte'
//@maten b h = 71 146; 71 171; 71 196; 71 221; 96 221
```

- Bij een keuzelijst (`@select profiel`) staan er de waarden van de keuzes: `//@maten profiel = 1; 2; 11`.
- Een blad mag meer regels hebben, zoals een voor hout en een voor staal. De eerste regel waarvan
  alle velden bij de gekozen invoer meedoen, geldt.
- Neemt een veld zijn waarde over van een ander blad (`#1.b_f`), dan wordt de maat daar gezet.
- De volgorde is die van de regel; de app rekent zelf geen gewicht uit.

## Hoe de app kiest

1. De onderdelen gaan op volgorde van de bladen, het bovenste eerst. Zo rekent een ligger met de
   balk die er net gekozen is.
2. Bij een onderdeel horen de toetsen van zijn eigen blad en van de bladen eronder, tot het volgende
   blad dat zelf een maat kiest. De eerste maat waarmee ze allemaal voldoen, wint.
3. Een toets die niet op de maat reageert (het metselwerk onder een ligger) houdt de keuze niet
   tegen. Voldoet hij niet, dan staat hij in de uitslag bij wat nog niet voldoet.
4. Daarna rekent alles samen nog eens; wat door een andere maat niet meer voldoet, wordt zwaarder.

Elke maat is doorgerekend, ook met Open FEM Studio. Voldoet geen enkele maat, dan blijft de oude
staan en zegt de uitslag dat. Lichtst is niet altijd het best: denk aan de inbouwhoogte, de
bevestiging en wat er te koop is. De keuze blijft aan de constructeur.

Code: `packages/desktop/src/rekenen/matenKiezen.ts` (de regels), `matenApp.ts` (in de app) en
`components/calc/MatenVenster.tsx`. Controle: `scripts/check-maten-kiezen.mjs`.

## Een rapport met meer modules

*Rapport toevoegen* › *Rapport samenstellen* (`modules/RapportSamenstellen.tsx`) zet de gekozen
modules in één rapport en opent de wizard. Heeft een module eigen rapportteksten
(`store/moduleRapport.ts`), dan komen die onder elkaar, elke regel één keer; elke belastingklasse
staat er één keer in, met een eigen symbool.
