import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Card } from '../engine/cards';
import { sfx } from '../fx/sound';
import { gsap, reducedMotion } from '../lib/motion';
import {
  backTexture,
  chipSideTexture,
  chipTopTexture,
  faceTexture,
  feltTexture,
  grainTexture,
  pagesTexture,
  printTexture,
  setAnisotropy,
  type PrintSpec,
} from './textures';

/*
  The blackjack table as a real 3D scene. The game still thinks in the stage
  units the flat table used (640 x 660, x to the right, y towards the player);
  here one world unit is 100 of those, the cloth is the XZ plane and +Y is up.
*/

export const STAGE_W = 640;
export const STAGE_H = 660;
const U = 0.01;
const wx = (x: number) => (x - STAGE_W / 2) * U;
const wz = (y: number) => (y - STAGE_H / 2) * U;

export interface CardSpec {
  id: number;
  card: Card;
  faceUp: boolean;
  x: number;
  y: number;
  /** Order in its pile, so overlapping cards never fight for depth. */
  z: number;
  rot: number;
  /** Width in stage units. */
  w: number;
  delay: number;
  dim: boolean;
}

export type Fate = 'stay' | 'dealer' | 'player';

export interface StackSpec {
  key: string;
  chips: number[];
  x: number;
  y: number;
  size: number;
  from: 'player' | 'dealer';
  delay: number;
  fate: Fate;
}

export interface SceneSpec {
  cards: CardSpec[];
  stacks: StackSpec[];
  /** Height of the discard pile in stage units. */
  trayHeight: number;
  shuffling: boolean;
  speed: number;
  print: PrintSpec;
}

export interface Place {
  x: number;
  y: number;
}

const SHOE = { x: 562, y: 92 };
const TRAY = { x: 78, y: 92 };
const RACK = { x: 320, y: 36 };

const CARD_W = 1;
const CARD_H = 1.4;
const CARD_REST = 0.004;
const CARD_STEP = 0.005;
const CHIP_T = 0.042;

/**
  The table modelled in Blender (tools/blender/models.py): rail, chip rack, shoe
  and tray. The simple shapes drawn here stand in until it loads. The cloth stays
  in code (it carries the printed layout) and gets the occlusion Blender baked
  onto it, mapped over the area below.
*/
const MODEL_URL = `${import.meta.env.BASE_URL}models/table.glb`;
const CLOTH_AO_URL = `${import.meta.env.BASE_URL}models/cloth-ao.webp`;
const CLOTH_AO = { x0: -4.4, x1: 4.4, z0: -5, z1: 3.4 };
// The shoe's card well, as modelled: the floor slopes down to the mouth.
const SHOE_SLOPE = 0.225;
const shoeFloor = (z: number) => 0.6 - SHOE_SLOPE * (z + 0.68) - 0.06;

// ---------- Geometry ----------

function cardShape(): THREE.Shape {
  const w = CARD_W / 2;
  const h = CARD_H / 2;
  const r = 0.062;
  const s = new THREE.Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

function cardGeometry(): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(cardShape(), 5);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / CARD_W + 0.5, pos.getY(i) / CARD_H + 0.5);
  // Lie flat, the top of the card towards the dealer.
  g.rotateX(-Math.PI / 2);
  return g;
}

/** The U of the table: straight sides running away from the player, a half ellipse in front. */
function tableOutline(rx: number, rz: number, cz: number, far: number, segments = 96): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [new THREE.Vector2(-rx, far)];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    pts.push(new THREE.Vector2(-rx * Math.cos(Math.PI * t), cz + rz * Math.sin(Math.PI * t)));
  }
  pts.push(new THREE.Vector2(rx, far));
  return pts;
}

// The padded rail of the flat table, in world units: centre, radii.
const RAIL = { cz: wz(300), rx: 4.32, rz: 3.62 };

interface CardObj {
  spec: CardSpec;
  group: THREE.Group;
  body: THREE.Group;
  front: THREE.Mesh;
  frontMat: THREE.MeshStandardMaterial;
  swept: boolean;
}

interface StackObj {
  spec: StackSpec;
  group: THREE.Group;
  chips: THREE.Mesh[];
  gone: boolean;
}

export class TableWorld {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  onFrame: (() => void) | null = null;

