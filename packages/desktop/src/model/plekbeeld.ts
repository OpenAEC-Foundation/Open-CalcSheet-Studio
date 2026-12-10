/**
 * Een stilstaand beeld van de modellen van het project, voor op papier.
 *
 * Het plekbeeld van een rekenblad: de modellen in grijs, met de elementen waar het blad
 * over gaat in de accentkleur, vanuit het standaardaanzicht van het scherm Model.
 *
 * Een aanzicht (store/aanzichten.ts) is hetzelfde beeld met een eigen camera en een doos:
 * in 3D, of orthografisch recht van boven (plattegrond) of van opzij (aanzicht). Alleen
 * wat binnen de doos valt, is te zien; de snijvlakken zijn open. Bouwlagen en categorieën
 * die in het aanzicht uit staan, doen niet mee.
 *
 * De vormen komen uit model/ifcLezen.ts (meters, z omhoog). Elke tekening heeft een eigen
 * WebGL-context die na afloop meteen wordt vrijgegeven; er loopt er één tegelijk.
 */
import * as THREE from "three";
import type { GelezenModel, ModelElement } from "./ifcLezen";
import { aanzichtStand, doosVlakken, geldigeDoos, grenzenVan, inAanzicht, kaderVan, type Aanzicht, type Punt3 } from "../store/aanzichten";
import { categorie } from "./categorie";

/** Een gelezen model met de hash van zijn lezing; die bepaalt of een bewaard beeld nog klopt. */
export interface PlekModel {
  hash: string;
  model: GelezenModel;
}

const BEWAARD = 24;
const beelden = new Map<string, string>();
let rij: Promise<unknown> = Promise.resolve();

const START = new THREE.Vector3(12, 10, 12).normalize();

/** Van de coördinaten van het model (z omhoog) naar die van het beeld (y omhoog). */
const naarBeeld = (p: Punt3) => new THREE.Vector3(p[0], p[2], -p[1]);

function vorm(e: ModelElement): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(e.posities, 3));
  g.setIndex(new THREE.BufferAttribute(e.indices, 1));
  g.computeVertexNormals();
  return g;
}

/** De camera van een aanzicht, of zonder aanzicht die van het plekbeeld: het hele model vanuit het startaanzicht. */
function cameraVoor(inhoud: THREE.Object3D, elementen: readonly ModelElement[], aanzicht: Aanzicht | undefined, verhouding: number): THREE.Camera {
  const kader = aanzicht ? kaderVan(aanzicht.doos, grenzenVan(elementen)) : null;
  if (aanzicht && kader) {
    const s = aanzichtStand(aanzicht, kader, verhouding);
    const camera = s.orthografisch
      ? new THREE.OrthographicCamera(-s.halveHoogte * verhouding, s.halveHoogte * verhouding, s.halveHoogte, -s.halveHoogte, 0.01, s.afstand + s.straal * 2)
      : new THREE.PerspectiveCamera(s.hoek, verhouding, Math.max(s.afstand / 500, 0.01), s.afstand * 10);
    camera.position.copy(naarBeeld(s.positie));
    camera.up.copy(naarBeeld(s.op));
    camera.lookAt(naarBeeld(s.doel));
    camera.updateProjectionMatrix();
    return camera;
  }
  const bol = new THREE.Box3().setFromObject(inhoud).getBoundingSphere(new THREE.Sphere());
  const camera = new THREE.PerspectiveCamera(35, verhouding, 0.1, 1000);
  const halveHoek = THREE.MathUtils.degToRad(camera.fov / 2);
  const afstand = (bol.radius / Math.sin(Math.min(halveHoek, Math.atan(Math.tan(halveHoek) * camera.aspect)))) * 1.02;
  camera.position.copy(bol.center).addScaledVector(START, afstand);
  camera.near = Math.max(afstand / 500, 0.01);
  camera.far = afstand * 10;
  camera.updateProjectionMatrix();
  camera.lookAt(bol.center);
  return camera;
}

