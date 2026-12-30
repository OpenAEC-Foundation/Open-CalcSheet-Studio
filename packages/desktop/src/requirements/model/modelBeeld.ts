/**
 * Beelden van het gekoppelde bouwmodel voor in een rapport: buiten het scherm getekend met
 * three.js en als JPEG op papier gezet. Elk beeld wordt één keer per model gemaakt.
 *
 * Heeft het model een fasering, dan is de uitbreiding in kleur en het bestaande gebouw wit.
 */
import * as THREE from "three";
import type { IfcElement } from "../typen";
import type { IfcMesh } from "./ifcLezen";
import { faseVan, heeftUitbreiding, isPaal } from "./modelFase";

export type Aanzicht = "voor" | "achter" | "boven" | "plattegrond";

const BREED = 1800;
const HOOG = 1050;
const WIT = new THREE.Color(0xe4e7ea);
const OMGEVING = new THREE.Color(0xf3f1ec);
const ACCENT = new THREE.Color(0xd97706);

interface Opdracht {
  meshes: IfcMesh[];
  elementen: IfcElement[];
  aanzichten: Aanzicht[];
  /** Hoogte van de vloer voor een plattegrond, meter. */
  peil?: number;
}

/** Straatmeubilair, groen, meubels en installaties: in een buitenbeeld storend, en ze kosten tijd. */
const BIJZAAK = /^Ifc(Furni|Flow|Pipe|Duct|Valve|AirTerminal|Electric|Sanitary|Light|Cable|Outlet|Switching|Protective|Sensor|Space|Opening|Annotation|Grid)/;

/** De buurt: het terrein, en losse massa's veel groter dan een bouwdeel. */
function isOmgeving(e: IfcElement): boolean {
  if (/^Ifc(Site|GeographicElement)$/.test(e.klasse)) return true;
  return e.klasse === "IfcBuildingElementProxy" && (e.max[0] - e.min[0]) * (e.max[1] - e.min[1]) > 250;
}

