import * as THREE from 'three';
import { SkillVfxStyle } from '../core/skillTypes';
import { ItemSnapshot, ItemType, ProjectileSnapshot, SimEvent } from '../core/types';
import { PikachuDipoleArcVfx } from './vfx/pikachuDipoleArc';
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
  | 'leaf_petal';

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
        gl_FragColor = vec4(col * (1.15 + fresnel * 0.9), alpha);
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
        gl_FragColor = vec4(col * 1.45, alpha);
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
        vec3 col = mix(uColor, vec3(1.0), core * 0.72);
        gl_FragColor = vec4(col * 1.45, ring * fade * 0.95);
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
        col = mix(col, vec3(1.0), pow(facing, 4.0) * 0.65);
        float alpha = (0.35 + core * 0.75) * pulse * flicker * env;
        gl_FragColor = vec4(col * 1.6, alpha);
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
        gl_FragColor = vec4(uColor * 1.35, clamp(web * 0.96, 0.0, 1.0));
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
        gl_FragColor = vec4(col * 1.3, env * edge * 0.88);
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

export class VFXManager {
  readonly group = new THREE.Group();
  private particles: Particle[] = [];
  private dipoleInstances: PikachuDipoleArcVfx[] = [];
  private staticHopVfx = new PikachuStaticHopVfxManager();
  private bespokeEffects: BespokeVfxEffect[] = [];
  private bespokeProjMgr = new PikachuBespokeProjectileManager();

  constructor() {
    this.group.add(this.staticHopVfx.group);
    this.group.add(this.bespokeProjMgr.group);
  }

  private spawnBespoke(fx: BespokeVfxEffect): void {
    this.group.add(fx.group);
    this.bespokeEffects.push(fx);
  }

  private sparkGeo = new THREE.OctahedronGeometry(0.22, 0);
  private ringGeo = new THREE.RingGeometry(0.46, 0.76, 32);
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

  private projMeshes = new Map<number, THREE.Object3D>();
  private itemMeshes = new Map<number, THREE.Group>();

