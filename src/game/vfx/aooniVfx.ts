import * as THREE from 'three';
import { BespokeVfxEffect, cachedGeometry, disposeEffectObject } from './pikaVfxHelpers';

/**
 * 青鬼（Aooni）第1部獨立製作 — 專屬實體建模模組，禁用 fs218VfxEngine 共用模板。
 *
 * 還原依據（218FS public/game.js 實作，非 summary）：
 * - 圖源 IMG-9521：深紫兜帽、藍莓果凍身、咧嘴大笑露齒、瞇眼。
 * - 奶蛋彈射 eggBounce：軟糯奶蛋連射、彈射 3 次、黏臉減速、squash 擠壓變形、
 *   eggBoing/eggStick 音；覺醒「爆閃霓虹狂歡蛋」霓虹閃電震波。
 * - 奸笑 evilLaugh：暗影衝擊波 + 6 顆詭異眼睛散布 +「ヒヒヒ…」笑聲字 +
 *   恐懼/破防；覺醒「血月深淵破防狂笑」血月結界。
 * - 許光漢打小腿 shinSlap：召喚鬼手鎖定目標小腿高度拍打、紫色震盪圈、
 *   喊「許光漢打我小腿啦！」；覺醒金雷雙段。
 * - 青鬼衝撞 aooniRush：召喚 2~3 隻深紫小青鬼分身、4 段直線突刺、
 *   紫色殘影 trail、黏稠減速；覺醒「雷鳴青鬼・霹靂一閃」金色落雷斬線。
 * - 被動：彈性軟糯蛋殼 / 洋館詭異凝視 / 鬼影疾走步伐 / 藍莓果凍身軀。
 * - PV：午夜 2:18、洋館走廊、藍色裂縫、敲門聲。
 *
 * 每招都有實體模型（蛋/鬼手/小青鬼/眼睛/笑聲字/洋館門/天花板/蛋殼/血月），
 * 特效（環、煙、火花）只作打擊感輔助。15 招模型互不相同。
 */

const PURPLE = '#6d28d9';
const DEEP = '#2e1065';
const HOOD = '#4c1d95';
const TEAL = '#2dd4bf';
const EGG_Y = '#f7d038';
const EGG_GREEN = '#65a30d';
const GOLD = '#facc15';
const BLOOD = '#dc2626';
const SKIN = '#f9a8d4';

function std(color: string, opacity = 1, emissive = 0.12): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: emissive,
    roughness: 0.55, metalness: 0.05,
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

// ── 實體模型工廠 ──────────────────────────────────────────────────────────

/** 奶蛋原圖源（218FS ASSETS.eggImg = postimg IMG-9523，本地副本 public/assets/characters/naidan.png）。 */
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

