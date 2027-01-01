/**
 * De 3D-weergave van het scherm Model: de gekoppelde modellen van het project, met het
 * stramien en de peilen eruit.
 *
 * Dit is de standaard 3D-weergave van de OpenAEC Blueprint (de sjabloon Tauri+React,
 * components/panels/ThreeViewer.tsx): dezelfde camera, besturing, belichting, het
 * grondraster en de ViewCube rechtsboven (model/ViewCube.ts), in de kleuren van het thema.
 * Slepen draait, rechts slepen schuift, scrollen zoomt; een klik op een vlak, rand of hoek
 * van de kubus kiest het aanzicht.
 *
 * De vormen komen uit model/ifcLezen.ts, in meters met z omhoog. De weergave heeft y
 * omhoog, zoals de Blueprint; de inhoud staat daarom in een gedraaide groep. Elk element
 * is een eigen mesh: een model, een bouwlaag of een soort element kan zo aan en uit, en
 * een klik op een element selecteert het.
 *
 * Wordt pas geladen als het scherm Model opent; three.js zit zo niet in het startpakket.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ViewCube, type ViewCubeLabels } from "./ViewCube";
import type { GelezenModel, ModelElement } from "./ifcLezen";
import type { ModelAs, ModelPeil } from "../store/modellen";
import { doosVlakken, type CameraStand, type Doos, type Punt3 } from "../store/aanzichten";

/** Wat er van een model in beeld moet. */
export interface ModelInBeeld {
  id: string;
  model: GelezenModel;
}

/** Een aangeklikt element: het model in het project en het element daarin. */
export interface Gekozen {
  modelId: string;
  element: ModelElement;
}

/** Een maatlijn van een parametrisch model (model/rekenModel.ts), in de coördinaten van het model. */
export interface MaatInBeeld {
  modelId: string;
  invoer: string;
  tekst: string;
  van: Punt3;
  naar: Punt3;
  /** De maat is te slepen: aan beide einden van de lijn staat een greep. */
  sleep?: boolean;
}

/** Een maat die gesleept wordt: de nieuwe lengte in meters, en `klaar` bij het loslaten. */
export interface Sleep {
  maat: MaatInBeeld;
  lengte: number;
  /** Fijn slepen, met Shift. */
  fijn: boolean;
  klaar: boolean;
}

/** Welke elementen zichtbaar zijn; `modelId` is het id van het model in het project. */
export type ElementFilter = (modelId: string, element: ModelElement) => boolean;

const HOME_ICON = `<svg class="oa-icon" width="16" height="16" aria-hidden="true"><use href="${import.meta.env.BASE_URL}icons/standard.svg#i16-view.reset-camera"/></svg>`;

/** Boven dit aantal driehoeken krijgen de elementen geen randlijnen: dat kost te veel. */
const MAX_MET_RANDEN = 400_000;
/** De kijkrichting van het startaanzicht, zoals in de Blueprint. */
const START = new THREE.Vector3(12, 10, 12).normalize();

/** Van de coördinaten van het model (z omhoog) naar die van de weergave (y omhoog), en terug. */
const naarBeeld = (p: Punt3) => new THREE.Vector3(p[0], p[2], -p[1]);
const naarModel = (v: THREE.Vector3): Punt3 => [v.x, -v.z, v.y].map((n) => Math.round(n * 1000) / 1000) as Punt3;

const token = (naam: string) => getComputedStyle(document.documentElement).getPropertyValue(naam).trim() || "#808080";

