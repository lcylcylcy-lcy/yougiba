import * as THREE from 'three';
import { SkillVfxStyle } from '../core/skillTypes';
import { FighterSnapshot, ItemSnapshot, ItemType, ProjectileSnapshot, SimEvent } from '../core/types';
import { PikachuDipoleArcVfx } from './vfx/pikachuDipoleArc';
import { createCinnamorollVfx } from './vfx/cinnamorollVfx';
import { createSpidermanVfx } from './vfx/spidermanVfx';
import { createAvocadoVfx } from './vfx/avocadoVfx';
import { createAooniVfx, makeAooniEggMesh, makeAooniCloneMesh, makeAooniBoltMesh } from './vfx/aooniVfx';
import { createSteelgateVfx } from './vfx/steelgateVfx';
import { createDongguaVfx } from './vfx/dongguaVfx';
import { createXiyuxuVfx } from './vfx/xiyuxuVfx';
import { PikachuStaticHopVfxManager } from './vfx/pikachuStaticHop';
import { BespokeVfxEffect } from './vfx/pikaVfxHelpers';
import {
  PikachuBallLightningVfx,
  PikachuBespokeProjectileManager,
  PikachuCapacitorPadVfx,
  PikachuChargeMergeVfx,
  PikachuIronWhipVfx,
  PikachuLorentzRailVfx,
  PikachuRepelBurstVfx,
  PikachuZigzagBlinkVfx,
} from './vfx/pikachuSingleDouble';
import {
  PikachuAuroraCurtainVfx,
  PikachuEmpBlackoutVfx,
  PikachuFaradayCageVfx,
  PikachuOscilloscopeVfx,
  PikachuRailgunVfx,
  PikachuStormCloudVfx,
} from './vfx/pikachuTripleUltimates';

type FxKind =
  | 'spark'
  | 'ring'
  | 'shockwave'
  | 'dust'
  | 'shard'
  | 'beam'
  | 'bolt'
  | 'cloud'
  | 'cross'
  | 'helix'
  | 'vortex_cone'
  | 'energy_shell'
  | 'web_disc'
  | 'web_line'
  | 'rainbow_arc'
  | 'vine'
  | 'pit_orbit'
  | 'star'
  | 'crystal'
  | 'leaf_petal'
  | 'streak'
  | 'slash'
  | 'burst'
  | 'smoke'
  | 'ember'
  | 'ribbon'
  | 'core';

interface Particle {
  obj: THREE.Object3D;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  kind: FxKind;
  baseScale: number;
  growTo?: number;
  rotSpeedX?: number;
  rotSpeedY?: number;
  rotSpeedZ?: number;
  gravity?: number;
  shaderMat?: THREE.ShaderMaterial;
  orbitCenter?: { x: number; y: number };
  orbitRadius?: number;
  orbitAngle?: number;
  orbitSpeed?: number;
  /** Seconds before the particle appears (layered burst rhythm). */
  delay?: number;
  scaleX?: number;
  scaleY?: number;
  /** Cached materials (avoid per-frame traverse); fade subset flagged. */
  fadeMats?: { mat: THREE.Material; fade: boolean }[];
}

const ITEM_COLORS: Record<ItemType, string> = {
  heal: '#22c55e',
  power: '#f97316',
  bomb: '#ef4444',
  speed: '#38bdf8',
};

// ── Custom GLSL ShaderMaterial Factories ────────────────────────────────────

function createEnergyShellMaterial(
  hexA: string,
  hexB: string,
  baseOpacity = 0.86
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColorA: { value: new THREE.Color(hexA) },
      uColorB: { value: new THREE.Color(hexB) },
      uOpacity: { value: baseOpacity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      float waveNoise(vec3 p) {
        return sin(p.x * 7.5 + uTime * 9.0) * sin(p.y * 6.5 - uTime * 7.5) * cos(p.z * 7.0 + uTime * 6.0);
      }

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(vNormal, viewDir), 0.0), 2.15);
        float n = waveNoise(vLocalPos) * 0.5 + 0.5;
        vec3 col = mix(uColorA, uColorB, clamp(fresnel * 0.75 + n * 0.45, 0.0, 1.0));
        float env = smoothstep(0.0, 0.14, uProgress) * (1.0 - smoothstep(0.55, 1.0, uProgress));
        float bands = 0.72 + 0.28 * sin(vLocalPos.y * 16.0 - uTime * 12.0);
        float alpha = (fresnel * 0.92 + n * 0.28) * env * bands * uOpacity;
        gl_FragColor = vec4(col * (0.8 + fresnel * 0.3), alpha * 0.62);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function createVortexConeMaterial(hexA: string, hexB: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColorA: { value: new THREE.Color(hexA) },
      uColorB: { value: new THREE.Color(hexB) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;

      void main() {
        float twist = vUv.x * 18.8495 + vUv.y * 14.0 - uTime * 16.0;
        float streak1 = smoothstep(0.25, 0.85, sin(twist) * 0.5 + 0.5);
        float streak2 = smoothstep(0.45, 0.95, sin(twist * 1.65 - vUv.y * 9.0 + uTime * 8.0) * 0.5 + 0.5);
        float vMask = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float env = smoothstep(0.0, 0.12, uProgress) * (1.0 - smoothstep(0.55, 1.0, uProgress));
        vec3 col = mix(uColorA, uColorB, vUv.y * 0.65 + streak2 * 0.35);
        float alpha = clamp((streak1 * 0.68 + streak2 * 0.58) * vMask * env, 0.0, 1.0);
        gl_FragColor = vec4(col * 0.92, alpha * 0.66);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function createShockwaveRingMaterial(hex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(hex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ringRadius = mix(0.18, 0.92, pow(uProgress, 0.65));
        float width = mix(0.2, 0.055, uProgress);
        float ring = exp(-pow((r - ringRadius) / max(0.02, width), 2.0));
        float core = exp(-pow((r - ringRadius) / max(0.01, width * 0.35), 2.0));
        float fade = 1.0 - smoothstep(0.45, 1.0, uProgress);
        vec3 col = mix(uColor, uColor * 1.55 + vec3(0.05), core * 0.55);
        gl_FragColor = vec4(col * 0.95, ring * fade * 0.62);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function createBeamColumnMaterial(hexA: string, hexB: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColorA: { value: new THREE.Color(hexA) },
      uColorB: { value: new THREE.Color(hexB) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vViewPos)));
        float core = pow(facing, 2.2);
        float pulse = 0.72 + 0.28 * sin(vUv.y * 28.0 - uTime * 22.0 + sin(vUv.x * 18.0 + uTime * 11.0));
        float flicker = 0.8 + 0.2 * sin(uTime * 36.0 + vUv.x * 24.0);
        float env = smoothstep(0.0, 0.1, uProgress) * (1.0 - smoothstep(0.6, 1.0, uProgress));
        vec3 col = mix(uColorA, uColorB, core * 0.85);
        col = mix(col, uColorB * 1.45 + vec3(0.04), pow(facing, 4.0) * 0.5);
        float alpha = (0.22 + core * 0.48) * pulse * flicker * env;
        gl_FragColor = vec4(col * 0.95, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function createWebDiscMaterial(hex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(hex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float spokes = abs(sin(ang * 6.0));
        float spokeLine = smoothstep(0.065, 0.015, spokes * r);
        float sag = sin(ang * 12.0) * 0.02;
        float ringWave = abs(fract((r + sag) * 4.5) - 0.5);
        float ringLine = smoothstep(0.075, 0.018, ringWave) * step(0.08, r);
        float outerFade = smoothstep(1.02, 0.82, r);
        float reveal = smoothstep(r - 0.12, r + 0.08, uProgress * 2.4 + 0.2);
        float endFade = 1.0 - smoothstep(0.58, 1.0, uProgress);
        float web = max(spokeLine, ringLine) * outerFade * reveal * endFade;
        gl_FragColor = vec4(uColor * 1.05, clamp(web * 0.92, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createRainbowArcMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      varying vec2 vUv;
      vec3 spectrum(float t) {
        return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
      }
      void main() {
        float env = smoothstep(0.0, 0.16, uProgress) * (1.0 - smoothstep(0.62, 1.0, uProgress));
        float edge = sin(vUv.y * 3.14159);
        vec3 col = spectrum(vUv.y * 0.82 + 0.05);
        gl_FragColor = vec4(col * 0.9, env * edge * 0.55);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

// ── Procedural Composite Geometry Helpers ───────────────────────────────────

function makeJaggedBoltGeometry(height = 8.5, zig = 0.72): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, 0);
  shape.lineTo(zig * 0.45, height * 0.22);
  shape.lineTo(-zig * 0.42, height * 0.46);
  shape.lineTo(zig * 0.62, height * 0.72);
  shape.lineTo(-0.24, height * 0.88);
  shape.lineTo(zig * 0.15, height);
  shape.lineTo(zig * 0.48, height);
  shape.lineTo(zig * 0.18, height * 0.86);
  shape.lineTo(zig * 0.96, height * 0.68);
  shape.lineTo(zig * 0.04, height * 0.44);
  shape.lineTo(zig * 0.78, height * 0.2);
  shape.lineTo(0.18, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
  geo.center();
  return geo;
}

function makeVineTubeGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.2, 0),
    new THREE.Vector3(1.1, 0.9, 0.25),
    new THREE.Vector3(2.3, 0.35, -0.18),
    new THREE.Vector3(3.4, 1.05, 0.1),
    new THREE.Vector3(4.3, 0.6, 0),
  ]);
  return new THREE.TubeGeometry(curve, 24, 0.11, 8, false);
}

function makeStarGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const spikes = 4;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 0.55 : 0.18;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) s.moveTo(px, py);
    else s.lineTo(px, py);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
  g.center();
  return g;
}

/** Crescent slash arc: tapered moon shape, the fighting-game slash read.
 *  Pointed ends + curved belly; rotate to the swing/launch direction. */
function makeSlashGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-1.15, 0);
  s.quadraticCurveTo(0, 0.95, 1.15, 0.28);
  s.quadraticCurveTo(0.15, 0.32, -0.55, -0.34);
  s.quadraticCurveTo(-0.95, -0.18, -1.15, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false });
  g.center();
  return g;
}

/** 8-point starburst with alternating long/short rays: the hit core flash. */
function makeBurstGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const spikes = 8;
  for (let i = 0; i < spikes * 2; i++) {
    const long = i % 2 === 0;
    const r = long ? (i % 4 === 0 ? 1.0 : 0.72) : 0.2;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) s.moveTo(px, py);
    else s.lineTo(px, py);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
  g.center();
  return g;
}

/** Teardrop flame/petal: pointed tip, round base. Embers and petals. */
function makeTeardropGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.62);
  s.quadraticCurveTo(0.34, 0.05, 0.22, -0.32);
  s.quadraticCurveTo(0.1, -0.55, 0, -0.55);
  s.quadraticCurveTo(-0.1, -0.55, -0.22, -0.32);
  s.quadraticCurveTo(-0.34, 0.05, 0, 0.62);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
  g.center();
  return g;
}

/** Tapered ribbon strip: light trail with a pointed tail. */
function makeRibbonGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.95, 0.13);
  s.lineTo(-0.95, 0.015);
  s.lineTo(-0.95, -0.015);
  s.lineTo(0.95, -0.13);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
  g.center();
  return g;
}

/** Soft smoke puff: radial-gradient billboard with noise-broken edge.
 *  Grey layering + alpha falloff reads as smoke, not a white blob. */
function createSmokeMaterial(hex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(hex) },
      uSeed: { value: Math.random() * 10 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform vec3 uColor;
      uniform float uSeed;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float wobble = 0.16 * sin(ang * 3.0 + uSeed) + 0.1 * sin(ang * 5.0 - uSeed * 2.0);
        float body = smoothstep(1.0, 0.15, r + wobble * r);
        float core = smoothstep(0.55, 0.0, r) * 0.35;
        float env = smoothstep(0.0, 0.18, uProgress) * (1.0 - smoothstep(0.45, 1.0, uProgress));
        vec3 col = uColor * (0.82 + core);
        gl_FragColor = vec4(col, body * env * 0.38);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function makeCloudClusterGroup(mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(0.45, 2);
  const offsets: [number, number, number, number][] = [
    [0, 0.08, 0, 1.15],
    [-0.45, -0.06, 0.08, 0.82],
    [0.46, -0.04, -0.06, 0.86],
    [-0.22, 0.28, -0.12, 0.72],
    [0.24, 0.26, 0.14, 0.7],
  ];
  for (const [ox, oy, oz, sc] of offsets) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(ox, oy, oz);
    m.scale.setScalar(sc);
    g.add(m);
  }
  return g;
}


