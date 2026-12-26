import * as THREE from 'three';
import { BespokeVfxEffect, cachedGeometry, disposeEffectObject } from './pikaVfxHelpers';

/**
 * 青鬼第1部重做（卡比原則）：每招機制真不同、預備→出招→收招、
 * 特效小而準、打中才爆、不擋角色。模型精緻化：圓角形體、深紫描邊層、
 * 材質分層（啞光身/亮面眼/金屬金），禁用共用模板引擎。
 * 還原 218FS：奶蛋原圖 IMG-9523、奸笑凝視眼、打小腿鬼手、衝撞分身。
 */

const PURPLE = '#8b5cf6';
const DEEP = '#2e1065';
const HOOD = '#4c1d95';
const TEAL = '#22d3ee';
const GOLD = '#fbbf24';
const BLOOD = '#dc2626';
const SKIN = '#f9a8d4';
const OUTLINE = '#1e0a3c';

function std(color: string, opacity = 1, emissive = 0.1, rough = 0.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: emissive * 1.9,
    roughness: rough, metalness: 0.04,
    transparent: opacity < 1, opacity,
  });
}
function basic(color: string, opacity: number, additive = false): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}
/** 深紫描邊殼：同形放大、背面渲染，讓小模型也讀得清輪廓。 */
function outlined(mesh: THREE.Mesh, grow = 1.07): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({
    color: OUTLINE, side: THREE.BackSide, transparent: true,
    opacity: (mesh.material as THREE.MeshStandardMaterial).opacity ?? 1,
  }));
  shell.scale.copy(mesh.scale).multiplyScalar(grow);
  shell.position.copy(mesh.position);
  shell.rotation.copy(mesh.rotation);
  g.add(shell, mesh);
  return g;
}

// ── 實體模型 ──────────────────────────────────────────────────────────────
let naidanTex: THREE.Texture | null = null;
function getNaidanTexture(): THREE.Texture {
  if (!naidanTex) {
    const url = `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/characters/naidan.png`;
    naidanTex = new THREE.TextureLoader().load(url);
    naidanTex.colorSpace = THREE.SRGBColorSpace;
    naidanTex.anisotropy = 4;
  }
  return naidanTex;
}

/** 奶蛋：218FS 原圖立繪面（小尺寸）+ 深紫描邊背板 + 細裂紋帶。 */
export function makeAooniEggMesh(r = 0.52): THREE.Group {
  const g = new THREE.Group();
  const geo = cachedGeometry('aooni-naidan-plane', () => new THREE.PlaneGeometry(1.18, 1.2));
  const outline = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: getNaidanTexture(), color: OUTLINE, transparent: true, alphaTest: 0.08,
    depthWrite: false, side: THREE.DoubleSide,
  }));
  outline.scale.setScalar(1.14);
  outline.position.z = 0.02;
  const face = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: getNaidanTexture(), transparent: true, alphaTest: 0.08,
    depthWrite: false, side: THREE.DoubleSide,
  }));
  face.position.z = 0.06;
  g.add(outline, face);
  for (let i = 0; i < 4; i++) { // 殼上鋸齒裂紋（不用圓環）
    const seg = new THREE.Mesh(cachedGeometry('aooni-egg-crackseg', () => new THREE.BoxGeometry(0.16, 0.035, 0.02)), std(PURPLE, 0.9, 0.35, 0.35));
    seg.position.set(-0.24 + i * 0.16, 0.34 + (i % 2 ? -0.07 : 0.05), 0.1);
    seg.rotation.z = i % 2 ? -0.7 : 0.7;
    g.add(seg);
  }
  g.scale.setScalar(r * 2.1);
  g.userData.aooniEgg = true;
  return g;
}

/** 小青鬼：圓兜帽+描邊、瞇眼、咧嘴白齒、果凍身（分身/探頭/殘影）。 */
function miniAooni(scale = 0.8, ghost = false): THREE.Group {
  const g = new THREE.Group();
  const op = ghost ? 0.38 : 0.97;
  const hood = new THREE.Mesh(cachedGeometry('aooni-hood', () => new THREE.SphereGeometry(0.5, 24, 18)), std(HOOD, op, 0.18, 0.75));
  hood.scale.set(0.95, 1.1, 0.88); hood.position.y = 0.42;
  g.add(outlined(hood));
  const face = new THREE.Mesh(cachedGeometry('aooni-face', () => new THREE.SphereGeometry(0.37, 22, 16)), std(SKIN, op, 0.06, 0.5));
  face.scale.set(0.92, 1.04, 0.6); face.position.set(0, 0.38, 0.24);
  g.add(face);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(cachedGeometry('aooni-grin-eye', () => new THREE.TorusGeometry(0.085, 0.026, 6, 14, Math.PI)), std(DEEP, op, 0.02, 0.4));
    eye.position.set(sx * 0.15, 0.56, 0.46);
    g.add(eye);
    const cheek = new THREE.Mesh(cachedGeometry('aooni-cheek', () => new THREE.SphereGeometry(0.07, 12, 8)), std('#f472b6', op * 0.8, 0.1, 0.7));
    cheek.scale.set(1.3, 0.7, 0.4); cheek.position.set(sx * 0.26, 0.3, 0.42);
    g.add(cheek);
  }
  const mouth = new THREE.Mesh(cachedGeometry('aooni-grin-mouth', () => new THREE.SphereGeometry(0.19, 18, 12)), std('#1a0525', op, 0.02, 0.35));
  mouth.scale.set(1.3, 0.75, 0.45); mouth.position.set(0, 0.2, 0.44);
  g.add(mouth);
  const teeth = new THREE.Mesh(cachedGeometry('aooni-teeth', () => new THREE.BoxGeometry(0.34, 0.075, 0.05)), std('#fff7ed', op, 0.12, 0.3));
  teeth.position.set(0, 0.28, 0.53);
  g.add(teeth);
  const body = new THREE.Mesh(cachedGeometry('aooni-jelly-body', () => new THREE.SphereGeometry(0.42, 22, 16)), std(PURPLE, op, 0.16, 0.45));
  body.scale.set(1, 0.8, 0.82); body.position.y = -0.24;
  g.add(outlined(body));
  g.scale.setScalar(scale);
  return g;
}
export function makeAooniCloneMesh(): THREE.Group { return miniAooni(1.15); }

/** 鬼手：蒼白鬼手——扁掌+魚際+腕袖、分節手指+指節+青指甲，不是紫圓球。 */
function ghostHand(scale = 0.9, color = '#c4b5fd'): THREE.Group {
  const g = new THREE.Group();
  const skin = std(color, 0.98, 0.14, 0.5);
  const shade = std('#8b5cf6', 0.95, 0.16, 0.55);
  const palm = new THREE.Mesh(cachedGeometry('aooni-palm2', () => new THREE.SphereGeometry(0.36, 24, 18)), skin);
  palm.scale.set(0.88, 1.08, 0.4);
  g.add(outlined(palm));
  const thenar = new THREE.Mesh(cachedGeometry('aooni-thenar', () => new THREE.SphereGeometry(0.19, 16, 12)), skin);
  thenar.scale.set(0.8, 1.25, 0.45); thenar.position.set(-0.2, -0.14, 0.06); thenar.rotation.z = 0.5;
  g.add(thenar);
  const wrist = new THREE.Mesh(cachedGeometry('aooni-wrist', () => new THREE.CapsuleGeometry(0.16, 0.34, 4, 12)), skin);
  wrist.position.y = -0.52; wrist.scale.z = 0.55;
  g.add(outlined(wrist, 1.1));
  const cuff = new THREE.Mesh(cachedGeometry('aooni-cuff', () => new THREE.CylinderGeometry(0.27, 0.34, 0.34, 16, 1, true)), std(HOOD, 0.98, 0.18, 0.7));
  cuff.position.y = -0.82; cuff.scale.z = 0.62;
  g.add(outlined(cuff, 1.06));
  const lens = [0.34, 0.48, 0.54, 0.46, 0.32];
  const joints: THREE.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const isThumb = i === 0;
    const finger = new THREE.Group();
    finger.position.set(isThumb ? -0.34 : (i - 2.4) * 0.17, isThumb ? -0.08 : 0.36, 0.02);
    let y = 0; let parent: THREE.Group = finger;
    const segs = isThumb ? 2 : 3;
    for (let j = 0; j < segs; j++) {
      const segLen = lens[i] * (j === 0 ? 0.46 : j === 1 ? 0.34 : 0.24);
      const joint = new THREE.Group(); joint.position.y = y; joint.rotation.x = j * 0.16;
      joint.userData.baseCurl = j * 0.16; joints.push(joint);
      const seg = new THREE.Mesh(cachedGeometry(`aooni-fseg:${i}:${j}`, () => new THREE.CapsuleGeometry(0.072 - j * 0.013, segLen, 4, 12)), skin);
      seg.position.y = segLen / 2; seg.scale.z = 0.72;
      joint.add(outlined(seg, 1.14));
      const knuckle = new THREE.Mesh(cachedGeometry('aooni-knuckle', () => new THREE.SphereGeometry(0.078, 12, 8)), skin);
      knuckle.scale.set(1, 0.8, 0.7); joint.add(knuckle);
      parent.add(joint); parent = joint; y = segLen + 0.03;
    }
    const nail = new THREE.Mesh(cachedGeometry('aooni-nail', () => new THREE.ConeGeometry(0.05, 0.2, 10)), std(TEAL, 0.98, 0.4, 0.28));
    nail.position.y = y + 0.07; nail.scale.z = 0.45;
    parent.add(nail);
    finger.rotation.z = isThumb ? 0.85 : (i - 2.4) * -0.17;
    g.add(finger);
  }
  g.scale.setScalar(scale);
  g.userData.joints = joints;
  return g;
}

