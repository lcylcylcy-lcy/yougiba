import * as THREE from 'three';
import { BespokeVfxEffect, cachedGeometry, disposeEffectObject, pooledBasicMaterial } from './pikaVfxHelpers';

/**
 * 蜘蛛人專屬 VFX 模組（第三批，比照大耳狗第二批規格）。
 * 15 招各自有獨立輪廓構成：腕部錐絲球 / 斜錨擺盪弧 / 放射蛛網盤 / 雙股編織束 /
 * 套索環鞭 / 垂錨急墜 / 三層蛛震環 / 絲流龍捲 / 感應鋸齒光暈 / 銀絲雙刃 X /
 * 鈎索拉近+昇龍柱 / 六角蛛繭穹頂 / 扇形蛛箭 / 赤網裂地 / 赤紅蛛徽風暴。
 * 共用底層 part 生命週期（延遲、位移、旋轉、成長、淡出、dispose），
 * 但每招的幾何構成與運動軌跡不同。戰鬥與圖鑑預覽共用 spawnSkillCastVfx → 本模組。
 */

interface Part {
  obj: THREE.Object3D;
  mats: THREE.MeshBasicMaterial[];
  baseOpacity: number[];
  vx: number; vy: number; vz: number;
  spinX: number; spinY: number; spinZ: number;
  grow: number; delay: number; gravity: number;
  orbitR: number; orbitSpeed: number; orbitPhase: number; orbitCY: number; orbitCX: number;
}

const WEB = '#f8fafc';
const SILVER = '#cbd5e1';
const RED = '#ef4444';
const DEEPRED = '#dc2626';
const BLUE = '#3b82f6';

function mat(color: string, opacity: number, additive = false): THREE.MeshBasicMaterial {
  return pooledBasicMaterial(color, opacity, additive);
}

class SpideyEffect implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private parts: Part[] = [];
  private age = 0;
  constructor(private life: number) {}

  add(obj: THREE.Object3D, o: Partial<Omit<Part, 'obj' | 'mats' | 'baseOpacity'>> = {}): void {
    const mats: THREE.MeshBasicMaterial[] = [];
    obj.traverse((n) => {
      if (n instanceof THREE.Mesh && n.material instanceof THREE.MeshBasicMaterial) mats.push(n.material);
    });
    this.group.add(obj);
    this.parts.push({
      obj, mats, baseOpacity: mats.map((m) => m.opacity),
      vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0,
      spinX: o.spinX ?? 0, spinY: o.spinY ?? 0, spinZ: o.spinZ ?? 0,
      grow: o.grow ?? 0, delay: o.delay ?? 0, gravity: o.gravity ?? 0,
      orbitR: o.orbitR ?? 0, orbitSpeed: o.orbitSpeed ?? 0,
      orbitPhase: o.orbitPhase ?? 0, orbitCY: o.orbitCY ?? 0, orbitCX: o.orbitCX ?? 0,
    });
  }

  update(dt: number): void {
    this.age += dt;
    const t = this.age;
    const fade = t > this.life * 0.68 ? Math.max(0, 1 - (t - this.life * 0.68) / (this.life * 0.32)) : 1;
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
        p.obj.position.x = p.orbitCX + Math.cos(a) * p.orbitR;
        p.obj.position.z = Math.sin(a) * p.orbitR * 0.55;
        p.obj.position.y = p.orbitCY + Math.sin(t * 3 + p.orbitPhase) * 0.16;
      }
      p.obj.rotation.x += p.spinX * dt;
      p.obj.rotation.y += p.spinY * dt;
      p.obj.rotation.z += p.spinZ * dt;
      if (p.grow !== 0) {
        const s = Math.max(0.01, 1 + p.grow * local);
        p.obj.scale.setScalar(s);
      }
      const intro = Math.min(1, local / 0.09);
      p.mats.forEach((m, i) => { m.opacity = p.baseOpacity[i] * fade * intro; });
    }
    if (t >= this.life) this.finished = true;
  }

  dispose(): void {
    disposeEffectObject(this.group);
    this.parts = [];
  }
}

