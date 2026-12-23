import * as THREE from 'three';
import { ProjectileSnapshot } from '../../core/types';

/**
 * ★ Bespoke Standalone VFX Module: 皮卡丘 '1' — 靜電貼貼・電弧彈跳 (Static Hop Arc)
 *
 * 100% independent from Pikachu '13' (dipole/sky strike) and ZERO shared vfx.ts primitives!
 * Visual language: warm golden-amber (#ffca28 / #ffab00), cream-white core (#fff9db),
 * peach-ember cheek sparks (#ff6e40), fuzzy bristling static tufts, elastic squash-and-stretch,
 * ground cling filaments, and playful stamped static footprint ripples.
 *
 * 4 distinct lifecycle stages:
 * 1. Cheek-Rub Static Charge (spawnCast): twin cheek ionization tufts, converging static bristles,
 *    standing ground hair-sparks under Pikachu's feet, warm face PointLight, and flick-toss puff.
 * 2. Living Bouncing Static Fuzz Ball (syncProjectiles): custom GLSL vertex-displaced spiky fuzz
 *    core + 18 quivering fur-spike tufts + expressive dark bead eyes + orbiting dipole beads +
 *    damped spring squash-and-stretch + live ground-cling arc filaments + amber follow PointLight.
 * 3. Ground Bounce Cling Burst (onBounce): GLSL static footprint ripple decal + jumping fuzz sparks
 *    + bounce-squash impulse + warm contact flash.
 * 4. Sticky Hit Tether / Pop Dissipation (onExpire): jagged cling tether arc snapped onto hit target
 *    + buoyant floating golden static wisps that gently wiggle and dissolve.
 */

const ARC_RESEED_INTERVAL = 0.048;

interface RibbonSpec {
  start: THREE.Vector3;
  end: THREE.Vector3;
  segments: number;
  jitter: number;
  width: number;
  color: string;
  opacity: number;
  arch?: number;
}

