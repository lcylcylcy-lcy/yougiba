import * as THREE from 'three';
import { ProjectileSnapshot } from '../../core/types';
import { BespokeVfxEffect, buildJaggedRibbon, clearDynamicMeshes } from './pikaVfxHelpers';

/**
 * 7 Bespoke Standalone 3D VFX Modules for Pikachu Single & Double Skills:
 *  - '2'  ZigzagBlinkVfx     (Z 字折射・電光步)
 *  - '3'  RepelBurstVfx      (靜電炸毛・斥力脈衝)
 *  - '12' ChargeMergeVfx     (電荷標記・瞬移合流) + ChargeMinusProjectile visuals
 *  - '21' CapacitorPadVfx    (電磁跳板・後空反彈)
 *  - '31' IronWhipVfx        (銅線甩尾・鐵尾放電鞭)
 *  - '23' LorentzRailVfx     (洛倫茲彈射・感應跳躍)
 *  - '32' BallLightningVfx   (感應滾輪・球型閃電落擊)
 *
 * ZERO overlap with Pikachu '1' (Static Hop) or '13' (Dipole Lightning Rod),
 * and ZERO shared vfx.ts templates.
 */

// ════════════════════════════════════════════════════════════════════════════
// SKILL '2' — Z 字折射・電光步 (3-Segment Refraction Zigzag Blink)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuZigzagBlinkVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.68;
  private reseed = 0;
  private vertices: THREE.Vector3[] = [];
  private ghosts: { grp: THREE.Group; mats: THREE.MeshBasicMaterial[]; spawnAt: number }[] = [];
  private rifts: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; spawnAt: number }[] = [];
  private arcGroup = new THREE.Group();
  private light: THREE.PointLight;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    // 4 Spatial vertices forming a crisp lightning-bolt Z trajectory forward
    this.vertices = [
      new THREE.Vector3(originX, groundY + 0.85, 0.15),
      new THREE.Vector3(originX + facing * 1.9, groundY + 2.05, 0.25),
      new THREE.Vector3(originX + facing * 2.55, groundY + 0.72, 0.18),
      new THREE.Vector3(originX + facing * 5.2, groundY + 1.55, 0.22),
    ];

    const bodyGeo = new THREE.CapsuleGeometry(0.28, 0.5, 6, 10);
    const earGeo = new THREE.ConeGeometry(0.09, 0.42, 5);
    const riftGeo = new THREE.RingGeometry(0.22, 0.56, 6);
    this.disposables.push(bodyGeo, earGeo, riftGeo);

    // 3 Translucent golden-white refraction afterimage silhouettes at the Z-turn vertices
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: i === 1 ? '#ffffff' : i === 0 ? '#fef08a' : '#7dd3fc',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const body = new THREE.Mesh(bodyGeo, mat);
      body.rotation.z = -facing * (i === 1 ? 0.95 : 0.75);
      const earL = new THREE.Mesh(earGeo, mat);
      earL.position.set(-0.14, 0.48, 0);
      earL.rotation.z = 0.45;
      const earR = new THREE.Mesh(earGeo, mat);
      earR.position.set(0.14, 0.48, 0);
      earR.rotation.z = -0.45;
      grp.add(body, earL, earR);
      grp.position.copy(this.vertices[i]);
      this.group.add(grp);
      this.ghosts.push({ grp, mats: [mat], spawnAt: i * 0.085 });
      this.disposables.push(mat);

      // Hexagonal prismatic air-refraction crack ring at each vertex
      const rMat = new THREE.MeshBasicMaterial({
        color: i === 1 ? '#a5f3fc' : '#fde047',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rift = new THREE.Mesh(riftGeo, rMat);
      rift.position.copy(this.vertices[i]);
      rift.rotation.z = i * 0.6;
      this.group.add(rift);
      this.rifts.push({ mesh: rift, mat: rMat, spawnAt: i * 0.085 });
      this.disposables.push(rMat);
    }

    this.light = new THREE.PointLight('#fef08a', 6.5, 9, 1.6);
    this.light.position.copy(this.vertices[1]);
    this.group.add(this.light, this.arcGroup);
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;

    // Move light along the active vertex
    const activeSeg = Math.min(2, Math.floor(Math.min(0.99, p * 2.4) * 3));
    this.light.position.lerp(this.vertices[activeSeg + 1], Math.min(1, dt * 24));
    this.light.intensity = 7.5 * (1 - p);

    for (const g of this.ghosts) {
      const local = this.age - g.spawnAt;
      if (local < 0) continue;
      const t = Math.min(1, local / 0.44);
      const op = (1 - t) * 0.72;
      g.mats.forEach((m) => (m.opacity = op));
      g.grp.scale.setScalar(1.0 + t * 0.16);
    }
    for (const r of this.rifts) {
      const local = this.age - r.spawnAt;
      if (local < 0) continue;
      const t = Math.min(1, local / 0.34);
      r.mat.opacity = (1 - t) * 0.9;
      r.mesh.scale.setScalar(0.6 + t * 2.1);
      r.mesh.rotation.z += dt * 4.5;
    }

    this.reseed += dt;
    if (this.reseed >= 0.042) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      const fade = 1 - p;
      const segsUnlocked = this.age < 0.085 ? 1 : this.age < 0.17 ? 2 : 3;
      for (let i = 0; i < segsUnlocked; i++) {
        this.arcGroup.add(
          buildJaggedRibbon({
            start: this.vertices[i],
            end: this.vertices[i + 1],
            segments: 7,
            jitter: 0.14 + (1 - fade) * 0.14,
            width: 0.11 * fade + 0.02,
            color: '#ffffff',
            opacity: fade * 0.95,
          })
        );
        this.arcGroup.add(
          buildJaggedRibbon({
            start: this.vertices[i],
            end: this.vertices[i + 1],
            segments: 7,
            jitter: 0.28,
            width: 0.22 * fade,
            color: i === 1 ? '#38bdf8' : '#fef08a',
            opacity: fade * 0.65,
          })
        );
      }
      // Small stray branch forks sizzling off vertices
      if (fade > 0.25) {
        const v = this.vertices[1 + Math.floor(Math.random() * 2)];
        const tip = v.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.2, 0.2));
        this.arcGroup.add(
          buildJaggedRibbon({ start: v, end: tip, segments: 5, jitter: 0.18, width: 0.04, color: '#fde047', opacity: fade * 0.8 })
        );
      }
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.arcGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '3' — 靜電炸毛・斥力脈衝 (Hedgehog Radial Repulsion Quills)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuRepelBurstVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.72;
  private center: THREE.Vector3;
  private coreShell: THREE.Mesh;
  private coreMat: THREE.ShaderMaterial;
  private quills: { mesh: THREE.Mesh; dir: THREE.Vector3; speed: number; baseLen: number }[] = [];
  private pressureRingA: THREE.Mesh;
  private pressureRingB: THREE.Mesh;
  private light: THREE.PointLight;
  private arcGroup = new THREE.Group();
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number) {
    this.center = new THREE.Vector3(originX, groundY + 1.05, 0.15);

    // Custom GLSL bristling hedgehog electrostatic shell
    this.coreMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      vertexShader: `
        uniform float uTime;
        uniform float uBurst;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vec3 n = normalize(position);
          float spike = pow(abs(sin(n.x * 16.0 + uTime * 22.0) * sin(n.y * 16.0 - uTime * 19.0)), 1.5);
          vec3 p = position + n * (spike * 0.42 * (0.4 + uBurst * 0.9));
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uBurst;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float ndv = max(dot(normalize(vNormal), normalize(vViewPos)), 0.0);
          float rim = pow(1.0 - ndv, 1.85);
          vec3 col = mix(vec3(0.4, 0.92, 1.0), vec3(1.0, 0.96, 0.45), rim);
          float alpha = (0.35 + rim * 0.65) * (1.0 - smoothstep(0.55, 1.0, uBurst));
          gl_FragColor = vec4(col * 1.6, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const shellGeo = new THREE.IcosahedronGeometry(0.95, 3);
    this.coreShell = new THREE.Mesh(shellGeo, this.coreMat);
    this.coreShell.position.copy(this.center);
    this.group.add(this.coreShell);
    this.disposables.push(shellGeo, this.coreMat);

    // 28 tapered repulsion quills shooting radially like an electrified hedgehog burst
    const quillGeo = new THREE.ConeGeometry(0.085, 0.85, 5);
    quillGeo.translate(0, 0.42, 0);
    this.disposables.push(quillGeo);

    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < 28; i++) {
      const y = 1 - (i / 27) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      const dir = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r * 0.55).normalize();
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#67e8f9' : '#fde047',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(quillGeo, mat);
      m.position.copy(this.center).addScaledVector(dir, 0.42);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const baseLen = 0.72 + (i % 4) * 0.24;
      m.scale.set(0.85, baseLen, 0.85);
      this.group.add(m);
      this.quills.push({ mesh: m, dir, speed: 4.8 + (i % 5) * 1.15, baseLen });
      this.disposables.push(mat);
    }

    // Twin tilted magnetic repulsion pressure plates
    const ringGeo = new THREE.RingGeometry(1.1, 1.32, 24);
    const rMatA = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rMatB = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pressureRingA = new THREE.Mesh(ringGeo, rMatA);
    this.pressureRingA.position.copy(this.center);
    this.pressureRingA.rotation.x = Math.PI * 0.36;
    this.pressureRingB = new THREE.Mesh(ringGeo, rMatB);
    this.pressureRingB.position.copy(this.center);
    this.pressureRingB.rotation.set(-Math.PI * 0.42, 0.35, 0);
    this.group.add(this.pressureRingA, this.pressureRingB, this.arcGroup);
    this.disposables.push(ringGeo, rMatA, rMatB);

    this.light = new THREE.PointLight('#67e8f9', 2.0, 10, 1.6);
    this.light.position.copy(this.center).add(new THREE.Vector3(0, 0.3, 1.0));
    this.group.add(this.light);
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    const isCharge = p < 0.28;
    const burstP = isCharge ? 0 : (p - 0.28) / 0.72;

    this.coreMat.uniforms.uTime.value = timeSec;
    this.coreMat.uniforms.uBurst.value = burstP;

    if (isCharge) {
      const cT = p / 0.28;
      this.coreShell.scale.setScalar(0.55 + cT * 0.55);
      this.light.intensity = 2.0 + cT * 5.0;
      for (const q of this.quills) {
        q.mesh.position.copy(this.center).addScaledVector(q.dir, 0.45 + cT * 0.18);
        q.mesh.scale.y = q.baseLen * (0.4 + cT * 0.85 + Math.sin(timeSec * 52) * 0.12);
      }
      (this.pressureRingA.material as THREE.MeshBasicMaterial).opacity = cT * 0.45;
      (this.pressureRingB.material as THREE.MeshBasicMaterial).opacity = cT * 0.4;
      this.pressureRingA.scale.setScalar(1.3 - cT * 0.55);
      this.pressureRingB.scale.setScalar(1.2 - cT * 0.5);
    } else {
      this.coreShell.scale.setScalar(1.1 + burstP * 1.95);
      this.light.intensity = 10.0 * (1 - burstP);
      for (const q of this.quills) {
        q.mesh.position.copy(this.center).addScaledVector(q.dir, 0.65 + burstP * q.speed * 0.52);
        q.mesh.scale.y = q.baseLen * (1.55 - burstP * 1.15);
        (q.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - burstP * 1.15);
      }
      this.pressureRingA.scale.setScalar(0.75 + burstP * 2.55);
      this.pressureRingB.scale.setScalar(0.7 + burstP * 2.25);
      this.pressureRingA.rotation.z += dt * 4.2;
      this.pressureRingB.rotation.z -= dt * 3.8;
      (this.pressureRingA.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - burstP) * 0.82);
      (this.pressureRingB.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - burstP) * 0.72);
    }

    this.reseed += dt;
    if (this.reseed >= 0.048 && p < 0.78) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      const count = isCharge ? 3 : 5;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const reach = isCharge ? 1.1 : 1.4 + burstP * 1.5;
        const end = this.center.clone().add(new THREE.Vector3(Math.cos(a) * reach, Math.sin(a) * reach * 0.85, 0.25));
        this.arcGroup.add(
          buildJaggedRibbon({
            start: this.center,
            end,
            segments: 6,
            jitter: 0.26,
            width: isCharge ? 0.045 : 0.075 * (1 - burstP * 0.6),
            color: i % 2 === 0 ? '#ffffff' : '#67e8f9',
            opacity: 0.9 * (1 - burstP * 0.7),
          })
        );
      }
    } else if (p >= 0.78) {
      clearDynamicMeshes(this.arcGroup);
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.arcGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '12' — 電荷標記・瞬移合流 (+ Gold Halo → − Cyan Needle Magnetic Merge)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuChargeMergeVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.78;
  private originX: number;
  private groundY: number;
  private facing: 1 | -1;
  private plusGroup = new THREE.Group();
  private minusPos: THREE.Vector3;
  private tetherGroup = new THREE.Group();
  private light: THREE.PointLight;
  private reseed = 0;
  private burstDone = false;
  private burstRings: THREE.Mesh[] = [];
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    this.originX = originX;
    this.groundY = groundY;
    this.facing = facing;
    this.minusPos = new THREE.Vector3(originX + facing * 3.4, groundY + 1.05, 0.15);

    // Sculpted 3D golden "+" positive polarity emblem behind Pikachu
    const barGeo = new THREE.BoxGeometry(0.14, 0.56, 0.08);
    const plusMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const hBar = new THREE.Mesh(barGeo, plusMat);
    hBar.rotation.z = Math.PI * 0.5;
    const vBar = new THREE.Mesh(barGeo, plusMat);
    const haloGeo = new THREE.TorusGeometry(0.46, 0.032, 6, 20);
    const halo = new THREE.Mesh(haloGeo, plusMat);
    this.plusGroup.add(hBar, vBar, halo);
    this.plusGroup.position.set(originX, groundY + 1.18, 0.25);
    this.group.add(this.plusGroup, this.tetherGroup);
    this.disposables.push(barGeo, haloGeo, plusMat);

    // Impact merge rings created lazily at snap moment
    const bGeo = new THREE.RingGeometry(0.4, 0.85, 24);
    for (let i = 0; i < 2; i++) {
      const bMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? '#22d3ee' : '#facc15',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(bGeo, bMat);
      ring.position.copy(this.minusPos);
      ring.rotation.y = i === 0 ? 0.45 : -0.45;
      this.group.add(ring);
      this.burstRings.push(ring);
      this.disposables.push(bMat);
    }
    this.disposables.push(bGeo);

    this.light = new THREE.PointLight('#22d3ee', 3.0, 9.5, 1.6);
    this.light.position.set(originX + facing * 1.4, groundY + 1.15, 0.9);
    this.group.add(this.light);
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    // Magnet pull snaps Pikachu's "+" position across to the "-" mark around t=0.22..0.44
    const pull = p < 0.22 ? 0 : Math.min(1, (p - 0.22) / 0.2);
    this.plusGroup.position.x = THREE.MathUtils.lerp(this.originX, this.minusPos.x, pull * pull);
    this.plusGroup.rotation.z = this.age * 5.2 * this.facing;
    const plusScale = p < 0.44 ? 1.0 + Math.sin(p * 12) * 0.14 : Math.max(0.01, 1 - (p - 0.44) / 0.22);
    this.plusGroup.scale.setScalar(plusScale);

    if (p >= 0.42 && !this.burstDone) {
      this.burstDone = true;
      this.light.position.copy(this.minusPos);
    }
    if (this.burstDone) {
      const bT = Math.min(1, (p - 0.42) / 0.58);
      this.light.intensity = 10.5 * (1 - bT);
      this.burstRings.forEach((r, idx) => {
        r.scale.setScalar(0.5 + bT * (2.6 + idx * 0.8));
        r.rotation.z += dt * (idx === 0 ? 5 : -5);
        (r.material as THREE.MeshBasicMaterial).opacity = (1 - bT) * 0.92;
      });
    } else {
      this.light.intensity = 3.2 + pull * 4.5;
    }

    this.reseed += dt;
    if (this.reseed >= 0.044 && p < 0.68) {
      this.reseed = 0;
      clearDynamicMeshes(this.tetherGroup);
      const start = this.plusGroup.position.clone();
      const end = this.minusPos.clone();
      // Twin curved dipole magnetic field lines (upper gold, lower cyan)
      this.tetherGroup.add(
        buildJaggedRibbon({ start, end, segments: 10, jitter: 0.16, width: 0.065, color: '#facc15', opacity: 0.88, archY: 0.72 * (1 - pull * 0.6) })
      );
      this.tetherGroup.add(
        buildJaggedRibbon({ start, end, segments: 10, jitter: 0.16, width: 0.065, color: '#22d3ee', opacity: 0.88, archY: -0.72 * (1 - pull * 0.6) })
      );
      if (p > 0.22) {
        this.tetherGroup.add(
          buildJaggedRibbon({ start, end, segments: 8, jitter: 0.24, width: 0.1, color: '#ffffff', opacity: 0.94 })
        );
      }
    } else if (p >= 0.68) {
      clearDynamicMeshes(this.tetherGroup);
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.tetherGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '21' — 電磁跳板・後空反彈 (Twin Floating Copper Capacitor Jump-Pads)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuCapacitorPadVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.76;
  private pads: { grp: THREE.Group; mat: THREE.MeshBasicMaterial; spawnAt: number; cracked: boolean }[] = [];
  private facing: 1 | -1;
  private arcGroup = new THREE.Group();
  private reseed = 0;
  private light: THREE.PointLight;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    this.facing = facing;
    const plateGeo = new THREE.BoxGeometry(1.55, 0.08, 0.72);
    const frameGeo = new THREE.TorusGeometry(0.62, 0.04, 6, 4);
    frameGeo.rotateX(Math.PI * 0.5);
    const copperMat = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.82, roughness: 0.28 });
    this.disposables.push(plateGeo, frameGeo, copperMat);

    const offsets: [number, number, number][] = [
      [originX - facing * 0.3, groundY + 0.35, 0.0],
      [originX - facing * 1.9, groundY + 1.35, 0.16],
    ];

    offsets.forEach(([px, py, delay], idx) => {
      const g = new THREE.Group();
      const glowMat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? '#60a5fa' : '#fde047',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      // Parallel upper + lower copper capacitor plates sandwiching glowing dielectric field
      const topPlate = new THREE.Mesh(plateGeo, copperMat);
      topPlate.position.y = 0.14;
      const botPlate = new THREE.Mesh(plateGeo, copperMat);
      botPlate.position.y = -0.14;
      const midField = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.58), glowMat);
      const border = new THREE.Mesh(frameGeo, glowMat);
      border.scale.set(1.2, 1, 0.65);
      g.add(topPlate, botPlate, midField, border);
      g.position.set(px, py, 0.12);
      g.rotation.z = facing * (idx === 0 ? -0.18 : 0.28);
      g.scale.setScalar(0.01);
      this.group.add(g);
      this.pads.push({ grp: g, mat: glowMat, spawnAt: delay, cracked: false });
      this.disposables.push(glowMat, midField.geometry);
    });

    this.light = new THREE.PointLight('#60a5fa', 4.5, 8.5, 1.6);
    this.light.position.set(originX - facing * 0.8, groundY + 1.2, 0.8);
    this.group.add(this.light, this.arcGroup);
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    this.light.intensity = 5.5 * (1 - p * 0.8);

    for (const pad of this.pads) {
      const local = this.age - pad.spawnAt;
      if (local < 0) continue;
      const t = Math.min(1, local / 0.58);
      const pop = t < 0.2 ? t / 0.2 : 1.0 + (t - 0.2) * 0.25;
      pad.grp.scale.set(pop, pop * (1 - t * 0.35), pop);
      pad.mat.opacity = Math.max(0, (1 - t) * 0.92);
      pad.grp.position.y -= dt * 0.35 * t;
    }

    this.reseed += dt;
    if (this.reseed >= 0.045 && p < 0.72) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      // Capacitor-to-capacitor induction discharge bridge
      const p0 = this.pads[0].grp.position.clone().add(new THREE.Vector3(0, 0.2, 0.2));
      const p1 = this.pads[1].grp.position.clone().add(new THREE.Vector3(0, 0.2, 0.2));
      this.arcGroup.add(
        buildJaggedRibbon({ start: p0, end: p1, segments: 7, jitter: 0.24, width: 0.065, color: '#60a5fa', opacity: 0.85 * (1 - p) })
      );
      this.arcGroup.add(
        buildJaggedRibbon({ start: p1, end: p1.clone().add(new THREE.Vector3(this.facing * 2.8, -0.3, 0.1)), segments: 6, jitter: 0.2, width: 0.055, color: '#fde047', opacity: 0.85 * (1 - p) })
      );
    } else if (p >= 0.72) {
      clearDynamicMeshes(this.arcGroup);
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.arcGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '31' — 銅線甩尾・鐵尾放電鞭 (Silver Iron Tail Arc + Molten Floor Scrape)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuIronWhipVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.78;
  private slashRing: THREE.Mesh;
  private slashMat: THREE.ShaderMaterial;
  private scarMesh: THREE.Mesh;
  private scarMat: THREE.MeshBasicMaterial;
  private sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; floorY: number }[] = [];
  private light: THREE.PointLight;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    // Custom GLSL asymmetric sweeping metallic-silver & copper-orange crescent slash
    this.slashMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 } },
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
          float arcFade = sin(vUv.x * 3.14159);
          float edge = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
          float sweep = smoothstep(uProgress * 1.4 - 0.55, uProgress * 1.4 - 0.1, vUv.x) * (1.0 - smoothstep(uProgress * 1.4 + 0.02, uProgress * 1.4 + 0.2, vUv.x));
          vec3 steel = vec3(0.88, 0.94, 1.0);
          vec3 hot = vec3(1.0, 0.55, 0.15);
          vec3 col = mix(hot, steel, smoothstep(0.25, 0.75, vUv.y));
          float alpha = (edge * arcFade * 0.55 + sweep * edge * 0.95) * (1.0 - smoothstep(0.55, 1.0, uProgress));
          gl_FragColor = vec4(col * 1.65, clamp(alpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const slashGeo = new THREE.RingGeometry(1.1, 2.35, 36, 1, -Math.PI * 0.15, Math.PI * 1.65);
    this.slashRing = new THREE.Mesh(slashGeo, this.slashMat);
    this.slashRing.rotation.x = -Math.PI * 0.44;
    this.slashRing.scale.x = facing;
    this.slashRing.position.set(originX + facing * 0.25, groundY + 0.95, 0.12);
    this.group.add(this.slashRing);
    this.disposables.push(slashGeo, this.slashMat);

    // Molten glowing iron scrape line etched along the stone floor
    const scarGeo = new THREE.PlaneGeometry(4.2, 0.26);
    this.scarMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.scarMesh = new THREE.Mesh(scarGeo, this.scarMat);
    this.scarMesh.rotation.x = -Math.PI * 0.5;
    this.scarMesh.position.set(originX + facing * 0.45, groundY + 0.045, 0.05);
    this.group.add(this.scarMesh);
    this.disposables.push(scarGeo, this.scarMat);

    // Bouncing molten metal slag sparks flung off the floor scrape
    const sparkGeo = new THREE.BoxGeometry(0.18, 0.045, 0.045);
    this.disposables.push(sparkGeo);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#fb923c' : '#fde047',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const s = new THREE.Mesh(sparkGeo, m);
      s.position.set(originX + facing * (Math.random() * 2.1), groundY + 0.22, (Math.random() - 0.5) * 0.4);
      this.group.add(s);
      const ang = (i / 16) * Math.PI * 2;
      this.sparks.push({
        mesh: s,
        vx: Math.cos(ang) * (4.5 + Math.random() * 5.2),
        vy: 3.5 + Math.random() * 6.5,
        vz: Math.sin(ang) * 2.8,
        floorY: groundY + 0.06,
      });
      this.disposables.push(m);
    }

    this.light = new THREE.PointLight('#fb923c', 6.5, 9, 1.7);
    this.light.position.set(originX + facing * 1.1, groundY + 0.95, 0.9);
    this.group.add(this.light);
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    this.slashMat.uniforms.uProgress.value = p;
    this.slashRing.rotation.z += dt * 11.5;
    this.scarMat.opacity = Math.max(0, (1 - p * 0.92) * 0.9);
    this.light.intensity = 7.0 * (1 - p);

    for (const sp of this.sparks) {
      sp.vy -= 18 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      if (sp.mesh.position.y < sp.floorY) {
        sp.mesh.position.y = sp.floorY;
        sp.vy = Math.abs(sp.vy) * 0.42;
        sp.vx *= 0.72;
      }
      sp.mesh.rotation.z = Math.atan2(sp.vy, sp.vx);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p);
    }
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '23' — 洛倫茲彈射・感應跳躍 (3 Coaxial Copper Accelerator Coils)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuLorentzRailVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.74;
  private coils: { grp: THREE.Group; glowMat: THREE.MeshBasicMaterial; activateAt: number }[] = [];
  private streamMesh: THREE.Mesh;
  private streamMat: THREE.MeshBasicMaterial;
  private light: THREE.PointLight;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    const copperMat = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.85, roughness: 0.24 });
    const coilGeo = new THREE.TorusGeometry(0.95, 0.095, 8, 28);
    const innerGeo = new THREE.TorusGeometry(0.82, 0.04, 6, 24);
    this.disposables.push(copperMat, coilGeo, innerGeo);

    // 3 diagonal coaxial magnetic induction rings guiding Pikachu skyward
    const tiltZ = -facing * 0.36;
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      const glowMat = new THREE.MeshBasicMaterial({
        color: i === 2 ? '#34d399' : '#fef08a',
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const outer = new THREE.Mesh(coilGeo, copperMat);
      const inner = new THREE.Mesh(innerGeo, glowMat);
      grp.add(outer, inner);
      grp.position.set(originX + facing * (0.35 + i * 0.85), groundY + 0.9 + i * 1.65, 0.12);
      grp.rotation.set(Math.PI * 0.44, 0, tiltZ);
      grp.scale.setScalar(0.88 + i * 0.12);
      this.group.add(grp);
      this.coils.push({ grp, glowMat, activateAt: i * 0.09 });
      this.disposables.push(glowMat);
    }

    // Sleek mint-gold Lorentz slipstream core cylinder threading all 3 rings
    const cylGeo = new THREE.CylinderGeometry(0.18, 0.56, 5.2, 14, 1, true);
    this.streamMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streamMesh = new THREE.Mesh(cylGeo, this.streamMat);
    this.streamMesh.position.set(originX + facing * 1.15, groundY + 2.55, 0.12);
    this.streamMesh.rotation.z = tiltZ;
    this.group.add(this.streamMesh);
    this.disposables.push(cylGeo, this.streamMat);

    this.light = new THREE.PointLight('#34d399', 4.0, 9.5, 1.5);
    this.light.position.set(originX + facing * 0.8, groundY + 2.2, 1.1);
    this.group.add(this.light);
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    this.streamMat.opacity = 0.55 * (1 - p);
    this.streamMesh.scale.set(1 + p * 0.85, 1, 1 + p * 0.85);
    this.light.intensity = 7.0 * (1 - p);

    for (const c of this.coils) {
      const local = this.age - c.activateAt;
      if (local < 0) continue;
      const t = Math.min(1, local / 0.52);
      const pulse = Math.sin(Math.min(1, t * 2.5) * Math.PI);
      c.glowMat.opacity = (0.35 + pulse * 0.65) * (1 - t);
      c.grp.scale.setScalar(0.95 + t * 0.55);
      c.grp.rotation.z += dt * 4.2;
    }
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '32' — 感應滾輪・球型閃電落擊 (Natural Swirling Ball-Lightning Plasma Bubble)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuBallLightningVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.96;
  private originX: number;
  private groundY: number;
  private facing: 1 | -1;
  private sphere: THREE.Mesh;
  private sphereMat: THREE.ShaderMaterial;
  private scorch: THREE.Mesh;
  private scorchMat: THREE.MeshBasicMaterial;
  private arcGroup = new THREE.Group();
  private light: THREE.PointLight;
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    this.originX = originX;
    this.groundY = groundY;
    this.facing = facing;

    // Translucent swirling orange-white natural ball lightning shader
    this.sphereMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
      vertexShader: `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vPos;
        void main() {
          vec3 n = normalize(position);
          float wobble = sin(n.x * 6.0 + uTime * 18.0) * cos(n.y * 7.0 - uTime * 16.0) * 0.08;
          vPos = position;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position + n * wobble, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vPos;
        void main() {
          float ndv = max(dot(normalize(vNormal), normalize(vViewPos)), 0.0);
          float rim = pow(1.0 - ndv, 1.65);
          float vein = abs(sin(vPos.x * 9.0 + vPos.y * 6.0 + uTime * 20.0) * cos(vPos.z * 8.0 - uTime * 17.0));
          float fil = smoothstep(0.08, 0.35, vein);
          vec3 col = mix(vec3(1.0, 0.96, 0.85), vec3(1.0, 0.45, 0.14), clamp(rim * 0.9 + (1.0 - fil) * 0.35, 0.0, 1.0));
          float alpha = clamp((0.35 + rim * 0.65) * uAlpha, 0.0, 1.0);
          gl_FragColor = vec4(col * 1.55, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sphGeo = new THREE.SphereGeometry(1.05, 22, 18);
    this.sphere = new THREE.Mesh(sphGeo, this.sphereMat);
    this.sphere.position.set(originX, groundY + 2.8, 0.16);
    this.group.add(this.sphere);
    this.disposables.push(sphGeo, this.sphereMat);

    // Snaking floor burn trace under the bouncing ball lightning
    const scGeo = new THREE.PlaneGeometry(4.8, 0.72);
    this.scorchMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.scorch = new THREE.Mesh(scGeo, this.scorchMat);
    this.scorch.rotation.x = -Math.PI * 0.5;
    this.scorch.position.set(originX + facing * 1.8, groundY + 0.04, 0.06);
    this.group.add(this.scorch, this.arcGroup);
    this.disposables.push(scGeo, this.scorchMat);

    this.light = new THREE.PointLight('#fb923c', 6.0, 10.5, 1.5);
    this.light.position.copy(this.sphere.position);
    this.group.add(this.light);
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    this.sphereMat.uniforms.uTime.value = timeSec;

    let bx = this.originX;
    let by = this.groundY + 2.8;
    if (p < 0.25) {
      const t = p / 0.25;
      by = this.groundY + 2.4 + Math.sin(t * Math.PI) * 1.4;
      this.sphere.scale.setScalar(0.85 + t * 0.28);
    } else if (p < 0.42) {
      const t = (p - 0.25) / 0.17;
      bx = this.originX + this.facing * t * 1.6;
      by = THREE.MathUtils.lerp(this.groundY + 3.1, this.groundY + 0.72, t * t);
      this.sphere.scale.set(0.88, 1.32, 0.88);
    } else {
      // Skittering snake-bounce roll across stone floor!
      const t = (p - 0.42) / 0.58;
      bx = this.originX + this.facing * (1.6 + t * 3.2);
      by = this.groundY + 0.62 + Math.abs(Math.sin(t * Math.PI * 3.0)) * 0.85 * (1 - t);
      this.sphere.scale.setScalar(1.15 * (1 - t * 0.35));
      this.scorchMat.opacity = 0.72 * (1 - t);
    }
    this.sphere.position.set(bx, by, 0.16);
    this.light.position.set(bx, by + 0.2, 0.9);
    this.light.intensity = 8.5 * (1 - p * 0.72);
    this.sphereMat.uniforms.uAlpha.value = Math.max(0, 1 - Math.max(0, p - 0.65) / 0.35);

    this.reseed += dt;
    if (this.reseed >= 0.046 && p < 0.86) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      // 4 short capillary plasma whiskers sprouting off the ball lightning shell
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2;
        const rStart = this.sphere.position.clone();
        const rEnd = rStart.clone().add(new THREE.Vector3(Math.cos(a) * 1.65, Math.sin(a) * 1.35, 0.18));
        this.arcGroup.add(
          buildJaggedRibbon({
            start: rStart,
            end: rEnd,
            segments: 6,
            jitter: 0.24,
            width: 0.055 * (1 - p * 0.5),
            color: i % 2 === 0 ? '#fff7ed' : '#fb923c',
            opacity: 0.92 * (1 - p * 0.6),
          })
        );
      }
    } else if (p >= 0.86) {
      clearDynamicMeshes(this.arcGroup);
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.arcGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Bespoke Live Projectile Renderers for 'charge_minus', 'capacitor_blade', 'cloud_bolt'
// ════════════════════════════════════════════════════════════════════════════
export class PikachuBespokeProjectileManager {
  readonly group = new THREE.Group();
  private visuals = new Map<number, { root: THREE.Group; variant: string; disposables: { dispose: () => void }[] }>();

  private barGeo = new THREE.BoxGeometry(0.62, 0.14, 0.12);
  private ringGeo = new THREE.TorusGeometry(0.46, 0.045, 6, 18);
  private bladeGeo = new THREE.ConeGeometry(0.24, 1.35, 4);
  private boltTipGeo = new THREE.OctahedronGeometry(0.32, 0);

  sync(projectiles: ProjectileSnapshot[], timeSec: number): void {
    const alive = new Set<number>();

    for (const p of projectiles) {
      if (
        p.visualVariant !== 'charge_minus' &&
        p.visualVariant !== 'capacitor_blade' &&
        p.visualVariant !== 'cloud_bolt' &&
        p.visualVariant !== 'faraday_dart' &&
        p.visualVariant !== 'emp_wave'
      ) {
        continue;
      }
      alive.add(p.id);
      let entry = this.visuals.get(p.id);
      if (!entry) {
        const root = new THREE.Group();
        const disposables: { dispose: () => void }[] = [];
        if (p.visualVariant === 'charge_minus') {
          const mat = new THREE.MeshBasicMaterial({ color: '#22d3ee', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.96 });
          const minusBar = new THREE.Mesh(this.barGeo, mat);
          const ring = new THREE.Mesh(this.ringGeo, mat);
          root.add(minusBar, ring);
          disposables.push(mat);
        } else if (p.visualVariant === 'capacitor_blade') {
          const mat = new THREE.MeshBasicMaterial({ color: p.color, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95 });
          const tip = new THREE.Mesh(this.bladeGeo, mat);
          tip.rotation.z = -Math.PI * 0.5;
          const halo = new THREE.Mesh(this.ringGeo, mat);
          halo.scale.set(0.45, 0.95, 0.45);
          root.add(tip, halo);
          disposables.push(mat);
        } else if (p.visualVariant === 'cloud_bolt') {
          const mat = new THREE.MeshBasicMaterial({ color: p.color, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.96 });
          const spear = new THREE.Mesh(this.bladeGeo, mat);
          spear.scale.set(0.65, 1.35, 0.65);
          spear.rotation.z = Math.PI;
          root.add(spear);
          disposables.push(mat);
        } else if (p.visualVariant === 'faraday_dart') {
          const mat = new THREE.MeshStandardMaterial({ color: '#d97706', emissive: '#06b6d4', emissiveIntensity: 1.5, metalness: 0.78, roughness: 0.22 });
          const pin = new THREE.Mesh(this.bladeGeo, mat);
          pin.rotation.z = -Math.PI * 0.5;
          pin.scale.set(0.55, 0.9, 0.55);
          root.add(pin);
          disposables.push(mat);
        } else {
          // emp_wave
          const mat = new THREE.MeshBasicMaterial({ color: '#fef08a', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
          const wave = new THREE.Mesh(this.ringGeo, mat);
          wave.scale.set(1.4, 1.9, 1.0);
          root.add(wave);
          disposables.push(mat);
        }
        this.group.add(root);
        entry = { root, variant: p.visualVariant, disposables };
        this.visuals.set(p.id, entry);
      }

      entry.root.position.set(p.x, p.y, 0.16);
      if (p.visualVariant === 'charge_minus') {
        entry.root.rotation.z = timeSec * 12;
      } else if (p.visualVariant === 'capacitor_blade' || p.visualVariant === 'cloud_bolt' || p.visualVariant === 'faraday_dart') {
        entry.root.rotation.z = Math.atan2(p.vy, p.vx);
      } else {
        entry.root.scale.setScalar(1.0 + Math.sin(timeSec * 24) * 0.12);
      }
    }

    for (const [id, entry] of this.visuals.entries()) {
      if (!alive.has(id)) {
        this.group.remove(entry.root);
        entry.disposables.forEach((d) => d.dispose());
        this.visuals.delete(id);
      }
    }
  }

  clear(): void {
    for (const entry of this.visuals.values()) {
      this.group.remove(entry.root);
      entry.disposables.forEach((d) => d.dispose());
    }
    this.visuals.clear();
  }

  dispose(): void {
    this.clear();
    this.barGeo.dispose();
    this.ringGeo.dispose();
    this.bladeGeo.dispose();
    this.boltTipGeo.dispose();
  }
}
