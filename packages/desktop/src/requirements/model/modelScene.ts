/**
 * De 3D-weergave van model en bouwplaats (three.js, z omhoog, meter).
 *
 * Toont het IFC-model, de bouwplaatsobjecten, de draaicirkel en het valgebied van elke
 * kraan, de contour van het bouwwerk en de bouwveiligheidszone. Met een programma van
 * eisen erbij krijgen de ruimten de kleur van hun oordeel en wordt de rest van het model
 * doorzichtig. Klikken kiest een object, een ruimte of een punt op het maaiveld; slepen
 * van een gekozen object verplaatst het.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Analyse, BouwplaatsObject } from "../typen";
import type { IfcMesh } from "./ifcLezen";
import { eigenschap, soortVan } from "../../store/modelIfcx";

export interface KijkerHandelingen {
  /** Een klik op een object (id) of op het maaiveld (punt). */
  klik: (id: string | null, punt: [number, number] | null, element: string | null) => void;
  /** Een object is versleept naar een nieuwe plek; `klaar` bij loslaten. */
  versleept: (id: string, x: number, y: number, klaar: boolean) => void;
}

const LUCHT = 0xeef2f5;

function kleur(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

function ring(r: number, z: number, kleurHex: string, dik = 0.08, dekking = 0.9): THREE.Mesh {
  const geo = new THREE.RingGeometry(Math.max(0, r - dik / 2), r + dik / 2, Math.max(32, Math.round(r * 4)));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: kleur(kleurHex), transparent: true, opacity: dekking, side: THREE.DoubleSide, depthWrite: false }));
  m.position.z = z;
  return m;
}

function schijf(r: number, z: number, kleurHex: string, dekking: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, Math.max(32, Math.round(r * 4))),
    new THREE.MeshBasicMaterial({ color: kleur(kleurHex), transparent: true, opacity: dekking, side: THREE.DoubleSide, depthWrite: false }),
  );
  m.position.z = z;
  return m;
}

function lijn(punten: [number, number][], z: number, kleurHex: string, gesloten: boolean): THREE.Line {
  const p = punten.map(([x, y]) => new THREE.Vector3(x, y, z));
  if (gesloten && p.length > 2) p.push(p[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: kleur(kleurHex) }));
}

function vlakPolygoon(punten: [number, number][], z: number, kleurHex: string, dekking: number, gat?: [number, number][]): THREE.Mesh {
  const vorm = new THREE.Shape(punten.map(([x, y]) => new THREE.Vector2(x, y)));
  if (gat && gat.length > 2) vorm.holes.push(new THREE.Path(gat.map(([x, y]) => new THREE.Vector2(x, y))));
  const m = new THREE.Mesh(
    new THREE.ShapeGeometry(vorm),
    new THREE.MeshBasicMaterial({ color: kleur(kleurHex), transparent: true, opacity: dekking, side: THREE.DoubleSide, depthWrite: false }),
  );
  m.position.z = z;
  return m;
}

function doos(l: number, b: number, h: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.05, l), Math.max(0.05, b), Math.max(0.02, h)), mat);
  m.position.z = h / 2;
  return m;
}

