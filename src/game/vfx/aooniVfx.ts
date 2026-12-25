import * as THREE from 'three';
import { BespokeVfxEffect, cachedGeometry, disposeEffectObject } from './pikaVfxHelpers';

/**
 * 青鬼第1部重做（卡比原則）：每招機制真不同、預備→出招→收招、
 * 特效小而準、打中才爆、不擋角色。模型精緻化：圓角形體、深紫描邊層、
 * 材質分層（啞光身/亮面眼/金屬金），禁用共用模板引擎。
 * 還原 218FS：奶蛋原圖 IMG-9523、奸笑凝視眼、打小腿鬼手、衝撞分身。
 */

const PURPLE = '#7c3aed';
const DEEP = '#2e1065';
const HOOD = '#4c1d95';
const TEAL = '#2dd4bf';
const GOLD = '#facc15';
const BLOOD = '#dc2626';
const SKIN = '#f9a8d4';
const OUTLINE = '#1e0a3c';

function std(color: string, opacity = 1, emissive = 0.1, rough = 0.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: emissive,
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
export function makeAooniEggMesh(r = 0.3): THREE.Group {
  const g = new THREE.Group();
  const geo = cachedGeometry('aooni-naidan-plane', () => new THREE.PlaneGeometry(1.0, 1.02));
  const outline = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: getNaidanTexture(), color: OUTLINE, transparent: true, alphaTest: 0.08,
    depthWrite: false, side: THREE.DoubleSide,
  }));
  outline.scale.setScalar(1.12);
  outline.position.z = 0.02;
  const face = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: getNaidanTexture(), transparent: true, alphaTest: 0.08,
    depthWrite: false, side: THREE.DoubleSide,
  }));
  face.position.z = 0.06;
  const crack = new THREE.Mesh(
    cachedGeometry('aooni-egg-crack', () => new THREE.TorusGeometry(0.46, 0.025, 6, 28)),
    std(PURPLE, 0.85, 0.3, 0.35),
  );
  crack.rotation.x = Math.PI / 2.4;
  crack.position.y = 0.06;
  g.add(outline, face, crack);
  g.scale.setScalar(r * 2);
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

/** 鬼手：圓掌+分節手指+青爪，描邊。 */
function ghostHand(scale = 0.9, color = PURPLE): THREE.Group {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(cachedGeometry('aooni-palm', () => new THREE.SphereGeometry(0.34, 20, 14)), std(color, 0.96, 0.2, 0.55));
  palm.scale.set(1, 1.12, 0.45);
  g.add(outlined(palm));
  const lens = [0.4, 0.53, 0.58, 0.5, 0.36];
  for (let i = 0; i < 5; i++) {
    const finger = new THREE.Group();
    finger.position.set((i - 2) * 0.17, 0.34, 0);
    const seg = new THREE.Mesh(cachedGeometry(`aooni-finger:${i}`, () => new THREE.CapsuleGeometry(0.068, lens[i], 4, 10)), std(color, 0.96, 0.2, 0.55));
    seg.position.y = lens[i] / 2;
    finger.add(outlined(seg, 1.12));
    const claw = new THREE.Mesh(cachedGeometry('aooni-claw-tip', () => new THREE.ConeGeometry(0.055, 0.24, 10)), std(TEAL, 0.97, 0.35, 0.3));
    claw.position.y = lens[i] + 0.14;
    finger.add(claw);
    finger.rotation.z = (i - 2) * -0.15;
    g.add(finger);
  }
  g.scale.setScalar(scale);
  return g;
}