/** Batch 33 (li: "特效很多都白白的光污染 我希望的是差異感"): the shared
 *  white core / white starburst / white ribbons on every cast and hit
 *  washed all 60 skills into the same white glare. White is now only a
 *  tiny tinted hit-point; each character owns a colour + shape language
 *  (pika jagged lightning, cinna cloud/star/bubble, spidey web strands,
 *  avo leaf/vine/seed) and the shared layer speaks that language.
 *  Additive stacking is roughly halved; gorgeous = shape + palette. */
export type VfxFamily = 'pika' | 'cinna' | 'spidey' | 'avo' | 'aooni' | 'gate' | 'donggua' | 'xiyu';
export interface FamilyPalette { main: string; secondary: string; deep: string; pale: string; smoke: string }
export const FAMILY_PALETTES: Record<VfxFamily, FamilyPalette> = {
  pika:   { main: '#facc15', secondary: '#f97316', deep: '#b45309', pale: '#fde68a', smoke: '#d8c9a3' },
  cinna:  { main: '#f472b6', secondary: '#38bdf8', deep: '#0284c7', pale: '#fbcfe8', smoke: '#d9c7d4' },
  spidey: { main: '#dc2626', secondary: '#2563eb', deep: '#1e3a8a', pale: '#fca5a5', smoke: '#b6c2d4' },
  avo:    { main: '#84cc16', secondary: '#16a34a', deep: '#92400e', pale: '#bef264', smoke: '#c2cdb0' },
  aooni:  { main: '#2dd4bf', secondary: '#7c3aed', deep: '#134e4a', pale: '#99f6e4', smoke: '#9db8b2' },
  gate:   { main: '#f59e0b', secondary: '#94a3b8', deep: '#b45309', pale: '#fde68a', smoke: '#c9bda6' },
  donggua:{ main: '#ec4899', secondary: '#facc15', deep: '#be185d', pale: '#fbcfe8', smoke: '#d8c2cc' },
  xiyu:   { main: '#06b6d4', secondary: '#a855f7', deep: '#155e75', pale: '#a5f3fc', smoke: '#aebfd0' },
};
export function familyOfCharacter(characterId: string): VfxFamily {
  return characterId === 'cinnamoroll' ? 'cinna'
    : characterId === 'spiderman' ? 'spidey'
    : characterId === 'avocado' ? 'avo'
    : characterId === 'aooni' ? 'aooni'
    : characterId === 'steelgate' ? 'gate'
    : characterId === 'donggua' ? 'donggua'
    : characterId === 'xiyuxu' ? 'xiyu'
    : 'pika';
}
export function familyOfStyle(style: SkillVfxStyle): VfxFamily {
  return style.startsWith('cinna') ? 'cinna'
    : style.startsWith('spidey') ? 'spidey'
    : style.startsWith('avo') ? 'avo'
    : style.startsWith('aooni') ? 'aooni'
    : style.startsWith('gate') ? 'gate'
    : style.startsWith('donggua') ? 'donggua'
    : style.startsWith('xiyu') ? 'xiyu'
    : 'pika';
}
/** Fallback when only an fx colour is known (preview hits): hue -> family. */
function familyOfColor(hex: string): VfxFamily {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.s < 0.12) return 'spidey'; // web grey/white reads as spidey
  const deg = hsl.h * 360;
  if (deg >= 70 && deg < 170) return 'avo';
  if (deg >= 170 && deg < 265) return 'cinna';
  if (deg >= 265 && deg < 345) return 'cinna';
  if (deg >= 345 || deg < 18) return 'spidey';
  return 'pika';
}

/** Family whose bespoke effect is currently being built; near-white
 *  materials inside bespoke modules get tinted to this family's pale
 *  colour instead of glaring white. Set around spawnSkillCastVfx. */
let currentFamily: VfxFamily | null = null;

const _hsl = { h: 0, s: 0, l: 0 };
function boostColor(c: THREE.Color, lift: number): void {
  c.getHSL(_hsl);
  if (_hsl.s < 0.1 && _hsl.l > 0.82) {
    // Near-white: tint to the family pale (or warm grey) and pull down.
    const tint = new THREE.Color(currentFamily ? FAMILY_PALETTES[currentFamily].pale : '#d6d3d1');
    c.copy(tint).multiplyScalar(0.82);
    return;
  }
  if (_hsl.s > 0.04) {
    c.setHSL(_hsl.h, Math.min(1, _hsl.s * 1.12 + 0.04), Math.min(0.58, Math.max(0.3, _hsl.l)));
  }
  c.multiplyScalar(lift);
}
export function boostVfxObject(root: THREE.Object3D): void {
  const seen = new Set<THREE.Material>();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh && !(node as THREE.Line).isLine && !(node as THREE.Points).isPoints) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || seen.has(mat) || mat.userData.vfxBoosted) continue;
      seen.add(mat);
      mat.userData.vfxBoosted = true;
      const m = mat as THREE.MeshStandardMaterial & { uniforms?: Record<string, { value: unknown }> };
      const additive = mat.blending === THREE.AdditiveBlending;
      if (m.color) boostColor(m.color, additive ? 0.92 : 1.0);
      if (m.emissive) {
        boostColor(m.emissive, 0.95);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = Math.min(1.1, m.emissiveIntensity * 0.85);
      }
      // Additive stacking roughly halved: cap authored opacity instead of raising it.
      if (additive && mat.transparent && typeof m.opacity === 'number' && m.opacity > 0) {
        m.opacity = Math.min(m.opacity, 0.62);
        if (typeof mat.userData.baseOpacity === 'number') mat.userData.baseOpacity = m.opacity;
      }
      if (m.uniforms) {
        for (const key of ['uColor', 'uColorA', 'uColorB']) {
          const u = m.uniforms[key];
          if (u && u.value instanceof THREE.Color) boostColor(u.value, 0.95);
        }
      }
    }
  });
}

const PREWARM_STYLES: SkillVfxStyle[] = ['pika_orb', 'pika_dash', 'pika_ring', 'pika_spark_blink', 'pika_rebound_arc', 'pika_thunder_pillar', 'pika_tail_whip', 'pika_volt_upper', 'pika_comet_slam', 'pika_sky_judgment', 'pika_plasma_lance', 'pika_volt_tornado', 'pika_thunder_rain', 'pika_plasma_cross', 'pika_super_volt_ball', 'cinna_cloud', 'cinna_whirl', 'cinna_sweet', 'cinna_wing_glide', 'cinna_rainbow_bounce', 'cinna_cumulus_pillar', 'cinna_moon_swirl', 'cinna_feather_updraft', 'cinna_sugar_meteor', 'cinna_aurora_pillar', 'cinna_ribbon_cyclone', 'cinna_bubble_shield', 'cinna_heart_shower', 'cinna_gust_cross', 'cinna_cloud_crown', 'spidey_web_shot', 'spidey_web_swing', 'spidey_web_net', 'spidey_twin_stream', 'spidey_web_lasso', 'spidey_anchor_drop', 'spidey_web_shock', 'spidey_web_tornado', 'spidey_spider_sense', 'spidey_web_blades', 'spidey_grapple_upper', 'spidey_cocoon_dome', 'spidey_dart_volley', 'spidey_web_crater', 'spidey_spider_nova', 'avo_pit_toss', 'avo_spin_crash', 'avo_shell_counter', 'avo_earth_stomp', 'avo_orbit_pits', 'avo_vine_whip', 'avo_emerald_slam', 'avo_root_upper', 'avo_meteor_drop', 'avo_guac_vortex', 'avo_seed_shrapnel', 'avo_botanical_dome', 'avo_triple_cannon', 'avo_fissure_cross', 'avo_titan_burst', 'aooni_naidan_bounce', 'aooni_oni_dash', 'aooni_sly_laugh_guard', 'aooni_calf_kick', 'aooni_naidan_orbit', 'aooni_oni_claw', 'aooni_eerie_pounce', 'aooni_thunder_thrust', 'aooni_ceiling_drop', 'aooni_laugh_corridor', 'aooni_naidan_burst', 'aooni_oni_barrier', 'aooni_triple_naidan', 'aooni_ghost_cross', 'aooni_descent_ult', 'gate_coin_scatter', 'gate_gate_clamp', 'gate_money_shield', 'gate_gate_stomp', 'gate_coin_orbit', 'gate_bill_whip', 'gate_butt_flame', 'gate_jet_liftoff', 'gate_gate_meteor', 'gate_coin_tornado', 'gate_vault_burst', 'gate_gate_fortress', 'gate_coin_cannon', 'gate_double_gate_cross', 'gate_trump_nuke', 'donggua_momo_family', 'donggua_revolution67', 'donggua_joy_shield', 'donggua_garbage_truck', 'donggua_rainbow_orbit', 'donggua_mic_whip', 'donggua_bedwetting_flood', 'donggua_joy_bounce', 'donggua_donggua_drop', 'donggua_kids_tornado', 'donggua_fireworks67', 'donggua_momo_dome', 'donggua_joy_cannon', 'donggua_rainbow_cross', 'donggua_donggua_ult', 'xiyu_gatling', 'xiyu_skate_dash', 'xiyu_sonic_guard', 'xiyu_bass_slam', 'xiyu_graffiti_orbit', 'xiyu_bite_grenade', 'xiyu_bass_stomp', 'xiyu_spray_upper', 'xiyu_reaper_meteor', 'xiyu_bass_vortex', 'xiyu_graffiti_burst', 'xiyu_rock_dome', 'xiyu_triple_missile', 'xiyu_sonic_cross', 'xiyu_reaper_bass_ult'];

export class VFXManager {
  readonly group = new THREE.Group();
  private particles: Particle[] = [];
  private dipoleInstances: PikachuDipoleArcVfx[] = [];
  private staticHopVfx = new PikachuStaticHopVfxManager();
  private bespokeEffects: BespokeVfxEffect[] = [];
  private bespokeProjMgr = new PikachuBespokeProjectileManager();
  private boostTick = 0;
  /** Per-slot continuous-trail timers (run dust / launch smoke / damage smoke). */
  private trailTimers = [0, 0, 0, 0];
  private smokeTimers = [0, 0, 0, 0];
  private projTrailTimers = new Map<number, number>();

  constructor() {
    this.group.add(this.staticHopVfx.group);
    this.group.add(this.bespokeProjMgr.group);
  }

  private spawnBespoke(fx: BespokeVfxEffect): void {
    boostVfxObject(fx.group);
    if (this.prewarming) { this.prewarmGroup.add(fx.group); return; }
    this.group.add(fx.group);
    this.bespokeEffects.push(fx);
  }

  /** Prewarm (Batch 28): first cast of each bespoke style used to pay
   *  shader-compile + geometry-upload + allocation all in one frame —
   *  the occasional big hitch on phones. During title/char-select we
   *  build one effect per frame far below the stage, render it once at
   *  tiny scale, then hide and retain it (never disposed, so compiled
   *  programs stay cached). */
  readonly prewarmGroup = new THREE.Group();
  private prewarmQueue: SkillVfxStyle[] = [...PREWARM_STYLES];
  private prewarmRetained: THREE.Object3D[] = [];
  private prewarmLast: THREE.Object3D | null = null;
  private prewarming = false;
  get prewarmRemaining(): number { return this.prewarmQueue.length; }

  prewarmStep(): void {
    if (this.prewarmLast) { this.prewarmLast.visible = false; this.prewarmLast = null; }
    const style = this.prewarmQueue.shift();
    if (!style) return;
    this.prewarming = true;
    const before = new Set(this.prewarmGroup.children);
    try {
      this.spawnSkillCastVfx(style, 0, 0, 1, FAMILY_PALETTES[familyOfStyle(style)].main);
    } catch { /* prewarm must never break the game */ }
    this.prewarming = false;
    for (const child of this.prewarmGroup.children) {
      if (!before.has(child)) {
        child.position.y -= 400;
        child.scale.multiplyScalar(0.01);
        this.prewarmRetained.push(child);
        this.prewarmLast = child;
      }
    }
  }

