import * as THREE from 'three';
import { StageDef } from '../core/types';
import { ProceduralTextureSet } from './materials';

export interface StageVisual {
  group: THREE.Group;
  ambientParticles: THREE.InstancedMesh;
  update: (timeSec: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();

function makeSkyDomeShader(
  topHex: string,
  midHex: string,
  horizonHex: string,
  groundHex: string,
  sunHex: string,
  sunDir: THREE.Vector3
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uMid: { value: new THREE.Color(midHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
      uSunColor: { value: new THREE.Color(sunHex) },
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.24, h);
          float t2 = smoothstep(0.18, 0.82, h);
          col = mix(uHorizon, uMid, t1);
          col = mix(col, uTop, t2);
        } else {
          col = mix(uHorizon, uGround, smoothstep(0.0, -0.45, h));
        }
        float sunAmt = max(dot(d, uSunDir), 0.0);
        // Warm atmospheric scattering glow around the sun
        col += uSunColor * pow(sunAmt, 10.0) * 0.28;
        col += uSunColor * pow(sunAmt, 180.0) * 0.95;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Creates an organic faceted boulder geometry with subtle strata noise (replaces cones/boxes). */
function createRockGeometry(radius: number, stretchX: number, stretchY: number, stretchZ: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      Math.sin(x * 1.4 + seed) * Math.cos(z * 1.2 - seed * 0.7) * 0.16 +
      Math.sin(y * 2.8 + seed * 1.3) * 0.08;
    // Slightly flatten top so rocks feel grounded/terraced
    const topFlat = y > radius * 0.35 ? 0.78 : 1.0;
    pos.setXYZ(
      i,
      x * (1 + n) * stretchX,
      y * (1 + n * 0.6) * stretchY * topFlat,
      z * (1 + n) * stretchZ
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted multi-cluster stylized tree (curved trunk + 3-tone sunlit foliage clusters). */
function buildStylizedTree(
  scale: number,
  leafColors: [string, string, string],
  trunkMat: THREE.Material,
  track: <T extends { dispose: () => void }>(item: T) => T,
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(Math.sin(seed) * 0.25 * scale, 1.4 * scale, 0.1 * scale),
    new THREE.Vector3(Math.cos(seed) * 0.18 * scale, 2.7 * scale, -0.05 * scale),
  ]);
  const trunk = new THREE.Mesh(
    track(new THREE.TubeGeometry(trunkCurve, 8, 0.22 * scale, 7, false)),
    trunkMat
  );
  trunk.castShadow = true;
  g.add(trunk);

  const offsets: [number, number, number, number, number][] = [
    [0, 3.1, 0, 1.45, 0],
    [-1.05, 2.65, 0.35, 1.05, 1],
    [1.1, 2.75, -0.2, 1.0, 2],
    [0.2, 3.85, 0.15, 0.95, 2],
    [-0.45, 2.45, -0.75, 0.85, 0],
  ];
  const mats = leafColors.map((hex) =>
    track(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.86,
        metalness: 0.02,
      })
    )
  );
  for (const [ox, oy, oz, r, ci] of offsets) {
    const puff = new THREE.Mesh(
      track(new THREE.DodecahedronGeometry(r * scale, 1)),
      mats[ci]
    );
    puff.scale.set(1.18, 0.78, 1.04);
    puff.position.set(ox * scale, oy * scale, oz * scale);
    puff.rotation.set(seed + ox, oz * 2, oy);
    g.add(puff);
  }
  return g;
}

/** Builds a curved masonry arch bridge section (used for stage undersides & distant aqueducts). */
function buildArchSpan(
  width: number,
  height: number,
  depth: number,
  mat: THREE.Material,
  trimMat: THREE.Material,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-hw, height);
  shape.lineTo(hw, height);
  shape.lineTo(hw, 0);
  shape.lineTo(hw * 0.62, 0);
  shape.absarc(0, 0, hw * 0.62, 0, Math.PI, false);
  shape.lineTo(-hw, 0);

  const geo = track(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    })
  );
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // Subtle capstone trim ring
  const cap = new THREE.Mesh(
    track(new THREE.BoxGeometry(width + 0.16, 0.22, depth + 0.2)),
    trimMat
  );
  cap.position.y = height + 0.06;
  g.add(cap);

  return g;
}