  private pushParticle(p: Particle): void {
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
    extra?: { gravity?: number; growTo?: number; rotX?: number; rotY?: number; rotSpeedY?: number; rotSpeedX?: number }
  ): void {
    const isSoft = kind === 'dust' || kind === 'cloud' || kind === 'shard' || kind === 'leaf_petal' || kind === 'pit_orbit';
    let obj: THREE.Object3D;

    if (kind === 'cloud') {
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.25,
        roughness: 0.85,
        metalness: 0.02,
        transparent: true,
        opacity: 0.9,
      });
      obj = makeCloudClusterGroup(mat);
    } else if (kind === 'pit_orbit') {
      const mat = new THREE.MeshStandardMaterial({
        color: '#6b3410',
        emissive: '#3d1c07',
        emissiveIntensity: 0.15,
        roughness: 0.18,
        metalness: 0.22,
      });
      obj = new THREE.Mesh(this.pitGeo, mat);
    } else if (kind === 'shard') {
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.65,
        metalness: 0.15,
      });
      obj = new THREE.Mesh(this.shardGeo, mat);
    } else if (kind === 'crystal') {
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.35,
        transparent: true,
        opacity: 0.92,
      });
      obj = new THREE.Mesh(this.crystalGeo, mat);
    } else if (kind === 'leaf_petal') {
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.18,
        roughness: 0.52,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(this.leafPetalGeo, mat);
      m.scale.set(1.4, 0.18, 0.65);
      obj = m;
    } else {
      const geo =
        kind === 'spark'
          ? this.sparkGeo
          : kind === 'ring'
            ? this.ringGeo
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
                          : this.beamGeo;

      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: isSoft ? 0.68 : 0.95,
        side: THREE.DoubleSide,
        blending: isSoft ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      });
      obj = new THREE.Mesh(geo, mat);
    }

    obj.position.set(x, y, z);
    obj.rotation.set(extra?.rotX ?? 0, extra?.rotY ?? 0, rotZ);
    obj.scale.setScalar(scale);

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
    });
  }

  private spawnShockwave(x: number, y: number, z: number, color: string, scale = 1.6, life = 0.42, flatGround = false): void {
    const mat = createShockwaveRingMaterial(color);
    const mesh = new THREE.Mesh(this.shockPlaneGeo, mat);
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
      kind: 'shockwave',
      baseScale: scale,
      shaderMat: mat,
    });
  }

  private spawnBeam(x: number, y: number, z: number, colorA: string, colorB: string, scaleX = 1.0, scaleY = 1.0, life = 0.55): void {
    const mat = createBeamColumnMaterial(colorA, colorB);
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
    const mat = createVortexConeMaterial(colorA, colorB);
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
    const mat = createEnergyShellMaterial(colorA, colorB, opacity);
    const mesh = new THREE.Mesh(this.shellGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    this.pushParticle({
      obj: mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      life,
      maxLife: life,
      kind: 'energy_shell',
      baseScale: scale,
      growTo: scale * 1.65,
      shaderMat: mat,
    });
  }

  private spawnWebDisc(x: number, y: number, z: number, color: string, scale = 1.0, life = 0.52, flatGround = false): void {
    const mat = createWebDiscMaterial(color);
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
    const mat = createRainbowArcMaterial();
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
    const mat = new THREE.MeshStandardMaterial({
      color: '#6b3410',
      emissive: '#3d1c07',
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.24,
    });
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
   * All 60 SkillVfxStyles have bespoke volumetric 3D & custom shader compositions!
   */
  spawnSkillCastVfx(
    style: SkillVfxStyle,
    x: number,
    y: number,
    facing: 1 | -1,
    color: string
  ): void {
    switch (style) {
      // ════════════════════════════════════════════════════════════════════
      // 1. 皮卡丘 PIKACHU (15) — 電弧、雷電、電漿光束、高壓能量場
      // ════════════════════════════════════════════════════════════════════
      case 'pika_orb':
        // ★ Benchmark Skill 1: 100% bespoke standalone Static Hop VFX module (ZERO shared primitives!)
        this.staticHopVfx.spawnCast(x, y - 1.0, facing);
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
        this.group.add(dipole.group);
        this.dipoleInstances.push(dipole);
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
      // 2. 大耳狗 CINNAMOROLL (15) — 立體雲團、旋風、虹彩、星光魔法
      // ════════════════════════════════════════════════════════════════════
      case 'cinna_cloud':
        for (let i = 0; i < 4; i++) {
          this.spawnBasic('cloud', x + facing * (0.9 + i * 0.45), y + 0.9 + (i - 1.5) * 0.22, 0.2 + i * 0.05, facing * (3 + i), Math.random() * 1.8, 0, 0.52, '#f0f9ff', 0.85, 0, 0, { growTo: 1.45 });
        }
        this.spawnShockwave(x + facing * 1.0, y + 0.95, 0.36, '#bae6fd', 0.9, 0.32);
        break;
      case 'cinna_whirl':
        this.spawnVortex(x, y + 1.9, 0.15, '#7dd3fc', '#f0f9ff', 0.95, 0.5);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          this.spawnBasic('star', x + Math.cos(a) * 1.1, y + 1.0 + i * 0.28, 0.36, Math.cos(a) * 4, 6, 0, 0.42, i % 2 === 0 ? '#bae6fd' : '#ffffff', 0.45, 0, 8);
        }
        break;
      case 'cinna_sweet':
        this.spawnEnergyShell(x, y + 1.0, 0.15, '#f9a8d4', '#bae6fd', 1.35, 0.46, 0.85);
        this.spawnShockwave(x, y + 0.95, 0.4, '#f9a8d4', 1.95, 0.42);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.spawnBasic('star', x, y + 1.0, 0.36, Math.cos(a) * 9, Math.sin(a) * 9, 0, 0.44, i % 2 === 0 ? '#f9a8d4' : '#fde68a', 0.6, 0, 10);
        }
        break;
      case 'cinna_wing_glide':
        for (let i = 0; i < 5; i++) {
          this.spawnBasic('cloud', x - facing * i * 0.6, y + 0.95 + Math.sin(i) * 0.3, 0.2, -facing * 4, 0.5, 0, 0.48, '#e0f2fe', 0.78, 0, 0, { growTo: 1.3 });
        }
        this.spawnRainbowArc(x - facing * 0.4, y + 0.6, 0.25, 0.72, 0.45);
        break;
      case 'cinna_rainbow_bounce':
        this.spawnRainbowArc(x + facing * 0.8, y + 0.2, 0.2, 1.28, 0.62);
        this.spawnBasic('cloud', x + facing * 0.8, y + 0.25, 0.22, 0, 0.4, 0, 0.58, '#ffffff', 1.25, 0, 0, { growTo: 1.65 });
        this.spawnShockwave(x + facing * 0.8, y + 0.14, 0, '#f472b6', 2.0, 0.44, true);
        break;
      case 'cinna_cumulus_pillar':
        this.spawnBeam(x + facing * 3.1, y + 5.5, 0.15, '#93c5fd', '#ffffff', 1.15, 0.85, 0.6);
        for (let i = 0; i < 5; i++) {
          this.spawnBasic('cloud', x + facing * 3.1 + (Math.random() - 0.5) * 0.7, y + 0.6 + i * 1.15, 0.28, 0, 3.2, 0, 0.62, '#f0f9ff', 1.0 + i * 0.1, 0, 0, { growTo: 1.55 });
        }
        this.spawnShockwave(x + facing * 3.1, y + 0.14, 0, '#bae6fd', 2.1, 0.48, true);
        break;
      case 'cinna_moon_swirl':
        this.spawnShockwave(x + facing * 1.8, y + 1.1, 0.35, '#fde68a', 1.75, 0.46);
        this.spawnBasic('helix', x + facing * 1.8, y + 1.1, 0.38, facing * 2, 0, 0, 0.48, '#fde68a', 1.4, 0, 9);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          this.spawnBasic('star', x + facing * 1.8 + Math.cos(a) * 1.2, y + 1.1 + Math.sin(a) * 1.2, 0.4, Math.cos(a) * 5, Math.sin(a) * 5, 0, 0.45, i % 2 === 0 ? '#fde68a' : '#bae6fd', 0.55, 0, 12);
        }
        break;
      case 'cinna_feather_updraft':
        this.spawnVortex(x + facing * 0.4, y + 2.3, 0.18, '#38bdf8', '#e0f2fe', 1.05, 0.54);
        for (let i = 0; i < 8; i++) {
          this.spawnBasic('leaf_petal', x + (Math.random() - 0.5) * 1.8, y + 0.5 + i * 0.45, 0.35, (Math.random() - 0.5) * 4, 11 + Math.random() * 5, 0, 0.5, '#f0f9ff', 1.2, Math.random(), 8);
        }
        break;
      case 'cinna_sugar_meteor':
        for (let i = 0; i < 4; i++) {
          this.spawnBasic('star', x + facing * (1.0 + i * 1.2), y + 2.4 + i * 0.4, 0.35, facing * 11, -9, 0, 0.48, i % 2 === 0 ? '#f9a8d4' : '#fde68a', 0.9, 0, 14);
        }
        this.spawnRainbowArc(x + facing * 1.2, y + 1.0, 0.15, 0.95, 0.5);
        break;
      case 'cinna_aurora_pillar':
        this.spawnBeam(x + facing * 3.4, y + 8.5, 0.15, '#67e8f9', '#f9a8d4', 1.75, 1.15, 0.78);
        this.spawnRainbowArc(x + facing * 3.4, y + 0.25, 0.25, 1.8, 0.72);
        this.spawnShockwave(x + facing * 3.4, y + 0.14, 0, '#67e8f9', 3.0, 0.62, true);
        for (let i = 0; i < 10; i++) {
          this.spawnBasic('star', x + facing * 3.4 + (Math.random() - 0.5) * 2.5, y + 1.0 + Math.random() * 5, 0.42, (Math.random() - 0.5) * 6, 4 + Math.random() * 5, 0, 0.65, i % 2 === 0 ? '#f9a8d4' : '#fde68a', 0.7, 0, 10);
        }
        break;
      case 'cinna_ribbon_cyclone':
        this.spawnVortex(x, y + 2.4, 0.18, '#f472b6', '#7dd3fc', 1.28, 0.68);
        this.spawnShockwave(x, y + 0.14, 0, '#f472b6', 2.4, 0.55, true);
        this.spawnRainbowArc(x, y + 0.4, 0.25, 1.15, 0.6);
        break;
      case 'cinna_bubble_shield':
        this.spawnEnergyShell(x, y + 1.25, 0.18, '#38bdf8', '#f9a8d4', 2.05, 0.7, 0.92);
        this.spawnShockwave(x, y + 1.25, 0.45, '#bae6fd', 2.6, 0.58);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.spawnBasic('star', x + Math.cos(a) * 1.4, y + 1.25 + Math.sin(a) * 1.4, 0.4, Math.cos(a) * 6, Math.sin(a) * 6, 0, 0.5, '#e0f2fe', 0.55, 0, 12);
        }
        break;
      case 'cinna_heart_shower':
        for (let i = 0; i < 4; i++) {
          this.spawnBasic('cloud', x + facing * (0.8 + i * 1.8), y + 5.1, 0.2, 0, 0.4, 0, 0.65, '#f0f9ff', 1.15, 0, 0, { growTo: 1.4 });
          this.spawnBasic('star', x + facing * (0.8 + i * 1.8), y + 4.4, 0.4, facing * 3, -10, 0, 0.52, i % 2 === 0 ? '#f9a8d4' : '#bae6fd', 0.85, 0, 10);
        }
        break;
      case 'cinna_gust_cross':
        this.spawnBasic('cross', x + facing * 1.6, y + 1.25, 0.42, 0, 0, 0, 0.56, '#bae6fd', 1.35, 0.72);
        this.spawnBasic('cross', x + facing * 1.6, y + 1.25, 0.46, 0, 0, 0, 0.56, '#f9a8d4', 1.35, -0.72);
        this.spawnShockwave(x + facing * 1.6, y + 1.25, 0.5, '#ffffff', 2.3, 0.5);
        break;
      case 'cinna_cloud_crown':
        this.spawnEnergyShell(x, y + 1.4, 0.15, '#fef08a', '#bae6fd', 2.25, 0.74, 0.96);
        this.spawnRainbowArc(x, y + 0.3, 0.22, 1.9, 0.72);
        this.spawnShockwave(x, y + 0.14, 0, '#fef08a', 3.2, 0.64, true);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          this.spawnBasic('cloud', x + Math.cos(a) * 1.8, y + 1.2 + Math.sin(a) * 0.7, 0.28, Math.cos(a) * 7, Math.sin(a) * 3, 0, 0.62, '#ffffff', 0.95, 0, 0, { growTo: 1.5 });
        }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 3. 蜘蛛人 SPIDER-MAN (15) — 精細蛛絲、幾何蛛網、擺盪軌跡、紅色感應
      // ════════════════════════════════════════════════════════════════════
      case 'spidey_web_shot':
        this.spawnBasic('web_line', x + facing * 2.2, y + 1.35, 0.32, facing * 12, 0, 0, 0.22, '#ffffff', 0.65, Math.PI * 0.5);
        this.spawnShockwave(x + facing * 1.0, y + 1.35, 0.38, '#e2e8f0', 0.75, 0.22);
        break;
      case 'spidey_web_swing':
        this.spawnBasic('web_line', x + facing * 1.8, y + 3.2, 0.25, facing * 5, 2, 0, 0.38, '#f8fafc', 1.25, 0.75 * facing);
        this.spawnBasic('web_line', x + facing * 1.5, y + 2.9, 0.32, facing * 6, 1.5, 0, 0.34, '#cbd5e1', 1.15, 0.85 * facing);
        this.spawnShockwave(x + facing * 0.8, y + 1.0, 0.36, '#e2e8f0', 1.2, 0.3);
        break;
      case 'spidey_web_net':
        this.spawnWebDisc(x + facing * 1.6, y + 1.25, 0.38, '#ffffff', 1.15, 0.56);
        this.spawnShockwave(x + facing * 1.6, y + 1.25, 0.42, '#e2e8f0', 1.4, 0.36);
        break;
      case 'spidey_twin_stream':
        this.spawnBasic('web_line', x + facing * 2.4, y + 1.55, 0.32, facing * 14, 0, 0, 0.28, '#ffffff', 0.85, Math.PI * 0.5);
        this.spawnBasic('web_line', x + facing * 2.4, y + 1.05, 0.36, facing * 14, 0.5, 0, 0.32, '#e2e8f0', 0.85, Math.PI * 0.5 + 0.08);
        break;
      case 'spidey_web_lasso':
        this.spawnWebDisc(x + facing * 1.9, y + 1.2, 0.35, '#f8fafc', 0.95, 0.48);
        this.spawnBasic('helix', x + facing * 1.9, y + 1.2, 0.38, facing * 4, 0, 0, 0.42, '#ffffff', 1.45, 0, 14);
        break;
      case 'spidey_anchor_drop':
        this.spawnBasic('web_line', x + facing * 0.4, y + 3.4, 0.28, 0, -6, 0, 0.42, '#e2e8f0', 1.4, 0);
        this.spawnWebDisc(x + facing * 0.8, y + 0.14, 0, '#f8fafc', 1.35, 0.58, true);
        this.spawnShockwave(x + facing * 0.8, y + 0.16, 0, '#cbd5e1', 2.0, 0.44, true);
        break;
      case 'spidey_web_shock':
        this.spawnWebDisc(x, y + 0.14, 0, '#ffffff', 1.45, 0.58, true);
        this.spawnShockwave(x, y + 0.9, 0.4, '#ffffff', 2.0, 0.44);
        this.spawnShockwave(x, y + 0.16, 0, '#e2e8f0', 2.4, 0.48, true);
        break;
      case 'spidey_web_tornado':
        this.spawnVortex(x + facing * 0.3, y + 2.2, 0.18, '#f8fafc', '#93c5fd', 0.95, 0.52);
        this.spawnWebDisc(x, y + 0.14, 0, '#ffffff', 0.95, 0.46, true);
        break;
      case 'spidey_spider_sense':
        this.spawnEnergyShell(x, y + 1.25, 0.15, '#ef4444', '#ffffff', 1.15, 0.38, 0.88);
        this.spawnShockwave(x, y + 1.25, 0.45, '#ef4444', 1.9, 0.38);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          this.spawnBasic('bolt', x + Math.cos(a) * 0.9, y + 1.55 + Math.sin(a) * 0.65, 0.42, Math.cos(a) * 4, Math.sin(a) * 4, 0, 0.3, '#ef4444', 0.28, a - Math.PI * 0.5);
        }
        break;
      case 'spidey_web_blades':
        this.spawnBasic('cross', x + facing * 1.6, y + 1.25, 0.45, 0, 0, 0, 0.52, '#ffffff', 1.35, 0.76);
        this.spawnBasic('cross', x + facing * 1.6, y + 1.25, 0.48, 0, 0, 0, 0.52, '#ef4444', 1.35, -0.76);
        this.spawnWebDisc(x + facing * 1.6, y + 1.25, 0.34, '#e2e8f0', 1.15, 0.52);
        break;
      case 'spidey_grapple_upper':
        this.spawnBasic('web_line', x + facing * 1.5, y + 2.8, 0.35, facing * 6, 12, 0, 0.4, '#f8fafc', 1.3, 0.35 * facing);
        this.spawnVortex(x + facing * 0.8, y + 2.2, 0.2, '#dc2626', '#f8fafc', 1.0, 0.5);
        this.spawnShockwave(x + facing * 1.0, y + 1.4, 0.44, '#ef4444', 2.0, 0.46);
        break;
      case 'spidey_cocoon_dome':
        this.spawnEnergyShell(x, y + 1.25, 0.16, '#93c5fd', '#ffffff', 1.95, 0.68, 0.85);
        this.spawnWebDisc(x, y + 1.25, 0.45, '#ffffff', 1.3, 0.62);
        this.spawnShockwave(x, y + 0.14, 0, '#93c5fd', 2.7, 0.58, true);
        break;
      case 'spidey_dart_volley':
        for (let i = 0; i < 4; i++) {
          this.spawnBasic('web_line', x + facing * (1.8 + i * 0.8), y + 1.6 - i * 0.2, 0.38, facing * 18, (1.5 - i) * 1.6, 0, 0.34, i === 3 ? '#ef4444' : '#ffffff', 0.85, Math.PI * 0.5 + (i - 1.5) * 0.12);
        }
        break;
      case 'spidey_web_crater':
        this.spawnWebDisc(x + facing * 0.8, y + 0.14, 0, '#ef4444', 1.75, 0.68, true);
        this.spawnShockwave(x + facing * 0.8, y + 0.18, 0, '#ffffff', 2.9, 0.58, true);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.spawnBasic('shard', x + facing * 0.8, y + 0.35, 0.2, Math.cos(a) * 10, 5 + Math.random() * 8, (Math.random() - 0.5) * 4, 0.58, '#334155', 0.9, 0, 12, { gravity: 22 });
        }
        break;
      case 'spidey_spider_nova':
        this.spawnEnergyShell(x, y + 1.4, 0.15, '#dc2626', '#f8fafc', 2.25, 0.72, 0.95);
        this.spawnWebDisc(x, y + 1.4, 0.45, '#ffffff', 1.75, 0.68);
        this.spawnShockwave(x, y + 0.14, 0, '#dc2626', 3.2, 0.64, true);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          this.spawnBasic('web_line', x + Math.cos(a) * 1.4, y + 1.4 + Math.sin(a) * 1.4, 0.42, Math.cos(a) * 6, Math.sin(a) * 6, 0, 0.46, '#ffffff', 0.85, a);
        }
        break;

      // ════════════════════════════════════════════════════════════════════
      // 4. 酪梨 AVOCADO (15) — 果核、碎片、藤蔓、防禦晶盾
      // ════════════════════════════════════════════════════════════════════
      case 'avo_pit_toss':
        this.spawnBasic('dust', x + facing * 0.9, y + 1.15, 0.25, facing * 4, 2, 0, 0.34, '#a3e635', 0.85);
        this.spawnShockwave(x + facing * 0.95, y + 1.15, 0.36, '#a16207', 0.9, 0.28);
        break;
      case 'avo_spin_crash':
        this.spawnShockwave(x, y + 0.9, 0.35, '#84cc16', 1.6, 0.38);
        for (let i = 0; i < 6; i++) {
          this.spawnBasic('leaf_petal', x - facing * i * 0.35, y + 0.55 + Math.random() * 0.9, 0.35, -facing * 6, 2 + Math.random() * 3, 0, 0.42, '#4ade80', 1.1, Math.random(), 10);
        }
        break;
      case 'avo_shell_counter':
        this.spawnEnergyShell(x, y + 1.05, 0.15, '#a3e635', '#78350f', 1.55, 0.5, 0.88);
        this.spawnShockwave(x, y + 0.14, 0, '#a3e635', 2.4, 0.48, true);
        break;
      case 'avo_earth_stomp':
        this.spawnShockwave(x, y + 0.14, 0, '#84cc16', 2.6, 0.5, true);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.spawnBasic('shard', x + Math.cos(a) * 0.8, y + 0.3, 0.2, Math.cos(a) * 9, 5 + Math.random() * 9, (Math.random() - 0.5) * 4, 0.62, i % 2 === 0 ? '#57534e' : '#713f12', 0.95, 0, 12, { gravity: 24 });
        }
        break;
      case 'avo_orbit_pits':
        for (let i = 0; i < 3; i++) {
          this.spawnOrbitPit(x, y + 1.1, 1.85, (i / 3) * Math.PI * 2, 0.62);
        }
        this.spawnShockwave(x, y + 0.95, 0.3, '#a16207', 1.5, 0.4);
        break;
      case 'avo_vine_whip':
        this.spawnBasic('vine', x + facing * 0.3, y + 0.75, 0.35, facing * 2.5, 0.4, 0, 0.42, '#4ade80', facing === 1 ? 1.0 : -1.0);
        for (let i = 0; i < 6; i++) {
          this.spawnBasic('leaf_petal', x + facing * (1.2 + i * 0.55), y + 1.1 + (Math.random() - 0.5) * 0.5, 0.4, facing * 6, 3, 0, 0.45, '#86efac', 1.1, Math.random(), 11);
        }
        break;
      case 'avo_emerald_slam':
        this.spawnShockwave(x + facing * 1.5, y + 0.14, 0, '#22c55e', 2.4, 0.5, true);
        this.spawnEnergyShell(x + facing * 1.5, y + 0.8, 0.18, '#22c55e', '#fde047', 1.35, 0.42);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI;
          this.spawnBasic('crystal', x + facing * 1.5 + Math.cos(a) * 1.2, y + 0.45, 0.25, Math.cos(a) * 3, 4 + Math.random() * 5, 0, 0.46, '#4ade80', 0.85, (Math.random() - 0.5) * 0.6);
        }
        break;
      case 'avo_root_upper':
        this.spawnBeam(x + facing * 1.2, y + 4.8, 0.15, '#84cc16', '#fde047', 0.95, 0.65, 0.48);
        for (let i = 0; i < 4; i++) {
          this.spawnBasic('crystal', x + facing * (1.0 + i * 0.3), y + 0.8 + i * 0.7, 0.35, facing * 2, 10, 0, 0.48, i % 2 === 0 ? '#4ade80' : '#a16207', 1.05, (i - 1.5) * 0.25);
        }
        break;
      case 'avo_meteor_drop':
        this.spawnEnergyShell(x + facing * 0.5, y + 0.9, 0.2, '#eab308', '#84cc16', 1.7, 0.48);
        this.spawnShockwave(x + facing * 0.5, y + 0.14, 0, '#eab308', 2.8, 0.56, true);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.spawnBasic('shard', x + facing * 0.5, y + 0.45, 0.2, Math.cos(a) * 11, 5 + Math.random() * 9, (Math.random() - 0.5) * 4, 0.6, '#713f12', 1.0, 0, 12, { gravity: 24 });
        }
        break;
      case 'avo_guac_vortex':
        this.spawnVortex(x, y + 2.4, 0.18, '#84cc16', '#facc15', 1.32, 0.68);
        this.spawnShockwave(x, y + 0.14, 0, '#84cc16', 2.6, 0.58, true);
        for (let i = 0; i < 10; i++) {
          this.spawnBasic('leaf_petal', x + (Math.random() - 0.5) * 2.2, y + 0.8 + Math.random() * 2.8, 0.38, (Math.random() - 0.5) * 7, 6 + Math.random() * 4, 0, 0.55, '#4ade80', 1.25, Math.random(), 12);
        }
        break;
      case 'avo_seed_shrapnel':
        this.spawnEnergyShell(x, y + 1.3, 0.18, '#f59e0b', '#78350f', 1.9, 0.54);
        this.spawnShockwave(x, y + 1.3, 0.45, '#fbbf24', 2.6, 0.5);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.spawnBasic('crystal', x + Math.cos(a) * 0.9, y + 1.3 + Math.sin(a) * 0.9, 0.35, Math.cos(a) * 13, Math.sin(a) * 13, 0, 0.46, '#f59e0b', 0.82, a - Math.PI * 0.5);
        }
        break;
      case 'avo_botanical_dome':
        this.spawnEnergyShell(x, y + 1.25, 0.16, '#4ade80', '#fde047', 2.08, 0.72, 0.9);
        this.spawnShockwave(x, y + 0.14, 0, '#4ade80', 2.9, 0.6, true);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.spawnBasic('leaf_petal', x + Math.cos(a) * 1.5, y + 1.2 + Math.sin(a) * 1.1, 0.42, Math.cos(a) * 5, Math.sin(a) * 4, 0, 0.58, '#86efac', 1.35, a, 9);
        }
        break;
      case 'avo_triple_cannon':
        for (let i = 0; i < 3; i++) {
          this.spawnShockwave(x + facing * (1.1 + i * 0.4), y + 1.3, 0.36, '#b45309', 1.15, 0.3);
          this.spawnBasic('dust', x + facing * (1.0 + i * 0.35), y + 1.25, 0.3, facing * 5, 1.5, 0, 0.38, '#a3e635', 0.9);
        }
        break;
      case 'avo_fissure_cross':
        this.spawnBasic('cross', x + facing * 1.7, y + 1.25, 0.44, 0, 0, 0, 0.58, '#10b981', 1.38, 0.74);
        this.spawnBasic('cross', x + facing * 1.7, y + 1.25, 0.48, 0, 0, 0, 0.58, '#a3e635', 1.38, -0.74);
        this.spawnShockwave(x + facing * 1.7, y + 0.14, 0, '#34d399', 2.7, 0.56, true);
        break;
      case 'avo_titan_burst':
        this.spawnEnergyShell(x, y + 1.45, 0.15, '#facc15', '#22c55e', 2.35, 0.76, 0.98);
        this.spawnBeam(x, y + 8.0, 0.1, '#22c55e', '#fef08a', 1.35, 1.0, 0.65);
        this.spawnShockwave(x, y + 0.14, 0, '#facc15', 3.4, 0.66, true);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          this.spawnBasic('crystal', x + Math.cos(a) * 1.5, y + 1.2 + Math.sin(a) * 0.6, 0.38, Math.cos(a) * 10, 4 + Math.abs(Math.sin(a)) * 8, 0, 0.58, i % 2 === 0 ? '#facc15' : '#4ade80', 1.15, a - Math.PI * 0.5);
        }
        break;

      default:
        this.spawnShockwave(x, y + 1.0, 0.38, color, 1.3, 0.3);
        break;
    }
  }

  handleEvents(events: SimEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'skill_cast') {
        this.spawnSkillCastVfx(ev.vfxStyle, ev.x, ev.y, ev.facing, ev.color);
      } else if (ev.type === 'hit') {
        const count = ev.blocked ? 5 : ev.impact === 'super' ? 20 : ev.impact === 'heavy' ? 12 : 7;
        const speedBase = ev.impact === 'super' ? 18 : ev.impact === 'heavy' ? 13 : 9;
        for (let i = 0; i < count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = speedBase * (0.45 + Math.random() * 0.85);
          this.spawnBasic(
            ev.impact === 'super' && i % 3 === 0 ? 'star' : 'spark',
            ev.x,
            ev.y,
            0.35,
            Math.cos(ang) * spd + ev.dirX * 3,
            Math.sin(ang) * spd + ev.dirY * 3,
            (Math.random() - 0.5) * 5,
            0.22 + Math.random() * 0.16,
            ev.blocked ? '#7dd3fc' : ev.color,
            ev.impact === 'super' ? 1.25 : 0.82,
            0,
            10,
            { gravity: 14 }
          );
        }
        this.spawnShockwave(ev.x, ev.y, 0.44, ev.blocked ? '#38bdf8' : ev.color, ev.impact === 'super' ? 1.95 : ev.impact === 'heavy' ? 1.25 : 0.8, ev.impact === 'super' ? 0.38 : 0.24);
      } else if (ev.type === 'explosion') {
        this.spawnEnergyShell(ev.x, ev.y, 0.2, '#f97316', '#fde047', 1.9, 0.5);
        this.spawnShockwave(ev.x, ev.y, 0.45, '#facc15', 2.4, 0.44);
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 8 + Math.random() * 16;
          this.spawnBasic('spark', ev.x, ev.y, 0.3, Math.cos(a) * spd, Math.sin(a) * spd, (Math.random() - 0.5) * 6, 0.42, i % 2 === 0 ? '#ff5722' : '#fde047', 1.35, 0, 8, { gravity: 14 });
        }
      } else if (ev.type === 'item_use' || ev.type === 'item_pickup') {
        const c = ITEM_COLORS[ev.itemType];
        this.spawnShockwave(ev.x, ev.y, 0.35, c, 1.1, 0.3);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          this.spawnBasic('star', ev.x, ev.y, 0.25, Math.cos(a) * 7, Math.sin(a) * 7, 0, 0.3, c, 0.65, 0, 10);
        }
      } else if (ev.type === 'jump') {
        if (ev.doubleJump) {
          this.spawnShockwave(ev.x, ev.y + 0.08, 0, '#fde68a', 0.95, 0.26, true);
        } else {
          for (let i = -1; i <= 1; i += 2) {
            this.spawnBasic('dust', ev.x + i * 0.3, ev.y + 0.08, 0, i * 2.2, 0.7, 0, 0.24, '#f1f5f9', 0.56);
          }
        }
      } else if (ev.type === 'land') {
        for (let i = -1; i <= 1; i += 2) {
          this.spawnBasic('dust', ev.x + i * 0.38, ev.y + 0.06, 0, i * 3.8, 0.8, 0, 0.24, '#e2e8f0', 0.62);
        }
      } else if (ev.type === 'dash') {
        for (let i = 0; i < 4; i++) {
          this.spawnBasic('dust', ev.x, ev.y + (Math.random() - 0.5) * 0.45, 0, -ev.dir * (3 + Math.random() * 4), 0.5, 0, 0.22, '#f8fafc', 0.52);
        }
      } else if (ev.type === 'guard_break') {
        this.spawnShockwave(ev.x, ev.y, 0.5, '#38bdf8', 2.2, 0.42);
      } else if (ev.type === 'ko') {
        this.spawnBeam(ev.x, ev.y, 0, ev.color, '#ffffff', 1.45, 1.25, 0.72);
        this.spawnShockwave(ev.x, ev.y, 0.3, '#ffffff', 2.8, 0.54);
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 10 + Math.random() * 18;
          this.spawnBasic('star', ev.x, ev.y, 0.2, Math.cos(a) * spd, Math.sin(a) * spd, 0, 0.48, ev.color, 1.0, 0, 12);
        }
      } else if (ev.type === 'projectile_spawn') {
        if (ev.color !== '#ffca28') {
          this.spawnShockwave(ev.x, ev.y, 0.25, ev.color, 0.65, 0.18);
        }
      } else if (ev.type === 'projectile_bounce') {
        if (ev.visualVariant === 'static_hop') {
          this.staticHopVfx.onBounce(ev.projId, ev.x, ev.y, ev.bounceIndex);
        } else {
          this.spawnShockwave(ev.x, ev.y + 0.06, 0, ev.color, 0.85, 0.24, true);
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

  update(
    dt: number,
    projectiles: ProjectileSnapshot[],
    items: ItemSnapshot[],
    timeSec: number,
    getGroundY: (x: number, y: number) => number = () => 0
  ): void {
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.obj);
        p.obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            (child.material as THREE.Material).dispose();
          }
        });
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
        if (p.kind === 'spark') {
          p.obj.scale.setScalar(sc * ratio);
        } else if (p.kind === 'bolt') {
          p.obj.scale.x = sc * (0.4 + ratio * 0.6);
        } else if (p.kind === 'cross') {
          p.obj.scale.y = sc * (0.7 + progress * 0.6);
        } else if (p.kind === 'cloud' || p.kind === 'dust') {
          p.obj.scale.setScalar(sc * (0.85 + progress * 0.45));
        } else if (p.kind === 'helix') {
          p.obj.scale.setScalar(sc * (1 + progress * 0.8));
        }
        p.obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const m = child.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
            if ('transparent' in m && m.transparent) {
              m.opacity = p.kind === 'dust' ? ratio * 0.48 : p.kind === 'cloud' ? ratio * 0.92 : ratio * 0.95;
            }
          }
        });
      }
      alive.push(p);
    }
    this.particles = alive;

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
      if (proj.visualVariant) continue;
      activeProj.add(proj.id);
      let obj = this.projMeshes.get(proj.id);
      if (!obj) {
        if (proj.shape === 'cloud') {
          const mat = new THREE.MeshStandardMaterial({
            color: proj.color,
            emissive: proj.color,
            emissiveIntensity: 0.28,
            roughness: 0.85,
            metalness: 0.02,
          });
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
          const mat = new THREE.MeshStandardMaterial({
            color: proj.color,
            emissive: isPit ? '#3d1c07' : proj.color,
            emissiveIntensity: isPit ? 0.14 : 1.55,
            roughness: isPit ? 0.18 : 0.16,
            metalness: isPit ? 0.22 : 0.25,
          });
          obj = new THREE.Mesh(geo, mat);
        }
        this.projMeshes.set(proj.id, obj);
        this.group.add(obj);
      }
      obj.position.set(proj.x, proj.y, 0);
      if (proj.shape === 'bolt') {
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
        obj.traverse((c) => {
          if (c instanceof THREE.Mesh) (c.material as THREE.Material).dispose();
        });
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
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 1.15,
            roughness: 0.22,
            metalness: 0.55,
          })
        );
        core.scale.setScalar(0.42);
        g.add(core);
        const ring = new THREE.Mesh(
          this.itemRingGeo,
          new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 })
        );
        ring.rotation.x = Math.PI * 0.5;
        g.add(ring);
        this.itemMeshes.set(it.id, g);
        this.group.add(g);
      }
      g.position.set(it.x, it.y + 0.65 + Math.sin(timeSec * 4.5 + it.id) * 0.16, 0);
      g.rotation.y = timeSec * 2.2;
    }
    for (const [id, g] of this.itemMeshes.entries()) {
      if (!activeItems.has(id)) {
        this.group.remove(g);
        g.traverse((c) => {
          if (c instanceof THREE.Mesh) (c.material as THREE.Material).dispose();
        });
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
      p.obj.traverse((c) => {
        if (c instanceof THREE.Mesh) (c.material as THREE.Material).dispose();
      });
    }
    this.particles = [];
    this.clearEntities();
  }

  clearEntities(): void {
    this.staticHopVfx.clearEntities();
    this.bespokeProjMgr.clear();
    for (const obj of this.projMeshes.values()) {
      this.group.remove(obj);
      obj.traverse((c) => {
        if (c instanceof THREE.Mesh) (c.material as THREE.Material).dispose();
      });
    }
    this.projMeshes.clear();
    for (const g of this.itemMeshes.values()) {
      this.group.remove(g);
      g.traverse((c) => {
        if (c instanceof THREE.Mesh) (c.material as THREE.Material).dispose();
      });
    }
    this.itemMeshes.clear();
  }

  dispose(): void {
    this.clearAll();
    this.staticHopVfx.dispose();
    this.bespokeProjMgr.dispose();
    this.sparkGeo.dispose();
    this.ringGeo.dispose();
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