// ── 幾何構成件 ──────────────────────────────────────────────────────────────
/** 兩點之間的蛛絲（細圓柱） */
function strand(a: THREE.Vector3, b: THREE.Vector3, tube: number, color: string, opacity = 0.92): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(cachedGeometry(`spidey-strand:${tube}:${len.toFixed(3)}`, () => new THREE.CylinderGeometry(tube, tube, len, 6)), mat(color, opacity, true));
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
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
function ring(r: number, tube: number, color: string, opacity = 0.85, arc = Math.PI * 2): THREE.Mesh {
  return new THREE.Mesh(cachedGeometry(`spidey-splash:${r}:${tube}:${arc}`, () => splashGeo(r, arc)), mat(color, opacity, true));
}

function groundRing(r: number, color: string, opacity = 0.8): THREE.Mesh {
  const m = ring(r, 0.06, color, opacity);
  m.rotation.x = Math.PI / 2;
  return m;
}

/** 放射狀蛛網盤：輻條 + 同心多邊形環（sag 讓環向內凹，呈蛛網感） */
function webDisc(r: number, spokes: number, rings: number, color = WEB, opacity = 0.9): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    g.add(strand(new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0), 0.028, color, opacity));
  }
  for (let j = 1; j <= rings; j++) {
    const rr = (r * j) / rings;
    for (let i = 0; i < spokes; i++) {
      const a1 = (i / spokes) * Math.PI * 2;
      const a2 = ((i + 1) / spokes) * Math.PI * 2;
      const mid = (a1 + a2) / 2;
      const sag = rr * 0.86;
      g.add(strand(new THREE.Vector3(Math.cos(a1) * rr, Math.sin(a1) * rr, 0),
        new THREE.Vector3(Math.cos(mid) * sag, Math.sin(mid) * sag, 0), 0.022, color, opacity * 0.9));
      g.add(strand(new THREE.Vector3(Math.cos(mid) * sag, Math.sin(mid) * sag, 0),
        new THREE.Vector3(Math.cos(a2) * rr, Math.sin(a2) * rr, 0), 0.022, color, opacity * 0.9));
    }
  }
  const hub = new THREE.Mesh(cachedGeometry(`spidey-hub:${(r*0.09).toFixed(3)}`, () => new THREE.IcosahedronGeometry(r * 0.09, 1)), mat(color, opacity));
  g.add(hub);
  return g;
}

/** 平躺地面的蛛網盤（震環/裂地用） */
function groundWeb(r: number, spokes: number, rings: number, color = WEB, opacity = 0.85): THREE.Group {
  const g = webDisc(r, spokes, rings, color, opacity);
  g.rotation.x = -Math.PI / 2;
  g.scale.y = 1;
  return g;
}

/** 蛛絲球：核心 + 緯線環 */
function webBall(r: number, color = WEB): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(cachedGeometry(`spidey-ball:${r}`, () => new THREE.IcosahedronGeometry(r, 2)), mat(color, 0.95));
  g.add(core);
  for (let i = 0; i < 3; i++) {
    const band = ring(r * 1.04, r * 0.09, SILVER, 0.9);
    band.rotation.set(i * 1.05, i * 0.7, 0);
    g.add(band);
  }
  return g;
}

/** 編織束：沿 X 的正弦絲流管 */
function braid(len: number, amp: number, waves: number, tube: number, color: string): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(new THREE.Vector3(t * len, Math.sin(t * waves * Math.PI * 2) * amp, Math.cos(t * waves * Math.PI * 2) * amp * 0.6));
  }
  return new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, tube, 7), mat(color, 0.92, true));
}

/** 螺旋絲柱 */
function helix(r: number, height: number, turns: number, tube: number, color: string, opacity = 0.88): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    const rr = r * (0.3 + 0.7 * t);
    pts.push(new THREE.Vector3(Math.cos(a) * rr, (t - 0.5) * height, Math.sin(a) * rr * 0.6));
  }
  return new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, tube, 7), mat(color, opacity, true));
}

