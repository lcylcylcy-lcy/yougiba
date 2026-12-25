import * as THREE from 'three';
import { BespokeVfxEffect, cachedGeometry, disposeEffectObject, pooledBasicMaterial } from './pikaVfxHelpers';

/**
 * 酪梨專屬 VFX 模組（第四批，比照大耳狗/蜘蛛人規格）。
 * 15 招各自有獨立輪廓構成：拋物果核+果肉環 / 滾輪胎紋環 / 果殼雙半護盾 /
 * 大地裂環+碎石柱 / 三核軌道環 / 翠藤螺旋鞭 / 翡翠晶簇拳 / 盤根岩柱 /
 * 隕星火尾+震坑 / 森綠葉片龍捲 / 金種破片放射 / 草木穹頂+藤編 /
 * 三連果核砲口環 / 碧綠地裂交叉刃 / 翡翠泰坦徽記+晶簇衝擊。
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

const FLESH = '#c8de7a';
const LIME = '#a3e635';
const GREEN = '#4ade80';
const DEEP = '#16a34a';
const EMERALD = '#10b981';
const PIT = '#78350f';
const PIT_LT = '#b45309';
const GOLD = '#facc15';
const AMBER = '#f59e0b';
const ROCK = '#57534e';

function mat(color: string, opacity: number, additive = false): THREE.MeshBasicMaterial {
  return pooledBasicMaterial(color, opacity, additive);
}

class AvoEffect implements BespokeVfxEffect {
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
  return new THREE.Mesh(cachedGeometry(`avo-splash:${r}:${tube}:${arc}`, () => splashGeo(r, arc)), mat(color, opacity, true));
}

function groundRing(r: number, color: string, opacity = 0.8): THREE.Mesh {
  const m = ring(r, 0.07, color, opacity);
  m.rotation.x = Math.PI / 2;
  return m;
}

/** 兩點之間的藤/根（細圓柱） */
function stem(a: THREE.Vector3, b: THREE.Vector3, tube: number, color: string, opacity = 0.92): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(cachedGeometry(`avo-stem:${tube}:${len.toFixed(3)}`, () => new THREE.CylinderGeometry(tube, tube * 0.8, len, 7)), mat(color, opacity, true));
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** 果核：棕褐橢球 + 高光斑 + 果肉色赤道環 */
function pit(r: number, color = PIT): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(cachedGeometry(`avo-pit:${r}`, () => new THREE.SphereGeometry(r, 18, 14)), mat(color, 0.97));
  core.scale.set(0.92, 1.12, 0.92);
  g.add(core);
  const hi = new THREE.Mesh(new THREE.SphereGeometry(r * 0.34, 10, 8), mat(PIT_LT, 0.9, true));
  hi.position.set(r * 0.38, r * 0.52, r * 0.72);
  g.add(hi);
  const band = ring(r * 0.98, r * 0.1, FLESH, 0.85);
  band.rotation.x = Math.PI / 2.4;
  g.add(band);
  return g;
}

/** 葉片：尖橢圓擠出 + 中脈 */
function leaf(len: number, color = GREEN): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, -len / 2);
  shape.quadraticCurveTo(len * 0.34, 0, 0, len / 2);
  shape.quadraticCurveTo(-len * 0.34, 0, 0, -len / 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
  geo.center();
  g.add(new THREE.Mesh(geo, mat(color, 0.92, true)));
  g.add(stem(new THREE.Vector3(0, -len / 2, 0.04), new THREE.Vector3(0, len / 2, 0.04), 0.022, FLESH, 0.85));
  return g;
}

/** 新芽：莖 + 雙葉 */
function sprout(scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(stem(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.55, 0), 0.05, DEEP, 0.95));
  const l1 = leaf(0.62, GREEN); l1.position.set(-0.24, 0.72, 0); l1.rotation.z = 0.8; g.add(l1);
  const l2 = leaf(0.62, LIME); l2.position.set(0.24, 0.72, 0); l2.rotation.z = -0.8; g.add(l2);
  g.scale.setScalar(scale);
  return g;
}