/** 凝視眼：眼白+虹膜+瞳孔+高光，描邊。 */
function gazeEye(scale = 0.55): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.Mesh(cachedGeometry('aooni-gaze-white', () => new THREE.SphereGeometry(0.24, 20, 14)), std('#ede9fe', 0.97, 0.25, 0.35));
  white.scale.set(1.25, 0.8, 0.55);
  g.add(outlined(white));
  const iris = new THREE.Mesh(cachedGeometry('aooni-gaze-iris', () => new THREE.SphereGeometry(0.12, 16, 12)), std(PURPLE, 1, 0.4, 0.3));
  iris.position.z = 0.11; g.add(iris);
  const pupil = new THREE.Mesh(cachedGeometry('aooni-gaze-pupil', () => new THREE.SphereGeometry(0.055, 12, 8)), std('#0f0524', 1, 0.02, 0.3));
  pupil.position.z = 0.21; g.add(pupil);
  const glint = new THREE.Mesh(cachedGeometry('aooni-glint', () => new THREE.SphereGeometry(0.028, 8, 6)), basic('#ffffff', 0.95));
  glint.position.set(0.05, 0.06, 0.25); g.add(glint);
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
  shape.quadraticCurveTo(len * 0.3, 0, 0, len / 2);
  shape.quadraticCurveTo(len * 0.1, 0, 0, -len / 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 20 });
  return new THREE.Mesh(geo, std(color, 0.94, 0.45, 0.3));
}

