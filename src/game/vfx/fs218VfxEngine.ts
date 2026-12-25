import * as THREE from 'three';
import { BespokeVfxEffect, cachedGeometry, disposeEffectObject, pooledBasicMaterial } from './pikaVfxHelpers';

/**
 * 218FS 四角色（青鬼/大鋼門/冬瓜哥哥/溪魚許）專屬 VFX 引擎。
 * 每隻有自己的形狀語言（奶蛋/金幣鋼門/彩虹星星麥克風/音符子彈飛彈），
 * 15 招以 kind 分型組裝，顏色全走家族色、無白核心（第三輪去光污染原則）。
 * 各角色模組（aooniVfx.ts 等）以 case 對應 style → kind 呼叫本引擎。
 */
export type Fs218Family = 'aooni' | 'gate' | 'donggua' | 'xiyu';
export type Fs218Kind =
  | 'proj' | 'dash' | 'guard' | 'stomp' | 'orbit' | 'whip' | 'slam'
  | 'upper' | 'meteor' | 'vortex' | 'burst' | 'dome' | 'cannon' | 'cross' | 'ult';

export const FS218_PALETTES: Record<Fs218Family, { main: string; secondary: string; deep: string; pale: string }> = {
  aooni:   { main: '#2dd4bf', secondary: '#7c3aed', deep: '#134e4a', pale: '#99f6e4' },
  gate:    { main: '#f59e0b', secondary: '#94a3b8', deep: '#b45309', pale: '#fde68a' },
  donggua: { main: '#ec4899', secondary: '#facc15', deep: '#be185d', pale: '#fbcfe8' },
  xiyu:    { main: '#06b6d4', secondary: '#a855f7', deep: '#155e75', pale: '#a5f3fc' },
};
const RAINBOW = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];

interface Part {
  obj: THREE.Object3D; mats: THREE.MeshBasicMaterial[]; base: number[];
  vx: number; vy: number; vz: number; sx: number; sy: number; sz: number;
  grow: number; delay: number; grav: number;
  orbitR: number; orbitSpd: number; orbitPh: number; orbitCx: number; orbitCy: number;
}

class Fx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private parts: Part[] = [];
  private age = 0;
  constructor(private life: number) {}
  add(obj: THREE.Object3D, o: Partial<Omit<Part, 'obj' | 'mats' | 'base'>> = {}): void {
    const mats: THREE.MeshBasicMaterial[] = [];
    obj.traverse((n) => {
      if (n instanceof THREE.Mesh && n.material instanceof THREE.MeshBasicMaterial) mats.push(n.material);
    });
    this.group.add(obj);
    this.parts.push({
      obj, mats, base: mats.map((m) => m.opacity),
      vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0,
      sx: o.sx ?? 0, sy: o.sy ?? 0, sz: o.sz ?? 0,
      grow: o.grow ?? 0, delay: o.delay ?? 0, grav: o.grav ?? 0,
      orbitR: o.orbitR ?? 0, orbitSpd: o.orbitSpd ?? 0, orbitPh: o.orbitPh ?? 0,
      orbitCx: o.orbitCx ?? 0, orbitCy: o.orbitCy ?? 0,
    });
  }
  update(dt: number): void {
    this.age += dt;
    const t = this.age;
    const fade = t > this.life * 0.66 ? Math.max(0, 1 - (t - this.life * 0.66) / (this.life * 0.34)) : 1;
    for (const p of this.parts) {
      const local = t - p.delay;
      p.obj.visible = local >= 0;
      if (local < 0) continue;
      p.vy -= p.grav * dt;
      p.obj.position.x += p.vx * dt;
      p.obj.position.y += p.vy * dt;
      p.obj.position.z += p.vz * dt;
      if (p.orbitR > 0) {
        const a = p.orbitPh + t * p.orbitSpd;
        p.obj.position.x = p.orbitCx + Math.cos(a) * p.orbitR;
        p.obj.position.z = Math.sin(a) * p.orbitR * 0.5;
        p.obj.position.y = p.orbitCy + Math.sin(t * 3.2 + p.orbitPh) * 0.18;
      }
      p.obj.rotation.x += p.sx * dt;
      p.obj.rotation.y += p.sy * dt;
      p.obj.rotation.z += p.sz * dt;
      if (p.grow !== 0) p.obj.scale.setScalar(Math.max(0.01, 1 + p.grow * local));
      const intro = Math.min(1, local / 0.08);
      p.mats.forEach((m, i) => { m.opacity = p.base[i] * fade * intro; });
    }
    if (t >= this.life) this.finished = true;
  }
  dispose(): void { disposeEffectObject(this.group); this.parts = []; }
}