/** 藤蔓鞭：正弦曲線管 + 沿途葉片 */
function vine(len: number, amp: number, waves: number, color = GREEN): THREE.Group {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  const n = 56;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(new THREE.Vector3(t * len, Math.sin(t * waves * Math.PI * 2) * amp * (0.4 + t), Math.cos(t * waves * Math.PI * 2) * amp * 0.5));
  }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.075, 7), mat(color, 0.94, true)));
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const lf = leaf(0.5, i % 2 ? LIME : GREEN);
    lf.position.set(t * len, Math.sin(t * waves * Math.PI * 2) * amp * (0.4 + t) + 0.28, 0.08);
    lf.rotation.z = -0.7 + (i % 3) * 0.5;
    g.add(lf);
  }
  const tip = pit(0.17, PIT_LT);
  tip.position.set(len, Math.sin(waves * Math.PI * 2) * amp * 1.4, 0);
  g.add(tip);
  return g;
}

/** 螺旋藤柱 */
function helix(r: number, height: number, turns: number, tube: number, color: string, opacity = 0.88): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    const rr = r * (0.3 + 0.7 * t);
    pts.push(new THREE.Vector3(Math.cos(a) * rr, (t - 0.5) * height, Math.sin(a) * rr * 0.6));
  }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, tube, 7), mat(color, opacity, true));
}

/** 晶簇：多根六角晶柱放射 */
function crystalCluster(r: number, count: number, color = EMERALD): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const h = r * (1.5 + (i % 3) * 0.45);
    const c = new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, h, 6), mat(i % 2 ? color : GREEN, 0.92, true));
    c.position.set(Math.cos(a) * r * 0.55, h * 0.32, Math.sin(a) * r * 0.3);
    c.rotation.z = -Math.cos(a) * 0.42;
    c.rotation.x = Math.sin(a) * 0.3;
    g.add(c);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.55), mat(GOLD, 0.9, true));
  core.position.y = r * 0.5;
  g.add(core);
  return g;
}

/** 岩柱：粗錐 + 纏根螺旋 + 頂部碎石 */
function rootPillar(h: number): THREE.Group {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.85, h, 8), mat(ROCK, 0.96));
  rock.position.y = h / 2;
  g.add(rock);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.9, 8), mat('#78716c', 0.96));
  cap.position.y = h + 0.4;
  g.add(cap);
  const wrap = helix(0.72, h * 0.92, 2.6, 0.09, DEEP, 0.95);
  wrap.position.y = h / 2;
  g.add(wrap);
  const wrap2 = helix(0.78, h * 0.8, 2.6, 0.055, LIME, 0.8);
  wrap2.position.y = h / 2;
  wrap2.rotation.y = Math.PI;
  g.add(wrap2);
  const sp = sprout(0.9);
  sp.position.y = h + 0.75;
  g.add(sp);
  return g;
}

/** 地面裂紋：放射鋸齒 + 翠綠光邊 */
function cracks(r: number, count: number, color = DEEP): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.22;
    let prev = new THREE.Vector3(0, 0.04, 0);
    for (let s = 1; s <= 3; s++) {
      const rr = (r * s) / 3;
      const aa = a + Math.sin(i * 7 + s * 2.3) * 0.16;
      const next = new THREE.Vector3(Math.cos(aa) * rr, 0.04, Math.sin(aa) * rr * 0.62);
      g.add(stem(prev, next, 0.07 - s * 0.015, s === 1 ? LIME : color, 0.92));
      prev = next;
    }
  }
  return g;
}

/** 刃狀裂波 */
function blade(len: number, color: string): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-len / 2, 0);
  shape.quadraticCurveTo(0, len * 0.15, len / 2, 0);
  shape.quadraticCurveTo(0, -len * 0.15, -len / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
  geo.center();
  return new THREE.Mesh(geo, mat(color, 0.94, true));
}