/** 鋭利蛛箭：錐尖 + 絲尾 */
function dart(len: number, color: string): THREE.Group {
  const g = new THREE.Group();
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, len * 0.55, 8), mat(color, 0.95, true));
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = len * 0.28;
  g.add(tip);
  g.add(strand(new THREE.Vector3(-len * 0.5, 0, 0), new THREE.Vector3(0, 0, 0), 0.035, SILVER, 0.85));
  const fin = ring(0.17, 0.03, color, 0.8);
  fin.rotation.y = Math.PI / 2;
  fin.position.x = -len * 0.42;
  g.add(fin);
  return g;
}

/** 刃狀蛛絲：拉長菱形刃 */
function blade(len: number, color: string): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-len / 2, 0);
  shape.quadraticCurveTo(0, len * 0.16, len / 2, 0);
  shape.quadraticCurveTo(0, -len * 0.16, -len / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false });
  geo.center();
  return new THREE.Mesh(geo, mat(color, 0.94, true));
}

/** 地面裂紋：放射鋸齒線 */
function cracks(r: number, count: number, color: string): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.22;
    let prev = new THREE.Vector3(0, 0.03, 0);
    for (let s = 1; s <= 3; s++) {
      const rr = (r * s) / 3;
      const aa = a + Math.sin(i * 7 + s * 2.3) * 0.16;
      const next = new THREE.Vector3(Math.cos(aa) * rr, 0.03, Math.sin(aa) * rr * 0.62);
      g.add(strand(prev, next, 0.045 - s * 0.01, color, 0.9));
      prev = next;
    }
  }
  return g;
}

/** 蜘蛛徽記：橢圓身軀 + 八條彎腿 */
function spiderEmblem(scale: number, color: string): THREE.Group {
  const g = new THREE.Group();
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), mat(color, 0.95, true));
  abdomen.scale.set(0.78, 1.25, 0.4);
  abdomen.position.y = -0.28;
  g.add(abdomen);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mat(color, 0.95, true));
  head.scale.set(0.9, 1.05, 0.42);
  head.position.y = 0.38;
  g.add(head);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hipY = 0.42 - i * 0.3;
      const knee = new THREE.Vector3(side * (0.95 + i * 0.14), hipY + 0.62 - i * 0.34, 0);
      const foot = new THREE.Vector3(side * (1.55 + i * 0.2), hipY + 0.95 - i * 0.72, 0);
      g.add(strand(new THREE.Vector3(side * 0.16, hipY, 0), knee, 0.075, color, 0.95));
      g.add(strand(knee, foot, 0.055, color, 0.95));
    }
  }
  g.scale.setScalar(scale);
  return g;
}

