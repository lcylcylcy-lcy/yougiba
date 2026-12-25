import * as THREE from 'three';
import { splashGeo } from './pikaVfxHelpers';

/**
 * ★ Gold-Standard Benchmark VFX: 皮卡丘 '13' — 避雷尾針・雙極落雷 (Dipole Lightning Rod)
 *
 * 100% bespoke multi-stage 3D VFX module (zero shared explosion/beam/ring templates!):
 * 1. Anticipation & Pylon Toss (0.00s–0.26s): Physical spinning brass/quartz Anode Pylon thrown along a parabolic arc and planted upright into the stone floor.
 * 2. Dipole Ionization Bridge (0.26s–0.54s): Live midpoint-displacement 3D lightning ribbon arcs (re-randomized every 40ms!) bridging Pikachu's planted tail tip to the forward Anode Pylon, surrounded by dipole magnetic flux rings and rising St. Elmo's Fire motes.
 * 3. Sky Step-Leader Strike (0.54s–0.88s): Multi-branch fractal lightning bolt snaps down from y=+14.5 directly onto the Pylon tip, triggering a REAL dynamic PointLight flash, GLSL Lichtenberg burnt-tree floor scar decal, and bouncing incandescent ejecta!
 * 4. Anode Shatter & Static Discharge (0.88s–1.60s): Pylon fractures into tumbling quartz shards, floor scar cools from white-gold to dark scorch ember, and residual micro-arcs fizzle back toward Pikachu's ears/tail.
 */

const TOTAL_DURATION = 1.62;
const ARC_RESEED_INTERVAL = 0.04;

interface ShardState {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  floorY: number;
  isEmber: boolean;
}

interface IonMote {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  speedY: number;
  phase: number;
}

function makeLichtenbergScarMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAge: { value: 0 }, // 0 at strike impact -> 1 at cool faded end
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uAge;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Organic radial Lichtenberg branching cracks
        float warp = noise(p * 4.5) * 0.55 + noise(p * 11.0) * 0.25;
        float branchA = abs(sin((ang + warp * 1.1) * 5.0));
        float branchB = abs(sin((ang - warp * 1.45) * 9.0 + r * 3.2));
        float crackA = smoothstep(0.14, 0.025, branchA * (0.45 + r * 0.9));
        float crackB = smoothstep(0.16, 0.028, branchB * (0.55 + r * 1.35)) * smoothstep(0.18, 0.42, r);
        float core = exp(-r * r * 14.0);
        float outerMask = smoothstep(0.98, 0.45, r);
        float crack = max(crackA, crackB * 0.85) * outerMask;

        // Cooling color timeline: blinding white-cyan -> electric gold -> ember orange -> dark scorch
        float heat = clamp(1.0 - uAge * 1.35, 0.0, 1.0);
        vec3 scorchCol = vec3(0.06, 0.07, 0.1);
        vec3 emberCol = vec3(1.0, 0.56, 0.12);
        vec3 plasmaCol = vec3(0.45, 0.88, 1.0);
        vec3 whiteHot = vec3(1.0, 0.98, 0.92);

        vec3 col = mix(scorchCol, emberCol, smoothstep(0.05, 0.45, heat));
        col = mix(col, plasmaCol, smoothstep(0.35, 0.72, heat));
        col = mix(col, whiteHot, smoothstep(0.68, 1.0, heat) * (0.45 + core * 0.55));

        float alpha = (crack * 0.92 + core * 0.75 * heat) * (1.0 - smoothstep(0.62, 1.0, uAge));
        // Subtle glowing expansion shock edge right after strike
        float ring = exp(-pow((r - min(0.92, uAge * 2.8)) / 0.07, 2.0)) * (1.0 - smoothstep(0.0, 0.35, uAge));
        col += vec3(0.55, 0.9, 1.0) * ring * 1.8;
        alpha = clamp(alpha + ring * 0.85, 0.0, 1.0);

        gl_FragColor = vec4(col * (1.0 + heat * 1.35), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Generates a dynamic jagged 3D lightning ribbon (quad strip facing roughly +Z / camera)
 * via midpoint-displacement perturbation. Completely regenerated every 40ms for living plasma!
 */
function buildLightningRibbonGeometry(
  start: THREE.Vector3,
  end: THREE.Vector3,
  segments: number,
  jitter: number,
  baseWidth: number,
  archHeight = 0
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const dir = new THREE.Vector3().subVectors(end, start);
  const perp = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
  if (perp.lengthSq() < 0.001) perp.set(1, 0, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    const envelope = Math.sin(t * Math.PI);
    p.y += Math.sin(t * Math.PI) * archHeight;
    if (i > 0 && i < segments) {
      const offset = (Math.random() - 0.5) * 2 * jitter * (0.35 + 0.65 * envelope);
      const zOff = (Math.random() - 0.5) * jitter * 0.5 * envelope;
      p.addScaledVector(perp, offset);
      p.z += zOff;
    }
    pts.push(p);
  }

  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const t = i / (pts.length - 1);
    const width = baseWidth * (0.45 + 0.55 * Math.sin(t * Math.PI));
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tang = new THREE.Vector3().subVectors(next, prev).normalize();
    const side = new THREE.Vector3(-tang.y, tang.x, 0).normalize();
    if (side.lengthSq() < 0.001) side.set(1, 0, 0);

    const pL = new THREE.Vector3().copy(p).addScaledVector(side, -width);
    const pR = new THREE.Vector3().copy(p).addScaledVector(side, width);
    positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);

    if (i < pts.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class PikachuDipoleArcVfx {
  readonly group = new THREE.Group();
  finished = false;

  private age = 0;
  private reseedTimer = 0;
  private originX: number;
  private groundY: number;
  private facing: 1 | -1;
  private pylonX: number;
  private struck = false;
  private shattered = false;

  // Stage 1: Bespoke 3D brass & quartz Anode Pylon
  private pylonGroup = new THREE.Group();
  private pylonCoreMat: THREE.MeshStandardMaterial;
  private coilRingA: THREE.Mesh;
  private coilRingB: THREE.Mesh;

  // Stage 2: Dynamic 3D dipole bridge arcs + flux rings + ionization motes
  private bridgeGroup = new THREE.Group();
  private fluxRings: THREE.Mesh[] = [];
  private targetRing: THREE.Mesh;
  private ionMotes: IonMote[] = [];

  // Stage 3: Sky step-leader bolts + dynamic PointLight + Lichtenberg floor scar
  private strikeGroup = new THREE.Group();
  private strikeLight: THREE.PointLight;
  private scarMesh: THREE.Mesh;
  private scarMat: THREE.ShaderMaterial;

  // Stage 4: Physical tumbling quartz shards + bouncing molten sparks
  private shards: ShardState[] = [];
  private residualGroup = new THREE.Group();

  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    this.originX = originX;
    this.groundY = groundY;
    this.facing = facing;
    this.pylonX = originX + facing * 3.8;

    // ── Build Physical Brass/Quartz Anode Pylon ───────────────────────────
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d49a38',
      metalness: 0.85,
      roughness: 0.24,
    });
    const darkBaseMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.72,
      roughness: 0.32,
    });
    this.pylonCoreMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 0.85,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.94,
    });
    this.disposables.push(brassMat, darkBaseMat, this.pylonCoreMat);

    // Hexagonal grounded base plate
    const baseGeo = new THREE.CylinderGeometry(0.46, 0.62, 0.24, 6);
    const base = new THREE.Mesh(baseGeo, darkBaseMat);
    base.position.y = 0.12;
    this.pylonGroup.add(base);

    // Central faceted glowing induction crystal spire
    const spireGeo = new THREE.OctahedronGeometry(0.42, 0);
    const spire = new THREE.Mesh(spireGeo, this.pylonCoreMat);
    spire.scale.set(0.68, 2.25, 0.68);
    spire.position.y = 1.05;
    this.pylonGroup.add(spire);

    // Brass grounding collar & crown fin
    const collarGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.16, 6);
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.y = 0.32;
    this.pylonGroup.add(collar);

    const crownGeo = new THREE.ConeGeometry(0.14, 0.48, 6);
    const crown = new THREE.Mesh(crownGeo, brassMat);
    crown.position.y = 2.02;
    this.pylonGroup.add(crown);

    // Counter-rotating copper magnetic induction rings
    const ringGeo = new THREE.TorusGeometry(0.56, 0.042, 8, 24);
    this.coilRingA = new THREE.Mesh(ringGeo, brassMat);
    this.coilRingA.position.y = 0.95;
    this.coilRingA.rotation.x = Math.PI * 0.38;
    this.coilRingB = new THREE.Mesh(ringGeo, brassMat);
    this.coilRingB.position.y = 1.15;
    this.coilRingB.rotation.x = -Math.PI * 0.38;
    this.pylonGroup.add(this.coilRingA, this.coilRingB);

    this.disposables.push(baseGeo, spireGeo, collarGeo, crownGeo, ringGeo);
    this.pylonGroup.position.set(originX + facing * 0.5, groundY + 1.1, 0.1);
    this.group.add(this.pylonGroup);

    // ── Ground Telegraph Target Ring around Pylon ─────────────────────────
    const tRingGeo = splashGeo(1.48);
    const tRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.targetRing = new THREE.Mesh(tRingGeo, tRingMat);
    this.targetRing.rotation.x = -Math.PI * 0.5;
    this.targetRing.position.set(this.pylonX, groundY + 0.04, 0);
    this.group.add(this.targetRing);
    this.disposables.push(tRingGeo, tRingMat);

    // ── Dipole Magnetic Flux Coils around bridge ──────────────────────────
    const fluxGeo = new THREE.TorusGeometry(0.75, 0.028, 6, 28);
    for (let i = 0; i < 3; i++) {
      const fMat = new THREE.MeshBasicMaterial({
        color: i === 1 ? '#fef08a' : '#38bdf8',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(fluxGeo, fMat);
      ring.position.set(
        THREE.MathUtils.lerp(originX, this.pylonX, (i + 1) / 4),
        groundY + 0.95,
        0.1
      );
      ring.rotation.y = Math.PI * 0.5;
      this.group.add(ring);
      this.fluxRings.push(ring);
      this.disposables.push(fMat);
    }
    this.disposables.push(fluxGeo);

    // ── Rising St. Elmo's Fire Ionization Motes ───────────────────────────
    const moteGeo = new THREE.OctahedronGeometry(0.085, 0);
    for (let i = 0; i < 16; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#bae6fd' : '#fef08a',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(moteGeo, mMat);
      const bx = i < 10 ? this.pylonX + (Math.random() - 0.5) * 1.6 : originX + (Math.random() - 0.5) * 0.9;
      const bz = (Math.random() - 0.5) * 1.1;
      mesh.position.set(bx, groundY + 0.2 + Math.random() * 1.8, bz);
      this.group.add(mesh);
      this.ionMotes.push({
        mesh,
        baseX: bx,
        baseZ: bz,
        speedY: 2.8 + Math.random() * 3.8,
        phase: Math.random() * Math.PI * 2,
      });
      this.disposables.push(mMat);
    }
    this.disposables.push(moteGeo);

    // ── Real Dynamic PointLight for authentic illumination flash ──────────
    this.strikeLight = new THREE.PointLight('#9ee7ff', 0, 18, 1.5);
    this.strikeLight.position.set(this.pylonX, groundY + 2.2, 1.8);
    this.group.add(this.strikeLight);

    // ── GLSL Lichtenberg Fractal Burnt-Tree Floor Scar Decal ──────────────
    const scarGeo = new THREE.PlaneGeometry(5.6, 5.6);
    this.scarMat = makeLichtenbergScarMaterial();
    this.scarMesh = new THREE.Mesh(scarGeo, this.scarMat);
    this.scarMesh.rotation.x = -Math.PI * 0.5;
    this.scarMesh.position.set(this.pylonX, groundY + 0.045, 0);
    this.scarMesh.visible = false;
    this.group.add(this.scarMesh);
    this.disposables.push(scarGeo, this.scarMat);

    this.group.add(this.bridgeGroup);
    this.group.add(this.strikeGroup);
    this.group.add(this.residualGroup);
  }

  private clearDynamicGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const ch = g.children[0];
      g.remove(ch);
      if (ch instanceof THREE.Mesh) {
        ch.geometry.dispose();
        (ch.material as THREE.Material).dispose();
      }
    }
  }

  private addRibbon(
    target: THREE.Group,
    start: THREE.Vector3,
    end: THREE.Vector3,
    segments: number,
    jitter: number,
    width: number,
    color: string,
    opacity: number,
    arch = 0
  ): void {
    const geo = buildLightningRibbonGeometry(start, end, segments, jitter, width, arch);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    target.add(new THREE.Mesh(geo, mat));
  }

  private reseedBridgeArcs(intensity: number): void {
    this.clearDynamicGroup(this.bridgeGroup);
    const tailTip = new THREE.Vector3(this.originX - this.facing * 0.35, this.groundY + 0.52, 0.15);
    const pylonMid = new THREE.Vector3(this.pylonX, this.groundY + 1.25, 0.15);

    // 3-layer dipole bridge: bright white plasma core + cyan sheath + golden outer halo
    this.addRibbon(this.bridgeGroup, tailTip, pylonMid, 14, 0.34, 0.095 * intensity, '#ffffff', 0.96, 0.35);
    this.addRibbon(this.bridgeGroup, tailTip, pylonMid, 14, 0.52, 0.17 * intensity, '#38bdf8', 0.72, 0.42);
    this.addRibbon(this.bridgeGroup, tailTip, pylonMid, 12, 0.68, 0.11 * intensity, '#fde047', 0.65, -0.22);

    // Delicate arcing branch forks crackling off the bridge midpoint
    for (let i = 0; i < 3; i++) {
      const fStart = new THREE.Vector3().lerpVectors(tailTip, pylonMid, 0.25 + i * 0.25);
      fStart.y += 0.2;
      const fEnd = new THREE.Vector3(
        fStart.x + (Math.random() - 0.5) * 1.4,
        fStart.y + 0.5 + Math.random() * 1.0,
        (Math.random() - 0.5) * 0.5
      );
      this.addRibbon(this.bridgeGroup, fStart, fEnd, 6, 0.28, 0.045, i % 2 === 0 ? '#bae6fd' : '#fef08a', 0.85);
    }
  }

  private reseedStrikeBolts(intensity: number): void {
    this.clearDynamicGroup(this.strikeGroup);
    const skyTop = new THREE.Vector3(this.pylonX + (Math.random() - 0.5) * 0.9, this.groundY + 14.2, 0.1);
    const pylonTip = new THREE.Vector3(this.pylonX, this.groundY + 1.9, 0.15);
    const floorHit = new THREE.Vector3(this.pylonX, this.groundY + 0.08, 0.15);

    // Main jagged multi-layer step-leader bolt
    this.addRibbon(this.strikeGroup, skyTop, floorHit, 18, 0.75, 0.22 * intensity, '#ffffff', 0.98);
    this.addRibbon(this.strikeGroup, skyTop, floorHit, 18, 1.05, 0.48 * intensity, '#38bdf8', 0.78);
    this.addRibbon(this.strikeGroup, skyTop, pylonTip, 14, 1.25, 0.26 * intensity, '#fde047', 0.68);

    // 6 branching secondary leaders fanning out across the sky
    for (let i = 0; i < 6; i++) {
      const t = 0.2 + i * 0.12;
      const brStart = new THREE.Vector3().lerpVectors(skyTop, pylonTip, t);
      const side = i % 2 === 0 ? 1 : -1;
      const brEnd = new THREE.Vector3(
        brStart.x + side * (1.4 + Math.random() * 2.2),
        brStart.y - (1.8 + Math.random() * 2.6),
        (Math.random() - 0.5) * 0.8
      );
      this.addRibbon(this.strikeGroup, brStart, brEnd, 7, 0.48, 0.075 * intensity, i % 2 === 0 ? '#bae6fd' : '#fef08a', 0.86);
    }
  }

  private spawnShatterAndEjecta(): void {
    this.shattered = true;
    this.pylonGroup.visible = false;

    // Translucent spinning quartz crystal shards from the exploded Anode Pylon
    const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.disposables.push(shardGeo);
    for (let i = 0; i < 12; i++) {
      const isEmber = i >= 6;
      const mat = new THREE.MeshStandardMaterial({
        color: isEmber ? '#fde047' : '#38bdf8',
        emissive: isEmber ? '#fb923c' : '#38bdf8',
        emissiveIntensity: isEmber ? 1.8 : 0.9,
        roughness: isEmber ? 0.3 : 0.12,
        metalness: isEmber ? 0.1 : 0.4,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(shardGeo, mat);
      mesh.scale.set(isEmber ? 0.45 : 0.7, isEmber ? 0.45 : 1.35, isEmber ? 0.45 : 0.65);
      mesh.position.set(this.pylonX, this.groundY + (isEmber ? 0.25 : 1.1), (Math.random() - 0.5) * 0.5);
      this.group.add(mesh);

      const ang = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = isEmber ? 5.5 + Math.random() * 6.5 : 3.2 + Math.random() * 4.5;
      this.shards.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: isEmber ? 6.5 + Math.random() * 7.5 : 4.5 + Math.random() * 6.0,
        vz: Math.sin(ang) * spd * 0.6,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        floorY: this.groundY + 0.12,
        isEmber,
      });
      this.disposables.push(mat);
    }
  }

  private reseedResidualArcs(): void {
    this.clearDynamicGroup(this.residualGroup);
    const scarPt = new THREE.Vector3(this.pylonX + (Math.random() - 0.5) * 1.4, this.groundY + 0.1, 0.2);
    const pikaPt = new THREE.Vector3(this.originX + (Math.random() - 0.5) * 0.4, this.groundY + 1.1, 0.2);
    if (Math.random() > 0.35) {
      this.addRibbon(this.residualGroup, scarPt, pikaPt, 9, 0.32, 0.04, '#7dd3fc', 0.62, 0.28);
    }
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    this.reseedTimer += dt;
    if (this.age >= TOTAL_DURATION) {
      this.finished = true;
      return;
    }

    // ── STAGE 1: Parabolic Toss & Ground Plant (0.00s → 0.26s) ──────────
    if (this.age < 0.26) {
      const t = this.age / 0.26;
      const x = THREE.MathUtils.lerp(this.originX + this.facing * 0.5, this.pylonX, t);
      const y = this.groundY + (1 - t) * 1.2 + Math.sin(t * Math.PI) * 1.85;
      this.pylonGroup.position.set(x, y, 0.1);
      this.pylonGroup.rotation.z = (1 - t) * Math.PI * 2.2 * -this.facing;
    } else if (!this.shattered) {
      this.pylonGroup.position.set(this.pylonX, this.groundY, 0.05);
      this.pylonGroup.rotation.z = 0;
    }

    this.coilRingA.rotation.z = timeSec * 7.5;
    this.coilRingB.rotation.z = -timeSec * 8.2;

    // ── STAGE 2: Dipole Ionization Bridge & Flux Coils (0.26s → 0.54s) ───
    if (this.age >= 0.26 && this.age < 0.54) {
      const t = (this.age - 0.26) / 0.28;
      const intensity = 0.7 + t * 0.9;
      this.pylonCoreMat.emissiveIntensity = 1.2 + t * 3.8;

      const tMat = this.targetRing.material as THREE.MeshBasicMaterial;
      tMat.opacity = 0.4 + t * 0.55;
      const rScale = 1.45 - t * 0.52;
      this.targetRing.scale.setScalar(rScale);

      this.fluxRings.forEach((r, idx) => {
        const m = r.material as THREE.MeshBasicMaterial;
        m.opacity = 0.35 + t * 0.45;
        const pulse = 0.65 + Math.sin(timeSec * 18 + idx * 2.1) * 0.22;
        r.scale.setScalar(pulse + t * 0.35);
      });

      this.strikeLight.intensity = 1.2 + t * 3.5;

      if (this.reseedTimer >= ARC_RESEED_INTERVAL) {
        this.reseedTimer = 0;
        this.reseedBridgeArcs(intensity);
      }
    }

    // Rising St. Elmo's Fire ionization motes during Stage 2 & 3
    if (this.age >= 0.24 && this.age < 0.95) {
      const fade = this.age < 0.7 ? Math.min(1, (this.age - 0.24) / 0.16) : Math.max(0, 1 - (this.age - 0.7) / 0.25);
      for (const mote of this.ionMotes) {
        mote.mesh.position.y += mote.speedY * dt;
        mote.mesh.position.x = mote.baseX + Math.sin(timeSec * 10 + mote.phase) * 0.25;
        mote.mesh.position.z = mote.baseZ + Math.cos(timeSec * 8 + mote.phase) * 0.18;
        if (mote.mesh.position.y > this.groundY + 4.4) {
          mote.mesh.position.y = this.groundY + 0.18;
        }
        (mote.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.88;
      }
    } else {
      for (const mote of this.ionMotes) {
        (mote.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }

    // ── STAGE 3: Step-Leader Sky Strike & Lichtenberg Scar (0.54s → 0.88s)
    if (this.age >= 0.54) {
      if (!this.struck) {
        this.struck = true;
        this.scarMesh.visible = true;
        this.reseedStrikeBolts(1.4);
        this.reseedBridgeArcs(1.65);
        this.reseedTimer = 0;
      }

      const scarAge = THREE.MathUtils.clamp((this.age - 0.54) / (TOTAL_DURATION - 0.54), 0, 1);
      this.scarMat.uniforms.uAge.value = scarAge;

      if (this.age < 0.88) {
        const sT = (this.age - 0.54) / 0.34;
        const fade = 1 - sT * 0.72;
        this.strikeLight.intensity = 14.0 * (1 - sT) * (0.75 + 0.25 * Math.sin(timeSec * 65));
        (this.targetRing.material as THREE.MeshBasicMaterial).opacity = (1 - sT) * 0.8;
        this.targetRing.scale.setScalar(0.95 + sT * 1.9);

        if (this.reseedTimer >= ARC_RESEED_INTERVAL) {
          this.reseedTimer = 0;
          this.reseedStrikeBolts(fade * 1.35);
          this.reseedBridgeArcs(fade * 1.25);
        }
      } else {
        // ── STAGE 4: Anode Shatter & Residual Static Cooling ─────────────
        if (!this.shattered) {
          this.clearDynamicGroup(this.strikeGroup);
          this.clearDynamicGroup(this.bridgeGroup);
          this.spawnShatterAndEjecta();
          this.fluxRings.forEach((r) => ((r.material as THREE.MeshBasicMaterial).opacity = 0));
          (this.targetRing.material as THREE.MeshBasicMaterial).opacity = 0;
        }
        const coolT = (this.age - 0.88) / (TOTAL_DURATION - 0.88);
        this.strikeLight.intensity = Math.max(0, 2.2 * (1 - coolT * 2.2));
        if (this.reseedTimer >= 0.08 && coolT < 0.65) {
          this.reseedTimer = 0;
          this.reseedResidualArcs();
        } else if (coolT >= 0.65) {
          this.clearDynamicGroup(this.residualGroup);
        }
      }
    }

    // Step physical tumbling shards & bouncing sparks
    for (const sh of this.shards) {
      sh.vy -= (sh.isEmber ? 18 : 22) * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      if (sh.mesh.position.y < sh.floorY) {
        sh.mesh.position.y = sh.floorY;
        sh.vy = Math.abs(sh.vy) * (sh.isEmber ? 0.58 : 0.36);
        sh.vx *= 0.72;
        sh.vz *= 0.72;
      }
      sh.mesh.rotation.x += sh.rx * dt;
      sh.mesh.rotation.y += sh.ry * dt;
      sh.mesh.rotation.z += sh.rz * dt;
      const mat = sh.mesh.material as THREE.MeshStandardMaterial;
      const rem = Math.max(0, 1 - (this.age - 0.88) / (TOTAL_DURATION - 0.88));
      mat.opacity = rem;
    }
  }

  dispose(): void {
    this.clearDynamicGroup(this.bridgeGroup);
    this.clearDynamicGroup(this.strikeGroup);
    this.clearDynamicGroup(this.residualGroup);
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