  private sparkGeo = new THREE.OctahedronGeometry(0.22, 0);
  private shockPlaneGeo = new THREE.PlaneGeometry(2.6, 2.6);
  private dustGeo = new THREE.IcosahedronGeometry(0.32, 1);
  private shardGeo = new THREE.DodecahedronGeometry(0.26, 0);
  private beamGeo = new THREE.CylinderGeometry(0.95, 1.75, 22, 20, 1, true);
  private vortexConeGeo = new THREE.CylinderGeometry(2.2, 0.55, 5.2, 24, 1, true);
  private boltGeo = makeJaggedBoltGeometry(8.6, 0.78);
  private crossBarGeo = new THREE.BoxGeometry(5.6, 0.44, 0.24);
  private helixGeo = new THREE.TorusGeometry(0.75, 0.065, 8, 24);
  private shellGeo = new THREE.SphereGeometry(1.4, 24, 18);
  private webDiscGeo = new THREE.PlaneGeometry(4.2, 4.2);
  private webLineGeo = new THREE.CylinderGeometry(0.035, 0.035, 4.8, 6);
  private rainbowGeo = new THREE.TorusGeometry(1.9, 0.34, 8, 32, Math.PI);
  private vineGeo = makeVineTubeGeometry();
  private starGeo = makeStarGeometry();
  private crystalGeo = new THREE.ConeGeometry(0.42, 1.6, 5);
  private leafPetalGeo = new THREE.SphereGeometry(0.28, 8, 6);
  private cloudGeo = new THREE.IcosahedronGeometry(0.45, 2);
  private pitGeo = new THREE.SphereGeometry(0.72, 18, 14);
  private webProjGeo = new THREE.TorusGeometry(0.55, 0.08, 6, 18);
  private orbGeo = new THREE.SphereGeometry(1, 16, 12);
  private bladeGeo = new THREE.OctahedronGeometry(1, 0);
  private waveGeo = new THREE.BoxGeometry(1.2, 2.0, 0.58);
  private itemRingGeo = new THREE.TorusGeometry(0.68, 0.055, 8, 22);
  private streakGeo = new THREE.BoxGeometry(1.7, 0.1, 0.1);
  private slashGeo = makeSlashGeometry();
  private burstGeo = makeBurstGeometry();
  private teardropGeo = makeTeardropGeometry();
  private ribbonGeo = makeRibbonGeometry();
  private smokePlaneGeo = new THREE.PlaneGeometry(2.2, 2.2);

  private projMeshes = new Map<number, THREE.Object3D>();
  private itemMeshes = new Map<number, THREE.Group>();

  /**
   * Material pool (Batch 20): particles/projectiles used to allocate a new
   * material per spawn and dispose it on death — constant GC + GPU program
   * churn mid-match. Materials are now pooled by (kind,color,params) key
   * and reused with opacity/uniforms reset; visuals are identical.
   */
  private matPool = new Map<string, THREE.Material[]>();

  get particleCount(): number {
    return this.particles.length + this.bespokeEffects.length + this.projMeshes.size;
  }

  private acquireMat<T extends THREE.Material>(key: string, factory: () => T): T {
    const bucket = this.matPool.get(key);
    const mat = bucket?.pop() as T | undefined;
    if (mat) {
      const m = mat as THREE.Material & { opacity?: number; uniforms?: Record<string, { value: unknown }> };
      if (typeof m.opacity === 'number' && typeof mat.userData.baseOpacity === 'number') {
        m.opacity = mat.userData.baseOpacity;
      }
      if (m.uniforms?.uProgress) m.uniforms.uProgress.value = 0;
      if (m.uniforms?.uTime) m.uniforms.uTime.value = 0;
      return mat;
    }
    const fresh = factory();
    fresh.userData.poolKey = key;
    const f = fresh as THREE.Material & { opacity?: number };
    if (typeof f.opacity === 'number') fresh.userData.baseOpacity = f.opacity;
    return fresh;
  }

  private releaseMat(mat: THREE.Material): void {
    const key = mat.userData.poolKey as string | undefined;
    if (!key) {
      mat.dispose();
      return;
    }
    let bucket = this.matPool.get(key);
    if (!bucket) {
      bucket = [];
      this.matPool.set(key, bucket);
    }
    if (bucket.length >= 64) mat.dispose();
    else bucket.push(mat);
  }