// ── 15 招構成 ───────────────────────────────────────────────────────────────
export function createSpidermanVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  const f = facing >= 0 ? 1 : -1;
  let fx: SpideyEffect;
  switch (style) {
    case 'spidey_web_shot': { // 1 蛛絲射擊：腕部錐形絲束收束 → 蛛絲球疾射 + 槍口絲環
      fx = new SpideyEffect(0.5);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const s = strand(new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(f * 1.15, Math.cos(a) * 0.3, Math.sin(a) * 0.2), 0.026, WEB, 0.85);
        s.position.set(f * 0.75, 1.35, 0.3);
        fx.add(s, { vx: f * 7, delay: i * 0.012 });
      }
      const ball = webBall(0.3);
      ball.position.set(f * 1.15, 1.35, 0.32);
      fx.add(ball, { vx: f * 13, spinZ: f * 9, spinY: 6 });
      const muzzle = ring(0.34, 0.045, SILVER);
      muzzle.position.set(f * 0.8, 1.35, 0.36);
      muzzle.rotation.y = Math.PI / 2;
      fx.add(muzzle, { grow: 2.2 });
      break;
    }
    case 'spidey_web_swing': { // 2 蛛絲擺盪突進：斜上雙錨纜 + 擺盪弧形絲跡 + 踢擊環
      fx = new SpideyEffect(0.62);
      for (let i = 0; i < 2; i++) {
        const cable = strand(new THREE.Vector3(0, 1.5, 0.25 + i * 0.12),
          new THREE.Vector3(f * (3.6 - i * 0.7), 5.6 - i * 0.5, 0.2), 0.04 - i * 0.012, i ? SILVER : WEB, 0.92);
        fx.add(cable, { vx: f * 3.2, vy: 1.1, delay: i * 0.05 });
      }
      const arc = ring(2.5, 0.07, WEB, 0.75, Math.PI * 0.55);
      arc.position.set(f * 0.4, 3.4, 0.18);
      arc.rotation.z = f > 0 ? Math.PI * 1.12 : -Math.PI * 0.12;
      fx.add(arc, { spinZ: f * 1.9, grow: 0.35 });
      const arc2 = ring(1.9, 0.05, BLUE, 0.55, Math.PI * 0.5);
      arc2.position.set(f * 0.4, 3.4, 0.12);
      arc2.rotation.z = arc.rotation.z;
      fx.add(arc2, { spinZ: f * 1.9, delay: 0.06 });
      const kick = ring(0.55, 0.06, RED, 0.85);
      kick.position.set(f * 1.35, 1.05, 0.4);
      fx.add(kick, { vx: f * 8, vy: 2.5, grow: 1.9, delay: 0.08 });
      break;
    }
    case 'spidey_web_net': { // 3 蜘蛛網張開：放射蛛網盤瞬間編織展開 + 外緣錨點
      fx = new SpideyEffect(0.72);
      const net = webDisc(1.85, 10, 4);
      net.position.set(f * 1.85, 1.3, 0.34);
      net.rotation.z = 0.2;
      fx.add(net, { vx: f * 2.6, grow: 1.15, spinZ: f * 0.7 });
      const net2 = webDisc(1.3, 8, 3, SILVER, 0.7);
      net2.position.set(f * 1.85, 1.3, 0.26);
      fx.add(net2, { vx: f * 2.2, grow: 1.3, spinZ: -f * 0.9, delay: 0.07 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const anchor = webBall(0.11, SILVER);
        anchor.position.set(f * 1.85 + Math.cos(a) * 1.7, 1.3 + Math.sin(a) * 1.7, 0.38);
        fx.add(anchor, { vx: Math.cos(a) * 3.4 + f * 2, vy: Math.sin(a) * 3.4, delay: 0.1 });
      }
      break;
    }
    case 'spidey_twin_stream': { // 12 雙腕連射蛛束：上下雙股編織絲流錯拍噴射
      fx = new SpideyEffect(0.6);
      const upper = braid(3.4, 0.17, 3.2, 0.075, WEB);
      upper.position.set(f * 0.8, 1.58, 0.32);
      if (f < 0) upper.rotation.y = Math.PI;
      fx.add(upper, { vx: f * 9.5 });
      const lower = braid(3.4, 0.2, 2.7, 0.085, SILVER);
      lower.position.set(f * 0.8, 1.04, 0.38);
      if (f < 0) lower.rotation.y = Math.PI;
      fx.add(lower, { vx: f * 9.5, delay: 0.11 });
      for (const [hy, d] of [[1.58, 0], [1.04, 0.11]] as const) {
        const b = webBall(0.24);
        b.position.set(f * 1.3, hy, 0.36);
        fx.add(b, { vx: f * 15, spinZ: f * 10, delay: d });
        const m = ring(0.3, 0.04, WEB, 0.8);
        m.position.set(f * 0.85, hy, 0.4);
        m.rotation.y = Math.PI / 2;
        fx.add(m, { grow: 2, delay: d });
      }
      break;
    }
    case 'spidey_web_lasso': { // 21 回旋蛛鞭飛踢：套索環橫掃 + 鞭尾螺旋 + 後空翻弧
      fx = new SpideyEffect(0.7);
      const loop = webDisc(1.05, 8, 2);
      loop.position.set(f * 2.1, 1.25, 0.36);
      fx.add(loop, { vx: f * 4.5, spinZ: f * 5.5, grow: 0.55 });
      const whip = braid(2.6, 0.34, 1.6, 0.06, WEB);
      whip.position.set(-f * 0.4, 1.3, 0.3);
      if (f < 0) whip.rotation.y = Math.PI;
      fx.add(whip, { vx: f * 5, vy: 0.8, spinZ: f * 1.2, delay: 0.04 });
      const flip = ring(1.35, 0.055, BLUE, 0.6, Math.PI * 1.15);
      flip.position.set(-f * 0.5, 1.7, 0.15);
      flip.rotation.z = f > 0 ? 0.4 : Math.PI - 0.4;
      fx.add(flip, { spinZ: f * 3.4 });
      const kick = ring(0.5, 0.06, RED, 0.85);
      kick.position.set(f * 1.9, 1.15, 0.44);
      fx.add(kick, { vx: f * 7, grow: 2, delay: 0.16 });
      break;
    }
    case 'spidey_anchor_drop': { // 13 高空蛛錨急墜：垂吊纜線 + 錨球急墜 → 地面蛛網震坑
      fx = new SpideyEffect(0.85);
      const cable = strand(new THREE.Vector3(f * 0.7, 1.4, 0.3),
        new THREE.Vector3(f * 0.7, 6.2, 0.3), 0.04, WEB, 0.92);
      fx.add(cable, { vy: -3.5 });
      const anchor = webBall(0.52, SILVER);
      anchor.position.set(f * 0.7, 2.6, 0.34);
      fx.add(anchor, { vy: -13, gravity: 6, spinZ: f * 3 });
      const gw = groundWeb(1.9, 10, 3);
      gw.position.set(f * 0.7, 0.1, 0.1);
      fx.add(gw, { grow: 1.5, delay: 0.24 });
      const shock = groundRing(1.2, SILVER, 0.9);
      shock.position.set(f * 0.7, 0.14, 0);
      fx.add(shock, { grow: 2.6, delay: 0.24 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.TetrahedronGeometry(0.17), mat('#475569', 0.95));
        shard.position.set(f * 0.7, 0.3, 0.25);
        fx.add(shard, { vx: Math.cos(a) * 6.5, vy: 6 + (i % 3) * 2, gravity: 20, spinZ: 9, delay: 0.26 });
      }
      break;
    }
    case 'spidey_web_shock': { // 31 同心蛛震環：三層地面蛛網環依序擴散 + 拳擊柱
      fx = new SpideyEffect(0.8);
      for (let i = 0; i < 3; i++) {
        const gw = groundWeb(1.15 + i * 0.75, 10, 2, i === 1 ? SILVER : WEB, 0.9 - i * 0.12);
        gw.position.set(0, 0.09 + i * 0.03, 0.08);
        gw.rotation.z = i * 0.31;
        fx.add(gw, { grow: 1.35 - i * 0.22, delay: i * 0.11 });
        const gr = groundRing(1.25 + i * 0.8, i === 2 ? RED : SILVER, 0.85);
        gr.position.set(0, 0.13, 0);
        fx.add(gr, { grow: 1.5 - i * 0.25, delay: i * 0.11 });
      }
      const fist = ring(0.62, 0.09, WEB, 0.9);
      fist.position.set(0, 0.95, 0.42);
      fx.add(fist, { vy: -2.5, grow: 1.8 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const s = strand(new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(Math.cos(a) * 1.3, 0.85, Math.sin(a) * 0.5), 0.03, WEB, 0.8);
        s.position.y = 0.15;
        fx.add(s, { delay: 0.08 + i * 0.02 });
      }
      break;
    }
    case 'spidey_web_tornado': { // 23 蛛絲旋風龍捲：雙股絲流螺旋龍捲 + 網盤底座
      fx = new SpideyEffect(0.85);
      const h1 = helix(1.05, 4.6, 3.2, 0.085, WEB, 0.92);
      h1.position.y = 2.4;
      fx.add(h1, { spinY: 9 });
      const h2 = helix(0.85, 4.2, 3.2, 0.065, BLUE, 0.7);
      h2.position.y = 2.3;
      h2.rotation.y = Math.PI;
      fx.add(h2, { spinY: 9, delay: 0.05 });
      const h3 = helix(1.2, 3.6, 2.4, 0.05, RED, 0.55);
      h3.position.y = 2.1;
      fx.add(h3, { spinY: -7, delay: 0.1 });
      const base = groundWeb(1.35, 10, 3);
      base.position.y = 0.1;
      fx.add(base, { grow: 0.9, spinY: 3 });
      for (let i = 0; i < 6; i++) {
        const b = webBall(0.15, SILVER);
        fx.add(b, { orbitR: 1.25, orbitSpeed: 10, orbitPhase: (i / 6) * Math.PI * 2, orbitCY: 0.9 + i * 0.62, spinZ: 8 });
      }
      break;
    }
    case 'spidey_spider_sense': { // 32 蜘蛛感應反擊：頭部紅色鋸齒感應線放射 → 閃現殘像弧 + 重拳環
      fx = new SpideyEffect(0.68);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.08 + (i / 8) * 0.84);
        const len = 0.75 + (i % 3) * 0.28;
        const spike = strand(
          new THREE.Vector3(Math.cos(a) * 0.34, 2.15 + Math.sin(a) * 0.34, 0.42),
          new THREE.Vector3(Math.cos(a) * (0.34 + len), 2.15 + Math.sin(a) * (0.34 + len), 0.42),
          0.05, i % 2 ? RED : DEEPRED, 0.95);
        fx.add(spike, { delay: i * 0.018, grow: 0.5 });
      }
      const halo = ring(0.52, 0.05, RED, 0.9);
      halo.position.set(0, 2.15, 0.4);
      fx.add(halo, { grow: 1.7 });
      for (let i = 0; i < 3; i++) {
        const ghost = ring(1.25 - i * 0.18, 0.06, i ? SILVER : RED, 0.6 - i * 0.13, Math.PI * 1.25);
        ghost.position.set(f * (0.35 + i * 0.62), 1.3, 0.3 - i * 0.05);
        ghost.rotation.z = f > 0 ? -0.65 : Math.PI + 0.65;
        ghost.scale.y = 1.35;
        fx.add(ghost, { vx: f * 6, delay: 0.17 + i * 0.05 });
      }
      const punch = ring(0.58, 0.1, RED, 0.95);
      punch.position.set(f * 2.15, 1.2, 0.46);
      fx.add(punch, { vx: f * 5, grow: 2.3, delay: 0.3 });
      const emblem = spiderEmblem(0.42, RED);
      emblem.position.set(0, 2.95, 0.44);
      fx.add(emblem, { vy: 1.6, grow: 0.6 });
      break;
    }
    case 'spidey_web_blades': { // 123 交鋒銀絲雙刃：雙刃交叉 X 斬 + 第二段紅刃擴張
      fx = new SpideyEffect(0.85);
      for (const dir of [-1, 1]) {
        const b = blade(4.3, WEB);
        b.position.set(f * 1.85, 1.3, 0.42);
        b.rotation.z = dir * 0.72;
        fx.add(b, { vx: f * 5.5, spinZ: dir * 1.6, grow: 0.45 });
        const edge = blade(3.5, SILVER);
        edge.position.set(f * 1.85, 1.3, 0.36);
        edge.rotation.z = dir * 0.72 + 0.1;
        fx.add(edge, { vx: f * 5, delay: 0.05 });
      }
      for (const dir of [-1, 1]) {
        const b = blade(5.4, RED);
        b.position.set(f * 1.95, 1.3, 0.48);
        b.rotation.z = dir * 0.66;
        fx.add(b, { vx: f * 3.5, grow: 0.8, delay: 0.3 });
      }
      const net = webDisc(1.25, 8, 2, SILVER, 0.65);
      net.position.set(f * 1.85, 1.3, 0.28);
      fx.add(net, { spinZ: f * 2.4, grow: 1.2, delay: 0.06 });
      const shock = ring(0.7, 0.08, RED, 0.9);
      shock.position.set(f * 1.95, 1.3, 0.5);
      fx.add(shock, { grow: 2.7, delay: 0.3 });
      break;
    }
    case 'spidey_grapple_upper': { // 132 鈎索昇龍重拳：水平鈎索拉近 → 紅色螺旋昇龍柱
      fx = new SpideyEffect(0.9);
      const grapple = braid(4.2, 0.1, 4.5, 0.06, WEB);
      grapple.position.set(f * 0.7, 1.45, 0.36);
      if (f < 0) grapple.rotation.y = Math.PI;
      fx.add(grapple, { vx: f * 8 });
      const hook = webBall(0.26, SILVER);
      hook.position.set(f * 1.4, 1.45, 0.4);
      fx.add(hook, { vx: f * 16, spinZ: f * 8 });
      const column = helix(0.95, 4.8, 3.4, 0.11, RED, 0.92);
      column.position.set(f * 1.25, 2.6, 0.3);
      fx.add(column, { spinY: 10, vy: 2.2, delay: 0.28 });
      const column2 = helix(0.7, 4.4, 3.4, 0.07, WEB, 0.85);
      column2.position.set(f * 1.25, 2.5, 0.38);
      column2.rotation.y = Math.PI;
      fx.add(column2, { spinY: 10, vy: 2.2, delay: 0.33 });
      const fist = ring(0.66, 0.1, RED, 0.95);
      fist.position.set(f * 1.25, 1.55, 0.48);
      fist.rotation.x = Math.PI / 2;
      fx.add(fist, { vy: 9, grow: 1.6, delay: 0.28 });
      const base = groundWeb(1.3, 8, 2, SILVER, 0.8);
      base.position.set(f * 1.25, 0.1, 0.1);
      fx.add(base, { grow: 1.3, delay: 0.28 });
      break;
    }
    case 'spidey_cocoon_dome': { // 213 六角蛛繭防壁：六角線框穹頂 + 繭絲纏繞 → 震裂爆發
      fx = new SpideyEffect(1.05);
      const dome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.05, 1),
        new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.5, wireframe: true, depthWrite: false }));
      dome.position.y = 1.15;
      dome.scale.y = 1.08;
      fx.add(dome, { spinY: 1.8, grow: 0.3 });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(1.95, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.66),
        mat('#dbeafe', 0.22, true));
      shell.position.y = 0.2;
      fx.add(shell, { grow: 0.3, spinY: -1.2 });
      for (let i = 0; i < 4; i++) {
        const wrap = helix(1.75 - i * 0.16, 2.5, 1.7, 0.045, WEB, 0.85);
        wrap.position.y = 1.35;
        wrap.rotation.y = i * (Math.PI / 2);
        fx.add(wrap, { spinY: 2.6, delay: i * 0.07 });
      }
      const rim = groundWeb(2.05, 12, 3, SILVER, 0.85);
      rim.position.y = 0.1;
      fx.add(rim, { grow: 0.55 });
      const burst = ring(0.9, 0.1, WEB, 0.95);
      burst.position.y = 1.25;
      fx.add(burst, { grow: 3.1, delay: 0.58 });
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const shard = blade(0.85, i % 2 ? WEB : '#93c5fd');
        shard.position.set(Math.cos(a) * 1.7, 1.25 + Math.sin(a) * 1.1, 0.4);
        shard.rotation.z = a;
        fx.add(shard, { vx: Math.cos(a) * 8, vy: Math.sin(a) * 6, spinZ: 7, delay: 0.58 });
      }
      break;
    }
    case 'spidey_dart_volley': { // 231 蛛箭齊發連襲：四支蛛箭扇形錯拍 + 末支紅箭
      fx = new SpideyEffect(0.78);
      const angles = [0.32, 0.1, -0.14, -0.36];
      angles.forEach((ang, i) => {
        const d = dart(1.35, i === 3 ? RED : WEB);
        d.position.set(f * 1.15, 1.75 - i * 0.3, 0.36 + i * 0.03);
        d.rotation.z = f > 0 ? ang : Math.PI - ang;
        fx.add(d, { vx: f * Math.cos(ang) * 16, vy: Math.sin(ang) * 16, delay: i * 0.09 });
        const trail = braid(1.7, 0.09, 2.4, 0.035, SILVER);
        trail.position.copy(d.position);
        trail.rotation.z = f > 0 ? ang + Math.PI : -ang;
        fx.add(trail, { vx: f * Math.cos(ang) * 13, vy: Math.sin(ang) * 13, delay: i * 0.09 });
      });
      const flip = ring(1.2, 0.05, BLUE, 0.55, Math.PI * 1.1);
      flip.position.set(-f * 0.45, 1.9, 0.15);
      flip.rotation.z = f > 0 ? 0.5 : Math.PI - 0.5;
      fx.add(flip, { spinZ: f * 3.8 });
      break;
    }
    case 'spidey_web_crater': { // 312 赤網裂地重擊：躍起紅網砸地 → 赤蛛網震坑 + 裂紋 + 碎石
      fx = new SpideyEffect(0.95);
      const net = webDisc(1.55, 10, 3, RED, 0.92);
      net.position.set(f * 0.85, 2.5, 0.36);
      net.rotation.x = -0.9;
      fx.add(net, { vy: -11, gravity: 8, spinZ: f * 2.2 });
      const gw = groundWeb(2.5, 12, 4, RED, 0.9);
      gw.position.set(f * 0.85, 0.1, 0.1);
      fx.add(gw, { grow: 1.25, delay: 0.3 });
      const cr = cracks(3.3, 9, '#7f1d1d');
      cr.position.set(f * 0.85, 0.06, 0.05);
      fx.add(cr, { grow: 1.05, delay: 0.32 });
      const shock = groundRing(1.5, WEB, 0.92);
      shock.position.set(f * 0.85, 0.15, 0);
      fx.add(shock, { grow: 2.5, delay: 0.3 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.TetrahedronGeometry(0.2 - (i % 3) * 0.04),
          mat(i % 4 === 0 ? RED : '#334155', 0.95));
        shard.position.set(f * 0.85, 0.35, 0.28);
        fx.add(shard, { vx: Math.cos(a) * 8.5, vy: 6.5 + (i % 4) * 2.2, gravity: 22, spinZ: 10, delay: 0.32 });
      }
      break;
    }
    case 'spidey_spider_nova': { // 321 赤紅蛛影風暴・終：巨型蛛徽浮現 + 千絲放射 + 紅藍雙環風暴
      fx = new SpideyEffect(1.25);
      const emblem = spiderEmblem(1.55, DEEPRED);
      emblem.position.set(0, 2.35, 0.3);
      fx.add(emblem, { grow: 0.55, vy: 0.7 });
      const emblemGlow = spiderEmblem(1.72, RED);
      emblemGlow.position.set(0, 2.35, 0.2);
      fx.add(emblemGlow, { grow: 0.75, delay: 0.1 });
      const net = webDisc(3.1, 12, 4, WEB, 0.75);
      net.position.set(0, 2.2, 0.12);
      fx.add(net, { spinZ: 1.5, grow: 0.85, delay: 0.08 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const s = strand(new THREE.Vector3(Math.cos(a) * 1.1, 2.2 + Math.sin(a) * 1.1, 0.38),
          new THREE.Vector3(Math.cos(a) * 3.3, 2.2 + Math.sin(a) * 3.3, 0.38),
          0.04, i % 2 ? WEB : RED, 0.9);
        fx.add(s, { vx: Math.cos(a) * 5.5, vy: Math.sin(a) * 5.5, delay: 0.16 + (i % 4) * 0.04 });
      }
      const storm1 = helix(2.3, 5.2, 2.8, 0.09, RED, 0.8);
      storm1.position.y = 2.5;
      fx.add(storm1, { spinY: 7.5, delay: 0.12 });
      const storm2 = helix(2.6, 4.6, 2.8, 0.06, BLUE, 0.6);
      storm2.position.y = 2.3;
      storm2.rotation.y = Math.PI;
      fx.add(storm2, { spinY: 7.5, delay: 0.18 });
      const gw = groundWeb(2.9, 12, 4, RED, 0.88);
      gw.position.y = 0.1;
      fx.add(gw, { grow: 1.15, spinY: 2.2, delay: 0.14 });
      const shock = groundRing(1.9, DEEPRED, 0.95);
      shock.position.y = 0.15;
      fx.add(shock, { grow: 2.4, delay: 0.2 });
      break;
    }
    default:
      return null;
  }
  fx.group.position.set(x, y, 0);
  return fx;
}