/** Een etiket dat naar de camera kijkt: de naam van een stramienlijn of een peil. */
function etiket(tekst: string, rond: boolean, maat = false): THREE.Sprite {
  const hoogte = 64;
  const doek = document.createElement("canvas");
  const ctx = doek.getContext("2d")!;
  const font = "600 32px Inter, system-ui, sans-serif";
  ctx.font = font;
  // De naam van een maat met zijn index: a_d wordt a met een kleine d.
  const [, basis, index, rest] = (maat && /^([^_\s]+)_(\S+)(.*)$/.exec(tekst)) || [];
  const klein = "600 22px Inter, system-ui, sans-serif";
  const delen: [string, string, number][] = basis ? [[basis, font, 2], [index, klein, 10], [rest, font, 2]] : [[tekst, font, 2]];
  const lang = delen.map(([t, f]) => ((ctx.font = f), ctx.measureText(t).width));
  const breedte = Math.max(hoogte, Math.ceil(lang.reduce((a, b) => a + b, 0)) + 28);
  doek.width = breedte;
  doek.height = hoogte;
  ctx.font = font;
  ctx.fillStyle = token("--oa-raised");
  ctx.strokeStyle = token("--oa-border-strong");
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (rond && breedte === hoogte) ctx.arc(hoogte / 2, hoogte / 2, hoogte / 2 - 3, 0, Math.PI * 2);
  else ctx.roundRect(2, 2, breedte - 4, hoogte - 4, rond ? hoogte / 2 : 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = token("--oa-text");
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let x = (breedte - lang.reduce((a, b) => a + b, 0)) / 2;
  delen.forEach(([t, f, lager], k) => {
    ctx.font = f;
    ctx.fillText(t, x, hoogte / 2 + lager);
    x += lang[k];
  });
  const kaart = new THREE.CanvasTexture(doek);
  kaart.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: kaart, depthTest: false, transparent: true }));
  sprite.userData.verhouding = breedte / hoogte;
  sprite.renderOrder = 10;
  return sprite;
}

function ruimOp(groep: THREE.Object3D, materialen = true) {
  groep.traverse((o) => {
    const ding = o as THREE.Mesh;
    ding.geometry?.dispose();
    if (!materialen) return;
    const mats = Array.isArray(ding.material) ? ding.material : ding.material ? [ding.material] : [];
    for (const m of mats) {
      (m as THREE.SpriteMaterial).map?.dispose();
      m.dispose();
    }
  });
}