function teken(modellen: readonly PlekModel[], ids: ReadonlySet<string>, breedte: number, hoogte: number, schaal: number, aanzicht?: Aanzicht): string {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, stencil: true });
  const vormen: THREE.BufferGeometry[] = [];
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--oa-accent").trim() || "#d97706";
  // Met uitgelichte elementen is de rest doorschijnend; zonder is het model zelf het onderwerp.
  const grijs = ids.size > 0
    ? new THREE.MeshStandardMaterial({ color: "#c9c9c6", roughness: 0.8, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: "#dcdcd8", roughness: 0.8, side: THREE.DoubleSide });
  const kleur = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5, side: THREE.DoubleSide });
  const lijn = new THREE.LineBasicMaterial({ color: ids.size > 0 ? "#8a8a86" : "#57534e", transparent: true, opacity: ids.size > 0 ? 0.6 : 0.8 });
  const lijnKleur = new THREE.LineBasicMaterial({ color: "#3a2a10" });
  // De stijlen van een aanzicht (store/aanzichten.ts): zonder is het geschaduwd, zoals hierboven.
  const weergave = aanzicht?.weergave ?? "geschaduwd";
  // Verborgen lijnen: witte vlakken zonder licht, die alleen afdekken wat erachter ligt; het
  // vlak ligt een fractie achter zijn eigen randen, zodat die scherp blijven.
  const wit = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  // Draadmodel: het vlak tekent niets en dekt niets af.
  const niets = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const zwart = new THREE.LineBasicMaterial({ color: "#1c1917" });
  // Kleuren: elk element in de kleur die het in het model heeft; één materiaal per kleur.
  const eigen = new Map<string, THREE.MeshStandardMaterial>();
  const eigenKleur = (e: ModelElement) => {
    const sleutel = `${e.kleur.map((v) => Math.round(v * 255)).join(",")},${Math.round(e.opaciteit * 100)}`;
    let m = eigen.get(sleutel);
    if (!m) {
      const doorschijnend = e.opaciteit < 0.99;
      m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(e.kleur[0], e.kleur[1], e.kleur[2]), roughness: 0.8, side: THREE.DoubleSide,
        transparent: doorschijnend, opacity: doorschijnend ? e.opaciteit : 1, depthWrite: !doorschijnend,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      });
      gesneden(m);
      eigen.set(sleutel, m);
    }
    return m;
  };
  const vlak = (e: ModelElement) => (weergave === "verborgen" ? wit : weergave === "draad" ? niets : weergave === "kleuren" ? eigenKleur(e) : grijs);
  const rand = weergave === "geschaduwd" ? lijn : zwart;
  // Een ruimte is lucht: een doorschijnend volume, dat niets afdekt. In een lijntekening alleen haar randen.
  const lucht = new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const luchtRand = new THREE.LineBasicMaterial({ color: "#0284c7", transparent: true, opacity: 0.55 });
  const los: (THREE.Material | THREE.BufferGeometry)[] = [];
  // De doos snijdt het beeld af: alleen wat erbinnen valt, wordt getekend. De vlakken gelden per
  // materiaal, zodat het vullen van de snede (hieronder) er zijn eigen keuze uit kan maken.
  const snijvlakken = aanzicht && geldigeDoos(aanzicht.doos) ? doosVlakken(aanzicht.doos).map(([nx, ny, nz, c]) => new THREE.Plane(naarBeeld([nx, ny, nz]), c)) : [];
  const gesneden = <M extends THREE.Material>(m: M): M => {
    m.clippingPlanes = snijvlakken;
    return m;
  };
  for (const m of [grijs, kleur, lijn, lijnKleur, wit, niets, zwart, lucht, luchtRand]) gesneden(m);
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(Math.round(breedte * schaal), Math.round(hoogte * schaal), false);
    renderer.setClearColor("#ffffff", 1);
    renderer.localClippingEnabled = true;
    const wereld = new THREE.Scene();
    wereld.add(new THREE.AmbientLight(0xffffff, 0.75));
    const zon = new THREE.DirectionalLight(0xffffff, 0.8);
    zon.position.set(10, 15, 10);
    wereld.add(zon);
    // Het model heeft z omhoog, het beeld y.
    const inhoud = new THREE.Group();
    inhoud.rotation.x = -Math.PI / 2;
    wereld.add(inhoud);
    const elementen = modellen.flatMap((m) => (aanzicht ? m.model.elementen.filter((e) => inAanzicht(aanzicht, e.bouwlaag, categorie(e.klasse))) : m.model.elementen));
    const driehoeken = elementen.reduce((k, e) => k + e.indices.length / 3, 0);
    for (const e of elementen) {
      const g = vorm(e);
      vormen.push(g);
      const gekozen = ids.has(e.id);
      const mesh = new THREE.Mesh(g, gekozen ? kleur : vlak(e));
      mesh.renderOrder = gekozen ? 12 : 11;
      // Een lijntekening bestaat uit haar randen: die komen er altijd, ook bij een groot model.
      if (gekozen || weergave === "verborgen" || weergave === "draad" || driehoeken <= 400_000) {
        const randen = new THREE.EdgesGeometry(g, 30);
        vormen.push(randen);
        mesh.add(new THREE.LineSegments(randen, gekozen ? lijnKleur : rand));
      }
      inhoud.add(mesh);
    }
    // De ruimten, als het aanzicht erom vraagt: na de bouwdelen, zodat ze er doorschijnend overheen liggen.
    if (aanzicht?.ruimten) {
      for (const r of modellen.flatMap((m) => m.model.ruimten ?? [])) {
        if (aanzicht.lagenUit?.includes(r.bouwlaag ?? "")) continue;
        const g = vorm(r);
        const randen = new THREE.EdgesGeometry(g, 30);
        vormen.push(g, randen);
        const mesh = new THREE.Mesh(g, weergave === "verborgen" || weergave === "draad" ? niets : lucht);
        mesh.renderOrder = 20;
        mesh.add(new THREE.LineSegments(randen, luchtRand));
        inhoud.add(mesh);
      }
    }
    // Een snede vullen: per snijvlak tellen waar de kijker in een bouwdeel kijkt (meer achter- dan
    // voorvlakken aan de bewaarde kant), en daar het snijvlak inkleuren. Dat vraagt gesloten
    // vormen; bij een heel groot model blijft de snede open.
    if (aanzicht?.gevuld && snijvlakken.length > 0 && weergave !== "draad" && driehoeken <= 400_000) {
      const massief = inhoud.children.filter((k): k is THREE.Mesh => k instanceof THREE.Mesh && k.material !== lucht && k.renderOrder < 20).map((k) => k.geometry as THREE.BufferGeometry);
      const maat = new THREE.Box3().setFromObject(inhoud).getBoundingSphere(new THREE.Sphere()).radius * 4 + 10;
      const plaatVorm = new THREE.PlaneGeometry(maat, maat);
      los.push(plaatVorm);
      snijvlakken.forEach((snijvlak, i) => {
        const tel = (zijde: THREE.Side, op: THREE.StencilOp) => {
          const m = new THREE.MeshBasicMaterial({
            side: zijde, clippingPlanes: [snijvlak], depthWrite: false, depthTest: false, colorWrite: false,
            stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op,
          });
          los.push(m);
          return m;
        };
        const achter = tel(THREE.BackSide, THREE.IncrementWrapStencilOp);
        const voor = tel(THREE.FrontSide, THREE.DecrementWrapStencilOp);
        for (const g of massief) {
          for (const m of [achter, voor]) {
            const teller = new THREE.Mesh(g, m);
            teller.renderOrder = i + 1;
            inhoud.add(teller);
          }
        }
        const vulling = new THREE.MeshBasicMaterial({
          color: weergave === "verborgen" ? "#44403c" : "#6b6661", side: THREE.DoubleSide,
          clippingPlanes: snijvlakken.filter((v) => v !== snijvlak),
          stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
          stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
        });
        los.push(vulling);
        const plaat = new THREE.Mesh(plaatVorm, vulling);
        snijvlak.coplanarPoint(plaat.position);
        plaat.lookAt(plaat.position.x - snijvlak.normal.x, plaat.position.y - snijvlak.normal.y, plaat.position.z - snijvlak.normal.z);
        plaat.renderOrder = i + 1.5;
        // Het volgende snijvlak telt opnieuw.
        plaat.onAfterRender = (r) => r.clearStencil();
        wereld.add(plaat);
      });
    }
    inhoud.updateMatrixWorld(true);
    renderer.render(wereld, cameraVoor(inhoud, elementen, aanzicht, breedte / hoogte));
    return renderer.domElement.toDataURL("image/png");
  } finally {
    for (const g of vormen) g.dispose();
    for (const m of [grijs, kleur, lijn, lijnKleur, wit, niets, zwart, lucht, luchtRand, ...eigen.values(), ...los]) m.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/**
 * Het beeld als PNG (data-URL). `breedte` × `hoogte` in CSS-pixels, getekend op `schaal`
 * maal die maat zodat het op papier scherp blijft. Met een aanzicht: zijn camera, zijn
 * doos en wat erin aan staat. Hetzelfde beeld wordt niet twee keer getekend.
 */
export function modelbeeld(modellen: readonly PlekModel[], ids: readonly string[], breedte: number, hoogte: number, aanzicht?: Aanzicht, schaal = 2.5): Promise<string> {
  // De naam van een aanzicht staat niet in het beeld.
  const blik = aanzicht ? `|${JSON.stringify({ ...aanzicht, id: "", naam: "" })}` : "";
  const sleutel = `${modellen.map((m) => m.hash).join(" ")}|${[...ids].sort().join(" ")}|${breedte}x${hoogte}${blik}`;
  const klaar = beelden.get(sleutel);
  if (klaar) return Promise.resolve(klaar);
  const taak = rij.then(() => {
    const url = beelden.get(sleutel) ?? teken(modellen, new Set(ids), breedte, hoogte, schaal, aanzicht);
    beelden.set(sleutel, url);
    while (beelden.size > BEWAARD) beelden.delete(beelden.keys().next().value!);
    return url;
  });
  rij = taak.catch(() => undefined);
  return taak;
}

/** Het plekbeeld: het hele model vanuit het standaardaanzicht, met de elementen van het blad gekleurd. */
export function plekbeeld(modellen: readonly PlekModel[], ids: readonly string[], breedte: number, hoogte: number, schaal = 2.5): Promise<string> {
  return modelbeeld(modellen, ids, breedte, hoogte, undefined, schaal);
}
