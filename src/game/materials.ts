import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureRepeat(tex: THREE.Texture, rx: number, ry: number, aniso: number, srgb: boolean): void {
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
}

export interface ProceduralTextureSet {
  sanctuaryStone: THREE.CanvasTexture;
  sanctuaryBump: THREE.CanvasTexture;
  sanctuaryRough: THREE.CanvasTexture;
  slateMasonry: THREE.CanvasTexture;
  slateBump: THREE.CanvasTexture;
  cliffRock: THREE.CanvasTexture;
  cliffBump: THREE.CanvasTexture;
  dojoWood: THREE.CanvasTexture;
  dojoBump: THREE.CanvasTexture;
  bronzeMetal: THREE.CanvasTexture;
  waterfall: THREE.CanvasTexture;
  grassMoss: THREE.CanvasTexture;
  fabricWeave: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  armorBrushed: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  softMist: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Weathered warm travertine / carved limestone paving (rich tone variance, subtle bevels, mossy crevices)
  const [sCanvas, sCtx] = makeCanvas(512, 512);
  const [sbCanvas, sbCtx] = makeCanvas(512, 512);
  const [srCanvas, srCtx] = makeCanvas(512, 512);

  sCtx.fillStyle = '#5c584d'; // dark mortar crevice
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#262626';
  sbCtx.fillRect(0, 0, 512, 512);
  srCtx.fillStyle = '#e5e5e5';
  srCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  for (let y = 0; y < rows; y++) {
    const offset = (y % 2) * 64;
    for (let x = 0; x < cols; x++) {
      const rx = (x * 128 + offset) % 512;
      const ry = y * 64;
      const drawTile = (ox: number) => {
        const seed = x * 31 + y * 17;
        const baseR = 198 + ((seed * 13) % 24) - 12;
        const baseG = 189 + ((seed * 19) % 22) - 11;
        const baseB = 169 + ((seed * 23) % 20) - 10;

        // Main tile body
        const g = sCtx.createLinearGradient(ox, ry, ox + 122, ry + 58);
        g.addColorStop(0, `rgb(${baseR + 10}, ${baseG + 8}, ${baseB + 4})`);
        g.addColorStop(1, `rgb(${baseR - 14}, ${baseG - 15}, ${baseB - 16})`);
        sCtx.fillStyle = g;
        sCtx.fillRect(ox + 3, ry + 3, 122, 58);

        // Chiseled sunlit top-left bevel
        sCtx.fillStyle = 'rgba(255,250,235,0.34)';
        sCtx.fillRect(ox + 3, ry + 3, 122, 4);
        sCtx.fillRect(ox + 3, ry + 3, 3, 58);

        // Shaded bottom-right bevel
        sCtx.fillStyle = 'rgba(65,58,48,0.28)';
        sCtx.fillRect(ox + 3, ry + 57, 122, 4);

        // Occasional subtle moss hint in crevices
        if (seed % 5 === 0) {
          sCtx.fillStyle = 'rgba(92,126,74,0.38)';
          sCtx.fillRect(ox + 10, ry + 56, 36, 6);
        }

        // Bump map tile
        const bVal = 175 + ((seed * 7) % 35);
        sbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        sbCtx.fillRect(ox + 4, ry + 4, 120, 56);
        sbCtx.fillStyle = '#d8d8d8';
        sbCtx.fillRect(ox + 4, ry + 4, 120, 3);

        // Roughness tile (slightly smoother polished centers)
        const rVal = 148 + ((seed * 11) % 45);
        srCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        srCtx.fillRect(ox + 5, ry + 5, 118, 54);
      };
      drawTile(rx);
      if (rx + 128 > 512) drawTile(rx - 512);
    }
  }
  // Fine mineral grain & weathering pores
  for (let i = 0; i < 6500; i++) {
    const gx = (i * 97 + (i % 7) * 13) % 512;
    const gy = (i * 211 + (i % 11) * 19) % 512;
    const sz = i % 9 === 0 ? 3 : 2;
    sCtx.fillStyle = i % 3 === 0 ? 'rgba(255,248,230,0.12)' : 'rgba(72,62,48,0.14)';
    sCtx.fillRect(gx, gy, sz, sz);
    sbCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.16)';
    sbCtx.fillRect(gx, gy, sz, sz);
  }
  // Subtle geometric center stone border inlay
  sCtx.fillStyle = 'rgba(130, 102, 60, 0.35)';
  sCtx.fillRect(0, 250, 512, 12);

  const sanctuaryStone = new THREE.CanvasTexture(sCanvas);
  const sanctuaryBump = new THREE.CanvasTexture(sbCanvas);
  const sanctuaryRough = new THREE.CanvasTexture(srCanvas);
  configureRepeat(sanctuaryStone, 4, 1.5, aniso, true);
  configureRepeat(sanctuaryBump, 4, 1.5, aniso, false);
  configureRepeat(sanctuaryRough, 4, 1.5, aniso, false);

  // 2. Dark warm blue-slate carved architectural masonry (for fascia, arches, balustrades, foundations)
  const [slCanvas, slCtx] = makeCanvas(256, 256);
  const [slbCanvas, slbCtx] = makeCanvas(256, 256);
  slCtx.fillStyle = '#2d3540';
  slCtx.fillRect(0, 0, 256, 256);
  slbCtx.fillStyle = '#303030';
  slbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) {
    const off = (y % 2) * 32;
    for (let x = 0; x < 4; x++) {
      const rx = (x * 64 + off) % 256;
      const ry = y * 32;
      const v = 72 + ((x * 13 + y * 19) % 22);
      const drawB = (ox: number) => {
        slCtx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 16})`;
        slCtx.fillRect(ox + 2, ry + 2, 60, 28);
        slCtx.fillStyle = 'rgba(200,220,245,0.16)';
        slCtx.fillRect(ox + 2, ry + 2, 60, 2);
        slbCtx.fillStyle = `rgb(${155 + (v % 45)}, ${155 + (v % 45)}, ${155 + (v % 45)})`;
        slbCtx.fillRect(ox + 2, ry + 2, 60, 28);
      };
      drawB(rx);
      if (rx + 64 > 256) drawB(rx - 256);
    }
  }
  const slateMasonry = new THREE.CanvasTexture(slCanvas);
  const slateBump = new THREE.CanvasTexture(slbCanvas);
  configureRepeat(slateMasonry, 6, 1.2, aniso, true);
  configureRepeat(slateBump, 6, 1.2, aniso, false);

  // 3. Stratified natural cliff rock (warm sandstone/granite layers + dark fissures)
  const [rkCanvas, rkCtx] = makeCanvas(512, 512);
  const [rkbCanvas, rkbCtx] = makeCanvas(512, 512);
  rkCtx.fillStyle = '#5c5246';
  rkCtx.fillRect(0, 0, 512, 512);
  rkbCtx.fillStyle = '#707070';
  rkbCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 6) {
    const wave = Math.sin(y * 0.045) * 18 + Math.cos(y * 0.13) * 8;
    const tone = 82 + Math.floor(Math.sin(y * 0.09) * 20 + (y % 18) * 0.9);
    rkCtx.fillStyle = `rgb(${tone + 18}, ${tone + 10}, ${tone - 4})`;
    rkCtx.fillRect(0, y, 512, 7);
    if (y % 24 === 0) {
      rkCtx.fillStyle = 'rgba(35,30,24,0.42)';
      rkCtx.beginPath();
      rkCtx.moveTo(0, y + 3);
      for (let x = 0; x <= 512; x += 32) {
        rkCtx.lineTo(x, y + 3 + Math.sin(x * 0.03 + wave) * 4);
      }
      rkCtx.lineTo(512, y + 7);
      rkCtx.lineTo(0, y + 7);
      rkCtx.closePath();
      rkCtx.fill();
    }
    const bv = Math.min(240, Math.max(30, 120 + Math.floor(Math.sin(y * 0.09) * 65)));
    rkbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    rkbCtx.fillRect(0, y, 512, 6);
  }
  for (let i = 0; i < 4200; i++) {
    const gx = (i * 131) % 512;
    const gy = (i * 73) % 512;
    rkCtx.fillStyle = i % 2 === 0 ? 'rgba(210,198,176,0.1)' : 'rgba(38,32,26,0.16)';
    rkCtx.fillRect(gx, gy, 3 + (i % 5), 2);
  }
  const cliffRock = new THREE.CanvasTexture(rkCanvas);
  const cliffBump = new THREE.CanvasTexture(rkbCanvas);
  configureRepeat(cliffRock, 2, 2, aniso, true);
  configureRepeat(cliffBump, 2, 2, aniso, false);

  // 4. Warm aged cedar wood planks (for Blossom Spire & Foundry platforms)
  const [dCanvas, dCtx] = makeCanvas(512, 512);
  const [dbCanvas, dbCtx] = makeCanvas(512, 512);
  dCtx.fillStyle = '#7c5333';
  dCtx.fillRect(0, 0, 512, 512);
  dbCtx.fillStyle = '#a0a0a0';
  dbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    const py = i * 32;
    const tone = 136 + ((i * 19) % 26);
    dCtx.fillStyle = `rgb(${tone + 18}, ${tone - 18}, ${tone - 56})`;
    dCtx.fillRect(0, py + 1, 512, 30);
    for (let s = 0; s < 16; s++) {
      dCtx.fillStyle = s % 2 === 0 ? 'rgba(255,230,195,0.12)' : 'rgba(65,32,12,0.16)';
      dCtx.fillRect(0, py + 2 + ((s * 5) % 26), 512, 2);
    }
    dbCtx.fillStyle = '#2a2a2a';
    dbCtx.fillRect(0, py, 512, 2);
  }
  const dojoWood = new THREE.CanvasTexture(dCanvas);
  const dojoBump = new THREE.CanvasTexture(dbCanvas);
  configureRepeat(dojoWood, 4, 1, aniso, true);
  configureRepeat(dojoBump, 4, 1, aniso, false);

  // 5. Brushed antique bronze metal
  const [brCanvas, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#9c7c48';
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const alpha = 0.04 + (y % 6 === 0 ? 0.07 : 0.02);
    brCtx.fillStyle = y % 4 === 0 ? `rgba(255,236,185,${alpha})` : `rgba(48,34,16,${alpha})`;
    brCtx.fillRect(0, y, 256, 1);
  }
  const bronzeMetal = new THREE.CanvasTexture(brCanvas);
  configureRepeat(bronzeMetal, 2, 1, aniso, true);

  // 6. Animated cascading waterfall texture
  const [wfCanvas, wfCtx] = makeCanvas(256, 512);
  const wfg = wfCtx.createLinearGradient(0, 0, 256, 0);
  wfg.addColorStop(0, 'rgba(130,210,245,0.3)');
  wfg.addColorStop(0.18, 'rgba(190,238,255,0.88)');
  wfg.addColorStop(0.5, 'rgba(105,198,242,0.85)');
  wfg.addColorStop(0.82, 'rgba(195,240,255,0.88)');
  wfg.addColorStop(1, 'rgba(130,210,245,0.3)');
  wfCtx.fillStyle = wfg;
  wfCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 65; i++) {
    const x = (i * 37) % 240 + 8;
    const y = (i * 89) % 512;
    const len = 36 + (i % 5) * 26;
    wfCtx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(220,245,255,0.32)';
    wfCtx.fillRect(x, y, 3 + (i % 4), len);
  }
  const waterfall = new THREE.CanvasTexture(wfCanvas);
  configureRepeat(waterfall, 1, 2, aniso, true);

  // 7. Sunlit mossy turf texture
  const [grCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#4e7e46';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 71) % 256;
    const y = (i * 179) % 256;
    grCtx.fillStyle =
      i % 3 === 0 ? 'rgba(132,188,82,0.32)' : i % 3 === 1 ? 'rgba(42,76,40,0.3)' : 'rgba(182,210,115,0.18)';
    grCtx.fillRect(x, y, 2, 5);
  }
  const grassMoss = new THREE.CanvasTexture(grCanvas);
  configureRepeat(grassMoss, 3, 2, aniso, true);

  // 8. Fine textile fabric weave for fighter outfits
  const [fbCanvas, fbCtx] = makeCanvas(128, 128);
  const [fbbCanvas, fbbCtx] = makeCanvas(128, 128);
  fbCtx.fillStyle = '#e5e5e5';
  fbCtx.fillRect(0, 0, 128, 128);
  fbbCtx.fillStyle = '#808080';
  fbbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      fbCtx.fillStyle = alt ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.08)';
      fbCtx.fillRect(x, y, 3, 2);
      fbbCtx.fillStyle = alt ? '#b8b8b8' : '#585858';
      fbbCtx.fillRect(x, y, 3, 3);
    }
  }
  const fabricWeave = new THREE.CanvasTexture(fbCanvas);
  const fabricBump = new THREE.CanvasTexture(fbbCanvas);
  configureRepeat(fabricWeave, 3, 3, aniso, true);
  configureRepeat(fabricBump, 3, 3, aniso, false);

  // 9. Brushed metal roughness/sheen map for armor
  const [amCanvas, amCtx] = makeCanvas(128, 128);
  amCtx.fillStyle = '#d4d4d4';
  amCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    amCtx.fillStyle = y % 3 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(40,40,40,0.08)';
    amCtx.fillRect(0, y, 128, 1);
  }
  const armorBrushed = new THREE.CanvasTexture(amCanvas);
  configureRepeat(armorBrushed, 2, 2, aniso, true);

  // 10. Soft radial contact shadow
  const [cCanvas, cCtx] = makeCanvas(128, 128);
  const grad = cCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 18, 28, 0.56)');
  grad.addColorStop(0.55, 'rgba(12, 18, 28, 0.24)');
  grad.addColorStop(1, 'rgba(12, 18, 28, 0)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cCanvas);

  // 11. Soft cloud / waterfall mist puff
  const [mCanvas, mCtx] = makeCanvas(128, 128);
  const mg = mCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  mg.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  mg.addColorStop(0.5, 'rgba(240, 249, 255, 0.34)');
  mg.addColorStop(1, 'rgba(240, 249, 255, 0)');
  mCtx.fillStyle = mg;
  mCtx.fillRect(0, 0, 128, 128);
  const softMist = new THREE.CanvasTexture(mCanvas);

  return {
    sanctuaryStone,
    sanctuaryBump,
    sanctuaryRough,
    slateMasonry,
    slateBump,
    cliffRock,
    cliffBump,
    dojoWood,
    dojoBump,
    bronzeMetal,
    waterfall,
    grassMoss,
    fabricWeave,
    fabricBump,
    armorBrushed,
    contactShadow,
    softMist,
    dispose: () => {
      sanctuaryStone.dispose();
      sanctuaryBump.dispose();
      sanctuaryRough.dispose();
      slateMasonry.dispose();
      slateBump.dispose();
      cliffRock.dispose();
      cliffBump.dispose();
      dojoWood.dispose();
      dojoBump.dispose();
      bronzeMetal.dispose();
      waterfall.dispose();
      grassMoss.dispose();
      fabricWeave.dispose();
      fabricBump.dispose();
      armorBrushed.dispose();
      contactShadow.dispose();
      softMist.dispose();
    },
  };
}

/**
 * Creates a crisp, high-resolution stylized anime face texture mapped cleanly onto the front face shell.
 * Eliminates protruding bug-eyed spheres and makes 3D fighters match high-craft console aesthetics!
 */
export function createAnimeFaceTexture(
  skinHex: string,
  eyeHex: string,
  hairHex: string,
  style: 'fierce' | 'sharp' | 'gentle'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft cheek blush & forehead shadow gradient
  const topShadow = ctx.createLinearGradient(0, 0, 0, 110);
  topShadow.addColorStop(0, 'rgba(130, 82, 68, 0.22)');
  topShadow.addColorStop(1, 'rgba(130, 82, 68, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, 256, 110);

  for (const side of [-1, 1]) {
    const cx = 128 + side * 44;
    const cy = 126;

    // Subtle rosy cheek
    const blush = ctx.createRadialGradient(cx + side * 8, cy + 36, 2, cx + side * 8, cy + 36, 28);
    blush.addColorStop(0, style === 'gentle' ? 'rgba(244, 114, 132, 0.34)' : 'rgba(220, 112, 98, 0.16)');
    blush.addColorStop(1, 'rgba(244, 114, 132, 0)');
    ctx.fillStyle = blush;
    ctx.fillRect(cx - 26, cy + 12, 68, 48);

    // Expressive almond sclera
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(side, 1);

    ctx.beginPath();
    ctx.moveTo(-24, style === 'fierce' ? -2 : 0);
    ctx.quadraticCurveTo(0, style === 'gentle' ? -24 : -19, 24, -4);
    ctx.quadraticCurveTo(4, 18, -24, 6);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Rich iris gradient
    const ig = ctx.createLinearGradient(0, -16, 0, 14);
    ig.addColorStop(0, '#111827');
    ig.addColorStop(0.28, eyeHex);
    ig.addColorStop(0.85, eyeHex);
    ig.addColorStop(1, '#fef9c3');
    ctx.beginPath();
    ctx.ellipse(2, -1, style === 'gentle' ? 13 : 11.5, style === 'gentle' ? 15 : 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = ig;
    ctx.fill();

    // Pupil
    ctx.beginPath();
    ctx.ellipse(2, -1, 5.2, 6.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    // Crisp specular eye highlights (signature anime life!)
    ctx.beginPath();
    ctx.arc(-3, -7, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(6, 5, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();

    // Thick stylized upper eyelash line
    ctx.beginPath();
    ctx.moveTo(-26, style === 'fierce' ? 1 : 3);
    ctx.quadraticCurveTo(-2, style === 'gentle' ? -26 : -21, 26, -6);
    ctx.lineWidth = style === 'fierce' ? 6.5 : 5.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#18181b';
    ctx.stroke();

    // Subtle lower lash shadow
    ctx.beginPath();
    ctx.moveTo(-14, 11);
    ctx.quadraticCurveTo(2, 16, 15, 9);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(40,30,28,0.45)';
    ctx.stroke();

    // Eyebrow
    ctx.beginPath();
    ctx.moveTo(-24, style === 'fierce' ? -24 : -28);
    ctx.quadraticCurveTo(0, style === 'fierce' ? -33 : -38, 22, style === 'fierce' ? -21 : -26);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = hairHex;
    ctx.stroke();

    ctx.restore();
  }

  // Subtle nose bridge highlight & dot shadow
  ctx.fillStyle = 'rgba(130, 82, 62, 0.35)';
  ctx.beginPath();
  ctx.ellipse(128, 164, 3.2, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Confident mouth
  ctx.beginPath();
  if (style === 'gentle') {
    ctx.moveTo(116, 192);
    ctx.quadraticCurveTo(128, 200, 140, 192);
  } else if (style === 'fierce') {
    ctx.moveTo(114, 195);
    ctx.quadraticCurveTo(128, 190, 144, 193);
  } else {
    ctx.moveTo(115, 194);
    ctx.quadraticCurveTo(129, 199, 142, 190);
  }
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(84, 42, 36, 0.72)';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
