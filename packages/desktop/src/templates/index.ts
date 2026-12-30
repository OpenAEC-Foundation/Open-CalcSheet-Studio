import { rekentaalDemo } from "./rekentaal-demo";
import { balklaag } from "./balklaag";
import { ligger } from "./ligger";
import { tweepaalspoer } from "./tweepaalspoer";
import { meerpaalspoer } from "./meerpaalspoer";
import { doorsnedeSpanningen } from "./doorsnede-spanningen";
import { laplengte } from "./laplengte";
import { liggerDwarskracht } from "./ligger-dwarskracht";
import { kolomvoetplaat } from "./kolomvoetplaat";
import { kopplaatMoment } from "./kopplaat-moment";
import { hoeklassen } from "./hoeklassen";
import { trekstaafBouten } from "./trekstaaf-bouten";

import voorgespannenHeipaal from "./voorgespannen-heipaal.cpd?raw";
import vloerOpPalen from "./vloer-op-palen.cpd?raw";
import pons from "./pons.cpd?raw";
import staalDoorsnede from "./staal-doorsnede.cpd?raw";
import { hulpmiddelen } from "./hulpmiddelen";

export const templates: Record<string, string> = {
  "balklaag": balklaag,
  "voorgespannen-heipaal": voorgespannenHeipaal,
  "vloer-op-palen": vloerOpPalen,
  "pons": pons,
  "ligger": ligger,
  "tweepaalspoer": tweepaalspoer,
  "meerpaalspoer": meerpaalspoer,
  "laplengte": laplengte,
  "doorsnede-spanningen": doorsnedeSpanningen,
  "ligger-dwarskracht": liggerDwarskracht,
  "kolomvoetplaat": kolomvoetplaat,
  "kopplaat-moment": kopplaatMoment,
  "trekstaaf-bouten": trekstaafBouten,
  "hoeklassen": hoeklassen,
  "staal-doorsnede": staalDoorsnede,
  "rekentaal-demo": rekentaalDemo,
  ...hulpmiddelen,
};
