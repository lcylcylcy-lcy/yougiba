import * as THREE from 'three';
import { BespokeVfxEffect, cachedGeometry, disposeEffectObject, pooledBasicMaterial } from './pikaVfxHelpers';

/**
 * 大耳狗專屬 VFX 模組（比照皮卡丘專屬模組結構）。
 * 15 招各自有獨立輪廓構成：雲團鏈 / 耳旋風環 / 星爆法陣 / 羽翼弧 / 彩虹雲墊 /
 * 積雨雲柱 / 新月漩渦 / 羽毛上昇 / 糖星隕 / 極光天柱 / 絲帶龍捲 / 泡泡穹頂 /
 * 愛心雲雨 / 銀風十字 / 雲冠。共用底層 part 生命週期（延遲、位移、旋轉、成長、
 * 淡出、dispose），但每招的幾何構成與運動軌跡不同。
 * 戰鬥與圖鑑預覽共用 spawnSkillCastVfx → 本模組，單一實作。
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

const CLOUD = '#f0f9ff';
const SKY = '#7dd3fc';
const PINK = '#f9a8d4';
const GOLD = '#fde68a';

function mat(color: string, opacity: number, additive = false): THREE.MeshBasicMaterial {
  return pooledBasicMaterial(color, opacity, additive);
}

class CinnaEffect implements BespokeVfxEffect {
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
function cloudPuff(r: number, color = CLOUD, opacity = 0.88): THREE.Group {
  const g = new THREE.Group();
  const blobs: Array<[number, number, number, number]> = [
    [0, 0, 0, 1], [-0.62, -0.12, 0.08, 0.68], [0.62, -0.1, -0.05, 0.72],
    [-0.3, 0.34, -0.1, 0.6], [0.34, 0.3, 0.12, 0.64], [0, -0.3, 0.16, 0.58],
  ];
  for (const [x, y, z, s] of blobs) {
    const m = new THREE.Mesh(cachedGeometry(`cinna-puff:${(r*s).toFixed(3)}`, () => new THREE.IcosahedronGeometry(r * s, 2)), mat(color, opacity));
    m.position.set(x * r, y * r, z * r);
    m.scale.y = 0.78;
    g.add(m);
  }
  return g;
}

function star(r: number, color: string, opacity = 0.95): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: r * 0.32, bevelEnabled: false });
  geo.center();
  return new THREE.Mesh(geo, mat(color, opacity, true));
}

function heart(r: number, color: string): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(0, -r);
  s.bezierCurveTo(-r * 1.5, r * 0.1, -r * 0.75, r * 1.15, 0, r * 0.45);
  s.bezierCurveTo(r * 0.75, r * 1.15, r * 1.5, r * 0.1, 0, -r);
  const geo = new THREE.ExtrudeGeometry(s, { depth: r * 0.4, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: r * 0.1 });
  geo.center();
  return new THREE.Mesh(geo, mat(color, 0.92, true));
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
function ring(r: number, tube: number, color: string, opacity = 0.8, arc = Math.PI * 2): THREE.Mesh {
  return new THREE.Mesh(cachedGeometry(`cinna-splash:${r}:${tube}:${arc}`, () => splashGeo(r, arc)), mat(color, opacity, true));
}

function rainbowArc(r: number, tube = 0.13): THREE.Group {
  const g = new THREE.Group();
  const cols = ['#f87171', '#fb923c', GOLD, '#4ade80', SKY, '#c084fc'];
  cols.forEach((c, i) => {
    const m = ring(r - i * tube * 1.7, tube, c, 0.82, Math.PI);
    g.add(m);
  });
  return g;
}

function helixTube(r: number, height: number, turns: number, tube: number, color: string, opacity = 0.85): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    const rr = r * (0.35 + 0.65 * t);
    pts.push(new THREE.Vector3(Math.cos(a) * rr, (t - 0.5) * height, Math.sin(a) * rr * 0.6));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 96, tube, 8), mat(color, opacity, true));
}

function feather(len: number, color: string): THREE.Mesh {
  const m = new THREE.Mesh(cachedGeometry(`cinna-feather:${len}`, () => new THREE.SphereGeometry(len, 10, 8)), mat(color, 0.9));
  m.scale.set(0.32, 1, 0.1);
  return m;
}

function groundRing(r: number, color: string, opacity = 0.75): THREE.Mesh {
  const m = ring(r, 0.07, color, opacity);
  m.rotation.x = Math.PI / 2;
  return m;
}

// ── 15 招構成 ───────────────────────────────────────────────────────────────
export function createCinnamorollVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  const f = facing >= 0 ? 1 : -1;
  let fx: CinnaEffect;
  switch (style) {
    case 'cinna_cloud': { // 1 雲朵噗噗彈：蓄力小雲 → 雲團鏈噴出 → 氣流環
      fx = new CinnaEffect(0.62);
      for (let i = 0; i < 5; i++) {
        const c = cloudPuff(0.34 + i * 0.05);
        c.position.set(f * (0.8 + i * 0.42), 0.95 + Math.sin(i * 1.4) * 0.18, 0.15 + i * 0.04);
        fx.add(c, { vx: f * (4.5 + i * 1.4), vy: 0.7 - i * 0.16, delay: i * 0.045, grow: 1.5, spinZ: f * 1.6 });
      }
      const r = ring(0.42, 0.06, SKY); r.position.set(f * 1.0, 0.95, 0.35);
      fx.add(r, { grow: 2.4 });
      break;
    }
    case 'cinna_whirl': { // 2 大耳旋風：三層耳風環螺旋上升 + 星屑軌道
      fx = new CinnaEffect(0.72);
      for (let i = 0; i < 3; i++) {
        const h = helixTube(0.85 - i * 0.16, 2.6, 2.2, 0.075, i % 2 ? CLOUD : SKY);
        h.position.y = 1.55;
        fx.add(h, { spinY: (i % 2 ? -1 : 1) * 7, delay: i * 0.07, grow: 0.55 });
      }
      for (let i = 0; i < 7; i++) {
        const s = star(0.17, i % 2 ? GOLD : '#bae6fd');
        fx.add(s, { orbitR: 1.15, orbitSpeed: 8.5, orbitPhase: (i / 7) * Math.PI * 2, orbitCY: 0.8 + i * 0.3, spinZ: 9 });
      }
      const c = cloudPuff(0.4); c.position.y = 0.25; fx.add(c, { grow: 1.8 });
      break;
    }
    case 'cinna_sweet': { // 3 甜點星爆：粉彩法陣環 + 星芒放射 + 糖霜雲
      fx = new CinnaEffect(0.7);
      const halo = groundRing(1.25, PINK, 0.9); halo.position.y = 0.18;
      fx.add(halo, { grow: 1.5, spinZ: 2 });
      const halo2 = ring(1.05, 0.06, GOLD); halo2.position.y = 1.0;
      fx.add(halo2, { spinX: 5.5, spinY: 3, grow: 1.1 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const s = star(0.2, i % 2 ? PINK : GOLD);
        s.position.set(0, 1.0, 0.35);
        fx.add(s, { vx: Math.cos(a) * 7.5, vy: Math.sin(a) * 7.5, spinZ: 11, gravity: 3 });
      }
      const c = cloudPuff(0.55, '#fdf2f8', 0.8); c.position.y = 1.0;
      fx.add(c, { grow: 2.2 });
      break;
    }
    case 'cinna_wing_glide': { // 12 羽翼微風滑翔：雙翼弧 + 雲尾跡 + 虹帶
      fx = new CinnaEffect(0.66);
      for (const side of [-1, 1]) {
        const wing = ring(1.15, 0.1, '#e0f2fe', 0.9, Math.PI * 0.85);
        wing.position.set(-f * 0.25, 1.25, side * 0.3);
        wing.rotation.z = f > 0 ? 0.5 : Math.PI - 0.5;
        wing.scale.y = 0.55;
        fx.add(wing, { vx: -f * 2.5, spinZ: side * 1.4, grow: 0.8 });
      }
      for (let i = 0; i < 6; i++) {
        const c = cloudPuff(0.3);
        c.position.set(-f * (0.5 + i * 0.55), 0.95 + Math.sin(i * 1.1) * 0.28, 0.12);
        fx.add(c, { vx: -f * 3.5, delay: i * 0.05, grow: 1.6 });
      }
      const rb = rainbowArc(0.95, 0.09); rb.position.set(-f * 0.7, 0.55, 0.2); rb.scale.y = 0.6;
      fx.add(rb, { vx: -f * 3 });
      break;
    }
    case 'cinna_rainbow_bounce': { // 21 彩虹雲墊彈跳：虹橋雲墊壓縮回彈 + 地面衝擊環
      fx = new CinnaEffect(0.78);
      const rb = rainbowArc(1.35, 0.14); rb.position.set(f * 0.8, 0.32, 0.15);
      fx.add(rb, { grow: 0.65 });
      const pad = cloudPuff(0.72); pad.position.set(f * 0.8, 0.32, 0.2); pad.scale.y = 0.55;
      fx.add(pad, { vy: 1.6, grow: 1.15 });
      const gr = groundRing(1.15, PINK, 0.85); gr.position.set(f * 0.8, 0.12, 0);
      fx.add(gr, { grow: 2.1 });
      for (let i = 0; i < 8; i++) {
        const s = star(0.15, ['#f87171', GOLD, '#4ade80', SKY][i % 4]);
        s.position.set(f * 0.8 + (i - 3.5) * 0.34, 0.55, 0.35);
        fx.add(s, { vy: 4.6 - Math.abs(i - 3.5) * 0.55, vx: (i - 3.5) * 0.9, gravity: 9, spinZ: 8, delay: 0.05 });
      }
      break;
    }
    case 'cinna_cumulus_pillar': { // 13 積雨雲昇柱：雲柱逐層堆疊翻騰 + 柱頂星光
      fx = new CinnaEffect(0.95);
      for (let i = 0; i < 7; i++) {
        const c = cloudPuff(0.62 - Math.abs(i - 3) * 0.05, i % 2 ? CLOUD : '#dbeafe', 0.92);
        c.position.set(f * 3.1 + Math.sin(i * 2.1) * 0.34, 0.55 + i * 0.78, 0.15);
        fx.add(c, { vy: 2.4, delay: i * 0.055, grow: 1.05, spinZ: (i % 2 ? -1 : 1) * 1.8 });
      }
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 1.05, 6.4, 20, 1, true), mat('#93c5fd', 0.32, true));
      beam.position.set(f * 3.1, 3.2, 0.05);
      fx.add(beam, { spinY: 4 });
      const gr = groundRing(1.3, SKY); gr.position.set(f * 3.1, 0.12, 0);
      fx.add(gr, { grow: 1.9 });
      for (let i = 0; i < 6; i++) {
        const s = star(0.16, '#bae6fd');
        fx.add(s, { orbitR: 1.05, orbitSpeed: 6, orbitPhase: i, orbitCY: 1.2 + i * 0.75, orbitCX: f * 3.1, spinZ: 9 });
      }
      break;
    }
    case 'cinna_moon_swirl': { // 31 月桂肉桂漩渦：新月 + 肉桂螺旋 + 星屑吸引
      fx = new CinnaEffect(0.85);
      const moon = ring(0.78, 0.2, GOLD, 0.95, Math.PI * 1.35);
      moon.position.set(f * 1.8, 1.15, 0.35);
      moon.rotation.z = f > 0 ? -0.7 : Math.PI + 0.7;
      fx.add(moon, { spinZ: f * 2.6, grow: 0.5 });
      const spiral = helixTube(0.7, 1.9, 2.6, 0.07, '#f59e0b', 0.8);
      spiral.position.set(f * 1.8, 1.15, 0.2);
      spiral.rotation.z = Math.PI / 2;
      fx.add(spiral, { spinX: 6 });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const s = star(0.14, i % 2 ? GOLD : '#bae6fd');
        s.position.set(f * 1.8 + Math.cos(a) * 1.5, 1.15 + Math.sin(a) * 1.5, 0.4);
        fx.add(s, { vx: -Math.cos(a) * 3.4, vy: -Math.sin(a) * 3.4, spinZ: 10, delay: i * 0.03 });
      }
      break;
    }
    case 'cinna_feather_updraft': { // 23 青羽上昇氣流：羽群螺旋上昇 + 青色氣柱
      fx = new CinnaEffect(0.85);
      const column = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 0.55, 4.6, 20, 1, true), mat('#38bdf8', 0.26, true));
      column.position.set(f * 0.4, 2.3, 0.05);
      fx.add(column, { spinY: 5 });
      for (let i = 0; i < 14; i++) {
        const fe = feather(0.34, i % 3 === 0 ? '#bae6fd' : '#ffffff');
        fe.position.set(f * 0.4 + Math.cos(i * 2.4) * 0.85, 0.4 + (i % 5) * 0.55, 0.3);
        fe.rotation.z = i * 0.7;
        fx.add(fe, { vy: 6.5 + (i % 4), vx: Math.sin(i * 2.4) * 1.6, spinZ: 4.5, spinY: 6, delay: i * 0.035 });
      }
      const gr = groundRing(0.95, SKY); gr.position.set(f * 0.4, 0.12, 0);
      fx.add(gr, { grow: 1.7 });
      break;
    }
    case 'cinna_sugar_meteor': { // 32 星糖流星雨：糖星斜墜 + 虹尾 + 落點糖霜雲
      fx = new CinnaEffect(0.8);
      for (let i = 0; i < 6; i++) {
        const s = star(0.3 - (i % 3) * 0.05, i % 2 ? PINK : GOLD);
        s.position.set(f * (0.4 + i * 0.85), 3.6 - i * 0.22, 0.35);
        fx.add(s, { vx: f * 8.5, vy: -8, spinZ: 12, delay: i * 0.06 });
        const tail = ring(0.42, 0.05, i % 2 ? '#fbcfe8' : '#fde68a', 0.65, Math.PI * 0.7);
        tail.position.copy(s.position);
        tail.rotation.z = f > 0 ? 2.2 : 0.9;
        fx.add(tail, { vx: f * 8.5, vy: -8, delay: i * 0.06, grow: 0.8 });
      }
      for (let i = 0; i < 3; i++) {
        const c = cloudPuff(0.42, '#fdf2f8');
        c.position.set(f * (2.2 + i * 1.5), 0.4, 0.18);
        fx.add(c, { delay: 0.34 + i * 0.09, grow: 1.7, vy: 1.2 });
      }
      break;
    }
    case 'cinna_aurora_pillar': { // 123 極光雲海天柱：極光簾幕柱 + 虹環 + 星雨
      fx = new CinnaEffect(1.15);
      const cols = ['#67e8f9', '#a5b4fc', PINK, '#6ee7b7'];
      cols.forEach((c, i) => {
        const curtain = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85 + i * 0.34, 1.5 + i * 0.3, 9.5, 24, 1, true),
          mat(c, 0.3 - i * 0.045, true));
        curtain.position.set(f * 3.4, 4.6, -0.05 - i * 0.06);
        fx.add(curtain, { spinY: (i % 2 ? -1 : 1) * (2.2 + i * 0.7), delay: i * 0.06 });
      });
      const rb = rainbowArc(1.8, 0.12); rb.position.set(f * 3.4, 0.3, 0.2);
      fx.add(rb, { grow: 0.55 });
      const gr = groundRing(1.7, '#67e8f9', 0.9); gr.position.set(f * 3.4, 0.12, 0);
      fx.add(gr, { grow: 1.8 });
      for (let i = 0; i < 14; i++) {
        const s = star(0.17, cols[i % 4]);
        s.position.set(f * 3.4 + Math.cos(i * 2.7) * 1.7, 1 + (i % 6) * 1.25, 0.4);
        fx.add(s, { vy: 3.2, spinZ: 9, delay: i * 0.04 });
      }
      const crown = cloudPuff(0.85); crown.position.set(f * 3.4, 0.55, 0.2);
      fx.add(crown, { grow: 1.5 });
      break;
    }
    case 'cinna_ribbon_cyclone': { // 132 心型絲帶旋風：粉藍雙絲帶螺旋 + 愛心軌道
      fx = new CinnaEffect(0.95);
      const a = helixTube(1.05, 4.4, 3, 0.11, PINK, 0.9); a.position.y = 2.3;
      fx.add(a, { spinY: 8 });
      const b = helixTube(1.05, 4.4, 3, 0.09, SKY, 0.85); b.position.y = 2.3; b.rotation.y = Math.PI;
      fx.add(b, { spinY: 8, delay: 0.05 });
      for (let i = 0; i < 6; i++) {
        const h = heart(0.2, i % 2 ? '#f472b6' : '#fbcfe8');
        fx.add(h, { orbitR: 1.35, orbitSpeed: 7.5, orbitPhase: (i / 6) * Math.PI * 2, orbitCY: 0.9 + i * 0.55, spinZ: 3 });
      }
      const gr = groundRing(1.5, PINK); gr.position.y = 0.12;
      fx.add(gr, { grow: 1.6 });
      break;
    }
    case 'cinna_bubble_shield': { // 213 晶露泡泡穹頂：透明穹頂 + 小泡泡群 + 虹光環
      fx = new CinnaEffect(0.95);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.0, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62),
        mat('#bae6fd', 0.3, true));
      dome.position.y = 0.15;
      fx.add(dome, { grow: 0.35, spinY: 1.6 });
      const rim = groundRing(1.98, '#38bdf8', 0.9); rim.position.y = 0.16;
      fx.add(rim, { grow: 0.35 });
      const shine = ring(1.55, 0.045, PINK, 0.8, Math.PI * 0.8);
      shine.position.y = 1.25; shine.rotation.x = 0.5;
      fx.add(shine, { spinY: 3.2 });
      for (let i = 0; i < 12; i++) {
        const bub = new THREE.Mesh(new THREE.SphereGeometry(0.13 + (i % 3) * 0.05, 12, 10),
          mat(i % 2 ? '#e0f2fe' : '#fbcfe8', 0.55, true));
        bub.position.set(Math.cos(i * 2.4) * 1.55, 0.5 + (i % 4) * 0.5, 0.35);
        fx.add(bub, { vy: 2.6, spinY: 4, delay: i * 0.04 });
      }
      break;
    }
    case 'cinna_heart_shower': { // 231 甜心雲雨灑落：雲列 + 愛心雨 + 星屑
      fx = new CinnaEffect(0.95);
      for (let i = 0; i < 4; i++) {
        const c = cloudPuff(0.58, '#fdf2f8');
        c.position.set(f * (0.7 + i * 1.7), 5.0, 0.15);
        fx.add(c, { delay: i * 0.07, grow: 0.9, vx: f * 1.2 });
        for (let j = 0; j < 3; j++) {
          const h = heart(0.21, j % 2 ? '#f472b6' : PINK);
          h.position.set(f * (0.7 + i * 1.7) + (j - 1) * 0.55, 4.35, 0.38);
          fx.add(h, { vy: -6.5, vx: f * 1.6, spinZ: (j - 1) * 2.4, delay: 0.1 + i * 0.07 + j * 0.06 });
        }
        const s = star(0.15, GOLD);
        s.position.set(f * (0.7 + i * 1.7), 4.5, 0.42);
        fx.add(s, { vy: -7.5, vx: f * 2, spinZ: 10, delay: 0.16 + i * 0.07 });
      }
      break;
    }
    case 'cinna_gust_cross': { // 312 銀風十字雙弧：雙弧刃交叉 + 風壓環 + 羽屑
      fx = new CinnaEffect(0.75);
      for (const dir of [-1, 1]) {
        const blade = ring(1.55, 0.13, dir > 0 ? '#e0f2fe' : PINK, 0.95, Math.PI * 0.62);
        blade.position.set(f * 1.7, 1.3, 0.38);
        blade.rotation.z = dir * 0.78 + (f > 0 ? -0.4 : Math.PI + 0.4);
        blade.scale.y = 0.72;
        fx.add(blade, { vx: f * 5.5, spinZ: dir * 3.2, grow: 0.7 });
      }
      const shock = ring(0.6, 0.07, '#ffffff'); shock.position.set(f * 1.7, 1.3, 0.45);
      fx.add(shock, { grow: 2.6, vx: f * 3 });
      for (let i = 0; i < 8; i++) {
        const fe = feather(0.26, '#ffffff');
        fe.position.set(f * 1.7 + Math.cos(i * 1.7) * 0.9, 1.3 + Math.sin(i * 1.7) * 0.9, 0.4);
        fx.add(fe, { vx: f * 6 + Math.cos(i * 1.7) * 3, vy: Math.sin(i * 1.7) * 3, spinZ: 7, delay: 0.04 });
      }
      break;
    }
    case 'cinna_cloud_crown': { // 321 天穹雲冠輝煌：金雲冠 + 虹橋 + 星冠軌道（終極）
      fx = new CinnaEffect(1.2);
      const band = ring(1.5, 0.2, GOLD, 0.95);
      band.position.y = 2.65; band.rotation.x = Math.PI / 2.25;
      fx.add(band, { spinY: 2.4, grow: 0.4 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 6), mat('#fde68a', 0.95, true));
        spike.position.set(Math.cos(a) * 1.5, 3.15, Math.sin(a) * 0.8);
        fx.add(spike, { orbitR: 1.5, orbitSpeed: 2.4, orbitPhase: a, orbitCY: 3.15, spinY: 3 });
        const s = star(0.19, i % 2 ? GOLD : PINK);
        fx.add(s, { orbitR: 1.95, orbitSpeed: -3.4, orbitPhase: a + 0.4, orbitCY: 1.7, spinZ: 8 });
      }
      const rb = rainbowArc(2.0, 0.13); rb.position.set(0, 0.3, 0.1);
      fx.add(rb, { grow: 0.5 });
      for (let i = 0; i < 6; i++) {
        const c = cloudPuff(0.5);
        const a = (i / 6) * Math.PI * 2;
        c.position.set(Math.cos(a) * 1.9, 0.65 + Math.sin(a) * 0.4, 0.2);
        fx.add(c, { vx: Math.cos(a) * 4.5, vy: 2.2, grow: 1.4, delay: i * 0.04 });
      }
      const gr = groundRing(1.9, GOLD, 0.9); gr.position.y = 0.12;
      fx.add(gr, { grow: 1.7 });
      break;
    }
    default:
      return null;
  }
  fx.group.position.set(x, y, 0);
  return fx;
}