  private cards = new Map<number, CardObj>();
  private stacks = new Map<string, StackObj>();
  private disposables: { dispose(): void }[] = [];
  private cardGeo = cardGeometry();
  private backMat: THREE.MeshStandardMaterial;
  private chipGeo = new THREE.CylinderGeometry(0.5, 0.5, CHIP_T, 48);
  private chipMats = new Map<number, THREE.Material[]>();
  private print: THREE.Mesh;
  private printKey = '';
  private tray: THREE.Mesh;
  private shoeParts: { group: THREE.Group; stand: THREE.Mesh[]; next: THREE.Mesh } | null = null;
  private trayParts: { group: THREE.Group; stand: THREE.Mesh[] } | null = null;
  private rackParts: { group: THREE.Group; stand: THREE.Mesh[] } | null = null;
  private railParts: THREE.Mesh[] = [];
  private cloth: THREE.Mesh | null = null;
  private disposed = false;
  private shuffling = false;
  private activeUntil = 0;
  private lastDraw = 0;
  private width = 1;
  private height = 1;
  private base = { target: new THREE.Vector3(), dist: 10, elev: 0.9 };
  private look = { yaw: 0, pitch: 0 };
  private tick = () => this.frame();

  constructor(canvas: HTMLCanvasElement, opts: { mobile: boolean }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.75 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setAnisotropy(this.renderer.capabilities.getMaxAnisotropy());

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.32;
    this.disposables.push(env);

    this.backMat = new THREE.MeshStandardMaterial({ map: backTexture(), roughness: 0.42 });
    this.disposables.push(this.cardGeo, this.chipGeo, this.backMat);

    this.buildLights(opts.mobile);
    this.buildTable();
    this.buildShoe();
    this.buildRack();
    this.tray = this.buildTray();
    this.print = new THREE.Mesh(
      new THREE.PlaneGeometry(STAGE_W * U, STAGE_H * U).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, metalness: 0.25, emissive: 0x6a4a1c, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    this.print.position.y = 0.001;
    this.print.receiveShadow = true;
    this.scene.add(this.print);
    this.disposables.push(this.print.geometry, this.print.material as THREE.Material);

    gsap.ticker.add(this.tick);
    this.kick(3);
    this.loadProps();
  }

  /** Swap the stand-ins for the Blender models once they arrive. */
  private loadProps() {
    new THREE.TextureLoader().load(CLOTH_AO_URL, (t) => {
      if (this.disposed || !this.cloth) return t.dispose();
      const mat = this.cloth.material as THREE.MeshStandardMaterial;
      const geo = this.cloth.geometry;
      const pos = geo.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      const { x0, x1, z0, z1 } = CLOTH_AO;
      for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) - x0) / (x1 - x0);
        uv[i * 2 + 1] = (z1 - pos.getZ(i)) / (z1 - z0);
      }
      geo.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
      t.channel = 1;
      mat.aoMap = t;
      mat.aoMapIntensity = 1;
      mat.needsUpdate = true;
      this.disposables.push(t);
      this.kick(0.3);
    });

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      MODEL_URL,
      (gltf) => {
        if (this.disposed) return;
        const take = (name: string, into: THREE.Object3D, stand: THREE.Object3D[]) => {
          const node = gltf.scene.getObjectByName(name);
          if (!node) return false;
          node.position.set(0, 0, 0);
          node.rotation.set(0, 0, 0);
          node.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            const mat = m.material as THREE.MeshStandardMaterial;
            m.castShadow = !mat.transparent;
            m.receiveShadow = true;
            if (mat.transparent) mat.depthWrite = false;
            this.disposables.push(m.geometry, mat);
            for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) if (t) this.disposables.push(t);
          });
          // The stand-ins' geometry is already on the disposables list.
          stand.forEach((m) => m.removeFromParent());
          into.add(node);
          return true;
        };
        if (this.shoeParts && take('Shoe', this.shoeParts.group, this.shoeParts.stand)) {
          // The top card now lies on the well floor instead of on a lid.
          const z = 0.12;
          this.shoeParts.next.position.set(0, shoeFloor(z) + 0.006, z);
          this.shoeParts.next.rotation.x = Math.atan(SHOE_SLOPE);
        }
        if (this.trayParts) take('Tray', this.trayParts.group, this.trayParts.stand);
        if (this.rackParts) take('Rack', this.rackParts.group, this.rackParts.stand);
        take('Table', this.scene, this.railParts);
        this.kick(0.5);
      },
      undefined,
      () => {
        /* Offline with nothing cached: the stand-ins stay. */
      },
    );
  }

  // ---------- Scene ----------

  private buildLights(mobile: boolean) {
    // One warm lamp over the layout does the work; the rest only keeps the shadows from going black.
    const lamp = new THREE.SpotLight(0xffe4bf, 3.3, 0, 0.6, 0.9, 0);
    lamp.position.set(0.5, 7.6, 1.0);
    lamp.target.position.set(0, 0, -0.1);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    lamp.shadow.camera.near = 3;
    lamp.shadow.camera.far = 12;
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.015;
    lamp.shadow.radius = 3;
    this.scene.add(lamp, lamp.target);
    this.scene.add(new THREE.HemisphereLight(0xb8c4d8, 0x2a1a10, 0.42));
    const rim = new THREE.DirectionalLight(0x9fb4ff, 0.35);
    rim.position.set(-4, 3, -6);
    this.scene.add(rim);
  }

  private buildTable() {
    const far = -12;
    // Cloth.
    const felt = feltTexture(() => this.kick(0.3));
    felt.repeat.set(1 / 2.2, 1 / 2.2);
    // Shape y becomes -z once the shape is laid flat, so the outline is mirrored going in.
    const flat = (rx: number, rz: number) => new THREE.Shape(tableOutline(rx, rz, RAIL.cz, far).map((p) => new THREE.Vector2(p.x, -p.y)));
    const cloth = flat(RAIL.rx + 0.05, RAIL.rz + 0.05);
    const clothGeo = new THREE.ShapeGeometry(cloth, 24).rotateX(-Math.PI / 2);
    const clothMat = new THREE.MeshStandardMaterial({ map: felt, roughness: 0.96, color: 0xe8efe8 });
    const clothMesh = new THREE.Mesh(clothGeo, clothMat);
    clothMesh.receiveShadow = true;
    this.scene.add(clothMesh);
    this.cloth = clothMesh;

    // The wooden body under the cloth, seen at the near edge.
    const outer = flat(RAIL.rx + 0.62, RAIL.rz + 0.62);
    const bodyGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.7, bevelEnabled: false, curveSegments: 48 }).rotateX(-Math.PI / 2).translate(0, -0.72, 0);
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x1b0f09, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.receiveShadow = true;
    this.scene.add(body);

    // Padded leather rail along the U.
    const along = (rx: number, rz: number) => {
      const pts: THREE.Vector3[] = [];
      for (let z = far; z < RAIL.cz; z += 0.5) pts.push(new THREE.Vector3(-rx, 0, z));
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        pts.push(new THREE.Vector3(-rx * Math.cos(Math.PI * t), 0, RAIL.cz + rz * Math.sin(Math.PI * t)));
      }
      for (let z = RAIL.cz - 0.5; z >= far; z -= 0.5) pts.push(new THREE.Vector3(rx, 0, z));
      return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    };
    const railGeo = new THREE.TubeGeometry(along(RAIL.rx + 0.27, RAIL.rz + 0.27), 420, 0.3, 24, false);
    const grain = grainTexture();
    grain.repeat.set(60, 1);
    const railMat = new THREE.MeshPhysicalMaterial({
      color: 0x3a1f14,
      roughness: 0.52,
      bumpMap: grain,
      bumpScale: 0.6,
      clearcoat: 0.35,
      clearcoatRoughness: 0.45,
      sheen: 0.4,
      sheenColor: new THREE.Color(0x8a5a40),
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.scale.y = 0.5;
    rail.position.y = 0.1;
    rail.castShadow = true;
    rail.receiveShadow = true;
    this.scene.add(rail);

    // A thin brass bead where the leather meets the cloth.
    const bead = new THREE.Mesh(
      new THREE.TubeGeometry(along(RAIL.rx + 0.02, RAIL.rz + 0.02), 420, 0.018, 8),
      new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 0.9, roughness: 0.32 }),
    );
    bead.position.y = 0.012;
    this.scene.add(bead);
    this.railParts = [body, rail, bead];

    this.disposables.push(clothGeo, clothMat, bodyGeo, bodyMat, railGeo, railMat, grain, bead.geometry, bead.material as THREE.Material);
  }

  private buildShoe() {
    const g = new THREE.Group();
    g.position.set(wx(SHOE.x), 0, wz(SHOE.y));
    g.rotation.y = 0.32;
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d0e11, roughness: 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06 });
    const box = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.5, 1.36, 4, 0.06), glass);
    box.position.y = 0.25;
    box.castShadow = true;
    box.receiveShadow = true;
    // The next card waiting at the mouth, leaning towards the table.
    const next = new THREE.Mesh(this.cardGeo, this.backMat);
    next.scale.setScalar(0.74);
    next.position.set(0, 0.52, 0.12);
    next.rotation.x = 0.22;
    next.castShadow = true;
    // A brass foot plate at the mouth, where the dealer's fingers slide the card out.
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.03, 0.16, 2, 0.012), new THREE.MeshStandardMaterial({ color: 0xb08d4a, metalness: 0.85, roughness: 0.35 }));
    plate.position.set(0, 0.03, 0.74);
    g.add(box, plate, next);
    this.scene.add(g);
    this.shoeParts = { group: g, stand: [box, plate], next };
    this.disposables.push(box.geometry, glass, plate.geometry, plate.material as THREE.Material);
  }

  private buildTray(): THREE.Mesh {
    const g = new THREE.Group();
    g.position.set(wx(TRAY.x), 0, wz(TRAY.y));
    g.rotation.y = -0.18;
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x15171b, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 });
    const base = new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.04, 1.42, 2, 0.015), glass);
    base.position.y = 0.02;
    base.receiveShadow = true;
    const pageMat = new THREE.MeshStandardMaterial({ map: pagesTexture(), roughness: 0.8 });
    const topMat = new THREE.MeshStandardMaterial({ map: backTexture(), roughness: 0.42 });
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 1.12), [pageMat, pageMat, topMat, pageMat, pageMat, pageMat]);
    stack.castShadow = true;
    stack.receiveShadow = true;
    stack.visible = false;
    g.add(base, stack);
    this.scene.add(g);
    this.trayParts = { group: g, stand: [base] };
    this.disposables.push(base.geometry, glass, stack.geometry, pageMat, topMat);
    return stack;
  }

  private buildRack() {
    const g = new THREE.Group();
    g.position.set(wx(RACK.x), 0, wz(RACK.y));
    const wood = new THREE.MeshPhysicalMaterial({ color: 0x3b2112, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const tray = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.14, 0.56, 3, 0.03), wood);
    tray.position.y = 0.07;
    tray.castShadow = true;
    tray.receiveShadow = true;
    g.add(tray);
    const stand: THREE.Mesh[] = [tray];
    const values = [500, 100, 100, 25, 25, 25, 5, 5];
    values.forEach((v, i) => {
      const side = chipSideTexture(v).clone();
      side.wrapS = side.wrapT = THREE.RepeatWrapping;
      side.repeat.set(1, 11);
      side.needsUpdate = true;
      const sideMat = new THREE.MeshStandardMaterial({ map: side, roughness: 0.5 });
      const cap = this.chipMaterials(v)[1];
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.46, 32), [sideMat, cap, cap]);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(-1.12 + i * 0.32, 0.17, 0);
      tube.castShadow = true;
      g.add(tube);
      stand.push(tube);
      this.disposables.push(tube.geometry, sideMat, side);
    });
    this.scene.add(g);
    this.rackParts = { group: g, stand };
    this.disposables.push(tray.geometry, wood);
  }

  // ---------- Camera ----------

  resize(width: number, height: number, cropX: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.fov = this.camera.aspect < 0.8 ? 34 : 28;
    this.camera.updateProjectionMatrix();
    this.fit(cropX);
    this.kick(0.6);
  }

  /** Frame the layout: the rack and shoe at the top, the betting circles at the bottom. */
  private fit(cropX: number) {
    const elev = THREE.MathUtils.degToRad(this.camera.aspect < 0.8 ? 56 : 50);
    const half = 3.25 * (1 - cropX);
    const pts = [
      new THREE.Vector3(-half, 0.5, -3.3),
      new THREE.Vector3(half, 0.5, -3.3),
      new THREE.Vector3(-half * 1.04, 0, 3.0),
      new THREE.Vector3(half * 1.04, 0, 3.0),
    ];
    const target = new THREE.Vector3(0, 0, 0.2);
    const place = (dist: number) => {
      this.camera.position.set(target.x, target.y + dist * Math.sin(elev), target.z + dist * Math.cos(elev));
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld();
      const p = pts.map((v) => v.clone().project(this.camera));
      return {
        minY: Math.min(...p.map((v) => v.y)),
        maxY: Math.max(...p.map((v) => v.y)),
        maxX: Math.max(...p.map((v) => Math.abs(v.x))),
      };
    };
    let dist = 10;
    for (let pass = 0; pass < 4; pass++) {
      let lo = 3;
      let hi = 40;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        const r = place(mid);
        if (r.maxX > 0.97 || r.maxY > 0.95 || r.minY < -0.97) lo = mid;
        else hi = mid;
      }
      dist = hi;
      const r = place(dist);
      // Re-centre vertically, then fit again.
      const shift = (r.maxY + r.minY) / 2;
      target.z -= shift * 1.4;
    }
    this.base = { target, dist, elev };
    this.applyCamera();
  }

  private applyCamera() {
    const { target, dist, elev } = this.base;
    const e = elev + this.look.pitch;
    const yaw = this.look.yaw;
    this.camera.position.set(
      target.x + dist * Math.cos(e) * Math.sin(yaw),
      target.y + dist * Math.sin(e),
      target.z + dist * Math.cos(e) * Math.cos(yaw),
    );
    this.camera.lookAt(target);
  }

  /** Lean the view a little towards the pointer: nx, ny in -0.5..0.5. */
  lean(nx: number, ny: number) {
    gsap.to(this.look, { yaw: nx * 0.07, pitch: -ny * 0.04, duration: 1.1, ease: 'power3.out', overwrite: true });
    this.kick(1.2);
  }

  /** Screen position of a point on the cloth, in CSS pixels from the canvas corner. */
  project(x: number, y: number, h = 0): Place {
    const v = new THREE.Vector3(wx(x), h, wz(y)).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  // ---------- Rendering ----------

  /** Keep drawing for this many seconds. When nothing moves the scene is left alone. */
  kick(seconds: number) {
    this.activeUntil = Math.max(this.activeUntil, performance.now() + seconds * 1000);
  }

  private frame() {
    const now = performance.now();
    // When nothing moves, still draw twice a second: some Android WebViews drop a canvas
    // that was drawn while the page was settling and never show it until the next draw.
    if (now > this.activeUntil && now - this.lastDraw < 500) return;
    this.lastDraw = now;
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }

  // ---------- Sync with the game ----------

  sync(spec: SceneSpec) {
    const rm = reducedMotion();
    const f = spec.speed;
    let busy = 0.4;

    const key = JSON.stringify(spec.print);
    if (key !== this.printKey) {
      this.printKey = key;
      const mat = this.print.material as THREE.MeshStandardMaterial;
      mat.map?.dispose();
      mat.map = printTexture(spec.print);
      mat.emissiveMap = mat.map;
      mat.needsUpdate = true;
    }

    // Tray.
    const th = Math.max(0, spec.trayHeight) * U;
    this.tray.visible = th > 0.005;
    this.tray.scale.y = Math.max(th, 0.001);
    this.tray.position.y = 0.04 + this.tray.scale.y / 2;

    // Cards.
    const seen = new Set<number>();
    for (const c of spec.cards) {
      seen.add(c.id);
      const have = this.cards.get(c.id);
      if (!have) {
        const obj = this.makeCard(c);
        this.cards.set(c.id, obj);
        busy = Math.max(busy, this.dealCard(obj, f, rm));
      } else {
        busy = Math.max(busy, this.updateCard(have, c, f, rm));
      }
    }
    for (const [id, obj] of this.cards) {
      if (seen.has(id)) continue;
      this.removeCard(obj);
      this.cards.delete(id);
    }

    // Chips. A stack that vanishes and reappears at the same spot (bet to hand) keeps its chips.
    const orphans: StackObj[] = [];
    const keys = new Set(spec.stacks.map((s) => s.key));
    for (const [k, obj] of this.stacks) {
      if (keys.has(k)) continue;
      orphans.push(obj);
      this.stacks.delete(k);
    }
    for (const s of spec.stacks) {
      let obj = this.stacks.get(s.key);
      if (!obj) {
        const heir = orphans.findIndex((o) => !o.gone && Math.abs(o.spec.x - s.x) < 1 && Math.abs(o.spec.y - s.y) < 1);
        if (heir >= 0) {
          obj = orphans.splice(heir, 1)[0];
          obj.spec = { ...obj.spec, key: s.key, fate: s.fate };
        } else {
          obj = { spec: { ...s, chips: [] }, group: new THREE.Group(), chips: [], gone: false };
          obj.group.position.set(wx(s.x), 0, wz(s.y));
          this.scene.add(obj.group);
        }
        this.stacks.set(s.key, obj);
      }
      busy = Math.max(busy, this.updateStack(obj, s, rm));
    }
    for (const o of orphans) this.dropStack(o);

    if (spec.shuffling && !this.shuffling) busy = Math.max(busy, this.shuffleFx(rm));
    this.shuffling = spec.shuffling;

    this.kick(busy + 0.3);
  }

  private makeCard(c: CardSpec): CardObj {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const frontMat = new THREE.MeshStandardMaterial({ map: faceTexture(c.card, () => this.kick(0.2)), roughness: 0.4 });
    const front = new THREE.Mesh(this.cardGeo, frontMat);
    front.position.y = 0.0012;
    const back = new THREE.Mesh(this.cardGeo, this.backMat);
    back.rotation.z = Math.PI;
    back.position.y = -0.0012;
    front.castShadow = back.castShadow = true;
    front.receiveShadow = back.receiveShadow = true;
    body.add(front, back);
    body.scale.set(c.w / 100, 1, c.w / 100);
    group.add(body);
    this.scene.add(group);
    if (c.dim) frontMat.color.setScalar(0.55);
    return { spec: c, group, body, front, frontMat, swept: false };
  }

  private rest(c: CardSpec) {
    return CARD_REST + c.z * CARD_STEP;
  }

  /** Out of the shoe on an arc, turning over on the way if it is dealt face up. Returns seconds of motion. */
  private dealCard(o: CardObj, f: number, rm: boolean): number {
    const c = o.spec;
    const tx = wx(c.x);
    const tz = wz(c.y);
    const ry = -THREE.MathUtils.degToRad(c.rot);
    const rest = this.rest(c);
    if (rm) {
      o.group.position.set(tx, 0, tz);
      o.group.rotation.y = ry;
      o.body.position.y = rest;
      o.body.rotation.z = c.faceUp ? 0 : Math.PI;
      return 0.2;
    }
    const d = 0.62 * f;
    const shoe = { x: wx(SHOE.x) - 0.32, z: wz(SHOE.y) + 0.5 };
    o.group.position.set(shoe.x, 0, shoe.z);
    o.group.rotation.y = 0.3;
    o.body.position.y = 0.5;
    o.body.rotation.set(-0.2, 0, Math.PI);
    o.group.visible = false;
    const tl = gsap.timeline({ delay: c.delay });
    tl.call(() => {
      o.group.visible = true;
      sfx.deal();
    }, undefined, 0)
      .to(o.group.position, { x: tx, duration: d, ease: 'deal' }, 0)
      .to(o.group.position, { z: tz, duration: d, ease: 'power1.out' }, 0)
      .to(o.group.rotation, { y: ry, duration: d * 1.15, ease: 'land' }, 0)
      .to(o.body.rotation, { x: 0, duration: d * 0.8, ease: 'power2.out' }, 0)
      .to(o.body.position, { y: rest + 0.42, duration: d * 0.38, ease: 'power2.out' }, 0)
      .to(o.body.position, { y: rest, duration: d * 0.62, ease: 'power2.in' }, d * 0.38)
      // It skips once on the cloth before it lies still.
      .to(o.body.position, { y: rest + 0.05, duration: 0.07, ease: 'power1.out' }, d)
      .to(o.body.position, { y: rest, duration: 0.11, ease: 'power2.in' }, d + 0.07);
    if (c.faceUp) tl.to(o.body.rotation, { z: 0, duration: d * 0.7, ease: 'power2.inOut' }, d * 0.1);
    return c.delay + d + 0.25;
  }

  private updateCard(o: CardObj, c: CardSpec, f: number, rm: boolean): number {
    const p = o.spec;
    o.spec = c;
    let busy = 0;
    if (p.x !== c.x || p.y !== c.y || p.rot !== c.rot || p.z !== c.z || p.w !== c.w) {
      const d = rm ? 0.1 : 0.42 * f;
      gsap.to(o.group.position, { x: wx(c.x), z: wz(c.y), duration: d, ease: 'deal', overwrite: 'auto' });
      gsap.to(o.group.rotation, { y: -THREE.MathUtils.degToRad(c.rot), duration: d, ease: 'deal', overwrite: 'auto' });
      gsap.to(o.body.scale, { x: c.w / 100, z: c.w / 100, duration: d, ease: 'deal' });
      gsap.to(o.body.position, { y: this.rest(c), duration: d, ease: 'power2.out' });
      busy = d;
    }
    if (p.faceUp !== c.faceUp) {
      const turned = c.faceUp ? 0 : Math.PI;
      if (rm) o.body.rotation.z = turned;
      else {
        const d = 0.5 * f;
        sfx.flip(d * 0.4);
        gsap
          .timeline()
          .to(o.body.position, { y: this.rest(c) + 0.5, duration: d * 0.42, ease: 'power2.out' }, 0)
          .to(o.body.rotation, { z: turned, duration: d * 0.86, ease: 'power2.inOut' }, d * 0.06)
          .to(o.body.position, { y: this.rest(c), duration: d * 0.5, ease: 'power2.in' }, d * 0.5);
        busy = Math.max(busy, d);
      }
    }
    if (p.dim !== c.dim) {
      const v = c.dim ? 0.55 : 1;
      gsap.to(o.frontMat.color, { r: v, g: v, b: v, duration: 0.3 });
      busy = Math.max(busy, 0.3);
    }
    return busy;
  }

  private removeCard(o: CardObj) {
    gsap.killTweensOf([o.group.position, o.group.rotation, o.body.position, o.body.rotation, o.body.scale, o.frontMat.color]);
    this.scene.remove(o.group);
    o.frontMat.dispose();
  }

  /** Sweep every card on the layout into the discard tray. */
  sweep(f: number): Promise<void> {
    const list = [...this.cards.values()].filter((o) => !o.swept);
    if (!list.length || reducedMotion()) return Promise.resolve();
    const top = 0.06 + this.tray.scale.y + 0.02;
    const tx = wx(TRAY.x);
    const tz = wz(TRAY.y);
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      list.forEach((o, i) => {
        o.swept = true;
        const at = i * 0.035 * f;
        const d = 0.44 * f;
        tl.to(o.group.position, { x: tx, z: tz, duration: d, ease: 'power2.inOut' }, at)
          .to(o.group.rotation, { y: -0.18, duration: d, ease: 'power2.inOut' }, at)
          .to(o.body.rotation, { z: Math.PI, duration: d, ease: 'power2.inOut' }, at)
          .to(o.body.scale, { x: 0.8, z: 0.8, duration: d, ease: 'power2.inOut' }, at)
          .to(o.body.position, { y: top + 0.35, duration: d * 0.45, ease: 'power2.out' }, at)
          .to(o.body.position, { y: top + i * 0.004, duration: d * 0.55, ease: 'power2.in' }, at + d * 0.45);
      });
      this.kick(tl.duration() + 0.3);
    });
  }

  /** Cards stream from the tray back into the shoe while a new shoe is prepared. */
  private shuffleFx(rm: boolean): number {
    if (rm) return 0.2;
    const from = { x: wx(TRAY.x), z: wz(TRAY.y) };
    const to = { x: wx(SHOE.x), z: wz(SHOE.y) };
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(this.cardGeo, this.backMat);
      m.scale.setScalar(0.74);
      m.rotation.z = Math.PI;
      m.position.set(from.x, 0.3, from.z);
      m.castShadow = true;
      m.visible = false;
      this.scene.add(m);
      const d = 0.62 * 1.15;
      gsap
        .timeline({ delay: i * 0.11, onComplete: () => this.scene.remove(m) })
        .set(m, { visible: true })
        .to(m.position, { x: to.x, z: to.z, duration: d, ease: 'deal' }, 0)
        .to(m.position, { y: 1.1, duration: d * 0.4, ease: 'power2.out' }, 0)
        .to(m.position, { y: 0.55, duration: d * 0.6, ease: 'power2.in' }, d * 0.4)
        .to(m.rotation, { y: (i % 2 ? 1 : -1) * 0.4 + 0.32, duration: d, ease: 'power2.inOut' }, 0);
    }
    return 8 * 0.11 + 0.75;
  }

  // ---------- Chips ----------

  private chipMaterials(v: number): THREE.Material[] {
    let m = this.chipMats.get(v);
    if (!m) {
      const side = new THREE.MeshStandardMaterial({ map: chipSideTexture(v), roughness: 0.48 });
      const top = new THREE.MeshStandardMaterial({ map: chipTopTexture(v, () => this.kick(0.2)), roughness: 0.42 });
      m = [side, top, top];
      this.chipMats.set(v, m);
      this.disposables.push(side, top);
    }
    return m;
  }

  private updateStack(o: StackObj, s: StackSpec, rm: boolean): number {
    const prev = o.spec;
    const r = s.size / 100;
    let busy = 0;
    // A stack handed over from another (the bet becoming the hand's stake) may be sorted differently.
    for (let i = 0; i < Math.min(o.chips.length, s.chips.length); i++) {
      if (prev.chips[i] !== s.chips[i]) o.chips[i].material = this.chipMaterials(s.chips[i]);
    }
    // Chips taken off the top (undo).
    while (o.chips.length > s.chips.length) {
      const m = o.chips.pop()!;
      gsap.killTweensOf([m.position, m.rotation]);
      o.group.remove(m);
    }
    const start = o.chips.length;
    for (let i = start; i < s.chips.length; i++) {
      const m = new THREE.Mesh(this.chipGeo, this.chipMaterials(s.chips[i]));
      m.scale.set(r, 1, r);
      m.castShadow = true;
      m.receiveShadow = true;
      const y = CHIP_T / 2 + i * CHIP_T + 0.001;
      m.position.set(0, y, 0);
      m.rotation.y = (i * 2.399) % (Math.PI * 2);
      o.group.add(m);
      o.chips.push(m);
      if (rm) continue;
      const k = i - start;
      const at = s.delay + k * 0.055;
      const dir = s.from === 'player' ? 1 : -1;
      const sx = (k % 2 ? 1 : -1) * 0.26;
      const from = s.from === 'player' ? { x: sx, z: 3.4 } : { x: wx(RACK.x) - o.group.position.x + sx, z: wz(RACK.y) - o.group.position.z };
      sfx.chip(at + 0.46);
      m.visible = false;
      const side = k % 2 ? 1 : -1;
      gsap
        .timeline({ delay: at })
        .set(m, { visible: true })
        .fromTo(m.position, { x: from.x, z: from.z }, { x: 0, z: 0, duration: 0.5, ease: 'deal' }, 0)
        .fromTo(m.position, { y: y + 1.4 }, { y, duration: 0.5, ease: 'power2.in' }, 0)
        .fromTo(m.rotation, { x: -dir * 0.7, z: dir * 0.5 }, { x: 0.16 * side, z: -0.1 * side, duration: 0.5, ease: 'power1.out' }, 0)
        // The landing rattle: the chip rocks on the one below and settles flat.
        .to(m.rotation, { x: 0, z: 0, duration: 0.7, ease: 'elastic.out(1.1, 0.28)' }, 0.5);
      busy = Math.max(busy, at + 1.25);
    }
    o.spec = { ...s };
    if (s.x !== prev.x || s.y !== prev.y) gsap.to(o.group.position, { x: wx(s.x), z: wz(s.y), duration: rm ? 0.1 : 0.3, ease: 'deal' });

    if (s.fate !== prev.fate && s.fate !== 'stay') {
      const to = s.fate === 'dealer' ? { x: wx(RACK.x), z: wz(RACK.y), y: 0.3 } : { x: o.group.position.x, z: 4.6, y: 0.6 };
      const d = rm ? 0.1 : 0.55;
      gsap
        .timeline({ delay: rm ? 0 : 0.15 })
        .to(o.group.position, { x: to.x, z: to.z, duration: d, ease: 'power2.in' }, 0)
        .to(o.group.position, { y: to.y, duration: d * 0.5, ease: 'power2.out' }, 0)
        .set(o.group, { visible: false });
      o.gone = true;
      busy = Math.max(busy, d + 0.2);
    }
    return busy;
  }

  private dropStack(o: StackObj) {
    o.chips.forEach((m) => gsap.killTweensOf([m.position, m.rotation]));
    gsap.killTweensOf(o.group.position);
    this.scene.remove(o.group);
  }

  dispose() {
    this.disposed = true;
    gsap.ticker.remove(this.tick);
    for (const o of this.cards.values()) this.removeCard(o);
    for (const o of this.stacks.values()) this.dropStack(o);
    const pm = this.print.material as THREE.MeshStandardMaterial;
    pm.map?.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
  }
}