/** 奶蛋實體：218FS 原圖貼圖立繪面 + 紫裂紋帶（軟糯可擠壓，彈跳物理由投射物層處理）。 */
export function makeAooniEggMesh(r = 0.55): THREE.Group {
  const g = new THREE.Group();
  const face = new THREE.Mesh(
    cachedGeometry('aooni-naidan-plane', () => new THREE.PlaneGeometry(1.86, 1.89)),
    new THREE.MeshBasicMaterial({
      map: getNaidanTexture(), transparent: true, alphaTest: 0.08,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  face.position.z = 0.12;
  g.add(face);
  // 蛋殼裂紋帶（紫色鬼氣滲出，保留實體感）
  const crack = new THREE.Mesh(
    cachedGeometry('aooni-egg-crack', () => new THREE.TorusGeometry(0.86, 0.045, 6, 28)),
    std(PURPLE, 0.9, 0.35),
  );
  crack.rotation.x = Math.PI / 2.35;
  crack.position.y = 0.12;
  g.add(crack);
  g.scale.setScalar(r);
  g.userData.aooniEgg = true;
  return g;
}

/** 小青鬼分身實體：深紫兜帽 + 大笑臉 + 果凍身（衝撞/撲擊/交叉用）。 */
function miniAooni(scale = 1, ghost = false): THREE.Group {
  const g = new THREE.Group();
  const op = ghost ? 0.45 : 0.96;
  const hood = new THREE.Mesh(
    cachedGeometry('aooni-hood', () => new THREE.SphereGeometry(0.62, 20, 16)),
    std(HOOD, op, 0.22),
  );
  hood.scale.set(0.95, 1.12, 0.9);
  hood.position.y = 0.55;
  g.add(hood);
  const face = new THREE.Mesh(
    cachedGeometry('aooni-face', () => new THREE.SphereGeometry(0.46, 18, 14)),
    std(SKIN, op, 0.08),
  );
  face.scale.set(0.92, 1.05, 0.62);
  face.position.set(0, 0.5, 0.3);
  g.add(face);
  // 瞇眼（兩道弧）
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(
      cachedGeometry('aooni-grin-eye', () => new THREE.TorusGeometry(0.11, 0.032, 6, 14, Math.PI)),
      std(DEEP, op, 0.02),
    );
    eye.position.set(sx * 0.19, 0.72, 0.58);
    g.add(eye);
  }
  // 咧嘴大笑（黑口 + 白齒）
  const mouth = new THREE.Mesh(
    cachedGeometry('aooni-grin-mouth', () => new THREE.SphereGeometry(0.24, 16, 12)),
    std('#1a0525', op, 0.02),
  );
  mouth.scale.set(1.25, 0.78, 0.5);
  mouth.position.set(0, 0.3, 0.56);
  g.add(mouth);
  const teeth = new THREE.Mesh(
    cachedGeometry('aooni-teeth', () => new THREE.BoxGeometry(0.42, 0.1, 0.06)),
    std('#fff7ed', op, 0.15),
  );
  teeth.position.set(0, 0.4, 0.68);
  g.add(teeth);
  // 藍莓果凍身
  const body = new THREE.Mesh(
    cachedGeometry('aooni-jelly-body', () => new THREE.SphereGeometry(0.52, 18, 14)),
    std(PURPLE, op, 0.2),
  );
  body.scale.set(1, 0.82, 0.85);
  body.position.y = -0.28;
  g.add(body);
  g.scale.setScalar(scale);
  return g;
}

/** 鬼手實體：掌 + 五指 + 爪（打小腿/鬼爪用，手指可彎）。 */
function ghostHand(scale = 1, color = PURPLE): THREE.Group {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(
    cachedGeometry('aooni-palm', () => new THREE.SphereGeometry(0.42, 16, 12)),
    std(color, 0.94, 0.25),
  );
  palm.scale.set(1, 1.15, 0.45);
  g.add(palm);
  const fingerLens = [0.52, 0.68, 0.74, 0.64, 0.46];
  for (let i = 0; i < 5; i++) {
    const fx = (i - 2) * 0.21;
    const finger = new THREE.Group();
    finger.position.set(fx, 0.42, 0);
    const seg = new THREE.Mesh(
      cachedGeometry(`aooni-finger:${i}`, () => new THREE.CapsuleGeometry(0.085, fingerLens[i], 4, 8)),
      std(color, 0.94, 0.25),
    );
    seg.position.y = fingerLens[i] / 2;
    finger.add(seg);
    const claw = new THREE.Mesh(
      cachedGeometry('aooni-claw-tip', () => new THREE.ConeGeometry(0.07, 0.3, 8)),
      std(TEAL, 0.95, 0.4),
    );
    claw.position.y = fingerLens[i] + 0.18;
    finger.add(claw);
    finger.rotation.z = (i - 2) * -0.16;
    g.add(finger);
  }
  g.scale.setScalar(scale);
  return g;
}

/** 詭異眼睛實體（洋館詭異凝視）：眼白 + 紫虹膜 + 瞳孔。 */
function gazeEye(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.Mesh(
    cachedGeometry('aooni-gaze-white', () => new THREE.SphereGeometry(0.3, 16, 12)),
    std('#ede9fe', 0.95, 0.3),
  );
  white.scale.set(1.25, 0.8, 0.55);
  g.add(white);
  const iris = new THREE.Mesh(
    cachedGeometry('aooni-gaze-iris', () => new THREE.SphereGeometry(0.15, 14, 10)),
    std(PURPLE, 1, 0.45),
  );
  iris.position.z = 0.14;
  g.add(iris);
  const pupil = new THREE.Mesh(
    cachedGeometry('aooni-gaze-pupil', () => new THREE.SphereGeometry(0.07, 10, 8)),
    std('#0f0524', 1, 0.02),
  );
  pupil.position.z = 0.26;
  g.add(pupil);
  g.scale.setScalar(scale);
  return g;
}

const textTexCache = new Map<string, THREE.Texture>();
function laughText(text: string, color = '#c084fc', scale = 1): THREE.Sprite {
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
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, opacity: 0.96, depthWrite: false,
  }));
  sp.scale.set(3.2 * scale, 1.0 * scale, 1);
  return sp;
}

