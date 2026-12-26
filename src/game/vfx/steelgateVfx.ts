import * as THREE from 'three';
import { BespokeVfxEffect, disposeEffectObject } from './pikaVfxHelpers';
import { createFs218Vfx } from './fs218VfxEngine';

/**
 * 大鋼門（Steelgate）專屬 VFX 模組。
 * 形狀語言由 fs218VfxEngine 的 'gate' 家族提供（金幣/鋼門），
 * 本模組只負責把 15 招的 vfxStyle 一一對應到引擎 kind；
 * 戰鬥與圖鑑預覽共用 spawnSkillCastVfx → 本模組。
 */

// ── 第2部重做：逐招先擬定部件，再逐部件專門生圖組裝（不用一張圖放大淡出）──
// 1 大撒幣：錢袋甩出 → 金幣實體拋物線翻轉(多枚) → 鈔票飄黏 → 命中金幣星芒爆
// 31 屁股噴火：點火火星 → 外層撕裂火舌 → 內層白黃火芯(閃爍) → 煙圈尾跡
// 321 川普核彈：核彈彈體+尾焰飛入 → 落地靜一拍 → 蕈狀雲升起 → 貼地塵浪鈔票吹散
type GatePart = string;
const gateTexCache = new Map<GatePart, THREE.Texture>();
function gateTexture(name: GatePart): THREE.Texture {
  let tex = gateTexCache.get(name);
  if (!tex) {
    const url = `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/vfx/steelgate-${name}.webp`;
    tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    gateTexCache.set(name, tex);
  }
  return tex;
}
/** 部件平面：w/h 為基準尺寸，additive 用於發光部件，實體部件用一般混合。 */
function partMesh(name: GatePart, w: number, h: number, additive = false): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ map: gateTexture(name), transparent: true, opacity: 0,
    depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.scale.set(w, h, 1);
  m.userData.baseW = w; m.userData.baseH = h;
  m.visible = false;
  return m;
}
interface GateKey { t: number; x: number; y: number; sx?: number; sy?: number; rot?: number; op?: number }
class GateCompositeEffect implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private ticks: ((t: number) => void)[] = [];
  constructor(private life: number) {}
  /** keyframe 軌跡：x/y 為相對角色錨點，sx/sy 為基準尺寸倍率（負值=翻面）。 */
  track(m: THREE.Mesh, keys: GateKey[]): void {
    this.group.add(m);
    const bw = m.userData.baseW as number, bh = m.userData.baseH as number;
    this.ticks.push((t) => {
      if (t < keys[0].t || t > keys[keys.length - 1].t) { m.visible = false; return; }
      let i = keys.length - 2;
      while (i > 0 && keys[i].t > t) i--;
      const a = keys[i], b = keys[i + 1];
      const p = Math.min(1, Math.max(0, (t - a.t) / Math.max(1e-5, b.t - a.t)));
      const e = 1 - Math.pow(1 - p, 3);
      const L = (u: number, v: number) => u + (v - u) * e;
      m.visible = true;
      m.position.set(L(a.x, b.x), L(a.y, b.y), 0.45);
      m.rotation.z = L(a.rot ?? 0, b.rot ?? 0);
      m.scale.set(bw * L(a.sx ?? 1, b.sx ?? 1), bh * L(a.sy ?? Math.abs(a.sx ?? 1), b.sy ?? Math.abs(b.sx ?? 1)), 1);
      (m.material as THREE.MeshBasicMaterial).opacity = L(a.op ?? 0.97, b.op ?? 0.97);
    });
  }
  /** 自由物理部件（拋物線金幣/飄鈔票/閃爍火芯）。 */
  free(m: THREE.Mesh, fn: (t: number, m: THREE.Mesh) => void): void {
    this.group.add(m);
    this.ticks.push((t) => fn(t, m));
  }
  update(dt: number): void {
    this.age += dt;
    for (const fn of this.ticks) fn(this.age);
    if (this.age >= this.life) this.finished = true;
  }
  dispose(): void { disposeEffectObject(this.group); }
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function gateComposite(style: string, facing: number): BespokeVfxEffect | null {
  const f = facing >= 0 ? 1 : -1;
  if (style === 'gate_coin_scatter') { // 1 大撒幣
    const fx = new GateCompositeEffect(0.95);
    // ① 錢袋：身側後拉 → 甩到前方，袋口朝前傾倒
    fx.track(partMesh('scatter-bag', 1.15, 1.05), [
      { t: 0, x: f * 0.35, y: 0.55, rot: f * 0.55, sx: 0.8, op: 0 },
      { t: 0.1, x: f * 0.55, y: 0.7, rot: f * 0.7, sx: 0.95, op: 0.98 },
      { t: 0.24, x: f * 1.15, y: 1.05, rot: f * -0.85, sx: 1.05, op: 0.98 },
      { t: 0.5, x: f * 1.25, y: 0.95, rot: f * -1.0, sx: 1.0, op: 0.95 },
      { t: 0.8, x: f * 1.1, y: 0.7, rot: f * -0.4, sx: 0.9, op: 0 },
    ]);
    // ② 金幣實體 ×7：袋口噴出、拋物線、翻面（scaleX 餘弦）、落地彈跳
    for (let i = 0; i < 7; i++) {
      const coin = partMesh('scatter-coin', 0.56, 0.64);
      const delay = 0.2 + i * 0.035, vx = f * (2.6 + (i % 4) * 0.75), vy = 2.5 - (i % 3) * 0.55;
      const size = 0.75 + (i % 3) * 0.28;
      fx.free(coin, (t, m) => {
        const lt = t - delay;
        if (lt < 0 || lt > 0.72) { m.visible = false; return; }
        m.visible = true;
        const x = f * 1.35 + vx * lt;
        let y = 1.25 + vy * lt - 4.6 * lt * lt;
        if (y < -0.72) y = -0.72 + Math.abs(y + 0.72) * 0.45; // 落地彈跳
        m.position.set(x, y, 0.5);
        m.rotation.z = lt * (3 + i) * f;
        m.scale.set(0.56 * size * Math.cos(lt * 17 + i * 1.7), 0.64 * size, 1);
        (m.material as THREE.MeshBasicMaterial).opacity = lt > 0.58 ? 1 - (lt - 0.58) / 0.14 : 0.98;
      });
    }
    // ③ 鈔票 ×3：慢飄、左右搖擺、旋轉黏向對手
    for (let i = 0; i < 3; i++) {
      const bill = partMesh('scatter-bill', 0.85, 0.6);
      const delay = 0.26 + i * 0.09;
      fx.free(bill, (t, m) => {
        const lt = t - delay;
        if (lt < 0 || lt > 0.68) { m.visible = false; return; }
        m.visible = true;
        m.position.set(f * (1.4 + lt * 2.4) + Math.sin(lt * 9 + i * 2.1) * 0.16,
          1.3 + Math.sin(lt * 6 + i) * 0.28 - lt * 0.55, 0.55);
        m.rotation.z = f * (0.4 + Math.sin(lt * 7 + i * 1.3) * 0.55);
        const s = 0.8 + i * 0.18;
        m.scale.set(f * 0.85 * s, 0.6 * s, 1);
        (m.material as THREE.MeshBasicMaterial).opacity = lt > 0.55 ? 1 - (lt - 0.55) / 0.13 : 0.96;
      });
    }
    // ④ 命中金幣星芒爆：金幣到達點瞬間 pop
    fx.track(partMesh('scatter-burst', 1.7, 1.8, true), [
      { t: 0.44, x: f * 3.05, y: 0.6, sx: 0.2, op: 0 },
      { t: 0.52, x: f * 3.05, y: 0.6, sx: 1.15, op: 1 },
      { t: 0.66, x: f * 3.1, y: 0.62, sx: 0.95, op: 0.85 },
      { t: 0.88, x: f * 3.15, y: 0.65, sx: 0.7, op: 0 },
    ]);
    return fx;
  }
  if (style === 'gate_butt_flame') { // 31 屁股噴火（火焰朝身後）
    const fx = new GateCompositeEffect(0.9);
    // ① 點火火星：屁股處先爆一小團
    fx.track(partMesh('butt-sparks', 1.1, 1.09, true), [
      { t: 0, x: -f * 0.55, y: 0.35, sx: 0.25, op: 0 },
      { t: 0.07, x: -f * 0.7, y: 0.38, sx: 1.0, op: 1 },
      { t: 0.3, x: -f * 1.1, y: 0.45, sx: 1.35, op: 0 },
    ]);
    // ② 外層撕裂火舌：朝後噴、長大、尾端搖曳
    const outer = partMesh('butt-outer', 2.9, 2.14);
    fx.free(outer, (t, m) => {
      if (t < 0.04 || t > 0.82) { m.visible = false; return; }
      m.visible = true;
      const grow = clamp01((t - 0.04) / 0.14), shrink = t > 0.62 ? 1 - (t - 0.62) / 0.2 : 1;
      const s = (0.3 + grow * 0.7) * shrink;
      const flick = 1 + Math.sin(t * 42) * 0.07;
      m.position.set(-f * (0.55 + 1.35 * s), 0.42 + Math.sin(t * 31) * 0.05, 0.42);
      m.rotation.z = f * Math.sin(t * 26) * 0.06;
      m.scale.set(-f * 2.9 * s * flick, 2.14 * s, 1); // 圖尖端朝右，翻面朝身後
      (m.material as THREE.MeshBasicMaterial).opacity = 0.97 * shrink;
    });
    // ③ 內層白黃火芯：更短更亮、高頻閃爍，貼著噴口
    const core = partMesh('butt-core', 2.15, 1.0, true);
    fx.free(core, (t, m) => {
      if (t < 0.07 || t > 0.78) { m.visible = false; return; }
      m.visible = true;
      const grow = clamp01((t - 0.07) / 0.11), shrink = t > 0.6 ? 1 - (t - 0.6) / 0.18 : 1;
      const s = (0.25 + grow * 0.75) * shrink;
      m.position.set(-f * (0.55 + 0.95 * s), 0.42, 0.52);
      m.scale.set(-f * 2.15 * s * (1 + Math.sin(t * 57) * 0.12), 1.0 * s * (1 + Math.cos(t * 49) * 0.1), 1);
      (m.material as THREE.MeshBasicMaterial).opacity = (0.85 + Math.sin(t * 63) * 0.15) * shrink;
    });
    // ④ 煙圈尾跡 ×2：火尾後方擴散上升
    [0.28, 0.48].forEach((delay, i) => {
      fx.track(partMesh('butt-smoke', 1.15, 1.13), [
        { t: delay, x: -f * 2.75, y: 0.55 + i * 0.18, sx: 0.45, op: 0 },
        { t: delay + 0.16, x: -f * 3.25, y: 0.75 + i * 0.22, sx: 1.25, op: 0.78 },
        { t: delay + 0.42, x: -f * 3.8, y: 1.1 + i * 0.25, sx: 1.5, op: 0 },
      ]);
    });
    return fx;
  }
  if (style === 'gate_trump_nuke') { // 321 川普核彈・終
    const fx = new GateCompositeEffect(1.45);
    // ① 尾焰：彈體後上方拖著，隨彈體一起飛
    fx.track(partMesh('nuke-tail', 1.85, 0.95), [
      { t: 0.05, x: f * 0.05, y: 3.15, rot: f * 0.62, sx: -f * 0.7, op: 0 },
      { t: 0.18, x: f * 0.55, y: 2.95, rot: f * 0.62, sx: -f * 1.0, op: 0.95 },
      { t: 0.5, x: f * 1.95, y: 1.55, rot: f * 0.55, sx: -f * 1.05, op: 0.95 },
      { t: 0.66, x: f * 2.45, y: 0.85, rot: f * 0.5, sx: -f * 0.8, op: 0 },
    ]);
    // ② 核彈彈體：拋物線飛入、搖晃、落地消失（靜一拍）
    const bomb = partMesh('nuke-bomb', 1.25, 1.16);
    fx.free(bomb, (t, m) => {
      if (t < 0.05 || t > 0.68) { m.visible = false; return; }
      m.visible = true;
      const p = clamp01((t - 0.05) / 0.6);
      const e = p * p * (3 - 2 * p);
      m.position.set(f * (0.85 + e * 2.2), 2.55 - e * e * 2.35 + Math.sin(p * Math.PI) * 0.35, 0.5);
      m.rotation.z = f * (-0.15 - e * 0.35 + Math.sin(t * 22) * 0.05);
      m.scale.set(f * 1.25, 1.16, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = p < 0.08 ? p / 0.08 : 0.98;
    });
    // ③ 蕈狀雲：靜一拍後（0.76）爆開升起
    fx.track(partMesh('nuke-mushroom', 2.85, 2.71), [
      { t: 0.76, x: f * 3.05, y: 0.35, sx: 0.25, sy: 0.18, op: 0 },
      { t: 0.86, x: f * 3.05, y: 0.85, sx: 1.08, sy: 1.05, op: 0.98 },
      { t: 1.05, x: f * 3.05, y: 1.15, sx: 1.0, sy: 1.02, op: 0.96 },
      { t: 1.42, x: f * 3.05, y: 1.45, sx: 0.92, sy: 0.95, op: 0 },
    ]);
    // ④ 貼地塵浪＋鈔票吹散：橫向擴開
    fx.track(partMesh('nuke-dust', 3.7, 1.47), [
      { t: 0.78, x: f * 3.05, y: -0.62, sx: 0.35, sy: 0.6, op: 0 },
      { t: 0.92, x: f * 3.05, y: -0.55, sx: 1.05, sy: 1.0, op: 0.95 },
      { t: 1.2, x: f * 3.1, y: -0.45, sx: 1.3, sy: 0.9, op: 0.55 },
      { t: 1.44, x: f * 3.15, y: -0.38, sx: 1.5, sy: 0.8, op: 0 },
    ]);
    return fx;
  }
  // ── 其餘12招：逐招部件（每招4部件專門生圖）──
  const T=(fx:GateCompositeEffect,name:string,w:number,h:number,keys:GateKey[],add=false)=>fx.track(partMesh(name,w,h,add),keys);
  if(style==='gate_gate_clamp'){const fx=new GateCompositeEffect(0.95);
    T(fx,'clamp-door',1.7,2.0,[{t:0,x:-f*0.4,y:0.7,sx:f*0.7,op:0},{t:0.15,x:f*0.5,y:0.7,sx:f*1,op:.98},{t:0.45,x:f*2.2,y:0.7,sx:f*1,op:.98},{t:0.8,x:f*2.7,y:0.7,sx:f*0.9,op:0}]);
    T(fx,'clamp-lock',0.9,0.85,[{t:0.1,x:f*0.6,y:0.75,rot:0,op:0},{t:0.3,x:f*1.8,y:0.75,rot:f*1.2,op:1},{t:0.55,x:f*2.5,y:0.75,rot:f*2.4,op:1},{t:0.85,x:f*2.7,y:0.6,rot:f*3,op:0}],true);
    T(fx,'clamp-spark',1.8,1.8,[{t:0.42,x:f*2.9,y:0.7,sx:.2,op:0},{t:0.52,x:f*2.9,y:0.7,sx:1.15,op:1},{t:0.85,x:f*3.1,y:0.7,sx:.8,op:0}],true);
    T(fx,'clamp-imprint',1.6,1.85,[{t:0.45,x:f*3.05,y:0.65,sx:f*.6,op:0},{t:0.6,x:f*3.05,y:0.65,sx:f*1,op:.9},{t:0.95,x:f*3.05,y:0.65,sx:f*1.05,op:0}]);
    return fx;}
  if(style==='gate_money_shield'){const fx=new GateCompositeEffect(1.15);
    T(fx,'shield-stack',1.5,1.15,[{t:0,x:-f*0.8,y:-0.2,op:0},{t:0.25,x:f*0.9,y:0.1,op:1},{t:0.7,x:f*1.2,y:0.2,op:1},{t:1.0,x:f*1.8,y:0.5,op:0}]);
    T(fx,'shield-wall',2.2,2.05,[{t:0.12,x:f*1.2,y:0.7,sx:f*.4,sy:.5,op:0},{t:0.38,x:f*1.45,y:0.75,sx:f*1,sy:1,op:.98},{t:0.72,x:f*1.7,y:0.75,sx:f*1.05,sy:1,op:.98},{t:1.05,x:f*2.4,y:0.85,sx:f*1.2,sy:1.05,op:0}]);
    T(fx,'shield-frame',2.5,2.45,[{t:0.2,x:f*1.45,y:0.75,sx:.7,op:0},{t:0.45,x:f*1.45,y:0.75,sx:1,op:.95},{t:0.8,x:f*1.8,y:0.8,sx:1.08,op:.8},{t:1.1,x:f*2.5,y:0.9,sx:1.25,op:0}],true);
    T(fx,'shield-scatter',2.4,2.15,[{t:0.62,x:f*1.9,y:0.8,sx:.4,op:0},{t:0.82,x:f*2.9,y:0.95,sx:1.1,op:1},{t:1.15,x:f*3.5,y:1.1,sx:1.3,op:0}]);
    return fx;}
  if(style==='gate_gate_stomp'){const fx=new GateCompositeEffect(1.05);
    T(fx,'stomp-slab',1.9,1.9,[{t:0,x:0,y:2.6,sx:.85,op:0},{t:0.18,x:0,y:2.2,sx:1,op:1},{t:0.38,x:f*0.3,y:0.25,sx:1.05,op:1},{t:0.75,x:f*0.3,y:0.15,sx:1,op:.95},{t:1.0,x:f*0.3,y:0,op:0}]);
    T(fx,'stomp-crack',3.4,2.85,[{t:0.36,x:f*0.3,y:-0.75,sx:.3,sy:.25,op:0},{t:0.52,x:f*0.3,y:-0.72,sx:1,sy:.55,op:1},{t:1.05,x:f*0.3,y:-0.7,sx:1.15,sy:.6,op:0}]);
    T(fx,'stomp-coins',2.2,2.15,[{t:0.38,x:f*0.3,y:-0.3,sx:.4,op:0},{t:0.62,x:f*0.5,y:0.75,sx:1.1,op:1},{t:1.0,x:f*0.7,y:0.2,sx:1.2,op:0}],true);
    T(fx,'stomp-dust',3.0,2.25,[{t:0.38,x:f*0.3,y:-0.55,sx:.4,sy:.5,op:0},{t:0.66,x:f*0.3,y:-0.35,sx:1.15,sy:.8,op:.9},{t:1.05,x:f*0.3,y:-0.1,sx:1.45,sy:.95,op:0}]);
    return fx;}
  if(style==='gate_coin_orbit'){const fx=new GateCompositeEffect(1.2);
    T(fx,'orbit-trail',3.6,2.75,[{t:0,x:0,y:0.7,rot:0,op:0},{t:0.25,x:0,y:0.7,rot:f*1.2,op:.9},{t:0.85,x:0,y:0.7,rot:f*4.2,op:.9},{t:1.2,x:0,y:0.7,rot:f*5.5,op:0}],true);
    for(let i=0;i<6;i++){const c=partMesh(i%3===2?'orbit-bill':'orbit-coin',0.72,0.72);fx.free(c,(t,m)=>{if(t<0.08||t>1.12){m.visible=false;return;}const a=t*7*f+i*Math.PI/3;m.visible=true;m.position.set(Math.cos(a)*1.85,0.75+Math.sin(a)*0.75,0.5);m.rotation.z=a;m.scale.set(0.72*Math.cos(t*13+i),0.72,1);(m.material as THREE.MeshBasicMaterial).opacity=t>0.95?1-(t-0.95)/0.17:0.98;});}
    T(fx,'orbit-glint',1.5,1.65,[{t:0.3,x:f*1.9,y:1.15,sx:.3,op:0},{t:0.45,x:f*1.9,y:1.15,sx:1,op:1},{t:0.7,x:f*1.9,y:1.15,sx:.7,op:0},{t:0.9,x:-f*1.9,y:0.4,sx:.9,op:1},{t:1.15,x:-f*1.9,y:0.4,sx:.6,op:0}],true);
    return fx;}
  if(style==='gate_bill_whip'){const fx=new GateCompositeEffect(0.95);
    T(fx,'whip-bundle',1.0,1.1,[{t:0,x:-f*0.5,y:1.0,rot:f*0.8,op:0},{t:0.18,x:f*0.45,y:1.25,rot:f*-0.5,op:1},{t:0.7,x:f*0.6,y:1.05,rot:f*0.3,op:1},{t:0.95,x:f*0.4,y:0.9,op:0}]);
    T(fx,'whip-whip',3.3,2.75,[{t:0.12,x:f*1.2,y:1.2,sx:f*.25,sy:.6,rot:f*0.5,op:0},{t:0.34,x:f*2.0,y:1.0,sx:f*1,sy:1,rot:f*-0.12,op:.98},{t:0.58,x:f*2.25,y:0.85,sx:f*1.05,sy:.95,rot:f*0.18,op:.95},{t:0.9,x:f*1.8,y:0.7,sx:f*.8,op:0}]);
    T(fx,'whip-tip',1.7,1.55,[{t:0.32,x:f*3.3,y:0.9,sx:.4,op:0},{t:0.48,x:f*3.65,y:0.85,sx:1.05,op:1},{t:0.9,x:f*4.0,y:0.55,sx:1.25,op:0}]);
    T(fx,'whip-slash',1.9,1.75,[{t:0.36,x:f*3.35,y:0.9,sx:f*.3,op:0},{t:0.5,x:f*3.35,y:0.9,sx:f*1.1,op:1},{t:0.85,x:f*3.5,y:0.85,sx:f*.85,op:0}],true);
    return fx;}
  if(style==='gate_jet_liftoff'){const fx=new GateCompositeEffect(1.05);
    T(fx,'jet-outer',1.55,2.85,[{t:0.05,x:0,y:-0.15,sx:.5,sy:.35,op:0},{t:0.25,x:0,y:-0.75,sx:1,sy:1,op:.98},{t:0.7,x:-f*0.15,y:-0.65,sx:.95,sy:.95,op:.95},{t:1.0,x:-f*0.3,y:-0.3,sx:.6,sy:.6,op:0}]);
    T(fx,'jet-core',1.15,2.3,[{t:0.1,x:0,y:-0.3,sx:.45,sy:.35,op:0},{t:0.3,x:0,y:-0.7,sx:1,sy:1,op:1},{t:0.62,x:0,y:-0.6,sx:.85,sy:.9,op:.9},{t:0.95,x:-f*0.2,y:-0.25,sx:.5,sy:.55,op:0}],true);
    T(fx,'jet-scorch',2.5,2.5,[{t:0.18,x:0,y:-0.95,sx:.4,sy:.22,op:0},{t:0.45,x:0,y:-0.95,sx:1,sy:.38,op:.95},{t:1.05,x:0,y:-0.95,sx:1.15,sy:.42,op:0}]);
    T(fx,'jet-dust',3.6,1.65,[{t:0.22,x:0,y:-0.8,sx:.45,sy:.6,op:0},{t:0.55,x:0,y:-0.7,sx:1.15,sy:.9,op:.9},{t:1.05,x:0,y:-0.45,sx:1.5,sy:1,op:0}]);
    return fx;}
  if(style==='gate_gate_meteor'){const fx=new GateCompositeEffect(1.25);
    T(fx,'meteor-tail',2.7,2.25,[{t:0,x:-f*1.8,y:3.0,rot:f*0.7,sx:-f*.7,op:0},{t:0.2,x:-f*0.9,y:2.4,rot:f*0.7,sx:-f*1,op:.95},{t:0.55,x:f*1.5,y:0.9,rot:f*0.65,sx:-f*1.05,op:.9},{t:0.75,x:f*2.2,y:0.45,op:0}]);
    T(fx,'meteor-door',1.65,2.25,[{t:0,x:-f*1.2,y:2.9,rot:f*-0.55,sx:f*.85,op:0},{t:0.18,x:-f*0.45,y:2.35,rot:f*-0.5,sx:f*1,op:1},{t:0.58,x:f*2.15,y:0.35,rot:f*-0.35,sx:f*1.05,op:1},{t:0.9,x:f*2.35,y:0.05,rot:f*-0.15,op:.95},{t:1.2,x:f*2.4,y:-0.1,op:0}]);
    T(fx,'meteor-crater',3.2,2.5,[{t:0.56,x:f*2.35,y:-0.8,sx:.35,sy:.25,op:0},{t:0.76,x:f*2.35,y:-0.78,sx:1,sy:.55,op:1},{t:1.25,x:f*2.35,y:-0.75,sx:1.15,sy:.6,op:0}]);
    T(fx,'meteor-rubble',2.7,2.7,[{t:0.56,x:f*2.35,y:-0.25,sx:.35,op:0},{t:0.82,x:f*2.5,y:0.45,sx:1.1,op:1},{t:1.2,x:f*2.7,y:-0.1,sx:1.25,op:0}]);
    return fx;}
  if(style==='gate_coin_tornado'){const fx=new GateCompositeEffect(1.3);
    T(fx,'tornado-funnel',2.35,2.4,[{t:0,x:f*1.8,y:-0.35,sx:.35,sy:.4,op:0},{t:0.3,x:f*2.0,y:0.45,sx:1,sy:1,op:.92},{t:0.85,x:f*2.15,y:0.65,sx:1.05,sy:1.05,op:.92},{t:1.28,x:f*2.3,y:0.9,sx:.85,sy:1.1,op:0}],true);
    const spin=(name:string,ph:number,rad:number)=>{const m=partMesh(name,1.85,1.85);fx.free(m,(t,mm)=>{if(t<0.12||t>1.18){mm.visible=false;return;}const a=t*9*f+ph;mm.visible=true;mm.position.set(f*2.05+Math.cos(a)*rad,0.05+((t*1.25+ph)%1.7),0.55);mm.rotation.z=a*0.55;mm.scale.set(1.85*Math.cos(a),1.85,1);(mm.material as THREE.MeshBasicMaterial).opacity=t>1.0?1-(t-1)/0.18:0.96;});};
    spin('tornado-coins',0,0.75); spin('tornado-bills',2.2,0.9);
    T(fx,'tornado-burst',2.2,2.05,[{t:0.78,x:f*2.2,y:1.9,sx:.35,op:0},{t:0.98,x:f*2.2,y:2.25,sx:1.1,op:1},{t:1.3,x:f*2.35,y:2.6,sx:1.3,op:0}],true);
    return fx;}
  if(style==='gate_vault_burst'){const fx=new GateCompositeEffect(1.15);
    T(fx,'vault-door',2.15,2.15,[{t:0,x:f*1.5,y:0.7,sx:f*.65,op:0},{t:0.28,x:f*1.65,y:0.7,sx:f*1.05,op:1},{t:0.48,x:f*1.7,y:0.7,sx:f*1.18,sy:1.1,op:1},{t:0.62,x:f*1.75,y:0.7,sx:f*1.3,sy:1.2,op:0}]);
    T(fx,'vault-fragment',2.0,1.75,[{t:0.5,x:f*1.8,y:0.8,rot:0,op:0},{t:0.72,x:f*2.7,y:1.25,rot:f*1.4,op:1},{t:1.12,x:f*3.5,y:0.55,rot:f*2.8,op:0}]);
    T(fx,'vault-burst',2.9,2.8,[{t:0.5,x:f*1.85,y:0.75,sx:.3,op:0},{t:0.68,x:f*2.05,y:0.8,sx:1.15,op:1},{t:1.1,x:f*2.35,y:0.85,sx:1.35,op:0}],true);
    T(fx,'vault-bars',2.1,2.05,[{t:0.54,x:f*1.9,y:0.65,sx:.4,op:0},{t:0.82,x:f*2.9,y:0.35,sx:1.05,op:1},{t:1.15,x:f*3.6,y:-0.15,sx:1.15,op:0}]);
    return fx;}
  if(style==='gate_gate_fortress'){const fx=new GateCompositeEffect(1.25);
    T(fx,'fortress-dome',3.3,2.45,[{t:0,x:0,y:1.9,sx:.7,sy:.6,op:0},{t:0.32,x:0,y:0.95,sx:1,sy:1,op:.96},{t:0.9,x:0,y:0.9,sx:1.03,sy:1,op:.96},{t:1.22,x:0,y:1.25,sx:.95,sy:.9,op:0}]);
    T(fx,'fortress-panel',1.55,1.9,[{t:0.08,x:f*1.15,y:0.55,sx:f*.6,op:0},{t:0.38,x:f*1.35,y:0.55,sx:f*1,op:.98},{t:0.92,x:f*1.4,y:0.55,sx:f*1,op:.98},{t:1.22,x:f*1.3,y:0.75,op:0}]);
    T(fx,'fortress-wheel',1.25,1.25,[{t:0.18,x:f*1.35,y:0.72,rot:0,op:0},{t:0.5,x:f*1.42,y:0.72,rot:f*2.2,op:1},{t:0.9,x:f*1.45,y:0.72,rot:f*4.4,op:1},{t:1.2,x:f*1.4,y:0.85,rot:f*5.2,op:0}],true);
    T(fx,'fortress-ripple',2.6,1.6,[{t:0.55,x:f*1.95,y:0.75,sx:.35,op:0},{t:0.78,x:f*2.15,y:0.75,sx:1.1,op:.95},{t:1.18,x:f*2.4,y:0.75,sx:1.4,op:0}],true);
    return fx;}
  if(style==='gate_coin_cannon'){const fx=new GateCompositeEffect(1.2);
    T(fx,'cannon-muzzle',1.55,1.6,[{t:0.08,x:f*0.85,y:0.85,sx:.4,op:0},{t:0.24,x:f*1.0,y:0.85,sx:1,op:1},{t:0.55,x:f*1.1,y:0.8,sx:.8,op:0},{t:0.72,x:f*1.0,y:0.85,sx:1.05,op:.9},{t:1.05,x:f*1.15,y:0.8,op:0}],true);
    const shot=(name:string,w:number,delay:number,vy:number)=>{const m=partMesh(name,w,w);fx.free(m,(t,mm)=>{const lt=t-delay;if(lt<0||lt>0.62){mm.visible=false;return;}mm.visible=true;mm.position.set(f*(1.05+lt*5.2),0.9+vy*lt-1.5*lt*lt,0.55);mm.rotation.z=lt*11*f;mm.scale.set(w*Math.cos(lt*15),w,1);(mm.material as THREE.MeshBasicMaterial).opacity=lt>0.5?1-(lt-0.5)/0.12:0.98;});};
    shot('cannon-small',0.85,0.16,0.7); shot('cannon-medium',1.25,0.42,0.45); shot('cannon-large',1.75,0.7,0.2);
    return fx;}
  if(style==='gate_double_gate_cross'){const fx=new GateCompositeEffect(1.05);
    T(fx,'cross-left',2.5,2.1,[{t:0,x:f*0.4,y:2.15,rot:f*0.65,sx:f*.8,op:0},{t:0.22,x:f*1.35,y:1.55,rot:f*0.55,sx:f*1,op:1},{t:0.5,x:f*2.55,y:0.55,rot:f*0.28,sx:f*1.05,op:1},{t:0.9,x:f*2.8,y:0.25,rot:f*0.12,op:0}]);
    T(fx,'cross-right',2.5,2.1,[{t:0,x:f*3.9,y:2.15,rot:f*-0.65,sx:f*.8,op:0},{t:0.22,x:f*3.25,y:1.55,rot:f*-0.55,sx:f*1,op:1},{t:0.5,x:f*2.55,y:0.55,rot:f*-0.28,sx:f*1.05,op:1},{t:0.9,x:f*2.3,y:0.25,rot:f*-0.12,op:0}]);
    T(fx,'cross-sparks',2.0,1.85,[{t:0.44,x:f*2.55,y:0.65,sx:.3,op:0},{t:0.58,x:f*2.55,y:0.65,sx:1.15,op:1},{t:0.95,x:f*2.55,y:0.6,sx:.85,op:0}],true);
    T(fx,'cross-slash',2.5,2.25,[{t:0.46,x:f*2.55,y:0.7,sx:.35,op:0},{t:0.62,x:f*2.55,y:0.65,sx:1.15,op:1},{t:1.02,x:f*2.55,y:0.55,sx:1.3,op:0}],true);
    return fx;}

  return null;
}

/** 全部 60 張部件貼圖（15 招 × 4 部件），開局預載用。 */
export const STEELGATE_VFX_PARTS: GatePart[] = [
  'butt-core', 'butt-outer', 'butt-smoke', 'butt-sparks',
  'cannon-large', 'cannon-medium', 'cannon-muzzle', 'cannon-small',
  'clamp-door', 'clamp-imprint', 'clamp-lock', 'clamp-spark',
  'cross-left', 'cross-right', 'cross-slash', 'cross-sparks',
  'fortress-dome', 'fortress-panel', 'fortress-ripple', 'fortress-wheel',
  'jet-core', 'jet-dust', 'jet-outer', 'jet-scorch',
  'meteor-crater', 'meteor-door', 'meteor-rubble', 'meteor-tail',
  'nuke-bomb', 'nuke-dust', 'nuke-mushroom', 'nuke-tail',
  'orbit-bill', 'orbit-coin', 'orbit-glint', 'orbit-trail',
  'scatter-bag', 'scatter-bill', 'scatter-burst', 'scatter-coin',
  'shield-frame', 'shield-scatter', 'shield-stack', 'shield-wall',
  'stomp-coins', 'stomp-crack', 'stomp-dust', 'stomp-slab',
  'tornado-bills', 'tornado-burst', 'tornado-coins', 'tornado-funnel',
  'vault-bars', 'vault-burst', 'vault-door', 'vault-fragment',
  'whip-bundle', 'whip-slash', 'whip-tip', 'whip-whip',
];
/** 開局前把本場大鋼門特效貼圖先載入快取，避免首放招才下載造成卡頓/空白。 */
export function preloadSteelgateVfxTextures(): void {
  for (const name of STEELGATE_VFX_PARTS) gateTexture(name);
}

export function createSteelgateVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  const spr = gateComposite(style, facing);
  if (spr) {
    // 部件軌跡是相對施放者錨點（skill_cast 原點在胸口 f.y+1.0，
    // 地面部件 y≈-0.9 剛好貼地）；不套座標整組會留在舞台正中間 (0,0)。
    spr.group.position.set(x, y, 0);
    return spr;
  }
  switch (style) {
    case 'gate_coin_scatter': return createFs218Vfx('gate', 'proj', x, y, facing); // 1 大撒幣
    case 'gate_gate_clamp': return createFs218Vfx('gate', 'dash', x, y, facing); // 2 夾緊鋼門
    case 'gate_money_shield': return createFs218Vfx('gate', 'guard', x, y, facing); // 3 鈔能力護盾
    case 'gate_gate_stomp': return createFs218Vfx('gate', 'stomp', x, y, facing); // 12 鋼門重踏
    case 'gate_coin_orbit': return createFs218Vfx('gate', 'orbit', x, y, facing); // 21 金幣環繞
    case 'gate_bill_whip': return createFs218Vfx('gate', 'whip', x, y, facing); // 13 鈔票鞭
    case 'gate_butt_flame': return createFs218Vfx('gate', 'slam', x, y, facing); // 31 屁股噴火
    case 'gate_jet_liftoff': return createFs218Vfx('gate', 'upper', x, y, facing); // 23 噴射升空
    case 'gate_gate_meteor': return createFs218Vfx('gate', 'meteor', x, y, facing); // 32 鋼門隕墜
    case 'gate_coin_tornado': return createFs218Vfx('gate', 'vortex', x, y, facing); // 123 撒幣龍捲
    case 'gate_vault_burst': return createFs218Vfx('gate', 'burst', x, y, facing); // 132 金庫爆裂
    case 'gate_gate_fortress': return createFs218Vfx('gate', 'dome', x, y, facing); // 213 鋼門要塞
    case 'gate_coin_cannon': return createFs218Vfx('gate', 'cannon', x, y, facing); // 231 三連金幣砲
    case 'gate_double_gate_cross': return createFs218Vfx('gate', 'cross', x, y, facing); // 312 雙門交叉
    case 'gate_trump_nuke': return createFs218Vfx('gate', 'ult', x, y, facing); // 321 川普核彈・終
    default: return null;
  }
}