function mat(color: string, opacity = 0.62, additive = true): THREE.MeshBasicMaterial {
  return pooledBasicMaterial(color, opacity, additive);
}
function mesh(geo: THREE.BufferGeometry, color: string, opacity = 0.62, additive = true): THREE.Mesh {
  return new THREE.Mesh(geo, mat(color, opacity, additive));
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
function ring(r: number, tube: number, color: string, opacity = 0.6, arc = Math.PI * 2): THREE.Mesh {
  return mesh(cachedGeometry(`fs-splash:${r}:${tube}:${arc.toFixed(2)}`, () => splashGeo(r, arc)), color, opacity);
}
function groundRing(r: number, color: string, opacity = 0.55): THREE.Mesh {
  const m = ring(r, 0.07, color, opacity);
  m.rotation.x = Math.PI / 2;
  return m;
}
function ball(r: number, color: string, opacity = 0.6): THREE.Mesh {
  return mesh(cachedGeometry(`fs-ball:${r}`, () => new THREE.SphereGeometry(r, 18, 14)), color, opacity, false);
}
function box(w: number, h: number, d: number, color: string, opacity = 0.62): THREE.Mesh {
  return mesh(cachedGeometry(`fs-box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)), color, opacity, false);
}
function cone(r: number, h: number, color: string, opacity = 0.6): THREE.Mesh {
  return mesh(cachedGeometry(`fs-cone:${r}:${h}`, () => new THREE.ConeGeometry(r, h, 14)), color, opacity);
}
function cyl(r1: number, r2: number, h: number, color: string, opacity = 0.6): THREE.Mesh {
  return mesh(cachedGeometry(`fs-cyl:${r1}:${r2}:${h}`, () => new THREE.CylinderGeometry(r1, r2, h, 16)), color, opacity, false);
}
function star(r: number, color: string, opacity = 0.62): THREE.Mesh {
  const geo = cachedGeometry(`fs-star:${r}`, () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.46;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: r * 0.34, bevelEnabled: false });
  });
  return mesh(geo, color, opacity, false);
}

/** 家族簽名形狀：一眼分得出誰放的。scale 約 1 = 0.7 世界單位。 */
function motif(family: Fs218Family, idx: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const pal = FS218_PALETTES[family];
  if (family === 'aooni') {
    // 奶蛋：黃蛋身 + 綠凸眼 + 小嘴
    const egg = ball(0.34, '#f7d038', 0.85); egg.scale.set(0.92, 1.12, 0.92); g.add(egg);
    for (const s of [-1, 1]) {
      const eye = ball(0.09, '#22c55e', 0.9); eye.position.set(s * 0.13, 0.14, 0.3); g.add(eye);
      const pupil = ball(0.04, '#14532d', 0.95); pupil.position.set(s * 0.13, 0.15, 0.38); g.add(pupil);
    }
    const mouth = ring(0.09, 0.028, '#92400e', 0.9, Math.PI); mouth.position.set(0, -0.1, 0.32); mouth.rotation.z = Math.PI; g.add(mouth);
    const aura = ring(0.46, 0.035, idx % 2 ? pal.secondary : pal.main, 0.5); aura.rotation.x = 0.5; g.add(aura);
  } else if (family === 'gate') {
    if (idx % 3 === 2) {
      // 鋼門：門框 + 門板 + 把手
      const frame = box(0.62, 0.86, 0.1, '#64748b', 0.85); g.add(frame);
      const panel = box(0.46, 0.7, 0.14, '#b91c1c', 0.85); panel.position.z = 0.03; g.add(panel);
      const core = cyl(0.13, 0.13, 0.08, '#67e8f9', 0.85); core.rotation.x = Math.PI / 2; core.position.z = 0.12; g.add(core);
      const knob = ball(0.06, '#f59e0b', 0.9); knob.position.set(0.17, 0, 0.14); g.add(knob);
    } else {
      // 金幣：金圓盤 + 內圈 + $ 刻痕（兩道槓）
      const coin = cyl(0.34, 0.34, 0.09, '#f59e0b', 0.88); coin.rotation.x = Math.PI / 2; g.add(coin);
      const inner = ring(0.24, 0.035, '#fde68a', 0.85); inner.position.z = 0.06; g.add(inner);
      const bar = box(0.07, 0.34, 0.05, '#b45309', 0.9); bar.position.z = 0.07; g.add(bar);
    }
  } else if (family === 'donggua') {
    if (idx % 3 === 1) {
      // 麥克風：粉球頭 + 黃柄
      const head = ball(0.26, '#ec4899', 0.88); head.position.y = 0.24; g.add(head);
      const band = ring(0.26, 0.04, '#facc15', 0.85); band.position.y = 0.24; band.rotation.x = Math.PI / 2.4; g.add(band);
      const handle = cyl(0.07, 0.09, 0.44, '#facc15', 0.88); handle.position.y = -0.18; g.add(handle);
    } else if (idx % 3 === 2) {
      // 彩虹弧
      RAINBOW.forEach((c, i) => {
        const arc = ring(0.42 - i * 0.055, 0.032, c, 0.62, Math.PI);
        g.add(arc);
      });
    } else {
      g.add(star(0.42, idx % 2 ? '#facc15' : '#ec4899', 0.85));
      const dot = ball(0.11, '#fbcfe8', 0.9); dot.position.z = 0.12; g.add(dot);
    }
  } else {
    // xiyu
    if (idx % 3 === 1) {
      // 音符：霓虹符頭 + 符桿 + 旗
      const head = ball(0.2, pal.main, 0.88); head.scale.set(1.2, 0.85, 0.7); head.position.set(-0.08, -0.26, 0); g.add(head);
      const stem = box(0.07, 0.62, 0.07, pal.secondary, 0.88); stem.position.set(0.14, 0.05, 0); g.add(stem);
      const flag = box(0.3, 0.16, 0.05, '#ec4899', 0.85); flag.position.set(0.28, 0.32, 0); flag.rotation.z = -0.35; g.add(flag);
    } else if (idx % 3 === 2) {
      // 小飛彈：彈體 + 彈頭 + 尾翼 + 火焰
      const body = cyl(0.16, 0.16, 0.62, '#e2e8f0', 0.88); body.rotation.z = Math.PI / 2; g.add(body);
      const tip = cone(0.16, 0.34, '#ef4444', 0.88); tip.rotation.z = -Math.PI / 2; tip.position.x = 0.47; g.add(tip);
      for (const s of [-1, 1]) {
        const fin = box(0.22, 0.24, 0.04, pal.secondary, 0.85);
        fin.position.set(-0.3, s * 0.18, 0); fin.rotation.z = s * 0.5; g.add(fin);
      }
      const flame = cone(0.13, 0.4, '#f97316', 0.7); flame.rotation.z = Math.PI / 2; flame.position.x = -0.52; g.add(flame);
    } else {
      // 子彈：彈殼 + 彈頭
      const shell = cyl(0.11, 0.11, 0.4, '#f59e0b', 0.88); shell.rotation.z = Math.PI / 2; shell.position.x = -0.12; g.add(shell);
      const tip = cone(0.11, 0.3, '#fde68a', 0.9); tip.rotation.z = -Math.PI / 2; tip.position.x = 0.22; g.add(tip);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

function slashArc(r: number, color: string, opacity = 0.55): THREE.Mesh {
  return ring(r, 0.09, color, opacity, Math.PI * 0.95);
}

export function createFs218Vfx(
  family: Fs218Family, kind: Fs218Kind, x: number, y: number, facing: number,
): BespokeVfxEffect {
  const pal = FS218_PALETTES[family];
  const dir = facing >= 0 ? 1 : -1;
  const cy = y + 1.15;
  const life = kind === 'ult' ? 1.25 : kind === 'vortex' || kind === 'dome' ? 0.95 : 0.72;
  const fx = new Fx(life);
  const col = (i: number) => [pal.main, pal.secondary, pal.pale, pal.deep][i % 4];
  const put = (obj: THREE.Object3D, px: number, py: number, pz = 0.25) => { obj.position.set(px, py, pz); return obj; };

  // 共通起手：家族色地面環（不用白閃）
  fx.add(put(groundRing(0.85, pal.main, 0.5), x, y + 0.12, 0), { grow: 1.6 });

  switch (kind) {
    case 'proj': {
      for (let i = 0; i < 4; i++) {
        fx.add(put(motif(family, i, 0.95 - i * 0.14), x + dir * (0.9 + i * 0.55), cy + Math.sin(i * 1.7) * 0.22),
          { vx: dir * (9 - i * 1.2), vy: 1.2 - i * 0.5, sz: dir * 5, delay: i * 0.045 });
      }
      const muzzle = ring(0.55, 0.07, pal.secondary, 0.6);
      fx.add(put(muzzle, x + dir * 0.8, cy), { grow: 2.2 });
      break;
    }
    case 'dash': {
      for (let i = 0; i < 6; i++) {
        const streak = box(1.5 - i * 0.14, 0.09, 0.09, col(i), 0.55);
        fx.add(put(streak, x - dir * i * 0.42, cy - 0.55 + i * 0.24),
          { vx: dir * 7, delay: i * 0.03 });
      }
      fx.add(put(motif(family, 0, 1.15), x + dir * 0.7, cy), { vx: dir * 10, sz: dir * 6 });
      fx.add(put(motif(family, 1, 0.8), x - dir * 0.5, cy + 0.5), { vx: dir * 8, delay: 0.07, sz: -dir * 5 });
      break;
    }
    case 'guard': {
      const dome = mesh(cachedGeometry('fs-dome:1.35', () => new THREE.SphereGeometry(1.35, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)), pal.main, 0.3);
      fx.add(put(dome, x, y + 0.25, 0), { grow: 0.55 });
      fx.add(put(ring(1.25, 0.06, pal.secondary, 0.6), x, cy), { sy: 2.4 });
      for (let i = 0; i < 3; i++) {
        fx.add(put(motif(family, i, 0.72), x, cy), { orbitR: 1.35, orbitSpd: 5.5, orbitPh: (i / 3) * Math.PI * 2, orbitCx: x, orbitCy: cy });
      }
      break;
    }
    case 'stomp': {
      for (let i = 0; i < 3; i++) {
        fx.add(put(groundRing(0.9 + i * 0.55, col(i), 0.55 - i * 0.1), x, y + 0.14, 0),
          { grow: 1.9, delay: i * 0.07 });
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI - Math.PI / 2;
        fx.add(put(motif(family, i, 0.62), x + Math.cos(a) * 1.1, y + 0.4),
          { vx: Math.cos(a) * 4.5, vy: 5.5, grav: 13, sz: 6, delay: 0.05 });
      }
      break;
    }
    case 'orbit': {
      fx.add(put(ring(1.55, 0.05, pal.main, 0.5), x, cy), { sy: 3 });
      for (let i = 0; i < 4; i++) {
        fx.add(put(motif(family, i, 0.85), x, cy),
          { orbitR: 1.55, orbitSpd: 6.5, orbitPh: (i / 4) * Math.PI * 2, orbitCx: x, orbitCy: cy, sz: 4 });
      }
      break;
    }
    case 'whip': {
      for (let i = 0; i < 3; i++) {
        const arc = slashArc(1.5 + i * 0.42, col(i), 0.55 - i * 0.1);
        arc.rotation.z = dir > 0 ? -0.5 + i * 0.28 : Math.PI + 0.5 - i * 0.28;
        fx.add(put(arc, x + dir * 0.9, cy), { sz: dir * (4.5 - i), delay: i * 0.05 });
      }
      fx.add(put(motif(family, 2, 1.0), x + dir * 2.5, cy + 0.3), { vx: dir * 5, sz: dir * 7 });
      break;
    }
    case 'slam': {
      const pillar = cyl(0.55, 1.05, 3.4, pal.main, 0.4);
      fx.add(put(pillar, x + dir * 1.3, y + 1.7, 0.1), { grow: 0.8 });
      fx.add(put(groundRing(1.5, pal.secondary, 0.6), x + dir * 1.3, y + 0.14, 0), { grow: 2.1 });
      for (let i = 0; i < 6; i++) {
        fx.add(put(motif(family, i, 0.7), x + dir * 1.3, y + 0.5),
          { vx: dir * (2 + (i % 3) * 2.2), vy: 6.5 - (i % 2) * 1.6, grav: 14, sz: 7, delay: i * 0.03 });
      }
      break;
    }
    case 'upper': {
      for (let i = 0; i < 5; i++) {
        fx.add(put(motif(family, i, 0.8), x + dir * (0.3 + i * 0.28), cy - 0.6 + i * 0.42),
          { vx: dir * 3.5, vy: 8.5 - i, sz: dir * 6, delay: i * 0.04 });
      }
      const arc = slashArc(1.7, pal.main, 0.55);
      arc.rotation.z = dir > 0 ? 0.4 : Math.PI - 0.4;
      fx.add(put(arc, x + dir * 0.6, cy + 0.4), { sz: dir * 5 });
      break;
    }
    case 'meteor': {
      fx.add(put(motif(family, 2, 1.7), x - dir * 1.6, cy + 2.6), { vx: dir * 9, vy: -11, sz: dir * 5 });
      for (let i = 0; i < 5; i++) {
        fx.add(put(motif(family, i, 0.66), x - dir * (1.2 + i * 0.5), cy + 2.2 + i * 0.55),
          { vx: dir * 7, vy: -8, delay: i * 0.05, sz: -dir * 6 });
      }
      fx.add(put(groundRing(1.7, pal.secondary, 0.6), x + dir * 1.4, y + 0.14, 0), { grow: 2.2, delay: 0.3 });
      break;
    }
    case 'vortex': {
      for (let i = 0; i < 4; i++) {
        const r = ring(1.9 - i * 0.34, 0.07, col(i), 0.55);
        r.rotation.x = Math.PI / 2.25;
        fx.add(put(r, x, y + 0.55 + i * 0.72, 0), { sy: 5.5 - i * 0.6, delay: i * 0.06 });
      }
      for (let i = 0; i < 6; i++) {
        fx.add(put(motif(family, i, 0.78), x, cy),
          { orbitR: 1.75 - (i % 3) * 0.3, orbitSpd: 7.5, orbitPh: (i / 6) * Math.PI * 2, orbitCx: x, orbitCy: cy + (i % 3) * 0.5 - 0.4, sz: 6 });
      }
      break;
    }
    case 'burst': {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        fx.add(put(motif(family, i, 0.78), x, cy),
          { vx: Math.cos(a) * 7.5, vy: Math.sin(a) * 7.5, grav: 5, sz: 7, delay: 0.04 });
      }
      fx.add(put(ring(0.7, 0.09, pal.main, 0.62), x, cy), { grow: 3.4 });
      fx.add(put(ring(0.5, 0.07, pal.secondary, 0.6), x, cy), { grow: 4.4, delay: 0.08 });
      break;
    }
    case 'dome': {
      const shell = mesh(cachedGeometry('fs-dome:2.1', () => new THREE.SphereGeometry(2.1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.66)), pal.main, 0.26);
      fx.add(put(shell, x, y + 0.2, 0), { grow: 0.4 });
      fx.add(put(groundRing(2.0, pal.secondary, 0.6), x, y + 0.14, 0), { grow: 0.7 });
      for (let i = 0; i < 5; i++) {
        fx.add(put(motif(family, i, 0.8), x, cy + 0.5),
          { orbitR: 2.0, orbitSpd: 4.2, orbitPh: (i / 5) * Math.PI * 2, orbitCx: x, orbitCy: cy + 0.5, sz: 4 });
      }
      break;
    }
    case 'cannon': {
      for (let s = 0; s < 3; s++) {
        fx.add(put(motif(family, s, 1.25 - s * 0.12), x + dir * 1.0, cy + 0.25 - s * 0.22),
          { vx: dir * (12 + s * 2), vy: 2.6 - s * 1.1, delay: s * 0.14, sz: dir * 5 });
        const muzzle = ring(0.6, 0.08, col(s), 0.6);
        fx.add(put(muzzle, x + dir * 0.85, cy + 0.25 - s * 0.22), { grow: 2.4, delay: s * 0.14 });
      }
      break;
    }
    case 'cross': {
      for (const s of [-1, 1]) {
        const arc = slashArc(2.1, s < 0 ? pal.main : pal.secondary, 0.58);
        arc.rotation.z = (dir > 0 ? 0 : Math.PI) + s * 0.85;
        fx.add(put(arc, x + dir * 1.4, cy), { sz: dir * s * 5.5, delay: s < 0 ? 0 : 0.09 });
      }
      for (let i = 0; i < 5; i++) {
        fx.add(put(motif(family, i, 0.7), x + dir * 1.4, cy),
          { vx: dir * (4 + i), vy: (i - 2) * 2.4, sz: 7, delay: 0.1 });
      }
      break;
    }
    case 'ult': {
      const pillar = cyl(1.0, 1.9, 7.5, pal.main, 0.34);
      fx.add(put(pillar, x, y + 3.4, -0.15), { grow: 0.65 });
      fx.add(put(ring(2.3, 0.11, pal.secondary, 0.62), x, cy + 0.7), { sy: 3.2, grow: 0.5 });
      fx.add(put(ring(1.7, 0.09, pal.main, 0.6), x, cy + 0.7), { sy: -4.2, delay: 0.08 });
      fx.add(put(groundRing(2.4, pal.main, 0.62), x, y + 0.14, 0), { grow: 1.5 });
      fx.add(put(motif(family, 2, 2.1), x, cy + 1.5), { vy: 2.2, sz: dir * 2.5 });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        fx.add(put(motif(family, i, 0.85), x, cy + 0.6),
          { vx: Math.cos(a) * 8.5, vy: Math.abs(Math.sin(a)) * 7 + 2, grav: 7, sz: 7, delay: 0.12 + (i % 3) * 0.05 });
      }
      break;
    }
  }
  return fx;
}