/** 酪梨徽記：梨形外殼 + 果肉內層 + 果核 + 新芽 */
function avoEmblem(scale: number): THREE.Group {
  const g = new THREE.Group();
  const pear = (w: number, h: number): THREE.Shape => {
    const s = new THREE.Shape();
    s.moveTo(0, h / 2);
    s.bezierCurveTo(w * 0.62, h / 2, w * 0.55, h * 0.08, w * 0.86, -h * 0.18);
    s.bezierCurveTo(w * 1.02, -h * 0.48, w * 0.55, -h / 2, 0, -h / 2);
    s.bezierCurveTo(-w * 0.55, -h / 2, -w * 1.02, -h * 0.48, -w * 0.86, -h * 0.18);
    s.bezierCurveTo(-w * 0.55, h * 0.08, -w * 0.62, h / 2, 0, h / 2);
    return s;
  };
  const outer = new THREE.Mesh(
    new THREE.ExtrudeGeometry(pear(1.05, 2.5), { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06 }),
    mat(DEEP, 0.95, true));
  outer.position.z = -0.11;
  g.add(outer);
  const inner = new THREE.Mesh(
    new THREE.ExtrudeGeometry(pear(0.86, 2.18), { depth: 0.24, bevelEnabled: false }),
    mat(FLESH, 0.95, true));
  inner.position.z = -0.05;
  g.add(inner);
  const core = pit(0.46);
  core.position.set(0, -0.52, 0.22);
  g.add(core);
  const sp = sprout(1.15);
  sp.position.y = 1.28;
  g.add(sp);
  g.scale.setScalar(scale);
  return g;
}

function shards(fx: AvoEffect, cx: number, cy: number, count: number, speed: number, delay: number, colors: string[]): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.2 - (i % 3) * 0.04),
      mat(colors[i % colors.length], 0.95));
    s.position.set(cx, cy, 0.28);
    fx.add(s, { vx: Math.cos(a) * speed, vy: 5.5 + (i % 4) * 2.2, gravity: 22, spinZ: 10, spinX: 6, delay });
  }
}

function leafBurst(fx: AvoEffect, cx: number, cy: number, count: number, delay = 0): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const lf = leaf(0.55, i % 2 ? LIME : GREEN);
    lf.position.set(cx, cy, 0.36);
    lf.rotation.z = a;
    fx.add(lf, { vx: Math.cos(a) * 6.5, vy: Math.sin(a) * 5 + 3, gravity: 9, spinZ: 8, delay: delay + i * 0.015 });
  }
}