function buildStaticArcRibbon(spec: RibbonSpec): THREE.Mesh {
  const { start, end, segments, jitter, width, color, opacity, arch = 0 } = spec;
  const pts: THREE.Vector3[] = [];
  const dir = new THREE.Vector3().subVectors(end, start);
  const perp = new THREE.Vector3(-dir.y, dir.x, 0);
  if (perp.lengthSq() < 0.0001) perp.set(1, 0, 0);
  perp.normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    const env = Math.sin(t * Math.PI);
    p.y += env * arch;
    if (i > 0 && i < segments) {
      const off = (Math.random() - 0.5) * 2 * jitter * (0.28 + 0.72 * env);
      const zOff = (Math.random() - 0.5) * jitter * 0.45 * env;
      p.addScaledVector(perp, off);
      p.z += zOff;
    }
    pts.push(p);
  }

  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const t = i / (pts.length - 1);
    const w = width * (0.35 + 0.65 * Math.sin(t * Math.PI));
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tang = new THREE.Vector3().subVectors(next, prev);
    const side = new THREE.Vector3(-tang.y, tang.x, 0);
    if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
    side.normalize();

    positions.push(
      p.x - side.x * w,
      p.y - side.y * w,
      p.z,
      p.x + side.x * w,
      p.y + side.y * w,
      p.z
    );
    if (i < pts.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

function clearRibbonGroup(g: THREE.Group): void {
  while (g.children.length > 0) {
    const ch = g.children[0];
    g.remove(ch);
    if (ch instanceof THREE.Mesh) {
      ch.geometry.dispose();
      (ch.material as THREE.Material).dispose();
    }
  }
}

/**
 * Custom GLSL Electrostatic Fuzz Core:
 * Vertex shader adds organic high-frequency spiky static trembling.
 * Fragment shader blends cream-white heart -> vivid golden amber -> copper-orange Fresnel crackle.
 */
function makeStaticFuzzCoreMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCharge: { value: 1.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uCharge;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalDir;

      void main() {
        vec3 n = normalize(position);
        float spike = sin(n.x * 13.0 + uTime * 24.0) * sin(n.y * 11.0 - uTime * 21.0) * cos(n.z * 12.0 + uTime * 19.0);
        float bristle = pow(max(0.0, spike), 1.6) * 0.14 * uCharge;
        vec3 displaced = position + n * bristle;
        vLocalDir = n;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uCharge;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalDir;

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float ndv = max(dot(normalize(vNormal), viewDir), 0.0);
        float fresnel = pow(1.0 - ndv, 2.0);
        float crackle = sin(vLocalDir.x * 18.0 + uTime * 34.0) * cos(vLocalDir.y * 16.0 - uTime * 29.0) * sin(vLocalDir.z * 17.0 + uTime * 26.0);
        float ridge = smoothstep(0.45, 0.85, abs(crackle));

        vec3 creamCore = vec3(1.0, 0.98, 0.82);
        vec3 warmGold = vec3(1.0, 0.80, 0.14);
        vec3 amberEdge = vec3(1.0, 0.42, 0.12);

        vec3 col = mix(creamCore, warmGold, smoothstep(0.2, 0.72, 1.0 - ndv));
        col = mix(col, amberEdge, fresnel * 0.72);
        col += vec3(1.0, 0.96, 0.75) * ridge * 0.65 * uCharge;

        float alpha = clamp(0.88 + fresnel * 0.12, 0.0, 1.0);
        gl_FragColor = vec4(col * (1.15 + fresnel * 0.55), alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
}

/**
 * Custom GLSL Static Bounce Footprint Ripple Decal:
 * Warm amber-white elastic double ring with short jagged static edge whiskers stamped on stone.
 */
function makeStaticFootprintMaterial(): THREE.ShaderMaterial {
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

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Wavy elastic static ripple
        float wobble = sin(ang * 9.0 + uProgress * 10.0) * 0.035 + sin(ang * 15.0 - uProgress * 16.0) * 0.018;
        float rOuter = mix(0.24, 0.88, pow(uProgress, 0.58)) + wobble;
        float rInner = mix(0.08, 0.56, pow(uProgress, 0.72)) - wobble * 0.5;

        float ringOuter = exp(-pow((r - rOuter) / 0.055, 2.0));
        float ringInner = exp(-pow((r - rInner) / 0.045, 2.0));

        // Crisp spiky radial static whiskers sticking off outer ring
        float spoke = pow(max(0.0, abs(sin(ang * 7.0 + uProgress * 3.0))), 10.0);
        float whiskers = spoke * smoothstep(rOuter - 0.05, rOuter + 0.02, r) * smoothstep(rOuter + 0.24, rOuter + 0.04, r);

        float fade = 1.0 - smoothstep(0.32, 1.0, uProgress);
        float flash = exp(-r * r * 12.0) * (1.0 - smoothstep(0.0, 0.25, uProgress));

        vec3 col = mix(vec3(1.0, 0.62, 0.14), vec3(1.0, 0.96, 0.72), clamp(ringOuter + flash, 0.0, 1.0));
        float alpha = clamp((ringOuter * 0.95 + ringInner * 0.62 + whiskers * 0.8 + flash * 0.85) * fade, 0.0, 1.0);
        gl_FragColor = vec4(col * 1.45, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

// ── Stage 1: Cheek-Rub Charge Cast Instance ──────────────────────────────────
interface ChargeBurstInstance {
  group: THREE.Group;
  age: number;
  duration: number;
  originX: number;
  groundY: number;
  facing: 1 | -1;
  released: boolean;
  reseedTimer: number;
  cheekOrbL: THREE.Mesh;
  cheekOrbR: THREE.Mesh;
  light: THREE.PointLight;
  arcGroup: THREE.Group;
  bristles: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; targetX: number; targetY: number; phase: number }[];
  floorHairs: THREE.Mesh[];
  releaseSparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number }[];
  disposables: { dispose: () => void }[];
}

// ── Stage 2: Living Bouncing Static Fuzz Ball Visual ─────────────────────────
interface StaticBallVisual {
  id: number;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  coreMat: THREE.ShaderMaterial;
  spikes: { mesh: THREE.Mesh; dir: THREE.Vector3; baseLen: number; phase: number }[];
  eyeGroup: THREE.Group;
  orbitBeadA: THREE.Mesh;
  orbitBeadB: THREE.Mesh;
  arcGroup: THREE.Group;
  light: THREE.PointLight;
  lastBounceCount: number;
  squashAmount: number;
  squashVel: number;
  reseedTimer: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  disposables: { dispose: () => void }[];
}

// ── Stage 3: Bounce Footprint Decal + Jump Sparks ────────────────────────────
interface BounceBurstInstance {
  group: THREE.Group;
  age: number;
  duration: number;
  decalMat: THREE.ShaderMaterial;
  light: THREE.PointLight;
  sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; rot: number }[];
  floorY: number;
  disposables: { dispose: () => void }[];
}

// ── Stage 4: Sticky Hit Tether / Pop Dissipation Wisps ───────────────────────
interface PopBurstInstance {
  group: THREE.Group;
  age: number;
  duration: number;
  hitTarget: boolean;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  reseedTimer: number;
  tetherGroup: THREE.Group;
  light: THREE.PointLight;
  wisps: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; phase: number; baseScale: number }[];
  disposables: { dispose: () => void }[];
}

export class PikachuStaticHopVfxManager {
  readonly group = new THREE.Group();

  private charges: ChargeBurstInstance[] = [];
  private balls = new Map<number, StaticBallVisual>();
  private bounces: BounceBurstInstance[] = [];
  private pops: PopBurstInstance[] = [];

  // Shared immutable base geometries owned exclusively by this module
  private coreGeo = new THREE.IcosahedronGeometry(0.46, 3);
  private spikeGeo = new THREE.ConeGeometry(0.085, 0.34, 5);
  private beadGeo = new THREE.OctahedronGeometry(0.085, 0);
  private eyeGeo = new THREE.SphereGeometry(0.068, 10, 8);
  private glintGeo = new THREE.SphereGeometry(0.025, 6, 6);
  private decalGeo = new THREE.PlaneGeometry(2.1, 2.1);
  private wispGeo = new THREE.OctahedronGeometry(0.095, 0);

  constructor() {
    this.spikeGeo.translate(0, 0.14, 0);
  }

  /** Trigger Stage 1: Cheek-Rub Static Charge & Flick-Toss release puff. */
  spawnCast(originX: number, groundY: number, facing: 1 | -1): void {
    const g = new THREE.Group();
    const disposables: { dispose: () => void }[] = [];

    const cheekMat = new THREE.MeshBasicMaterial({
      color: '#ff9e40',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(cheekMat);

    const cheekOrbL = new THREE.Mesh(this.beadGeo, cheekMat);
    const cheekOrbR = new THREE.Mesh(this.beadGeo, cheekMat);
    cheekOrbL.position.set(originX + facing * 0.25, groundY + 1.48, 0.38);
    cheekOrbR.position.set(originX + facing * 0.25, groundY + 1.48, -0.22);
    g.add(cheekOrbL, cheekOrbR);

    // 10 converging static bristles pulled into Pikachu's cupped paws
    const bristles: ChargeBurstInstance['bristles'] = [];
    const targetX = originX + facing * 0.72;
    const targetY = groundY + 1.05;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const dist = 1.05 + Math.random() * 0.45;
      const bMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ff6e40' : '#fff3a1',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.spikeGeo, bMat);
      m.scale.set(0.45, 0.85, 0.45);
      const bx = targetX + Math.cos(ang) * dist;
      const by = targetY + Math.sin(ang) * dist * 0.8;
      const bz = (Math.random() - 0.5) * 0.65;
      m.position.set(bx, by, bz);
      g.add(m);
      bristles.push({ mesh: m, baseX: bx, baseY: by, baseZ: bz, targetX, targetY, phase: ang });
      disposables.push(bMat);
    }

    // 8 standing static floor hairs bristling straight up around Pikachu's feet
    const floorHairs: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const hMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ffd54f' : '#fff9db',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const hair = new THREE.Mesh(this.spikeGeo, hMat);
      hair.position.set(originX + Math.cos(ang) * 0.75, groundY + 0.02, Math.sin(ang) * 0.42);
      hair.scale.set(0.32, 0.9 + Math.random() * 0.65, 0.32);
      hair.rotation.z = Math.cos(ang) * -0.18;
      g.add(hair);
      floorHairs.push(hair);
      disposables.push(hMat);
    }

    const arcGroup = new THREE.Group();
    g.add(arcGroup);

    const light = new THREE.PointLight('#ffca28', 0, 7.2, 1.8);
    light.position.set(originX + facing * 0.6, groundY + 1.25, 0.9);
    g.add(light);

    this.group.add(g);
    this.charges.push({
      group: g,
      age: 0,
      duration: 0.48,
      originX,
      groundY,
      facing,
      released: false,
      reseedTimer: 0,
      cheekOrbL,
      cheekOrbR,
      light,
      arcGroup,
      bristles,
      floorHairs,
      releaseSparks: [],
      disposables,
    });
  }

  private createStaticBallVisual(proj: ProjectileSnapshot): StaticBallVisual {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    const disposables: { dispose: () => void }[] = [];

    const coreMat = makeStaticFuzzCoreMaterial();
    const core = new THREE.Mesh(this.coreGeo, coreMat);
    bodyGroup.add(core);
    disposables.push(coreMat);

    // 18 radial bristling static fur tufts (Fibonacci sphere distribution)
    const spikes: StaticBallVisual['spikes'] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const tuftGoldMat = new THREE.MeshStandardMaterial({
      color: '#ffd54f',
      emissive: '#ffab00',
      emissiveIntensity: 1.15,
      roughness: 0.42,
      metalness: 0.08,
    });
    const tuftTipMat = new THREE.MeshStandardMaterial({
      color: '#fff9c4',
      emissive: '#ffd54f',
      emissiveIntensity: 1.65,
      roughness: 0.25,
      metalness: 0.12,
    });
    disposables.push(tuftGoldMat, tuftTipMat);

    for (let i = 0; i < 18; i++) {
      const y = 1 - (i / 17) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const dir = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
      const mesh = new THREE.Mesh(this.spikeGeo, i % 3 === 0 ? tuftTipMat : tuftGoldMat);
      mesh.position.copy(dir).multiplyScalar(0.36);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const baseLen = 0.85 + (i % 4) * 0.2;
      mesh.scale.set(1.05, baseLen, 0.82);
      bodyGroup.add(mesh);
      spikes.push({ mesh, dir, baseLen, phase: i * 1.13 });
    }

    // Playful tiny glossy mischievous eyes matching our bespoke 1.png skill icon!
    const eyeGroup = new THREE.Group();
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1c1206', roughness: 0.12, metalness: 0.35 });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#fffde7' });
    disposables.push(eyeMat, glintMat);

    for (const side of [-1, 1]) {
      const e = new THREE.Mesh(this.eyeGeo, eyeMat);
      e.position.set(side * 0.145, 0.08, 0.44);
      e.scale.set(0.85, 1.15, 0.65);
      e.rotation.z = side * -0.22;
      const glint = new THREE.Mesh(this.glintGeo, glintMat);
      glint.position.set(-side * 0.015, 0.028, 0.036);
      e.add(glint);
      eyeGroup.add(e);
    }
    bodyGroup.add(eyeGroup);

    // Twin orbiting static dipole spark beads
    const orbitMatA = new THREE.MeshBasicMaterial({
      color: '#fff9db',
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.95,
    });
    const orbitMatB = new THREE.MeshBasicMaterial({
      color: '#ff9e40',
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.92,
    });
    const orbitBeadA = new THREE.Mesh(this.beadGeo, orbitMatA);
    const orbitBeadB = new THREE.Mesh(this.beadGeo, orbitMatB);
    orbitBeadA.scale.setScalar(0.9);
    orbitBeadB.scale.setScalar(0.75);
    root.add(orbitBeadA, orbitBeadB);
    disposables.push(orbitMatA, orbitMatB);

    const arcGroup = new THREE.Group();
    root.add(arcGroup);

    // Soft dynamic warm amber PointLight illuminating the stone beneath the bouncing ball
    const light = new THREE.PointLight('#ffbe3b', 3.0, 6.2, 1.7);
    light.position.set(0, -0.1, 0.55);
    root.add(light);

    root.position.set(proj.x, proj.y, 0.12);
    this.group.add(root);

    return {
      id: proj.id,
      root,
      bodyGroup,
      coreMat,
      spikes,
      eyeGroup,
      orbitBeadA,
      orbitBeadB,
      arcGroup,
      light,
      lastBounceCount: proj.bounceCount ?? 0,
      squashAmount: -0.35, // initial elastic pop out of Pikachu's paw!
      squashVel: 0,
      reseedTimer: 0,
      x: proj.x,
      y: proj.y,
      vx: proj.vx,
      vy: proj.vy,
      radius: proj.radius,
      disposables,
    };
  }

  /** Sync living bouncing static-fuzz ball visuals directly from authoritative ProjectileSnapshots. */
  syncProjectiles(
    projectiles: ProjectileSnapshot[],
    getGroundY: (x: number, y: number) => number,
    dt: number,
    timeSec: number
  ): void {
    const aliveIds = new Set<number>();

    for (const p of projectiles) {
      if (p.visualVariant !== 'static_hop') continue;
      aliveIds.add(p.id);

      let vis = this.balls.get(p.id);
      if (!vis) {
        vis = this.createStaticBallVisual(p);
        this.balls.set(p.id, vis);
      }

      vis.x = p.x;
      vis.y = p.y;
      vis.vx = p.vx;
      vis.vy = p.vy;
      vis.radius = p.radius;
      vis.root.position.set(p.x, p.y, 0.12);

      // Trigger extra spring squash if snapshot bounceCount advanced (also handles rollback sync!)
      const bCount = p.bounceCount ?? 0;
      if (bCount > vis.lastBounceCount) {
        vis.lastBounceCount = bCount;
        vis.squashAmount = 0.58;
        vis.squashVel = 0;
      }

      // Damped harmonic spring back to round (plus subtle flight stretch along vy)
      const springK = 220;
      const dampC = 14;
      const targetSquash = THREE.MathUtils.clamp(-Math.abs(p.vy) * 0.015, -0.22, 0.0);
      const accel = (targetSquash - vis.squashAmount) * springK - vis.squashVel * dampC;
      vis.squashVel += accel * dt;
      vis.squashAmount = THREE.MathUtils.clamp(vis.squashAmount + vis.squashVel * dt, -0.42, 0.68);

      const baseScale = p.radius * 1.12;
      const sx = baseScale * (1 + vis.squashAmount * 0.68);
      const sy = baseScale * (1 - vis.squashAmount * 0.58);
      const sz = baseScale * (1 + vis.squashAmount * 0.48);
      vis.bodyGroup.scale.set(sx, sy, sz);

      // Lean body playfully along motion direction while keeping eyes forward
      const tilt = THREE.MathUtils.clamp(p.vx * -0.025, -0.38, 0.38);
      vis.bodyGroup.rotation.z = tilt;
      vis.eyeGroup.rotation.y = p.vx >= 0 ? 0.36 : -0.36;

      // Update GLSL core shader uniforms
      vis.coreMat.uniforms.uTime.value = timeSec;
      vis.coreMat.uniforms.uCharge.value = 0.9 + Math.min(0.6, bCount * 0.18);

      // Quiver bristling fur tufts dynamically opposite velocity
      for (const sp of vis.spikes) {
        const flutter = Math.sin(timeSec * 28 + sp.phase) * 0.24;
        sp.mesh.scale.y = sp.baseLen * (1 + flutter);
      }

      // Orbiting dipole beads
      const orbAngA = timeSec * 11.5 + p.id;
      const orbAngB = -timeSec * 14.2 + p.id * 1.7;
      const oRad = p.radius * 1.18;
      vis.orbitBeadA.position.set(Math.cos(orbAngA) * oRad, Math.sin(orbAngA) * oRad * 0.65, Math.sin(orbAngA) * oRad * 0.5);
      vis.orbitBeadB.position.set(Math.cos(orbAngB) * oRad * 0.92, Math.sin(orbAngB) * oRad, Math.cos(orbAngB) * oRad * 0.45);

      // Brighten follow light near bounces
      const floorY = getGroundY(p.x, p.y);
      const distToFloor = Math.max(0, p.y - floorY);
      vis.light.intensity = 2.6 + Math.max(0, vis.squashAmount) * 7.5 + (distToFloor < 1.2 ? 1.8 : 0);

      // Regenerate crackling surface micro-arcs & live ground-cling filaments every 48ms
      vis.reseedTimer += dt;
      if (vis.reseedTimer >= ARC_RESEED_INTERVAL) {
        vis.reseedTimer = 0;
        clearRibbonGroup(vis.arcGroup);

        // 2 snappy surface arcs crawling across the static fuzz shell
        for (let i = 0; i < 2; i++) {
          const a1 = Math.random() * Math.PI * 2;
          const a2 = a1 + 1.4 + Math.random() * 1.2;
          const r = p.radius * 0.72;
          vis.arcGroup.add(
            buildStaticArcRibbon({
              start: new THREE.Vector3(Math.cos(a1) * r, Math.sin(a1) * r, 0.28),
              end: new THREE.Vector3(Math.cos(a2) * r, Math.sin(a2) * r, 0.28),
              segments: 6,
              jitter: 0.22,
              width: 0.045,
              color: i === 0 ? '#fffde7' : '#ffab00',
              opacity: 0.92,
              arch: 0.14,
            })
          );
        }

        // ★ Live Ground Cling Arcs when hopping low above the stone arena!
        if (distToFloor < 1.95) {
          const localFloorY = floorY - p.y + 0.04;
          const arcCount = distToFloor < 0.95 ? 3 : 2;
          for (let i = 0; i < arcCount; i++) {
            const xSpread = (i - (arcCount - 1) * 0.5) * 0.42;
            vis.arcGroup.add(
              buildStaticArcRibbon({
                start: new THREE.Vector3(xSpread * 0.5, -p.radius * 0.35, 0.14),
                end: new THREE.Vector3(xSpread + (Math.random() - 0.5) * 0.35, localFloorY, 0.1),
                segments: 7,
                jitter: 0.18,
                width: 0.052 - i * 0.008,
                color: i === 0 ? '#ffffff' : '#ffca28',
                opacity: 0.92 * (1 - distToFloor / 2.2),
              })
            );
          }
        }
      }
    }

    // Dispose balls no longer present in snapshots
    for (const [id, vis] of this.balls.entries()) {
      if (!aliveIds.has(id)) {
        this.disposeBall(vis);
        this.balls.delete(id);
      }
    }
  }

  /** Trigger Stage 3: Ground Bounce Cling Burst & Elastic Static Footprint Ripple. */
  onBounce(projId: number, x: number, y: number, bounceIndex: number): void {
    const ball = this.balls.get(projId);
    if (ball) {
      ball.squashAmount = 0.62;
      ball.squashVel = 0;
      ball.lastBounceCount = bounceIndex;
    }

    const g = new THREE.Group();
    const disposables: { dispose: () => void }[] = [];

    const decalMat = makeStaticFootprintMaterial();
    const decal = new THREE.Mesh(this.decalGeo, decalMat);
    decal.rotation.x = -Math.PI * 0.5;
    decal.position.set(x, y + 0.04, 0.02);
    const sc = 0.92 + bounceIndex * 0.16;
    decal.scale.setScalar(sc);
    g.add(decal);
    disposables.push(decalMat);

    const light = new THREE.PointLight('#ffd54f', 7.2, 6.8, 1.8);
    light.position.set(x, y + 0.55, 0.9);
    g.add(light);

    const sparks: BounceBurstInstance['sparks'] = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ff7043' : i % 2 === 0 ? '#fff9db' : '#ffca28',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.spikeGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.08, (Math.random() - 0.5) * 0.3);
      m.scale.set(0.55, 0.85 + Math.random() * 0.5, 0.55);
      g.add(m);
      const ang = (i / 8) * Math.PI + (Math.random() - 0.5) * 0.28;
      const spd = 2.8 + Math.random() * 4.4;
      sparks.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.8 + Math.sin(ang) * spd * 0.9,
        vz: (Math.random() - 0.5) * 2.2,
        rot: (Math.random() - 0.5) * 16,
      });
      disposables.push(mat);
    }

    this.group.add(g);
    this.bounces.push({
      group: g,
      age: 0,
      duration: 0.68,
      decalMat,
      light,
      sparks,
      floorY: y + 0.04,
      disposables,
    });
  }

  /** Trigger Stage 4: Sticky Hit Tether (if hit enemy) or Playful Fuzz Pop Dissipation. */
  onExpire(
    projId: number,
    x: number,
    y: number,
    hitTarget: boolean,
    targetX?: number,
    targetY?: number
  ): void {
    const ball = this.balls.get(projId);
    if (ball) {
      this.disposeBall(ball);
      this.balls.delete(projId);
    }

    const g = new THREE.Group();
    const disposables: { dispose: () => void }[] = [];
    const tetherGroup = new THREE.Group();
    g.add(tetherGroup);

    const light = new THREE.PointLight(hitTarget ? '#ff9100' : '#ffd54f', hitTarget ? 9.5 : 4.2, hitTarget ? 8.5 : 5.0, 1.7);
    light.position.set(x, y, 0.95);
    g.add(light);

    const wisps: PopBurstInstance['wisps'] = [];
    const count = hitTarget ? 14 : 10;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ff6e40' : i % 2 === 0 ? '#fffde7' : '#ffca28',
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(i % 2 === 0 ? this.wispGeo : this.spikeGeo, mat);
      m.position.set(x, y, 0.16);
      const baseScale = hitTarget ? 0.85 + Math.random() * 0.55 : 0.62 + Math.random() * 0.38;
      m.scale.setScalar(baseScale);
      g.add(m);
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = hitTarget ? 4.2 + Math.random() * 5.2 : 1.6 + Math.random() * 2.8;
      wisps.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + (hitTarget ? 1.8 : 2.6),
        vz: (Math.random() - 0.5) * 2.4,
        phase: Math.random() * Math.PI * 2,
        baseScale,
      });
      disposables.push(mat);
    }

    this.group.add(g);
    this.pops.push({
      group: g,
      age: 0,
      duration: hitTarget ? 0.56 : 0.62,
      hitTarget,
      startX: x,
      startY: y,
      targetX: targetX ?? x + 0.6,
      targetY: targetY ?? y + 0.4,
      reseedTimer: ARC_RESEED_INTERVAL,
      tetherGroup,
      light,
      wisps,
      disposables,
    });
  }

  update(dt: number, timeSec: number): void {
    // ── Update Stage 1 Cast Charge Effects ────────────────────────────────
    const aliveCharges: ChargeBurstInstance[] = [];
    for (const c of this.charges) {
      c.age += dt;
      if (c.age >= c.duration) {
        this.group.remove(c.group);
        clearRibbonGroup(c.arcGroup);
        c.disposables.forEach((d) => d.dispose());
        continue;
      }
      const p = c.age / c.duration;
      const chargePeak = p < 0.42 ? p / 0.42 : Math.max(0, 1 - (p - 0.42) / 0.58);

      // Pulse twin cheek ionization sparks during cheek rub
      const cheekPulse = 0.75 + Math.sin(timeSec * 46) * 0.42;
      c.cheekOrbL.scale.setScalar(chargePeak * cheekPulse * 1.45);
      c.cheekOrbR.scale.setScalar(chargePeak * cheekPulse * 1.35);
      c.light.intensity = chargePeak * 5.2;

      // Converge static bristles toward cupped paws before flick-release
      for (const b of c.bristles) {
        const pull = Math.min(1, p * 2.1);
        b.mesh.position.set(
          THREE.MathUtils.lerp(b.baseX, b.targetX, pull) + Math.sin(timeSec * 30 + b.phase) * 0.06,
          THREE.MathUtils.lerp(b.baseY, b.targetY, pull) + Math.cos(timeSec * 28 + b.phase) * 0.06,
          b.baseZ
        );
        b.mesh.rotation.z = timeSec * 14 + b.phase;
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - pull) * 0.9;
      }

      // Standing floor static hairs wiggle upward & fade smoothly
      for (const h of c.floorHairs) {
        h.scale.y = (0.7 + chargePeak * 0.9) * (0.85 + Math.sin(timeSec * 38 + h.position.x * 5) * 0.25);
        (h.material as THREE.MeshBasicMaterial).opacity = chargePeak * 0.75;
      }

      // Live cheek-to-paw micro-arcs
      c.reseedTimer += dt;
      if (c.reseedTimer >= ARC_RESEED_INTERVAL && p < 0.55) {
        c.reseedTimer = 0;
        clearRibbonGroup(c.arcGroup);
        const cheekPos = new THREE.Vector3(c.originX + c.facing * 0.28, c.groundY + 1.48, 0.36);
        const pawPos = new THREE.Vector3(c.originX + c.facing * 0.72, c.groundY + 1.05, 0.22);
        c.arcGroup.add(
          buildStaticArcRibbon({
            start: cheekPos,
            end: pawPos,
            segments: 6,
            jitter: 0.16,
            width: 0.042,
            color: '#fff9db',
            opacity: 0.9,
          })
        );
        c.arcGroup.add(
          buildStaticArcRibbon({
            start: new THREE.Vector3(c.originX - c.facing * 0.2, c.groundY + 0.12, 0.18),
            end: new THREE.Vector3(c.originX + c.facing * 0.5, c.groundY + 0.92, 0.18),
            segments: 7,
            jitter: 0.2,
            width: 0.036,
            color: '#ffca28',
            opacity: 0.72,
          })
        );
      } else if (p >= 0.55) {
        clearRibbonGroup(c.arcGroup);
      }

      // Spawn directional flick-toss burst at launch moment (~0.18s)
      if (!c.released && c.age >= 0.18) {
        c.released = true;
        for (let i = 0; i < 6; i++) {
          const sm = new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#fffde7' : '#ffab00',
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const s = new THREE.Mesh(this.wispGeo, sm);
          s.position.set(c.originX + c.facing * 0.85, c.groundY + 1.08, 0.2);
          s.scale.setScalar(0.65);
          c.group.add(s);
          c.disposables.push(sm);
          c.releaseSparks.push({
            mesh: s,
            vx: c.facing * (4.5 + Math.random() * 4.5),
            vy: 2.0 + Math.random() * 4.2,
            vz: (Math.random() - 0.5) * 2.2,
          });
        }
      }

      for (const rs of c.releaseSparks) {
        rs.vy -= 14 * dt;
        rs.mesh.position.x += rs.vx * dt;
        rs.mesh.position.y += rs.vy * dt;
        rs.mesh.position.z += rs.vz * dt;
        const rFade = Math.max(0, 1 - (c.age - 0.18) / (c.duration - 0.18));
        (rs.mesh.material as THREE.MeshBasicMaterial).opacity = rFade;
        rs.mesh.scale.setScalar(0.65 * rFade);
      }

      aliveCharges.push(c);
    }
    this.charges = aliveCharges;

    // ── Update Stage 3 Bounce Footprint Ripples ───────────────────────────
    const aliveBounces: BounceBurstInstance[] = [];
    for (const b of this.bounces) {
      b.age += dt;
      if (b.age >= b.duration) {
        this.group.remove(b.group);
        b.disposables.forEach((d) => d.dispose());
        continue;
      }
      const p = b.age / b.duration;
      b.decalMat.uniforms.uProgress.value = p;
      b.light.intensity = Math.max(0, 7.2 * (1 - p * 2.6));

      for (const sp of b.sparks) {
        sp.vy -= 16 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        if (sp.mesh.position.y < b.floorY + 0.04) {
          sp.mesh.position.y = b.floorY + 0.04;
          sp.vy = Math.abs(sp.vy) * 0.45;
          sp.vx *= 0.72;
        }
        sp.mesh.rotation.z += sp.rot * dt;
        const fade = 1 - p;
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
        sp.mesh.scale.setScalar(fade * 0.72);
      }
      aliveBounces.push(b);
    }
    this.bounces = aliveBounces;

    // ── Update Stage 4 Sticky Hit Tether / Pop Wisps ──────────────────────
    const alivePops: PopBurstInstance[] = [];
    for (const pop of this.pops) {
      pop.age += dt;
      if (pop.age >= pop.duration) {
        this.group.remove(pop.group);
        clearRibbonGroup(pop.tetherGroup);
        pop.disposables.forEach((d) => d.dispose());
        continue;
      }
      const p = pop.age / pop.duration;
      pop.light.intensity = Math.max(0, (pop.hitTarget ? 9.5 : 4.2) * (1 - p * 2.2));

      if (pop.hitTarget && p < 0.78) {
        pop.reseedTimer += dt;
        if (pop.reseedTimer >= ARC_RESEED_INTERVAL) {
          pop.reseedTimer = 0;
          clearRibbonGroup(pop.tetherGroup);
          const s = new THREE.Vector3(pop.startX, pop.startY, 0.25);
          const e = new THREE.Vector3(
            pop.targetX + (Math.random() - 0.5) * 0.35,
            pop.targetY + (Math.random() - 0.5) * 0.45,
            0.25
          );
          pop.tetherGroup.add(
            buildStaticArcRibbon({ start: s, end: e, segments: 8, jitter: 0.28, width: 0.085 * (1 - p * 0.5), color: '#ffffff', opacity: 0.96, arch: 0.24 })
          );
          pop.tetherGroup.add(
            buildStaticArcRibbon({ start: s, end: e, segments: 8, jitter: 0.38, width: 0.14 * (1 - p * 0.5), color: '#ffab00', opacity: 0.76, arch: -0.22 })
          );
          // Second short cling spark halo wrapping the target!
          const haloStart = new THREE.Vector3(e.x - 0.45, e.y + 0.35, 0.3);
          const haloEnd = new THREE.Vector3(e.x + 0.45, e.y - 0.35, 0.3);
          pop.tetherGroup.add(
            buildStaticArcRibbon({ start: haloStart, end: haloEnd, segments: 6, jitter: 0.24, width: 0.06, color: '#ff6e40', opacity: 0.88 })
          );
        }
      } else {
        clearRibbonGroup(pop.tetherGroup);
      }

      for (const w of pop.wisps) {
        w.vx *= Math.pow(0.25, dt);
        w.vy = w.vy * Math.pow(0.35, dt) + (pop.hitTarget ? 0.5 : 1.4) * dt;
        w.mesh.position.x += w.vx * dt + Math.sin(timeSec * 16 + w.phase) * 0.015;
        w.mesh.position.y += w.vy * dt;
        w.mesh.position.z += w.vz * dt;
        w.mesh.rotation.z += 8 * dt;
        const fade = 1 - p;
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
        w.mesh.scale.setScalar(w.baseScale * (0.4 + 0.6 * fade));
      }
      alivePops.push(pop);
    }
    this.pops = alivePops;
  }

  private disposeBall(vis: StaticBallVisual): void {
    this.group.remove(vis.root);
    clearRibbonGroup(vis.arcGroup);
    vis.disposables.forEach((d) => d.dispose());
  }

  clearEntities(): void {
    for (const vis of this.balls.values()) {
      this.disposeBall(vis);
    }
    this.balls.clear();
  }

  clearAll(): void {
    this.clearEntities();
    for (const c of this.charges) {
      this.group.remove(c.group);
      clearRibbonGroup(c.arcGroup);
      c.disposables.forEach((d) => d.dispose());
    }
    this.charges = [];
    for (const b of this.bounces) {
      this.group.remove(b.group);
      b.disposables.forEach((d) => d.dispose());
    }
    this.bounces = [];
    for (const p of this.pops) {
      this.group.remove(p.group);
      clearRibbonGroup(p.tetherGroup);
      p.disposables.forEach((d) => d.dispose());
    }
    this.pops = [];
  }

  dispose(): void {
    this.clearAll();
    this.coreGeo.dispose();
    this.spikeGeo.dispose();
    this.beadGeo.dispose();
    this.eyeGeo.dispose();
    this.glintGeo.dispose();
    this.decalGeo.dispose();
    this.wispGeo.dispose();
  }
}