/** 爪痕月牙實體（擠出形狀，非平面弧光）。 */
function clawCrescent(len = 2.2, color = TEAL): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, -len / 2);
  shape.quadraticCurveTo(len * 0.34, 0, 0, len / 2);
  shape.quadraticCurveTo(len * 0.12, 0, 0, -len / 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 18 });
  return new THREE.Mesh(geo, std(color, 0.92, 0.5));
}

/** 洋館門實體：門框 + 雙扇門板 + 門把 + 門上眼睛。 */
function mansionDoor(w = 2.6, h = 3.6, open = 0.5): THREE.Group {
  const g = new THREE.Group();
  const frameMat = std('#3b0764', 0.97, 0.15);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(cachedGeometry('aooni-door-post', () => new THREE.BoxGeometry(0.28, h, 0.34)), frameMat);
    post.position.set(sx * w / 2, h / 2, 0);
    g.add(post);
  }
  const lintel = new THREE.Mesh(cachedGeometry(`aooni-door-lintel:${w}`, () => new THREE.BoxGeometry(w + 0.5, 0.34, 0.38)), frameMat);
  lintel.position.y = h + 0.1;
  g.add(lintel);
  for (const sx of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(sx * w / 2, 0, 0);
    const panel = new THREE.Mesh(
      cachedGeometry(`aooni-door-panel:${w}:${h}`, () => new THREE.BoxGeometry(w / 2, h, 0.12)),
      std('#581c87', 0.96, 0.18),
    );
    panel.position.set(-sx * w / 4, h / 2, 0);
    hinge.add(panel);
    const knob = new THREE.Mesh(cachedGeometry('aooni-door-knob', () => new THREE.SphereGeometry(0.11, 12, 10)), std(GOLD, 1, 0.5));
    knob.position.set(-sx * (w / 2 - 0.22), h * 0.48, 0.14);
    hinge.add(knob);
    const eye = gazeEye(0.75);
    eye.position.set(-sx * w / 4, h * 0.78, 0.12);
    hinge.add(eye);
    hinge.rotation.y = sx * open;
    g.add(hinge);
  }
  return g;
}

/** 蛋殼碎片實體（半球殼片）。 */
function shellShard(r = 0.5, color = EGG_Y): THREE.Mesh {
  const geo = new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 0.9, 0, Math.PI * 0.55);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.15, roughness: 0.5,
    side: THREE.DoubleSide, transparent: true, opacity: 0.97,
  }));
  return m;
}

function ringMesh(r: number, tube: number, color: string, opacity = 0.7): THREE.Mesh {
  return new THREE.Mesh(
    cachedGeometry(`aooni-ring:${r}:${tube}`, () => new THREE.TorusGeometry(r, tube, 8, 44)),
    basic(color, opacity, true),
  );
}
function groundDisc(r: number, color: string, opacity = 0.35): THREE.Mesh {
  const m = new THREE.Mesh(cachedGeometry(`aooni-disc:${r}`, () => new THREE.CircleGeometry(r, 36)), basic(color, opacity, true));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// ── 效果生命週期 ──────────────────────────────────────────────────────────
interface Part {
  obj: THREE.Object3D;
  mats: THREE.Material[];
  baseOpacity: number[];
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
    const fade = t > this.life * 0.72 ? Math.max(0, 1 - (t - this.life * 0.72) / (this.life * 0.28)) : 1;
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
        p.obj.position.z = Math.sin(a) * p.orbitR * 0.55;
        p.obj.position.y = p.orbitCY + Math.sin(t * 5 + p.orbitPhase) * 0.14;
      }
      p.obj.rotation.x += p.spinX * dt;
      p.obj.rotation.y += p.spinY * dt;
      p.obj.rotation.z += p.spinZ * dt;
      if (p.grow !== 0) p.obj.scale.multiplyScalar(Math.max(0.2, 1 + p.grow * dt));
      if (p.squashAmp > 0) {
        const s = Math.sin(local * p.squashFreq) * p.squashAmp;
        p.obj.scale.set(1 + s, 1 - s, 1 + s * 0.5);
      }
      const intro = Math.min(1, local / 0.08);
      p.mats.forEach((m, i) => { (m as THREE.MeshBasicMaterial).opacity = p.baseOpacity[i] * fade * intro; });
    }
    this.onTick?.(t, dt);
    if (t >= this.life) this.finished = true;
  }

  dispose(): void {
    disposeEffectObject(this.group);
    this.parts = [];
  }
}