/** Een eenvoudige maar herkenbare vorm per soort, in lokale coördinaten (z omhoog). */
export function objectVorm(o: BouwplaatsObject): THREE.Group {
  const soort = soortVan(o.soort);
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: kleur(soort?.kleur ?? "#999999") });
  const e = (n: string) => eigenschap(o, n);
  const vorm = soort?.vorm ?? "punt";
  if (vorm === "kraan") {
    const h = Math.max(2, e("hoogte_m"));
    const giek = Math.max(1, e("giek_m"));
    const contra = Math.max(0, e("contragiek_m"));
    if (o.soort === "kraanschip") {
      const romp = doos(e("lengte_m") || 30, e("breedte_m") || 8, 1.6, new THREE.MeshLambertMaterial({ color: 0x37474f }));
      romp.position.z = 0;
      g.add(romp);
    } else {
      g.add(doos(5, 5, 0.6, new THREE.MeshLambertMaterial({ color: 0x8d8d8d })));
    }
    const mast = doos(1.6, 1.6, h + 2, mat);
    g.add(mast);
    const arm = doos(giek + contra, 1.0, 1.0, mat);
    arm.position.set((giek - contra) / 2, 0, h + 2.5);
    g.add(arm);
    const tegen = doos(Math.min(4, contra), 2, 1.6, new THREE.MeshLambertMaterial({ color: 0x616161 }));
    tegen.position.set(-contra + Math.min(4, contra) / 2, 0, h + 2.2);
    if (contra > 0) g.add(tegen);
    const kabel = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(giek * 0.8, 0, h + 2), new THREE.Vector3(giek * 0.8, 0, Math.max(1, h * 0.3))]),
      new THREE.LineBasicMaterial({ color: 0x333333 }),
    );
    g.add(kabel);
  } else if (vorm === "blok") {
    const lagen = Math.max(1, Math.round(e("lagen") || 1));
    const hoogte = Math.max(0.1, e("hoogte_m")) * lagen;
    g.add(doos(e("lengte_m"), e("breedte_m"), hoogte, mat));
  } else if (vorm === "cilinder") {
    const r = Math.max(0.1, e("diameter_m") / 2);
    const h = Math.max(0.1, e("hoogte_m"));
    if (o.soort === "boom") {
      const stam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, h * 0.45, 10), new THREE.MeshLambertMaterial({ color: 0x6d4c41 }));
      stam.rotation.x = Math.PI / 2;
      stam.position.z = h * 0.225;
      const kroon = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshLambertMaterial({ color: 0x66bb6a, transparent: true, opacity: 0.85 }));
      kroon.scale.z = (h * 0.6) / (2 * r);
      kroon.position.z = h * 0.7;
      g.add(stam, kroon, ring(r + 1, 0.04, "#2e7d32", 0.12, 0.8));
    } else {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat);
      c.rotation.x = Math.PI / 2;
      c.position.z = h / 2;
      g.add(c);
    }
  } else if (vorm === "vlak") {
    const v = doos(e("lengte_m"), e("breedte_m"), 0.06, new THREE.MeshLambertMaterial({ color: kleur(soort?.kleur ?? "#aaaaaa"), transparent: true, opacity: 0.7 }));
    g.add(v);
  } else if (vorm === "punt") {
    const paal = doos(0.15, 0.15, 2.2, new THREE.MeshLambertMaterial({ color: 0x555555 }));
    const bord = doos(1.2, 0.1, 0.8, mat);
    bord.position.z = 2.2;
    g.add(paal, bord);
  }
  return g;
}

/** Een lijnobject (hekwerk, route, zone) in wereldcoördinaten. */
function lijnObject(o: BouwplaatsObject): THREE.Group {
  const g = new THREE.Group();
  const soort = soortVan(o.soort);
  if (o.punten.length < 2) return g;
  const gesloten = o.soort === "hekwerk" || o.soort === "bouwveiligheidszone";
  if (o.soort === "hekwerk") {
    const h = Math.max(0.5, eigenschap(o, "hoogte_m"));
    const mat = new THREE.MeshLambertMaterial({ color: kleur(soort?.kleur ?? "#2e7d32"), transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const p = gesloten && o.punten.length > 2 ? [...o.punten, o.punten[0]] : o.punten;
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]];
      const lengte = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (lengte < 1e-3) continue;
      const vak = new THREE.Mesh(new THREE.PlaneGeometry(lengte, h), mat);
      vak.rotation.x = Math.PI / 2;
      const houder = new THREE.Group();
      houder.add(vak);
      vak.position.z = h / 2;
      houder.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
      houder.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
      g.add(houder);
    }
    g.add(lijn(o.punten, h, "#1b5e20", gesloten));
  } else if (o.soort === "route") {
    g.add(lijn(o.punten, 0.08, soort?.kleur ?? "#e53935", false));
    for (let i = 0; i < o.punten.length - 1; i++) {
      const [a, b] = [o.punten[i], o.punten[i + 1]];
      const pijl = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2, 8), new THREE.MeshBasicMaterial({ color: kleur(soort?.kleur ?? "#e53935") }));
      pijl.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.3);
      pijl.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
      g.add(pijl);
    }
  } else {
    if (o.punten.length > 2) g.add(vlakPolygoon(o.punten, 0.03, soort?.kleur ?? "#ff7043", 0.25));
    g.add(lijn(o.punten, 0.05, soort?.kleur ?? "#ff7043", gesloten));
  }
  return g;
}

