import * as THREE from 'three';
import { getCharacter } from '../characters/registry';
import { CharacterDef, FighterSnapshot, PLAYER_COLORS } from '../core/types';
import { ProceduralTextureSet } from './materials';

export interface FighterRig {
  archetype: CharacterDef['rig']['modelArchetype'];
  root: THREE.Group;
  bodyTilt: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  // Species-specific dynamic appendages
  earL?: THREE.Group;
  earR?: THREE.Group;
  tail?: THREE.Group;
  leaf?: THREE.Group;
  cheekGlows?: THREE.Mesh[];
  pitCore?: THREE.Mesh;
  // Combat visuals
  slashArc: THREE.Mesh;
  auraShell?: THREE.Mesh;
  contactShadow: THREE.Mesh;
  slotRing: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  buffRing: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: THREE.Color[];
  baseEmissiveIntensities: number[];
  disposables: { dispose: () => void }[];
  // Smoothed secondary spring state
  earVelL: number;
  earVelR: number;
  tailSwing: number;
  // Animation-transition state (visual only, never feeds simulation)
  smoothYaw: number | null;
  prevVy: number;
  landSquash: number;
}

// ── Procedural Surface & Face Texture Generators ────────────────────────────

function createFurBumpTexture(scale = 256, speckAlpha = 0.24): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = scale;
  c.height = scale;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, scale, scale);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * scale;
    const y = Math.random() * scale;
    const len = 3 + Math.random() * 6;
    const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.35;
    const shade = Math.random() > 0.5 ? `rgba(220,220,220,${speckAlpha})` : `rgba(60,60,60,${speckAlpha})`;
    ctx.strokeStyle = shade;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createPikachuFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f7cc2f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle top warm shading
  const g = ctx.createRadialGradient(256, 220, 40, 256, 260, 250);
  g.addColorStop(0, '#ffe05d');
  g.addColorStop(1, '#e6b11c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Rosy crimson cheek pouches
  const drawCheek = (cx: number, cy: number) => {
    const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 52);
    cg.addColorStop(0, '#ef4444');
    cg.addColorStop(0.75, '#dc2626');
    cg.addColorStop(1, 'rgba(220,38,38,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 48, 44, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCheek(126, 314);
  drawCheek(386, 314);

  // Glossy dark anime eyes with double sparkle
  const drawEye = (cx: number, cy: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    // Main white highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-9 * flip, -12, 12, 14, -0.15 * flip, 0, Math.PI * 2);
    ctx.fill();
    // Secondary tiny twinkle
    ctx.beginPath();
    ctx.arc(10 * flip, 12, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawEye(184, 232, 1);
  drawEye(328, 232, -1);

  // Tiny nose
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.ellipse(256, 266, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Happy energetic cat mouth ('w')
  ctx.strokeStyle = '#3f2718';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(212, 294);
  ctx.quadraticCurveTo(234, 322, 256, 296);
  ctx.quadraticCurveTo(278, 322, 300, 294);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCinnamorollFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fcfdff';
  ctx.fillRect(0, 0, 512, 512);

  // Soft blush pink oval cheeks
  const drawBlush = (cx: number, cy: number) => {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
    g.addColorStop(0, 'rgba(249,168,212,0.92)');
    g.addColorStop(0.65, 'rgba(244,114,182,0.52)');
    g.addColorStop(1, 'rgba(249,168,212,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(136, 306);
  drawBlush(376, 306);

  // Sky-blue oval glossy eyes
  const drawEye = (cx: number, cy: number) => {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 22, 31, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, 16, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx - 5, cy - 11, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawEye(170, 260);
  drawEye(342, 260);

  // Cute sky-blue smile mouth
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(232, 294);
  ctx.quadraticCurveTo(244, 314, 256, 294);
  ctx.quadraticCurveTo(268, 314, 280, 294);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpiderWebSuitTexture(baseHex: string, gridHex: string, withSpider: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle fabric micro-weave
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 512; y += 6) {
    ctx.fillRect(0, y, 512, 1.5);
  }

  // Crisp web lines radiating & curved concentric rings
  ctx.strokeStyle = gridHex;
  ctx.lineWidth = 4.2;
  for (let x = 0; x <= 512; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 44) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 24) {
      const sag = Math.sin((x % 48) / 48 * Math.PI) * 9;
      if (x === 0) ctx.moveTo(x, y + sag);
      else ctx.lineTo(x, y + sag);
    }
    ctx.stroke();
  }

  if (withSpider) {
    ctx.save();
    ctx.translate(256, 232);
    ctx.fillStyle = '#09090b';
    // Body
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -34, 14, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    // 8 sharp spider legs
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12, -20);
      ctx.lineTo(side * 42, -52);
      ctx.lineTo(side * 58, -96);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(side * 16, -6);
      ctx.lineTo(side * 56, -24);
      ctx.lineTo(side * 76, -64);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(side * 16, 8);
      ctx.lineTo(side * 58, 28);
      ctx.lineTo(side * 74, 72);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(side * 12, 20);
      ctx.lineTo(side * 40, 56);
      ctx.lineTo(side * 52, 108);
      ctx.stroke();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSpiderMaskTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 512, 512);

  // Radial web converging at nose bridge
  const cx = 256;
  const cy = 266;
  ctx.strokeStyle = '#0b0b0e';
  ctx.lineWidth = 4;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 320, cy + Math.sin(a) * 320);
    ctx.stroke();
  }
  for (let r = 46; r <= 290; r += 44) {
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rr = r * (i % 2 === 0 ? 1 : 0.94);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Expressive white angular lens eyes with thick black rims
  const drawLens = (side: number) => {
    ctx.save();
    ctx.translate(cx + side * 76, cy - 28);
    ctx.scale(side, 1);
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(-48, 22);
    ctx.quadraticCurveTo(0, 52, 64, -18);
    ctx.quadraticCurveTo(18, -54, -48, 22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-34, 16);
    ctx.quadraticCurveTo(4, 38, 48, -12);
    ctx.quadraticCurveTo(12, -38, -34, 16);
    ctx.closePath();
    ctx.fill();

    // Subtle lens gloss
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(2, -4, 16, 7, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawLens(-1);
  drawLens(1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAvocadoRindTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#254c22';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1.6 + Math.random() * 4.2;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(62,115,44,0.45)' : 'rgba(20,40,18,0.5)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createAvocadoFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(256, 256, 40, 256, 256, 260);
  g.addColorStop(0, '#eef7ab');
  g.addColorStop(0.75, '#c6de74');
  g.addColorStop(1, '#79a642');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Determined playful eyes
  for (const cx of [190, 322]) {
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.ellipse(cx, 212, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 6, 202, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bold leafy eyebrows
  ctx.strokeStyle = '#1a3a18';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(156, 170);
  ctx.lineTo(222, 184);
  ctx.moveTo(356, 170);
  ctx.lineTo(290, 184);
  ctx.stroke();

  // Confident wide grin
  ctx.strokeStyle = '#292524';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 242, 48, 0.25, Math.PI - 0.25);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Shared Mesh Helper (with subtle console-grade BackSide ink outline) ─────

function addOutlinedMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  outlineScale = 1.045,
  outlineColor = 0x16161d,
  disposables?: { dispose: () => void }[]
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  if (outlineScale > 1.0) {
    const outMat = new THREE.MeshBasicMaterial({
      color: outlineColor,
      side: THREE.BackSide,
    });
    const out = new THREE.Mesh(geo, outMat);
    out.scale.setScalar(outlineScale);
    m.add(out);
    disposables?.push(outMat);
  }
  disposables?.push(geo);
  return m;
}


// ── Sculpting helpers (lathe profiles / extruded silhouettes) ──────────────

/** Lathe geometry from [radius, y] profile points (bottom → top). */
function latheGeo(profile: [number, number][], segments = 26): THREE.LatheGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), segments);
}

/** Extruded flat silhouette, centred on z. */
function silhouetteGeo(shape: THREE.Shape, depth = 0.1): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 18,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Pointed leaf/ear silhouette pointing +Y from origin. */
function pointedLeafShape(len: number, wid: number): THREE.Shape {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.bezierCurveTo(wid, len * 0.18, wid * 0.92, len * 0.62, 0, len);
  sh.bezierCurveTo(-wid * 0.92, len * 0.62, -wid, len * 0.18, 0, 0);
  return sh;
}

/** Long rounded droop-ear silhouette pointing +Y from origin. */
function droopEarShape(len: number, wid: number): THREE.Shape {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.bezierCurveTo(wid, -len * 0.05, wid * 1.05, len * 0.55, wid * 0.55, len * 0.88);
  sh.bezierCurveTo(wid * 0.3, len, -wid * 0.3, len, -wid * 0.55, len * 0.88);
  sh.bezierCurveTo(-wid * 1.05, len * 0.55, -wid, -len * 0.05, 0, 0);
  return sh;
}

/** Tapered limb segment pointing -Y from pivot. */
function taperedLimb(rTop: number, rBottom: number, len: number): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(rBottom, rTop, len, 14, 1);
  geo.translate(0, -len / 2, 0);
  return geo;
}

// ── Rig Builder Dispatcher ──────────────────────────────────────────────────

export function buildFighterRig(
  def: CharacterDef,
  slot: 0 | 1 | 2 | 3,
  contactShadowTex: THREE.Texture,
  _textures?: ProceduralTextureSet
): FighterRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);
  bodyTilt.scale.setScalar(def.rig.bodyScale);

  const hips = new THREE.Group();
  const torso = new THREE.Group();
  const head = new THREE.Group();
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  const forearmL = new THREE.Group();
  const forearmR = new THREE.Group();
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  const shinL = new THREE.Group();
  const shinR = new THREE.Group();

  bodyTilt.add(hips);
  hips.add(torso);
  torso.add(head);
  torso.add(armL, armR);
  armL.add(forearmL);
  armR.add(forearmR);
  hips.add(legL, legR);
  legL.add(shinL);
  legR.add(shinR);

  const disposables: { dispose: () => void }[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const registerMat = (mat: THREE.MeshStandardMaterial) => {
    flashMaterials.push(mat);
    disposables.push(mat);
    return mat;
  };

  let earL: THREE.Group | undefined;
  let earR: THREE.Group | undefined;
  let tail: THREE.Group | undefined;
  let leaf: THREE.Group | undefined;
  let cheekGlows: THREE.Mesh[] | undefined;
  let pitCore: THREE.Mesh | undefined;
  let auraShell: THREE.Mesh | undefined;

  const arch = def.rig.modelArchetype;

  // =========================================================================
  // 1. 皮卡丘 (Pikachu) — Sculpted yellow electric mouse + jagged bolt tail
  // =========================================================================
  if (arch === 'pikachu') {
    const furBump = createFurBumpTexture(256, 0.25);
    disposables.push(furBump);
    const faceTex = createPikachuFaceTexture();
    disposables.push(faceTex);

    const yellowMat = registerMat(new THREE.MeshStandardMaterial({ color: '#f7cc2f', roughness: 0.74, metalness: 0.03, bumpMap: furBump, bumpScale: 0.015 }));
    const faceMat = registerMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.68, metalness: 0.02 }));
    const brownMat = registerMat(new THREE.MeshStandardMaterial({ color: '#6b3e1d', roughness: 0.78, metalness: 0.04 }));
    const blackTipMat = registerMat(new THREE.MeshStandardMaterial({ color: '#1b1a1e', roughness: 0.72, metalness: 0.04 }));
    const cheekMat = registerMat(new THREE.MeshStandardMaterial({ color: '#e5322d', emissive: '#e5322d', emissiveIntensity: 0.12, roughness: 0.45 }));

    hips.position.set(0, 0.52, 0);

    // Chubby pear body: wide round belly tapering to shoulders (lathe profile)
    const belly = addOutlinedMesh(torso, latheGeo([
      [0.02, -0.52], [0.34, -0.5], [0.52, -0.38], [0.59, -0.16], [0.58, 0.08],
      [0.5, 0.3], [0.38, 0.46], [0.2, 0.56], [0.02, 0.6],
    ]), yellowMat, 1.035, 0x261d08, disposables);
    belly.position.set(0, 0.24, 0);
    belly.scale.set(1, 1, 0.9);

    // Two brown back stripes following the body curve
    for (const [yOff, r] of [[0.18, 0.545], [0.4, 0.47]] as const) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 8, 24, Math.PI * 0.85), brownMat);
      stripe.position.set(0, yOff, 0);
      stripe.rotation.set(Math.PI / 2, 0, Math.PI * 1.08);
      stripe.scale.set(1, 0.9, 1);
      torso.add(stripe);
      disposables.push(stripe.geometry);
    }

    // Wide-cheeked head merged low into the body (original chubby proportion)
    head.position.set(0, 0.76, 0.03);
    const headMesh = addOutlinedMesh(head, new THREE.SphereGeometry(0.5, 28, 22), faceMat, 1.035, 0x261d08, disposables);
    headMesh.scale.set(1.14, 0.92, 0.94);
    headMesh.rotation.y = -Math.PI * 0.5;

    // Flat round red cheek pouches on the face sides
    cheekGlows = [];
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), cheekMat);
      cheek.position.set(side * 0.42, -0.14, 0.3);
      cheek.rotation.y = side * 0.72;
      head.add(cheek);
      cheekGlows.push(cheek);
      disposables.push(cheek.geometry);
    }

    // Long pointed ears, black tips (extruded leaf silhouette, spring pivots)
    const makeEar = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.3, 0.36, -0.03);
      g.rotation.z = -side * 0.5;
      const ear = addOutlinedMesh(g, silhouetteGeo(pointedLeafShape(0.92, 0.13), 0.09), yellowMat, 1.03, 0x1b1a1e, disposables);
      ear.rotation.y = side * 0.18;
      const tip = addOutlinedMesh(g, silhouetteGeo(pointedLeafShape(0.34, 0.085), 0.1), blackTipMat, 1.02, 0x0b0b0e, disposables);
      tip.position.y = 0.6;
      tip.rotation.y = side * 0.18;
      return g;
    };
    earL = makeEar(-1);
    earR = makeEar(1);
    head.add(earL, earR);

    // Lightning-bolt tail at original proportion, brown base
    tail = new THREE.Group();
    tail.position.set(0, -0.08, -0.42);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(-0.16, 0.34);
    shape.lineTo(0.1, 0.4);
    shape.lineTo(-0.1, 0.78);
    shape.lineTo(0.2, 0.85);
    shape.lineTo(0.06, 1.34);
    shape.lineTo(0.54, 1.24);
    shape.lineTo(0.36, 0.74);
    shape.lineTo(0.04, 0.68);
    shape.lineTo(0.24, 0.28);
    shape.lineTo(-0.02, 0.22);
    shape.lineTo(0.15, -0.02);
    shape.closePath();
    const tailMesh = addOutlinedMesh(tail, silhouetteGeo(shape, 0.09), yellowMat, 1.03, 0x261d08, disposables);
    tailMesh.position.set(0, 0.55, -0.34);
    tailMesh.rotation.y = Math.PI * 0.5;
    const tailBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), brownMat);
    tailBase.position.set(0, 0.08, -0.04);
    tail.add(tailBase);
    disposables.push(tailBase.geometry);
    hips.add(tail);

    // Short stubby arms angled down-forward
    armL.position.set(-0.48, 0.42, 0.12);
    armR.position.set(0.48, 0.42, 0.12);
    for (const [armG, foreG, side] of [[armL, forearmL, -1], [armR, forearmR, 1]] as const) {
      const a = addOutlinedMesh(armG, taperedLimb(0.11, 0.075, 0.34), yellowMat, 1.04, 0x261d08, disposables);
      a.rotation.z = side * 0.5;
      a.rotation.x = -0.35;
      const paw = addOutlinedMesh(armG, new THREE.SphereGeometry(0.085, 12, 10), yellowMat, 1.04, 0x261d08, disposables);
      paw.position.set(side * 0.16, -0.3, 0.12);
      paw.scale.set(0.9, 1.15, 0.9);
      foreG.position.set(side * 0.16, -0.3, 0.12);
    }

    // Short legs, long flat oval feet
    legL.position.set(-0.26, -0.3, 0.06);
    legR.position.set(0.26, -0.3, 0.06);
    for (const shinG of [shinL, shinR]) {
      const foot = addOutlinedMesh(shinG, new THREE.SphereGeometry(0.17, 14, 10), yellowMat, 1.04, 0x261d08, disposables);
      foot.scale.set(0.85, 0.5, 1.65);
      foot.position.set(0, -0.14, 0.16);
    }

    const auraMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false });
    auraShell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 1), auraMat);
    auraShell.position.set(0, 0.95, 0);
    bodyTilt.add(auraShell);
    disposables.push(auraShell.geometry, auraMat);
  }
  // =========================================================================
  // 2. 大耳狗 (Cinnamoroll) — Fluffy plush white pup + giant wing ears + spiral tail
  // =========================================================================
  else if (arch === 'cinnamoroll') {
    const plushBump = createFurBumpTexture(256, 0.18);
    disposables.push(plushBump);
    const faceTex = createCinnamorollFaceTexture();
    disposables.push(faceTex);

    const plushMat = registerMat(new THREE.MeshStandardMaterial({ color: '#f8fbff', roughness: 0.9, metalness: 0.02, bumpMap: plushBump, bumpScale: 0.012 }));
    const faceMat = registerMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.85, metalness: 0.01 }));
    const innerEarMat = registerMat(new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.85, metalness: 0.01 }));

    hips.position.set(0, 0.48, 0);

    // Small round body under the big head (original proportion)
    const body = addOutlinedMesh(torso, latheGeo([
      [0.02, -0.4], [0.3, -0.38], [0.44, -0.22], [0.47, 0.02], [0.4, 0.24], [0.24, 0.38], [0.02, 0.44],
    ]), plushMat, 1.03, 0x94a3b8, disposables);
    body.position.set(0, 0.16, 0);
    body.scale.set(1, 1, 0.9);

    // Very wide oval head
    head.position.set(0, 0.72, 0.04);
    const headMesh = addOutlinedMesh(head, new THREE.SphereGeometry(0.54, 28, 22), faceMat, 1.03, 0x94a3b8, disposables);
    headMesh.scale.set(1.32, 0.84, 0.94);
    headMesh.rotation.y = -Math.PI * 0.5;

    // Long flat drooping ears hanging down both sides (signature silhouette)
    const makeBigEar = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.52, 0.22, -0.05);
      const ear = addOutlinedMesh(g, silhouetteGeo(droopEarShape(1.15, 0.21), 0.11), plushMat, 1.03, 0x94a3b8, disposables);
      ear.rotation.z = Math.PI + side * 0.38;
      ear.rotation.y = -side * 0.15;
      const inner = new THREE.Mesh(silhouetteGeo(droopEarShape(0.92, 0.13), 0.12), innerEarMat);
      inner.rotation.z = Math.PI + side * 0.38;
      inner.rotation.y = -side * 0.15;
      inner.position.set(side * 0.05, -0.1, 0.015);
      g.add(inner);
      disposables.push(inner.geometry);
      return g;
    };
    earL = makeBigEar(-1);
    earR = makeBigEar(1);
    head.add(earL, earR);

    // Curled cinnamon-roll tail: spiral tube
    tail = new THREE.Group();
    tail.position.set(0, 0.02, -0.4);
    const spiralPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const a = t * Math.PI * 3.4;
      const r = 0.2 * (1 - t * 0.72);
      spiralPts.push(new THREE.Vector3(0, Math.sin(a) * r + 0.16, -0.06 - Math.cos(a) * r * 0.55 - t * 0.05));
    }
    const swirl = addOutlinedMesh(tail, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 48, 0.075, 10), plushMat, 1.03, 0x94a3b8, disposables);
    swirl.rotation.y = 0.3;
    hips.add(tail);

    // Tiny stubby arms and oval feet
    armL.position.set(-0.4, 0.3, 0.14);
    armR.position.set(0.4, 0.3, 0.14);
    for (const [armG, foreG, side] of [[armL, forearmL, -1], [armR, forearmR, 1]] as const) {
      const paw = addOutlinedMesh(armG, new THREE.SphereGeometry(0.13, 14, 10), plushMat, 1.03, 0x94a3b8, disposables);
      paw.scale.set(1.25, 0.8, 0.9);
      paw.position.set(side * 0.08, -0.08, 0.04);
      paw.rotation.z = side * -0.4;
      foreG.position.set(side * 0.14, -0.12, 0.06);
    }
    legL.position.set(-0.22, -0.24, 0.04);
    legR.position.set(0.22, -0.24, 0.04);
    for (const shinG of [shinL, shinR]) {
      const foot = addOutlinedMesh(shinG, new THREE.SphereGeometry(0.14, 14, 10), plushMat, 1.03, 0x94a3b8, disposables);
      foot.scale.set(0.95, 0.62, 1.4);
      foot.position.set(0, -0.16, 0.1);
    }
  }
  // =========================================================================
  // 3. 蜘蛛人 (Spider-Man) — Athletic hero rig + web-grid suit & lens mask
  // =========================================================================
  else if (arch === 'spiderman') {
    const redChestTex = createSpiderWebSuitTexture('#dc2626', '#111827', true);
    const redSuitTex = createSpiderWebSuitTexture('#dc2626', '#111827', false);
    const maskTex = createSpiderMaskTexture();
    disposables.push(redChestTex, redSuitTex, maskTex);

    const redChestMat = registerMat(new THREE.MeshStandardMaterial({ map: redChestTex, roughness: 0.44, metalness: 0.14 }));
    const redMat = registerMat(new THREE.MeshStandardMaterial({ map: redSuitTex, roughness: 0.46, metalness: 0.14 }));
    const blueMat = registerMat(new THREE.MeshStandardMaterial({ color: '#1e40af', roughness: 0.52, metalness: 0.12 }));
    const maskMat = registerMat(new THREE.MeshStandardMaterial({ map: maskTex, roughness: 0.42, metalness: 0.16 }));
    const shooterMat = registerMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.78 }));

    hips.position.set(0, 1.04, 0);

    // Slim tapered pelvis (blue) + red belt line
    const pelvis = addOutlinedMesh(hips, latheGeo([
      [0.02, -0.2], [0.2, -0.18], [0.27, -0.05], [0.28, 0.1], [0.24, 0.2], [0.02, 0.24],
    ]), blueMat, 1.03, 0x09090b, disposables);
    pelvis.scale.set(1, 1, 0.78);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 20), redMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.18;
    belt.scale.set(1, 0.78, 1);
    hips.add(belt);
    disposables.push(belt.geometry);

    // Athletic V-taper torso: narrow waist, broad chest, flattened depth
    const chest = addOutlinedMesh(torso, latheGeo([
      [0.02, -0.05], [0.22, 0], [0.26, 0.18], [0.33, 0.42], [0.38, 0.62], [0.34, 0.78], [0.18, 0.88], [0.02, 0.92],
    ]), redChestMat, 1.03, 0x09090b, disposables);
    chest.position.set(0, 0.12, 0);
    chest.scale.set(1.08, 1, 0.72);
    // Blue side panels hugging the torso curve
    for (const side of [-1, 1]) {
      const flank = addOutlinedMesh(torso, new THREE.SphereGeometry(0.3, 14, 12), blueMat, 1.02, 0x09090b, disposables);
      flank.scale.set(0.42, 1.05, 0.72);
      flank.position.set(side * 0.3, 0.42, -0.02);
    }
    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.18, 12), redMat);
    neck.position.set(0, 1.02, 0);
    torso.add(neck);
    disposables.push(neck.geometry);

    // Oval masked head with narrower jaw
    head.position.set(0, 1.24, 0.02);
    const skull = addOutlinedMesh(head, latheGeo([
      [0.02, -0.3], [0.15, -0.28], [0.23, -0.16], [0.27, 0.02], [0.27, 0.16], [0.21, 0.28], [0.02, 0.34],
    ]), maskMat, 1.03, 0x09090b, disposables);
    skull.scale.set(0.94, 1, 1.0);
    skull.rotation.y = -Math.PI * 0.5;

    // Long slim muscular arms: red sleeves/gloves (classic colour blocking)
    const buildArm = (side: -1 | 1, armG: THREE.Group, foreG: THREE.Group) => {
      armG.position.set(side * 0.4, 0.84, 0);
      const shoulder = addOutlinedMesh(armG, new THREE.SphereGeometry(0.145, 14, 12), redMat, 1.03, 0x09090b, disposables);
      shoulder.scale.set(1, 1.15, 1);
      const upper = addOutlinedMesh(armG, taperedLimb(0.105, 0.08, 0.4), redMat, 1.03, 0x09090b, disposables);
      upper.position.y = -0.04;
      foreG.position.set(0, -0.44, 0);
      const fore = addOutlinedMesh(foreG, taperedLimb(0.085, 0.06, 0.38), redMat, 1.03, 0x09090b, disposables);
      const shooter = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 12), shooterMat);
      shooter.position.set(0, -0.36, 0.03);
      foreG.add(shooter);
      disposables.push(shooter.geometry);
      const fist = addOutlinedMesh(foreG, new THREE.SphereGeometry(0.09, 12, 10), redMat, 1.03, 0x09090b, disposables);
      fist.scale.set(0.9, 1.2, 0.95);
      fist.position.y = -0.46;
    };
    buildArm(-1, armL, forearmL);
    buildArm(1, armR, forearmR);

    // Long blue legs, red boots
    const buildLeg = (side: -1 | 1, legG: THREE.Group, shinG: THREE.Group) => {
      legG.position.set(side * 0.17, -0.12, 0);
      const thigh = addOutlinedMesh(legG, taperedLimb(0.135, 0.095, 0.46), blueMat, 1.03, 0x09090b, disposables);
      shinG.position.set(0, -0.48, 0);
      const calf = addOutlinedMesh(shinG, taperedLimb(0.095, 0.065, 0.34), blueMat, 1.03, 0x09090b, disposables);
      const boot = addOutlinedMesh(shinG, latheGeo([
        [0.02, -0.16], [0.085, -0.15], [0.09, -0.02], [0.08, 0.1], [0.02, 0.13],
      ]), redMat, 1.03, 0x09090b, disposables);
      boot.position.set(0, -0.34, 0.05);
      boot.scale.set(0.95, 1, 1.7);
    };
    buildLeg(-1, legL, shinL);
    buildLeg(1, legR, shinR);
  }
  // =========================================================================
  // 4. 酪梨 (Avocado) — Heavyweight bumpy-rind pear warrior w/ glossy pit & leaf
  // =========================================================================
  else {
    const rindTex = createAvocadoRindTexture();
    const faceTex = createAvocadoFaceTexture();
    disposables.push(rindTex, faceTex);

    const rindMat = registerMat(new THREE.MeshStandardMaterial({ map: rindTex, bumpMap: rindTex, bumpScale: 0.04, roughness: 0.78, metalness: 0.05 }));
    const fleshMat = registerMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.62, metalness: 0.04 }));
    const pitMat = registerMat(new THREE.MeshStandardMaterial({ color: '#6b3410', roughness: 0.18, metalness: 0.18 }));
    const leafMat = registerMat(new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }));

    hips.position.set(0, 0.62, 0);

    // Single pear-shaped rind: wide round bottom, narrow top (lathe profile)
    const pearProfile: [number, number][] = [
      [0.02, -0.62], [0.36, -0.58], [0.58, -0.4], [0.66, -0.12], [0.63, 0.18],
      [0.53, 0.48], [0.42, 0.74], [0.3, 0.94], [0.15, 1.06], [0.02, 1.12],
    ];
    const rind = addOutlinedMesh(torso, latheGeo(pearProfile, 28), rindMat, 1.03, 0x132611, disposables);
    rind.position.set(0, 0.42, -0.06);
    rind.scale.set(1, 1, 0.84);

    // Pale flesh front following the same pear outline, inset from the rind
    const fleshShape = new THREE.Shape();
    fleshShape.moveTo(0, -0.52);
    fleshShape.bezierCurveTo(0.44, -0.52, 0.58, -0.2, 0.55, 0.12);
    fleshShape.bezierCurveTo(0.52, 0.44, 0.4, 0.72, 0.26, 0.92);
    fleshShape.bezierCurveTo(0.15, 1.06, -0.15, 1.06, -0.26, 0.92);
    fleshShape.bezierCurveTo(-0.4, 0.72, -0.52, 0.44, -0.55, 0.12);
    fleshShape.bezierCurveTo(-0.58, -0.2, -0.44, -0.52, 0, -0.52);
    const flesh = new THREE.Mesh(silhouetteGeo(fleshShape, 0.16), fleshMat);
    flesh.position.set(0, 0.42, 0.34);
    torso.add(flesh);
    disposables.push(flesh.geometry);

    // Face sits on the upper flesh (head pivot only, no separate ball)
    head.position.set(0, 1.06, 0.3);
    const faceDisc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), fleshMat);
    faceDisc.scale.set(1.05, 0.95, 1);
    faceDisc.position.z = 0.14;
    head.add(faceDisc);
    disposables.push(faceDisc.geometry);

    // Glossy pit low in the belly, original position
    pitCore = new THREE.Mesh(new THREE.SphereGeometry(0.27, 22, 18), pitMat);
    pitCore.position.set(0, 0.22, 0.46);
    pitCore.scale.set(1.0, 1.12, 0.68);
    torso.add(pitCore);
    disposables.push(pitCore.geometry);

    // Stem + two pointed leaves
    leaf = new THREE.Group();
    leaf.position.set(0, 0.52, -0.32);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.22, 8), pitMat);
    stem.position.y = 0.06;
    stem.rotation.z = -0.15;
    leaf.add(stem);
    disposables.push(stem.geometry);
    for (const [side, len, tilt] of [[1, 0.42, 0.85], [-1, 0.34, 0.65]] as const) {
      const lf = new THREE.Mesh(silhouetteGeo(pointedLeafShape(len, 0.11), 0.03), leafMat);
      lf.position.set(side * 0.05, 0.14, 0);
      lf.rotation.z = -side * tilt;
      lf.rotation.y = side * 0.3;
      leaf.add(lf);
      disposables.push(lf.geometry);
    }
    head.add(leaf);

    // Slim sturdy arms with round fists
    const buildArm = (side: -1 | 1, armG: THREE.Group, foreG: THREE.Group) => {
      armG.position.set(side * 0.58, 0.62, 0.08);
      const u = addOutlinedMesh(armG, taperedLimb(0.13, 0.1, 0.36), rindMat, 1.03, 0x132611, disposables);
      u.rotation.z = side * 0.35;
      foreG.position.set(side * 0.13, -0.34, 0.04);
      const fist = addOutlinedMesh(foreG, new THREE.SphereGeometry(0.16, 14, 12), rindMat, 1.03, 0x132611, disposables);
      fist.position.y = -0.1;
    };
    buildArm(-1, armL, forearmL);
    buildArm(1, armR, forearmR);

    // Short legs, oval feet
    legL.position.set(-0.27, -0.34, 0.04);
    legR.position.set(0.27, -0.34, 0.04);
    for (const shinG of [shinL, shinR]) {
      const foot = addOutlinedMesh(shinG, new THREE.SphereGeometry(0.16, 14, 10), rindMat, 1.03, 0x132611, disposables);
      foot.scale.set(0.9, 0.55, 1.5);
      foot.position.set(0, -0.18, 0.12);
    }
  }

  // Record base emissives for clean hit-flash recovery
  const baseEmissives = flashMaterials.map((m) => m.emissive.clone());
  const baseEmissiveIntensities = flashMaterials.map((m) => m.emissiveIntensity);

  // Dynamic attack slash arc ribbon
  const slashGeo = new THREE.RingGeometry(0.65, 1.38, 20, 1, -0.95, 1.9);
  const slashMat = new THREE.MeshBasicMaterial({
    color: def.palette.emissive,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const slashArc = new THREE.Mesh(slashGeo, slashMat);
  slashArc.position.set(0.5, 0.9, 0.35);
  bodyTilt.add(slashArc);
  disposables.push(slashGeo, slashMat);

  // Ground contact shadow + slot ring
  const shadowGeo = new THREE.PlaneGeometry(2.0, 1.25);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI * 0.5;
  disposables.push(shadowGeo, shadowMat);

  const slotColor = PLAYER_COLORS[slot].hex;
  const ringGeo = new THREE.RingGeometry(0.68, 0.86, 26);
  const ringMat = new THREE.MeshBasicMaterial({
    color: slotColor,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const slotRing = new THREE.Mesh(ringGeo, ringMat);
  slotRing.rotation.x = -Math.PI * 0.5;
  disposables.push(ringGeo, ringMat);

  // Energy shield sphere
  const shieldGeo = new THREE.SphereGeometry(1.18, 20, 14);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: slotColor,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.set(0, 0.98, 0);
  shieldMesh.visible = false;
  root.add(shieldMesh);
  disposables.push(shieldGeo, shieldMat);

  // Item buff ring
  const buffGeo = new THREE.TorusGeometry(0.95, 0.055, 8, 24);
  const buffMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.85,
  });
  const buffRing = new THREE.Mesh(buffGeo, buffMat);
  buffRing.rotation.x = Math.PI * 0.5;
  buffRing.position.set(0, 0.85, 0);
  buffRing.visible = false;
  root.add(buffRing);
  disposables.push(buffGeo, buffMat);

  return {
    archetype: arch,
    root,
    bodyTilt,
    hips,
    torso,
    head,
    armL,
    armR,
    forearmL,
    forearmR,
    legL,
    legR,
    shinL,
    shinR,
    earL,
    earR,
    tail,
    leaf,
    cheekGlows,
    pitCore,
    slashArc,
    auraShell,
    contactShadow,
    slotRing,
    shieldMesh,
    buffRing,
    flashMaterials,
    baseEmissives,
    baseEmissiveIntensities,
    disposables,
    earVelL: 0,
    earVelR: 0,
    tailSwing: 0,
    smoothYaw: null,
    prevVy: 0,
    landSquash: 0,
  };
}

// ── Pose Reset & Procedural + 15-Skill Independent Animation Driver ─────────

export function updateFighterRig(
  rig: FighterRig,
  f: FighterSnapshot,
  timeSec: number,
  groundY: number,
  previewTurn = false,
  manualYawOffset?: number
): void {
  const def = getCharacter(f.characterId);
  const sc = def.rig.bodyScale;

  rig.root.position.set(f.x, f.y, 0);
  const baseYaw =
    manualYawOffset !== undefined
      ? manualYawOffset
      : previewTurn
        ? Math.sin(timeSec * 0.75) * 0.55 + 0.15
        : f.facing === 1
          ? Math.PI * 0.36
          : -Math.PI * 0.36;
  // Smooth battle facing flips (Smash-style turn) instead of snapping ±65° in one frame.
  // Preview/manual yaw stays direct so encyclopedia drag feels 1:1.
  let yaw = baseYaw;
  if (manualYawOffset === undefined && !previewTurn) {
    if (rig.smoothYaw === null) rig.smoothYaw = baseYaw;
    rig.smoothYaw += (baseYaw - rig.smoothYaw) * 0.35;
    yaw = rig.smoothYaw;
  } else {
    rig.smoothYaw = baseYaw;
  }
  rig.bodyTilt.rotation.set(0, yaw, 0);
  rig.bodyTilt.position.set(0, 0, 0);
  rig.bodyTilt.scale.set(sc, sc, sc);

  // Reset joint transforms cleanly before posing
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.armL.rotation.set(0, 0, 0);
  rig.armR.rotation.set(0, 0, 0);
  rig.forearmL.rotation.set(0, 0, 0);
  rig.forearmR.rotation.set(0, 0, 0);
  rig.legL.rotation.set(0, 0, 0);
  rig.legR.rotation.set(0, 0, 0);
  rig.shinL.rotation.set(0, 0, 0);
  rig.shinR.rotation.set(0, 0, 0);
  if (rig.tail) {
    rig.tail.rotation.set(0, 0, 0);
    rig.tail.scale.setScalar(1.0);
  }
  if (rig.earL) rig.earL.rotation.set(0, 0, 0.44);
  if (rig.earR) rig.earR.rotation.set(0, 0, -0.44);

  const slashMat = rig.slashArc.material as THREE.MeshBasicMaterial;
  slashMat.opacity = 0;
  if (rig.auraShell) {
    (rig.auraShell.material as THREE.MeshBasicMaterial).opacity = 0;
  }
  if (rig.cheekGlows) {
    for (const c of rig.cheekGlows) {
      const m = c.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 0.12;
    }
  }

  // Contact shadow tracks surface directly below fighter
  const heightAbove = Math.max(0, f.y - groundY);
  const sScale = Math.max(0.32, 1.0 - heightAbove * 0.12) * sc;
  rig.contactShadow.position.set(f.x, groundY + 0.03, 0);
  rig.contactShadow.scale.setScalar(sScale);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.56 - heightAbove * 0.08);
  rig.slotRing.position.set(f.x, groundY + 0.035, 0);
  rig.slotRing.scale.setScalar(sc);

  // Shield & Buff rings
  rig.shieldMesh.visible = f.state === 'shield';
  if (rig.shieldMesh.visible) {
    const shScale = 0.45 + 0.55 * (f.shieldHp / 100);
    rig.shieldMesh.scale.setScalar(shScale * sc);
  }
  rig.buffRing.visible = f.powerBuffFrames > 0 || f.speedBuffFrames > 0;
  if (rig.buffRing.visible) {
    rig.buffRing.rotation.z = timeSec * 4.5;
    (rig.buffRing.material as THREE.MeshBasicMaterial).color.set(f.powerBuffFrames > 0 ? '#fb923c' : '#38bdf8');
  }

  // Invulnerability blink & hit-flash recovery
  const invBlink = f.invulnFrames > 0 && Math.floor(f.invulnFrames / 3) % 2 === 0;
  rig.root.visible = f.active && f.state !== 'ko' && !invBlink;

  const isHitFlash = f.hitFlashFrames > 0;
  for (let i = 0; i < rig.flashMaterials.length; i++) {
    const m = rig.flashMaterials[i];
    if (isHitFlash) {
      m.emissive.set('#ffffff');
      m.emissiveIntensity = 0.9;
    } else {
      m.emissive.copy(rig.baseEmissives[i]);
      m.emissiveIntensity = rig.baseEmissiveIntensities[i];
    }
  }

  // Secondary spring motion for ears, tail & avocado leaf
  const speedRatio = Math.min(1, Math.abs(f.vx) / 14);
  const targetEarLag = THREE.MathUtils.clamp(-f.vy * 0.045 - speedRatio * 0.35, -0.65, 0.72);
  rig.earVelL += (targetEarLag - rig.earVelL) * 0.22;
  rig.earVelR += (targetEarLag - rig.earVelR) * 0.2;

  // Base species stance animations
  const t = timeSec;
  if (f.state === 'idle') {
    const breath = Math.sin(t * (rig.archetype === 'pikachu' ? 5.2 : 3.2));
    rig.bodyTilt.position.y = Math.abs(breath) * (rig.archetype === 'cinnamoroll' ? 0.14 : 0.05);
    rig.torso.rotation.x = 0.05 + breath * 0.03;
    rig.head.rotation.x = -0.04 - breath * 0.03;
    rig.armL.rotation.set(0.18 + breath * 0.08, 0, 0.16);
    rig.armR.rotation.set(-0.2 + breath * 0.08, 0, -0.16);
    if (rig.archetype === 'spiderman') {
      // Iconic crouched athletic fighting guard
      rig.hips.rotation.x = 0.12;
      rig.legL.rotation.x = -0.28;
      rig.shinL.rotation.x = 0.38;
      rig.legR.rotation.x = 0.22;
      rig.shinR.rotation.x = 0.26;
      rig.armL.rotation.set(-0.75, 0, 0.35);
      rig.forearmL.rotation.x = -0.8;
      rig.armR.rotation.set(-0.55, 0, -0.28);
      rig.forearmR.rotation.x = -0.95;
    }
  } else if (f.state === 'walk' || f.state === 'run') {
    const freq = f.state === 'run' ? 17 : 11;
    const cyc = Math.sin(t * freq);
    const amp = f.state === 'run' ? 0.82 : 0.48;
    rig.bodyTilt.position.y = Math.abs(cyc) * (f.state === 'run' ? 0.14 : 0.06);
    rig.torso.rotation.x = f.state === 'run' ? 0.38 : 0.14;
    rig.legL.rotation.x = cyc * amp;
    rig.legR.rotation.x = -cyc * amp;
    rig.shinL.rotation.x = Math.max(0, -cyc * amp * 0.8);
    rig.shinR.rotation.x = Math.max(0, cyc * amp * 0.8);
    rig.armL.rotation.x = -cyc * amp * 0.85;
    rig.armR.rotation.x = cyc * amp * 0.85;
  } else if (f.state === 'jump' || f.state === 'fall') {
    const rising = f.vy > 0;
    rig.torso.rotation.x = rising ? -0.18 : 0.22;
    rig.armL.rotation.set(rising ? -1.4 : -0.45, 0, 0.55);
    rig.armR.rotation.set(rising ? -1.4 : -0.45, 0, -0.55);
    rig.legL.rotation.x = rising ? -0.55 : 0.35;
    rig.legR.rotation.x = rising ? 0.35 : -0.28;
    if (rig.archetype === 'cinnamoroll' && rig.earL && rig.earR) {
      // Buoyant soaring ear flap
      const flap = Math.sin(t * 14) * 0.42;
      rig.earL.rotation.z = flap + 0.18;
      rig.earR.rotation.z = -flap - 0.18;
    }
  } else if (f.state === 'shield') {
    rig.bodyTilt.scale.set(sc * 1.06, sc * 0.86, sc * 1.06);
    rig.torso.rotation.x = 0.28;
    rig.armL.rotation.set(-0.9, 0, 0.4);
    rig.armR.rotation.set(-0.9, 0, -0.4);
  } else if (f.state === 'dodge') {
    rig.bodyTilt.rotation.z = (f.stateFrame / 14) * Math.PI * 2 * (f.dodgeDir || 1);
  } else if (f.state === 'hitstun') {
    rig.bodyTilt.rotation.z = f.tumbleAngle * 0.38;
    rig.torso.rotation.x = -0.5;
    rig.armL.rotation.set(-1.3, 0, 0.7);
    rig.armR.rotation.set(-1.3, 0, -0.7);
  } else if (f.state === 'guard_break') {
    rig.head.rotation.z = Math.sin(t * 16) * 0.35;
    rig.torso.rotation.x = Math.sin(t * 8) * 0.2;
  } else if (f.state === 'victory') {
    const bounce = Math.abs(Math.sin(t * 6.5));
    rig.bodyTilt.position.y = bounce * 0.35;
    rig.armL.rotation.set(-2.5, 0, 0.35);
    rig.armR.rotation.set(-2.5, 0, -0.35);
  } else if (f.state === 'attack' && f.activeSkillId) {
    const skill = def.skills[f.activeSkillId];
    if (skill) {
      const p = Math.min(1, f.stateFrame / Math.max(1, skill.totalFrames));
      const swing = Math.sin(p * Math.PI);
      const fastSpin = p * Math.PI * 2;
      slashMat.color.set(skill.fxColor);

      // Highlight glowing electric cheeks during Pikachu attacks
      if (rig.cheekGlows) {
        for (const c of rig.cheekGlows) {
          (c.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.65 + swing * 2.1;
        }
      }

      // ── 15 COMPLETELY DISTINCT PIKACHU CHOREOGRAPHIES ──────────────────
      switch (skill.animId) {
        case 'pika_1_static_hop': // ★ 品質樣板：靜電貼貼・電弧彈跳 (5-phase cheek-rub & elastic flick-toss)
          if (p < 0.22) {
            // Phase 1: Bouncy crouch + rapid alternating cheek-rub charging!
            const t1 = p / 0.22;
            const rub = Math.sin(t1 * Math.PI * 6);
            rig.bodyTilt.position.y = -0.14 * t1;
            rig.bodyTilt.scale.set(sc * (1 + 0.1 * t1), sc * (1 - 0.1 * t1), sc * (1 + 0.08 * t1));
            rig.torso.rotation.x = 0.2 * t1;
            rig.head.rotation.y = rub * 0.18;
            rig.armL.rotation.set(-1.35 + rub * 0.3, 0, -0.42 + rub * 0.15);
            rig.armR.rotation.set(-1.35 - rub * 0.3, 0, 0.42 + rub * 0.15);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.set(0.18, 0, 0.28 + rub * 0.14);
              rig.earR.rotation.set(0.18, 0, -0.28 - rub * 0.14);
            }
            if (rig.tail) {
              rig.tail.rotation.y = rub * 0.55;
              rig.tail.rotation.z = rub * 0.22;
            }
            if (rig.cheekGlows) {
              for (const c of rig.cheekGlows) {
                (c.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.6 + t1 * 2.1 + Math.abs(rub) * 0.8;
              }
            }
          } else if (p < 0.38) {
            // Phase 2: Lean back briefly cupping newborn static fuzz ball in front of snout
            const t2 = (p - 0.22) / 0.16;
            rig.bodyTilt.position.y = -0.14 * (1 - t2);
            rig.torso.rotation.x = 0.2 - 0.38 * t2;
            rig.head.rotation.x = 0.18 * t2;
            rig.armL.rotation.set(-1.2, 0.35 * t2, 0.22);
            rig.armR.rotation.set(-1.2, -0.35 * t2, -0.22);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.set(0.45 * t2, 0, 0.26);
              rig.earR.rotation.set(0.45 * t2, 0, -0.26);
            }
            if (rig.tail) {
              rig.tail.rotation.x = -0.35 * t2;
              rig.tail.scale.setScalar(1.0 + 0.14 * t2);
            }
            if (rig.cheekGlows) {
              for (const c of rig.cheekGlows) {
                (c.material as THREE.MeshStandardMaterial).emissiveIntensity = 3.2;
              }
            }
          } else if (p < 0.54) {
            // Phase 3: Elastic hop & joyful right-paw flick toss!
            const t3 = (p - 0.38) / 0.16;
            const hop = Math.sin(t3 * Math.PI);
            rig.bodyTilt.position.y = hop * 0.32;
            rig.bodyTilt.scale.set(sc * (1 - hop * 0.08), sc * (1 + hop * 0.14), sc * (1 + hop * 0.06));
            rig.torso.rotation.x = -0.18 + 0.66 * t3;
            rig.head.rotation.x = -0.15 * t3;
            rig.armR.rotation.set(-1.2 + 2.05 * t3, -0.2, -0.38);
            rig.armL.rotation.set(-1.8 * t3, 0, 0.68);
            rig.legL.rotation.x = -0.45 * hop;
            rig.legR.rotation.x = 0.52 * hop;
            if (rig.earL && rig.earR) {
              rig.earL.rotation.set(-0.28 * hop, 0, 0.55);
              rig.earR.rotation.set(-0.28 * hop, 0, -0.55);
            }
            if (rig.tail) {
              rig.tail.rotation.x = -0.35 - 0.42 * t3;
              rig.tail.rotation.y = 0.25 * t3;
              rig.tail.scale.setScalar(1.14);
            }
          } else if (p < 0.76) {
            // Phase 4: Soft cushioned landing & playful head-tilt watching the ball bounce
            const t4 = (p - 0.54) / 0.22;
            const cushion = Math.sin(t4 * Math.PI);
            rig.bodyTilt.position.y = -0.1 * cushion;
            rig.torso.rotation.x = 0.48 * (1 - t4) + 0.1 * t4;
            rig.head.rotation.z = 0.28 * Math.sin(t4 * Math.PI);
            rig.head.rotation.y = 0.2 * t4;
            rig.armR.rotation.set(0.85 * (1 - t4) - 0.3 * t4, 0, -0.3);
            rig.armL.rotation.set(-0.4 * (1 - t4), 0, 0.35);
            if (rig.tail) {
              rig.tail.rotation.y = Math.sin(t4 * Math.PI * 3) * 0.35;
            }
          } else {
            // Phase 5: Natural paw flick-off shaking residual static & settling to idle
            const t5 = (p - 0.76) / 0.24;
            const flick = Math.sin(t5 * Math.PI * 5) * 0.38 * (1 - t5);
            rig.armR.rotation.set(-0.7 * (1 - t5) + flick * 0.6, 0, -0.35 + flick * 0.5);
            rig.head.rotation.z = 0.14 * (1 - t5);
            rig.torso.rotation.x = 0.1 * (1 - t5);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.z = 0.44 + flick * 0.4;
              rig.earR.rotation.z = -0.44 - flick * 0.4;
            }
          }
          break;
        case 'pika_1_orb': // Legacy draft fallback (unused by benchmark)
          rig.torso.rotation.x = -0.15 + swing * 0.42;
          rig.head.rotation.x = swing * 0.3;
          rig.armL.rotation.set(-0.9 * swing, 0, 0.45);
          rig.armR.rotation.set(-0.9 * swing, 0, -0.45);
          rig.bodyTilt.scale.set(sc * (1 + swing * 0.08), sc * (1 - swing * 0.06), sc * (1 + swing * 0.08));
          break;
        case 'pika_2_zigzag': // Z 字折射・電光步 (3-vertex refraction snap dart)
          if (p < 0.28) {
            const t1 = p / 0.28;
            rig.bodyTilt.position.y = -0.14 * (1 - t1) + 0.16 * t1;
            rig.torso.rotation.x = 0.85;
            rig.head.rotation.x = -0.35;
            rig.armL.rotation.set(0.95, 0, 0.35);
            rig.armR.rotation.set(0.95, 0, -0.35);
            rig.bodyTilt.rotation.z = -0.45 * f.facing;
            rig.bodyTilt.scale.set(sc * 0.82, sc * 1.1, sc * 1.24);
          } else if (p < 0.56) {
            rig.bodyTilt.position.y = 0.26;
            rig.torso.rotation.x = 1.12;
            rig.bodyTilt.rotation.z = 0.48 * f.facing;
            rig.armL.rotation.set(1.1, 0, 0.45);
            rig.armR.rotation.set(-0.6, 0, -0.45);
            rig.bodyTilt.scale.set(sc * 0.8, sc * 1.05, sc * 1.32);
          } else if (p < 0.8) {
            const t3 = (p - 0.56) / 0.24;
            rig.bodyTilt.position.y = 0.18 * (1 - t3);
            rig.torso.rotation.x = 0.95 * (1 - t3);
            rig.bodyTilt.rotation.z = -0.32 * f.facing * (1 - t3);
            rig.legL.rotation.x = -0.55 * (1 - t3);
            rig.legR.rotation.x = 0.6 * (1 - t3);
          } else {
            const t4 = (p - 0.8) / 0.2;
            rig.torso.rotation.x = 0.12 * (1 - t4);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.z = 0.44 + Math.sin(t4 * Math.PI * 3) * 0.18;
              rig.earR.rotation.z = -0.44 - Math.sin(t4 * Math.PI * 3) * 0.18;
            }
          }
          break;
        case 'pika_3_repel': // 靜電炸毛・斥力脈衝 (Tight hedgehog coil -> bristling pop)
          if (p < 0.28) {
            const t1 = p / 0.28;
            const vib = Math.sin(t * 78) * 0.04 * t1;
            rig.bodyTilt.position.y = -0.18 * t1 + vib;
            rig.bodyTilt.scale.set(sc * (1 + 0.2 * t1), sc * (1 - 0.22 * t1), sc * (1 + 0.2 * t1));
            rig.torso.rotation.x = 0.36 * t1;
            rig.armL.rotation.set(-0.9, 0, -0.55);
            rig.armR.rotation.set(-0.9, 0, 0.55);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.set(-0.78 * t1, 0, 0.18);
              rig.earR.rotation.set(-0.78 * t1, 0, -0.18);
            }
          } else if (p < 0.62) {
            const t2 = (p - 0.28) / 0.34;
            const pop = Math.sin(Math.min(1, t2 * 1.4) * Math.PI);
            rig.bodyTilt.position.y = pop * 0.38;
            rig.bodyTilt.scale.set(sc * (1 + pop * 0.24), sc * (1 + pop * 0.18), sc * (1 + pop * 0.24));
            rig.torso.rotation.x = -0.25 * pop;
            rig.armL.rotation.set(-2.25, 0, 1.08);
            rig.armR.rotation.set(-2.25, 0, -1.08);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.set(0.15, 0, 0.78);
              rig.earR.rotation.set(0.15, 0, -0.78);
            }
            if (rig.auraShell) {
              rig.auraShell.scale.setScalar(1.1 + t2 * 0.9);
              (rig.auraShell.material as THREE.MeshBasicMaterial).color.set('#67e8f9');
              (rig.auraShell.material as THREE.MeshBasicMaterial).opacity = (1 - t2) * 0.58;
            }
          } else {
            const t3 = (p - 0.62) / 0.38;
            rig.head.rotation.z = Math.sin(t3 * Math.PI * 4) * 0.18 * (1 - t3);
            rig.torso.rotation.x = 0.08 * (1 - t3);
          }
          break;
        case 'pika_12_merge': // 電荷標記・瞬移合流 (Throw minus pin -> charge + -> snap slash)
          if (p < 0.28) {
            const t1 = p / 0.28;
            rig.torso.rotation.x = -0.15 + 0.38 * t1;
            rig.armR.rotation.set(-2.2 + 1.55 * t1, 0, -0.18);
            rig.head.rotation.y = -0.25 * (1 - t1);
          } else if (p < 0.44) {
            const t2 = (p - 0.28) / 0.16;
            rig.bodyTilt.position.y = -0.1 * (1 - t2) + 0.15 * t2;
            rig.torso.rotation.x = 0.45;
            rig.armL.rotation.set(-1.1, 0, 0.5);
            rig.armR.rotation.set(-1.1, 0, -0.5);
          } else if (p < 0.74) {
            const t3 = (p - 0.44) / 0.3;
            rig.torso.rotation.x = 1.25;
            rig.bodyTilt.rotation.y = baseYaw + t3 * Math.PI * 2;
            rig.armR.rotation.set(-1.6, 0, -0.8);
            slashMat.opacity = (1 - t3) * 0.85;
            rig.slashArc.scale.setScalar(1.48);
          } else {
            const t4 = (p - 0.74) / 0.26;
            rig.torso.rotation.x = 0.25 * (1 - t4);
          }
          break;
        case 'pika_21_capacitor': // 電磁跳板・後空反彈 (Twin foot kicks -> stylish backflip)
          if (p < 0.25) {
            rig.legL.rotation.x = 0.75;
            rig.legR.rotation.x = -0.65;
            rig.torso.rotation.x = -0.35;
          } else if (p < 0.72) {
            const t2 = (p - 0.25) / 0.47;
            rig.bodyTilt.rotation.x = -t2 * Math.PI * 2;
            rig.bodyTilt.position.y = Math.sin(t2 * Math.PI) * 0.48;
            rig.armL.rotation.set(-1.65, 0, 0.72);
            rig.armR.rotation.set(-1.65, 0, -0.72);
          } else {
            const t3 = (p - 0.72) / 0.28;
            rig.bodyTilt.position.y = -0.1 * Math.sin(t3 * Math.PI);
            rig.torso.rotation.x = 0.22 * (1 - t3);
          }
          break;
        case 'pika_13_dipole': // ★ 品質樣板：避雷尾針・雙極落雷 (5-phase physical choreography)
          if (p < 0.16) {
            // Phase 1: Feline coil squat, ears pinned back, right paw cocked high holding pylon
            const t1 = p / 0.16;
            rig.bodyTilt.position.y = -0.18 * t1;
            rig.torso.rotation.x = 0.25 * t1;
            rig.armR.rotation.set(-2.6 * t1, 0, -0.35 * t1);
            rig.armL.rotation.set(0.4 * t1, 0, 0.35 * t1);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.x = -0.75 * t1;
              rig.earR.rotation.x = -0.75 * t1;
            }
            if (rig.tail) {
              rig.tail.rotation.x = -0.55 * t1;
              rig.tail.scale.setScalar(1.0 + 0.25 * t1);
            }
          } else if (p < 0.32) {
            // Phase 2: Forward toss vault & driving stiffened lightning tail tip straight into floor!
            const t2 = (p - 0.16) / 0.16;
            rig.bodyTilt.position.y = Math.sin(t2 * Math.PI) * 0.34 - 0.08 * t2;
            rig.torso.rotation.x = 0.25 + 0.65 * t2;
            rig.armR.rotation.set(-2.6 + 2.35 * t2, 0, -0.2);
            rig.armL.rotation.set(-0.8 * t2, 0, 0.45);
            rig.legL.rotation.x = -0.55 * t2;
            rig.legR.rotation.x = 0.45 * t2;
            if (rig.tail) {
              // Angle tail sharply down to visibly plant tip on the arena stone
              rig.tail.rotation.x = -0.55 + 2.35 * t2;
              rig.tail.scale.setScalar(1.25 + 0.2 * t2);
            }
          } else if (p < 0.62) {
            // Phase 3: Braced conduction bridge hold with trembling high-voltage jitter!
            const t3 = (p - 0.32) / 0.3;
            const jitter = Math.sin(t * 82) * 0.032;
            rig.bodyTilt.position.y = -0.1 + jitter;
            rig.bodyTilt.position.x = Math.cos(t * 94) * 0.028;
            rig.torso.rotation.x = 0.72;
            rig.head.rotation.x = -0.35;
            rig.armL.rotation.set(-0.65, 0, 0.55);
            rig.armR.rotation.set(-0.95, 0, -0.45);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.z = 0.55 + jitter * 4;
              rig.earR.rotation.z = -0.55 - jitter * 4;
            }
            if (rig.tail) {
              rig.tail.rotation.x = 1.75;
              rig.tail.scale.setScalar(1.42 + t3 * 0.16);
            }
            if (rig.cheekGlows) {
              for (const c of rig.cheekGlows) {
                (c.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.4 + t3 * 2.2;
              }
            }
            if (rig.auraShell) {
              rig.auraShell.scale.setScalar(1.05 + t3 * 0.35);
              (rig.auraShell.material as THREE.MeshBasicMaterial).color.set(t3 > 0.5 ? '#ffffff' : '#38bdf8');
              (rig.auraShell.material as THREE.MeshBasicMaterial).opacity = 0.35 + t3 * 0.4;
            }
          } else if (p < 0.78) {
            // Phase 4: Sky step-leader strike recoil surge!
            const t4 = (p - 0.62) / 0.16;
            const kick = Math.sin(t4 * Math.PI);
            rig.bodyTilt.position.y = kick * 0.46;
            rig.torso.rotation.x = -0.38 * kick;
            rig.head.rotation.x = -0.52 * kick;
            rig.armL.rotation.set(-2.35 * kick, 0, 0.9 * kick);
            rig.armR.rotation.set(-2.35 * kick, 0, -0.9 * kick);
            if (rig.tail) {
              rig.tail.rotation.x = 1.75 * (1 - t4);
              rig.tail.scale.setScalar(1.5 - 0.4 * t4);
            }
            if (rig.auraShell) {
              rig.auraShell.scale.setScalar(1.35 + kick * 0.55);
              (rig.auraShell.material as THREE.MeshBasicMaterial).color.set('#38bdf8');
              (rig.auraShell.material as THREE.MeshBasicMaterial).opacity = kick * 0.58;
            }
          } else {
            // Phase 5: Spring-off landing & playful head shake discharging static
            const t5 = (p - 0.78) / 0.22;
            const shake = Math.sin(t5 * Math.PI * 6) * 0.34 * (1 - t5);
            rig.head.rotation.y = shake;
            rig.head.rotation.z = shake * 0.45;
            rig.torso.rotation.x = 0.15 * (1 - t5);
            if (rig.earL && rig.earR) {
              rig.earL.rotation.z = shake * 0.8;
              rig.earR.rotation.z = -shake * 0.8;
            }
            if (rig.tail) {
              rig.tail.rotation.x = 0;
              rig.tail.scale.setScalar(1.0);
            }
          }
          break;
        case 'pika_31_ironwhip': // 銅線甩尾・鐵尾放電鞭 (Windup coil -> heavy 360° tail smash -> follow-through)
          if (p < 0.24) {
            const t1 = p / 0.24;
            rig.bodyTilt.rotation.y = baseYaw - 0.95 * t1 * f.facing;
            rig.torso.rotation.x = 0.25 * t1;
            if (rig.tail) {
              rig.tail.scale.setScalar(1.0 + 0.65 * t1);
              rig.tail.rotation.y = -0.65 * t1;
            }
          } else if (p < 0.72) {
            const t2 = (p - 0.24) / 0.48;
            rig.bodyTilt.rotation.y = baseYaw + (-0.95 + t2 * (Math.PI * 2 + 0.95)) * f.facing;
            rig.torso.rotation.x = 0.68;
            rig.armL.rotation.set(0.3, 0, 0.85);
            rig.armR.rotation.set(0.3, 0, -0.85);
            if (rig.tail) {
              rig.tail.scale.setScalar(1.75 + Math.sin(t2 * Math.PI) * 0.35);
              rig.tail.rotation.x = 0.65;
            }
          } else {
            const t3 = (p - 0.72) / 0.28;
            rig.torso.rotation.x = 0.32 * (1 - t3);
            if (rig.tail) {
              rig.tail.scale.setScalar(1.75 - 0.75 * t3);
              rig.tail.rotation.x = 0.4 * (1 - t3);
            }
          }
          break;
        case 'pika_23_lorentz': // 洛倫茲彈射・感應跳躍 (Crouch into ring -> bullet launch -> glide)
          if (p < 0.16) {
            const t1 = p / 0.16;
            rig.bodyTilt.position.y = -0.22 * t1;
            rig.bodyTilt.scale.set(sc * 1.14, sc * 0.78, sc * 1.14);
          } else if (p < 0.62) {
            const t2 = (p - 0.16) / 0.46;
            rig.bodyTilt.position.y = Math.sin(t2 * Math.PI) * 0.55;
            rig.bodyTilt.rotation.z = -0.34 * f.facing;
            rig.bodyTilt.rotation.y = baseYaw + t2 * Math.PI * 2;
            rig.armR.rotation.set(-2.9, 0, -0.15);
            rig.armL.rotation.set(0.55, 0, 0.3);
            rig.legL.rotation.x = -0.65;
            rig.legR.rotation.x = 0.45;
          } else {
            const t3 = (p - 0.62) / 0.38;
            rig.torso.rotation.x = 0.15 * (1 - t3);
            rig.armR.rotation.set(-0.6 * (1 - t3), 0, -0.3);
          }
          break;
        case 'pika_32_ballslam': // 感應滾輪・球型閃電落擊 (Tuck somersault -> comet drop -> skitter recoil)
          if (p < 0.36) {
            const t1 = p / 0.36;
            rig.bodyTilt.rotation.x = t1 * Math.PI * 3.5;
            rig.bodyTilt.scale.setScalar(sc * 0.86);
            rig.bodyTilt.position.y = Math.sin(t1 * Math.PI) * 0.45;
          } else if (p < 0.62) {
            rig.bodyTilt.rotation.x = 1.68;
            rig.bodyTilt.scale.set(sc * 0.88, sc * 1.28, sc * 0.88);
          } else {
            const t3 = (p - 0.62) / 0.38;
            const bounce = Math.abs(Math.sin(t3 * Math.PI * 2)) * 0.25 * (1 - t3);
            rig.bodyTilt.position.y = bounce;
            rig.torso.rotation.x = 0.5 * (1 - t3);
          }
          break;
        case 'pika_123_faraday': // 法拉第籠・四極圍困放電 (Levitate command -> cross arms -> snap pinch!)
          if (p < 0.24) {
            const t1 = p / 0.24;
            rig.bodyTilt.position.y = t1 * 0.55;
            rig.armL.rotation.set(-2.5 * t1, 0, 0.9 * t1);
            rig.armR.rotation.set(-2.5 * t1, 0, -0.9 * t1);
          } else if (p < 0.64) {
            const t2 = (p - 0.24) / 0.4;
            rig.bodyTilt.position.y = 0.55 + Math.sin(t2 * 10) * 0.08;
            rig.armL.rotation.set(-1.6, 0.45, 0.25);
            rig.armR.rotation.set(-1.6, -0.45, -0.25);
            rig.head.rotation.x = -0.2;
          } else {
            const t3 = (p - 0.64) / 0.36;
            rig.bodyTilt.position.y = 0.55 * (1 - t3);
            rig.armL.rotation.set(-1.5 + 1.2 * t3, -0.6 * (1 - t3), 0.1);
            rig.armR.rotation.set(-1.5 + 1.2 * t3, 0.6 * (1 - t3), -0.1);
          }
          break;
        case 'pika_132_railgun': // 電磁軌道砲・音爆穿透 (Hover rail lock -> Mach spear bullet!)
          if (p < 0.34) {
            const t1 = p / 0.34;
            rig.bodyTilt.position.y = 0.42 * t1;
            rig.torso.rotation.x = -0.28 * t1;
            rig.bodyTilt.scale.set(sc * (1 + 0.08 * t1), sc * (1 - 0.08 * t1), sc * (1 + 0.08 * t1));
            rig.armL.rotation.set(-1.4, 0, 0.85);
            rig.armR.rotation.set(-1.4, 0, -0.85);
          } else if (p < 0.72) {
            rig.bodyTilt.position.y = 0.45;
            rig.torso.rotation.x = 1.48;
            rig.head.rotation.x = -0.5;
            rig.bodyTilt.scale.set(sc * 0.76, sc * 0.9, sc * 1.42);
            rig.armL.rotation.set(1.2, 0, 0.2);
            rig.armR.rotation.set(1.2, 0, -0.2);
          } else {
            const t3 = (p - 0.72) / 0.28;
            rig.bodyTilt.position.y = 0.45 * (1 - t3);
            rig.torso.rotation.x = 1.48 * (1 - t3);
          }
          break;
        case 'pika_213_aurora': // 帶電塵捲・電漿極光帶 (Figure-8 skating sprint -> soaring aurora lift)
          if (p < 0.66) {
            const t1 = p / 0.66;
            const skate = Math.sin(t1 * Math.PI * 4);
            rig.torso.rotation.x = 0.42;
            rig.bodyTilt.rotation.z = skate * 0.38;
            rig.bodyTilt.position.y = Math.abs(skate) * 0.28;
            rig.armL.rotation.set(-0.3, 0, 1.15);
            rig.armR.rotation.set(-0.3, 0, -1.15);
            rig.legL.rotation.x = skate * 0.75;
            rig.legR.rotation.x = -skate * 0.75;
          } else {
            const t2 = (p - 0.66) / 0.34;
            rig.bodyTilt.position.y = Math.sin(t2 * Math.PI) * 0.65;
            rig.armL.rotation.set(-2.4, 0, 0.8);
            rig.armR.rotation.set(-2.4, 0, -0.8);
          }
          break;
        case 'pika_231_storm': // 積雨電網・對流雷雲陣 (Summon cloud overhead -> conducting baton waves)
          if (p < 0.25) {
            const t1 = p / 0.25;
            rig.bodyTilt.position.y = t1 * 0.68;
            rig.head.rotation.x = -0.62;
            rig.armL.rotation.set(-2.85 * t1, 0, 0.5);
            rig.armR.rotation.set(-2.85 * t1, 0, -0.5);
          } else if (p < 0.78) {
            const t2 = (p - 0.25) / 0.53;
            const wave = Math.sin(t2 * Math.PI * 6);
            rig.bodyTilt.position.y = 0.68 + Math.cos(t2 * Math.PI * 3) * 0.14;
            rig.armR.rotation.set(-1.6 + wave * 0.85, 0, -0.45);
            rig.armL.rotation.set(-1.6 - wave * 0.85, 0, 0.45);
            rig.head.rotation.x = -0.35;
          } else {
            const t3 = (p - 0.78) / 0.22;
            rig.bodyTilt.position.y = 0.68 * (1 - t3);
          }
          break;
        case 'pika_312_scope': // 示波器裂縫・正交駐波 (Precision horizontal then vertical wave cuts -> snap!)
          if (p < 0.32) {
            const t1 = p / 0.32;
            rig.torso.rotation.x = 0.65;
            rig.bodyTilt.rotation.z = -0.52;
            rig.armR.rotation.set(-1.2, -0.8 + t1 * 1.6, -0.3);
          } else if (p < 0.6) {
            const t2 = (p - 0.32) / 0.28;
            rig.torso.rotation.x = 0.55;
            rig.bodyTilt.rotation.z = 0.52;
            rig.armL.rotation.set(-2.4 + t2 * 2.2, 0, 0.25);
          } else {
            const t3 = (p - 0.6) / 0.4;
            rig.bodyTilt.position.y = Math.sin(Math.min(1, t3 * 1.6) * Math.PI) * 0.38;
            rig.armL.rotation.set(-1.4, 0, 0.9);
            rig.armR.rotation.set(-1.4, 0, -0.9);
          }
          break;
        case 'pika_321_emp': // 地磁反轉・超新星停電衝擊 (Kneeling blackout siphon -> titanic EMP flare)
          if (p < 0.38) {
            const t1 = p / 0.38;
            rig.bodyTilt.position.y = -0.18 * (1 - t1) + 0.5 * t1;
            rig.torso.rotation.x = 0.55 * (1 - t1) - 0.35 * t1;
            rig.armL.rotation.set(-1.3, 0, -0.55);
            rig.armR.rotation.set(-1.3, 0, 0.55);
            if (rig.auraShell) {
              rig.auraShell.scale.setScalar(1.8 - t1 * 0.7);
              (rig.auraShell.material as THREE.MeshBasicMaterial).color.set('#fde047');
              (rig.auraShell.material as THREE.MeshBasicMaterial).opacity = 0.4 + t1 * 0.4;
            }
          } else {
            const t2 = (p - 0.38) / 0.62;
            const flare = Math.sin(Math.min(1, t2 * 1.5) * Math.PI);
            rig.bodyTilt.position.y = 0.5 + flare * 0.42;
            rig.torso.rotation.x = -0.42 * flare;
            rig.armL.rotation.set(-2.65, 0, 1.12);
            rig.armR.rotation.set(-2.65, 0, -1.12);
            rig.head.rotation.x = -0.45 * flare;
            if (rig.auraShell) {
              rig.auraShell.scale.setScalar(1.1 + t2 * 2.4);
              (rig.auraShell.material as THREE.MeshBasicMaterial).color.set(t2 < 0.35 ? '#ffffff' : '#fde047');
              (rig.auraShell.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t2) * 0.72);
            }
          }
          break;

        // ── 15 DISTINCT CINNAMOROLL CHOREOGRAPHIES ───────────────────────────
        case 'cinna_1_cloud':
          rig.torso.rotation.x = -0.1 + swing * 0.35;
          rig.armL.rotation.set(-0.8 * swing, 0, 0.5);
          rig.armR.rotation.set(-0.8 * swing, 0, -0.5);
          if (rig.earL && rig.earR) {
            rig.earL.rotation.z = 0.45 * swing;
            rig.earR.rotation.z = -0.45 * swing;
          }
          break;
        case 'cinna_2_whirl':
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 3.5;
          rig.bodyTilt.position.y = swing * 0.55;
          if (rig.earL && rig.earR) {
            rig.earL.rotation.z = 0.55;
            rig.earR.rotation.z = -0.55;
          }
          break;
        case 'cinna_3_sweet':
          rig.bodyTilt.position.y = swing * 0.4;
          rig.armL.rotation.set(-2.3 * swing, 0, 0.85);
          rig.armR.rotation.set(-2.3 * swing, 0, -0.85);
          rig.bodyTilt.scale.set(sc * (1 + swing * 0.16), sc * (1 - swing * 0.08), sc * (1 + swing * 0.16));
          break;
        case 'cinna_12_glide':
          rig.torso.rotation.x = 0.92 * swing;
          rig.bodyTilt.position.y = swing * 0.32;
          if (rig.earL && rig.earR) {
            rig.earL.rotation.z = -0.4;
            rig.earR.rotation.z = 0.4;
          }
          slashMat.opacity = swing * 0.65;
          break;
        case 'cinna_21_bounce':
          rig.bodyTilt.position.y = Math.sin(p * Math.PI) * 0.95;
          rig.bodyTilt.rotation.x = -fastSpin * 0.8;
          break;
        case 'cinna_13_pillar':
          rig.armL.rotation.set(-2.6, 0, 0.5);
          rig.armR.rotation.set(-2.6, 0, -0.5);
          rig.bodyTilt.position.y = swing * 0.35;
          break;
        case 'cinna_31_moon':
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 2.0;
          rig.armR.rotation.set(-1.7, 0, -0.4);
          slashMat.opacity = swing * 0.72;
          break;
        case 'cinna_23_feather':
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 4.0;
          rig.bodyTilt.position.y = swing * 1.1;
          if (rig.earL && rig.earR) {
            const fFlap = Math.sin(t * 28) * 0.55;
            rig.earL.rotation.z = fFlap + 0.3;
            rig.earR.rotation.z = -fFlap - 0.3;
          }
          break;
        case 'cinna_32_sugar':
          rig.bodyTilt.position.y = swing * 0.75;
          rig.bodyTilt.rotation.x = -fastSpin * 1.2;
          break;
        case 'cinna_123_aurora':
          rig.bodyTilt.position.y = swing * 0.95;
          rig.armL.rotation.set(-2.8, 0, 0.9);
          rig.armR.rotation.set(-2.8, 0, -0.9);
          rig.head.rotation.x = -0.35;
          break;
        case 'cinna_132_ribbon':
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 5.0;
          rig.bodyTilt.position.y = swing * 0.5;
          if (rig.earL && rig.earR) {
            rig.earL.rotation.z = 0.65;
            rig.earR.rotation.z = -0.65;
          }
          break;
        case 'cinna_213_bubble':
          rig.bodyTilt.position.y = swing * 0.62;
          rig.torso.rotation.x = 0.25 * swing;
          rig.bodyTilt.scale.setScalar(sc * (1 + swing * 0.14));
          break;
        case 'cinna_231_rain':
          rig.bodyTilt.position.y = swing * 1.05;
          rig.torso.rotation.x = -0.25;
          if (rig.earL && rig.earR) {
            rig.earL.rotation.z = Math.sin(t * 18) * 0.48;
            rig.earR.rotation.z = -Math.sin(t * 18) * 0.48;
          }
          break;
        case 'cinna_312_cross':
          rig.bodyTilt.rotation.z = p < 0.5 ? -0.68 : 0.68;
          slashMat.opacity = 0.85;
          rig.slashArc.rotation.z = p < 0.5 ? 0.75 : -0.75;
          rig.slashArc.scale.setScalar(1.9);
          break;
        case 'cinna_321_crown':
          rig.bodyTilt.position.y = swing * 0.9;
          rig.armL.rotation.set(-2.7, 0, 0.8);
          rig.armR.rotation.set(-2.7, 0, -0.8);
          rig.bodyTilt.scale.setScalar(sc * (1 + swing * 0.18));
          break;

        // ── 15 DISTINCT SPIDER-MAN CHOREOGRAPHIES ────────────────────────────
        case 'spidey_1_shot':
          rig.armR.rotation.set(-1.55, 0, -0.05);
          rig.forearmR.rotation.x = 0.08;
          rig.torso.rotation.x = 0.18;
          break;
        case 'spidey_2_swing':
          rig.torso.rotation.x = 0.72;
          rig.armR.rotation.set(-2.35, 0, -0.2);
          rig.legR.rotation.x = -1.28;
          rig.shinR.rotation.x = 0.12;
          rig.legL.rotation.x = 0.55;
          break;
        case 'spidey_3_net':
          rig.armL.rotation.set(-1.45, 0, 0.45);
          rig.armR.rotation.set(-1.45, 0, -0.45);
          rig.torso.rotation.x = 0.25 * swing;
          break;
        case 'spidey_12_twin':
          rig.armL.rotation.set(-1.52, 0, 0.15);
          rig.armR.rotation.set(-1.52, 0, -0.15);
          rig.torso.rotation.x = 0.2;
          break;
        case 'spidey_21_lasso':
          rig.bodyTilt.rotation.x = -fastSpin * 1.1;
          rig.armR.rotation.set(-2.0, 0, -0.4);
          slashMat.opacity = swing * 0.75;
          break;
        case 'spidey_13_drop':
          rig.bodyTilt.position.y = p < 0.4 ? p * 2.2 : (1 - p) * 1.1;
          rig.torso.rotation.x = p < 0.4 ? -0.45 : 1.15;
          rig.armR.rotation.set(-2.6, 0, -0.1);
          break;
        case 'spidey_31_shock':
          rig.hips.rotation.x = 0.42 * swing;
          rig.torso.rotation.x = 0.85 * swing;
          rig.armR.rotation.set(-0.9, 0, -0.15);
          rig.armL.rotation.set(-0.9, 0, 0.15);
          break;
        case 'spidey_23_tornado':
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 4.5;
          rig.bodyTilt.position.y = swing * 0.85;
          rig.legR.rotation.x = -1.1;
          break;
        case 'spidey_32_sense':
          if (p < 0.35) {
            rig.torso.rotation.x = -0.35;
            rig.armL.rotation.set(-1.2, 0, 0.7);
            rig.armR.rotation.set(-1.2, 0, -0.7);
          } else {
            rig.torso.rotation.x = 0.75;
            rig.armR.rotation.set(-1.8, 0, -0.05);
            slashMat.opacity = 0.85;
          }
          break;
        case 'spidey_123_blades':
          rig.bodyTilt.rotation.z = p < 0.5 ? -0.6 : 0.6;
          rig.armL.rotation.set(-1.8, 0, 0.7);
          rig.armR.rotation.set(-1.8, 0, -0.7);
          slashMat.opacity = 0.92;
          rig.slashArc.scale.setScalar(2.0);
          break;
        case 'spidey_132_upper':
          rig.torso.rotation.x = p < 0.38 ? 0.85 : -0.32;
          rig.armR.rotation.set(p < 0.38 ? -1.4 : -2.95, 0, -0.15);
          rig.bodyTilt.position.y = p > 0.38 ? (p - 0.38) * 1.6 : 0;
          break;
        case 'spidey_213_cocoon':
          rig.hips.rotation.x = 0.35;
          rig.legL.rotation.x = -0.8;
          rig.legR.rotation.x = -0.8;
          rig.armL.rotation.set(-1.4, 0, -0.65);
          rig.armR.rotation.set(-1.4, 0, 0.65);
          break;
        case 'spidey_231_volley':
          rig.bodyTilt.rotation.x = -fastSpin * 1.25;
          rig.bodyTilt.position.y = swing * 0.75;
          rig.armL.rotation.set(-1.5, 0, 0.3);
          rig.armR.rotation.set(-1.5, 0, -0.3);
          break;
        case 'spidey_312_crater':
          rig.bodyTilt.position.y = p < 0.45 ? Math.sin(p * Math.PI * 2) * 0.75 : 0;
          rig.torso.rotation.x = p < 0.45 ? -0.4 : 1.05;
          rig.armL.rotation.set(-2.2, 0, 0.35);
          rig.armR.rotation.set(-2.2, 0, -0.35);
          break;
        case 'spidey_321_nova':
          rig.bodyTilt.position.y = swing * 0.78;
          rig.armL.rotation.set(-2.5, 0, 1.05);
          rig.armR.rotation.set(-2.5, 0, -1.05);
          rig.torso.rotation.x = -0.25;
          break;

        // ── 15 DISTINCT AVOCADO CHOREOGRAPHIES ───────────────────────────────
        case 'avo_1_pit':
          rig.armR.rotation.set(-2.2 + swing * 1.8, 0, -0.2);
          rig.torso.rotation.x = 0.25 * swing;
          break;
        case 'avo_2_spin':
          rig.bodyTilt.rotation.x = fastSpin * 3.5;
          rig.bodyTilt.position.y = 0.28 * swing;
          break;
        case 'avo_3_counter':
          rig.bodyTilt.scale.set(sc * (1 + swing * 0.26), sc * (1 - swing * 0.14), sc * (1 + swing * 0.26));
          rig.armL.rotation.set(-1.4, 0, 0.65);
          rig.armR.rotation.set(-1.4, 0, -0.65);
          break;
        case 'avo_12_stomp':
          rig.bodyTilt.position.y = p < 0.38 ? Math.sin(p * Math.PI * 2.5) * 0.65 : 0;
          rig.legR.rotation.x = p < 0.45 ? -0.95 : 0.3;
          rig.torso.rotation.x = p >= 0.45 ? 0.55 * swing : -0.15;
          break;
        case 'avo_21_orbit':
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 2.0;
          rig.armL.rotation.set(-0.2, 0, 1.15);
          rig.armR.rotation.set(-0.2, 0, -1.15);
          break;
        case 'avo_13_vine':
          rig.head.rotation.x = 0.35 * swing;
          rig.torso.rotation.x = 0.38 * swing;
          if (rig.leaf) rig.leaf.scale.setScalar(1.35 + swing * 0.6);
          break;
        case 'avo_31_slam':
          rig.armR.rotation.set(p < 0.36 ? -2.75 : -0.45, 0, -0.2);
          rig.torso.rotation.x = p < 0.36 ? -0.35 : 0.85 * swing;
          break;
        case 'avo_23_root':
          rig.bodyTilt.position.y = swing * 0.85;
          rig.armR.rotation.set(-2.9, 0, -0.15);
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 1.6;
          break;
        case 'avo_32_meteor':
          rig.bodyTilt.position.y = p < 0.4 ? p * 2.0 : (1 - p) * 1.2;
          rig.bodyTilt.rotation.x = p < 0.4 ? fastSpin * 3.0 : 1.55;
          break;
        case 'avo_123_vortex':
          rig.bodyTilt.rotation.y = baseYaw + fastSpin * 4.5;
          rig.armL.rotation.set(-0.3, 0, 1.3);
          rig.armR.rotation.set(-0.3, 0, -1.3);
          break;
        case 'avo_132_shrap':
          rig.bodyTilt.scale.setScalar(sc * (1 + swing * 0.25));
          rig.armL.rotation.set(-2.2, 0, 0.9);
          rig.armR.rotation.set(-2.2, 0, -0.9);
          break;
        case 'avo_213_dome':
          rig.armL.rotation.set(-1.3, 0, -0.35);
          rig.armR.rotation.set(-1.3, 0, 0.35);
          rig.bodyTilt.scale.set(sc * (1 + swing * 0.2), sc * (1 + swing * 0.1), sc * (1 + swing * 0.2));
          break;
        case 'avo_231_cannon':
          rig.torso.rotation.x = -0.28 * Math.abs(Math.sin(p * Math.PI * 3));
          rig.armL.rotation.set(-1.6, 0, 0.4);
          rig.armR.rotation.set(-1.6, 0, -0.4);
          break;
        case 'avo_312_cross':
          rig.bodyTilt.rotation.z = p < 0.5 ? -0.48 : 0.48;
          slashMat.opacity = 0.88;
          rig.slashArc.rotation.z = p < 0.5 ? 0.72 : -0.72;
          rig.slashArc.scale.setScalar(2.0);
          break;
        case 'avo_321_titan':
          rig.bodyTilt.position.y = swing * 0.58;
          rig.armL.rotation.set(-2.7, 0, 0.9);
          rig.armR.rotation.set(-2.7, 0, -0.9);
          rig.bodyTilt.scale.setScalar(sc * (1 + swing * 0.32));
          break;

        default:
          rig.torso.rotation.x = 0.32 * swing;
          rig.armR.rotation.set(-1.6 * swing, 0, -0.35);
          slashMat.opacity = swing * 0.6;
          break;
      }
      if (rig.tail && skill.animId !== 'pika_31_ironwhip' && skill.animId !== 'pika_13_dipole') {
        rig.tail.scale.setScalar(1);
        rig.tail.rotation.x = 0;
      }
      if (rig.leaf && skill.animId !== 'avo_13_vine') {
        rig.leaf.scale.setScalar(1);
      }
    }
  } else if (rig.tail) {
    rig.tail.scale.setScalar(1);
    rig.tail.rotation.x = 0;
  }

  // Landing squash & airborne stretch (visual weight; attack poses keep their own scale
  // because this multiplies whatever the pose set, and squash only triggers on landing).
  const grounded = f.state === 'idle' || f.state === 'walk' || f.state === 'run' || f.state === 'shield';
  if (grounded && rig.prevVy < -6 && f.vy >= -1) {
    rig.landSquash = Math.min(0.22, (-rig.prevVy - 6) * 0.016 + 0.08);
  }
  rig.prevVy = f.vy;
  if (rig.landSquash > 0.004) {
    const sq = rig.landSquash;
    rig.bodyTilt.scale.x *= 1 + sq;
    rig.bodyTilt.scale.z *= 1 + sq * 0.7;
    rig.bodyTilt.scale.y *= 1 - sq;
    rig.landSquash *= 0.8;
  } else if (f.state === 'jump' || f.state === 'fall') {
    const stretch = THREE.MathUtils.clamp(Math.abs(f.vy) * 0.006, 0, 0.09);
    rig.bodyTilt.scale.y *= 1 + stretch;
    rig.bodyTilt.scale.x *= 1 - stretch * 0.55;
    rig.bodyTilt.scale.z *= 1 - stretch * 0.55;
  }
  // Momentum lean while moving on ground
  if (f.state === 'walk' || f.state === 'run') {
    rig.bodyTilt.rotation.z -= THREE.MathUtils.clamp(f.vx * 0.007, -0.13, 0.13);
  }

  // Apply continuous spring secondary motion to ears, tail, and avocado leaf
  if (rig.archetype === 'pikachu') {
    if (rig.earL && rig.earR) {
      const idleWiggle = Math.sin(t * 4.1) * 0.05;
      rig.earL.rotation.x = rig.earVelL + idleWiggle;
      rig.earR.rotation.x = rig.earVelR - idleWiggle;
    }
    if (rig.tail) {
      rig.tailSwing = Math.sin(t * (f.state === 'run' ? 14 : 6.2)) * (f.state === 'run' ? 0.35 : 0.14);
      rig.tail.rotation.z = rig.tailSwing;
    }
  } else if (rig.archetype === 'cinnamoroll' && f.state !== 'jump' && f.state !== 'fall') {
    if (rig.earL && rig.earR) {
      const bob = Math.sin(t * 3.6) * 0.14 + rig.earVelL * 0.55;
      rig.earL.rotation.z = bob;
      rig.earR.rotation.z = -bob;
    }
    if (rig.tail) {
      rig.tail.rotation.z = Math.sin(t * 4.8) * 0.18;
    }
  } else if (rig.archetype === 'avocado' && rig.leaf) {
    rig.leaf.rotation.z = Math.sin(t * 3.2) * 0.12 - f.vx * 0.015;
  }
}

export function disposeFighterRig(rig: FighterRig): void {
  for (const d of rig.disposables) {
    d.dispose();
  }
  rig.disposables = [];
}