// ── 15 招構成 ───────────────────────────────────────────────────────────────
export function createAvocadoVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  const f = facing >= 0 ? 1 : -1;
  let fx: AvoEffect;
  switch (style) {
    case 'avo_pit_toss': { // 1 果核投擲：蓄力果肉環收束 → 巨核拋物疾射 + 葉片尾跡
      fx = new AvoEffect(0.55);
      const charge = ring(0.55, 0.07, LIME, 0.9);
      charge.position.set(f * 0.85, 1.35, 0.38);
      fx.add(charge, { grow: -1.1 });
      const p = pit(0.42);
      p.position.set(f * 1.1, 1.45, 0.36);
      fx.add(p, { vx: f * 13, vy: 4.5, gravity: 7, spinZ: f * 8 });
      for (let i = 0; i < 5; i++) {
        const lf = leaf(0.42, i % 2 ? GREEN : LIME);
        lf.position.set(f * (0.75 - i * 0.12), 1.3 + Math.sin(i * 1.7) * 0.3, 0.3);
        fx.add(lf, { vx: f * (7 - i), vy: 2.5, gravity: 8, spinZ: 9, delay: 0.04 + i * 0.045 });
      }
      const muzzle = ring(0.4, 0.05, FLESH, 0.85);
      muzzle.position.set(f * 0.9, 1.35, 0.42);
      muzzle.rotation.y = Math.PI / 2;
      fx.add(muzzle, { grow: 2.1 });
      break;
    }
    case 'avo_spin_crash': { // 2 旋轉滾輪衝撞：胎紋滾輪環 + 果皮甲片 + 地面塵葉軌
      fx = new AvoEffect(0.62);
      const wheel = ring(1.05, 0.22, DEEP, 0.95);
      wheel.position.set(f * 0.4, 1.05, 0.3);
      fx.add(wheel, { vx: f * 9, spinZ: -f * 11 });
      const flesh = ring(0.78, 0.13, FLESH, 0.9);
      flesh.position.set(f * 0.4, 1.05, 0.38);
      fx.add(flesh, { vx: f * 9, spinZ: -f * 11 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.3), mat(i % 2 ? '#2d5a27' : LIME, 0.95));
        tread.position.set(f * 0.4 + Math.cos(a) * 1.18, 1.05 + Math.sin(a) * 1.18, 0.34);
        tread.rotation.z = a;
        fx.add(tread, { vx: f * 9, spinZ: -f * 2 });
      }
      const hub = pit(0.34);
      hub.position.set(f * 0.4, 1.05, 0.44);
      fx.add(hub, { vx: f * 9, spinZ: -f * 11 });
      for (let i = 0; i < 6; i++) {
        const lf = leaf(0.45, GREEN);
        lf.position.set(-f * i * 0.4, 0.35 + (i % 3) * 0.3, 0.25);
        fx.add(lf, { vx: -f * 5, vy: 3.5, gravity: 10, spinZ: 8, delay: i * 0.05 });
      }
      break;
    }
    case 'avo_shell_counter': { // 3 果殼震反擊：雙半果殼合攏護盾 → 震開 + 核芯脈衝
      fx = new AvoEffect(0.8);
      for (const side of [-1, 1]) {
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(1.5, 20, 14, side < 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI),
          mat(side < 0 ? DEEP : '#2d5a27', 0.72, true));
        shell.position.set(side * 0.22, 1.1, 0.2);
        shell.scale.y = 1.18;
        fx.add(shell, { vx: side * 3.2, delay: 0.34, spinY: side * 2.2 });
        const rim = ring(1.5, 0.06, FLESH, 0.9, Math.PI);
        rim.position.set(side * 0.22, 1.1, 0.42);
        rim.rotation.z = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        rim.scale.y = 1.18;
        fx.add(rim, { vx: side * 3.2, delay: 0.34 });
      }
      const core = pit(0.4);
      core.position.set(0, 1.1, 0.46);
      fx.add(core, { grow: 0.7, spinZ: 3 });
      const pulse = ring(0.65, 0.08, LIME, 0.95);
      pulse.position.set(0, 1.1, 0.5);
      fx.add(pulse, { grow: 3, delay: 0.34 });
      const gr = groundRing(1.5, LIME, 0.9);
      gr.position.y = 0.12;
      fx.add(gr, { grow: 1.9, delay: 0.34 });
      leafBurst(fx, 0, 1.15, 8, 0.36);
      break;
    }
    case 'avo_earth_stomp': { // 12 大地重踏震波：裂環三段擴散 + 碎石柱 + 新芽震出
      fx = new AvoEffect(0.85);
      for (let i = 0; i < 3; i++) {
        const gr = groundRing(1.05 + i * 0.75, i === 1 ? FLESH : LIME, 0.92 - i * 0.12);
        gr.position.y = 0.1 + i * 0.03;
        fx.add(gr, { grow: 1.55 - i * 0.25, delay: i * 0.1 });
      }
      const cr = cracks(3.1, 9);
      cr.position.y = 0.05;
      fx.add(cr, { grow: 1.05, delay: 0.05 });
      shards(fx, 0, 0.35, 12, 8.5, 0.06, [ROCK, PIT_LT, DEEP]);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        const sp = sprout(0.85);
        sp.position.set(Math.cos(a) * 1.7, 0.08, 0.22);
        fx.add(sp, { vy: 2.2, gravity: 7, delay: 0.16 + i * 0.05, spinZ: Math.cos(a) * 1.5 });
      }
      const fist = ring(0.6, 0.09, FLESH, 0.9);
      fist.position.set(0, 0.9, 0.44);
      fx.add(fist, { vy: -3, grow: 1.9 });
      break;
    }
    case 'avo_orbit_pits': { // 21 果核環繞護衛：三核軌道環 + 藤圈 + 果肉光暈
      fx = new AvoEffect(0.95);
      const orbit = ring(1.85, 0.05, GREEN, 0.8);
      orbit.position.y = 1.15;
      orbit.rotation.x = Math.PI / 2.25;
      fx.add(orbit, { spinZ: 2.6, grow: 0.35 });
      const orbit2 = ring(1.55, 0.04, FLESH, 0.65);
      orbit2.position.y = 1.15;
      orbit2.rotation.x = Math.PI / 1.8;
      fx.add(orbit2, { spinZ: -3.4, delay: 0.06 });
      for (let i = 0; i < 3; i++) {
        const p = pit(0.36);
        fx.add(p, { orbitR: 1.85, orbitSpeed: 8.5, orbitPhase: (i / 3) * Math.PI * 2, orbitCY: 1.15, spinZ: 9 });
        const lf = leaf(0.5, LIME);
        fx.add(lf, { orbitR: 1.85, orbitSpeed: 8.5, orbitPhase: (i / 3) * Math.PI * 2 + 0.55, orbitCY: 1.5, spinZ: 7 });
      }
      const halo = ring(0.72, 0.06, LIME, 0.85);
      halo.position.y = 1.15;
      fx.add(halo, { grow: 1.15, spinZ: 2 });
      break;
    }
    case 'avo_vine_whip': { // 13 翠藤長鞭掃擊：螺旋藤鞭橫掃 + 鞭梢果核 + 葉雨
      fx = new AvoEffect(0.68);
      const v = vine(4.1, 0.42, 1.9, GREEN);
      v.position.set(f * 0.35, 1.45, 0.34);
      if (f < 0) v.rotation.y = Math.PI;
      fx.add(v, { vx: f * 4.5, spinZ: f * 0.85 });
      const v2 = vine(3.6, 0.3, 2.4, LIME);
      v2.position.set(f * 0.35, 1.15, 0.26);
      if (f < 0) v2.rotation.y = Math.PI;
      fx.add(v2, { vx: f * 4, spinZ: -f * 0.6, delay: 0.07 });
      const crack = ring(0.5, 0.07, FLESH, 0.95);
      crack.position.set(f * 3.9, 1.5, 0.46);
      fx.add(crack, { vx: f * 3, grow: 2.4, delay: 0.18 });
      leafBurst(fx, f * 2.6, 1.45, 7, 0.14);
      const sp = sprout(1);
      sp.position.set(0, 2.15, 0.3);
      fx.add(sp, { vy: 1.4, grow: 0.5 });
      break;
    }
    case 'avo_emerald_slam': { // 31 翡翠重拳碎地：晶簇拳落點爆生 + 地裂 + 翡翠環
      fx = new AvoEffect(0.88);
      const cluster = crystalCluster(0.95, 7, EMERALD);
      cluster.position.set(f * 1.55, 0.08, 0.24);
      fx.add(cluster, { grow: 1.35, delay: 0.2, spinY: 1.6 });
      const punch = ring(0.68, 0.1, EMERALD, 0.95);
      punch.position.set(f * 1.55, 1.55, 0.46);
      fx.add(punch, { vy: -8, grow: 1.5 });
      const cr = cracks(2.9, 8, EMERALD);
      cr.position.set(f * 1.55, 0.05, 0.06);
      fx.add(cr, { grow: 1.1, delay: 0.22 });
      const gr = groundRing(1.4, EMERALD, 0.92);
      gr.position.set(f * 1.55, 0.12, 0);
      fx.add(gr, { grow: 2.2, delay: 0.2 });
      shards(fx, f * 1.55, 0.4, 10, 7.5, 0.24, [EMERALD, GREEN, ROCK]);
      const beam = stem(new THREE.Vector3(f * 1.55, 0.2, 0.3), new THREE.Vector3(f * 1.55, 3.6, 0.3), 0.16, LIME, 0.75);
      fx.add(beam, { vy: 3, delay: 0.2, grow: 0.6 });
      break;
    }
    case 'avo_root_upper': { // 23 盤根岩柱昇擊：纏根岩柱破土 + 側根 + 頂芽
      fx = new AvoEffect(0.9);
      const pillar = rootPillar(3.1);
      pillar.position.set(f * 1.25, -0.4, 0.22);
      fx.add(pillar, { vy: 7.5, delay: 0.08 });
      for (const side of [-1, 1]) {
        const sideRoot = rootPillar(1.5 + (side > 0 ? 0.4 : 0));
        sideRoot.position.set(f * 1.25 + side * 1.05, -0.35, 0.14);
        sideRoot.rotation.z = side * 0.34;
        fx.add(sideRoot, { vy: 6, delay: 0.18 + (side > 0 ? 0.06 : 0) });
      }
      const cr = cracks(2.4, 8);
      cr.position.set(f * 1.25, 0.05, 0.06);
      fx.add(cr, { grow: 1, delay: 0.1 });
      const gr = groundRing(1.25, LIME, 0.9);
      gr.position.set(f * 1.25, 0.12, 0);
      fx.add(gr, { grow: 2, delay: 0.1 });
      shards(fx, f * 1.25, 0.4, 9, 7, 0.12, [ROCK, PIT_LT, GREEN]);
      break;
    }
    case 'avo_meteor_drop': { // 32 巨核流星重墜：燃燒巨核斜墜 + 火尾 + 震坑裂環
      fx = new AvoEffect(1.0);
      const meteor = pit(0.78, '#92400e');
      meteor.position.set(f * 0.1, 3.1, 0.36);
      fx.add(meteor, { vx: f * 6.5, vy: -12, gravity: 9, spinZ: f * 5 });
      for (let i = 0; i < 7; i++) {
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24 - i * 0.02, 0.95, 8),
          mat(i % 2 ? AMBER : GOLD, 0.85, true));
        flame.position.set(f * (0.1 - i * 0.3), 3.45 + i * 0.42, 0.3);
        flame.rotation.z = f * 2.55;
        fx.add(flame, { vx: f * 5.5, vy: -9, delay: i * 0.03, spinZ: f * 4 });
      }
      const gw = groundRing(1.6, GOLD, 0.92);
      gw.position.set(f * 1.05, 0.12, 0);
      fx.add(gw, { grow: 2.4, delay: 0.34 });
      const cr = cracks(3.4, 10, '#92400e');
      cr.position.set(f * 1.05, 0.05, 0.06);
      fx.add(cr, { grow: 1.1, delay: 0.36 });
      shards(fx, f * 1.05, 0.4, 14, 9.5, 0.36, [ROCK, PIT_LT, GOLD]);
      leafBurst(fx, f * 1.05, 0.7, 8, 0.38);
      break;
    }
    case 'avo_guac_vortex': { // 123 森綠旋風漩渦：雙藤螺旋龍捲 + 葉片軌道 + 果核眼
      fx = new AvoEffect(1.05);
      const h1 = helix(1.15, 4.8, 3.1, 0.1, GREEN, 0.92);
      h1.position.y = 2.5;
      fx.add(h1, { spinY: 9.5 });
      const h2 = helix(0.92, 4.4, 3.1, 0.075, LIME, 0.8);
      h2.position.y = 2.4;
      h2.rotation.y = Math.PI;
      fx.add(h2, { spinY: 9.5, delay: 0.05 });
      const h3 = helix(1.35, 3.7, 2.3, 0.055, FLESH, 0.6);
      h3.position.y = 2.2;
      fx.add(h3, { spinY: -7.5, delay: 0.1 });
      for (let i = 0; i < 9; i++) {
        const lf = leaf(0.58, i % 2 ? LIME : GREEN);
        fx.add(lf, { orbitR: 1.35, orbitSpeed: 10.5, orbitPhase: (i / 9) * Math.PI * 2, orbitCY: 0.7 + i * 0.48, spinZ: 9 });
      }
      const eye = pit(0.42);
      eye.position.y = 4.85;
      fx.add(eye, { spinZ: 6, vy: 0.8, delay: 0.12 });
      const base = groundRing(1.45, GREEN, 0.9);
      base.position.y = 0.1;
      fx.add(base, { grow: 1.15, spinY: 3 });
      const cr = cracks(2.6, 8);
      cr.position.y = 0.05;
      fx.add(cr, { grow: 0.9, delay: 0.14 });
      break;
    }
    case 'avo_seed_shrapnel': { // 132 金種破片爆裂：金核壓縮 → 種刃放射 + 殼片
      fx = new AvoEffect(0.92);
      const core = pit(0.55, '#92400e');
      core.position.y = 1.35;
      fx.add(core, { grow: -0.9, spinZ: 5 });
      const charge = ring(0.95, 0.07, GOLD, 0.92);
      charge.position.y = 1.35;
      fx.add(charge, { grow: -1.5, spinZ: 4 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const b = blade(0.95, i % 2 ? GOLD : AMBER);
        b.position.set(Math.cos(a) * 0.75, 1.35 + Math.sin(a) * 0.75, 0.42);
        b.rotation.z = a;
        fx.add(b, { vx: Math.cos(a) * 13.5, vy: Math.sin(a) * 13.5, spinZ: 6, delay: 0.3 });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const shellBit = new THREE.Mesh(
          new THREE.SphereGeometry(0.34, 10, 8, 0, Math.PI * 0.8, 0, Math.PI * 0.55),
          mat(i % 2 ? DEEP : PIT, 0.95));
        shellBit.position.set(Math.cos(a) * 0.5, 1.35 + Math.sin(a) * 0.5, 0.34);
        fx.add(shellBit, { vx: Math.cos(a) * 9, vy: Math.sin(a) * 8 + 2, gravity: 13, spinZ: 9, delay: 0.3 });
      }
      const burst = ring(0.8, 0.09, GOLD, 0.95);
      burst.position.y = 1.35;
      fx.add(burst, { grow: 3.2, delay: 0.3 });
      leafBurst(fx, 0, 1.35, 8, 0.32);
      break;
    }
    case 'avo_botanical_dome': { // 213 翡翠草木聖盾：藤編穹頂 + 葉幕 + 震退爆發
      fx = new AvoEffect(1.1);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.05, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.68),
        mat(GREEN, 0.24, true));
      dome.position.y = 0.18;
      fx.add(dome, { grow: 0.32, spinY: 1.4 });
      const wire = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.08, 1),
        new THREE.MeshBasicMaterial({ color: '#86efac', transparent: true, opacity: 0.42, wireframe: true, depthWrite: false }));
      wire.position.y = 1.12;
      wire.scale.y = 1.05;
      fx.add(wire, { spinY: -1.8, grow: 0.32 });
      for (let i = 0; i < 5; i++) {
        const wrap = helix(1.8 - i * 0.14, 2.6, 1.6, 0.05, i % 2 ? DEEP : LIME, 0.88);
        wrap.position.y = 1.4;
        wrap.rotation.y = i * (Math.PI * 2 / 5);
        fx.add(wrap, { spinY: 2.4, delay: i * 0.06 });
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const lf = leaf(0.62, i % 2 ? GREEN : FLESH);
        lf.position.set(Math.cos(a) * 1.85, 0.55 + (i % 3) * 0.55, 0.4);
        lf.rotation.z = a + 1.2;
        fx.add(lf, { spinZ: 3.5, delay: 0.1 + i * 0.03 });
      }
      const rim = groundRing(2.1, LIME, 0.92);
      rim.position.y = 0.1;
      fx.add(rim, { grow: 0.6 });
      const sp = sprout(1.3);
      sp.position.y = 2.45;
      fx.add(sp, { vy: 1.2, grow: 0.5, delay: 0.16 });
      const burst = ring(0.95, 0.1, FLESH, 0.95);
      burst.position.y = 1.25;
      fx.add(burst, { grow: 3.1, delay: 0.62 });
      leafBurst(fx, 0, 1.3, 10, 0.64);
      break;
    }
    case 'avo_triple_cannon': { // 231 三連果核重砲：三段砲口環錯拍 + 漸大果核連射
      fx = new AvoEffect(0.95);
      const sizes = [0.36, 0.42, 0.5];
      sizes.forEach((r, i) => {
        const d = i * 0.22;
        const p = pit(r, i === 2 ? '#92400e' : PIT);
        p.position.set(f * 1.25, 1.42 - i * 0.08, 0.38);
        fx.add(p, { vx: f * (13 + i * 2.5), vy: 4.2 - i * 1.1, gravity: 6.5, spinZ: f * 8, delay: d });
        const muzzle = ring(0.42 + i * 0.1, 0.06, i === 2 ? GOLD : FLESH, 0.92);
        muzzle.position.set(f * 1.05, 1.42 - i * 0.08, 0.44);
        muzzle.rotation.y = Math.PI / 2;
        fx.add(muzzle, { grow: 2.3, delay: d });
        for (let j = 0; j < 3; j++) {
          const lf = leaf(0.4, GREEN);
          lf.position.set(f * 0.8, 1.35 - i * 0.08 + (j - 1) * 0.3, 0.3);
          fx.add(lf, { vx: f * 6, vy: 2.5, gravity: 9, spinZ: 8, delay: d + j * 0.03 });
        }
      });
      const recoil = groundRing(0.95, PIT_LT, 0.85);
      recoil.position.set(-f * 0.5, 0.1, 0);
      fx.add(recoil, { grow: 1.7, delay: 0.44 });
      break;
    }
    case 'avo_fissure_cross': { // 312 碧綠地裂交叉：雙裂刃 X 斬 + 地面交叉裂紋 + 晶簇
      fx = new AvoEffect(0.95);
      for (const dir of [-1, 1]) {
        const b = blade(4.6, EMERALD);
        b.position.set(f * 1.85, 1.3, 0.44);
        b.rotation.z = dir * 0.7;
        fx.add(b, { vx: f * 5, spinZ: dir * 1.4, grow: 0.5 });
        const edge = blade(3.7, LIME);
        edge.position.set(f * 1.85, 1.3, 0.38);
        edge.rotation.z = dir * 0.7 + 0.09;
        fx.add(edge, { vx: f * 4.6, delay: 0.05 });
      }
      for (const dir of [-1, 1]) {
        const b = blade(5.6, '#34d399');
        b.position.set(f * 1.95, 1.3, 0.5);
        b.rotation.z = dir * 0.64;
        fx.add(b, { vx: f * 3.2, grow: 0.85, delay: 0.32 });
      }
      const cr = cracks(3.2, 9, EMERALD);
      cr.position.set(f * 1.85, 0.05, 0.06);
      fx.add(cr, { grow: 1.15, delay: 0.3 });
      const cluster = crystalCluster(0.7, 6, EMERALD);
      cluster.position.set(f * 1.85, 0.06, 0.2);
      fx.add(cluster, { grow: 1.25, delay: 0.34, spinY: 2 });
      const shock = ring(0.75, 0.09, LIME, 0.95);
      shock.position.set(f * 1.95, 1.3, 0.52);
      fx.add(shock, { grow: 2.8, delay: 0.32 });
      shards(fx, f * 1.85, 0.4, 10, 8, 0.36, [EMERALD, ROCK, GREEN]);
      break;
    }
    case 'avo_titan_burst': { // 321 翡翠泰坦破天・終：巨型酪梨徽記 + 金綠雙藤風暴 + 晶簇衝擊
      fx = new AvoEffect(1.3);
      const emblem = avoEmblem(1.5);
      emblem.position.set(0, 2.45, 0.3);
      fx.add(emblem, { grow: 0.55, vy: 0.7 });
      const halo = ring(2.45, 0.09, GOLD, 0.88);
      halo.position.set(0, 2.45, 0.16);
      fx.add(halo, { spinZ: 1.6, grow: 0.8, delay: 0.08 });
      const halo2 = ring(2.85, 0.06, LIME, 0.65);
      halo2.position.set(0, 2.45, 0.1);
      fx.add(halo2, { spinZ: -1.2, grow: 0.9, delay: 0.14 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const lf = leaf(0.66, i % 2 ? GOLD : LIME);
        lf.position.set(Math.cos(a) * 1.6, 2.45 + Math.sin(a) * 1.6, 0.42);
        lf.rotation.z = a;
        fx.add(lf, { vx: Math.cos(a) * 6.5, vy: Math.sin(a) * 6.5, spinZ: 7, delay: 0.2 + (i % 4) * 0.04 });
      }
      const storm1 = helix(2.35, 5.4, 2.7, 0.1, GREEN, 0.82);
      storm1.position.y = 2.6;
      fx.add(storm1, { spinY: 7.5, delay: 0.12 });
      const storm2 = helix(2.65, 4.8, 2.7, 0.065, GOLD, 0.62);
      storm2.position.y = 2.4;
      storm2.rotation.y = Math.PI;
      fx.add(storm2, { spinY: 7.5, delay: 0.18 });
      const cluster = crystalCluster(1.25, 8, EMERALD);
      cluster.position.y = 0.06;
      fx.add(cluster, { grow: 1.3, spinY: 2, delay: 0.16 });
      const cr = cracks(3.8, 11, DEEP);
      cr.position.y = 0.05;
      fx.add(cr, { grow: 1.15, delay: 0.18 });
      const shock = groundRing(2.0, GOLD, 0.95);
      shock.position.y = 0.14;
      fx.add(shock, { grow: 2.4, delay: 0.2 });
      shards(fx, 0, 0.45, 14, 10, 0.24, [GOLD, EMERALD, PIT_LT]);
      break;
    }
    default:
      return null;
  }
  fx.group.position.set(x, y, 0);
  return fx;
}
