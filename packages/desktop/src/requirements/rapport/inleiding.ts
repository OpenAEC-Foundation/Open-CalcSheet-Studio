/**
 * De inleiding van een rapport: aanleiding, doel, de vragen die het beantwoordt en een
 * leeswijzer. Opgebouwd uit de projectgegevens; wat niet is ingevuld, blijft weg.
 * Puur: ook te gebruiken in Node.
 */
export type RapportSoort = "stikstof" | "oo" | "bodem" | "ecologie" | "archeologie" | "vg" | "blvc" | "bestek" | "bbl";

export interface Inleiding {
  aanleiding: string;
  doel: string;
  vragen: string[];
  leeswijzer: string;
}

const TEKST: Record<RapportSoort, { waarom: string; doel: string; vragen: string[]; lees: string }> = {
  stikstof: {
    waarom: "Machines en verkeer stoten tijdens de bouw stikstof uit. Die kan neerslaan in beschermde natuur, waar te veel stikstof planten en dieren verdringt.",
    doel: "Dit rapport laat zien of het plan door stikstof nadelig kan zijn voor Natura 2000-gebieden.",
    vragen: ["Hoeveel stikstof stoot de bouw uit?", "Hoeveel kan daarvan neerslaan in gevoelige natuur?", "Is een officiële berekening of een natuurvergunning nodig?"],
    lees: "Na het project volgen de uitstoot, de natuurgebieden, de toets en het advies. Achterin staan de regels, de invoer voor de officiële berekening en de bronnen.",
  },
  oo: {
    waarom: "In de Tweede Wereldoorlog zijn op veel plekken bommen en munitie achtergebleven. Wie graaft of heit, kan daarop stuiten.",
    doel: "Deze quickscan geeft een eerste oordeel op basis van kaarten en eerder onderzoek.",
    vragen: ["Zijn er aanwijzingen dat hier explosieven kunnen liggen?", "Is vervolgonderzoek nodig voordat het werk begint?", "Wat moet men doen als er iets wordt gevonden?"],
    lees: "Na het project volgen de kaarten, de toets, eerder onderzoek in de buurt en het advies.",
  },
  bodem: {
    waarom: "Grond kan door vroeger gebruik vervuild zijn. Dat is ongezond voor wie erin werkt, en vervuilde grond mag niet zomaar worden verplaatst.",
    doel: "Deze quickscan geeft een verwachting van de bodemkwaliteit op basis van kaarten en registers.",
    vragen: ["Is de grond vermoedelijk vervuild, en waarmee?", "Welk onderzoek is nodig, en wanneer?", "Hoe kan er veilig worden gegraven?"],
    lees: "Na het project volgen de ontgraving, de verwachte kwaliteit, de aanwijzingen en het advies.",
  },
  ecologie: {
    waarom: "Bouwen kan beschermde natuur, dieren en planten verstoren. Sommige soorten wonen in gevels, onder daken of in bomen.",
    doel: "Deze quickscan geeft een eerste oordeel op basis van kaarten en waarnemingen.",
    vragen: ["Ligt er beschermde natuur in de buurt?", "Kunnen er beschermde soorten op de plek zitten?", "Welk onderzoek is nodig, en in welk seizoen?"],
    lees: "Na het project volgen de gebieden en soorten, de planning per soortgroep en het advies.",
  },
  archeologie: {
    waarom: "In de bodem kunnen resten van vroegere bewoning zitten. Wie graaft, kan die verstoren.",
    doel: "Deze quickscan toetst het werk aan de archeologische regels voor deze plek.",
    vragen: ["Geldt hier een archeologische regel?", "Is onderzoek of een vergunning nodig?", "Zijn er monumenten in de buurt?"],
    lees: "Na het project volgen de zones en hun regels, de toets, de gegevens van het Rijk en het advies.",
  },
  vg: {
    waarom: "Bouwen brengt gevaar mee voor wie er werkt en voor wie er in de buurt is. Veel gevaar is al in het ontwerp te voorkomen.",
    doel: "Dit plan legt vast welke gevaren er zijn en wie wat doet om ze weg te nemen.",
    vragen: ["Welke gevaren brengt dit werk mee?", "Wat neemt het ontwerp al weg?", "Wat moet de aannemer nog beheersen?"],
    lees: "Het plan gaat van de partijen en de planning naar de risico's per fase, en sluit af met de overdracht.",
  },
  blvc: {
    waarom: "Tijdens de bouw gaat het leven in de buurt door. Dat vraagt om duidelijke afspraken over verkeer, hinder, veiligheid en contact.",
    doel: "Dit plan legt vast hoe de omgeving bereikbaar, leefbaar en veilig blijft, en hoe iedereen weet wat er komt.",
    vragen: ["Wat merkt de buurt, en wanneer?", "Wat doen wij om hinder en gevaar te beperken?", "Wie is het aanspreekpunt, en hoe snel volgt antwoord?"],
    lees: "Het plan volgt de vier letters: bereikbaarheid, leefbaarheid, veiligheid en communicatie. Achterin staat de bouwplaatsinrichting.",
  },
  bestek: {
    waarom: "Opdrachtgever en aannemer moeten hetzelfde verstaan onder het werk.",
    doel: "Dit bestek beschrijft wat er gebouwd wordt, met welke kwaliteit en onder welke voorwaarden.",
    vragen: ["Wat moet er worden gemaakt?", "Aan welke eisen moet het voldoen?", "Welke voorwaarden gelden?"],
    lees: "Eerst komen de algemene bepalingen, daarna de technische bepalingen per hoofdstuk en de staat van hoeveelheden.",
  },
  bbl: {
    waarom: "Een gebouw moet veilig, gezond en bruikbaar zijn. De regels daarvoor staan in het Besluit bouwwerken leefomgeving (Bbl).",
    doel: "Dit rapport toetst de ruimten van het ontwerp aan het Bbl.",
    vragen: ["Welke eisen gelden voor deze ruimten?", "Op welke punten is het ontwerp aantoonbaar goed?", "Waar is het niet goed of niet aangetoond?"],
    lees: "Na een overzicht volgen per gebruiksfunctie de eisen en het oordeel, en daarna de gegevens per ruimte.",
  },
};

const schoon = (x: string | undefined) => (x ?? "").trim().replace(/[.\s]+$/, "");

export function inleidingVoor(soort: RapportSoort, g: Record<string, string>): Inleiding {
  const t = TEKST[soort];
  const naam = schoon(g.project_naam);
  const plek = schoon(g.locatie);
  const wie = schoon(g.opdrachtgever);
  const deel = [naam && `het project ${naam}`, plek && `op de locatie ${plek}`].filter(Boolean).join(" ");
  const eerste = deel ? `${wie ? `${wie} werkt aan` : "Dit rapport gaat over"} ${deel}. ` : "";
  return { aanleiding: `${eerste}${t.waarom}`, doel: t.doel, vragen: t.vragen, leeswijzer: t.lees };
}