/**
 * High-craft 3D miniature world builder.
 * Zero pasted background photos, zero giant white slabs, zero inverted cones!
 * All geometry follows a single cohesive architectural language per theme.
 */
export function buildStageVisual(
  stage: StageDef,
  textures: ProceduralTextureSet,
  scene: THREE.Scene
): StageVisual {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const isFoundry = stage.theme === 'solar_foundry';
  const isBlossom = stage.theme === 'blossom_spire';

  // 1. Custom GLSL Atmospheric Sky Dome (crisp spatial horizon, never blurry photo!)
  const sunDir = isFoundry
    ? new THREE.Vector3(-0.35, 0.22, -0.9)
    : isBlossom
      ? new THREE.Vector3(0.45, 0.28, -0.85)
      : new THREE.Vector3(0.48, 0.42, -0.78);

  const skyMat = track(
    isFoundry
      ? makeSkyDomeShader('#2c4470', '#a95b45', '#f2a666', '#4a2d24', '#ffe29c', sunDir)
      : isBlossom
        ? makeSkyDomeShader('#4c6fb0', '#c993b8', '#fbd6c8', '#7a6375', '#fff1db', sunDir)
        : makeSkyDomeShader('#2c74c9', '#75b5f0', '#dff1ff', '#9ec7dd', '#fff7d6', sunDir)
  );
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(185, 32, 20)), skyMat);
  group.add(skyDome);

  scene.background = null;
  scene.fog = new THREE.FogExp2(
    isFoundry ? '#c47952' : isBlossom ? '#dfb6c2' : '#c6e3f8',
    isFoundry ? 0.0052 : 0.0046
  );

  // Shared cohesive PBR materials
  const deckTopMat = track(
    new THREE.MeshStandardMaterial({
      map: isFoundry || isBlossom ? textures.dojoWood : textures.sanctuaryStone,
      bumpMap: isFoundry || isBlossom ? textures.dojoBump : textures.sanctuaryBump,
      roughnessMap: isFoundry || isBlossom ? undefined : textures.sanctuaryRough,
      bumpScale: 0.06,
      roughness: isFoundry ? 0.52 : isBlossom ? 0.62 : 0.72,
      metalness: isFoundry ? 0.22 : 0.05,
      color: isFoundry ? '#7b6c61' : isBlossom ? '#a8785a' : '#cfc6b3',
    })
  );

  const slateMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.slateMasonry,
      bumpMap: textures.slateBump,
      bumpScale: 0.055,
      color: isFoundry ? '#4a3d38' : isBlossom ? '#6b2a2a' : '#4a5568',
      roughness: 0.68,
      metalness: isFoundry ? 0.45 : 0.18,
    })
  );

  const bronzeMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.bronzeMetal,
      color: isFoundry ? '#b88240' : isBlossom ? '#c99748' : '#b89452',
      roughness: 0.34,
      metalness: 0.82,
    })
  );

  const cliffMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.cliffRock,
      bumpMap: textures.cliffBump,
      bumpScale: 0.14,
      color: isFoundry ? '#5c463c' : isBlossom ? '#63534d' : '#7b7162',
      roughness: 0.92,
      metalness: 0.03,
    })
  );

  const turfMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.grassMoss,
      color: isFoundry ? '#7c6244' : isBlossom ? '#768f5c' : '#659651',
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const accentGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: isFoundry ? '#fb923c' : isBlossom ? '#fbbf24' : '#38bdf8',
      emissive: isFoundry ? '#ea580c' : isBlossom ? '#f59e0b' : '#0284c7',
      emissiveIntensity: 1.05,
      roughness: 0.25,
      metalness: 0.1,
    })
  );

  const barkMat = track(
    new THREE.MeshStandardMaterial({
      color: isBlossom ? '#4e332c' : '#574132',
      roughness: 0.92,
    })
  );

  const treeLeaves: [string, string, string] = isBlossom
    ? ['#f4a7be', '#f8c8d8', '#e27b9e']
    : isFoundry
      ? ['#9a5f32', '#b8763e', '#6f4222']
      : ['#3e7a47', '#5a9b54', '#79b363'];

  // 2. Main Battle Arena — Beveled Architectural Terrace + Vaulted Stone Understructure
  const deckDepth = 7.4;
  const halfW = stage.mainWidth * 0.5;

  // Beveled top fighting slab (NOT a stark white box — chamfered warm weathered stone!)
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-halfW + 0.6, -deckDepth * 0.5);
  deckShape.lineTo(halfW - 0.6, -deckDepth * 0.5);
  deckShape.lineTo(halfW, -deckDepth * 0.5 + 0.6);
  deckShape.lineTo(halfW, deckDepth * 0.5 - 0.6);
  deckShape.lineTo(halfW - 0.6, deckDepth * 0.5);
  deckShape.lineTo(-halfW + 0.6, deckDepth * 0.5);
  deckShape.lineTo(-halfW, deckDepth * 0.5 - 0.6);
  deckShape.lineTo(-halfW, -deckDepth * 0.5 + 0.6);
  deckShape.closePath();

  const deckGeo = track(
    new THREE.ExtrudeGeometry(deckShape, {
      depth: 0.85,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.14,
      bevelSegments: 2,
    })
  );
  deckGeo.rotateX(Math.PI * 0.5);
  // Normalize UVs smoothly so stone tiles look crisp across the entire terrace
  const dPos = deckGeo.attributes.position;
  const dUv = deckGeo.attributes.uv;
  for (let i = 0; i < dPos.count; i++) {
    dUv.setXY(i, dPos.getX(i) * 0.11, dPos.getZ(i) * 0.14);
  }
  const mainDeck = new THREE.Mesh(deckGeo, deckTopMat);
  mainDeck.position.set(0, stage.mainGroundY - 0.12, 0);
  mainDeck.receiveShadow = true;
  mainDeck.castShadow = true;
  group.add(mainDeck);

  // Carved slate fascia apron wrapping underneath the terrace edge
  const fascia = new THREE.Mesh(
    track(new THREE.BoxGeometry(stage.mainWidth - 0.4, 0.95, deckDepth - 0.3)),
    slateMat
  );
  fascia.position.set(0, stage.mainGroundY - 1.38, 0);
  fascia.receiveShadow = true;
  group.add(fascia);

  // Warm bronze cornice moldings front & sides
  const corniceTop = new THREE.Mesh(
    track(new THREE.BoxGeometry(stage.mainWidth + 0.18, 0.18, deckDepth + 0.18)),
    bronzeMat
  );
  corniceTop.position.set(0, stage.mainGroundY - 0.92, 0);
  group.add(corniceTop);

  const corniceBot = new THREE.Mesh(
    track(new THREE.BoxGeometry(stage.mainWidth - 0.1, 0.16, deckDepth - 0.08)),
    bronzeMat
  );
  corniceBot.position.set(0, stage.mainGroundY - 1.9, 0);
  group.add(corniceBot);

  // Recessed front decorative medallion reliefs along fascia (rhythmic classical spacing)
  const bayCount = 7;
  for (let i = 0; i < bayCount; i++) {
    const bx = ((i - (bayCount - 1) / 2) / (bayCount - 1)) * (stage.mainWidth - 5.2);
    const pilaster = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.55, 1.05, 0.36)),
      bronzeMat
    );
    pilaster.position.set(bx, stage.mainGroundY - 1.38, deckDepth * 0.5 - 0.06);
    group.add(pilaster);
    if (i < bayCount - 1) {
      const mx = bx + (stage.mainWidth - 5.2) / (bayCount - 1) * 0.5;
      const medallion = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16)),
        accentGlowMat
      );
      medallion.rotation.x = Math.PI * 0.5;
      medallion.position.set(mx, stage.mainGroundY - 1.38, deckDepth * 0.5 - 0.05);
      group.add(medallion);
    }
  }

  // Subtle inlaid arena center sun-dial emblem flush on top deck
  const ringOuter = new THREE.Mesh(
    track(new THREE.RingGeometry(2.65, 3.05, 48)),
    bronzeMat
  );
  ringOuter.rotation.x = -Math.PI * 0.5;
  ringOuter.position.set(0, stage.mainGroundY + 0.015, 0);
  group.add(ringOuter);

  const ringInner = new THREE.Mesh(
    track(new THREE.RingGeometry(1.5, 1.66, 36)),
    accentGlowMat
  );
  ringInner.rotation.x = -Math.PI * 0.5;
  ringInner.position.set(0, stage.mainGroundY + 0.017, 0);
  group.add(ringInner);

  // Back balustrade parapet & low corner lantern plinths (frames the stage without blocking fights!)
  const railBar = new THREE.Mesh(
    track(new THREE.BoxGeometry(stage.mainWidth - 2.6, 0.18, 0.38)),
    slateMat
  );
  railBar.position.set(0, stage.mainGroundY + 0.88, -deckDepth * 0.5 + 0.35);
  group.add(railBar);
  const balusterCount = 18;
  for (let i = 0; i <= balusterCount; i++) {
    const bx = ((i / balusterCount) - 0.5) * (stage.mainWidth - 3.0);
    const post = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.14, 0.88, 8)),
      i % 6 === 0 ? bronzeMat : slateMat
    );
    post.position.set(bx, stage.mainGroundY + 0.44, -deckDepth * 0.5 + 0.35);
    group.add(post);
  }
  for (const px of [-halfW + 0.9, halfW - 0.9]) {
    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 1.35, 1.05)), slateMat);
    plinth.position.set(px, stage.mainGroundY + 0.68, -deckDepth * 0.5 + 0.55);
    plinth.castShadow = true;
    group.add(plinth);
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(1.22, 0.16, 1.22)), bronzeMat);
    cap.position.set(px, stage.mainGroundY + 1.4, -deckDepth * 0.5 + 0.55);
    group.add(cap);
    const lantern = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.32, 0)), accentGlowMat);
    lantern.position.set(px, stage.mainGroundY + 1.85, -deckDepth * 0.5 + 0.55);
    group.add(lantern);
  }

  // Vaulted masonry arches supporting the terrace overhang (replaces awkward inverted cone!)
  const archSpanCount = 5;
  const archW = (stage.mainWidth - 4.0) / archSpanCount;
  for (let i = 0; i < archSpanCount; i++) {
    const ax = ((i - (archSpanCount - 1) / 2)) * archW;
    const arch = buildArchSpan(archW + 0.1, 2.35, 5.2, slateMat, bronzeMat, track);
    arch.position.set(ax, stage.mainGroundY - 4.25, 0);
    group.add(arch);
  }

  // Organic stepped cliff rock foundation blending beneath the stone arches
  const foundationRocks: [number, number, number, number, number, number, number][] = [
    [0, -6.2, -0.4, 3.8, 1.7, 0.8, 1.0],
    [-7.2, -5.8, -0.2, 2.9, 1.5, 0.85, 2.3],
    [7.4, -5.9, -0.3, 3.0, 1.55, 0.85, 3.7],
    [-12.2, -4.6, -0.6, 2.2, 1.35, 0.9, 4.9],
    [12.1, -4.8, -0.5, 2.3, 1.3, 0.85, 5.6],
    [-3.5, -8.3, -0.9, 2.4, 1.4, 0.9, 7.1],
    [3.8, -8.0, -0.7, 2.2, 1.35, 0.85, 8.4],
  ];
  for (const [rx, ry, rz, rad, sx, sy, seed] of foundationRocks) {
    const rock = new THREE.Mesh(track(createRockGeometry(rad, sx, sy, 0.72, seed)), cliffMat);
    rock.position.set(rx, ry, rz);
    rock.receiveShadow = true;
    group.add(rock);
    // Subtle moss shoulder ledge on outer flanking boulders
    if (Math.abs(rx) > 6.5) {
      const moss = new THREE.Mesh(track(createRockGeometry(rad * 0.6, sx * 0.95, 0.25, 0.6, seed + 1)), turfMat);
      moss.position.set(rx, ry + rad * sy * 0.62, rz + 0.35);
      group.add(moss);
    }
  }

  // 3. Cohesive Floating Platforms (matching travertine + slate + bronze arch cradle!)
  for (const plat of stage.platforms) {
    const pg = new THREE.Group();
    const pDepth = 3.6;

    // Beveled platform deck
    const pSlab = new THREE.Mesh(
      track(new THREE.BoxGeometry(plat.width, plat.thickness * 0.72, pDepth)),
      deckTopMat
    );
    pSlab.position.y = plat.thickness * 0.14;
    pSlab.castShadow = true;
    pSlab.receiveShadow = true;
    pg.add(pSlab);

    // Slate recessed body & bronze lip
    const pLip = new THREE.Mesh(
      track(new THREE.BoxGeometry(plat.width + 0.24, 0.16, pDepth + 0.22)),
      bronzeMat
    );
    pLip.position.y = -plat.thickness * 0.26;
    pg.add(pLip);

    const pUnder = new THREE.Mesh(
      track(new THREE.BoxGeometry(plat.width - 0.7, 0.42, pDepth - 0.8)),
      slateMat
    );
    pUnder.position.y = -plat.thickness * 0.68;
    pg.add(pUnder);

    // Curved bronze arch brackets cradling both sides cleanly
    for (const side of [-1, 1]) {
      const bracket = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.68, 0.1, 8, 16, Math.PI * 0.5)),
        bronzeMat
      );
      bracket.position.set(side * (plat.width * 0.36), -plat.thickness * 0.52, pDepth * 0.34);
      bracket.rotation.z = side === 1 ? Math.PI : -Math.PI * 0.5;
      pg.add(bracket);
    }

    // Compact glowing levitation crystal nestled in the under-arch
    const crystal = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.32, 0)),
      accentGlowMat
    );
    crystal.scale.set(1.2, 0.55, 0.8);
    crystal.position.set(0, -plat.thickness * 1.12, 0);
    pg.add(crystal);

    pg.position.set(plat.x, plat.y - plat.thickness * 0.5, 0);
    group.add(pg);
  }

  // 4. True 3D Midground World + Far Horizon (NO pasted photo!)
  const floatingIslands: { mesh: THREE.Object3D; baseY: number; phase: number }[] = [];
  const waterfallMats: THREE.MeshBasicMaterial[] = [];
  const rotatingProps: THREE.Object3D[] = [];
  const clouds: { mesh: THREE.Object3D; baseX: number; speed: number }[] = [];

  // Far horizon alpine mountain silhouette ring (creates real atmospheric depth!)
  const mtnColor = isFoundry ? '#72463a' : isBlossom ? '#8f6f85' : '#6c98bc';
  const mtnMat = track(
    new THREE.MeshStandardMaterial({
      color: mtnColor,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  for (let i = 0; i < 11; i++) {
    const angle = (i / 10 - 0.5) * 1.9;
    const dist = 68 + (i % 3) * 12;
    const h = 22 + ((i * 13) % 18);
    const w = 18 + ((i * 7) % 12);
    const mtn = new THREE.Mesh(track(createRockGeometry(w * 0.55, 1.3, h / w, 0.55, i * 3.1)), mtnMat);
    mtn.position.set(Math.sin(angle) * dist, -12 + h * 0.25, -Math.cos(angle) * dist);
    group.add(mtn);
  }

  // Drifting stylized cloud banks across the midground/far sky
  const cloudMat = track(
    new THREE.MeshStandardMaterial({
      color: isFoundry ? '#f7cdb0' : isBlossom ? '#fce4ec' : '#ffffff',
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.88,
    })
  );
  const cloudSpecs: [number, number, number, number][] = [
    [-34, 15, -48, 3.2],
    [2, 20, -56, 3.8],
    [36, 13, -46, 3.0],
    [-22, 6, -38, 2.2],
    [26, 4, -40, 2.4],
  ];
  for (let c = 0; c < cloudSpecs.length; c++) {
    const [cx, cy, cz, cs] = cloudSpecs[c];
    const cg = new THREE.Group();
    const parts: [number, number, number, number][] = [
      [0, 0, 0, 1.6],
      [-1.5, -0.3, 0.2, 1.15],
      [1.6, -0.25, -0.1, 1.25],
      [-0.6, 0.65, -0.1, 1.0],
      [0.7, 0.55, 0.2, 1.05],
    ];
    for (const [px, py, pz, pr] of parts) {
      const puff = new THREE.Mesh(track(new THREE.DodecahedronGeometry(pr * cs, 1)), cloudMat);
      puff.scale.set(1.3, 0.62, 0.85);
      puff.position.set(px * cs, py * cs, pz * cs);
      cg.add(puff);
    }
    cg.position.set(cx, cy, cz);
    group.add(cg);
    clouds.push({ mesh: cg, baseX: cx, speed: 0.35 + (c % 3) * 0.14 });
  }

  // Flagship 3D Midground Landmark Island (Sky Sanctum & shared high-craft templates)
  if (isFoundry) {
    // Rotating massive brass clockwork foundry viaduct behind the arena
    const makeGear = (radius: number, teeth: number, x: number, y: number, z: number) => {
      const gear = new THREE.Group();
      gear.add(new THREE.Mesh(track(new THREE.TorusGeometry(radius, radius * 0.12, 10, 32)), bronzeMat));
      const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(radius * 0.26, radius * 0.26, 0.8, 12)), slateMat);
      hub.rotation.x = Math.PI * 0.5;
      gear.add(hub);
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        const tooth = new THREE.Mesh(track(new THREE.BoxGeometry(radius * 0.22, radius * 0.32, 0.55)), bronzeMat);
        tooth.position.set(Math.cos(a) * radius * 1.12, Math.sin(a) * radius * 1.12, 0);
        tooth.rotation.z = a;
        gear.add(tooth);
      }
      for (let s = 0; s < 4; s++) {
        const spoke = new THREE.Mesh(track(new THREE.BoxGeometry(radius * 1.9, radius * 0.12, 0.35)), slateMat);
        spoke.rotation.z = (s * Math.PI) / 4;
        gear.add(spoke);
      }
      gear.position.set(x, y, z);
      group.add(gear);
      rotatingProps.push(gear);
    };
    makeGear(6.2, 14, -10.5, 4.5, -20);
    makeGear(4.6, 10, 0.8, 1.8, -22);
    makeGear(7.2, 16, 12.2, 6.2, -23.5);

    // Distant volcanic canyon aqueduct
    for (let i = -2; i <= 2; i++) {
      const arch = buildArchSpan(8.2, 6.5, 2.8, slateMat, bronzeMat, track);
      arch.position.set(i * 8.2, -3.5, -32);
      group.add(arch);
    }
  } else if (isBlossom) {
    // Distant vermilion pagoda spire + arched bridge + lush sakura grove
    const groveIsland = new THREE.Group();
    const baseRock = new THREE.Mesh(track(createRockGeometry(12, 1.4, 0.65, 0.75, 4.2)), cliffMat);
    baseRock.position.set(0, -4.5, 0);
    groveIsland.add(baseRock);
    const lawn = new THREE.Mesh(track(createRockGeometry(11.5, 1.38, 0.18, 0.72, 4.4)), turfMat);
    lawn.position.set(0, 0.2, 0);
    groveIsland.add(lawn);
    // 3-tier pagoda silhouette
    for (let tier = 0; tier < 3; tier++) {
      const w = 6.2 - tier * 1.4;
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, 2.8, w)), slateMat);
      body.position.set(0, 2.2 + tier * 3.1, -1.5);
      groveIsland.add(body);
      const roof = new THREE.Mesh(track(new THREE.ConeGeometry(w * 0.92, 1.35, 4)), bronzeMat);
      roof.rotation.y = Math.PI * 0.25;
      roof.position.set(0, 4.1 + tier * 3.1, -1.5);
      groveIsland.add(roof);
    }
    for (const [tx, tz, sc, sd] of [[-10, 1.2, 1.15, 1], [-6.5, 2.2, 0.92, 2], [7, 1.8, 1.1, 3], [11, 0.8, 0.98, 4]]) {
      const tr = buildStylizedTree(sc, treeLeaves, barkMat, track, sd);
      tr.position.set(tx, 0.6, tz);
      groveIsland.add(tr);
    }
    groveIsland.position.set(0, -0.5, -28);
    group.add(groveIsland);
  } else {
    // SKY SANCTUM SHOWCASE: Grand Floating Sanctuary Island + Aqueduct + Domed Observatory + Dual Waterfalls!
    const sanctum = new THREE.Group();

    // Terraced mossy rock plateau
    const rockMain = new THREE.Mesh(track(createRockGeometry(14, 1.55, 0.68, 0.65, 1.8)), cliffMat);
    rockMain.position.set(0, -5.2, 0);
    sanctum.add(rockMain);
    const rockSideL = new THREE.Mesh(track(createRockGeometry(7.2, 1.1, 0.72, 0.68, 2.9)), cliffMat);
    rockSideL.position.set(-15, -3.5, 2.5);
    sanctum.add(rockSideL);
    const rockSideR = new THREE.Mesh(track(createRockGeometry(6.8, 1.2, 0.7, 0.62, 5.1)), cliffMat);
    rockSideR.position.set(16, -2.8, 1.8);
    sanctum.add(rockSideR);

    // Sunlit green grass terrace top
    const grassTop = new THREE.Mesh(track(createRockGeometry(13.2, 1.54, 0.16, 0.62, 2.2)), turfMat);
    grassTop.position.set(0, 0.8, 0);
    sanctum.add(grassTop);
    const grassL = new THREE.Mesh(track(createRockGeometry(6.8, 1.05, 0.18, 0.64, 3.3)), turfMat);
    grassL.position.set(-15, 0.35, 2.5);
    sanctum.add(grassL);
    const grassR = new THREE.Mesh(track(createRockGeometry(6.4, 1.15, 0.18, 0.58, 5.5)), turfMat);
    grassR.position.set(16, 0.75, 1.8);
    sanctum.add(grassR);

    // Classical arched aqueduct colonnade spanning the plateau
    for (let i = -2; i <= 2; i++) {
      const arch = buildArchSpan(4.8, 3.9, 1.8, deckTopMat, bronzeMat, track);
      arch.position.set(i * 4.8, 1.2, -1.5);
      sanctum.add(arch);
    }

    // Domed Sanctum Observatory Tower crowning the island
    const towerBase = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.8, 5.8, 16)), deckTopMat);
    towerBase.position.set(0, 6.2, -2.5);
    sanctum.add(towerBase);
    const towerBand = new THREE.Mesh(track(new THREE.TorusGeometry(3.35, 0.24, 8, 28)), bronzeMat);
    towerBand.rotation.x = Math.PI * 0.5;
    towerBand.position.set(0, 8.9, -2.5);
    sanctum.add(towerBand);
    const dome = new THREE.Mesh(
      track(new THREE.SphereGeometry(3.2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      slateMat
    );
    dome.position.set(0, 9.0, -2.5);
    sanctum.add(dome);
    const spire = new THREE.Mesh(track(new THREE.ConeGeometry(0.45, 3.4, 8)), bronzeMat);
    spire.position.set(0, 13.5, -2.5);
    sanctum.add(spire);

    // Rotating golden astrolabe rings crowning the distant observatory!
    const astro = new THREE.Group();
    const aRing1 = new THREE.Mesh(track(new THREE.TorusGeometry(2.6, 0.14, 8, 32)), bronzeMat);
    const aRing2 = new THREE.Mesh(track(new THREE.TorusGeometry(1.9, 0.11, 8, 28)), accentGlowMat);
    aRing2.rotation.x = Math.PI * 0.35;
    astro.add(aRing1, aRing2);
    astro.position.set(0, 14.2, -2.5);
    sanctum.add(astro);
    rotatingProps.push(astro);

    // Lush multi-cluster sunlit trees framing the colonnade
    const treeCoords: [number, number, number, number, number][] = [
      [-11.2, 1.3, 1.2, 1.35, 1.1],
      [-7.2, 1.4, 2.5, 1.05, 2.2],
      [7.8, 1.4, 2.2, 1.12, 3.4],
      [11.8, 1.2, 1.0, 1.38, 4.7],
      [-15.2, 0.9, 2.8, 1.15, 5.2],
      [16.2, 1.3, 2.1, 1.1, 6.1],
    ];
    for (const [tx, ty, tz, sc, sd] of treeCoords) {
      const tr = buildStylizedTree(sc, treeLeaves, barkMat, track, sd);
      tr.position.set(tx, ty, tz);
      sanctum.add(tr);
    }

    // Two shimmering animated cascading waterfalls plunging from the cliffs into mist!
    for (const [wx, wy, wfW, wfH] of [[-9.2, -8.5, 2.8, 18], [9.8, -8.0, 2.4, 17]]) {
      const wfTex = textures.waterfall.clone();
      wfTex.needsUpdate = true;
      wfTex.wrapS = THREE.RepeatWrapping;
      wfTex.wrapT = THREE.RepeatWrapping;
      track(wfTex);
      const wfMat = track(
        new THREE.MeshBasicMaterial({
          map: wfTex,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      waterfallMats.push(wfMat);
      const ribbon = new THREE.Mesh(track(new THREE.PlaneGeometry(wfW, wfH)), wfMat);
      ribbon.position.set(wx, wy, 4.5);
      sanctum.add(ribbon);

      // Soft mist puffs at the base of the falls
      const mistMat = track(
        new THREE.MeshBasicMaterial({
          map: textures.softMist,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        })
      );
      const mist = new THREE.Mesh(track(new THREE.PlaneGeometry(wfW * 3.4, wfW * 2.2)), mistMat);
      mist.position.set(wx, wy - wfH * 0.45, 5.1);
      sanctum.add(mist);
    }

    sanctum.position.set(0, -1.8, -32);
    group.add(sanctum);

    // Two small drifting flank sky islets with arches (cohesive rock + moss language)
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const isl = new THREE.Group();
      isl.add(new THREE.Mesh(track(createRockGeometry(2.6, 1.35, 0.78, 0.78, i + 7)), cliffMat));
      const top = new THREE.Mesh(track(createRockGeometry(2.4, 1.32, 0.22, 0.76, i + 9)), turfMat);
      top.position.y = 1.25;
      isl.add(top);
      const miniTree = buildStylizedTree(0.55, treeLeaves, barkMat, track, i + 12);
      miniTree.position.set(0.4 * side, 1.4, 0);
      isl.add(miniTree);
      const by = i === 0 ? 7.8 : 9.2;
      isl.position.set(side * 25, by, -20);
      group.add(isl);
      floatingIslands.push({ mesh: isl, baseY: by, phase: i * 2.1 });
    }
  }

  // Subtle low-corner framing foreground rock silhouettes (zero obstruction to combat!)
  for (const side of [-1, 1]) {
    const fgRock = new THREE.Mesh(track(createRockGeometry(2.8, 1.2, 0.7, 0.8, side * 9)), cliffMat);
    fgRock.position.set(side * 23, -8.5, 4.5);
    group.add(fgRock);
  }

  // Gentle ambient drifting pollen / petals / embers (lightweight single InstancedMesh draw call!)
  const count = 48;
  const partGeo = track(new THREE.PlaneGeometry(0.18, 0.18));
  const partMat = track(
    new THREE.MeshBasicMaterial({
      color: isFoundry ? '#fbbf24' : isBlossom ? '#fbcfe8' : '#fef9c3',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const ambientParticles = new THREE.InstancedMesh(partGeo, partMat, count);
  ambientParticles.frustumCulled = false;
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = (Math.random() - 0.5) * 44;
    seeds[i * 3 + 1] = Math.random() * 17 - 1;
    seeds[i * 3 + 2] = (Math.random() - 0.5) * 14 - 4;
  }
  group.add(ambientParticles);

  scene.add(group);

  const update = (timeSec: number) => {
    for (let i = 0; i < rotatingProps.length; i++) {
      if (isFoundry) {
        rotatingProps[i].rotation.z = timeSec * (i % 2 === 0 ? 0.18 : -0.26);
      } else {
        rotatingProps[i].rotation.y = timeSec * 0.42;
      }
    }
    for (const isl of floatingIslands) {
      isl.mesh.position.y = isl.baseY + Math.sin(timeSec * 0.65 + isl.phase) * 0.42;
    }
    for (const wf of waterfallMats) {
      if (wf.map) {
        wf.map.offset.y = (timeSec * 0.48) % 1;
      }
    }
    for (const cl of clouds) {
      cl.mesh.position.x = ((cl.baseX + timeSec * cl.speed + 55) % 110) - 55;
    }
    for (let i = 0; i < count; i++) {
      const bx = seeds[i * 3];
      const by = seeds[i * 3 + 1];
      const bz = seeds[i * 3 + 2];
      const y = ((by + timeSec * (isBlossom ? -1.15 : isFoundry ? 0.85 : 0.35) + 20) % 18) - 2;
      const x = bx + Math.sin(timeSec * 0.7 + i) * 1.3;
      const sc = 0.65 + (i % 3) * 0.25;
      _dummy.position.set(x, y, bz);
      _dummy.rotation.set(timeSec * 1.2 + i, timeSec * 0.8, i);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      ambientParticles.setMatrixAt(i, _dummy.matrix);
    }
    ambientParticles.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    ambientParticles,
    update,
    dispose: () => {
      scene.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
}