/** 細金雷：分叉折線擠出（蓄力貫穿投射物）。 */
export function makeAooniBoltMesh(): THREE.Group {
  const g = new THREE.Group();
  const main = clawCrescent(1.5, GOLD);
  main.rotation.z = Math.PI / 2;
  g.add(main);
  const core = clawCrescent(1.1, '#fef9c3');
  core.rotation.z = Math.PI / 2; core.position.z = 0.05; core.scale.set(0.55, 1, 1);
  g.add(core);
  for (const s of [-1, 1]) {
    const branch = clawCrescent(0.55, GOLD);
    branch.position.set(-0.25, s * 0.28, 0);
    branch.rotation.z = Math.PI / 2 + s * 0.7;
    g.add(branch);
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
    const d = new THREE.Mesh(cachedGeometry('aooni-dash-dot', () => new THREE.SphereGeometry(0.055, 10, 8)), basic(color, 0.75 - i * 0.05));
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
  onTick: ((t: number, dt: number) => void) | null = null;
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
    this.onTick?.(t, dt);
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

// ── 15 招逐招（小而準）──────────────────────────────────────────────────
export function createAooniVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  const f = facing >= 0 ? 1 : -1;
  let fx: AooniEffect;
  switch (style) {
    case 'aooni_naidan_bounce': { // 1 虛線預判→小蛋甩出（實體蛋投射物渲染）
      fx = new AooniEffect(0.7);
      const pts: [number, number][] = [];
      for (let i = 0; i < 9; i++) { const tt = i * 0.09; pts.push([f * (1.0 + 15 * tt), 0.95 + 4.6 * tt - 4.2 * tt * tt]); }
      fx.add(dashDots(pts), {});
      const hand = ghostHand(0.75);
      hand.position.set(f * 0.55, 0.3, 0.2); hand.rotation.z = f * -0.8;
      fx.add(hand, { vx: f * 1.6, spinZ: f * -2 });
      break;
    }
    case 'aooni_oni_dash': { // 2 本體奸笑小字 + 分身殘影（分身投射物渲染）
      fx = new AooniEffect(0.75);
      const txt = laughText('ヒヒ…', '#c084fc', 0.55);
      txt.position.set(0, 1.55, 0.3);
      fx.add(txt, { vy: 0.5 });
      for (let j = 0; j < 3; j++) {
        const ghost = miniAooni(0.95, true);
        ghost.position.set(f * (0.7 + j * 0.8), 0.25, -0.15);
        ghost.rotation.z = f * -0.45;
        fx.add(ghost, { vx: f * 12, delay: 0.2 + j * 0.045 });
      }
      break;
    }
    case 'aooni_sly_laugh_guard': { // 3 眼球地面冒出盯人
      fx = new AooniEffect(1.05);
      for (let i = 0; i < 6; i++) {
        const ex = (i - 2.5) * 0.72;
        const eye = gazeEye(0.62 + (i % 2) * 0.14);
        eye.position.set(ex, -0.85, 0.15 - (i % 2) * 0.25);
        fx.add(eye, { vy: 1.5, delay: 0.08 + i * 0.07 });
        const mound = groundDisc(0.34, PURPLE, 0.4);
        mound.position.set(ex, -0.92, 0);
        fx.add(mound, { delay: i * 0.07 });
      }
      const txt = laughText('ヒヒヒ…', '#c084fc', 0.6);
      txt.position.set(0, 1.5, 0.3);
      fx.add(txt, { vy: 0.45, delay: 0.25 });
      break;
    }
    case 'aooni_calf_kick': { // 12 鬼手地面伸出拍小腿
      fx = new AooniEffect(0.85);
      const disc = groundDisc(0.85, PURPLE, 0.42);
      disc.position.set(f * 1.75, -0.92, 0);
      fx.add(disc, { grow: 0.7 });
      const hand = ghostHand(1.0);
      hand.position.set(f * 1.75, -0.95, 0.25);
      hand.rotation.z = f * 0.35;
      fx.add(hand, { vy: 3.4, delay: 0.14, spinZ: f * -2.6 });
      const txt = laughText('打小腿啦！', '#fde047', 0.55);
      txt.position.set(f * 1.75, 1.05, 0.4);
      fx.add(txt, { vy: 0.8, delay: 0.3 });
      for (let i = 0; i < 4; i++) {
        const shard = shellShard(0.18, PURPLE);
        shard.position.set(f * 1.75, -0.75, 0.1);
        fx.add(shard, { vx: (i - 1.5) * 1.9, vy: 3.2, gravity: 13, spinX: 7, delay: 0.3 });
      }
      break;
    }
    case 'aooni_naidan_orbit': { // 21 三小蛋環繞護衛
      fx = new AooniEffect(1.1);
      for (let i = 0; i < 3; i++) {
        const egg = makeAooniEggMesh(0.3);
        egg.userData.baseScale = 0.6;
        fx.add(egg, { orbitR: 1.45, orbitSpeed: 7.5, orbitPhase: (i / 3) * Math.PI * 2, orbitCY: 0.3, squashAmp: 0.06, squashFreq: 20 });
      }
      const rim = ringMesh(1.45, 0.03, TEAL, 0.35);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.3;
      fx.add(rim, {});
      break;
    }
    case 'aooni_oni_claw': { // 13 聲先到、爪痕延遲顯形
      fx = new AooniEffect(0.8);
      const hand = ghostHand(0.95);
      hand.position.set(f * 0.45, 0.65, 0.2); hand.rotation.z = f * -1.2;
      fx.add(hand, { vx: f * 2.5, spinZ: f * -2.2 });
      for (let i = 0; i < 3; i++) {
        const claw = clawCrescent(1.7 - i * 0.15, i === 1 ? PURPLE : TEAL);
        claw.position.set(f * (2.0 + i * 0.22), 0.7 + (i - 1) * 0.5, 0.12 - i * 0.08);
        claw.rotation.z = f > 0 ? -0.45 : Math.PI + 0.45;
        fx.add(claw, { vx: f * 4.5, delay: 0.27 + i * 0.04 });
      }
      break;
    }
    case 'aooni_eerie_pounce': { // 31 小門縫探頭咬
      fx = new AooniEffect(0.95);
      const { group: door, hinge } = mansionDoor(1.45, 2.25);
      door.position.set(f * 1.55, -0.95, -0.35);
      door.rotation.y = f * -0.18;
      fx.add(door, {});
      const head = miniAooni(0.95);
      head.position.set(f * 1.35, 0.35, 0.15);
      head.rotation.z = f * -0.25;
      fx.add(head, { vx: f * 2.6, delay: 0.22, squashAmp: 0.05, squashFreq: 20 });
      head.userData.baseScale = 0.95;
      fx.onTick = (t) => { hinge.rotation.y = f * Math.min(0.85, Math.max(0, (t - 0.12) * 3.2)); };
      break;
    }
    case 'aooni_thunder_thrust': { // 23 蓄力金雷漸粗→貫穿（投射物渲染）
      fx = new AooniEffect(0.95);
      const bolt = makeAooniBoltMesh();
      bolt.position.set(f * 0.85, 0.75, 0.25);
      bolt.rotation.z = f * 0.4;
      bolt.scale.setScalar(0.35);
      fx.add(bolt, {});
      for (let i = 0; i < 5; i++) {
        const spark = clawCrescent(0.4, GOLD);
        spark.position.set(f * 0.85 + (i - 2) * 0.22, 0.35 + (i % 2) * 0.55, 0.15);
        spark.rotation.z = i * 1.25;
        fx.add(spark, { delay: 0.06 + i * 0.07, spinZ: 6 });
      }
      fx.onTick = (t) => {
        const charge = Math.min(1, t / 0.55);
        bolt.scale.setScalar(0.35 + charge * 0.85);
        bolt.visible = t < 0.62;
      };
      break;
    }
    case 'aooni_ceiling_drop': { // 32 影子預警→墜落
      fx = new AooniEffect(1.1);
      const shadow = groundDisc(0.75, '#170a2e', 0.62);
      shadow.position.set(f * 1.1, -0.92, 0);
      fx.add(shadow, { grow: 1.15 });
      const clone = miniAooni(1.05);
      clone.position.set(f * 1.1, 3.1, 0.15);
      clone.rotation.z = Math.PI;
      fx.add(clone, { vy: -1.5, gravity: 24, delay: 0.3, spinZ: f * 0.9 });
      const disc = groundDisc(1.35, PURPLE, 0.4);
      disc.position.set(f * 1.1, -0.92, 0);
      fx.add(disc, { grow: 1.0, delay: 0.62 });
      break;
    }
    case 'aooni_laugh_corridor': { // 123 兩側小門輪流開、笑聲推人
      fx = new AooniEffect(1.25);
      const hinges: THREE.Group[] = [];
      for (const sx of [-1, 1]) {
        const { group: door, hinge } = mansionDoor(1.25, 2.0);
        door.position.set(sx * 2.15, -0.95, -0.45);
        door.rotation.y = sx * -0.4;
        fx.add(door, { delay: sx < 0 ? 0 : 0.28 });
        hinges.push(hinge);
        const txt = laughText('ヒヒ', '#c084fc', 0.55);
        txt.position.set(sx * 1.7, 1.05, 0.25);
        fx.add(txt, { vx: sx * 2.6, delay: sx < 0 ? 0.18 : 0.46 });
        const wave = ringMesh(0.55, 0.045, TEAL, 0.55);
        wave.position.set(sx * 1.55, 0.55, 0.1);
        fx.add(wave, { vx: sx * 5.5, grow: 0.85, delay: sx < 0 ? 0.18 : 0.46 });
      }
      fx.onTick = (t) => {
        hinges[0].rotation.y = -Math.min(0.9, Math.max(0, (t - 0.08) * 3.5));
        hinges[1].rotation.y = Math.min(0.9, Math.max(0, (t - 0.36) * 3.5));
      };
      break;
    }
    case 'aooni_naidan_burst': { // 132 蛋膨脹抖動→小爆
      fx = new AooniEffect(0.95);
      const egg = eggAt(fx, 0.42, f * 0.9, 0.45, {});
      const shards: THREE.Mesh[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const shard = shellShard(0.24, i % 3 === 0 ? PURPLE : '#f7d038');
        shard.position.set(f * 0.9, 0.45, 0.15);
        fx.add(shard, { vx: Math.cos(a) * 5.2, vy: Math.sin(a) * 4.4 + 1.8, gravity: 12, spinX: 8, spinZ: 6, delay: 0.42 });
        shards.push(shard);
      }
      const txt = laughText('ボンッ！', '#fde047', 0.55);
      txt.position.set(f * 0.9, 1.55, 0.4);
      fx.add(txt, { vy: 0.8, delay: 0.44 });
      fx.onTick = (t) => {
        if (t < 0.42) {
          const swell = 0.84 * (1 + t * 0.85) * (1 + Math.sin(t * 55) * 0.045);
          egg.scale.set(swell, swell * 0.94, swell);
          egg.visible = true;
        } else egg.visible = false;
      };
      break;
    }
    case 'aooni_oni_barrier': { // 213 小穹頂罩自己
      fx = new AooniEffect(1.2);
      const dome = new THREE.Mesh(
        cachedGeometry('aooni-dome-sm', () => new THREE.SphereGeometry(1.95, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        basic(PURPLE, 0.22, true),
      );
      dome.position.y = -0.95;
      fx.add(dome, { grow: 0.18 });
      const rim = ringMesh(1.95, 0.045, TEAL, 0.75);
      rim.rotation.x = Math.PI / 2; rim.position.y = -0.9;
      fx.add(rim, { grow: 0.15 });
      for (let i = 0; i < 3; i++) {
        const eye = gazeEye(0.55);
        const a = (i / 3) * Math.PI * 2 + 0.5;
        eye.position.set(Math.cos(a) * 1.7, 0.75 + Math.sin(a) * 0.45, 0.45);
        fx.add(eye, { delay: 0.1 + i * 0.08 });
      }
      break;
    }
    case 'aooni_triple_naidan': { // 231 三蛋不同高度（投射物渲染）+ 小蛋盒
      fx = new AooniEffect(0.9);
      const carton = new THREE.Group();
      const base = new THREE.Mesh(cachedGeometry('aooni-carton', () => new THREE.BoxGeometry(1.15, 0.34, 0.62)), std('#a16207', 0.97, 0.08, 0.8));
      carton.add(outlined(base, 1.05));
      for (let i = 0; i < 3; i++) {
        const cup = new THREE.Mesh(cachedGeometry('aooni-carton-cup', () => new THREE.CylinderGeometry(0.2, 0.13, 0.24, 10)), std('#ca8a04', 0.97, 0.08, 0.8));
        cup.position.set((i - 1) * 0.38, 0.26, 0);
        carton.add(cup);
      }
      carton.position.set(f * -0.55, -0.6, 0.1);
      carton.rotation.z = f * -0.15;
      fx.add(carton, { vx: f * -0.9 });
      const pts: [number, number][] = [];
      for (let i = 0; i < 7; i++) pts.push([f * (1.0 + i * 0.85), 0.4 + Math.sin(i * 1.15) * 0.55]);
      fx.add(dashDots(pts, '#c084fc'), {});
      break;
    }
    case 'aooni_ghost_cross': { // 312 殘影留原地、本體瞬移交叉
      fx = new AooniEffect(0.9);
      const ghost = miniAooni(1.0, true);
      ghost.position.set(0, 0.3, -0.1);
      fx.add(ghost, {});
      for (const s of [-1, 1]) {
        const claw = clawCrescent(2.0, s > 0 ? TEAL : PURPLE);
        claw.position.set(f * 4.6, 0.65, 0.15);
        claw.rotation.z = s * 0.72 + (f > 0 ? -0.35 : Math.PI + 0.35);
        fx.add(claw, { delay: 0.2 + (s > 0 ? 0 : 0.1) });
      }
      const txt = laughText('ヒヒッ', '#5eead4', 0.5);
      txt.position.set(f * 4.6, 1.75, 0.4);
      fx.add(txt, { vy: 0.7, delay: 0.32 });
      break;
    }
    case 'aooni_descent_ult': { // 321 小血月背景 + 露頭咬一口
      fx = new AooniEffect(1.35);
      const moon = new THREE.Mesh(cachedGeometry('aooni-blood-moon-sm', () => new THREE.CircleGeometry(1.0, 40)), basic(BLOOD, 0.55));
      moon.position.set(f * 1.4, 2.5, -1.9);
      fx.add(moon, {});
      const moonRim = ringMesh(1.0, 0.04, '#fca5a5', 0.6);
      moonRim.position.set(f * 1.4, 2.5, -1.85);
      fx.add(moonRim, {});
      const head = miniAooni(1.3);
      head.position.set(f * 0.7, 1.7, 0.1);
      head.rotation.z = f * -0.3;
      head.userData.baseScale = 1.3;
      fx.add(head, { vx: f * 2.4, vy: -2.6, delay: 0.28, squashAmp: 0.06, squashFreq: 18 });
      const txt = laughText('ヒヒヒ！！', '#fda4af', 0.65);
      txt.position.set(f * 1.2, 2.6, 0.4);
      fx.add(txt, { vy: 0.5, delay: 0.4 });
      break;
    }
    default:
      return null;
  }
  fx.group.position.set(x, y, 0);
  return fx;
}