export class ModelKijker {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly wereld = new THREE.Scene();
  /** De inhoud in de coördinaten van het model (z omhoog), gedraaid naar y omhoog. */
  private readonly inhoud = new THREE.Group();
  private readonly controls: OrbitControls;
  private readonly kubus: ViewCube;
  private readonly ro: ResizeObserver;
  private readonly thema: MutationObserver;
  private readonly straal = new THREE.Raycaster();
  private readonly modellen = new Map<string, { bron: GelezenModel; groep: THREE.Group }>();
  private readonly materialen = new Map<string, THREE.MeshStandardMaterial>();
  private readonly randMateriaal = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 });
  private readonly gekozenMateriaal = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 });
  /** Een element waar een rekenblad over gaat: de accentkleur, lichter dan het gekozen element. */
  private readonly gekoppeldMateriaal = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
  private gekoppeld: ReadonlySet<string> = new Set();
  private raster: THREE.GridHelper | null = null;
  private stramien = new THREE.Group();
  private peilen = new THREE.Group();
  private orientatie: { stramien: readonly ModelAs[]; peilen: readonly ModelPeil[] } = { stramien: [], peilen: [] };
  /** De doorsnededoos als draadmodel, en de vlakken waarmee hij het beeld afsnijdt (leeg = niet). */
  private doosLijnen: THREE.LineSegments | null = null;
  private readonly doosMateriaal = new THREE.LineBasicMaterial();
  private snij: THREE.Plane[] = [];
  private maten = new THREE.Group();
  private readonly maatMateriaal = new THREE.LineBasicMaterial({ depthTest: false });
  private gekozen: THREE.Mesh | null = null;
  private aangeraakt = false;
  private druk: { x: number; y: number } | null = null;
  private readonly greepMateriaal = new THREE.MeshBasicMaterial({ depthTest: false });
  private readonly greepVorm = new THREE.SphereGeometry(1, 20, 14);
  /** De maat die nu gesleept wordt: de lijn waarlangs, en waar het vaste einde in beeld stond. */
  private sleep: { maat: MaatInBeeld; kant: 0 | 1; lijn: THREE.Ray; begin: number; lengte: number; vast: THREE.Vector3; camera: THREE.PerspectiveCamera; bewogen: boolean; x: number; y: number } | null = null;
  private frame = 0;
  private weg = false;

  /** Gooit als er geen WebGL is. */
  constructor(private readonly vak: HTMLElement, labels: ViewCubeLabels, private readonly opKies: (g: Gekozen | null) => void, private readonly opMaat?: (m: MaatInBeeld) => void, private readonly opSleep?: (s: Sleep) => void) {
    this.camera = new THREE.PerspectiveCamera(50, Math.max(1, vak.clientWidth) / Math.max(1, vak.clientHeight), 0.1, 1000);
    this.camera.position.copy(START).multiplyScalar(21);
    this.camera.lookAt(0, 1, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(Math.max(1, vak.clientWidth), Math.max(1, vak.clientHeight));
    this.renderer.setPixelRatio(window.devicePixelRatio);
    // De doorsnededoos snijdt alleen de elementen af, niet het raster, het stramien of de doos zelf.
    this.renderer.localClippingEnabled = true;
    vak.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.addEventListener("start", () => (this.aangeraakt = true));
    this.controls.update();

    this.kubus = new ViewCube(this.camera, this.controls, labels, HOME_ICON);
    vak.appendChild(this.kubus.element);

    this.wereld.add(new THREE.AmbientLight(0xffffff, 0.6));
    const zon = new THREE.DirectionalLight(0xffffff, 0.8);
    zon.position.set(10, 15, 10);
    this.wereld.add(zon);

    // Het model heeft z omhoog, de weergave y.
    this.inhoud.rotation.x = -Math.PI / 2;
    this.inhoud.add(this.stramien, this.peilen, this.maten);
    this.wereld.add(this.inhoud);

    const canvas = this.renderer.domElement;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => (this.druk = e.button === 0 ? { x: e.clientX, y: e.clientY } : null));
    canvas.addEventListener("pointerup", this.laatLos);
    canvas.addEventListener("pointermove", this.wijs);
    // Vóór de besturing van de camera: een greep slepen draait het beeld niet.
    vak.addEventListener("pointerdown", this.pakVast, true);

    this.pasThemaToe();
    this.thema = new MutationObserver(() => {
      this.pasThemaToe();
      this.kubus.applyTheme();
      this.zetOrientatie(this.orientatie.stramien, this.orientatie.peilen);
    });
    this.thema.observe(document.documentElement, { attributes: true, attributeFilter: ["data-oa-theme", "data-theme", "class"] });

    this.ro = new ResizeObserver(() => this.maat());
    this.ro.observe(vak);

    const teken = () => {
      if (this.weg) return;
      this.frame = requestAnimationFrame(teken);
      this.kubus.update();
      this.controls.update();
      this.renderer.render(this.wereld, this.camera);
    };
    teken();
  }

  /** De teksten van de kubus, na een andere taal. */
  zetLabels(labels: ViewCubeLabels) {
    this.kubus.setLabels(labels);
  }

  /** De achtergrond, het raster en de randen volgen het thema (--oa-workspace, --oa-border). */
  private pasThemaToe() {
    this.wereld.background = new THREE.Color(token("--oa-workspace"));
    this.randMateriaal.color.set(token("--oa-border-strong"));
    this.gekozenMateriaal.color.set(token("--oa-accent"));
    this.gekoppeldMateriaal.color.set(token("--oa-accent")).lerp(new THREE.Color(token("--oa-workspace")), 0.3);
    this.doosMateriaal.color.set(token("--oa-accent"));
    this.maatMateriaal.color.set(token("--oa-text-secondary"));
    this.greepMateriaal.color.set(token("--oa-accent"));
    this.tekenRaster();
  }

  /** Het grondraster van de Blueprint, onder het model en zo groot als het model. */
  private tekenRaster() {
    if (this.raster) {
      this.wereld.remove(this.raster);
      this.raster.dispose();
    }
    const doos = this.modelDoos();
    const leeg = doos.isEmpty();
    const maat = leeg ? 20 : Math.max(10, Math.ceil((Math.max(doos.max.x - doos.min.x, doos.max.z - doos.min.z) * 1.6) / 10) * 10);
    this.raster = new THREE.GridHelper(maat, Math.min(maat, 200), token("--oa-border-strong"), token("--oa-border"));
    if (!leeg) this.raster.position.set((doos.min.x + doos.max.x) / 2, doos.min.y - 0.01, (doos.min.z + doos.max.z) / 2);
    this.wereld.add(this.raster);
  }

  /** De grenzen van de modellen in beeld, in de weergave (y omhoog). */
  private modelDoos(): THREE.Box3 {
    const doos = new THREE.Box3();
    this.inhoud.updateMatrixWorld(true);
    for (const m of this.modellen.values()) doos.expandByObject(m.groep);
    return doos;
  }

  /** De modellen in beeld. Een model dat er al staat (dezelfde lezing) blijft staan. */
  zetModellen(lijst: readonly ModelInBeeld[]) {
    if (this.weg) return;
    let anders = false;
    // Een parametrisch model komt bij elke maat opnieuw: het gekozen element blijft gekozen.
    const vorige = this.gekozen?.userData as { modelId: string; element: ModelElement } | undefined;
    for (const [id, m] of this.modellen) {
      if (lijst.some((l) => l.id === id && l.model === m.bron)) continue;
      if (this.gekozen?.userData.modelId === id) this.gekozen = null;
      this.inhoud.remove(m.groep);
      ruimOp(m.groep, false);
      this.modellen.delete(id);
      anders = true;
    }
    const driehoeken = lijst.reduce((n, l) => n + l.model.elementen.reduce((k, e) => k + e.indices.length / 3, 0), 0);
    for (const { id, model } of lijst) {
      if (this.modellen.has(id)) continue;
      const groep = new THREE.Group();
      for (const e of model.elementen) {
        const vorm = new THREE.BufferGeometry();
        vorm.setAttribute("position", new THREE.BufferAttribute(e.posities, 3));
        vorm.setIndex(new THREE.BufferAttribute(e.indices, 1));
        vorm.computeVertexNormals();
        const mesh = new THREE.Mesh(vorm, this.materiaal(e));
        mesh.userData = { modelId: id, element: e, gewoon: mesh.material };
        // Randlijnen op elk element, zoals in de Blueprint.
        if (driehoeken <= MAX_MET_RANDEN) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(vorm, 30), this.randMateriaal));
        groep.add(mesh);
      }
      this.inhoud.add(groep);
      this.modellen.set(id, { bron: model, groep });
      anders = true;
    }
    if (!anders) return;
    if (vorige && !this.gekozen) {
      const weer = this.modellen.get(vorige.modelId)?.groep.children.find((m) => m.userData.element.id === vorige.element.id) as THREE.Mesh | undefined;
      this.gekozen = weer ?? null;
      this.opKies(weer ? { modelId: vorige.modelId, element: weer.userData.element } : null);
    }
    this.kleurAlles();
    this.tekenRaster();
    if (!this.aangeraakt) this.pas();
  }

  private materiaal(e: ModelElement): THREE.MeshStandardMaterial {
    // Een element zonder kleur in het model is daar wit; dat valt weg tegen een lichte achtergrond.
    const wit = e.kleur[0] > 0.97 && e.kleur[1] > 0.97 && e.kleur[2] > 0.97;
    const [r, g, b] = wit ? [0.72, 0.72, 0.7] : e.kleur;
    const sleutel = `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} ${e.opaciteit.toFixed(2)}`;
    let m = this.materialen.get(sleutel);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace),
        roughness: 0.6,
        metalness: 0.1,
        side: THREE.DoubleSide,
        transparent: e.opaciteit < 1,
        opacity: e.opaciteit,
        depthWrite: e.opaciteit >= 1,
        clippingPlanes: this.snij,
      });
      this.materialen.set(sleutel, m);
    }
    return m;
  }

  /** Welke elementen in beeld staan. Een gekozen element dat uit beeld gaat, is niet meer gekozen. */
  zetFilter(filter: ElementFilter) {
    for (const m of this.modellen.values()) {
      for (const mesh of m.groep.children) mesh.visible = filter(mesh.userData.modelId, mesh.userData.element);
    }
    if (this.gekozen && !this.gekozen.visible) this.kies(null);
  }

  /** Het stramien en de peilen; een lege lijst haalt ze weg. */
  zetOrientatie(stramien: readonly ModelAs[], peilen: readonly ModelPeil[]) {
    if (this.weg) return;
    this.orientatie = { stramien, peilen };
    const zichtbaar = [this.stramien.visible, this.peilen.visible];
    for (const g of [this.stramien, this.peilen]) {
      this.inhoud.remove(g);
      ruimOp(g);
    }
    this.stramien = new THREE.Group();
    this.peilen = new THREE.Group();
    [this.stramien.visible, this.peilen.visible] = zichtbaar;
    this.inhoud.add(this.stramien, this.peilen);

    // In de coördinaten van het model: z omhoog.
    const doos = new THREE.Box3();
    for (const m of this.modellen.values()) {
      for (const mesh of m.groep.children) {
        const vorm = (mesh as THREE.Mesh).geometry;
        if (!vorm.boundingBox) vorm.computeBoundingBox();
        doos.union(vorm.boundingBox!);
      }
    }
    if (doos.isEmpty()) doos.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1));
    for (const a of stramien) for (const p of [a.van, a.naar]) doos.expandByPoint(new THREE.Vector3(p[0], p[1], doos.min.z));
    const maat = doos.getSize(new THREE.Vector3()).length() || 1;
    const hoog = maat * 0.035;

    if (stramien.length) {
      // Het stramien ligt op het laagste peil, of onder het model.
      const z = peilen.length ? Math.min(...peilen.map((p) => p.peil)) : doos.min.z;
      const punten: number[] = [];
      for (const a of stramien) {
        punten.push(a.van[0], a.van[1], z, a.naar[0], a.naar[1], z);
        for (const p of [a.van, a.naar]) {
          const bol = etiket(a.naam, true);
          bol.position.set(p[0], p[1], z);
          bol.scale.set(hoog * 1.3 * bol.userData.verhouding, hoog * 1.3, 1);
          this.stramien.add(bol);
        }
      }
      const vorm = new THREE.BufferGeometry();
      vorm.setAttribute("position", new THREE.Float32BufferAttribute(punten, 3));
      const lijnen = new THREE.LineSegments(vorm, new THREE.LineDashedMaterial({ color: token("--oa-text-secondary"), dashSize: maat * 0.012, gapSize: maat * 0.006 }));
      lijnen.computeLineDistances();
      this.stramien.add(lijnen);
    }

    if (peilen.length) {
      // Elk peil als een omtrek om het model en het stramien heen.
      const marge = maat * 0.03;
      const [x0, y0, x1, y1] = [doos.min.x - marge, doos.min.y - marge, doos.max.x + marge, doos.max.y + marge];
      const punten: number[] = [];
      for (const p of peilen) {
        const z = p.peil;
        punten.push(x0, y0, z, x1, y0, z, x1, y0, z, x1, y1, z, x1, y1, z, x0, y1, z, x0, y1, z, x0, y0, z);
        const teken = p.peil > 0 ? "+" : p.peil < 0 ? "−" : "±";
        const naam = etiket(`${p.naam}  ${teken}${Math.abs(p.peil).toFixed(3).replace(".", ",")}`, false);
        naam.center.set(1, 0.5);
        naam.position.set(x0, y0, z);
        naam.scale.set(hoog * naam.userData.verhouding, hoog, 1);
        this.peilen.add(naam);
      }
      const vorm = new THREE.BufferGeometry();
      vorm.setAttribute("position", new THREE.Float32BufferAttribute(punten, 3));
      this.peilen.add(new THREE.LineSegments(vorm, new THREE.LineBasicMaterial({ color: token("--oa-accent"), transparent: true, opacity: 0.7 })));
    }
    if (!this.aangeraakt) this.pas();
  }

  /** De maatlijnen van de parametrische modellen; een klik op een maat meldt hem. */
  zetMaten(maten: readonly MaatInBeeld[]) {
    if (this.weg) return;
    this.inhoud.remove(this.maten);
    // De grepen delen hun vorm; de rest is van deze maten alleen.
    for (const o of this.maten.children) if (!o.userData.greep) ruimOp(o, false);
    this.maten.traverse((o) => {
      const s = o as THREE.Sprite;
      if (!s.isSprite) return;
      s.material.map?.dispose();
      s.material.dispose();
    });
    this.maten = new THREE.Group();
    this.inhoud.add(this.maten);
    if (!maten.length) return;
    const doos = new THREE.Box3();
    for (const m of maten) for (const p of [m.van, m.naar]) doos.expandByPoint(new THREE.Vector3(...p));
    const hoog = Math.max(doos.getSize(new THREE.Vector3()).length() * 0.035, 0.05);
    const punten: number[] = [];
    for (const m of maten) {
      punten.push(...m.van, ...m.naar);
      const naam = etiket(m.tekst.replace("=", " = ").replace(/\s+/g, " "), false, true);
      naam.position.set((m.van[0] + m.naar[0]) / 2, (m.van[1] + m.naar[1]) / 2, (m.van[2] + m.naar[2]) / 2);
      naam.scale.set(hoog * naam.userData.verhouding, hoog, 1);
      naam.userData.maat = m;
      this.maten.add(naam);
      if (m.sleep) {
        for (const kant of [0, 1] as const) {
          const greep = new THREE.Mesh(this.greepVorm, this.greepMateriaal);
          greep.position.set(...(kant ? m.naar : m.van));
          greep.scale.setScalar(hoog * 0.24);
          greep.renderOrder = 11;
          greep.userData.greep = { maat: m, kant };
          this.maten.add(greep);
        }
      }
    }
    this.houdVast(maten);
    const vorm = new THREE.BufferGeometry();
    vorm.setAttribute("position", new THREE.Float32BufferAttribute(punten, 3));
    const lijnen = new THREE.LineSegments(vorm, this.maatMateriaal);
    lijnen.renderOrder = 9;
    this.maten.add(lijnen);
  }

  zetZichtbaar(stramien: boolean, peilen: boolean) {
    this.stramien.visible = stramien;
    this.peilen.visible = peilen;
  }

  /** Het hele model in beeld, in het startaanzicht; dat is daarna ook het aanzicht van de huisknop. */
  pas() {
    this.aangeraakt = false;
    const doos = this.modelDoos();
    for (const g of [this.stramien, this.peilen]) if (g.visible) doos.expandByObject(g);
    if (doos.isEmpty()) return;
    const bol = doos.getBoundingSphere(new THREE.Sphere());
    const halveHoek = THREE.MathUtils.degToRad(this.camera.fov / 2);
    // De namen van de peilen steken buiten de omtrek uit.
    const ruimte = this.peilen.visible && this.peilen.children.length ? 1.25 : 1.05;
    const afstand = (bol.radius / Math.sin(Math.min(halveHoek, Math.atan(Math.tan(halveHoek) * this.camera.aspect)))) * ruimte;
    this.controls.target.copy(bol.center);
    this.camera.position.copy(bol.center).addScaledVector(START, afstand);
    this.camera.near = Math.max(afstand / 500, 0.01);
    this.camera.far = afstand * 50;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.kubus.setHome();
  }

  // ── Een maat slepen ─────────────────────────────────────────────────────────

  private straalVan(e: PointerEvent, camera: THREE.Camera = this.camera) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.straal.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  }

  private greepOnder(e: PointerEvent): { maat: MaatInBeeld; kant: 0 | 1 } | null {
    this.straalVan(e);
    return this.straal.intersectObjects(this.maten.children.filter((o) => o.userData.greep), false)[0]?.object.userData.greep ?? null;
  }

  /** Waar de muis langs de lijn van de maat zit: het punt van de lijn dat het dichtst bij de straal ligt. */
  private opLijn(e: PointerEvent, lijn: THREE.Ray, camera: THREE.Camera): number | null {
    this.straalVan(e, camera);
    const { origin: o, direction: d } = this.straal.ray;
    const w = lijn.origin.clone().sub(o);
    const b = lijn.direction.dot(d);
    const noemer = 1 - b * b;
    // Recht in de kijkrichting is er langs de lijn niets te slepen.
    return noemer < 1e-3 ? null : (b * d.dot(w) - lijn.direction.dot(w)) / noemer;
  }

  private readonly pakVast = (e: PointerEvent) => {
    if (e.button !== 0 || !this.opSleep || e.target !== this.renderer.domElement) return;
    const greep = this.greepOnder(e);
    if (!greep) return;
    const { maat, kant } = greep;
    const einde = naarBeeld(kant ? maat.naar : maat.van);
    const vast = naarBeeld(kant ? maat.van : maat.naar);
    const lijn = new THREE.Ray(vast, einde.clone().sub(vast).normalize());
    // De camera van het begin: het beeld kan onder het slepen meeschuiven (houdVast).
    const camera = this.camera.clone();
    const begin = this.opLijn(e, lijn, camera);
    if (begin === null) return;
    e.stopPropagation();
    e.preventDefault();
    this.druk = null;
    this.aangeraakt = true;
    this.sleep = { maat, kant, lijn, begin, lengte: einde.distanceTo(vast), vast: vast.clone(), camera, bewogen: false, x: e.clientX, y: e.clientY };
    this.renderer.domElement.style.cursor = "grabbing";
    window.addEventListener("pointermove", this.sleepVerder);
    window.addEventListener("pointerup", this.sleepLos);
    window.addEventListener("pointercancel", this.sleepLos);
  };

  private meldSleep(e: PointerEvent, klaar: boolean) {
    const s = this.sleep!;
    const nu = this.opLijn(e, s.lijn, s.camera);
    this.opSleep!({ maat: s.maat, lengte: s.lengte + (nu === null ? 0 : nu - s.begin), fijn: e.shiftKey, klaar });
  }

  private readonly sleepVerder = (e: PointerEvent) => {
    const s = this.sleep;
    if (!s || (!s.bewogen && Math.hypot(e.clientX - s.x, e.clientY - s.y) <= 4)) return;
    s.bewogen = true;
    this.meldSleep(e, false);
  };

  private readonly sleepLos = (e: PointerEvent) => {
    const s = this.sleep;
    window.removeEventListener("pointermove", this.sleepVerder);
    window.removeEventListener("pointerup", this.sleepLos);
    window.removeEventListener("pointercancel", this.sleepLos);
    this.renderer.domElement.style.cursor = "";
    if (!s) return;
    if (s.bewogen) this.meldSleep(e, true);
    else this.opMaat?.(s.maat);
    this.sleep = null;
  };

  /**
   * Onder het slepen blijft het andere einde van de maat op zijn plek in beeld: het model zelf
   * groeit vanuit zijn oorsprong, dus anders loopt de greep weg van de muis.
   */
  private houdVast(maten: readonly MaatInBeeld[]) {
    const s = this.sleep;
    const m = s && maten.find((x) => x.modelId === s.maat.modelId && x.invoer === s.maat.invoer);
    if (!s || !m) return;
    const nu = naarBeeld(s.kant ? m.van : m.naar);
    const weg = nu.clone().sub(s.vast);
    s.vast.copy(nu);
    this.camera.position.add(weg);
    this.controls.target.add(weg);
  }

  private readonly wijs = (e: PointerEvent) => {
    if (this.sleep || e.buttons) return;
    this.renderer.domElement.style.cursor = this.greepOnder(e) ? "grab" : "";
  };

  // ── Selecteren ──────────────────────────────────────────────────────────────

  /** Een klik zonder slepen kiest het element onder de muis; een klik ernaast kiest niets. */
  private readonly laatLos = (e: PointerEvent) => {
    const druk = this.druk;
    this.druk = null;
    if (!druk || Math.hypot(e.clientX - druk.x, e.clientY - druk.y) > 4) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.straal.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    // Een maat staat voor het model: die gaat voor.
    const maat = this.straal.intersectObjects(this.maten.children.filter((o) => o.userData.maat), false)[0];
    if (maat && this.opMaat) {
      this.opMaat(maat.object.userData.maat as MaatInBeeld);
      return;
    }
    const meshes: THREE.Object3D[] = [];
    for (const m of this.modellen.values()) for (const mesh of m.groep.children) if (mesh.visible) meshes.push(mesh);
    // Wat de doos heeft afgesneden, is niet aan te klikken.
    const geraakt = this.straal.intersectObjects(meshes, false).filter((r) => this.snij.every((v) => v.distanceToPoint(r.point) >= 0));
    // Door een doorzichtig element heen (dakbeschot, glas) kies je wat erachter zit.
    const raak = geraakt.find((r) => (r.object.userData.element as ModelElement).opaciteit >= 1) ?? geraakt[0];
    this.kies((raak?.object as THREE.Mesh | undefined) ?? null);
  };

  private kies(mesh: THREE.Mesh | null) {
    if (mesh === this.gekozen) return;
    const vorige = this.gekozen;
    this.gekozen = mesh;
    if (vorige) this.kleur(vorige);
    if (mesh) this.kleur(mesh);
    this.opKies(mesh ? { modelId: mesh.userData.modelId, element: mesh.userData.element } : null);
  }

  /** Een element kiezen vanuit de lijst ernaast. */
  kiesElement(modelId: string, elementId: string) {
    const mesh = this.modellen.get(modelId)?.groep.children.find((m) => m.userData.element.id === elementId);
    if (mesh?.visible) this.kies(mesh as THREE.Mesh);
  }

  /** De kleur van een element: gekozen, gekoppeld aan een rekenblad, of die uit het model. */
  private kleur(mesh: THREE.Mesh) {
    mesh.material = mesh === this.gekozen ? this.gekozenMateriaal
      : this.gekoppeld.has(mesh.userData.element.id) ? this.gekoppeldMateriaal
      : mesh.userData.gewoon;
  }

  private kleurAlles() {
    for (const m of this.modellen.values()) for (const mesh of m.groep.children) this.kleur(mesh as THREE.Mesh);
  }

  /** De elementen waar een rekenblad over gaat (GlobalId of IFCX-pad); ze krijgen een eigen kleur. */
  zetGekoppeld(ids: ReadonlySet<string>) {
    this.gekoppeld = ids;
    this.kleurAlles();
  }

  // ── De doorsnededoos en de camerastand ──────────────────────────────────────

  /**
   * De doorsnededoos, in de coördinaten van het model: als draadmodel in beeld, en met
   * `snijden` is alleen wat erbinnen valt nog te zien. Zonder doos is alles te zien.
   */
  zetDoos(doos: Doos | null, snijden: boolean) {
    if (this.weg) return;
    if (this.doosLijnen) {
      this.inhoud.remove(this.doosLijnen);
      this.doosLijnen.geometry.dispose();
      this.doosLijnen = null;
    }
    if (doos) {
      const maat = doos.max.map((v, i) => v - doos.min[i]);
      const blok = new THREE.BoxGeometry(maat[0], maat[1], maat[2]);
      this.doosLijnen = new THREE.LineSegments(new THREE.EdgesGeometry(blok), this.doosMateriaal);
      blok.dispose();
      this.doosLijnen.position.set((doos.min[0] + doos.max[0]) / 2, (doos.min[1] + doos.max[1]) / 2, (doos.min[2] + doos.max[2]) / 2);
      this.doosLijnen.renderOrder = 5;
      this.inhoud.add(this.doosLijnen);
    }
    this.snij = doos && snijden ? doosVlakken(doos).map(([nx, ny, nz, c]) => new THREE.Plane(naarBeeld([nx, ny, nz]), c)) : [];
    for (const m of [...this.materialen.values(), this.randMateriaal, this.gekozenMateriaal, this.gekoppeldMateriaal]) {
      m.clippingPlanes = this.snij;
      m.needsUpdate = true;
    }
  }

  /** Waar de camera nu staat en waar hij naar kijkt, in de coördinaten van het model. */
  stand(): CameraStand {
    return { positie: naarModel(this.camera.position), doel: naarModel(this.controls.target) };
  }

  /** De camera in een bewaarde stand zetten. */
  zetStand(stand: CameraStand) {
    if (this.weg) return;
    this.aangeraakt = true;
    this.controls.target.copy(naarBeeld(stand.doel));
    this.camera.position.copy(naarBeeld(stand.positie));
    const afstand = this.camera.position.distanceTo(this.controls.target);
    this.camera.near = Math.max(afstand / 500, 0.01);
    this.camera.far = Math.max(afstand * 50, this.camera.far);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  /**
   * De camera zo zetten dat een doos helemaal in beeld is, gezien vanuit `richting` (van
   * het doel naar de camera, in de coördinaten van het model): recht van boven voor een
   * plattegrond, recht van opzij voor een aanzicht.
   */
  kijkVanuit(richting: Punt3, kader: Doos) {
    const min = naarBeeld(kader.min);
    const max = naarBeeld(kader.max);
    const bol = new THREE.Box3().setFromPoints([min, max]).getBoundingSphere(new THREE.Sphere());
    const halveHoek = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const afstand = (Math.max(bol.radius, 0.01) / Math.sin(Math.min(halveHoek, Math.atan(Math.tan(halveHoek) * this.camera.aspect)))) * 1.05;
    const positie = bol.center.clone().addScaledVector(naarBeeld(richting).normalize(), afstand);
    this.zetStand({ positie: [positie.x, -positie.z, positie.y], doel: [bol.center.x, -bol.center.z, bol.center.y] });
  }

  /** De selectie opheffen, bijvoorbeeld met Escape. */
  kiesNiets() {
    this.kies(null);
  }

  private maat() {
    if (this.weg) return;
    const b = Math.max(1, this.vak.clientWidth);
    const h = Math.max(1, this.vak.clientHeight);
    this.camera.aspect = b / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(b, h);
    if (!this.aangeraakt) this.pas();
  }

  private zetMatenWeg() {
    ruimOp(this.maten);
    this.maatMateriaal.dispose();
    this.greepMateriaal.dispose();
    this.greepVorm.dispose();
  }

  dispose() {
    this.weg = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener("pointermove", this.sleepVerder);
    window.removeEventListener("pointerup", this.sleepLos);
    window.removeEventListener("pointercancel", this.sleepLos);
    this.vak.removeEventListener("pointerdown", this.pakVast, true);
    this.ro.disconnect();
    this.thema.disconnect();
    this.controls.dispose();
    this.kubus.dispose();
    for (const m of this.modellen.values()) ruimOp(m.groep, false);
    ruimOp(this.stramien);
    ruimOp(this.peilen);
    for (const m of this.materialen.values()) m.dispose();
    this.randMateriaal.dispose();
    this.gekozenMateriaal.dispose();
    this.gekoppeldMateriaal.dispose();
    this.zetMatenWeg();
    this.doosLijnen?.geometry.dispose();
    this.doosMateriaal.dispose();
    this.raster?.dispose();
    this.modellen.clear();
    this.materialen.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