/** 凝視眼：眼白+虹膜+瞳孔+高光，描邊。 */
function gazeEye(scale = 0.55, irisColor = PURPLE): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.Mesh(cachedGeometry('aooni-gaze-white', () => new THREE.SphereGeometry(0.24, 20, 14)), std('#ede9fe', 0.97, 0.25, 0.35));
  white.scale.set(1.25, 0.8, 0.55);
  g.add(outlined(white));
  const iris = new THREE.Mesh(cachedGeometry('aooni-gaze-iris', () => new THREE.SphereGeometry(0.13, 16, 12)), std(irisColor, 1, 0.5, 0.3));
  iris.position.z = 0.11; g.add(iris);
  const pupil = new THREE.Mesh(cachedGeometry('aooni-gaze-pupil', () => new THREE.SphereGeometry(0.055, 12, 8)), std('#0f0524', 1, 0.02, 0.3));
  pupil.position.z = 0.21; g.add(pupil);
  const glint = new THREE.Mesh(cachedGeometry('aooni-glint', () => new THREE.SphereGeometry(0.028, 8, 6)), basic('#ffffff', 0.95));
  glint.position.set(0.05, 0.06, 0.25); g.add(glint);
  for (const sx of [-0.16, 0, 0.16]) { // 睫毛
    const lash = new THREE.Mesh(cachedGeometry('aooni-lash', () => new THREE.ConeGeometry(0.022, 0.16, 6)), std(DEEP, 1, 0.05, 0.4));
    lash.position.set(sx, 0.24, 0.1); lash.rotation.z = -sx * 2.2;
    g.add(lash);
  }
  const lid = new THREE.Mesh(cachedGeometry('aooni-lid', () => new THREE.TorusGeometry(0.27, 0.045, 6, 18, Math.PI)), std(HOOD, 0.98, 0.15, 0.6));
  lid.scale.set(1.15, 0.75, 0.6); lid.position.set(0, 0.06, 0.1);
  g.add(lid);
  g.scale.setScalar(scale);
  return g;
}

const textTexCache = new Map<string, THREE.Texture>();
function laughText(text: string, color = '#c084fc', scale = 0.6): THREE.Sprite {
  let tex = textTexCache.get(`${text}|${color}`);
  if (!tex) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 160;
    const ctx = cv.getContext('2d')!;
    ctx.font = '900 92px "Hiragino Sans", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 14; ctx.strokeStyle = '#2e1065';
    ctx.strokeText(text, 256, 84);
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 84);
    tex = new THREE.CanvasTexture(cv);
    textTexCache.set(`${text}|${color}`, tex);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.95, depthWrite: false }));
  sp.scale.set(2.4 * scale, 0.75 * scale, 1);
  return sp;
}

/** 細爪痕：擠出月牙，薄而利。 */
function clawCrescent(len = 1.6, color = TEAL): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, -len / 2);
  shape.quadraticCurveTo(len * 0.44, 0, 0, len / 2);
  shape.quadraticCurveTo(len * 0.16, 0, 0, -len / 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 20 });
  return new THREE.Mesh(geo, std(color, 0.94, 0.45, 0.3));
}

/** 金雷：鋸齒閃電擠出（長2.6）+白熱芯+分叉，蓄力貫穿有強度感。 */
export function makeAooniBoltMesh(): THREE.Group {
  const g = new THREE.Group();
  const pts: [number, number][] = [[1.35,0.02],[0.45,0.3],[0.62,0.08],[-0.15,0.42],[-0.02,0.1],[-1.3,0.34],[-0.55,-0.08],[-0.72,-0.3],[0.05,-0.12],[-0.08,-0.44],[0.55,-0.16],[0.4,-0.34]];
  const shape = new THREE.Shape();
  pts.forEach(([px,py],i)=> i===0 ? shape.moveTo(px,py) : shape.lineTo(px,py));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  const bolt = new THREE.Mesh(geo, std(GOLD, 0.98, 0.75, 0.25));
  g.add(outlined(bolt, 1.05));
  const core = new THREE.Mesh(geo, basic('#fffbeb', 0.95, true));
  core.scale.set(0.72, 0.45, 1); core.position.z = 0.1;
  g.add(core);
  for (const sd of [-1, 1]) {
    const br = clawCrescent(0.85, GOLD);
    br.position.set(-0.5, sd * 0.42, 0);
    br.rotation.z = Math.PI / 2 + sd * 0.85;
    g.add(br);
  }
  return g;
}

/** 小洋館門：圓角門框+單扇門+門把+小眼，可開縫。 */
function mansionDoor(w = 1.5, h = 2.3): { group: THREE.Group; hinge: THREE.Group } {
  const g = new THREE.Group();
  const frameMat = std('#3b0764', 0.97, 0.12, 0.7);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(cachedGeometry(`aooni-door-post:${h}`, () => new THREE.CapsuleGeometry(0.11, h, 4, 10)), frameMat);
    post.position.set(sx * w / 2, h / 2, 0);
    g.add(outlined(post, 1.1));
  }
  const lintel = new THREE.Mesh(cachedGeometry(`aooni-door-lintel:${w}`, () => new THREE.CapsuleGeometry(0.13, w, 4, 10)), frameMat);
  lintel.rotation.z = Math.PI / 2;
  lintel.position.y = h + 0.12;
  g.add(lintel);
  const hinge = new THREE.Group();
  hinge.position.set(-w / 2, 0, 0);
  const panel = new THREE.Mesh(cachedGeometry(`aooni-door-panel:${w}:${h}`, () => new THREE.BoxGeometry(w, h, 0.09)), std('#581c87', 0.97, 0.15, 0.65));
  panel.position.set(w / 2, h / 2, 0);
  hinge.add(outlined(panel, 1.04));
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(cachedGeometry(`aooni-door-slat:${w}`, () => new THREE.BoxGeometry(w * 0.82, 0.07, 0.04)), std('#7c3aed', 0.9, 0.2, 0.6));
    slat.position.set(w / 2, h * (0.25 + i * 0.25), 0.07);
    hinge.add(slat);
  }
  const knob = new THREE.Mesh(cachedGeometry('aooni-door-knob', () => new THREE.SphereGeometry(0.085, 14, 10)), std(GOLD, 1, 0.45, 0.25));
  knob.position.set(w - 0.18, h * 0.48, 0.1);
  hinge.add(knob);
  const eye = gazeEye(0.5);
  eye.position.set(w / 2, h * 0.8, 0.1);
  hinge.add(eye);
  g.add(hinge);
  return { group: g, hinge };
}

function shellShard(r = 0.3, color = '#f7d038'): THREE.Mesh {
  const geo = new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 0.9, 0, Math.PI * 0.55);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.12, roughness: 0.45,
    side: THREE.DoubleSide, transparent: true, opacity: 0.97,
  }));
}

// No generic rings/sectors (li): splash = jagged starburst, arc = tapered crescent.
function splashGeo(r: number, arc: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (arc < Math.PI * 1.9) {
    shape.absarc(0, 0, r, -arc / 2, arc / 2, false);
    shape.absarc(r * 0.38, 0, r * 0.82, arc / 2, -arc / 2, true);
  } else {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.68;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
  }
  return new THREE.ShapeGeometry(shape, 24);
}
function ringMesh(r: number, tube: number, color: string, opacity = 0.6): THREE.Mesh {
  return new THREE.Mesh(cachedGeometry(`aooni-splash:${r}`, () => splashGeo(r, Math.PI * 2)), basic(color, opacity, true));
}
function groundDisc(r: number, color: string, opacity = 0.3): THREE.Mesh {
  const m = new THREE.Mesh(cachedGeometry(`aooni-splash-disc:${r}`, () => splashGeo(r, Math.PI * 2)), basic(color, opacity, true));
  m.rotation.x = -Math.PI / 2;
  return m;
}
/** 虛線預判點。 */
function dashDots(points: [number, number][], color = '#fde047'): THREE.Group {
  const g = new THREE.Group();
  points.forEach(([px, py], i) => {
    const d = new THREE.Mesh(cachedGeometry('aooni-dash-dot', () => new THREE.SphereGeometry(0.09, 10, 8)), basic(color, 0.75 - i * 0.05));
    d.position.set(px, py, -0.1);
    g.add(d);
  });
  return g;
}

