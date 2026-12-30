/** De 3D-kern van Open BIM Suite als tab van het scherm Model, met zijn eigen lint. */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { MODEL_ID, useProjectStore } from "../../store/projectStore";
import { useModuleLintVoor, type LintKnop } from "../../store/moduleLint";
import { bimOpdracht, bimOpenModel, toonBimKern, useBimKern } from "../../model/bimKern";
import { koppelModel } from "../../model/modelLader";

export default function BimKern() {
  const { t, i18n } = useTranslation("werkruimte");
  const nl = i18n.language.startsWith("nl");
  const plek = useRef<HTMLDivElement>(null);
  const stand = useBimKern((s) => s.stand);
  const melding = useBimKern((s) => s.melding);
  const modellen = useProjectStore((s) => s.modellen);
  const ids = modellen.map((m) => `${m.id}:${m.hash}:${m.zichtbaar}`).join(" ");
  useEffect(() => (plek.current ? toonBimKern(plek.current) : undefined), []);
  useEffect(() => void bimOpenModel(), [ids, stand]);

  const aan = useBimKern((s) => s.aan);
  const kanNiet = useBimKern((s) => s.kanNiet);
  const k = (id: string, n: string, e: string, icoon: string, uitleg: [string, string], klein = true): LintKnop => ({
    id, label: nl ? n : e, titel: nl ? uitleg[0] : uitleg[1], icoon: icoon.replace("rapport:", ""), sprite: icoon.startsWith("rapport:") ? "rapport" : "standard", klein,
    actief: aan.includes(id), uitgeschakeld: stand !== "klaar" || kanNiet.includes(id), doe: () => bimOpdracht(id),
  });
  // Perspectief is één knop die aan of uit staat; uit is evenwijdig.
  const perspectief = k("camera.perspective", "Perspectief", "Perspective", "rapport:camera.open", ["Perspectief aan of uit; uit is evenwijdig", "Perspective on or off; off is parallel"]);
  perspectief.doe = () => bimOpdracht(perspectief.actief ? "camera.ortho" : "camera.perspective");
  // De kern kan een doorsnede terugzetten, niet weghalen: daarvoor gaan de box en het vlak uit.
  const doorsneden = ["section.box", "section.plane"].filter((id) => aan.includes(id));
  const wisDoorsnede = { ...k("section.reset", "Wissen", "Clear", "rapport:section.reset-box", ["De box en het vlak weghalen", "Remove the box and the plane"]), uitgeschakeld: !doorsneden.length, doe: () => doorsneden.forEach(bimOpdracht) };
  const stijlen = [
    k("view.solid", "Vlakken", "Faces", "rapport:rapport.stijl-vlakken", ["Alleen gekleurde vlakken", "Coloured faces only"]),
    k("view.edges", "Vlakken en randen", "Faces and edges", "rapport:rapport.stijl-randen", ["Gekleurde vlakken met hun randen", "Coloured faces with their edges"]),
    k("view.hidden", "Lijntekening", "Line drawing", "rapport:rapport.stijl-lijnen", ["Alleen zichtbare lijnen", "Visible lines only"]),
    k("view.wireframe", "Draadmodel", "Wireframe", "rapport:rapport.stijl-draad", ["Alle lijnen, ook die erachter", "All lines, also those behind"]),
  ];
  useModuleLintVoor(MODEL_ID, "Model", [
    { label: "Model", knoppen: [{ id: "koppelen", label: nl ? "Koppelen" : "Link", titel: t("model.koppelen"), icoon: "ifc.import", doe: () => void koppelModel() }] },
    // In de volgorde van het werk: kijken, hoe het eruitziet, welke elementen, doorsnijden, meten.
    { label: nl ? "Aanzicht" : "View", knoppen: [
      k("camera.fit", "Passend", "Fit", "view.fit", ["Het hele model in beeld", "Show the whole model"], false),
      k("camera.iso", "Schuin", "Isometric", "rapport:view.isometric", ["Schuin van boven", "From above at an angle"]),
      k("camera.top", "Boven", "Top", "rapport:view.top", ["Recht van boven", "Straight from above"]),
      k("camera.front", "Voor", "Front", "rapport:view.front", ["Recht van voren", "Straight from the front"]),
      k("camera.right", "Rechts", "Right", "rapport:view.right", ["Recht van rechts", "Straight from the right"]),
      perspectief,
    ] },
    { label: nl ? "Weergave" : "Display", knoppen: [
      { ...stijlen[0], id: "stijl", klein: false, actief: false, label: nl ? "Stijl" : "Style", titel: nl ? "Hoe het model getekend wordt" : "How the model is drawn", keuzes: stijlen, doe: () => undefined },
      k("view.shadows", "Schaduw", "Shadows", "rapport:theme.light", ["Schaduw in hoeken en naden", "Shading in corners and joints"]),
      k("view.grid", "Raster", "Grid", "rapport:view.grid", ["Raster op de grond", "Grid on the ground"]),
      k("view.explode", "Uit elkaar", "Explode", "rapport:object.layers", ["Bouwlagen uit elkaar schuiven", "Move the storeys apart"]),
    ] },
    { label: nl ? "Elementen" : "Elements", knoppen: [
      k("object.isolate", "Isoleren", "Isolate", "rapport:rapport.isoleren", ["Alleen de geselecteerde elementen tonen", "Show only the selected elements"], false),
      k("object.hide", "Verbergen", "Hide", "rapport:object.hide", ["De geselecteerde elementen verbergen", "Hide the selected elements"]),
      k("object.show-all", "Alles tonen", "Show all", "rapport:object.show", ["Alle elementen weer tonen", "Show all elements again"]),
    ] },
    { label: nl ? "Doorsnede" : "Section", knoppen: [
      k("section.box", "Box", "Box", "section.box", ["Het model afsnijden met een box", "Cut the model with a box"], false),
      k("section.plane", "Vlak", "Plane", "rapport:section.plane-x", ["Het model doorsnijden met één vlak", "Cut the model with one plane"], false),
      k("section.selection", "Om selectie", "To selection", "rapport:section.fit-selection", ["De box om de geselecteerde elementen", "The box around the selected elements"]),
      k("section.flip", "Omdraaien", "Flip", "rapport:transform.mirror", ["De andere kant van het vlak tonen", "Show the other side of the plane"]),
      wisDoorsnede,
    ] },
    { label: nl ? "Meten" : "Measure", knoppen: [
      k("measure.distance", "Afstand", "Distance", "measure.distance", ["Afstand tussen twee punten", "Distance between two points"], false),
      k("measure.angle", "Hoek", "Angle", "rapport:measure.angle", ["Hoek tussen twee randen of vlakken", "Angle between two edges or faces"]),
      k("measure.area", "Oppervlakte", "Area", "rapport:measure.area", ["Oppervlakte van een vlak", "Area of a face"]),
      k("measure.clear", "Wissen", "Clear", "status.error", ["Alle maten weghalen", "Remove all measurements"]),
    ] },
    { label: nl ? "Panelen" : "Panels", knoppen: [
      k("view.left", "Verkenner", "Explorer", "panel.left", ["De boom van het model", "The tree of the model"]),
      k("view.right", "Eigenschappen", "Properties", "panel.right", ["Gegevens van het geselecteerde element", "Data of the selected element"]),
    ] },
  ]);
  return (
    <div ref={plek} className="bim-kern-plek">
      {stand === "laden" && <p className="model-melding">{nl ? "De 3D-kern start…" : "The 3D kernel is starting…"}</p>}
      {stand === "fout" && <p className="model-melding">{(nl ? "De 3D-kern start niet: " : "The 3D kernel does not start: ") + melding}</p>}
    </div>
  );
}