  private releaseObjectMats(obj: THREE.Object3D): void {
    const seen = new Set<THREE.Material>();
    obj.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        const m = c.material as THREE.Material;
        if (!seen.has(m)) {
          seen.add(m);
          this.releaseMat(m);
        }
      }
    });
  }

  /** Hard cap so 4-player ultimate spam cannot unboundedly grow draw calls. */
  private static readonly MAX_PARTICLES = 480;

  private pushParticle(p: Particle): void {
    boostVfxObject(p.obj);
    if (this.particles.length >= VFXManager.MAX_PARTICLES) {
      // Drop oldest (usually faint dust) to make room for the new effect.
      const old = this.particles.shift()!;
      this.group.remove(old.obj);
      old.fadeMats?.forEach((e) => this.releaseMat(e.mat));
    }
    if (!p.fadeMats) {
      const mats: { mat: THREE.Material; fade: boolean }[] = [];
      const seen = new Set<THREE.Material>();
      p.obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const m = child.material as THREE.Material & { transparent?: boolean };
          if (seen.has(m)) return;
          seen.add(m);
          mats.push({ mat: m, fade: !!m.transparent });
        }
      });
      p.fadeMats = mats;
    }
    this.group.add(p.obj);
    this.particles.push(p);
  }

  private spawnBasic(
    kind: FxKind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    color: string,
    scale = 1,
    rotZ = 0,
    rotSpeedZ = 0,
    extra?: { gravity?: number; growTo?: number; rotX?: number; rotY?: number; rotSpeedY?: number; rotSpeedX?: number; delay?: number; scaleX?: number; scaleY?: number }
  ): void {
    const isSoft = kind === 'dust' || kind === 'cloud' || kind === 'shard' || kind === 'leaf_petal' || kind === 'pit_orbit';
    let obj: THREE.Object3D;

    if (kind === 'cloud') {
      const mat = this.acquireMat(`cloud:${color}`, () => new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.25,
        roughness: 0.85,
        metalness: 0.02,
        transparent: true,
        opacity: 0.9,
      }));
      obj = makeCloudClusterGroup(mat);
    } else if (kind === 'pit_orbit') {
      const mat = this.acquireMat('pit_orbit', () => new THREE.MeshStandardMaterial({
        color: '#6b3410',
        emissive: '#3d1c07',
        emissiveIntensity: 0.15,
        roughness: 0.18,
        metalness: 0.22,
      }));
      obj = new THREE.Mesh(this.pitGeo, mat);
    } else if (kind === 'shard') {
      const mat = this.acquireMat(`shard:${color}`, () => new THREE.MeshStandardMaterial({
        color,
        roughness: 0.65,
        metalness: 0.15,
      }));
      obj = new THREE.Mesh(this.shardGeo, mat);
    } else if (kind === 'crystal') {
      const mat = this.acquireMat(`crystal:${color}`, () => new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.35,
        transparent: true,
        opacity: 0.92,
      }));
      obj = new THREE.Mesh(this.crystalGeo, mat);
    } else if (kind === 'leaf_petal') {
      const mat = this.acquireMat(`leaf:${color}`, () => new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.18,
        roughness: 0.52,
        side: THREE.DoubleSide,
      }));
      const m = new THREE.Mesh(this.leafPetalGeo, mat);
      m.scale.set(1.4, 0.18, 0.65);
      obj = m;
    } else {
      const geo =
        kind === 'spark'
          ? this.sparkGeo
          : kind === 'ring'
            ? this.starGeo
            : kind === 'dust'
              ? this.dustGeo
              : kind === 'bolt'
                ? this.boltGeo
                : kind === 'cross'
                  ? this.crossBarGeo
                  : kind === 'helix'
                    ? this.helixGeo
                    : kind === 'web_line'
                      ? this.webLineGeo
                      : kind === 'vine'
                        ? this.vineGeo
                        : kind === 'star'
                          ? this.starGeo
                          : kind === 'streak'
                            ? this.streakGeo
                            : kind === 'slash'
                              ? this.slashGeo
                              : kind === 'burst' || kind === 'core'
                                ? this.burstGeo
                                : kind === 'ember'
                                  ? this.teardropGeo
                                  : kind === 'ribbon'
                                    ? this.ribbonGeo
                                    : this.beamGeo;

      const mat = this.acquireMat(`basic:${kind}:${color}`, () => new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: isSoft ? 0.55 : kind === 'slash' || kind === 'ribbon' ? 0.58 : 0.62,
        side: THREE.DoubleSide,
        blending: isSoft ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      }));
      obj = new THREE.Mesh(geo, mat);
    }

    obj.position.set(x, y, z);
    obj.rotation.set(extra?.rotX ?? 0, extra?.rotY ?? 0, rotZ);
    obj.scale.set(scale * (extra?.scaleX ?? 1), scale * (extra?.scaleY ?? 1), scale);
    if (extra?.delay) obj.visible = false;

    this.pushParticle({
      obj,
      vx,
      vy,
      vz,
      life,
      maxLife: life,
      kind,
      baseScale: scale,
      growTo: extra?.growTo,
      rotSpeedX: extra?.rotSpeedX,
      rotSpeedY: extra?.rotSpeedY,
      rotSpeedZ,
      gravity: extra?.gravity,
      delay: extra?.delay,
      scaleX: extra?.scaleX,
      scaleY: extra?.scaleY,
    });
  }

  /** Soft layered smoke puff (shader billboard). Grey-tinted, low alpha. */
  private spawnSmoke(x: number, y: number, z: number, vx: number, vy: number, life: number, color: string, scale = 1, delay = 0): void {
    const mat = this.acquireMat(`smoke:${color}`, () => createSmokeMaterial(color));
    mat.uniforms.uSeed.value = Math.random() * 10;
    const mesh = new THREE.Mesh(this.smokePlaneGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(scale);
    if (delay) mesh.visible = false;
    this.pushParticle({
      obj: mesh, vx, vy, vz: 0, life, maxLife: life, kind: 'smoke',
      baseScale: scale, growTo: scale * 1.9, shaderMat: mat, delay,
      rotSpeedZ: (Math.random() - 0.5) * 0.9,
    });
  }

  private spawnShockwave(x: number, y: number, z: number, color: string, scale = 1.6, life = 0.42, flatGround = false): void {
    // No generic shockwave rings (li): faint dust + shaped embers only.
    void z; void life;
    this.spawnSmoke(x, flatGround ? y + 0.18 : y, -0.12, 0, flatGround ? 0.5 : 0.9, 0.5, color, scale * 0.85, 0.14);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.spawnBasic('ember', x + Math.cos(a) * scale * 0.55, (flatGround ? y + 0.16 : y + Math.sin(a) * scale * 0.55), 0.3,
        Math.cos(a) * 3.2, flatGround ? 1.6 : Math.sin(a) * 3.2, 0, 0.38, color, 0.62, a - Math.PI / 2, 0, { gravity: flatGround ? 7 : 3, scaleY: 1.6 });
    }
  }

  private spawnBeam(x: number, y: number, z: number, colorA: string, colorB: string, scaleX = 1.0, scaleY = 1.0, life = 0.55): void {
    const mat = this.acquireMat(`beam:${colorA}:${colorB}`, () => createBeamColumnMaterial(colorA, colorB));
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(scaleX, scaleY, scaleX);
    this.pushParticle({
      obj: mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      life,
      maxLife: life,
      kind: 'beam',
      baseScale: scaleX,
      shaderMat: mat,
    });
  }

  private spawnVortex(x: number, y: number, z: number, colorA: string, colorB: string, scale = 1.0, life = 0.58): void {
    const mat = this.acquireMat(`vortex:${colorA}:${colorB}`, () => createVortexConeMaterial(colorA, colorB));
    const mesh = new THREE.Mesh(this.vortexConeGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    this.pushParticle({
      obj: mesh,
      vx: 0,
      vy: 0.9,
      vz: 0,
      life,
      maxLife: life,
      kind: 'vortex_cone',
      baseScale: scale,
      growTo: scale * 1.25,
      rotSpeedY: 9,
      shaderMat: mat,
    });
  }

  private spawnEnergyShell(x: number, y: number, z: number, colorA: string, colorB: string, scale = 1.2, life = 0.52, opacity = 0.9): void {
    // No generic energy-shell bubble/ring: burst of shaped embers + smoke.
    void z; void life; void opacity;
    this.spawnBasic('burst', x, y, 0.42, 0, 0, 0, 0.3, colorA, scale * 1.5, 0.3, -1.6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.spawnBasic('ember', x + Math.cos(a) * scale * 0.7, y + Math.sin(a) * scale * 0.7, 0.34,
        Math.cos(a) * 2.6, Math.sin(a) * 2.6 + 1.2, 0, 0.42, i % 2 ? colorB : colorA, 0.7, a - Math.PI / 2, 0, { gravity: 4, scaleY: 1.6 });
    }
    this.spawnSmoke(x, y - 0.3, -0.12, 0, 0.8, 0.6, colorA, scale * 1.1, 0.12);
  }

  private spawnWebDisc(x: number, y: number, z: number, color: string, scale = 1.0, life = 0.52, flatGround = false): void {
    const mat = this.acquireMat(`webdisc:${color}`, () => createWebDiscMaterial(color));
    const mesh = new THREE.Mesh(this.webDiscGeo, mat);
    mesh.position.set(x, y, z);
    if (flatGround) mesh.rotation.x = -Math.PI * 0.5;
    mesh.scale.setScalar(scale);
    this.pushParticle({
      obj: mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      life,
      maxLife: life,
      kind: 'web_disc',
      baseScale: scale,
      growTo: scale * 1.22,
      shaderMat: mat,
    });
  }

  private spawnRainbowArc(x: number, y: number, z: number, scale = 1.0, life = 0.65): void {
    const mat = this.acquireMat('rainbow', () => createRainbowArcMaterial());
    const mesh = new THREE.Mesh(this.rainbowGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    this.pushParticle({
      obj: mesh,
      vx: 0,
      vy: 0.4,
      vz: 0,
      life,
      maxLife: life,
      kind: 'rainbow_arc',
      baseScale: scale,
      growTo: scale * 1.18,
      shaderMat: mat,
    });
  }

  private spawnOrbitPit(cx: number, cy: number, radius: number, startAngle: number, life = 0.55): void {
    const mat = this.acquireMat('orbitpit', () => new THREE.MeshStandardMaterial({
      color: '#6b3410',
      emissive: '#3d1c07',
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.24,
    }));
    const m = new THREE.Mesh(this.pitGeo, mat);
    m.scale.setScalar(0.55);
    m.position.set(cx + Math.cos(startAngle) * radius, cy + Math.sin(startAngle) * radius * 0.45, 0.3);
    this.pushParticle({
      obj: m,
      vx: 0,
      vy: 0,
      vz: 0,
      life,
      maxLife: life,
      kind: 'pit_orbit',
      baseScale: 0.55,
      orbitCenter: { x: cx, y: cy },
      orbitRadius: radius,
      orbitAngle: startAngle,
      orbitSpeed: 10.5,
      rotSpeedY: 12,
      rotSpeedX: 9,
    });
  }

  /**
   * Public trigger used by both real matches and the isolated Encyclopedia 3D Skill Preview.
   * All 120 SkillVfxStyles have bespoke volumetric 3D & custom shader compositions!
   */
  spawnSkillCastVfx(
    style: SkillVfxStyle,
    x: number,
    y: number,
    facing: 1 | -1,
    color: string
  ): void {
    currentFamily = familyOfStyle(style);
    try {
    switch (style) {
      // ════════════════════════════════════════════════════════════════════
      // 1. 皮卡丘 PIKACHU (15) — 電弧、雷電、電漿光束、高壓能量場
      // ════════════════════════════════════════════════════════════════════
      case 'pika_orb':
        // ★ Benchmark Skill 1: 100% bespoke standalone Static Hop VFX module (ZERO shared primitives!)
        if (!this.prewarming) this.staticHopVfx.spawnCast(x, y - 1.0, facing);
        break;
      case 'pika_dash':
        this.spawnBespoke(new PikachuZigzagBlinkVfx(x, y, facing));
        break;
      case 'pika_ring':
        this.spawnBespoke(new PikachuRepelBurstVfx(x, y));
        break;
      case 'pika_spark_blink':
        this.spawnBespoke(new PikachuChargeMergeVfx(x, y, facing));
        break;
      case 'pika_rebound_arc':
        this.spawnBespoke(new PikachuCapacitorPadVfx(x, y, facing));
        break;
      case 'pika_thunder_pillar': {
        // ★ Gold-Standard Benchmark: 100% bespoke multi-stage 3D module (ZERO shared primitives!)
        const dipole = new PikachuDipoleArcVfx(x, y, facing);
        if (this.prewarming) { this.prewarmGroup.add(dipole.group); }
        else { boostVfxObject(dipole.group); this.group.add(dipole.group); this.dipoleInstances.push(dipole); }
        break;
      }
      case 'pika_tail_whip':
        this.spawnBespoke(new PikachuIronWhipVfx(x, y, facing));
        break;
      case 'pika_volt_upper':
        this.spawnBespoke(new PikachuLorentzRailVfx(x, y, facing));
        break;
      case 'pika_comet_slam':
        this.spawnBespoke(new PikachuBallLightningVfx(x, y, facing));
        break;
      case 'pika_sky_judgment':
        this.spawnBespoke(new PikachuFaradayCageVfx(x, y, facing));
        break;
      case 'pika_plasma_lance':
        this.spawnBespoke(new PikachuRailgunVfx(x, y, facing));
        break;
      case 'pika_volt_tornado':
        this.spawnBespoke(new PikachuAuroraCurtainVfx(x, y));
        break;
      case 'pika_thunder_rain':
        this.spawnBespoke(new PikachuStormCloudVfx(x, y, facing));
        break;
      case 'pika_plasma_cross':
        this.spawnBespoke(new PikachuOscilloscopeVfx(x, y, facing));
        break;
      case 'pika_super_volt_ball':
        this.spawnBespoke(new PikachuEmpBlackoutVfx(x, y));
        break;

      // ════════════════════════════════════════════════════════════════════
      // 2. 大耳狗 CINNAMOROLL (15) — 專屬模組 cinnamorollVfx.ts（戰鬥/圖鑑共用）
      // ════════════════════════════════════════════════════════════════════
      case 'cinna_cloud':
      case 'cinna_whirl':
      case 'cinna_sweet':
      case 'cinna_wing_glide':
      case 'cinna_rainbow_bounce':
      case 'cinna_cumulus_pillar':
      case 'cinna_moon_swirl':
      case 'cinna_feather_updraft':
      case 'cinna_sugar_meteor':
      case 'cinna_aurora_pillar':
      case 'cinna_ribbon_cyclone':
      case 'cinna_bubble_shield':
      case 'cinna_heart_shower':
      case 'cinna_gust_cross':
      case 'cinna_cloud_crown':
        { const fx = createCinnamorollVfx(style, x, y, facing); if (fx) this.spawnBespoke(fx); }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 3. 蜘蛛人 SPIDER-MAN (15) — 專屬模組 spidermanVfx.ts（戰鬥/圖鑑共用）
      // ════════════════════════════════════════════════════════════════════
      case 'spidey_web_shot':
      case 'spidey_web_swing':
      case 'spidey_web_net':
      case 'spidey_twin_stream':
      case 'spidey_web_lasso':
      case 'spidey_anchor_drop':
      case 'spidey_web_shock':
      case 'spidey_web_tornado':
      case 'spidey_spider_sense':
      case 'spidey_web_blades':
      case 'spidey_grapple_upper':
      case 'spidey_cocoon_dome':
      case 'spidey_dart_volley':
      case 'spidey_web_crater':
      case 'spidey_spider_nova':
        { const fx = createSpidermanVfx(style, x, y, facing); if (fx) this.spawnBespoke(fx); }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 4. 酪梨 AVOCADO (15) — 專屬模組 avocadoVfx.ts（戰鬥/圖鑑共用）
      // ════════════════════════════════════════════════════════════════════
      case 'avo_pit_toss':
      case 'avo_spin_crash':
      case 'avo_shell_counter':
      case 'avo_earth_stomp':
      case 'avo_orbit_pits':
      case 'avo_vine_whip':
      case 'avo_emerald_slam':
      case 'avo_root_upper':
      case 'avo_meteor_drop':
      case 'avo_guac_vortex':
      case 'avo_seed_shrapnel':
      case 'avo_botanical_dome':
      case 'avo_triple_cannon':
      case 'avo_fissure_cross':
      case 'avo_titan_burst':
        { const fx = createAvocadoVfx(style, x, y, facing); if (fx) this.spawnBespoke(fx); }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 青鬼 AOONI (15) — 218FS 專屬模組 aooniVfx.ts（戰鬥/圖鑑共用）
      // ════════════════════════════════════════════════════════════════════
      case 'aooni_naidan_bounce':
      case 'aooni_oni_dash':
      case 'aooni_sly_laugh_guard':
      case 'aooni_calf_kick':
      case 'aooni_naidan_orbit':
      case 'aooni_oni_claw':
      case 'aooni_eerie_pounce':
      case 'aooni_thunder_thrust':
      case 'aooni_ceiling_drop':
      case 'aooni_laugh_corridor':
      case 'aooni_naidan_burst':
      case 'aooni_oni_barrier':
      case 'aooni_triple_naidan':
      case 'aooni_ghost_cross':
      case 'aooni_descent_ult':
        { const fx = createAooniVfx(style, x, y, facing); if (fx) this.spawnBespoke(fx); }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 大鋼門 STEEL GATE (15) — 218FS 專屬模組 steelgateVfx.ts（戰鬥/圖鑑共用）
      // ════════════════════════════════════════════════════════════════════
      case 'gate_coin_scatter':
      case 'gate_gate_clamp':
      case 'gate_money_shield':
      case 'gate_gate_stomp':
      case 'gate_coin_orbit':
      case 'gate_bill_whip':
      case 'gate_butt_flame':
      case 'gate_jet_liftoff':
      case 'gate_gate_meteor':
      case 'gate_coin_tornado':
      case 'gate_vault_burst':
      case 'gate_gate_fortress':
      case 'gate_coin_cannon':
      case 'gate_double_gate_cross':
      case 'gate_trump_nuke':
        { const fx = createSteelgateVfx(style, x, y, facing); if (fx) this.spawnBespoke(fx); }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 冬瓜哥哥 DONGGUA (15) — 218FS 專屬模組 dongguaVfx.ts（戰鬥/圖鑑共用）
      // ════════════════════════════════════════════════════════════════════
      case 'donggua_momo_family':
      case 'donggua_revolution67':
      case 'donggua_joy_shield':
      case 'donggua_garbage_truck':
      case 'donggua_rainbow_orbit':
      case 'donggua_mic_whip':
      case 'donggua_bedwetting_flood':
      case 'donggua_joy_bounce':
      case 'donggua_donggua_drop':
      case 'donggua_kids_tornado':
      case 'donggua_fireworks67':
      case 'donggua_momo_dome':
      case 'donggua_joy_cannon':
      case 'donggua_rainbow_cross':
      case 'donggua_donggua_ult':
        { const fx = createDongguaVfx(style, x, y, facing); if (fx) this.spawnBespoke(fx); }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 溪魚許 XI YU XU (15) — 218FS 專屬模組 xiyuxuVfx.ts（戰鬥/圖鑑共用）
      // ════════════════════════════════════════════════════════════════════
      case 'xiyu_gatling':
      case 'xiyu_skate_dash':
      case 'xiyu_sonic_guard':
      case 'xiyu_bass_slam':
      case 'xiyu_graffiti_orbit':
      case 'xiyu_bite_grenade':
      case 'xiyu_bass_stomp':
      case 'xiyu_spray_upper':
      case 'xiyu_reaper_meteor':
      case 'xiyu_bass_vortex':
      case 'xiyu_graffiti_burst':
      case 'xiyu_rock_dome':
      case 'xiyu_triple_missile':
      case 'xiyu_sonic_cross':
      case 'xiyu_reaper_bass_ult':
        { const fx = createXiyuxuVfx(style, x, y, facing); if (fx) this.spawnBespoke(fx); }
        break;
      default:
        this.spawnShockwave(x, y + 1.0, 0.38, color, 1.3, 0.3);
        break;
    }
    } finally {
      currentFamily = null;
    }
  }

  /**
   * Signature motif shapes per character (batch 33): the difference li
   * asked for. Pika = jagged bolt shards, cinna = cloud/star/bubble,
   * spidey = web disc + radial strands, avo = spinning leaves + seed.
   * Used by cast layer, hits, KO and daily motion so identity reads
   * everywhere, not just in the 60 bespoke modules.
   */
  private spawnMotif(family: VfxFamily, x: number, y: number, dirX: number, dirY: number, scale = 1, delay = 0, count = 3): void {
    const pal = FAMILY_PALETTES[family];
    const ang = Math.atan2(dirY, dirX);
    if (family === 'pika') {
      for (let i = 0; i < count; i++) {
        const a = ang + (i - (count - 1) / 2) * 0.55;
        this.spawnBasic('bolt', x + Math.cos(a) * 0.5 * scale, y + Math.sin(a) * 0.5 * scale, 0.4,
          Math.cos(a) * 5.5, Math.sin(a) * 5.5, 0, 0.26, i % 2 ? pal.secondary : pal.main,
          0.16 * scale, a - Math.PI / 2, (i % 2 ? -1 : 1) * 2.2, { delay: delay + i * 0.03 });
      }
    } else if (family === 'cinna') {
      this.spawnBasic('cloud', x, y, 0.3, dirX * 1.6, 1.5, 0, 0.55, pal.secondary, 0.62 * scale, 0, 0.5, { delay });
      for (let i = 0; i < count; i++) {
        const a = ang + (i - (count - 1) / 2) * 0.8;
        this.spawnBasic(i % 2 ? 'ring' : 'star', x + Math.cos(a) * 0.7 * scale, y + Math.sin(a) * 0.7 * scale, 0.38,
          Math.cos(a) * 3.4, Math.sin(a) * 3.4 + 1.3, 0, 0.5, i % 2 ? pal.secondary : pal.main,
          0.55 * scale, 0, 5, { delay: delay + i * 0.05 });
      }
    } else if (family === 'spidey') {
      this.spawnWebDisc(x, y, 0.34, '#93c5fd', 0.62 * scale, 0.42);
      for (let i = 0; i < count + 2; i++) {
        const a = ang + (i - (count + 1) / 2) * 0.5;
        this.spawnBasic('web_line', x + Math.cos(a) * 1.1 * scale, y + Math.sin(a) * 1.1 * scale, 0.36,
          Math.cos(a) * 6.5, Math.sin(a) * 6.5, 0, 0.3, i % 2 ? pal.main : pal.secondary,
          0.42 * scale, a - Math.PI / 2, 0, { delay: delay + i * 0.022, scaleY: 0.55 });
      }
    } else if (family === 'aooni') {
      // 青鬼：爪痕撕裂月牙，緩慢停留，不噴蛋不噴環
      for (let i = 0; i < Math.min(count, 3); i++) {
        const off = (i - 1) * 0.34 * scale;
        this.spawnBasic('slash', x + Math.cos(ang) * 0.45 * scale - Math.sin(ang) * off,
          y + Math.sin(ang) * 0.45 * scale + Math.cos(ang) * off, 0.4,
          Math.cos(ang) * 1.3, Math.sin(ang) * 1.3, 0, 0.55,
          i === 1 ? '#ccfbf1' : pal.main, 1.15 * scale, ang, 0,
          { delay: delay + i * 0.045, scaleY: 0.8 });
      }
    } else if (family === 'gate') {
      // 金幣：金圓環翻滾 + 鋼灰火花
      for (let i = 0; i < count + 1; i++) {
        const a = ang + (i - count / 2) * 0.6;
        this.spawnBasic('ring', x + Math.cos(a) * 0.6 * scale, y + Math.sin(a) * 0.6 * scale, 0.38,
          Math.cos(a) * 6, Math.sin(a) * 6 + 2.4, 0, 0.52, i % 3 === 2 ? pal.secondary : pal.main, 0.62 * scale, 0, 12,
          { delay: delay + i * 0.035, gravity: 11, rotSpeedY: 14 });
      }
    } else if (family === 'donggua') {
      // 兒童台：彩虹星星 + 粉黃泡泡
      const rainbow = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#ec4899'];
      for (let i = 0; i < count + 2; i++) {
        const a = ang + (i - (count + 1) / 2) * 0.62;
        this.spawnBasic(i % 2 ? 'star' : 'ring', x + Math.cos(a) * 0.65 * scale, y + Math.sin(a) * 0.65 * scale, 0.38,
          Math.cos(a) * 4.6, Math.sin(a) * 4.6 + 2, 0, 0.55, rainbow[i % rainbow.length], 0.6 * scale, 0, 7,
          { delay: delay + i * 0.04, gravity: 5 });
      }
    } else if (family === 'xiyu') {
      // 塗鴉音波：霓虹音符星 + 噴漆線
      for (let i = 0; i < count + 1; i++) {
        const a = ang + (i - count / 2) * 0.58;
        this.spawnBasic('star', x + Math.cos(a) * 0.6 * scale, y + Math.sin(a) * 0.6 * scale, 0.38,
          Math.cos(a) * 6.4, Math.sin(a) * 6.4 + 1.2, 0, 0.45, i % 2 ? pal.secondary : pal.main, 0.58 * scale, a, 9,
          { delay: delay + i * 0.03 });
        this.spawnBasic('streak', x + Math.cos(a) * 0.9 * scale, y + Math.sin(a) * 0.9 * scale, 0.34,
          Math.cos(a) * 8, Math.sin(a) * 8, 0, 0.3, i % 2 ? '#ec4899' : pal.pale, 0.7 * scale, a, 0,
          { delay: delay + i * 0.03 });
      }
    } else {
      for (let i = 0; i < count + 1; i++) {
        const a = ang + (i - count / 2) * 0.62;
        this.spawnBasic('leaf_petal', x + Math.cos(a) * 0.55 * scale, y + Math.sin(a) * 0.55 * scale, 0.36,
          Math.cos(a) * 5.2, Math.sin(a) * 5.2 + 1.6, 0, 0.55, i % 3 === 2 ? pal.deep : i % 2 ? pal.secondary : pal.main,
          0.95 * scale, a, (i % 2 ? -1 : 1) * 11, { delay: delay + i * 0.035, gravity: 6, rotSpeedX: 7 });
      }
      this.spawnBasic('pit_orbit', x, y, 0.34, dirX * 3.6, dirY * 3.6 + 2.2, 0, 0.45, pal.deep, 0.34 * scale, 0, 9, { delay, gravity: 12 });
    }
  }

  /**
   * Cast layer by skill archetype x character language (batch 33).
   * Archetype gives the shape (pillar/vortex/nova/rain/cross/slash/
   * guard/slam); the family palette + motif gives the identity. No
   * shared white core: the brightest point is a small family-pale tint.
   */
  private spawnCastLayer(style: SkillVfxStyle, x: number, y: number, facing: 1 | -1, color: string): void {
    const family = familyOfStyle(style);
    const pal = FAMILY_PALETTES[family];
    const main = color;
    const secondary = pal.secondary;
    const cy = y + 0.9;
    const dir = facing;
    const has = (...words: string[]) => words.some((w) => style.includes(w));
    const emberCol = (i: number) => (i % 3 === 2 ? pal.deep : i % 2 ? secondary : main);

    if (has('pillar', 'judgment', 'crown', 'aurora')) {
      this.spawnShockwave(x, y + 0.08, 0, main, 1.7, 0.4, true);
      this.spawnBasic('burst', x, cy, 0.42, 0, 0, 0, 0.2, pal.pale, 0.55, 0, 2.2);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        this.spawnBasic('ember', x + Math.cos(a) * 1.15, y + 0.25, 0.3, Math.cos(a) * 1.6, 6.5 + Math.random() * 3, 0, 0.5, emberCol(i), 0.85, 0, 0, { delay: 0.05 + i * 0.02, scaleY: 1.7 });
      }
      this.spawnMotif(family, x, cy + 0.6, 0, 1, 1.05, 0.06, 3);
      this.spawnSmoke(x, y + 0.35, -0.12, 0, 1.1, 0.65, pal.smoke, 1.5, 0.1);
    } else if (has('tornado', 'vortex', 'cyclone', 'whirl', 'swirl')) {
      for (let i = 0; i < 3; i++) {
        this.spawnBasic('slash', x, y + 0.45 + i * 0.85, 0.35, 0, 0.7, 0, 0.42, i === 1 ? secondary : main, 1.5 - i * 0.22, dir > 0 ? 0.25 : Math.PI - 0.25, dir * (5.5 - i), { delay: i * 0.06, scaleY: 0.62 });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.spawnBasic('ember', x + Math.cos(a) * 1.3, y + 0.3 + Math.random() * 1.6, 0.28, -Math.sin(a) * 4.5 * dir, 2.6, 0, 0.45, emberCol(i), 0.7, a, 6, { delay: i * 0.025 });
      }
      this.spawnMotif(family, x, cy, dir, 0.4, 0.95, 0.08, 3);
      this.spawnShockwave(x, y + 0.08, 0, secondary, 1.45, 0.38, true);
    } else if (has('nova', 'burst', 'emp', 'blackout', 'dome', 'cage')) {
      this.spawnBasic('core', x, cy, 0.46, 0, 0, 0, 0.18, pal.pale, 0.62, 0, 1.6);
      this.spawnBasic('burst', x, cy, 0.44, 0, 0, 0, 0.34, main, 2.3, 0.4, -1.4, { delay: 0.03 });
      this.spawnEnergyShell(x, cy, 0.1, main, secondary, 1.15, 0.5, 0.5);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
        this.spawnBasic('ember', x, cy, 0.32, Math.cos(a) * (7 + Math.random() * 5), Math.sin(a) * (7 + Math.random() * 5), 0, 0.5, emberCol(i), 0.9, a - Math.PI / 2, 0, { delay: 0.04, gravity: 9, scaleY: 1.8 });
      }
      this.spawnMotif(family, x, cy, dir, 0.2, 1.25, 0.07, 4);
      this.spawnSmoke(x, cy - 0.5, -0.14, 0, 0.8, 0.8, pal.smoke, 2.1, 0.16);
    } else if (has('rain', 'shower', 'volley', 'shrapnel', 'cannon', 'meteor', 'comet')) {
      // Falling barrage in family shapes: bolts / stars / web strands / leaves.
      for (let i = 0; i < 9; i++) {
        const ox = (Math.random() - 0.5) * 5.4 + dir * 1.2;
        const px = x + ox, py = y + 4.6 + Math.random() * 1.6;
        const vx = dir * 2.2, vy = -11 - Math.random() * 4, dl = i * 0.045;
        if (family === 'pika') this.spawnBasic('bolt', px, py, 0.3, vx, vy, 0, 0.42, emberCol(i), 0.17, Math.PI + dir * 0.18, 0, { delay: dl });
        else if (family === 'cinna') this.spawnBasic(i % 2 ? 'ring' : 'star', px, py, 0.3, vx, vy * 0.72, 0, 0.55, emberCol(i), 0.7, 0, 6, { delay: dl });
        else if (family === 'spidey') this.spawnBasic('web_line', px, py, 0.3, vx, vy, 0, 0.42, emberCol(i), 0.45, Math.PI + dir * 0.18, 0, { delay: dl, scaleY: 0.6 });
        else if (family === 'aooni') this.spawnBasic('dust', px, py, 0.3, vx, vy * 0.82, 0, 0.55, '#f7d038', 0.9, Math.PI, 8, { delay: dl, scaleY: 1.25 });
        else if (family === 'gate') this.spawnBasic('ring', px, py, 0.3, vx, vy * 0.9, 0, 0.5, emberCol(i), 0.66, 0, 12, { delay: dl, rotSpeedY: 14 });
        else if (family === 'donggua') this.spawnBasic('star', px, py, 0.3, vx, vy * 0.72, 0, 0.58, emberCol(i), 0.72, 0, 7, { delay: dl });
        else if (family === 'xiyu') this.spawnBasic('streak', px, py, 0.3, vx * 1.6, vy, 0, 0.42, emberCol(i), 0.8, Math.PI + dir * 0.18, 0, { delay: dl });
        else this.spawnBasic('leaf_petal', px, py, 0.3, vx, vy * 0.8, 0, 0.55, emberCol(i), 1.05, Math.PI, 10, { delay: dl, rotSpeedX: 8 });
      }
      this.spawnShockwave(x + dir * 1.2, y + 0.08, 0, main, 1.9, 0.42, true);
      this.spawnSmoke(x + dir * 1.2, y + 0.3, -0.12, 0, 0.9, 0.7, pal.smoke, 1.7, 0.3);
    } else if (has('cross')) {
      this.spawnBasic('slash', x + dir * 0.9, cy, 0.42, dir * 3.2, 0, 0, 0.3, main, 2.15, dir > 0 ? 0.72 : Math.PI - 0.72, dir * -2.4, { scaleY: 0.85 });
      this.spawnBasic('slash', x + dir * 0.9, cy, 0.44, dir * 3.2, 0, 0, 0.3, secondary, 2.15, dir > 0 ? -0.72 : Math.PI + 0.72, dir * 2.4, { delay: 0.045, scaleY: 0.85 });
      this.spawnMotif(family, x + dir * 1.15, cy, dir, 0, 0.95, 0.05, 3);
    } else if (has('dash', 'glide', 'swing', 'blink', 'whip', 'blades', 'lasso', 'grapple', 'upper', 'lance', 'rail', 'shot', 'stream', 'toss', 'sense')) {
      this.spawnBasic('slash', x + dir * 1.05, cy, 0.42, dir * 4.6, 0.4, 0, 0.3, main, 2.0, dir > 0 ? 0.12 : Math.PI - 0.12, dir * -3.2, { scaleY: 0.9 });
      this.spawnBasic('ribbon', x + dir * 0.35, cy - 0.15, 0.36, dir * 5.5, 0, 0, 0.34, secondary, 1.65, dir > 0 ? 0 : Math.PI, 0, { delay: 0.03, scaleY: 1.5 });
      this.spawnMotif(family, x + dir * 1.9, cy + 0.35, dir, 0.25, 0.9, 0.07, 3);
      for (let i = 0; i < 4; i++) {
        this.spawnBasic('ember', x + dir * (0.4 + i * 0.45), cy + (Math.random() - 0.5) * 1.1, 0.3, dir * 3.4, (Math.random() - 0.5) * 2.4, 0, 0.4, emberCol(i), 0.62, dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0, { delay: 0.05 + i * 0.03, scaleY: 1.6 });
      }
    } else if (has('shield', 'counter', 'bubble', 'cocoon', 'net', 'orbit', 'sweet', 'cloud')) {
      this.spawnEnergyShell(x, cy, 0.08, main, secondary, 0.95, 0.55, 0.45);
      this.spawnShockwave(x, cy, 0.4, secondary, 1.15, 0.4);
      this.spawnMotif(family, x, cy, 0, 1, 1.0, 0.04, 4);
    } else {
      // Slam / stomp / crater / fissure / ring / bounce: ground impact.
      this.spawnShockwave(x + dir * 0.6, y + 0.08, 0, main, 1.95, 0.42, true);
      this.spawnShockwave(x + dir * 0.6, y + 0.1, 0.06, secondary, 1.15, 0.3, true);
      this.spawnBasic('burst', x + dir * 0.6, y + 0.55, 0.42, 0, 0, 0, 0.2, pal.pale, 0.6, 0, 2.4);
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        this.spawnBasic('ember', x + dir * 0.6 + side * Math.random() * 0.7, y + 0.2, 0.3, side * (2.6 + Math.random() * 4.2), 5.2 + Math.random() * 3.6, 0, 0.5, emberCol(i), 0.8, side * 0.6, 0, { delay: 0.03 + i * 0.018, gravity: 15, scaleY: 1.7 });
      }
      this.spawnMotif(family, x + dir * 0.6, y + 0.7, dir, 0.7, 1.05, 0.06, 3);
      this.spawnSmoke(x + dir * 0.6 - 0.9, y + 0.32, -0.12, -1.7, 0.8, 0.7, pal.smoke, 1.45, 0.08);
      this.spawnSmoke(x + dir * 0.6 + 0.9, y + 0.32, -0.12, 1.7, 0.8, 0.7, pal.smoke, 1.45, 0.08);
    }
  }

  /**
   * Hit burst (batch 32 redo): layered core flash -> directional slash ->
   * shaped embers -> soft smoke, main/secondary/white palette. Heavy hits
   * add a thin ring; light hits stay a clean pop. No cross boxes, no
   * double shockwaves, far fewer particles than batch 31.
   */
  private spawnHitBurst(x: number, y: number, dirX: number, dirY: number, color: string, impact: 'light' | 'medium' | 'heavy' | 'super', blocked: boolean, family: VfxFamily = familyOfColor(color)): void {
    const pal = FAMILY_PALETTES[family];
    const ang = Math.atan2(dirY, dirX);
    const tier = { light: 0, medium: 1, heavy: 2, super: 3 }[impact];
    if (blocked) {
      this.spawnShockwave(x, y, 0.44, '#38bdf8', 1.05, 0.26);
      this.spawnBasic('burst', x, y, 0.46, 0, 0, 0, 0.16, '#7dd3fc', 0.55, 0, 3);
      for (let i = 0; i < 4; i++) {
        const a = ang + (Math.random() - 0.5) * 1.7;
        this.spawnBasic('ember', x, y, 0.36, Math.cos(a) * 6.5, Math.sin(a) * 6.5, 0, 0.32, '#7dd3fc', 0.66, a - Math.PI / 2, 0, { gravity: 10, scaleY: 1.7 });
      }
      return;
    }
    if (family === 'aooni') {
      // 青鬼命中：撕裂爪痕停留 + 黏液垂滴，不噴火花
      const claws = 2 + tier;
      for (let i = 0; i < claws; i++) {
        const off = (i - (claws - 1) / 2) * 0.36;
        this.spawnBasic('slash', x - Math.sin(ang) * off, y + Math.cos(ang) * off, 0.45,
          dirX * 1.6, dirY * 1.6, 0, 0.5 + tier * 0.07,
          i % 2 ? '#ccfbf1' : pal.main, 1.25 + tier * 0.42, ang, 0,
          { delay: i * 0.04, scaleY: 0.78 });
      }
      this.spawnBasic('slash', x, y, 0.43, dirX * 1.1, dirY * 1.1, 0, 0.55 + tier * 0.07,
        '#0a1f1c', 1.05 + tier * 0.38, ang, 0, { delay: 0.02, scaleY: 0.5 });
      for (let i = 0; i < 2 + tier; i++) {
        this.spawnBasic('dust', x + (i - 1) * 0.3, y - 0.25, 0.38,
          dirX * 0.8, -1.6 - i * 0.4, 0, 0.6, '#f7d038', 0.5 + tier * 0.1, 0, 0,
          { delay: 0.06 + i * 0.05, gravity: 7, scaleY: 1.7 });
      }
      return;
    }
    // 1) Tiny family-pale hit point (was a big white core: light pollution).
    this.spawnBasic('core', x, y, 0.48, 0, 0, 0, 0.13 + tier * 0.015, pal.pale, 0.34 + tier * 0.13, ang, 2.6);
    // 2) Coloured starburst behind the core.
    this.spawnBasic('burst', x, y, 0.45, 0, 0, 0, 0.24 + tier * 0.04, color, 1.25 + tier * 0.55, ang + 0.39, -1.8, { delay: 0.016 });
    // 3) Directional slash crescent along the launch vector (medium+).
    if (tier >= 1) {
      this.spawnBasic('slash', x + dirX * 0.55, y + dirY * 0.55, 0.43, dirX * 5.2, dirY * 5.2, 0, 0.28, color, 1.35 + tier * 0.4, ang, tier >= 2 ? -2.2 : -3.4, { delay: 0.02, scaleY: 0.8 });
    }
    // 4) Shaped embers in a launch cone + a few radial.
    const embers = [7, 10, 13, 17][tier];
    const speed = [8.5, 11, 14, 17.5][tier];
    for (let i = 0; i < embers; i++) {
      const cone = i % 3 !== 2;
      const a = cone ? ang + (Math.random() - 0.5) * 1.35 : Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.spawnBasic('ember', x, y, 0.36, Math.cos(a) * spd + dirX * 2.4, Math.sin(a) * spd + dirY * 2.4, (Math.random() - 0.5) * 3, 0.34 + Math.random() * 0.22, i % 4 === 0 ? pal.deep : i % 4 === 2 ? pal.secondary : color, 0.72 + tier * 0.14, a - Math.PI / 2, 0, { delay: 0.025 + Math.random() * 0.03, gravity: 11, scaleY: 1.9 });
    }
    // 5) Ribbon streaks: few, thin, fast.
    const ribbons = [2, 3, 4, 5][tier];
    for (let i = 0; i < ribbons; i++) {
      const a = ang + (Math.random() - 0.5) * 0.75;
      this.spawnBasic('ribbon', x, y, 0.4, Math.cos(a) * speed * 1.05, Math.sin(a) * speed * 1.05, 0, 0.2, i === 0 ? pal.secondary : color, 1.15 + tier * 0.3, a, 0, { delay: 0.01, scaleY: 0.85 });
    }
    // 6) Smoke + ring punctuation on heavy/super; ground ring if low.
    if (tier >= 2) {
      this.spawnShockwave(x, y, 0.42, color, tier === 3 ? 2.35 : 1.7, 0.36);
      this.spawnSmoke(x - dirX * 0.4, y - dirY * 0.4, -0.1, -dirX * 1.4, 1.15, 0.62, pal.smoke, 1.35 + tier * 0.3, 0.09);
      this.spawnSmoke(x + dirX * 0.7, y + dirY * 0.7, -0.12, dirX * 1.8, 0.8, 0.55, pal.smoke, 1.1 + tier * 0.25, 0.13);
    }
    if (y < 1.35 && tier >= 1) {
      this.spawnShockwave(x, 0.09, 0, color, 1.35 + tier * 0.35, 0.34, true);
    }
    // 7) Attacker signature shapes: whose hit this was, at a glance.
    if (tier >= 1) this.spawnMotif(family, x + dirX * 0.7, y + dirY * 0.7, dirX, dirY, 0.75 + tier * 0.22, 0.03, tier >= 2 ? 4 : 3);
  }

  handleEvents(events: SimEvent[], fighters: FighterSnapshot[] = []): void {
    const familyAt = (x: number, y: number): VfxFamily => {
      let best: FighterSnapshot | null = null; let bd = 1e9;
      for (const f of fighters) {
        if (!f.active) continue;
        const d = (f.x - x) ** 2 + (f.y + 0.9 - y) ** 2;
        if (d < bd) { bd = d; best = f; }
      }
      return best ? familyOfCharacter(best.characterId) : 'pika';
    };
    const familyOfSlot = (slot: number | null): VfxFamily | null => {
      const f = slot === null ? undefined : fighters.find((q) => q.slot === slot);
      return f ? familyOfCharacter(f.characterId) : null;
    };
    for (const ev of events) {
      if (ev.type === 'skill_cast') {
        this.spawnSkillCastVfx(ev.vfxStyle, ev.x, ev.y, ev.facing, ev.color);
        // 青鬼：專屬特效語言已完整，不再疊通用噴粒子層（li：都是噴一些東西）
        if (!ev.vfxStyle.startsWith('aooni_')) this.spawnCastLayer(ev.vfxStyle, ev.x, ev.y, ev.facing, ev.color);
      } else if (ev.type === 'hit') {
        const attacker = fighters.find((q) => q.slot === ev.victimSlot)?.lastAttackerSlot ?? null;
        this.spawnHitBurst(ev.x, ev.y, ev.dirX, ev.dirY, ev.color, ev.impact, ev.blocked, familyOfSlot(attacker) ?? familyOfColor(ev.color));
      } else if (ev.type === 'explosion') {
        this.spawnBasic('core', ev.x, ev.y, 0.48, 0, 0, 0, 0.18, '#fdba74', 0.8, 0, 2);
        this.spawnBasic('burst', ev.x, ev.y, 0.45, 0, 0, 0, 0.36, '#f97316', 2.7, 0.4, -1.5, { delay: 0.02 });
        this.spawnEnergyShell(ev.x, ev.y, 0.12, '#f97316', '#fde047', 1.5, 0.5, 0.5);
        this.spawnShockwave(ev.x, ev.y, 0.42, '#facc15', 2.3, 0.42);
        for (let i = 0; i < 13; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 7 + Math.random() * 12;
          this.spawnBasic('ember', ev.x, ev.y, 0.34, Math.cos(a) * spd, Math.sin(a) * spd, 0, 0.52, i % 3 === 0 ? '#991b1b' : i % 2 ? '#ff5722' : '#f59e0b', 0.95, a - Math.PI / 2, 0, { delay: 0.04, gravity: 13, scaleY: 1.9 });
        }
        this.spawnSmoke(ev.x, ev.y + 0.5, -0.14, 0, 1.7, 0.9, '#a8a29e', 2.4, 0.14);
        this.spawnSmoke(ev.x - 1.1, ev.y - 0.3, -0.12, -1.6, 0.9, 0.75, '#d6d3d1', 1.7, 0.18);
        this.spawnSmoke(ev.x + 1.1, ev.y - 0.3, -0.12, 1.6, 0.9, 0.75, '#d6d3d1', 1.7, 0.18);
      } else if (ev.type === 'item_use' || ev.type === 'item_pickup') {
        const c = ITEM_COLORS[ev.itemType];
        this.spawnShockwave(ev.x, ev.y, 0.38, c, 1.05, 0.3);
        this.spawnBasic('burst', ev.x, ev.y, 0.44, 0, 0, 0, 0.22, c, 0.7, 0, 3);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          this.spawnBasic('star', ev.x, ev.y, 0.3, Math.cos(a) * 5.6, Math.sin(a) * 5.6 + 1.6, 0, 0.42, c, 0.6, 0, 8, { delay: i * 0.02 });
        }
      } else if (ev.type === 'jump') {
        const pal = FAMILY_PALETTES[familyAt(ev.x, ev.y)];
        if (ev.doubleJump) {
          this.spawnShockwave(ev.x, ev.y + 0.06, 0, pal.main, 1.0, 0.26, true);
          this.spawnMotif(familyAt(ev.x, ev.y), ev.x, ev.y + 0.25, 0, -1, 0.8, 0, 3);
        } else {
          this.spawnSmoke(ev.x - 0.42, ev.y + 0.16, -0.06, -2.1, 0.65, 0.42, pal.smoke, 0.9);
          this.spawnSmoke(ev.x + 0.42, ev.y + 0.16, -0.06, 2.1, 0.65, 0.42, pal.smoke, 0.9);
          this.spawnShockwave(ev.x, ev.y + 0.05, 0, pal.secondary, 0.66, 0.18, true);
        }
      } else if (ev.type === 'land') {
        const pal = FAMILY_PALETTES[familyAt(ev.x, ev.y)];
        const hard = ev.speed > 13;
        const spread = hard ? 1.05 : 0.72;
        this.spawnSmoke(ev.x - spread, ev.y + 0.18, -0.06, -(hard ? 3.6 : 2.2), 0.75, 0.5, pal.smoke, hard ? 1.45 : 1.0);
        this.spawnSmoke(ev.x + spread, ev.y + 0.18, -0.06, hard ? 3.6 : 2.2, 0.75, 0.5, pal.smoke, hard ? 1.45 : 1.0);
        if (hard) {
          this.spawnSmoke(ev.x, ev.y + 0.3, -0.1, 0, 1.15, 0.6, pal.smoke, 1.6, 0.05);
          this.spawnShockwave(ev.x, ev.y + 0.06, 0, pal.main, 1.35, 0.28, true);
          this.spawnMotif(familyAt(ev.x, ev.y), ev.x, ev.y + 0.45, 0, 1, 0.85, 0.03, 3);
        }
      } else if (ev.type === 'dash') {
        const fam = familyAt(ev.x, ev.y);
        const pal = FAMILY_PALETTES[fam];
        for (let i = 0; i < 3; i++) {
          this.spawnBasic('ribbon', ev.x - ev.dir * (0.3 + i * 0.42), ev.y + (i - 1) * 0.48, 0.22, -ev.dir * 6.5, 0, 0, 0.26, i === 1 ? pal.main : pal.secondary, 1.5, ev.dir > 0 ? 0 : Math.PI, 0, { delay: i * 0.03, scaleY: 1.15 });
        }
        this.spawnMotif(fam, ev.x - ev.dir * 0.7, ev.y, -ev.dir, 0.2, 0.7, 0.02, 2);
        this.spawnSmoke(ev.x - ev.dir * 0.55, ev.y - 0.42, -0.06, -ev.dir * 2.6, 0.6, 0.4, pal.smoke, 0.9);
      } else if (ev.type === 'skid') {
        const pal = FAMILY_PALETTES[familyAt(ev.x, ev.y)];
        this.spawnSmoke(ev.x - ev.dir * 0.35, ev.y + 0.14, -0.06, -ev.dir * 2.9, 0.95, 0.46, pal.smoke, 1.05);
        this.spawnSmoke(ev.x - ev.dir * 0.85, ev.y + 0.24, -0.08, -ev.dir * 1.8, 1.25, 0.52, pal.smoke, 0.85, 0.05);
      } else if (ev.type === 'shield_up') {
        const pal = FAMILY_PALETTES[familyAt(ev.x, ev.y)];
        this.spawnShockwave(ev.x, ev.y, 0.44, pal.secondary, 1.05, 0.24);
        this.spawnBasic('burst', ev.x, ev.y, 0.46, 0, 0, 0, 0.16, pal.main, 0.5, 0, 3);
      } else if (ev.type === 'guard_break') {
        this.spawnBasic('core', ev.x, ev.y, 0.48, 0, 0, 0, 0.16, '#7dd3fc', 0.6, 0, 2.4);
        this.spawnBasic('burst', ev.x, ev.y, 0.45, 0, 0, 0, 0.32, '#38bdf8', 2.1, 0.39, -1.7, { delay: 0.02 });
        this.spawnShockwave(ev.x, ev.y, 0.42, '#38bdf8', 2.5, 0.42);
        for (let i = 0; i < 11; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnBasic('shard', ev.x, ev.y, 0.34, Math.cos(a) * 10.5, Math.sin(a) * 10.5, 0, 0.46, '#7dd3fc', 0.95, 0, 12, { delay: 0.03, gravity: 15 });
        }
        this.spawnSmoke(ev.x, ev.y - 0.4, -0.12, 0, 1.0, 0.7, '#d6d3d1', 1.8, 0.12);
      } else if (ev.type === 'ko') {
        // Grand KO in the killer's language: coloured pillar, starburst,
        // signature motif crown, ember fountain, tinted smoke. No white.
        const fam = familyOfSlot(ev.killerSlot) ?? familyOfColor(ev.color);
        const pal = FAMILY_PALETTES[fam];
        const trailAngle = Math.atan2(ev.dirY, ev.dirX);
        this.spawnBeam(ev.x, ev.y, -0.05, pal.main, pal.secondary, 1.25, 1.15, 0.75);
        this.spawnBasic('core', ev.x, ev.y, 0.5, 0, 0, 0, 0.2, pal.pale, 0.85, trailAngle, 1.8);
        this.spawnBasic('burst', ev.x, ev.y, 0.47, 0, 0, 0, 0.44, pal.main, 3.3, trailAngle + 0.39, -1.2, { delay: 0.025 });
        this.spawnBasic('slash', ev.x + ev.dirX * 1.1, ev.y + ev.dirY * 1.1, 0.44, ev.dirX * 6.5, ev.dirY * 6.5, 0, 0.36, pal.main, 2.7, trailAngle, -2.0, { delay: 0.05, scaleY: 0.85 });
        this.spawnBasic('slash', ev.x - ev.dirX * 0.8, ev.y - ev.dirY * 0.8, 0.42, ev.dirX * 4.5, ev.dirY * 4.5, 0, 0.36, pal.secondary, 2.2, trailAngle + Math.PI, 2.0, { delay: 0.09, scaleY: 0.8 });
        this.spawnShockwave(ev.x, ev.y, 0.4, pal.secondary, 2.8, 0.5);
        this.spawnShockwave(ev.x, ev.y, 0.38, pal.main, 1.95, 0.42);
        this.spawnMotif(fam, ev.x, ev.y, ev.dirX, ev.dirY, 1.7, 0.06, 5);
        for (let i = 0; i < 9; i++) {
          const back = 0.9 + i * 0.85;
          this.spawnBasic('ribbon', ev.x - ev.dirX * back, ev.y - ev.dirY * back, 0.3, ev.dirX * 5.5, ev.dirY * 5.5, 0, 0.4, i % 3 === 0 ? pal.deep : i % 3 === 1 ? pal.main : pal.secondary, 1.9 - i * 0.13, trailAngle, 0, { delay: i * 0.028, scaleY: 1.25 });
        }
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 8 + Math.random() * 14;
          this.spawnBasic('ember', ev.x, ev.y, 0.34, Math.cos(a) * spd, Math.sin(a) * spd, 0, 0.58, i % 4 === 0 ? pal.deep : i % 4 === 2 ? pal.secondary : pal.main, 1.0, a - Math.PI / 2, 0, { delay: 0.05 + Math.random() * 0.05, gravity: 10, scaleY: 2.0 });
        }
        this.spawnSmoke(ev.x, ev.y, -0.16, 0, 1.2, 1.0, pal.smoke, 3.0, 0.18);
      } else if (ev.type === 'projectile_spawn') {
        if (ev.color !== '#ffca28') {
          this.spawnBasic('burst', ev.x, ev.y, 0.36, 0, 0, 0, 0.16, ev.color, 0.62, 0, 4);
        }
      } else if (ev.type === 'projectile_bounce') {
        if (ev.visualVariant === 'static_hop') {
          this.staticHopVfx.onBounce(ev.projId, ev.x, ev.y, ev.bounceIndex);
        } else {
          this.spawnShockwave(ev.x, ev.y + 0.06, 0, ev.color, 0.78, 0.22, true);
          this.spawnSmoke(ev.x, ev.y + 0.18, -0.06, 0, 0.8, 0.38, FAMILY_PALETTES[familyOfColor(ev.color)].smoke, 0.8);
        }
      } else if (ev.type === 'projectile_expire') {
        if (ev.visualVariant === 'static_hop') {
          this.staticHopVfx.onExpire(
            ev.projId,
            ev.x,
            ev.y,
            Boolean(ev.hitTarget),
            ev.targetX,
            ev.targetY
          );
        }
      }
    }
  }


  /**
   * Continuous trails (batch 32 redo), render-layer only, throttled per
   * slot: soft launch smoke, subtle run dust, dodge ribbons, high-%
   * damage smoke. Daily motion stays quiet; hits/KO carry the spectacle.
   * Launch speeds are far lower after the batch-32 knockback retune, so
   * thresholds follow the new range (kill launches ~26-46 u/s).
   */
  private updateFighterTrails(dt: number, fighters: FighterSnapshot[]): void {
    for (const f of fighters) {
      if (!f.active || f.state === 'ko') continue;
      const slot = f.slot;
      this.trailTimers[slot] -= dt;
      this.smokeTimers[slot] -= dt;
      const speed = Math.hypot(f.vx, f.vy);
      const pal = FAMILY_PALETTES[familyOfCharacter(f.characterId)];

      if (f.state === 'hitstun' && !f.grounded && speed > 15 && this.trailTimers[slot] <= 0) {
        this.trailTimers[slot] = speed > 28 ? 0.04 : 0.062;
        const bx = f.x - (f.vx / speed) * 0.6;
        const by = f.y + 0.95 - (f.vy / speed) * 0.6;
        this.spawnSmoke(bx, by, -0.1, -f.vx * 0.1, -f.vy * 0.1 + 0.55, 0.52, pal.smoke, speed > 28 ? 1.35 : 1.05);
        if (speed > 30) {
          const a = Math.atan2(f.vy, f.vx);
          this.spawnBasic('ribbon', bx, by, 0.16, -f.vx * 0.42, -f.vy * 0.42, 0, 0.2, pal.main, 1.45, a, 0, { scaleY: 1.1 });
        }
      } else if (f.grounded && f.state === 'run' && Math.abs(f.vx) > 9 && this.trailTimers[slot] <= 0) {
        this.trailTimers[slot] = 0.11;
        this.spawnSmoke(f.x - Math.sign(f.vx) * 0.5, f.y + 0.14, -0.06, -f.vx * 0.16, 0.7, 0.42, pal.smoke, 0.75);
      } else if (f.state === 'dodge' && this.trailTimers[slot] <= 0) {
        this.trailTimers[slot] = 0.055;
        this.spawnBasic('ribbon', f.x, f.y + 0.65 + Math.random() * 0.8, 0.15, -f.vx * 0.38, 0, 0, 0.2, pal.secondary, 1.35, f.vx >= 0 ? 0 : Math.PI, 0, { scaleY: 1.1 });
      } else if (!f.grounded && f.vy < -18 && f.state !== 'hitstun' && this.trailTimers[slot] <= 0) {
        this.trailTimers[slot] = 0.07;
        this.spawnBasic('ribbon', f.x + (Math.random() - 0.5) * 0.9, f.y + 1.7, 0.12, 0, 6, 0, 0.18, pal.pale, 1.0, Math.PI / 2, 0, { scaleY: 0.9 });
      }

      // High-% damage smoke: thin grey wisps, denser as % climbs.
      if (f.damagePercent >= 85 && this.smokeTimers[slot] <= 0) {
        this.smokeTimers[slot] = f.damagePercent >= 135 ? 0.13 : 0.22;
        this.spawnSmoke(f.x + (Math.random() - 0.5) * 0.45, f.y + 1.4, -0.12, (Math.random() - 0.5) * 0.9, 2.4, 0.68, f.damagePercent >= 135 ? '#78716c' : pal.smoke, 0.82);
      }
    }
  }

  private updateProjectileTrails(dt: number, projectiles: ProjectileSnapshot[]): void {
    const seen = new Set<number>();
    for (const p of projectiles) {
      seen.add(p.id);
      const t = (this.projTrailTimers.get(p.id) ?? 0) - dt;
      if (t <= 0) {
        this.projTrailTimers.set(p.id, 0.07);
        const a = Math.atan2(p.vy, p.vx);
        // Tapered light ribbon behind the projectile + occasional ember.
        this.spawnBasic('ribbon', p.x - Math.cos(a) * p.radius * 0.9, p.y - Math.sin(a) * p.radius * 0.9, -0.06, -p.vx * 0.1, -p.vy * 0.1, 0, 0.24, p.color, Math.max(0.7, p.radius * 1.15), a, 0, { scaleY: 1.2 });
        if (Math.random() < 0.4) {
          this.spawnBasic('ember', p.x, p.y, -0.04, -p.vx * 0.16 + (Math.random() - 0.5) * 2, -p.vy * 0.16 + 1.1, 0, 0.34, p.color, 0.5, a - Math.PI / 2, 0, { scaleY: 1.7 });
        }
      } else {
        this.projTrailTimers.set(p.id, t);
      }
    }
    if (this.projTrailTimers.size > projectiles.length + 8) {
      for (const id of this.projTrailTimers.keys()) if (!seen.has(id)) this.projTrailTimers.delete(id);
    }
  }

  update(
    dt: number,
    projectiles: ProjectileSnapshot[],
    items: ItemSnapshot[],
    timeSec: number,
    getGroundY: (x: number, y: number) => number = () => 0,
    fighters: FighterSnapshot[] = []
  ): void {
    this.updateFighterTrails(dt, fighters);
    this.updateProjectileTrails(dt, projectiles);
    let write = 0;
    for (let read = 0; read < this.particles.length; read++) {
      const p = this.particles[read];
      if (p.delay && p.delay > 0) {
        p.delay -= dt;
        if (p.delay <= 0) p.obj.visible = true;
        this.particles[write++] = p;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.obj);
        p.fadeMats?.forEach((e) => this.releaseMat(e.mat));
        continue;
      }
      const ratio = p.life / p.maxLife;
      const progress = 1 - ratio;

      if (p.orbitCenter && p.orbitRadius !== undefined && p.orbitAngle !== undefined && p.orbitSpeed !== undefined) {
        p.orbitAngle += p.orbitSpeed * dt;
        p.obj.position.x = p.orbitCenter.x + Math.cos(p.orbitAngle) * p.orbitRadius;
        p.obj.position.y = p.orbitCenter.y + Math.sin(p.orbitAngle) * p.orbitRadius * 0.42;
        p.obj.position.z = Math.sin(p.orbitAngle) * 0.85;
      } else {
        p.obj.position.x += p.vx * dt;
        p.obj.position.y += p.vy * dt;
        p.obj.position.z += p.vz * dt;
        if (p.gravity) p.vy -= p.gravity * dt;
      }

      if (p.rotSpeedX) p.obj.rotation.x += p.rotSpeedX * dt;
      if (p.rotSpeedY) p.obj.rotation.y += p.rotSpeedY * dt;
      if (p.rotSpeedZ) p.obj.rotation.z += p.rotSpeedZ * dt;

      if (p.shaderMat) {
        if (p.shaderMat.uniforms.uTime) p.shaderMat.uniforms.uTime.value = timeSec;
        if (p.shaderMat.uniforms.uProgress) p.shaderMat.uniforms.uProgress.value = progress;
        if (p.growTo !== undefined) {
          p.obj.scale.setScalar(THREE.MathUtils.lerp(p.baseScale, p.growTo, progress));
        }
      } else {
        const sc = p.growTo !== undefined ? THREE.MathUtils.lerp(p.baseScale, p.growTo, progress) : p.baseScale;
        if (p.kind === 'spark' || p.kind === 'ember') {
          const k = sc * (0.35 + ratio * 0.65);
          p.obj.scale.set(k * (p.scaleX ?? 1), k * (p.scaleY ?? 1), k);
        } else if (p.kind === 'burst' || p.kind === 'core') {
          // Burst rhythm: snap open fast, then shrink away.
          const open = Math.min(1, progress * 5);
          const k = sc * open * (0.45 + ratio * 0.55);
          p.obj.scale.set(k * (p.scaleX ?? 1), k * (p.scaleY ?? 1), k);
        } else if (p.kind === 'slash' || p.kind === 'ribbon') {
          const k = sc * (0.7 + Math.min(1, progress * 4) * 0.3);
          p.obj.scale.set(k * (p.scaleX ?? 1), k * (p.scaleY ?? 1) * (0.4 + ratio * 0.6), k);
        } else if (p.kind === 'bolt') {
          p.obj.scale.x = sc * (0.4 + ratio * 0.6);
        } else if (p.kind === 'cross') {
          p.obj.scale.y = sc * (0.7 + progress * 0.6);
        } else if (p.kind === 'cloud' || p.kind === 'dust') {
          p.obj.scale.setScalar(sc * (0.85 + progress * 0.45));
        } else if (p.kind === 'helix') {
          p.obj.scale.setScalar(sc * (1 + progress * 0.8));
        }
        const fadeIn = Math.min(1, progress * 6);
        const opacity = (p.kind === 'dust' ? ratio * 0.7 : Math.min(1, ratio * 1.15)) * fadeIn;
        if (p.fadeMats) for (const e of p.fadeMats) if (e.fade) (e.mat as THREE.MeshBasicMaterial).opacity = opacity;
      }
      this.particles[write++] = p;
    }
    this.particles.length = write;

    // Update standalone bespoke benchmark VFX modules
    const aliveDipoles: PikachuDipoleArcVfx[] = [];
    for (const dp of this.dipoleInstances) {
      dp.update(dt, timeSec);
      if (dp.finished) {
        this.group.remove(dp.group);
        dp.dispose();
      } else {
        aliveDipoles.push(dp);
      }
    }
    this.dipoleInstances = aliveDipoles;

    // Update standalone bespoke Pikachu '1' Static Hop VFX module (cast, live bouncing fuzz balls, decals, pops)
    this.staticHopVfx.syncProjectiles(projectiles, getGroundY, dt, timeSec);
    this.staticHopVfx.update(dt, timeSec);
    // Dynamically-created benchmark/proj materials get the same boost;
    // flagged materials skip, traverse is small. Every ~0.25s is enough.
    if ((this.boostTick = (this.boostTick + 1) % 15) === 0) {
      currentFamily = 'pika'; // static-hop + bespoke projectiles are Pikachu's
      boostVfxObject(this.staticHopVfx.group);
      boostVfxObject(this.bespokeProjMgr.group);
      currentFamily = null;
    }

    // Update all 13 bespoke Pikachu standalone VFX modules + bespoke projectile visuals
    const aliveBespoke: BespokeVfxEffect[] = [];
    for (const fx of this.bespokeEffects) {
      fx.update(dt, timeSec);
      if (fx.finished) {
        this.group.remove(fx.group);
        fx.dispose();
      } else {
        aliveBespoke.push(fx);
      }
    }
    this.bespokeEffects = aliveBespoke;
    this.bespokeProjMgr.sync(projectiles, timeSec);

    // Live Projectiles (skip projectiles rendered by bespoke standalone VFX modules!)
    const activeProj = new Set<number>();
    for (const proj of projectiles) {
      if (proj.visualVariant && !['aooni_egg', 'aooni_clone', 'aooni_bolt'].includes(proj.visualVariant)) continue;
      activeProj.add(proj.id);
      let obj = this.projMeshes.get(proj.id);
      if (!obj) {
        if (proj.visualVariant === 'aooni_egg') {
          obj = makeAooniEggMesh(1);
        } else if (proj.visualVariant === 'aooni_clone') {
          obj = makeAooniCloneMesh();
        } else if (proj.visualVariant === 'aooni_bolt') {
          obj = makeAooniBoltMesh();
        } else if (proj.shape === 'cloud') {
          const mat = this.acquireMat(`projcloud:${proj.color}`, () => new THREE.MeshStandardMaterial({
            color: proj.color,
            emissive: proj.color,
            emissiveIntensity: 0.28,
            roughness: 0.85,
            metalness: 0.02,
          }));
          obj = makeCloudClusterGroup(mat);
        } else {
          let geo: THREE.BufferGeometry = this.orbGeo;
          if (proj.shape === 'blade') geo = this.bladeGeo;
          else if (proj.shape === 'star') geo = this.starGeo;
          else if (proj.shape === 'wave') geo = this.waveGeo;
          else if (proj.shape === 'bolt') geo = this.boltGeo;
          else if (proj.shape === 'web') geo = this.webProjGeo;
          else if (proj.shape === 'pit') geo = this.pitGeo;

          const isPit = proj.shape === 'pit';
          const mat = this.acquireMat(`proj:${proj.shape}:${proj.color}`, () => new THREE.MeshStandardMaterial({
            color: proj.color,
            emissive: isPit ? '#3d1c07' : proj.color,
            emissiveIntensity: isPit ? 0.14 : 0.95,
            roughness: isPit ? 0.18 : 0.16,
            metalness: isPit ? 0.22 : 0.25,
          }));
          obj = new THREE.Mesh(geo, mat);
        }
        boostVfxObject(obj);
        this.projMeshes.set(proj.id, obj);
        this.group.add(obj);
      }
      obj.position.set(proj.x, proj.y, 0);
      if (proj.visualVariant === 'aooni_egg') {
        // Soft sticky egg: squash on bounce, eyes lead the flight direction.
        const bounceAge = (obj.userData.eggBounceCount as number | undefined) !== (proj.bounceCount ?? 0)
          ? 0 : ((obj.userData.eggBounceAge as number | undefined) ?? 1) + dt;
        obj.userData.eggBounceCount = proj.bounceCount ?? 0;
        obj.userData.eggBounceAge = bounceAge;
        const squash = bounceAge < 0.22 ? Math.sin((bounceAge / 0.22) * Math.PI) * 0.34 : 0;
        const base = proj.radius * 1.8;
        obj.scale.set(base * (1 + squash), base * (1 - squash), base);
        obj.rotation.z = Math.atan2(proj.vy, Math.abs(proj.vx)) * 0.35 * Math.sign(proj.vx || 1);
        obj.rotation.y = proj.vx >= 0 ? 0.35 : -0.35;
      } else if (proj.visualVariant === 'aooni_clone') {
        const s = proj.radius * 1.65;
        obj.scale.set(s, s, s);
        obj.rotation.z = (proj.vx >= 0 ? -1 : 1) * 0.45;
        obj.rotation.y = proj.vx >= 0 ? 0.3 : -0.3;
      } else if (proj.visualVariant === 'aooni_bolt') {
        const s = proj.radius * 1.45;
        obj.scale.set(s, s, s);
        obj.rotation.z = Math.atan2(proj.vy, proj.vx);
      } else if (proj.shape === 'bolt') {
        obj.scale.setScalar(proj.radius * 0.34);
        obj.rotation.z = Math.atan2(proj.vy, proj.vx) - Math.PI * 0.5;
      } else if (proj.shape === 'cloud') {
        obj.scale.setScalar(proj.radius * 1.1);
        obj.rotation.y = timeSec * 1.8;
      } else {
        obj.scale.setScalar(proj.radius * 1.05);
        obj.rotation.z = timeSec * (proj.shape === 'blade' || proj.shape === 'pit' || proj.shape === 'star' ? 14 : 6);
        obj.rotation.y = timeSec * 7;
      }
    }
    for (const [id, obj] of this.projMeshes.entries()) {
      if (!activeProj.has(id)) {
        this.group.remove(obj);
        this.releaseObjectMats(obj);
        this.projMeshes.delete(id);
      }
    }

    // 3D Floating Combat Items
    const activeItems = new Set<number>();
    for (const it of items) {
      activeItems.add(it.id);
      let g = this.itemMeshes.get(it.id);
      if (!g) {
        g = new THREE.Group();
        const col = ITEM_COLORS[it.type];
        const core = new THREE.Mesh(
          it.type === 'bomb' ? this.orbGeo : this.bladeGeo,
          this.acquireMat(`item:${it.type}`, () => new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.8,
            roughness: 0.22,
            metalness: 0.55,
          }))
        );
        core.scale.setScalar(0.42);
        g.add(core);
        const ring = new THREE.Mesh(
          this.itemRingGeo,
          this.acquireMat(`itemring:${it.type}`, () => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6 }))
        );
        ring.rotation.x = Math.PI * 0.5;
        g.add(ring);
        boostVfxObject(g);
        this.itemMeshes.set(it.id, g);
        this.group.add(g);
      }
      g.position.set(it.x, it.y + 0.65 + Math.sin(timeSec * 4.5 + it.id) * 0.16, 0);
      g.rotation.y = timeSec * 2.2;
    }
    for (const [id, g] of this.itemMeshes.entries()) {
      if (!activeItems.has(id)) {
        this.group.remove(g);
        this.releaseObjectMats(g);
        this.itemMeshes.delete(id);
      }
    }
  }

  clearAll(): void {
    for (const dp of this.dipoleInstances) {
      this.group.remove(dp.group);
      dp.dispose();
    }
    this.dipoleInstances = [];
    for (const fx of this.bespokeEffects) {
      this.group.remove(fx.group);
      fx.dispose();
    }
    this.bespokeEffects = [];
    this.staticHopVfx.clearAll();
    for (const p of this.particles) {
      this.group.remove(p.obj);
      this.releaseObjectMats(p.obj);
    }
    this.particles = [];
    this.clearEntities();
  }

  clearEntities(): void {
    this.staticHopVfx.clearEntities();
    this.bespokeProjMgr.clear();
    for (const obj of this.projMeshes.values()) {
      this.group.remove(obj);
      this.releaseObjectMats(obj);
    }
    this.projMeshes.clear();
    for (const g of this.itemMeshes.values()) {
      this.group.remove(g);
      this.releaseObjectMats(g);
    }
    this.itemMeshes.clear();
  }

  dispose(): void {
    for (const obj of this.prewarmRetained) {
      obj.traverse((n) => {
        if (n instanceof THREE.Mesh) {
          if (!n.geometry.userData.sharedVfxGeometry) n.geometry.dispose();
          const m = n.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose()); else m.dispose();
        }
      });
    }
    this.prewarmRetained = [];
    this.clearAll();
    for (const bucket of this.matPool.values()) bucket.forEach((m) => m.dispose());
    this.matPool.clear();
    this.staticHopVfx.dispose();
    this.bespokeProjMgr.dispose();
    this.sparkGeo.dispose();
    this.starGeo.dispose();
    this.shockPlaneGeo.dispose();
    this.dustGeo.dispose();
    this.shardGeo.dispose();
    this.beamGeo.dispose();
    this.vortexConeGeo.dispose();
    this.boltGeo.dispose();
    this.crossBarGeo.dispose();
    this.helixGeo.dispose();
    this.shellGeo.dispose();
    this.webDiscGeo.dispose();
    this.webLineGeo.dispose();
    this.rainbowGeo.dispose();
    this.vineGeo.dispose();
    this.starGeo.dispose();
    this.crystalGeo.dispose();
    this.leafPetalGeo.dispose();
    this.cloudGeo.dispose();
    this.pitGeo.dispose();
    this.webProjGeo.dispose();
    this.orbGeo.dispose();
    this.bladeGeo.dispose();
    this.waveGeo.dispose();
    this.itemRingGeo.dispose();
  }
}