/** De gevraagde beelden; leeg als deze computer geen 3D kan tekenen. */
export function tekenModelBeelden({ meshes, elementen, aanzichten, peil = 0 }: Opdracht): Partial<Record<Aanzicht, string>> {
  const per = new Map(elementen.map((e) => [e.globalId, e]));
  const metUitbreiding = heeftUitbreiding(elementen);
  const doen = meshes.filter((m) => {
    const e = per.get(m.globalId);
    if (!e) return false;
    if (BIJZAAK.test(m.klasse) || isPaal(e)) return false;
    if (faseVan(e) === "gesloopt") return false;
    // Teksten en hulplijnen uit het tekenpakket, en losse spullen buiten.
    return !/model text|haakje|tree|alder|boom(?!g)|void|referentie cube/i.test(e.naam);
  });
  if (doen.length === 0) return {};

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch {
    return {};
  }
  const scene = new THREE.Scene();
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(BREED, HOOG, false);
    renderer.setClearColor(0xffffff, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const alles = new THREE.Box3();
    const nieuw = new THREE.Box3();
    const bestaand = new THREE.Box3();
    const materialen = new Map<string, THREE.MeshLambertMaterial>();
    const rand = new THREE.LineBasicMaterial({ color: 0x5b6670, transparent: true, opacity: 0.45 });
    for (const m of doen) {
      const e = per.get(m.globalId)!;
      const omgeving = isOmgeving(e);
      const isNieuw = !omgeving && metUitbreiding && faseVan(e) === "nieuw";
      const [r, g, b, a] = m.kleur;
      const glas = a < 0.95;
      let kleur = new THREE.Color(r, g, b);
      if (omgeving) kleur = OMGEVING.clone();
      else if (metUitbreiding && !isNieuw) kleur = WIT.clone();
      const sleutel = `${kleur.getHexString()}${a.toFixed(2)}${isNieuw}`;
      let mat = materialen.get(sleutel);
      if (!mat) {
        mat = new THREE.MeshLambertMaterial({ color: kleur, transparent: glas, opacity: Math.max(a, 0.3), depthWrite: !glas, side: THREE.DoubleSide });
        mat.userData = { nieuw: isNieuw, kleur: kleur.clone() };
        materialen.set(sleutel, mat);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.posities, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(m.normalen, 3));
      geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !glas;
      mesh.receiveShadow = !glas;
      scene.add(mesh);
      if (!omgeving && m.indices.length < 6000) scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), rand));
      const doos = new THREE.Box3(new THREE.Vector3(...e.min), new THREE.Vector3(...e.max));
      // Het bouwwerk zelf bepaalt het kader, niet losse spullen of installaties.
      if (!omgeving && /^Ifc(Wall|Slab|Roof|CurtainWall|Plate|Member|Covering|Column|Beam|Window|Door)/.test(m.klasse)) {
        alles.union(doos);
        (isNieuw ? nieuw : bestaand).union(doos);
      }
    }
    if (alles.isEmpty()) alles.setFromObject(scene);
    const grond = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.ShadowMaterial({ opacity: 0.16 }));
    const hart = alles.getCenter(new THREE.Vector3());
    grond.position.set(hart.x, hart.y, Math.min(0, Math.max(alles.min.z, -0.6)));
    grond.receiveShadow = true;
    scene.add(grond);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d4cc, 0.62 * Math.PI));
    const zon = new THREE.DirectionalLight(0xfff6e8, 0.55 * Math.PI);
    const straal = alles.getSize(new THREE.Vector3()).length();

    // De kijkrichting: naar de kant waar de uitbreiding zit, gezien vanuit het bestaande deel.
    const uit = new THREE.Vector3(-0.5, -0.8, 0);
    if (metUitbreiding && !nieuw.isEmpty() && !bestaand.isEmpty()) {
      const d = nieuw.getCenter(new THREE.Vector3()).sub(bestaand.getCenter(new THREE.Vector3())).setZ(0);
      if (d.length() > 1) uit.copy(d);
    }
    uit.normalize();
    const z = new THREE.Vector3(0, 0, 1);
    zon.position.copy(hart).add(uit.clone().applyAxisAngle(z, -0.2).setZ(0.95).normalize().multiplyScalar(straal * 1.5));
    zon.target.position.copy(hart);
    zon.castShadow = renderer.shadowMap.enabled;
    zon.shadow.mapSize.set(4096, 4096);
    zon.shadow.bias = -0.0006;
    zon.shadow.normalBias = 0.05;
    Object.assign(zon.shadow.camera, { left: -straal, right: straal, top: straal, bottom: -straal, near: 0.1, far: straal * 4 });
    scene.add(zon, zon.target);

    const uitvoer: Partial<Record<Aanzicht, string>> = {};
    for (const aanzicht of aanzichten) {
      const plat = aanzicht === "boven" || aanzicht === "plattegrond";
      const kader = metUitbreiding && !nieuw.isEmpty() && !plat ? nieuw : alles;
      const midden = kader.getCenter(new THREE.Vector3());
      const maat = kader.getSize(new THREE.Vector3());
      renderer.clippingPlanes = aanzicht === "plattegrond" ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), peil + 1.2)] : [];
      grond.visible = aanzicht !== "plattegrond";
      zon.castShadow = aanzicht !== "plattegrond";
      // Van boven springt de uitbreiding eruit met de accentkleur.
      for (const m of materialen.values()) {
        m.color.copy(m.userData.kleur as THREE.Color);
        if (aanzicht === "boven" && m.userData.nieuw) m.color.lerp(ACCENT, 0.8);
      }
      let camera: THREE.Camera;
      if (plat) {
        const verhouding = BREED / HOOG;
        const h = Math.max(maat.y, maat.x / verhouding) * 1.12;
        const c = new THREE.OrthographicCamera((-h * verhouding) / 2, (h * verhouding) / 2, h / 2, -h / 2, 0.1, 2000);
        c.position.set(midden.x, midden.y, alles.max.z + 200);
        c.up.set(0, 1, 0);
        c.lookAt(midden.x, midden.y, 0);
        camera = c;
      } else {
        const hoek = ((aanzicht === "achter" ? -52 : 38) * Math.PI) / 180;
        const richting = uit.clone().applyAxisAngle(z, hoek).setZ(0.5).normalize();
        const c = new THREE.PerspectiveCamera(32, BREED / HOOG, 0.1, 5000);
        c.up.set(0, 0, 1);
        const afstand = (maat.length() / 2 / Math.sin((c.fov * Math.PI) / 360)) * 0.92;
        c.position.copy(midden).add(richting.multiplyScalar(afstand));
        c.lookAt(midden);
        camera = c;
      }
      renderer.render(scene, camera);
      uitvoer[aanzicht] = renderer.domElement.toDataURL("image/jpeg", 0.9);
    }
    return uitvoer;
  } finally {
    scene.traverse((x) => (x as THREE.Mesh).geometry?.dispose?.());
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
