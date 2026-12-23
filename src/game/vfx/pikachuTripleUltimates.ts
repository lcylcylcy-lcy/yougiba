import * as THREE from 'three';
import { BespokeVfxEffect, buildJaggedRibbon, clearDynamicMeshes } from './pikaVfxHelpers';

/**
 * 6 Bespoke Standalone 3D VFX Modules for Pikachu Triple Ultimate Skills:
 *  - '123' FaradayCageVfx     (法拉第籠・四極圍困放電)
 *  - '132' RailgunVfx         (電磁軌道砲・音爆穿透)
 *  - '213' AuroraCurtainVfx   (帶電塵捲・電漿極光帶)
 *  - '231' StormCloudVfx      (積雨電網・對流雷雲陣)
 *  - '312' OscilloscopeVfx    (示波器裂縫・正交駐波)
 *  - '321' EmpBlackoutVfx     (地磁反轉・超新星停電衝擊)
 *
 * Each module uses its own unique spatial silhouette, color palette, GLSL shader,
 * timing curve, and dynamic lighting — ZERO overlap with Pikachu '1', '13',
 * or any Single/Double skill, and ZERO shared vfx.ts templates.
 */

// ════════════════════════════════════════════════════════════════════════════
// SKILL '123' — 法拉第籠・四極圍困放電 (Octahedral Faraday Cage Implosion)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuFaradayCageVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 1.18;
  private center: THREE.Vector3;
  private pins: { grp: THREE.Group; targetY: number; tipMat: THREE.MeshBasicMaterial }[] = [];
  private pinTips: THREE.Vector3[] = [];
  private cageWire: THREE.LineSegments;
  private cageWireMat: THREE.LineBasicMaterial;
  private cageShell: THREE.Mesh;
  private cageShellMat: THREE.ShaderMaterial;
  private apexTop: THREE.Vector3;
  private apexBot: THREE.Vector3;
  private arcGroup = new THREE.Group();
  private searRing: THREE.Mesh;
  private searMat: THREE.MeshBasicMaterial;
  private light: THREE.PointLight;
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    const cx = originX + facing * 3.6;
    this.center = new THREE.Vector3(cx, groundY + 2.35, 0.08);
    this.apexTop = new THREE.Vector3(cx, groundY + 4.85, 0.08);
    this.apexBot = new THREE.Vector3(cx, groundY + 0.16, 0.08);

    // 4 Brass Corner Needle Pins planted in a diamond/square footprint around target
    const r = 2.15;
    const corners: [number, number][] = [
      [cx - r, -r * 0.52],
      [cx + r, -r * 0.52],
      [cx + r, r * 0.52],
      [cx - r, r * 0.52],
    ];
    const shaftGeo = new THREE.CylinderGeometry(0.055, 0.09, 2.3, 8);
    const tipGeo = new THREE.OctahedronGeometry(0.18, 0);
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c88a2e',
      metalness: 0.86,
      roughness: 0.24,
    });
    const baseRingGeo = new THREE.TorusGeometry(0.24, 0.035, 6, 14);
    baseRingGeo.rotateX(Math.PI * 0.5);
    this.disposables.push(shaftGeo, tipGeo, brassMat, baseRingGeo);

    corners.forEach(([px, pz]) => {
      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, brassMat);
      shaft.position.y = 1.15;
      const tipMat = new THREE.MeshBasicMaterial({
        color: '#a855f7',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.y = 2.4;
      const collar = new THREE.Mesh(baseRingGeo, tipMat);
      collar.position.y = 0.08;
      grp.add(shaft, tip, collar);
      grp.position.set(px, groundY + 4.8, pz);
      this.group.add(grp);
      this.pins.push({ grp, targetY: groundY, tipMat });
      this.pinTips.push(new THREE.Vector3(px, groundY + 2.4, pz));
      this.disposables.push(tipMat);
    });

    // Octahedral Faraday cage wireframe + translucent Fresnel glass shell
    const octGeo = new THREE.OctahedronGeometry(2.55, 0);
    const edgesGeo = new THREE.EdgesGeometry(octGeo);
    this.cageWireMat = new THREE.LineBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    this.cageWire = new THREE.LineSegments(edgesGeo, this.cageWireMat);
    this.cageWire.position.copy(this.center);
    this.cageWire.scale.set(1.08, 0.98, 0.72);
    this.group.add(this.cageWire);

    this.cageShellMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vPos;
        void main() {
          vPos = position;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vPos;
        void main() {
          float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
          float rim = pow(1.0 - ndv, 1.6);
          float grid = step(0.86, abs(sin((vPos.x + vPos.y) * 9.0 + uTime * 8.0)));
          vec3 col = mix(vec3(0.08, 0.85, 1.0), vec3(0.72, 0.35, 1.0), rim);
          float alpha = (rim * 0.55 + grid * 0.42) * uIntensity;
          gl_FragColor = vec4(col * 1.45, clamp(alpha, 0.0, 0.92));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.cageShell = new THREE.Mesh(octGeo, this.cageShellMat);
    this.cageShell.position.copy(this.center);
    this.cageShell.scale.copy(this.cageWire.scale);
    this.group.add(this.cageShell, this.arcGroup);
    this.disposables.push(octGeo, edgesGeo, this.cageWireMat, this.cageShellMat);

    // Ground containment ring
    const searGeo = new THREE.RingGeometry(1.7, 2.35, 4);
    this.searMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.searRing = new THREE.Mesh(searGeo, this.searMat);
    this.searRing.rotation.x = -Math.PI * 0.5;
    this.searRing.rotation.z = Math.PI * 0.25;
    this.searRing.position.set(cx, groundY + 0.045, 0.08);
    this.group.add(this.searRing);
    this.disposables.push(searGeo, this.searMat);

    this.light = new THREE.PointLight('#22d3ee', 2.0, 14, 1.4);
    this.light.position.copy(this.center).add(new THREE.Vector3(0, 0.4, 1.6));
    this.group.add(this.light);
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    this.cageShellMat.uniforms.uTime.value = timeSec;

    // Phase 1 (0..0.2): 4 brass corner pins drop & lock into arena floor
    if (p < 0.2) {
      const t = p / 0.2;
      const ease = 1 - Math.pow(1 - t, 3);
      this.pins.forEach((pin) => {
        pin.grp.position.y = THREE.MathUtils.lerp(pin.targetY + 4.8, pin.targetY, ease);
      });
      this.searMat.opacity = t * 0.65;
      this.light.intensity = 2.0 + t * 3.0;
    }
    // Phase 2 (0.2..0.64): Faraday cage energizes & cross-arcs fire inward toward center
    else if (p < 0.64) {
      const t = (p - 0.2) / 0.44;
      this.pins.forEach((pin) => {
        pin.grp.position.y = pin.targetY;
        pin.tipMat.color.set(t > 0.6 ? '#ffffff' : '#22d3ee');
      });
      const scale = 1.0 + Math.sin(t * Math.PI) * 0.06;
      this.cageWire.scale.set(1.08 * scale, 0.98 * scale, 0.72 * scale);
      this.cageShell.scale.copy(this.cageWire.scale);
      this.cageWireMat.opacity = 0.85 * Math.min(1, t * 2.5);
      this.cageShellMat.uniforms.uIntensity.value = 0.4 + t * 0.6;
      this.searMat.opacity = 0.78;
      this.light.color.set(t > 0.5 ? '#c084fc' : '#22d3ee');
      this.light.intensity = 5.0 + t * 6.5;
    }
    // Phase 3 (0.64..1.0): Implosive pinch discharge collapse & fade
    else {
      const t = (p - 0.64) / 0.36;
      const pinch = t < 0.32 ? 1.0 - (t / 0.32) * 0.72 : 0.28 + ((t - 0.32) / 0.68) * 1.45;
      this.cageWire.scale.set(1.08 * pinch, 0.98 * pinch, 0.72 * pinch);
      this.cageShell.scale.copy(this.cageWire.scale);
      this.cageWireMat.opacity = Math.max(0, (1 - t) * 0.95);
      this.cageShellMat.uniforms.uIntensity.value = Math.max(0, (1 - t) * 1.1);
      this.searMat.opacity = Math.max(0, (1 - t) * 0.85);
      this.pins.forEach((pin) => {
        pin.grp.position.y = pin.targetY - t * 0.5;
        pin.tipMat.opacity = Math.max(0, 1 - t);
      });
      this.light.color.set('#ffffff');
      this.light.intensity = 14.0 * Math.pow(1 - t, 1.8);
    }

    this.reseed += dt;
    if (this.reseed >= 0.044 && p >= 0.16 && p < 0.86) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      const fade = p < 0.64 ? 1 : 1 - (p - 0.64) / 0.36;
      // Perimeter edge arcs connecting adjacent corner pins
      for (let i = 0; i < 4; i++) {
        const a = this.pinTips[i];
        const b = this.pinTips[(i + 1) % 4];
        this.arcGroup.add(
          buildJaggedRibbon({
            start: a,
            end: b,
            segments: 7,
            jitter: 0.18,
            width: 0.055 * fade,
            color: i % 2 === 0 ? '#22d3ee' : '#c084fc',
            opacity: fade * 0.85,
          })
        );
        // Edge-to-center cross-arc imploding onto the locked zone
        this.arcGroup.add(
          buildJaggedRibbon({
            start: a,
            end: this.center,
            segments: 8,
            jitter: 0.24,
            width: (p > 0.55 ? 0.11 : 0.06) * fade,
            color: p > 0.58 ? '#ffffff' : '#67e8f9',
            opacity: fade * 0.94,
          })
        );
      }
      // Vertical top-to-bottom cage spindle arcs
      this.arcGroup.add(
        buildJaggedRibbon({
          start: this.apexTop,
          end: this.apexBot,
          segments: 10,
          jitter: 0.28,
          width: (p > 0.58 ? 0.16 : 0.075) * fade,
          color: '#e879f9',
          opacity: fade * 0.92,
        })
      );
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
// SKILL '132' — 電磁軌道砲・音爆穿透 (Twin Railgun Tracks + Mach Vapor Cone)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuRailgunVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 0.96;
  private facing: 1 | -1;
  private startX: number;
  private railY: number;
  private rails: THREE.Mesh[] = [];
  private railGlowMats: THREE.MeshBasicMaterial[] = [];
  private vaporCone: THREE.Mesh;
  private vaporMat: THREE.ShaderMaterial;
  private shockDiscs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; triggerAt: number }[] = [];
  private arcGroup = new THREE.Group();
  private light: THREE.PointLight;
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    this.facing = facing;
    this.startX = originX;
    this.railY = groundY + 1.55;

    const railLen = 10.5;
    const railGeo = new THREE.BoxGeometry(railLen, 0.12, 0.22);
    const cobaltMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      emissive: '#3b82f6',
      emissiveIntensity: 0.95,
      metalness: 0.82,
      roughness: 0.24,
    });
    const stripGeo = new THREE.BoxGeometry(railLen, 0.05, 0.28);
    this.disposables.push(railGeo, stripGeo, cobaltMat);

    // Twin parallel horizontal copper/cobalt magnetic accelerator rails
    for (const dy of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(railGeo, cobaltMat);
      rail.position.set(originX + facing * (railLen * 0.5 - 0.6), this.railY + dy, 0.15);
      const glowMat = new THREE.MeshBasicMaterial({
        color: '#93c5fd',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const strip = new THREE.Mesh(stripGeo, glowMat);
      strip.position.y = dy > 0 ? -0.08 : 0.08;
      rail.add(strip);
      this.group.add(rail);
      this.rails.push(rail);
      this.railGlowMats.push(glowMat);
      this.disposables.push(glowMat);
    }

    // Translucent aerodynamic GLSL Mach Vapor Cone piercing between the rails
    const coneGeo = new THREE.ConeGeometry(1.55, 3.8, 28, 1, true);
    coneGeo.rotateZ(-Math.PI * 0.5 * facing);
    this.vaporMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
          float rim = pow(1.0 - ndv, 1.45);
          float streak = 0.72 + 0.28 * sin(vUv.y * 28.0 - uTime * 36.0);
          float tip = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
          vec3 col = mix(vec3(0.75, 0.92, 1.0), vec3(1.0, 0.96, 0.72), rim * 0.5);
          gl_FragColor = vec4(col * 1.5, tip * (0.28 + rim * 0.78) * streak * uAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.vaporCone = new THREE.Mesh(coneGeo, this.vaporMat);
    this.vaporCone.position.set(originX, this.railY, 0.18);
    this.group.add(this.vaporCone);
    this.disposables.push(coneGeo, this.vaporMat);

    // 5 equidistant supersonic shockwave rings erupting along the barrel
    const discGeo = new THREE.TorusGeometry(0.95, 0.055, 8, 28);
    discGeo.rotateY(Math.PI * 0.5);
    this.disposables.push(discGeo);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ffffff' : '#60a5fa',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, m);
      disc.position.set(originX + facing * (1.1 + i * 1.85), this.railY, 0.18);
      this.group.add(disc);
      this.shockDiscs.push({ mesh: disc, mat: m, triggerAt: 0.28 + i * 0.055 });
      this.disposables.push(m);
    }

    this.light = new THREE.PointLight('#60a5fa', 3.5, 13, 1.5);
    this.light.position.set(originX, this.railY, 1.4);
    this.group.add(this.light, this.arcGroup);
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    this.vaporMat.uniforms.uTime.value = timeSec;

    // Phase 1 (0..0.28): Rails snap open and charge with cobalt Lorentz hum
    if (p < 0.28) {
      const t = p / 0.28;
      this.rails.forEach((r, i) => {
        r.scale.x = 0.08 + t * 0.92;
        r.position.y = this.railY + (i === 0 ? -0.62 : 0.62) * (0.45 + 0.55 * t);
      });
      this.vaporMat.uniforms.uAlpha.value = 0;
      this.light.intensity = 3.5 + t * 5.0;
    }
    // Phase 2 (0.28..0.64): Mach cone rips forward breaking the sound barrier!
    else if (p < 0.64) {
      const t = (p - 0.28) / 0.36;
      const travelX = this.startX + this.facing * THREE.MathUtils.lerp(0.6, 10.2, t);
      this.vaporCone.position.x = travelX;
      this.vaporCone.scale.setScalar(0.85 + Math.sin(t * Math.PI) * 0.45);
      this.vaporMat.uniforms.uAlpha.value = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.96;
      this.light.position.x = travelX;
      this.light.color.set('#ffffff');
      this.light.intensity = 12.5 * (1 - t * 0.25);
    }
    // Phase 3 (0.64..1.0): Rails dissipate into electric mist
    else {
      const t = (p - 0.64) / 0.36;
      this.vaporMat.uniforms.uAlpha.value = Math.max(0, 0.35 * (1 - t));
      this.rails.forEach((r) => {
        r.scale.y = Math.max(0.08, 1 - t * 0.92);
      });
      this.railGlowMats.forEach((m) => (m.opacity = Math.max(0, 0.92 * (1 - t))));
      this.light.intensity = 9.0 * (1 - t);
    }

    for (const sd of this.shockDiscs) {
      const local = p - sd.triggerAt;
      if (local < 0) continue;
      const t = Math.min(1, local / 0.42);
      sd.mesh.scale.setScalar(0.55 + t * 1.95);
      sd.mat.opacity = Math.max(0, (1 - t) * 0.92);
    }

    this.reseed += dt;
    if (this.reseed >= 0.042 && p < 0.78) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      const fade = p < 0.64 ? 1 : 1 - (p - 0.64) / 0.36;
      for (let i = 0; i < 3; i++) {
        const ax = this.startX + this.facing * (0.4 + Math.random() * 8.2);
        this.arcGroup.add(
          buildJaggedRibbon({
            start: new THREE.Vector3(ax, this.railY - 0.62, 0.22),
            end: new THREE.Vector3(ax + this.facing * 0.35, this.railY + 0.62, 0.22),
            segments: 5,
            jitter: 0.16,
            width: 0.055 * fade,
            color: i === 0 ? '#ffffff' : '#facc15',
            opacity: fade * 0.88,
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
// SKILL '213' — 帶電塵捲・電漿極光帶 (Floor ∞ Loop + Waving Aurora Curtains)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuAuroraCurtainVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 1.24;
  private center: THREE.Vector3;
  private curtains: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; phase: number }[] = [];
  private trackMesh: THREE.Mesh;
  private trackMat: THREE.MeshBasicMaterial;
  private sparkGroup = new THREE.Group();
  private light: THREE.PointLight;
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number) {
    this.center = new THREE.Vector3(originX, groundY, 0.06);

    // Closed ∞ (lemniscate) magnetic ground loop trace
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const denom = 1 + Math.sin(a) * Math.sin(a);
      const lx = (3.4 * Math.cos(a)) / denom;
      const lz = (2.1 * Math.sin(a) * Math.cos(a)) / denom;
      pts.push(new THREE.Vector3(originX + lx, groundY + 0.08, lz));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.065, 6, true);
    this.trackMat = new THREE.MeshBasicMaterial({
      color: '#2dd4bf',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.trackMesh = new THREE.Mesh(tubeGeo, this.trackMat);
    this.group.add(this.trackMesh);
    this.disposables.push(tubeGeo, this.trackMat);

    // 3 tall undulating vertical GLSL plasma aurora curtains rising from the ∞ track
    const palette: [string, string, number, number][] = [
      ['#14b8a6', '#fde047', -1.1, 0.0],
      ['#38bdf8', '#f472b6', 0.0, 2.1],
      ['#2dd4bf', '#a7f3d0', 1.1, 4.2],
    ];
    palette.forEach(([colA, colB, zOff, phase], idx) => {
      const geo = new THREE.PlaneGeometry(6.8, 4.6, 36, 10);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: phase },
          uOpacity: { value: 0 },
          uColA: { value: new THREE.Color(colA) },
          uColB: { value: new THREE.Color(colB) },
        },
        vertexShader: `
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float wave = sin(p.x * 1.15 + uTime * 3.8 + uPhase) * 0.55;
            float wave2 = cos(p.x * 2.1 - uTime * 2.9 + uPhase) * 0.25;
            p.z += (wave + wave2) * (0.35 + vUv.y * 0.85);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uPhase;
          uniform float uOpacity;
          uniform vec3 uColA;
          uniform vec3 uColB;
          varying vec2 vUv;
          void main() {
            float fold = 0.5 + 0.5 * sin(vUv.x * 18.0 + uTime * 5.0 + uPhase + vUv.y * 3.0);
            float ray = 0.55 + 0.45 * sin(vUv.x * 46.0 - uTime * 7.5 + uPhase);
            float vEnv = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 1.15);
            float hEnv = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
            vec3 col = mix(uColA, uColB, clamp(vUv.y * 0.78 + fold * 0.35, 0.0, 1.0));
            float alpha = vEnv * hEnv * (0.35 + ray * 0.65) * uOpacity;
            gl_FragColor = vec4(col * 1.4, clamp(alpha, 0.0, 0.82));
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(originX, groundY + 2.35 + idx * 0.18, zOff * 0.55);
      mesh.rotation.y = (idx - 1) * 0.28;
      this.group.add(mesh);
      this.curtains.push({ mesh, mat, phase });
      this.disposables.push(geo, mat);
    });

    this.group.add(this.sparkGroup);
    this.light = new THREE.PointLight('#2dd4bf', 5.5, 13, 1.4);
    this.light.position.set(originX, groundY + 2.2, 1.2);
    this.group.add(this.light);
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    const env = p < 0.18 ? p / 0.18 : p < 0.72 ? 1 : 1 - (p - 0.72) / 0.28;

    this.curtains.forEach((c) => {
      c.mat.uniforms.uTime.value = timeSec;
      c.mat.uniforms.uOpacity.value = env * 0.86;
    });
    this.trackMat.opacity = env * 0.92;
    this.light.intensity = env * 8.5;
    this.light.color.set(p > 0.45 ? '#fde047' : '#2dd4bf');

    this.reseed += dt;
    if (this.reseed >= 0.055 && p < 0.85) {
      this.reseed = 0;
      clearDynamicMeshes(this.sparkGroup);
      // Gentle rising aurora ionization wisps dancing along the ∞ loop
      for (let i = 0; i < 3; i++) {
        const rx = this.center.x + (Math.random() - 0.5) * 5.6;
        this.sparkGroup.add(
          buildJaggedRibbon({
            start: new THREE.Vector3(rx, this.center.y + 0.12, (Math.random() - 0.5) * 0.8),
            end: new THREE.Vector3(rx + (Math.random() - 0.5) * 1.1, this.center.y + 2.4 + Math.random() * 1.8, 0.2),
            segments: 6,
            jitter: 0.22,
            width: 0.045 * env,
            color: i === 0 ? '#fde047' : i === 1 ? '#2dd4bf' : '#f472b6',
            opacity: env * 0.82,
          })
        );
      }
    } else if (p >= 0.85) {
      clearDynamicMeshes(this.sparkGroup);
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.sparkGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '231' — 積雨電網・對流雷雲陣 (Dark Slate-Teal Storm Cloud + 3 Bolts)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuStormCloudVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 1.28;
  private cloudDeck = new THREE.Group();
  private cloudMat: THREE.MeshStandardMaterial;
  private strikeTargets: { x: number; y: number; ring: THREE.Mesh; ringMat: THREE.MeshBasicMaterial; strikeAt: number; struck: boolean }[] = [];
  private arcGroup = new THREE.Group();
  private sheetFlashLight: THREE.PointLight;
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    // Low heavy dark slate-teal cumulonimbus cloud deck above the forward lane
    const cloudX = originX + facing * 3.8;
    const cloudY = groundY + 6.1;

    this.cloudMat = new THREE.MeshStandardMaterial({
      color: '#1f3644',
      emissive: '#38bdf8',
      emissiveIntensity: 0.08,
      roughness: 0.94,
      metalness: 0.04,
      transparent: true,
      opacity: 0,
    });
    const puffGeo = new THREE.IcosahedronGeometry(1.0, 2);
    this.disposables.push(puffGeo, this.cloudMat);

    const puffs: [number, number, number, number, number][] = [
      [0, 0.25, 0, 2.2, 0.72],
      [-2.1, -0.05, 0.15, 1.55, 0.65],
      [2.1, 0.05, -0.1, 1.65, 0.68],
      [-3.5, -0.18, 0.0, 1.15, 0.56],
      [3.55, -0.12, 0.12, 1.2, 0.58],
      [-0.95, 0.68, -0.2, 1.4, 0.65],
      [1.05, 0.65, 0.18, 1.35, 0.62],
    ];
    puffs.forEach(([ox, oy, oz, sx, sy]) => {
      const m = new THREE.Mesh(puffGeo, this.cloudMat);
      m.position.set(ox, oy, oz);
      m.scale.set(sx, sy, 1.05);
      this.cloudDeck.add(m);
    });
    this.cloudDeck.position.set(cloudX, cloudY, 0.08);
    this.group.add(this.cloudDeck, this.arcGroup);

    // 3 staggered ground warning rings matching the staggered cloud lightning bolts
    const ringGeo = new THREE.RingGeometry(0.45, 0.85, 24);
    this.disposables.push(ringGeo);
    const offsets = [
      { dx: 1.8, at: 0.24 },
      { dx: 4.3, at: 0.42 },
      { dx: 6.7, at: 0.6 },
    ];
    offsets.forEach(({ dx, at }) => {
      const rMat = new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, rMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(originX + facing * dx, groundY + 0.045, 0.08);
      this.group.add(ring);
      this.strikeTargets.push({ x: originX + facing * dx, y: groundY, ring, ringMat: rMat, strikeAt: at, struck: false });
      this.disposables.push(rMat);
    });

    this.sheetFlashLight = new THREE.PointLight('#bae6fd', 1.5, 16, 1.3);
    this.sheetFlashLight.position.set(cloudX, cloudY - 0.8, 1.2);
    this.group.add(this.sheetFlashLight);
  }

  update(dt: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    const cloudEnv = p < 0.16 ? p / 0.16 : p < 0.78 ? 1 : 1 - (p - 0.78) / 0.22;
    this.cloudMat.opacity = cloudEnv * 0.94;
    this.cloudDeck.position.y += Math.sin(this.age * 4) * 0.002;

    // Internal volumetric sheet-lightning flickering inside cloud deck
    const sheetPulse = Math.max(0, Math.sin(this.age * 26) * Math.sin(this.age * 11));
    this.cloudMat.emissiveIntensity = 0.08 + sheetPulse * 0.85 * cloudEnv;
    this.sheetFlashLight.intensity = 2.0 + sheetPulse * 8.5 * cloudEnv;

    this.strikeTargets.forEach((st) => {
      if (p < st.strikeAt) {
        const warnT = Math.max(0, p / st.strikeAt);
        st.ringMat.opacity = warnT * 0.85;
        st.ring.scale.setScalar(1.3 - warnT * 0.38);
      } else {
        const after = Math.min(1, (p - st.strikeAt) / 0.28);
        st.ringMat.opacity = Math.max(0, (1 - after) * 0.95);
        st.ring.scale.setScalar(0.95 + after * 1.45);
      }
    });

    this.reseed += dt;
    if (this.reseed >= 0.044) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      this.strikeTargets.forEach((st) => {
        if (p >= st.strikeAt && p <= st.strikeAt + 0.24) {
          const localFade = 1 - (p - st.strikeAt) / 0.24;
          const top = new THREE.Vector3(st.x + (Math.random() - 0.5) * 0.55, st.y + 5.75, 0.14);
          const bot = new THREE.Vector3(st.x, st.y + 0.08, 0.14);
          this.arcGroup.add(
            buildJaggedRibbon({ start: top, end: bot, segments: 11, jitter: 0.42, width: 0.16 * localFade + 0.04, color: '#ffffff', opacity: localFade })
          );
          this.arcGroup.add(
            buildJaggedRibbon({ start: top, end: bot, segments: 11, jitter: 0.58, width: 0.28 * localFade, color: '#38bdf8', opacity: localFade * 0.65 })
          );
          // Tiny crooked fork branch halfway down
          const mid = top.clone().lerp(bot, 0.48);
          this.arcGroup.add(
            buildJaggedRibbon({
              start: mid,
              end: mid.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, -1.6, 0.2)),
              segments: 6,
              jitter: 0.24,
              width: 0.05 * localFade,
              color: '#fde047',
              opacity: localFade * 0.85,
            })
          );
        }
      });
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.arcGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '312' — 示波器裂縫・正交駐波 (Dual Orthogonal Sine Waves → Node Burst)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuOscilloscopeVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 1.04;
  private center: THREE.Vector3;
  private gridLines: THREE.LineSegments;
  private gridMat: THREE.LineBasicMaterial;
  private waveGroup = new THREE.Group();
  private nodeCore: THREE.Mesh;
  private nodeMat: THREE.MeshBasicMaterial;
  private nodeRing: THREE.Mesh;
  private nodeRingMat: THREE.MeshBasicMaterial;
  private light: THREE.PointLight;
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number, facing: 1 | -1) {
    this.center = new THREE.Vector3(originX + facing * 1.9, groundY + 1.45, 0.14);

    // Subtle cyan oscilloscope graticule backdrop
    const pts: number[] = [];
    const w = 4.6;
    const h = 2.6;
    for (let i = -3; i <= 3; i++) {
      const x = (i / 3) * (w * 0.5);
      pts.push(x, -h * 0.5, 0, x, h * 0.5, 0);
    }
    for (let j = -2; j <= 2; j++) {
      const y = (j / 2) * (h * 0.5);
      pts.push(-w * 0.5, y, 0, w * 0.5, y, 0);
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.gridMat = new THREE.LineBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    this.gridLines = new THREE.LineSegments(gGeo, this.gridMat);
    this.gridLines.position.copy(this.center).setZ(-0.08);
    this.group.add(this.gridLines, this.waveGroup);
    this.disposables.push(gGeo, this.gridMat);

    // Resonant central node sphere & collapse shock ring
    const nGeo = new THREE.OctahedronGeometry(0.45, 2);
    this.nodeMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.nodeCore = new THREE.Mesh(nGeo, this.nodeMat);
    this.nodeCore.position.copy(this.center);

    const nrGeo = new THREE.RingGeometry(0.55, 0.88, 32);
    this.nodeRingMat = new THREE.MeshBasicMaterial({
      color: '#f472b6',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.nodeRing = new THREE.Mesh(nrGeo, this.nodeRingMat);
    this.nodeRing.position.copy(this.center);
    this.group.add(this.nodeCore, this.nodeRing);
    this.disposables.push(nGeo, this.nodeMat, nrGeo, this.nodeRingMat);

    this.light = new THREE.PointLight('#22d3ee', 3.0, 12, 1.5);
    this.light.position.copy(this.center).add(new THREE.Vector3(0, 0, 1.1));
    this.group.add(this.light);
  }

  private buildSineTube(freq: number, amp: number, phase: number, color: string, opacity: number, vertical: boolean): THREE.Mesh {
    const pts: THREE.Vector3[] = [];
    const span = vertical ? 2.8 : 4.8;
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps - 0.5;
      const env = Math.cos(u * Math.PI);
      const val = Math.sin(u * Math.PI * 2 * freq + phase) * amp * Math.max(0.15, env);
      if (vertical) {
        pts.push(new THREE.Vector3(this.center.x + val, this.center.y + u * span, this.center.z + 0.08));
      } else {
        pts.push(new THREE.Vector3(this.center.x + u * span, this.center.y + val, this.center.z + 0.08));
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 36, 0.048, 5, false);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.Mesh(geo, mat);
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;

    // Phase 1 (0..0.56): Frequency ramps up as cyan + magenta orthogonal waves lock onto center
    if (p < 0.56) {
      const t = p / 0.56;
      this.gridMat.opacity = 0.28 * Math.min(1, t * 2.2);
      this.nodeMat.opacity = t * 0.85;
      this.nodeCore.scale.setScalar(0.35 + t * 0.95);
      this.light.intensity = 3.0 + t * 6.0;
    }
    // Phase 2 (0.56..1.0): Resonant node collapse & high-contrast magenta/gold burst
    else {
      const t = (p - 0.56) / 0.44;
      this.gridMat.opacity = Math.max(0, 0.28 * (1 - t));
      this.nodeMat.opacity = Math.max(0, 1 - t * 1.15);
      this.nodeCore.scale.setScalar(1.3 + t * 2.4);
      this.nodeRingMat.opacity = Math.max(0, (1 - t) * 0.95);
      this.nodeRing.scale.setScalar(0.65 + t * 4.4);
      this.light.color.set(t < 0.4 ? '#f472b6' : '#fef08a');
      this.light.intensity = 13.0 * (1 - t);
    }

    this.reseed += dt;
    if (this.reseed >= 0.04 && p < 0.72) {
      this.reseed = 0;
      clearDynamicMeshes(this.waveGroup);
      const tNorm = Math.min(1, p / 0.56);
      const fade = p < 0.56 ? 0.95 : Math.max(0, 1 - (p - 0.56) / 0.16);
      const freq = 2.0 + tNorm * 5.2;
      const amp = 0.92 * (1 - tNorm * 0.42);
      this.waveGroup.add(this.buildSineTube(freq, amp, timeSec * 18, '#22d3ee', fade, false));
      this.waveGroup.add(this.buildSineTube(freq * 0.85, amp * 0.88, -timeSec * 22, '#f472b6', fade, true));
    } else if (p >= 0.72) {
      clearDynamicMeshes(this.waveGroup);
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.waveGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// SKILL '321' — 地磁反轉・超新星停電衝擊 (Blackout Veil + Inverted EMP Dome)
// ════════════════════════════════════════════════════════════════════════════
export class PikachuEmpBlackoutVfx implements BespokeVfxEffect {
  readonly group = new THREE.Group();
  finished = false;
  private age = 0;
  private duration = 1.26;
  private center: THREE.Vector3;
  private blackoutVeil: THREE.Mesh;
  private veilMat: THREE.MeshBasicMaterial;
  private rimTorus: THREE.Mesh;
  private rimMat: THREE.MeshBasicMaterial;
  private empDome: THREE.Mesh;
  private empMat: THREE.ShaderMaterial;
  private arcGroup = new THREE.Group();
  private light: THREE.PointLight;
  private reseed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(originX: number, groundY: number) {
    this.center = new THREE.Vector3(originX, groundY + 1.45, 0.08);

    // Dramatic dark blackout veil dimming surrounding space during charge phase
    const veilGeo = new THREE.SphereGeometry(12.5, 24, 18);
    this.veilMat = new THREE.MeshBasicMaterial({
      color: '#03050d',
      transparent: true,
      opacity: 0,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.blackoutVeil = new THREE.Mesh(veilGeo, this.veilMat);
    this.blackoutVeil.position.copy(this.center);
    this.group.add(this.blackoutVeil);

    // High-contrast golden geomagnetic contour halo encircling the dark vortex
    const rGeo = new THREE.TorusGeometry(1.5, 0.065, 8, 36);
    this.rimMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rimTorus = new THREE.Mesh(rGeo, this.rimMat);
    this.rimTorus.position.copy(this.center);
    this.group.add(this.rimTorus);

    // Inverted concentric EMP shockwave dome tearing outward across the arena
    const domeGeo = new THREE.SphereGeometry(1.0, 28, 20);
    this.empMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uProgress: { value: 0 } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vPos;
        void main() {
          vPos = position;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uProgress;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vPos;
        void main() {
          float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
          float rim = pow(1.0 - ndv, 2.2);
          float band = smoothstep(0.35, 0.85, sin(vPos.y * 14.0 - uTime * 28.0) * 0.5 + 0.5);
          vec3 col = mix(vec3(0.18, 0.85, 1.0), vec3(1.0, 0.92, 0.25), rim);
          float fade = 1.0 - smoothstep(0.45, 1.0, uProgress);
          float alpha = (rim * 0.95 + band * 0.3) * fade;
          gl_FragColor = vec4(col * 1.75, clamp(alpha, 0.0, 0.95));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.empDome = new THREE.Mesh(domeGeo, this.empMat);
    this.empDome.position.copy(this.center);
    this.empDome.scale.setScalar(0.01);
    this.group.add(this.empDome, this.arcGroup);

    this.light = new THREE.PointLight('#fde047', 1.0, 16, 1.4);
    this.light.position.copy(this.center).add(new THREE.Vector3(0, 0.2, 1.5));
    this.group.add(this.light);

    this.disposables.push(veilGeo, this.veilMat, rGeo, this.rimMat, domeGeo, this.empMat);
  }

  update(dt: number, timeSec: number): void {
    this.age += dt;
    if (this.age >= this.duration) {
      this.finished = true;
      return;
    }
    const p = this.age / this.duration;
    this.empMat.uniforms.uTime.value = timeSec;

    // Phase 1 (0..0.38): Blackout sucks light away, only crisp golden rim contour shines
    if (p < 0.38) {
      const t = p / 0.38;
      this.veilMat.opacity = Math.sin(t * Math.PI * 0.5) * 0.62;
      this.rimMat.opacity = 0.95;
      this.rimTorus.scale.setScalar(1.9 - t * 1.15);
      this.rimTorus.rotation.z += dt * 4.0;
      this.empMat.uniforms.uProgress.value = 0;
      this.empDome.scale.setScalar(0.01);
      this.light.intensity = 1.5 + t * 2.5;
    }
    // Phase 2 (0.38..1.0): Sudden EMP blackout rupture — massive inverted shock dome sweeps stage!
    else {
      const t = (p - 0.38) / 0.62;
      this.veilMat.opacity = Math.max(0, 0.62 * (1 - t * 1.8));
      this.rimMat.opacity = Math.max(0, (1 - t) * 0.9);
      this.rimTorus.scale.setScalar(0.75 + t * 5.2);
      this.empMat.uniforms.uProgress.value = t;
      this.empDome.scale.setScalar(0.8 + Math.pow(t, 0.72) * 5.6);
      this.light.intensity = 15.0 * Math.pow(1 - t, 1.5);
      this.light.color.set(t < 0.3 ? '#ffffff' : '#fde047');
    }

    this.reseed += dt;
    if (this.reseed >= 0.044 && p < 0.76) {
      this.reseed = 0;
      clearDynamicMeshes(this.arcGroup);
      const count = p < 0.38 ? 5 : 4;
      const rad = p < 0.38 ? 2.2 - (p / 0.38) * 1.1 : 1.5 + (p - 0.38) * 5.8;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const start = this.center.clone().add(new THREE.Vector3(Math.cos(a) * rad * 0.45, Math.sin(a) * rad * 0.45, 0.25));
        const end = this.center.clone().add(new THREE.Vector3(Math.cos(a + 0.4) * rad, Math.sin(a + 0.4) * rad, 0.25));
        this.arcGroup.add(
          buildJaggedRibbon({
            start,
            end,
            segments: 7,
            jitter: 0.26,
            width: p < 0.38 ? 0.07 : 0.11 * (1 - (p - 0.38) / 0.38),
            color: i % 2 === 0 ? '#fde047' : '#ffffff',
            opacity: 0.94,
          })
        );
      }
    } else if (p >= 0.76) {
      clearDynamicMeshes(this.arcGroup);
    }
  }

  dispose(): void {
    clearDynamicMeshes(this.arcGroup);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}