// ── 效果生命週期（預備 delay → 出招 → 收招 fade）────────────────────────
interface Part {
  obj: THREE.Object3D; mats: THREE.Material[]; baseOpacity: number[];
  vx: number; vy: number; vz: number;
  spinX: number; spinY: number; spinZ: number;
  grow: number; delay: number; gravity: number;
  orbitR: number; orbitSpeed: number; orbitPhase: number; orbitCY: number;
  squashAmp: number; squashFreq: number;
}
class AooniEffect implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private parts: Part[] = [];
  private age = 0;
  private tickFns: ((t: number, dt: number) => void)[] = [];
  set onTick(fn: ((t: number, dt: number) => void) | null) { if (fn) this.tickFns.push(fn); }
  addTick(fn: (t: number, dt: number) => void): void { this.tickFns.push(fn); }
  constructor(private life: number) {}
  add(obj: THREE.Object3D, o: Partial<Omit<Part, 'obj' | 'mats' | 'baseOpacity'>> = {}): THREE.Object3D {
    const mats: THREE.Material[] = [];
    obj.traverse((n) => {
      if (n instanceof THREE.Mesh || n instanceof THREE.Sprite) {
        const ms = Array.isArray(n.material) ? n.material : [n.material];
        for (const m of ms) if (m.transparent || m instanceof THREE.SpriteMaterial) mats.push(m);
      }
    });
    this.group.add(obj);
    this.parts.push({
      obj, mats, baseOpacity: mats.map((m) => (m as THREE.MeshBasicMaterial).opacity ?? 1),
      vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0,
      spinX: o.spinX ?? 0, spinY: o.spinY ?? 0, spinZ: o.spinZ ?? 0,
      grow: o.grow ?? 0, delay: o.delay ?? 0, gravity: o.gravity ?? 0,
      orbitR: o.orbitR ?? 0, orbitSpeed: o.orbitSpeed ?? 0,
      orbitPhase: o.orbitPhase ?? 0, orbitCY: o.orbitCY ?? 0,
      squashAmp: o.squashAmp ?? 0, squashFreq: o.squashFreq ?? 0,
    });
    return obj;
  }
  update(dt: number): void {
    this.age += dt;
    const t = this.age;
    const fade = t > this.life * 0.78 ? Math.max(0, 1 - (t - this.life * 0.78) / (this.life * 0.22)) : 1;
    for (const p of this.parts) {
      const local = t - p.delay;
      p.obj.visible = local >= 0;
      if (local < 0) continue;
      p.vy -= p.gravity * dt;
      p.obj.position.x += p.vx * dt;
      p.obj.position.y += p.vy * dt;
      p.obj.position.z += p.vz * dt;
      if (p.orbitR > 0) {
        const a = p.orbitPhase + t * p.orbitSpeed;
        p.obj.position.x = Math.cos(a) * p.orbitR;
        p.obj.position.z = Math.sin(a) * p.orbitR * 0.5;
        p.obj.position.y = p.orbitCY + Math.sin(t * 5 + p.orbitPhase) * 0.1;
      }
      p.obj.rotation.x += p.spinX * dt;
      p.obj.rotation.y += p.spinY * dt;
      p.obj.rotation.z += p.spinZ * dt;
      if (p.grow !== 0) p.obj.scale.multiplyScalar(Math.max(0.2, 1 + p.grow * dt));
      if (p.squashAmp > 0) {
        const s = Math.sin(local * p.squashFreq) * p.squashAmp;
        const b = p.obj.userData.baseScale as number | undefined;
        if (b) p.obj.scale.set(b * (1 + s), b * (1 - s), b);
      }
      const intro = Math.min(1, local / 0.07);
      p.mats.forEach((m, i) => { (m as THREE.MeshBasicMaterial).opacity = p.baseOpacity[i] * fade * intro; });
    }
    for (const fn of this.tickFns) fn(t, dt);
    if (t >= this.life) this.finished = true;
  }
  dispose(): void { disposeEffectObject(this.group); this.parts = []; }
}
function eggAt(fx: AooniEffect, r: number, x: number, y: number, o: Partial<Omit<Part, 'obj' | 'mats' | 'baseOpacity'>> = {}): THREE.Group {
  const egg = makeAooniEggMesh(r);
  egg.position.set(x, y, 0.2);
  egg.userData.baseScale = r * 2;
  fx.add(egg, o);
  return egg;
}


// ── 專屬特效語言（不用通用噴粒子）────────────────────────────────────────
/** 黏液拉絲：兩點間拉長的黏絲 + 末端垂滴，越拉越細。 */
function slimeStrand(x1: number, y1: number, x2: number, y2: number, color = '#f7d038', thick = 0.055): THREE.Group {
  const g = new THREE.Group();
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const thread = new THREE.Mesh(cachedGeometry('aooni-slime-thread', () => new THREE.CapsuleGeometry(1, 1, 4, 10)), basic(color, 0.85));
  thread.scale.set(thick * 3.4, len / 2, thick * 3.4);
  thread.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.12);
  thread.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
  g.add(thread);
  const drop = new THREE.Mesh(cachedGeometry('aooni-slime-drop', () => new THREE.SphereGeometry(0.16, 12, 10)), basic(color, 0.9));
  drop.scale.set(1.15, 2.0, 1.15);
  drop.position.set(x2, y2 - 0.08, 0.12);
  g.add(drop);
  g.userData.thread = thread;
  return g;
}
/** 撕裂口：深色裂縫 + 兩側翻起的青色裂緣，停留不散。 */
function tearSlit(len = 2.2, color = TEAL): THREE.Group {
  const g = new THREE.Group();
  const slit = clawCrescent(len, '#0a1f1c');
  slit.scale.x = 0.55;
  g.add(slit);
  for (const sd of [-1, 1]) {
    const lip = clawCrescent(len * 0.96, color);
    lip.scale.x = 0.4;
    lip.position.x = sd * 0.13;
    lip.rotation.y = sd * 0.5;
    g.add(lip);
  }
  return g;
}
/** 凝視光束：眼球射出的半透明錐光。 */
function gazeBeam(len = 1.6, color = '#e879f9'): THREE.Mesh {
  const m = new THREE.Mesh(cachedGeometry('aooni-gaze-beam', () => new THREE.ConeGeometry(0.42, 1, 20, 1, true)), basic(color, 0.16, true));
  m.scale.y = len;
  return m;
}
/** 地面影子：扁橢圓深影（預警/門影/月影）。 */
function groundShadow(rx = 1, rz = 0.4, opacity = 0.5): THREE.Mesh {
  const m = new THREE.Mesh(cachedGeometry('aooni-ground-shadow', () => new THREE.CircleGeometry(1, 28)), basic('#0c0618', opacity));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  return m;
}
/** 地面裂紋：放射細線，靜止停留。 */
function crackLines(r = 0.9, color = GOLD, n = 6): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4;
    const seg = new THREE.Mesh(cachedGeometry('aooni-crack-seg', () => new THREE.BoxGeometry(1, 0.045, 0.03)), basic(color, 0.9));
    seg.scale.x = r * (0.6 + (i % 3) * 0.22);
    seg.position.set(Math.cos(a) * seg.scale.x * 0.42, 0.02, Math.sin(a) * seg.scale.x * 0.3);
    seg.rotation.y = -a;
    g.add(seg);
  }
  return g;
}
/** 塵土：低扁柔團，慢慢擴散下沉，不噴。 */
function dustPuff(r = 0.6, color = '#a8a29e'): THREE.Mesh {
  const m = new THREE.Mesh(cachedGeometry('aooni-dust-puff', () => new THREE.SphereGeometry(1, 16, 10)), basic(color, 0.34));
  m.scale.set(r, r * 0.34, r * 0.6);
  return m;
}
/** 電弧段：細折線段，逐幀跳動重組。 */
function arcSeg(color = GOLD): THREE.Mesh {
  return new THREE.Mesh(cachedGeometry('aooni-arc-seg', () => new THREE.BoxGeometry(1, 0.045, 0.045)), basic(color, 0.95, true));
}
/** 月光束：梯形光幕。 */
function moonShaft(wTop = 0.9, wBot = 1.7, h = 3.2, color = '#fca5a5'): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-wTop / 2, h / 2); shape.lineTo(wTop / 2, h / 2);
  shape.lineTo(wBot / 2, -h / 2); shape.lineTo(-wBot / 2, -h / 2); shape.closePath();
  return new THREE.Mesh(new THREE.ShapeGeometry(shape), basic(color, 0.2, true));
}