export class ModelKijker {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  private readonly controls: OrbitControls;
  private readonly ifcGroep = new THREE.Group();
  private readonly bouwplaatsGroep = new THREE.Group();
  private readonly zoneGroep = new THREE.Group();
  private readonly ruimteGroep = new THREE.Group();
  private doorzichtig = false;
  private readonly raycaster = new THREE.Raycaster();
  private readonly maaiveld = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly observer: ResizeObserver;
  private objecten = new Map<string, THREE.Object3D>();
  private gekozen: string | null = null;
  private slepen: { id: string; begin: THREE.Vector3; x: number; y: number } | null = null;
  private neer: { x: number; y: number } | null = null;
  private gepland = 0;
  private weg = false;

  constructor(private readonly host: HTMLElement, private readonly h: KijkerHandelingen) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(LUCHT, 1);
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = "bpl-canvas";
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(-60, -80, 60);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener("change", this.teken);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.62 * Math.PI));
    const zon = new THREE.DirectionalLight(0xffffff, 0.4 * Math.PI);
    zon.position.set(-0.4, -0.6, 1);
    this.scene.add(zon);
    const raster = new THREE.GridHelper(400, 80, 0xc5ccd3, 0xdde2e6);
    raster.rotation.x = Math.PI / 2;
    this.scene.add(raster, this.ifcGroep, this.ruimteGroep, this.zoneGroep, this.bouwplaatsGroep);
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.drukNeer);
    el.addEventListener("pointermove", this.beweeg);
    el.addEventListener("pointerup", this.laatLos);
    this.observer = new ResizeObserver(this.opGrootte);
    this.observer.observe(host);
    this.opGrootte();
  }

  zetIfc(meshes: IfcMesh[]) {
    this.leeg(this.ifcGroep);
    const materialen = new Map<string, THREE.Material>();
    for (const m of meshes) {
      const [r, g, b, a] = m.kleur;
      const sleutel = `${r.toFixed(2)}${g.toFixed(2)}${b.toFixed(2)}${a.toFixed(2)}`;
      let mat = materialen.get(sleutel);
      if (!mat) {
        mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(r, g, b), transparent: a < 0.99, opacity: a, side: THREE.DoubleSide });
        materialen.set(sleutel, mat);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.posities, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(m.normalen, 3));
      geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.globalId = m.globalId;
      this.ifcGroep.add(mesh);
    }
    // Nieuwe materialen: de doorzichtigheid opnieuw toepassen.
    const was = this.doorzichtig;
    this.doorzichtig = false;
    if (was) this.zetDoorzichtig(true);
    this.teken();
  }

  /**
   * De ruimten met een kleur (GlobalId → kleur); ruimten zonder kleur blijven weg. Met
   * gekleurde ruimten wordt de rest van het model doorzichtig.
   */
  zetRuimten(meshes: IfcMesh[], kleuren: Map<string, string>, gekozen: string | null) {
    this.leeg(this.ruimteGroep);
    const materialen = new Map<string, THREE.Material>();
    for (const m of meshes) {
      const k = kleuren.get(m.globalId);
      if (!k) continue;
      const isGekozen = m.globalId === gekozen;
      const sleutel = `${k}${isGekozen ? "*" : ""}`;
      let mat = materialen.get(sleutel);
      if (!mat) {
        mat = new THREE.MeshLambertMaterial({
          color: new THREE.Color(k),
          emissive: isGekozen ? new THREE.Color(k).multiplyScalar(0.4) : new THREE.Color(0x000000),
          transparent: true,
          opacity: isGekozen ? 0.85 : 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        materialen.set(sleutel, mat);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.posities, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(m.normalen, 3));
      geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.globalId = m.globalId;
      mesh.renderOrder = 2;
      this.ruimteGroep.add(mesh);
      if (isGekozen) {
        const rand = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x0d47a1 }));
        rand.renderOrder = 3;
        this.ruimteGroep.add(rand);
      }
    }
    this.zetDoorzichtig(this.ruimteGroep.children.length > 0);
    this.teken();
  }

  /** Het model doorzichtig, zodat de gekleurde ruimten erin te zien zijn; uit zet alles terug. */
  private zetDoorzichtig(aan: boolean) {
    if (aan === this.doorzichtig) return;
    this.doorzichtig = aan;
    const gezien = new Set<THREE.Material>();
    this.ifcGroep.traverse((x) => {
      const m = (x as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m) || gezien.has(m)) return;
      gezien.add(m);
      const oud = (m.userData.oud ??= { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite }) as { opacity: number; transparent: boolean; depthWrite: boolean };
      if (aan) {
        m.transparent = true;
        m.opacity = Math.min(oud.opacity, 0.12);
        m.depthWrite = false;
      } else {
        m.transparent = oud.transparent;
        m.opacity = oud.opacity;
        m.depthWrite = oud.depthWrite;
      }
      m.needsUpdate = true;
    });
  }

  zetBouwplaats(objecten: BouwplaatsObject[], analyse: Analyse | null, gekozen: string | null) {
    this.leeg(this.bouwplaatsGroep);
    this.leeg(this.zoneGroep);
    this.objecten.clear();
    this.gekozen = gekozen;
    for (const o of objecten) {
      const soort = soortVan(o.soort);
      const obj = soort?.vorm === "lijn" ? lijnObject(o) : objectVorm(o);
      if (soort?.vorm !== "lijn") {
        obj.position.set(o.x, o.y, o.z);
        obj.rotation.z = (o.rotatie * Math.PI) / 180;
      }
      obj.userData.objectId = o.id;
      obj.traverse((c) => (c.userData.objectId = o.id));
      if (o.id === gekozen) obj.add(this.markering(o));
      this.bouwplaatsGroep.add(obj);
      this.objecten.set(o.id, obj);
    }
    if (analyse) {
      if (analyse.contour.length > 2) this.zoneGroep.add(lijn(analyse.contour, 0.06, "#455a64", true));
      if (analyse.bvzContour.length > 2) {
        this.zoneGroep.add(vlakPolygoon(analyse.bvzContour, 0.02, "#ff7043", 0.22, analyse.contour.length > 2 ? analyse.contour : undefined));
        this.zoneGroep.add(lijn(analyse.bvzContour, 0.07, "#e64a19", true));
      }
      for (const k of analyse.kranen) {
        const o = objecten.find((x) => x.id === k.id);
        if (!o) continue;
        const groep = new THREE.Group();
        groep.position.set(o.x, o.y, 0);
        groep.add(ring(k.straalM, 0.08, "#f9a825", 0.25, 0.95));
        groep.add(ring(k.straalM, k.hijshoogteM + 2.5, "#f9a825", 0.12, 0.6));
        if (k.omhullendeM) {
          groep.add(schijf(k.omhullendeM, 0.01, "#e53935", 0.06));
          groep.add(ring(k.omhullendeM, 0.05, "#e53935", 0.15, 0.7));
        }
        groep.traverse((c) => (c.userData.objectId = o.id));
        this.zoneGroep.add(groep);
      }
    }
    this.teken();
  }

  private markering(o: BouwplaatsObject): THREE.Object3D {
    const soort = soortVan(o.soort);
    const r = soort?.vorm === "kraan" ? 4 : Math.max(1.5, Math.hypot(eigenschap(o, "lengte_m"), eigenschap(o, "breedte_m")) / 2 + 0.5);
    const m = ring(r, 0.1, "#1565c0", 0.3, 1);
    return m;
  }

  /** Passend in beeld; `boven` kijkt recht van boven. */
  pasIn(boven = false) {
    const grenzen = new THREE.Box3();
    for (const g of [this.ifcGroep, this.bouwplaatsGroep, this.zoneGroep]) grenzen.expandByObject(g);
    if (grenzen.isEmpty()) grenzen.set(new THREE.Vector3(-20, -20, 0), new THREE.Vector3(20, 20, 10));
    const midden = grenzen.getCenter(new THREE.Vector3());
    const maat = grenzen.getSize(new THREE.Vector3()).length();
    const afstand = maat / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) + 5;
    const richting = boven ? new THREE.Vector3(0, -0.001, 1).normalize() : new THREE.Vector3(-0.55, -0.7, 0.45).normalize();
    this.camera.position.copy(midden.clone().add(richting.multiplyScalar(afstand)));
    this.controls.target.copy(midden);
    this.controls.update();
    this.teken();
  }

  /** Het punt op het maaiveld in het midden van het beeld. */
  middenOpMaaiveld(): [number, number] {
    return [this.controls.target.x, this.controls.target.y];
  }

  ruimOp() {
    this.weg = true;
    this.observer.disconnect();
    this.controls.dispose();
    this.leeg(this.ifcGroep);
    this.leeg(this.ruimteGroep);
    this.leeg(this.bouwplaatsGroep);
    this.leeg(this.zoneGroep);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private leeg(g: THREE.Group) {
    for (const c of [...g.children]) {
      c.traverse((x) => {
        const m = x as THREE.Mesh;
        m.geometry?.dispose?.();
      });
      g.remove(c);
    }
  }

  private readonly teken = () => {
    if (this.weg || this.gepland) return;
    this.gepland = requestAnimationFrame(() => {
      this.gepland = 0;
      if (!this.weg) this.renderer.render(this.scene, this.camera);
    });
  };

  private readonly opGrootte = () => {
    const b = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(b, h, false);
    this.camera.aspect = b / h;
    this.camera.updateProjectionMatrix();
    this.teken();
  };

  private straal(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(p, this.camera);
  }

  private opMaaiveld(): THREE.Vector3 | null {
    const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.maaiveld, p);
  }

  private readonly drukNeer = (e: PointerEvent) => {
    this.neer = { x: e.clientX, y: e.clientY };
    if (!this.gekozen || e.button !== 0) return;
    this.straal(e);
    const raak = this.raycaster.intersectObjects(this.bouwplaatsGroep.children, true).find((r) => r.object.userData.objectId === this.gekozen);
    const grond = this.opMaaiveld();
    if (raak && grond) {
      const obj = this.objecten.get(this.gekozen);
      this.slepen = { id: this.gekozen, begin: grond, x: obj?.position.x ?? 0, y: obj?.position.y ?? 0 };
      this.controls.enabled = false;
    }
  };

  private readonly beweeg = (e: PointerEvent) => {
    if (!this.slepen) return;
    this.straal(e);
    const grond = this.opMaaiveld();
    if (!grond) return;
    const x = this.slepen.x + grond.x - this.slepen.begin.x;
    const y = this.slepen.y + grond.y - this.slepen.begin.y;
    this.h.versleept(this.slepen.id, Math.round(x * 10) / 10, Math.round(y * 10) / 10, false);
  };

  private readonly laatLos = (e: PointerEvent) => {
    const was = this.slepen;
    this.slepen = null;
    this.controls.enabled = true;
    const bewogen = this.neer ? Math.hypot(e.clientX - this.neer.x, e.clientY - this.neer.y) > 4 : true;
    this.neer = null;
    if (was) {
      this.straal(e);
      const grond = this.opMaaiveld();
      if (grond && bewogen) {
        this.h.versleept(was.id, Math.round((was.x + grond.x - was.begin.x) * 10) / 10, Math.round((was.y + grond.y - was.begin.y) * 10) / 10, true);
        return;
      }
    }
    if (bewogen || e.button !== 0) return;
    this.straal(e);
    const raak = this.raycaster.intersectObjects([...this.bouwplaatsGroep.children], true)[0];
    // Een gekleurde ruimte gaat voor de doorzichtige bouwdelen ervoor.
    const ruimte = this.raycaster.intersectObjects(this.ruimteGroep.children, false).find((r) => r.object.userData.globalId);
    const element = ruimte ?? this.raycaster.intersectObjects(this.ifcGroep.children, false)[0];
    const grond = this.opMaaiveld();
    const id = (raak?.object.userData.objectId as string | undefined) ?? null;
    const gid = !id && element ? (element.object.userData.globalId as string) : null;
    this.h.klik(id, grond ? [Math.round(grond.x * 10) / 10, Math.round(grond.y * 10) / 10] : null, gid);
  };
}