// ── 15 招逐招建模 ─────────────────────────────────────────────────────────
export function createAooniVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  const f = facing >= 0 ? 1 : -1;
  let fx: AooniEffect;
  switch (style) {
    case 'aooni_naidan_bounce': { // 1 奶蛋彈射：鬼手捏蛋擠壓→甩出（實體蛋由投射物渲染）
      fx = new AooniEffect(0.75);
      const hand = ghostHand(1.15);
      hand.position.set(f * 0.7, 0.35, 0.2);
      hand.rotation.z = f * -0.7;
      fx.add(hand, { vx: f * 2.2, spinZ: f * -2.4 });
      const egg = makeAooniEggMesh(0.62);
      egg.position.set(f * 1.15, 0.55, 0.25);
      fx.add(egg, { vx: f * 7, vy: 3.2, gravity: 9, spinZ: f * -7, squashAmp: 0.16, squashFreq: 26 });
      for (let i = 0; i < 3; i++) {
        const trail = makeAooniEggMesh(0.4 - i * 0.08);
        trail.position.set(f * (0.5 - i * 0.55), 0.3 + i * 0.12, -0.15);
        trail.traverse((n) => { if (n instanceof THREE.Mesh) { (n.material as THREE.MeshStandardMaterial).transparent = true; (n.material as THREE.MeshStandardMaterial).opacity = 0.4 - i * 0.1; } });
        fx.add(trail, { delay: 0.05 + i * 0.05 });
      }
      break;
    }
    case 'aooni_oni_dash': { // 2 青鬼衝撞：2 隻小青鬼分身直線突刺 + 紫殘影（218FS 原招）
      fx = new AooniEffect(0.85);
      for (let i = 0; i < 2; i++) {
        const clone = miniAooni(1.05);
        clone.position.set(f * -0.4, 0.15 + i * 0.85, i === 0 ? 0.25 : -0.3);
        clone.rotation.z = f * -0.5;
        fx.add(clone, { vx: f * (15 + i * 2.5), delay: i * 0.09 });
        for (let j = 0; j < 3; j++) {
          const ghost = miniAooni(1.0, true);
          ghost.position.set(f * (-1.1 - j * 0.85), 0.15 + i * 0.85, i === 0 ? 0.1 : -0.4);
          ghost.rotation.z = f * -0.5;
          fx.add(ghost, { vx: f * (13 + i * 2.5), delay: i * 0.09 + j * 0.03 });
        }
      }
      break;
    }
    case 'aooni_sly_laugh_guard': { // 3 奸笑：大笑頭 + 6 眼 + ヒヒヒ + 暗影波
      fx = new AooniEffect(1.0);
      const head = miniAooni(1.7);
      head.position.set(0, 0.5, 0.3);
      fx.add(head, { grow: 0.55, squashAmp: 0.05, squashFreq: 18 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const eye = gazeEye(0.9 + (i % 3) * 0.18);
        eye.position.set(Math.cos(a) * 2.1, 0.6 + Math.sin(a) * 1.25, -0.2);
        fx.add(eye, { delay: 0.06 + i * 0.045, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.0 });
      }
      const txt = laughText('ヒヒヒ…', '#c084fc', 1.05);
      txt.position.set(0, 2.15, 0.5);
      fx.add(txt, { vy: 0.9, delay: 0.1 });
      for (let i = 0; i < 2; i++) {
        const wave = ringMesh(1.1 + i * 0.7, 0.09, i ? TEAL : PURPLE, 0.65);
        wave.position.y = 0.55;
        fx.add(wave, { grow: 2.6 - i * 0.7, delay: i * 0.12 });
      }
      break;
    }
    case 'aooni_calf_kick': { // 12 許光漢打小腿：鬼手鎖定小腿高度拍打 + 喊字
      fx = new AooniEffect(0.9);
      const hand = ghostHand(1.6);
      hand.position.set(f * 2.5, 1.7, 0.3);
      hand.rotation.z = f * 2.25;
      fx.add(hand, { vx: f * -1.5, vy: -6.5, spinZ: f * 3.2 });
      const disc = groundDisc(1.9, PURPLE, 0.42);
      disc.position.set(f * 1.9, -0.85, 0);
      fx.add(disc, { grow: 1.7, delay: 0.16 });
      const ring = ringMesh(1.5, 0.08, GOLD, 0.75);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(f * 1.9, -0.8, 0);
      fx.add(ring, { grow: 1.5, delay: 0.16 });
      const txt = laughText('打小腿啦！', '#fde047', 0.8);
      txt.position.set(f * 1.9, 1.5, 0.5);
      fx.add(txt, { vy: 1.1, delay: 0.18 });
      for (let i = 0; i < 5; i++) {
        const shard = shellShard(0.3, PURPLE);
        shard.position.set(f * 1.9, -0.7, 0);
        fx.add(shard, { vx: (i - 2) * 2.4, vy: 4.5 - Math.abs(i - 2), gravity: 14, spinX: 7, spinZ: 5, delay: 0.16 });
      }
      break;
    }
    case 'aooni_naidan_orbit': { // 21 奶蛋環繞：3 顆實體奶蛋軌道 + 蛋殼碎片
      fx = new AooniEffect(1.15);
      for (let i = 0; i < 3; i++) {
        const egg = makeAooniEggMesh(0.58);
        fx.add(egg, { orbitR: 1.95, orbitSpeed: 7.5, orbitPhase: (i / 3) * Math.PI * 2, orbitCY: 0.35, spinY: 4, squashAmp: 0.07, squashFreq: 20 });
      }
      for (let i = 0; i < 6; i++) {
        const shard = shellShard(0.34);
        fx.add(shard, { orbitR: 1.95, orbitSpeed: 7.5, orbitPhase: (i / 6) * Math.PI * 2 + 0.5, orbitCY: 0.1, spinX: 6, spinZ: 4 });
      }
      const disc = groundDisc(2.1, PURPLE, 0.22);
      disc.position.y = -0.9;
      fx.add(disc, {});
      break;
    }
    case 'aooni_oni_claw': { // 13 鬼爪撕裂：巨鬼臂 + 三道月牙爪痕實體
      fx = new AooniEffect(0.8);
      const hand = ghostHand(2.0);
      hand.position.set(f * 0.4, 0.8, 0.2);
      hand.rotation.z = f * -1.25;
      fx.add(hand, { vx: f * 6, spinZ: f * -3.4 });
      for (let i = 0; i < 3; i++) {
        const claw = clawCrescent(2.5 - i * 0.25, i === 1 ? PURPLE : TEAL);
        claw.position.set(f * (2.1 + i * 0.35), 0.85 + (i - 1) * 0.72, 0.15 - i * 0.12);
        claw.rotation.z = f > 0 ? -0.5 : Math.PI + 0.5;
        fx.add(claw, { vx: f * 9, delay: 0.05 + i * 0.045 });
      }
      break;
    }
    case 'aooni_eerie_pounce': { // 31 陰森撲擊：洋館門開 + 小青鬼撲出
      fx = new AooniEffect(1.0);
      const door = mansionDoor(2.4, 3.4, 0.85);
      door.position.set(f * -1.6, -1.0, -0.55);
      door.rotation.y = f * 0.35;
      fx.add(door, {});
      const clone = miniAooni(1.35);
      clone.position.set(f * -1.2, 0.7, 0.2);
      clone.rotation.z = f * -0.85;
      fx.add(clone, { vx: f * 11, vy: 2.5, gravity: 13, spinZ: f * -2.2, delay: 0.08 });
      const txt = laughText('ヒヒ…', '#a78bfa', 0.7);
      txt.position.set(f * -1.6, 2.9, 0.3);
      fx.add(txt, { delay: 0.05 });
      const disc = groundDisc(2.3, DEEP, 0.4);
      disc.position.set(f * 1.6, -0.92, 0);
      fx.add(disc, { grow: 1.2, delay: 0.3 });
      break;
    }
    case 'aooni_thunder_thrust': { // 23 雷鳴突刺：金雷柱 + 鬼爪沖天（覺醒金雷語言）
      fx = new AooniEffect(0.9);
      const hand = ghostHand(1.7, '#7c3aed');
      hand.position.set(f * 0.9, -0.4, 0.25);
      fx.add(hand, { vy: 11, spinZ: f * 0.8 });
      for (let i = 0; i < 3; i++) {
        const bolt = clawCrescent(3.6 - i * 0.5, i === 1 ? '#fef08a' : GOLD);
        bolt.position.set(f * (0.55 + i * 0.45), 0.6, -0.1 - i * 0.15);
        bolt.rotation.z = (i - 1) * 0.22;
        fx.add(bolt, { vy: 7.5, delay: i * 0.05 });
      }
      const disc = groundDisc(1.7, GOLD, 0.4);
      disc.position.set(f * 0.9, -0.92, 0);
      fx.add(disc, { grow: 1.6 });
      for (let i = 0; i < 6; i++) {
        const eye = gazeEye(0.55);
        eye.position.set(f * 0.9 + (i - 2.5) * 0.55, -0.5 + (i % 2) * 0.5, 0.3);
        fx.add(eye, { vy: 5 + i * 0.7, delay: i * 0.04 });
      }
      break;
    }
    case 'aooni_ceiling_drop': { // 32 天花板墜落：天花板磚格 + 倒吊青鬼墜落
      fx = new AooniEffect(1.15);
      const ceil = new THREE.Group();
      for (let ix = -2; ix <= 2; ix++) for (let iz = -1; iz <= 1; iz++) {
        const tile = new THREE.Mesh(
          cachedGeometry('aooni-ceil-tile', () => new THREE.BoxGeometry(1.05, 0.14, 1.05)),
          std((ix + iz) % 2 === 0 ? '#312e81' : '#1e1b4b', 0.97, 0.1),
        );
        tile.position.set(ix * 1.12, 0, iz * 1.12);
        ceil.add(tile);
      }
      ceil.position.set(f * 1.2, 4.3, -0.3);
      fx.add(ceil, { vy: -0.6 });
      const clone = miniAooni(1.45);
      clone.position.set(f * 1.2, 3.4, 0.15);
      clone.rotation.z = Math.PI;
      fx.add(clone, { vy: -2, gravity: 26, delay: 0.22, spinZ: f * 1.2 });
      const disc = groundDisc(2.6, PURPLE, 0.45);
      disc.position.set(f * 1.2, -0.92, 0);
      fx.add(disc, { grow: 1.4, delay: 0.55 });
      for (let i = 0; i < 7; i++) {
        const tile = new THREE.Mesh(cachedGeometry('aooni-ceil-frag', () => new THREE.BoxGeometry(0.55, 0.1, 0.55)), std('#4338ca', 0.95, 0.12));
        tile.position.set(f * 1.2, 4.1, 0);
        fx.add(tile, { vx: (i - 3) * 1.7, vy: -1, gravity: 18, spinX: 6, spinZ: 4, delay: 0.2 + i * 0.03 });
      }
      break;
    }
    case 'aooni_laugh_corridor': { // 123 奸笑迴廊：雙側洋館牆門 + 笑聲字螺旋 + 眼睛
      fx = new AooniEffect(1.35);
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const door = mansionDoor(1.7, 3.0, 0.35 + i * 0.25);
          door.position.set(sx * (2.6 + i * 0.4), -1.0, -0.9 - i * 1.15);
          door.rotation.y = sx * -0.55;
          door.scale.setScalar(1 - i * 0.16);
          fx.add(door, { delay: i * 0.1 });
        }
      }
      const words = ['ヒヒヒ', 'ヒヒ', 'ヒ…'];
      words.forEach((w, i) => {
        const txt = laughText(w, i === 0 ? '#e9d5ff' : '#c084fc', 1.0 - i * 0.18);
        txt.position.set((i - 1) * 1.5, 1.6 - i * 0.55, 0.4 - i * 0.3);
        fx.add(txt, { vy: 0.7, vx: (i - 1) * -1.2, delay: i * 0.16 });
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const eye = gazeEye(0.8);
        eye.position.set(Math.cos(a) * 2.4, 0.55 + Math.sin(a) * 1.4, 0.1);
        fx.add(eye, { orbitR: 2.4, orbitSpeed: 4.2, orbitPhase: a, orbitCY: 0.55, delay: i * 0.04 });
      }
      break;
    }
    case 'aooni_naidan_burst': { // 132 奶蛋爆裂：巨蛋裂成兩半 + 蛋黃 + 蛋殼碎片放射
      fx = new AooniEffect(1.05);
      const burstEgg = makeAooniEggMesh(0.95);
      burstEgg.position.set(0, 0.55, 0.4);
      fx.add(burstEgg, { grow: 0.55, squashAmp: 0.18, squashFreq: 26 });
      const yolk = new THREE.Mesh(cachedGeometry('aooni-yolk', () => new THREE.SphereGeometry(0.72, 20, 16)), std('#f59e0b', 0.97, 0.4));
      yolk.position.set(0, 0.45, 0.55);
      fx.add(yolk, { grow: 1.5, squashAmp: 0.1, squashFreq: 22 });
      for (const sx of [-1, 1]) {
        const half = shellShard(0.95);
        half.position.set(sx * 0.5, 0.75, 0.1);
        half.rotation.z = sx * 1.9;
        fx.add(half, { vx: sx * 5.5, vy: 4.2, gravity: 15, spinZ: sx * 6, spinX: 3 });
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const shard = shellShard(0.42, i % 3 === 0 ? PURPLE : EGG_Y);
        shard.position.set(0, 0.5, 0.15);
        fx.add(shard, { vx: Math.cos(a) * 7.5, vy: Math.sin(a) * 6 + 2.5, gravity: 13, spinX: 8, spinZ: 6, delay: 0.04 });
      }
      const txt = laughText('ボンッ！', '#fde047', 0.85);
      txt.position.set(0, 2.2, 0.5);
      fx.add(txt, { vy: 1.0, delay: 0.08 });
      break;
    }
    case 'aooni_oni_barrier': { // 213 青鬼結界：洋館大門 + 紫穹頂 + 門上凝視眼
      fx = new AooniEffect(1.3);
      const door = mansionDoor(3.1, 4.1, 0.12);
      door.position.set(0, -1.0, -0.75);
      fx.add(door, { grow: 0.12 });
      const dome = new THREE.Mesh(
        cachedGeometry('aooni-dome', () => new THREE.SphereGeometry(2.85, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        basic(PURPLE, 0.26, true),
      );
      dome.position.y = -0.95;
      fx.add(dome, { grow: 0.35 });
      const rim = ringMesh(2.85, 0.07, TEAL, 0.8);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.9;
      fx.add(rim, { grow: 0.3 });
      for (let i = 0; i < 5; i++) {
        const eye = gazeEye(0.85);
        const a = (i / 5) * Math.PI * 2;
        eye.position.set(Math.cos(a) * 2.5, 1.1 + Math.sin(a) * 0.7, 0.55);
        fx.add(eye, { delay: 0.1 + i * 0.07 });
      }
      break;
    }
    case 'aooni_triple_naidan': { // 231 三連奶蛋：蛋盒 + 三顆錯拍實體蛋
      fx = new AooniEffect(1.0);
      const carton = new THREE.Group();
      const base = new THREE.Mesh(cachedGeometry('aooni-carton', () => new THREE.BoxGeometry(1.7, 0.5, 0.9)), std('#a16207', 0.97, 0.08));
      carton.add(base);
      for (let i = 0; i < 3; i++) {
        const cup = new THREE.Mesh(cachedGeometry('aooni-carton-cup', () => new THREE.CylinderGeometry(0.3, 0.2, 0.34, 10)), std('#ca8a04', 0.97, 0.08));
        cup.position.set((i - 1) * 0.55, 0.38, 0);
        carton.add(cup);
      }
      carton.position.set(f * -0.7, -0.55, 0.15);
      carton.rotation.z = f * -0.18;
      fx.add(carton, { vx: f * -1.2 });
      for (let i = 0; i < 3; i++) {
        const egg = makeAooniEggMesh(0.6 + i * 0.07);
        egg.position.set(f * 0.6, 0.5, 0.25);
        fx.add(egg, { vx: f * (10 + i * 2.5), vy: 4.6 - i * 1.1, gravity: 10, spinZ: f * -8, delay: i * 0.13, squashAmp: 0.13, squashFreq: 24 });
      }
      break;
    }
    case 'aooni_ghost_cross': { // 312 鬼影交叉：雙小青鬼交叉瞬身 + X 爪痕
      fx = new AooniEffect(0.95);
      for (const s of [-1, 1]) {
        const clone = miniAooni(1.2, s < 0);
        clone.position.set(f * -1.8, 0.9 + s * 0.75, s * 0.3);
        clone.rotation.z = f * s * -0.7;
        fx.add(clone, { vx: f * 14, vy: s * -3.4, delay: s < 0 ? 0.1 : 0 });
        const claw = clawCrescent(3.1, s > 0 ? TEAL : PURPLE);
        claw.position.set(f * 1.9, 0.75, 0.2);
        claw.rotation.z = s * 0.78 + (f > 0 ? -0.4 : Math.PI + 0.4);
        fx.add(claw, { vx: f * 5, delay: 0.16 + (s > 0 ? 0 : 0.09) });
      }
      const txt = laughText('ヒヒッ', '#5eead4', 0.75);
      txt.position.set(f * 1.9, 2.3, 0.5);
      fx.add(txt, { vy: 0.9, delay: 0.2 });
      break;
    }
    case 'aooni_descent_ult': { // 321 青鬼降臨・終：血月 + 巨青鬼 + 眼睛 + 奶蛋 + 狂笑字
      fx = new AooniEffect(1.6);
      const moon = new THREE.Mesh(cachedGeometry('aooni-blood-moon', () => new THREE.CircleGeometry(2.7, 40)), basic(BLOOD, 0.88));
      moon.position.set(0, 1.7, -1.5);
      fx.add(moon, { grow: 0.4 });
      const moonRim = ringMesh(2.7, 0.09, '#fca5a5', 0.85);
      moonRim.position.set(0, 1.7, -1.45);
      fx.add(moonRim, { grow: 0.4 });
      const giant = miniAooni(2.9);
      giant.position.set(0, 1.15, 0.1);
      fx.add(giant, { vy: -1.6, grow: 0.3, squashAmp: 0.04, squashFreq: 14 });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const eye = gazeEye(0.95);
        eye.position.set(Math.cos(a) * 3.3, 0.9 + Math.sin(a) * 1.9, 0.2);
        fx.add(eye, { delay: 0.12 + i * 0.05, vx: Math.cos(a) * 1.4, vy: Math.sin(a) * 0.9 });
      }
      for (const sx of [-1, 1]) {
        const egg = makeAooniEggMesh(0.72);
        egg.position.set(sx * 1.7, 0.3, 0.45);
        fx.add(egg, { vx: sx * 8, vy: 5, gravity: 11, spinZ: sx * -8, delay: 0.3, squashAmp: 0.14, squashFreq: 24 });
      }
      const txt = laughText('血月降臨…ヒヒヒ！！', '#fda4af', 1.35);
      txt.position.set(0, 3.9, 0.6);
      fx.add(txt, { vy: 0.6, delay: 0.22 });
      const disc = groundDisc(3.6, BLOOD, 0.4);
      disc.position.y = -0.92;
      fx.add(disc, { grow: 1.1, delay: 0.35 });
      break;
    }
    default:
      return null;
  }
  fx.group.position.set(x, y, 0);
  return fx;
}