/** 預覽圖式乾淨厚弧：飽和主弧 + 白芯，貼著動作走，一下消失。 */
function cleanArc(len = 2.6, color = TEAL, width = 1): THREE.Group {
  const g = new THREE.Group();
  const outer = clawCrescent(len, color);
  outer.scale.x = 1.15 * width;
  g.add(outer);
  const core = clawCrescent(len * 0.92, '#ffffff');
  core.scale.x = 0.42 * width;
  core.position.set(0.1, 0, 0.09);
  g.add(core);
  return g;
}
/** 命中小星：只在接觸點，小而準。 */
function hitStar(r = 0.42, color = GOLD): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i % 2 === 0 ? r : r * 0.34;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
  }
  shape.closePath();
  return new THREE.Mesh(new THREE.ShapeGeometry(shape), basic(color, 0.98, true));
}
/**
 * 鬼手伸出：平移伸出（不旋轉）+ 手指張開→抓握→放開。
 * from→to 平移，orientation 固定；curl 峰值在伸到最遠時。
 */
function animateHandReach(
  fx: AooniEffect, hand: THREE.Group,
  from: [number, number], to: [number, number],
  delay = 0, dur = 0.5, curl = 0.85,
): void {
  const joints = (hand.userData.joints as THREE.Group[] | undefined) ?? [];
  hand.position.x = from[0]; hand.position.y = from[1];
  fx.addTick((t) => {
    const p = Math.min(1, Math.max(0, (t - delay) / dur));
    const ease = 1 - Math.pow(1 - p, 3);
    const retract = p > 0.72 ? (p - 0.72) / 0.28 : 0;
    const reach = ease * (1 - retract * 0.55);
    hand.position.x = from[0] + (to[0] - from[0]) * reach;
    hand.position.y = from[1] + (to[1] - from[1]) * reach;
    const grip = Math.sin(Math.min(1, p * 1.15) * Math.PI) * curl;
    for (const j of joints) j.rotation.x = (j.userData.baseCurl as number) + grip;
  });
}

// ── 貼圖特效 v2：跟動作咬合，不再是放大淡出的貼紙 ────────────────────────
// 牧師自審 v1 不行：整張圖貼上去放大淡出、浮在空中、時機對不上判定幀。
// v2 做法（照大亂鬥）：
//  1. Shader 擦除顯現（reveal wipe）：爪痕沿揮擊方向「劃」出來，雷柱沿
//     長度「竄」出來，邊緣有亮 rim，不是整張同時出現。
//  2. 頂點彎曲（bend）：貼圖平面沿動作弧線彎，揮擊時弧度跟著手走。
//  3. 軌跡綁錨點：鬼手真的揮（樞軸弧線+手指抓握），爪痕貼圖掛在同一
//     樞軸上延遲跟隨；黏液絲從手拉到蛋出生點再彈斷；鬼火拖尾沿分身
//     路徑逐顆留下、逐顆熄滅。
//  4. 節奏同步判定幀：預備期小而暗（anticipation），active 幀瞬間爆開
//     （2-4 幀 scale pop + reveal），收招溶解縮小。命中效果另外在
//     createAooniHitVfx，真的打中才在接觸點爆。
//  5. 尺寸收 ~30%，不擋角色。
type SpriteName = 'claw' | 'thunder' | 'ghostfire' | 'slime' | 'eye' | 'bloodmoon' | 'laughwave' | 'barrier' | 'smoke';
const spriteTexCache = new Map<SpriteName, THREE.Texture>();
function spriteTexture(name: SpriteName): THREE.Texture {
  let tex = spriteTexCache.get(name);
  if (!tex) {
    const url = `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/vfx/aooni-${name}.png`;
    tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    spriteTexCache.set(name, tex);
  }
  return tex;
}

/** 開局前把本場青鬼特效貼圖先載入快取，避免首放招才下載。 */
export function preloadAooniVfxTextures(): void {
  const names: SpriteName[] = ['claw', 'thunder', 'ghostfire', 'slime', 'eye', 'bloodmoon', 'laughwave', 'barrier', 'smoke'];
  for (const name of names) spriteTexture(name);
}

interface SpriteUniforms {
  uMap: { value: THREE.Texture };
  uOpacity: { value: number };
  uReveal: { value: number };   // 0 全隱 → 1 全顯，沿 uAxis 擦除顯現
  uAxis: { value: number };     // 0 = uv.x，1 = uv.y
  uBend: { value: number };     // 頂點彎曲量
  uDissolve: { value: number }; // 0 完整 → 1 從外緣溶掉
  uTint: { value: THREE.Color };
  uBright: { value: number };
}
const SPRITE_VERT = /* glsl */`
  uniform float uBend;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float cx = uv.x - 0.5;
    p.z += sin(uv.x * 3.14159) * uBend;
    p.y += uBend * 0.55 * (cx * cx * 4.0 - 0.34);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const SPRITE_FRAG = /* glsl */`
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uAxis;
  uniform float uDissolve;
  uniform vec3 uTint;
  uniform float uBright;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float along = mix(vUv.x, vUv.y, uAxis);
    float wipe = 1.0 - smoothstep(uReveal - 0.16, uReveal + 0.02, along);
    float rim = smoothstep(uReveal - 0.2, uReveal - 0.05, along)
              * (1.0 - smoothstep(uReveal - 0.05, uReveal + 0.03, along));
    float d = distance(vUv, vec2(0.5)) * 1.42;
    float erode = 1.0 - smoothstep(1.0 - uDissolve - 0.25, 1.0 - uDissolve + 0.05, d);
    float a = tex.a * uOpacity * wipe * erode;
    if (a < 0.004) discard;
    vec3 col = tex.rgb * uTint * uBright + rim * tex.rgb * 1.6 * step(0.01, uReveal) * step(uReveal, 0.99);
    gl_FragColor = vec4(col, a);
  }`;

/** 貼圖平面（shader 版）：分段平面可彎曲，uniform 存 userData.u。 */
function fxSprite(name: SpriteName, w: number, h = w, tint = '#ffffff', bright = 1.12): THREE.Mesh {
  const uniforms: SpriteUniforms = {
    uMap: { value: spriteTexture(name) },
    uOpacity: { value: 0 },
    uReveal: { value: 1 },
    uAxis: { value: 0 },
    uBend: { value: 0 },
    uDissolve: { value: 0 },
    uTint: { value: new THREE.Color(tint) },
    uBright: { value: bright },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: SPRITE_VERT,
    fragmentShader: SPRITE_FRAG,
    transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(
    cachedGeometry('aooni-fx-plane-seg', () => new THREE.PlaneGeometry(1, 1, 24, 12)),
    mat,
  );
  m.scale.set(w, h, 1);
  m.userData.u = uniforms;
  m.userData.baseW = w;
  m.userData.baseH = h;
  m.visible = false;
  return m;
}
const U = (m: THREE.Mesh): SpriteUniforms => m.userData.u as SpriteUniforms;

// ── 軌跡系統：keyframe 綁錨點，預備→爆發→收招 ────────────────────────────
type Ease = 'lin' | 'out' | 'in' | 'io' | 'pop';
const EASES: Record<Ease, (p: number) => number> = {
  lin: (p) => p,
  out: (p) => 1 - Math.pow(1 - p, 3),
  in: (p) => p * p * p,
  io: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
  pop: (p) => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2), // overshoot
};
interface Key {
  t: number; x?: number; y?: number; z?: number; rot?: number;
  sx?: number; sy?: number; op?: number; reveal?: number; bend?: number;
  dissolve?: number; ease?: Ease;
}
/**
 * 把貼圖綁在 keyframe 軌跡上。x/y 是相對 fx 原點（角色）的錨點位置，
 * sx/sy 是相對基準尺寸的倍率。第一個 key 之前隱形。
 */
function track(fx: AooniEffect, m: THREE.Mesh, keys: Key[]): THREE.Mesh {
  fx.add(m, {});
  const bw = m.userData.baseW as number;
  const bh = m.userData.baseH as number;
  const flip = m.userData.flip as number | undefined ?? 1;
  const filled = keys.map((k, i) => ({
    t: k.t,
    x: k.x ?? keys.slice(0, i).reverse().find((q) => q.x !== undefined)?.x ?? 0,
    y: k.y ?? keys.slice(0, i).reverse().find((q) => q.y !== undefined)?.y ?? 0,
    z: k.z ?? 0.25,
    rot: k.rot ?? keys.slice(0, i).reverse().find((q) => q.rot !== undefined)?.rot ?? 0,
    sx: k.sx ?? 1, sy: k.sy ?? k.sx ?? 1,
    op: k.op ?? 0.95, reveal: k.reveal ?? 1, bend: k.bend ?? 0,
    dissolve: k.dissolve ?? 0, ease: k.ease ?? 'out',
  }));
  fx.addTick((t) => {
    if (t < filled[0].t) { m.visible = false; return; }
    let i = filled.length - 1;
    while (i > 0 && filled[i].t > t) i--;
    const a = filled[i];
    const b = filled[Math.min(i + 1, filled.length - 1)];
    const span = Math.max(1e-5, b.t - a.t);
    const p = i >= filled.length - 1 ? 1 : Math.min(1, (t - a.t) / span);
    const e = EASES[b.ease](p);
    const L = (u: number, v: number) => u + (v - u) * e;
    m.visible = true;
    m.position.set(L(a.x, b.x), L(a.y, b.y), L(a.z, b.z));
    m.rotation.z = L(a.rot, b.rot);
    m.scale.set(flip * bw * L(a.sx, b.sx), bh * L(a.sy, b.sy), 1);
    const u = U(m);
    u.uOpacity.value = L(a.op, b.op);
    u.uReveal.value = L(a.reveal, b.reveal);
    u.uBend.value = L(a.bend, b.bend);
    u.uDissolve.value = L(a.dissolve, b.dissolve);
    if (u.uOpacity.value <= 0.01) m.visible = false;
  });
  return m;
}
/** 命中爆發軌跡：接觸點瞬間 pop（3 幀）→ 溶解縮小，真的打中才出現。 */
function burstKeys(x: number, y: number, rot: number, at = 0, size = 1): Key[] {
  return [
    { t: at, x, y, rot, sx: 0.25 * size, sy: 0.25 * size, op: 0, reveal: 0.25 },
    { t: at + 0.05, sx: 1.12 * size, sy: 1.12 * size, op: 1, reveal: 1, ease: 'pop' },
    { t: at + 0.12, sx: 1.0 * size, sy: 1.0 * size, op: 0.95, ease: 'out' },
    { t: at + 0.3, sx: 0.82 * size, sy: 0.82 * size, op: 0, dissolve: 0.85, ease: 'in' },
  ];
}

/** 鬼手樞軸揮擊：手繞肩膀弧線掃過，手指在最遠點抓握。回傳手的位置函數。 */
function handSwing(
  fx: AooniEffect, f: number, pivot: [number, number], radius: number,
  fromAng: number, toAng: number, t0: number, t1: number, scale = 0.8,
): (t: number) => { x: number; y: number; ang: number } {
  const hand = ghostHand(scale);
  hand.rotation.z = f * -0.5;
  fx.add(hand, {});
  const joints = (hand.userData.joints as THREE.Group[] | undefined) ?? [];
  const posAt = (t: number) => {
    const p = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    // 預備後拉（前 35% 慢）→ 爆發掃過（ease-out）→ 收招停住
    const e = p < 0.35 ? -0.12 * Math.sin((p / 0.35) * Math.PI * 0.5)
      : -0.12 + 1.12 * (1 - Math.pow(1 - (p - 0.35) / 0.65, 3));
    const ang = fromAng + (toAng - fromAng) * e;
    return { x: pivot[0] + Math.cos(ang) * radius * f, y: pivot[1] + Math.sin(ang) * radius, ang };
  };
  fx.addTick((t) => {
    const { x, y, ang } = posAt(t);
    hand.visible = t >= t0 - 0.12 && t <= t1 + 0.18;
    hand.position.set(x, y, 0.35);
    hand.rotation.z = f * (-0.5) + (ang - Math.PI / 2) * 0.7 * f;
    const p = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const grip = Math.sin(Math.min(1, Math.max(0, (p - 0.3) / 0.7)) * Math.PI) * 0.9;
    for (const j of joints) j.rotation.x = (j.userData.baseCurl as number) + grip;
  });
  return posAt;
}
/** 沿手弧線延遲跟隨的爪痕 keyframe：位置=手位置（延遲 lag 秒），reveal 劃出。 */
function clawTrailKeys(
  posAt: (t: number) => { x: number; y: number; ang: number },
  f: number, t0: number, t1: number, lag: number, size = 1,
): Key[] {
  const keys: Key[] = [];
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const t = t0 + ((t1 - t0) * i) / steps;
    const p = posAt(Math.max(t0, t - lag));
    const prog = i / steps;
    keys.push({
      t, x: p.x + f * 0.85, y: p.y + 0.1, z: 0.55, rot: f * (p.ang - 1.9),
      sx: size * (0.8 + prog * 0.45), sy: size * (0.85 + prog * 0.35),
      op: prog < 0.18 ? prog / 0.18 * 0.95 : 0.97,
      reveal: Math.min(1, 0.2 + prog * 1.8), bend: 0.5 * (1 - prog * 0.5),
      ease: 'lin',
    });
  }
  const end = posAt(t1);
  keys.push({ t: t1 + 0.16, x: end.x + f * 0.8, y: end.y, sx: size * 1.05, sy: size * 1.05, op: 0, dissolve: 0.8, ease: 'in' });
  return keys;
}

// ── 15 招逐招（軌跡綁判定幀；幀數/60 = 秒）───────────────────────────────
export function createAooniVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  const f = facing >= 0 ? 1 : -1;
  let fx: AooniEffect;
  const spr = (name: SpriteName, w: number, h = w, tint = '#ffffff', bright = 1.12, axis = 0) => {
    const m = fxSprite(name, w, h, tint, bright);
    m.userData.flip = f;
    U(m).uAxis.value = axis;
    return m;
  };
  switch (style) {
    case 'aooni_naidan_bounce': { // 1 鬼手擠蛋（spawn 10f=0.17）黏液絲拉伸彈斷
      fx = new AooniEffect(0.62);
      const hand = ghostHand(0.72);
      fx.add(hand, {});
      const joints = (hand.userData.joints as THREE.Group[] | undefined) ?? [];
      fx.addTick((t) => {
        const squeeze = t < 0.17 ? Math.sin((t / 0.17) * Math.PI * 0.5) : Math.max(0, 1 - (t - 0.17) / 0.15);
        hand.position.set(f * (0.55 + squeeze * 0.45), 0.95 + squeeze * 0.1, 0.35);
        hand.rotation.z = f * -0.9;
        hand.visible = t < 0.45;
        for (const j of joints) j.rotation.x = (j.userData.baseCurl as number) + squeeze * 1.1;
      });
      // 黏液絲：手→蛋出生點拉長，蛋射出瞬間彈斷溶解
      track(fx, spr('slime', 1.5, 1.35, '#fff3b0', 2.3), [
        { t: 0.05, x: f * 0.8, y: 0.95, rot: f * 0.15, sx: 0.3, sy: 1.0, op: 0, reveal: 0.3 },
        { t: 0.17, x: f * 1.05, y: 1.0, sx: 1.15, sy: 1.25, op: 0.97, reveal: 1, bend: 0.25, ease: 'out' },
        { t: 0.3, x: f * 1.7, y: 1.25, rot: f * 0.45, sx: 1.5, sy: 0.85, op: 0.7, bend: 0.5, ease: 'out' },
        { t: 0.45, x: f * 2.2, y: 1.45, sx: 1.2, sy: 0.25, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      break;
    }
    case 'aooni_oni_dash': { // 2 分身衝撞（spawn 12f=0.2）：鬼火沿路徑逐顆熄
      fx = new AooniEffect(0.85);
      const ghost = miniAooni(1.0, true);
      fx.add(ghost, {});
      const cloneX = (t: number) => f * (0.9 + Math.max(0, t - 0.2) * 16.5 * 0.55);
      fx.addTick((t) => {
        ghost.visible = t >= 0.12 && t < 0.62;
        const stretch = t < 0.2 ? 0.85 : 1.25;
        ghost.position.set(cloneX(t), 0.3, 0.1);
        ghost.scale.set(stretch, 2 - stretch, 1);
        ghost.rotation.z = f * -0.35;
      });
      for (let i = 0; i < 4; i++) {
        const at = 0.2 + i * 0.07;
        const px = f * (0.9 + i * 0.64);
        track(fx, spr('ghostfire', 1.5 - i * 0.18, 1.5 - i * 0.18, '#c4b5fd'), [
          { t: at, x: px, y: 0.35, rot: f * -1.2, sx: 0.5, sy: 0.8, op: 0, reveal: 0.3 },
          { t: at + 0.06, sx: 1.25, sy: 0.85, op: 0.9, reveal: 1, bend: 0.45, ease: 'pop' },
          { t: at + 0.34, x: px - f * 0.35, y: 0.55, sx: 0.8, sy: 1.15, op: 0, dissolve: 0.9, ease: 'in' },
        ]);
      }
      const txt = laughText('ヒヒ…', '#c084fc', 0.5);
      txt.position.set(0, 1.6, 0.3); fx.add(txt, { vy: 0.5 });
      break;
    }
    case 'aooni_sly_laugh_guard': { // 3 眼球從地底彈出（active 14f=0.23）笑波從嘴擴
      fx = new AooniEffect(1.0);
      for (let i = 0; i < 3; i++) {
        const at = 0.05 + i * 0.07;
        const ex = (i - 1) * 1.35;
        track(fx, spr('eye', 1.15 - i * 0.12, 1.15 - i * 0.12, '#f5d0fe'), [
          { t: at, x: ex, y: -0.55, sx: 0.8, sy: 0.15, op: 0, reveal: 0.4 },
          { t: at + 0.13, y: 0.3 + (i % 2) * 0.4, sx: 0.92, sy: 1.18, op: 0.97, reveal: 1, ease: 'pop' },
          { t: at + 0.24, sy: 1.0, op: 0.95, ease: 'out' },
          { t: 0.85, y: 0.15 + (i % 2) * 0.4, sx: 0.85, sy: 0.3, op: 0, dissolve: 0.7, ease: 'in' },
        ]);
      }
      track(fx, spr('laughwave', 1.9, 1.9, '#f0abfc'), [
        { t: 0.16, x: f * 0.45, y: 0.85, sx: 0.3, sy: 0.3, op: 0, reveal: 0.2 },
        { t: 0.23, x: f * 1.15, sx: 1.05, sy: 1.05, op: 0.95, reveal: 1, bend: 0.35, ease: 'pop' },
        { t: 0.55, x: f * 2.3, sx: 1.45, sy: 1.3, op: 0.35, bend: 0.6, ease: 'out' },
        { t: 0.8, x: f * 2.9, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      const txt = laughText('ヒヒヒ…', '#f0abfc', 0.8);
      txt.position.set(0, 1.7, 0.3); fx.add(txt, { vy: 0.45, delay: 0.2 });
      break;
    }
    case 'aooni_calf_kick': { // 12 鬼手低掃（active 15f=0.25）爪痕貼手+接觸金雷爆
      fx = new AooniEffect(0.8);
      const posAt = handSwing(fx, f, [f * 0.2, 1.6], 1.7, -2.2, -0.9, 0.02, 0.42, 0.85); // 樞軸在上，手低掃小腿高度
      track(fx, spr('claw', 2.0, 2.0, '#99f6e4'), clawTrailKeys(posAt, f, 0.08, 0.42, 0.045, 0.9));
      track(fx, spr('thunder', 0.62, 1.5, '#fef08a', 1.9), burstKeys(f * 1.85, -0.05, f * 0.3, 0.25, 0.9));
      const txt = laughText('打小腿啦！', '#fde047', 0.65);
      txt.position.set(f * 1.6, 1.0, 0.4); fx.add(txt, { vy: 0.8, delay: 0.25 });
      break;
    }
    case 'aooni_naidan_orbit': { // 21 三蛋環繞，鬼火尾貼切線、依深度縮放
      fx = new AooniEffect(1.15);
      const eggs: THREE.Group[] = [];
      const tails: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const tail = spr('ghostfire', 0.8, 0.8, '#c4b5fd');
        tail.userData.flip = 1;
        fx.add(tail, {}); tails.push(tail);
        const egg = makeAooniEggMesh(0.5);
        fx.add(egg, { delay: i * 0.06 }); eggs.push(egg);
      }
      fx.addTick((t) => {
        const intro = Math.min(1, t / 0.25);
        const ease = 1 - Math.pow(1 - intro, 3);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + t * 5.2;
          const px = Math.cos(a) * 1.5 * ease;
          const py = 0.35 + Math.sin(a) * 0.58 * ease;
          const depth = Math.sin(a);
          eggs[i].position.set(px, py, 0.28 + depth * 0.4);
          eggs[i].scale.setScalar((0.68 + depth * 0.08) * (0.5 + ease * 0.5));
          const pa = a - 0.5;
          const tail = tails[i];
          tail.visible = ease > 0.35;
          tail.position.set(Math.cos(pa) * 1.5 * ease, 0.35 + Math.sin(pa) * 0.58 * ease, 0.1 + Math.sin(pa) * 0.38);
          tail.rotation.z = pa + Math.PI / 2 + 0.6;
          const ts = 0.75 + Math.sin(pa) * 0.2;
          tail.scale.set(ts, ts * 1.5, 1);
          U(tail).uOpacity.value = (0.35 + (Math.sin(pa) * 0.5 + 0.5) * 0.55) * ease;
          U(tail).uBend.value = 0.55;
          U(tail).uReveal.value = 1;
        }
      });
      break;
    }
    case 'aooni_oni_claw': { // 13 鬼手大揮（active 17f=0.28）雙層爪痕延遲跟隨
      fx = new AooniEffect(0.85);
      const posAt = handSwing(fx, f, [f * 0.25, 0.85], 1.7, 2.35, -0.15, 0.05, 0.42, 0.95);
      track(fx, spr('claw', 2.9, 2.9, '#a5f3fc', 1.3), clawTrailKeys(posAt, f, 0.12, 0.42, 0.04, 1));
      track(fx, spr('claw', 1.9, 1.9, '#5eead4', 1.0), clawTrailKeys(posAt, f, 0.16, 0.46, 0.09, 0.8));
      break;
    }
    case 'aooni_eerie_pounce': { // 31 煙門開→探頭咬（active 16f=0.27）爪痕劃出
      fx = new AooniEffect(0.95);
      track(fx, spr('smoke', 2.3, 2.3, '#a78bfa', 0.95), [
        { t: 0, x: f * 1.35, y: 0.5, sx: 0.4, sy: 0.7, op: 0, reveal: 0.3 },
        { t: 0.14, sx: 1.05, sy: 1.1, op: 0.85, reveal: 1, ease: 'pop' },
        { t: 0.4, sx: 1.3, sy: 1.25, op: 0.4, bend: 0.4, ease: 'out' },
        { t: 0.75, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      track(fx, spr('eye', 1.0, 1.0, '#f5d0fe'), [
        { t: 0.06, x: f * 1.35, y: 0.95, sx: 0.3, sy: 0.1, op: 0 },
        { t: 0.16, sx: 1, sy: 1.1, op: 0.95, ease: 'pop' },
        { t: 0.3, sx: 0.9, sy: 0.2, op: 0, ease: 'in' },
      ]);
      const head = miniAooni(1.2);
      fx.add(head, {});
      fx.addTick((t) => {
        const p = Math.min(1, Math.max(0, (t - 0.16) / 0.22));
        const e = 1 - Math.pow(1 - p, 3);
        const back = t > 0.55 ? Math.min(1, (t - 0.55) / 0.25) : 0;
        head.visible = t >= 0.16 && t < 0.85;
        head.position.set(f * (1.15 + e * 0.95 - back * 0.7), 0.45 + Math.sin(e * Math.PI) * 0.25, 0.3);
        head.scale.set(1.2 * (1 + e * 0.18), 1.2 * (1 - e * 0.1), 1.2);
        head.rotation.z = f * (-0.1 - e * 0.3);
      });
      track(fx, spr('claw', 1.7, 1.7, '#c4b5fd'), [
        { t: 0.2, x: f * 1.9, y: 0.75, rot: f * 0.9, sx: 0.4, sy: 0.7, op: 0, reveal: 0.1, bend: 0.6 },
        { t: 0.27, x: f * 2.45, y: 0.4, rot: f * 0.25, sx: 1.05, sy: 1.0, op: 0.95, reveal: 1, bend: 0.35, ease: 'out' },
        { t: 0.5, x: f * 2.75, y: 0.3, op: 0, dissolve: 0.85, ease: 'in' },
      ]);
      break;
    }
    case 'aooni_thunder_thrust': { // 23 蓄力吸入→細亮分叉雷貼身竄出（spawn 14f=0.23）
      fx = new AooniEffect(0.9);
      // 蓄力吸入：三顆電火從外圍螺旋縮進身體，越吸越亮
      for (let i = 0; i < 3; i++) {
        const a0 = i * 2.1;
        track(fx, spr('thunder', 0.55, 1.05, '#ffe98a', 2.1, 1), [
          { t: 0, x: Math.cos(a0) * 1.5, y: 0.85 + Math.sin(a0) * 0.9, rot: a0, sx: 1.15, sy: 1.15, op: 0, reveal: 0.5 },
          { t: 0.1, x: Math.cos(a0 + 2.4) * 0.85, y: 0.9 + Math.sin(a0 + 2.4) * 0.55, rot: a0 + 2.4, sx: 0.8, sy: 0.8, op: 0.95, reveal: 1, bend: 0.6, ease: 'io' },
          { t: 0.22, x: f * 0.35, y: 0.95, rot: a0 + 4.8, sx: 0.28, sy: 0.28, op: 1, ease: 'in' },
          { t: 0.26, op: 0, dissolve: 0.5, ease: 'in' },
        ]);
      }
      // 身體蓄電亮點：吸滿瞬間最亮，雷竄出後熄
      track(fx, spr('ghostfire', 1.15, 1.15, '#fef9c3', 2.1), [
        { t: 0.05, x: f * 0.3, y: 0.9, sx: 0.35, sy: 0.35, op: 0 },
        { t: 0.22, sx: 0.85, sy: 0.85, op: 0.95, reveal: 1, ease: 'in' },
        { t: 0.27, sx: 1.25, sy: 1.25, op: 1, ease: 'pop' },
        { t: 0.45, sx: 0.7, sy: 0.7, op: 0, dissolve: 0.8, ease: 'in' },
      ]);
      // 主雷：細（寬 0.8）亮（1.95）分叉貼圖，從身體沿突刺方向竄出
      const bolt = spr('thunder', 1.15, 3.1, '#fff7cc', 2.4, 1);
      track(fx, bolt, [
        { t: 0.2, x: f * 0.45, y: 1.0, rot: f * -0.5, sx: 0.7, sy: 0.3, op: 0, reveal: 0.05, bend: 0.15 },
        { t: 0.27, x: f * 1.05, y: 1.35, sx: 1.0, sy: 1.08, op: 1, reveal: 1, bend: 0.3, ease: 'out' },
        { t: 0.42, x: f * 2.25, y: 2.05, sx: 0.85, sy: 1.0, op: 0.85, bend: 0.45, ease: 'out' },
        { t: 0.6, x: f * 3.1, y: 2.6, sx: 0.6, sy: 0.85, op: 0, dissolve: 0.85, ease: 'in' },
      ]);
      // 兩道分叉副雷：更細、角度張開、延遲竄
      for (const [dy, drot, delay] of [[-0.55, -0.95, 0.03], [0.5, -0.08, 0.06]] as const) {
        const fork = spr('thunder', 0.6, 2.0, '#ffe98a', 2.1, 1);
        track(fx, fork, [
          { t: 0.23 + delay, x: f * 0.8, y: 1.2 + dy * 0.4, rot: f * drot, sx: 0.7, sy: 0.3, op: 0, reveal: 0.05 },
          { t: 0.31 + delay, x: f * 1.7, y: 1.65 + dy, sx: 1.0, sy: 1.05, op: 0.95, reveal: 1, bend: 0.4, ease: 'out' },
          { t: 0.55 + delay, x: f * 2.7, y: 2.2 + dy * 1.3, op: 0, dissolve: 0.9, ease: 'in' },
        ]);
      }
      fx.addTick((t) => { // 電光閃爍+位置微抖：active 期高頻，不是平滑淡出
        if (t > 0.23 && t < 0.52) {
          U(bolt).uBright.value = 2.4 + Math.sin(t * 170) * 0.6;
          bolt.position.x += Math.sin(t * 230) * 0.03 * f;
        }
      });
      break;
    }
    case 'aooni_ceiling_drop': { // 32 地面影預警→墜落（active 22f=0.37）落地爆
      fx = new AooniEffect(1.0);
      track(fx, spr('smoke', 2.1, 0.95, '#6d28d9', 0.85), [
        { t: 0.02, x: f * 0.85, y: -0.72, sx: 0.35, sy: 0.5, op: 0, reveal: 0.4 },
        { t: 0.3, sx: 1.0, sy: 0.9, op: 0.75, reveal: 1, ease: 'io' },
        { t: 0.37, sx: 1.45, sy: 0.65, op: 0.9, ease: 'pop' },
        { t: 0.8, sx: 1.8, sy: 0.5, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      const clone = miniAooni(1.3);
      fx.add(clone, {});
      fx.addTick((t) => {
        const fall = Math.min(1, Math.max(0, (t - 0.14) / 0.23));
        const e = fall * fall;
        clone.visible = t >= 0.14 && t < 0.85;
        clone.position.set(f * 0.85, 2.9 - e * 2.55, 0.2);
        const squash = t >= 0.37 ? Math.max(0, 1 - (t - 0.37) / 0.12) : 0;
        clone.scale.set(1.3 * (1 + squash * 0.35), 1.3 * (1 - squash * 0.4), 1.3);
        clone.rotation.z = Math.PI + f * fall * 0.5;
      });
      track(fx, spr('ghostfire', 1.9, 1.9, '#a78bfa'), burstKeys(f * 0.85, 0.05, 0, 0.37, 1));
      break;
    }
    case 'aooni_laugh_corridor': { // 123 兩段推波（12f/26f）從身體兩側擴出
      fx = new AooniEffect(1.15);
      for (const [sx, at, size] of [[-1, 0.2, 0.85], [1, 0.43, 1.1]] as const) {
        const wave = spr('laughwave', 2.0, 2.0, '#f0abfc');
        wave.userData.flip = sx;
        track(fx, wave, [
          { t: at - 0.07, x: sx * 0.5, y: 0.8, sx: 0.3 * size, sy: 0.3 * size, op: 0, reveal: 0.15 },
          { t: at, x: sx * 1.35, sx: 1.0 * size, sy: 1.0 * size, op: 0.95, reveal: 1, bend: 0.4, ease: 'pop' },
          { t: at + 0.32, x: sx * 2.5, sx: 1.4 * size, sy: 1.25 * size, op: 0.3, bend: 0.65, ease: 'out' },
          { t: at + 0.55, x: sx * 3.1, op: 0, dissolve: 0.9, ease: 'in' },
        ]);
        track(fx, spr('eye', 0.95, 0.95, '#f5d0fe'), [
          { t: at - 0.1, x: sx * 1.9, y: 1.5, sx: 0.7, sy: 0.12, op: 0 },
          { t: at, sy: 1.1, op: 0.92, ease: 'pop' },
          { t: at + 0.3, sy: 0.15, op: 0, ease: 'in' },
        ]);
      }
      break;
    }
    case 'aooni_naidan_burst': { // 132 蛋膨脹抖動→爆（active 24f=0.4）黏液 pop
      fx = new AooniEffect(0.95);
      const egg = eggAt(fx, 0.58, f * 0.9, 0.55, {});
      fx.addTick((t) => {
        if (t < 0.4) {
          const swell = 1.22 * (1 + t * 0.85) * (1 + Math.sin(t * 60) * 0.05);
          egg.scale.set(swell, swell * 0.93, swell);
          egg.position.x = f * 0.9 + Math.sin(t * 70) * 0.03 * (t / 0.4);
          egg.visible = true;
        } else egg.visible = false;
      });
      track(fx, spr('slime', 2.4, 2.4, '#fff3b0', 2.3), burstKeys(f * 0.9, 0.55, f * 0.3, 0.4, 1.05));
      track(fx, spr('ghostfire', 1.4, 1.4, '#fde68a', 1.15), burstKeys(f * 0.9, 0.7, 0, 0.44, 0.85));
      const txt = laughText('ボンッ！', '#fde047', 0.55);
      txt.position.set(f * 0.9, 1.75, 0.4); fx.add(txt, { vy: 0.8, delay: 0.42 });
      break;
    }
    case 'aooni_oni_barrier': { // 213 結界由下往上長出（reflect 2f）呼吸+28f 脈衝
      fx = new AooniEffect(1.3);
      const dome = spr('barrier', 3.3, 2.85, '#99f6e4', 1.05, 1);
      track(fx, dome, [
        { t: 0.03, x: 0, y: 0.45, sx: 0.82, sy: 0.55, op: 0, reveal: 0.05 },
        { t: 0.16, sx: 1.0, sy: 1.04, op: 0.92, reveal: 1, ease: 'pop' },
        { t: 0.3, sx: 0.985, sy: 0.99, op: 0.85, ease: 'io' },
        { t: 0.47, sx: 1.06, sy: 1.05, op: 1, bend: 0.18, ease: 'pop' },
        { t: 0.85, sx: 1.0, sy: 1.0, op: 0.8, bend: 0, ease: 'io' },
        { t: 1.2, sx: 0.94, sy: 0.9, op: 0, dissolve: 0.8, ease: 'in' },
      ]);
      track(fx, spr('eye', 0.95, 0.95, '#ccfbf1'), [
        { t: 0.1, x: 0, y: 1.95, sx: 0.6, sy: 0.12, op: 0 },
        { t: 0.2, sy: 1.1, op: 0.92, ease: 'pop' },
        { t: 0.47, sx: 1.12, sy: 1.12, op: 1, ease: 'pop' },
        { t: 1.05, sy: 0.2, op: 0, ease: 'in' },
      ]);
      break;
    }
    case 'aooni_triple_naidan': { // 231 鬼手三連彈指（spawn 8/15/22f）黏液絲逐條彈斷
      fx = new AooniEffect(0.95);
      const hand = ghostHand(0.72);
      fx.add(hand, {});
      const joints = (hand.userData.joints as THREE.Group[] | undefined) ?? [];
      fx.addTick((t) => {
        const flicks = [0.13, 0.25, 0.37].reduce((acc, at) => acc + Math.max(0, 1 - Math.abs(t - at) / 0.07), 0);
        hand.position.set(f * (0.6 + flicks * 0.4), 1.0 + flicks * 0.15, 0.35);
        hand.rotation.z = f * (-0.9 + flicks * 0.35);
        hand.visible = t < 0.65;
        for (const j of joints) j.rotation.x = (j.userData.baseCurl as number) + flicks * 0.9;
      });
      [1.35, 0.95, 0.6].forEach((hy, i) => {
        const at = [0.13, 0.25, 0.37][i];
        track(fx, spr('slime', 1.35 - i * 0.12, 1.2, '#fff3b0', 2.3), [
          { t: at - 0.04, x: f * 0.95, y: hy, rot: f * (0.5 - i * 0.3), sx: 0.35, sy: 0.6, op: 0, reveal: 0.3 },
          { t: at + 0.05, x: f * 1.55, y: hy + 0.18, sx: 1.25, sy: 1.15, op: 0.97, reveal: 1, bend: 0.4, ease: 'out' },
          { t: at + 0.24, x: f * 2.5, y: hy + 0.35, sx: 1.5, sy: 0.35, op: 0.4, bend: 0.6, ease: 'out' },
          { t: at + 0.4, x: f * 3.1, op: 0, dissolve: 0.9, ease: 'in' },
        ]);
      });
      break;
    }
    case 'aooni_ghost_cross': { // 312 瞬移煙→雙爪 X 依序劃（13f/22f）
      fx = new AooniEffect(0.95);
      track(fx, spr('smoke', 1.8, 1.8, '#5eead4', 0.9), [
        { t: 0, x: 0, y: 0.5, sx: 0.5, sy: 0.8, op: 0, reveal: 0.4 },
        { t: 0.1, sx: 1.05, sy: 1.1, op: 0.8, reveal: 1, ease: 'pop' },
        { t: 0.42, sx: 1.35, sy: 1.3, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      const dx = f * 3.4;
      track(fx, spr('claw', 2.3, 2.3, '#5eead4'), [
        { t: 0.14, x: dx - f * 0.7, y: 1.35, rot: f * 1.1, sx: 0.45, sy: 0.7, op: 0, reveal: 0.08, bend: 0.6 },
        { t: 0.22, x: dx + f * 0.25, y: 0.55, rot: f * 0.55, sx: 1.05, sy: 1.0, op: 0.97, reveal: 1, bend: 0.35, ease: 'out' },
        { t: 0.55, op: 0.55, dissolve: 0.4, ease: 'io' },
        { t: 0.8, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      const cross = spr('claw', 2.3, 2.3, '#f0abfc');
      cross.userData.flip = -f;
      track(fx, cross, [
        { t: 0.3, x: dx + f * 0.7, y: 1.35, rot: f * -1.1, sx: 0.45, sy: 0.7, op: 0, reveal: 0.08, bend: 0.6 },
        { t: 0.37, x: dx - f * 0.25, y: 0.55, rot: f * -0.55, sx: 1.1, sy: 1.05, op: 0.97, reveal: 1, bend: 0.35, ease: 'out' },
        { t: 0.68, op: 0.5, dissolve: 0.45, ease: 'io' },
        { t: 0.9, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      const txt = laughText('ヒヒッ', '#5eead4', 0.5);
      txt.position.set(dx, 2.0, 0.4); fx.add(txt, { vy: 0.7, delay: 0.37 });
      break;
    }
    case 'aooni_descent_ult': { // 321 血月升起→巨頭俯衝咬（active 22f=0.37）
      fx = new AooniEffect(1.3);
      track(fx, spr('bloodmoon', 3.3, 3.0, '#fda4af', 1.05), [
        { t: 0, x: f * 1.5, y: 1.7, sx: 0.72, sy: 0.72, op: 0, reveal: 0.35 },
        { t: 0.3, y: 2.45, sx: 1.0, sy: 1.0, op: 0.94, reveal: 1, ease: 'io' },
        { t: 0.85, y: 2.6, sx: 1.04, sy: 1.04, op: 0.9, ease: 'io' },
        { t: 1.2, op: 0, dissolve: 0.85, ease: 'in' },
      ]);
      const head = miniAooni(1.75);
      fx.add(head, {});
      fx.addTick((t) => {
        const p = Math.min(1, Math.max(0, (t - 0.18) / 0.2));
        const e = p * p;
        const back = t > 0.62 ? Math.min(1, (t - 0.62) / 0.3) : 0;
        head.visible = t >= 0.18 && t < 1.05;
        head.position.set(f * (0.7 + e * 0.95 - back * 0.5), 2.15 - e * 1.25 + back * 0.7, 0.35);
        head.scale.set(1.75 * (1 + e * 0.15), 1.75 * (1 - e * 0.08), 1.75);
        head.rotation.z = f * (-0.15 - e * 0.35 + back * 0.3);
      });
      track(fx, spr('laughwave', 2.0, 2.0, '#fda4af'), [
        { t: 0.3, x: f * 1.3, y: 0.95, sx: 0.3, sy: 0.3, op: 0, reveal: 0.15 },
        { t: 0.37, x: f * 1.95, y: 0.8, sx: 1.05, sy: 1.05, op: 0.95, reveal: 1, bend: 0.4, ease: 'pop' },
        { t: 0.75, x: f * 2.9, sx: 1.45, sy: 1.3, op: 0.3, bend: 0.65, ease: 'out' },
        { t: 1.0, x: f * 3.4, op: 0, dissolve: 0.9, ease: 'in' },
      ]);
      const txt = laughText('ヒヒヒ！！', '#fda4af', 0.62);
      txt.position.set(f * 1.1, 3.15, 0.4); fx.add(txt, { vy: 0.5, delay: 0.37 });
      break;
    }
    default:
      return null;
  }
  // skill_cast 原點在胸口（f.y+1.0），本檔軌跡以腳底為基準，整體下移對齊
  fx.group.position.set(x, y - 0.65, 0);
  return fx;
}

/**
 * 命中爆發（真的打中才爆）：接觸點貼圖 pop，方向沿擊飛方向，
 * 每招專屬貼圖/顏色，0.32 秒溶解消失，不擋角色。
 */
export function createAooniHitVfx(
  skillId: string | null, x: number, y: number, dirX: number, dirY: number, tier: number,
): BespokeVfxEffect {
  const fx = new AooniEffect(0.38);
  const ang = Math.atan2(dirY, dirX);
  const size = 0.85 + tier * 0.18;
  const conf: Record<string, [SpriteName, string, number]> = {
    '1': ['slime', '#ffe066', 1.15], '2': ['ghostfire', '#5eead4', 1.25],
    '3': ['eye', '#f0abfc', 1.0], '12': ['thunder', '#fde68a', 1.1],
    '21': ['slime', '#ffe066', 1.0], '13': ['claw', '#a5f3fc', 1.45],
    '31': ['claw', '#c4b5fd', 1.25], '23': ['thunder', '#fef08a', 1.35],
    '32': ['ghostfire', '#a78bfa', 1.4], '123': ['laughwave', '#f0abfc', 1.2],
    '132': ['slime', '#ffe066', 1.55], '213': ['barrier', '#99f6e4', 1.2],
    '231': ['slime', '#ffe066', 1.1], '312': ['claw', '#5eead4', 1.45],
    '321': ['bloodmoon', '#fda4af', 1.6],
  };
  const [name, tint, w] = conf[skillId ?? ''] ?? ['ghostfire', '#c4b5fd', 1.15];
  const m = fxSprite(name, w * size, w * size, tint, 1.3);
  m.userData.flip = dirX >= 0 ? 1 : -1;
  track(fx, m, [
    { t: 0, x: 0, y: 0, rot: ang * 0.55, sx: 0.28, sy: 0.28, op: 0, reveal: 0.2, bend: 0.5 },
    { t: 0.045, x: dirX * 0.22, y: dirY * 0.22, sx: 1.14, sy: 1.14, op: 1, reveal: 1, bend: 0.3, ease: 'pop' },
    { t: 0.11, x: dirX * 0.34, y: dirY * 0.34, sx: 1.0, sy: 1.0, op: 0.92, ease: 'out' },
    { t: 0.3, x: dirX * 0.55, y: dirY * 0.55 - 0.12, sx: 0.8, sy: 0.8, op: 0, dissolve: 0.88, ease: 'in' },
  ]);
  if (skillId === '23' || skillId === '12') { // 電招命中爆電花：三道細分叉雷放射
    for (let i = 0; i < 3; i++) {
      const spark = fxSprite('thunder', 0.34 * size, 1.5 * size, '#fef08a', 2.0);
      spark.userData.flip = dirX >= 0 ? 1 : -1;
      const sa = ang + (i - 1) * 0.85;
      track(fx, spark, [
        { t: 0.01, x: 0, y: 0, rot: sa - Math.PI / 2, sx: 0.6, sy: 0.25, op: 0, reveal: 0.1 },
        { t: 0.06, x: Math.cos(sa) * 0.4, y: Math.sin(sa) * 0.4, sx: 1.0, sy: 1.1, op: 1, reveal: 1, ease: 'pop' },
        { t: 0.22, x: Math.cos(sa) * 0.65, y: Math.sin(sa) * 0.65 - 0.1, op: 0, dissolve: 0.85, ease: 'in' },
      ]);
    }
  }
  fx.group.position.set(x, y, 0.45);
  return fx;
}
