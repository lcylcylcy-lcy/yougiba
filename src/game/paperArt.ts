import * as THREE from 'three';
import { CharacterModelArchetype } from '../core/types';

/**
 * 2.5D paper-fighter artwork.
 *
 * Each fighter is a hand-tuned Canvas 2D illustration (cel shading + clean
 * outline, original proportions) rendered once to a transparent texture and
 * shown on a billboard plane. The same canvas feeds the encyclopedia /
 * select / HUD portraits, so what you pick is exactly what fights.
 *
 * Canvas space: 640×640, character feet on y=606, facing the viewer with a
 * slight turn toward +x (flip the plane for the other facing).
 */

export const PAPER_CANVAS_SIZE = 640;
const FEET_Y = 606;

type Ctx = CanvasRenderingContext2D;

const OUTLINE = '#26202b';

function path(ctx: Ctx, build: () => void, fill: string, lineWidth = 9, stroke = OUTLINE) {
  ctx.beginPath();
  build();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function ellipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, fill: string, lw = 9, rot = 0) {
  path(ctx, () => ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2), fill, lw);
}

/** Thick rounded limb: dark outline pass under the colour pass. */
function limb(ctx: Ctx, pts: [number, number][], width: number, fill: string) {
  for (const [w, style] of [
    [width + 16, OUTLINE],
    [width, fill],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.lineWidth = w;
    ctx.strokeStyle = style;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/** Soft cel shade: darker crescent on the lower-right edge of a shape.
 *  Even-odd fill of (shape ∪ shape-shifted-up-left), clipped to the shape,
 *  leaves exactly the lower-right band. */
function shade(ctx: Ctx, build: () => void, color: string, dx = 46, dy = 40) {
  ctx.save();
  ctx.beginPath();
  build();
  ctx.clip();
  ctx.beginPath();
  build();
  ctx.save();
  ctx.translate(-dx, -dy);
  build();
  ctx.restore();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.32;
  ctx.fill('evenodd');
  ctx.restore();
}

function eye(ctx: Ctx, cx: number, cy: number, rx: number, ry: number) {
  ellipse(ctx, cx, cy, rx, ry, '#1d1a24', 0);
  ellipse(ctx, cx - rx * 0.32, cy - ry * 0.38, rx * 0.42, ry * 0.4, '#ffffff', 0);
  ellipse(ctx, cx + rx * 0.3, cy + ry * 0.42, rx * 0.2, ry * 0.18, '#ffffff', 0);
}

// ── Pikachu ────────────────────────────────────────────────────────────────
function drawPikachu(ctx: Ctx) {
  const Y = '#f8cf3a';
  const YD = '#eab41e';

  // Lightning tail behind body, rising on the right, brown base
  const tail: [number, number][] = [
    [392, 520], [470, 520], [438, 452], [516, 452], [472, 372], [556, 372], [492, 262], [566, 262], [452, 120],
  ];
  path(ctx, () => {
    ctx.moveTo(tail[0][0], tail[0][1]);
    for (const [x, y] of tail.slice(1)) ctx.lineTo(x, y);
    ctx.lineTo(420, 250); ctx.lineTo(492, 250); ctx.lineTo(420, 356);
    ctx.lineTo(500, 356); ctx.lineTo(428, 438); ctx.lineTo(498, 438);
    ctx.lineTo(452, 506); ctx.lineTo(392, 506);
    ctx.closePath();
  }, Y, 10);
  path(ctx, () => { ctx.rect(386, 492, 74, 34); }, '#8a5a2b', 8);

  // Ears: long, angled out, black tips
  for (const s of [-1, 1]) {
    const bx = 320 + s * 86;
    const tx = 320 + s * 196;
    path(ctx, () => {
      ctx.moveTo(bx - 34, 208);
      ctx.quadraticCurveTo(320 + s * 150, 96, tx, 44);
      ctx.quadraticCurveTo(320 + s * 168, 128, bx + 40, 196);
      ctx.quadraticCurveTo(bx, 226, bx - 34, 208);
      ctx.closePath();
    }, Y, 10);
    // black tip
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx - 34, 208);
    ctx.quadraticCurveTo(320 + s * 150, 96, tx, 44);
    ctx.quadraticCurveTo(320 + s * 168, 128, bx + 40, 196);
    ctx.quadraticCurveTo(bx, 226, bx - 34, 208);
    ctx.closePath();
    ctx.clip();
    ellipse(ctx, tx - s * 6, 58, 62, 78, '#26202b', 0, s * 0.5);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(bx - 34, 208);
    ctx.quadraticCurveTo(320 + s * 150, 96, tx, 44);
    ctx.quadraticCurveTo(320 + s * 168, 128, bx + 40, 196);
    ctx.quadraticCurveTo(bx, 226, bx - 34, 208);
    ctx.closePath();
    ctx.lineWidth = 10; ctx.strokeStyle = OUTLINE; ctx.lineJoin = 'round'; ctx.stroke();
  }

  // Feet: long flat ovals at the base, attached under the belly
  ellipse(ctx, 238, FEET_Y - 16, 66, 26, Y, 9, -0.08);
  ellipse(ctx, 402, FEET_Y - 16, 66, 26, Y, 9, 0.08);

  // Body + head: one chubby pear, wide cheeks, low head merge
  const body = () => {
    ctx.moveTo(320, 168);
    ctx.bezierCurveTo(424, 168, 486, 252, 482, 356);
    ctx.bezierCurveTo(480, 470, 428, 584, 320, 588);
    ctx.bezierCurveTo(212, 584, 160, 470, 158, 356);
    ctx.bezierCurveTo(154, 252, 216, 168, 320, 168);
    ctx.closePath();
  };
  path(ctx, body, Y, 11);
  shade(ctx, body, YD);

  // Back stripes peeking at the sides
  for (const s of [-1, 1]) {
    path(ctx, () => {
      ctx.moveTo(320 + s * 158, 330);
      ctx.quadraticCurveTo(320 + s * 132, 352, 320 + s * 156, 378);
      ctx.quadraticCurveTo(320 + s * 128, 356, 320 + s * 128, 338);
      ctx.closePath();
    }, '#8a5a2b', 0);
  }

  // Arms: short, resting on belly sides
  limb(ctx, [[196, 402], [176, 466], [204, 508]], 40, Y);
  limb(ctx, [[444, 402], [464, 466], [436, 508]], 40, Y);

  // Face
  eye(ctx, 252, 308, 27, 34);
  eye(ctx, 388, 308, 27, 34);
  ellipse(ctx, 320, 344, 9, 6, '#26202b', 0); // nose
  ctx.beginPath();
  ctx.moveTo(288, 366);
  ctx.quadraticCurveTo(304, 382, 320, 368);
  ctx.quadraticCurveTo(336, 382, 352, 366);
  ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round'; ctx.stroke();
  // Red cheek pouches
  ellipse(ctx, 196, 376, 44, 42, '#e83a30', 8);
  ellipse(ctx, 444, 376, 44, 42, '#e83a30', 8);
  ellipse(ctx, 182, 362, 14, 10, 'rgba(255,255,255,0.55)', 0, -0.5);
  ellipse(ctx, 430, 362, 14, 10, 'rgba(255,255,255,0.55)', 0, -0.5);
}

// ── Cinnamoroll ────────────────────────────────────────────────────────────
function drawCinnamoroll(ctx: Ctx) {
  const W = '#ffffff';
  const WD = '#dbe7f5';

  // Curl tail peeking right
  ctx.beginPath();
  ctx.arc(478, 520, 34, Math.PI * 0.9, Math.PI * 2.6);
  ctx.lineWidth = 30; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath();
  ctx.arc(478, 520, 34, Math.PI * 0.9, Math.PI * 2.6);
  ctx.lineWidth = 16; ctx.strokeStyle = W; ctx.stroke();

  // Long droopy ears down both sides of the head
  for (const s of [-1, 1]) {
    const ear = () => {
      ctx.moveTo(320 + s * 120, 196);
      ctx.bezierCurveTo(320 + s * 232, 210, 320 + s * 252, 330, 320 + s * 228, 452);
      ctx.bezierCurveTo(320 + s * 214, 516, 320 + s * 150, 522, 320 + s * 132, 462);
      ctx.bezierCurveTo(320 + s * 112, 392, 320 + s * 108, 272, 320 + s * 120, 196);
      ctx.closePath();
    };
    path(ctx, ear, W, 10);
    shade(ctx, ear, WD, 30, 34);
  }

  // Feet
  ellipse(ctx, 262, FEET_Y - 14, 48, 22, W, 9);
  ellipse(ctx, 378, FEET_Y - 14, 48, 22, W, 9);

  // Small round body
  const body = () => {
    ctx.moveTo(320, 400);
    ctx.bezierCurveTo(408, 400, 452, 466, 446, 526);
    ctx.bezierCurveTo(440, 578, 388, 598, 320, 598);
    ctx.bezierCurveTo(252, 598, 200, 578, 194, 526);
    ctx.bezierCurveTo(188, 466, 232, 400, 320, 400);
    ctx.closePath();
  };
  path(ctx, body, W, 10);
  shade(ctx, body, WD);

  // Arms
  limb(ctx, [[224, 462], [196, 512], [222, 540]], 36, W);
  limb(ctx, [[416, 462], [444, 512], [418, 540]], 36, W);

  // Big wide head
  const head = () => {
    ctx.moveTo(320, 142);
    ctx.bezierCurveTo(448, 142, 520, 222, 514, 322);
    ctx.bezierCurveTo(508, 414, 430, 466, 320, 466);
    ctx.bezierCurveTo(210, 466, 132, 414, 126, 322);
    ctx.bezierCurveTo(120, 222, 192, 142, 320, 142);
    ctx.closePath();
  };
  path(ctx, head, W, 11);
  shade(ctx, head, WD);

  // Face: oval blue eyes, pink cheeks, w mouth
  ellipse(ctx, 238, 318, 17, 26, '#3aa7e8', 0);
  ellipse(ctx, 402, 318, 17, 26, '#3aa7e8', 0);
  ellipse(ctx, 232, 308, 6, 9, '#ffffff', 0);
  ellipse(ctx, 396, 308, 6, 9, '#ffffff', 0);
  ellipse(ctx, 196, 366, 30, 17, 'rgba(249,168,212,0.85)', 0);
  ellipse(ctx, 444, 366, 30, 17, 'rgba(249,168,212,0.85)', 0);
  ctx.beginPath();
  ctx.moveTo(292, 356);
  ctx.quadraticCurveTo(306, 372, 320, 358);
  ctx.quadraticCurveTo(334, 372, 348, 356);
  ctx.lineWidth = 7; ctx.strokeStyle = '#5b8fc9'; ctx.lineCap = 'round'; ctx.stroke();
}

// ── Spider-Man ─────────────────────────────────────────────────────────────
function drawSpiderman(ctx: Ctx) {
  const R = '#d92632';
  const RD = '#a31621';
  const B = '#2456b8';
  const BD = '#173a7d';

  const webLines = (build: () => void, cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.beginPath(); build(); ctx.clip();
    ctx.strokeStyle = 'rgba(38,32,43,0.55)';
    ctx.lineWidth = 4;
    for (const rr of [0.32, 0.55, 0.78, 1.0]) {
      ctx.beginPath(); ctx.ellipse(cx, cy, r * rr, r * rr * 1.12, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r * 1.1, cy + Math.sin(a) * r * 1.24);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Legs: athletic crouch — blue thighs, red boots planted wide
  limb(ctx, [[272, 448], [196, 512], [188, 574]], 62, B);
  limb(ctx, [[368, 448], [452, 500], [470, 566]], 62, B);
  ellipse(ctx, 182, FEET_Y - 18, 58, 26, R, 9, -0.06);
  ellipse(ctx, 478, FEET_Y - 18, 58, 26, R, 9, 0.06);
  // boot cuffs
  limb(ctx, [[190, 548], [188, 578]], 58, R);
  limb(ctx, [[466, 540], [472, 572]], 58, R);

  // Torso: V-taper, red chest / blue sides
  const torso = () => {
    ctx.moveTo(238, 268);
    ctx.bezierCurveTo(238, 372, 262, 446, 292, 486);
    ctx.lineTo(348, 486);
    ctx.bezierCurveTo(378, 446, 402, 372, 402, 268);
    ctx.bezierCurveTo(360, 238, 280, 238, 238, 268);
    ctx.closePath();
  };
  path(ctx, torso, R, 11);
  ctx.save();
  ctx.beginPath(); torso(); ctx.clip();
  path(ctx, () => { ctx.moveTo(238, 300); ctx.lineTo(282, 486); ctx.lineTo(238, 486); ctx.closePath(); }, B, 0);
  path(ctx, () => { ctx.moveTo(402, 300); ctx.lineTo(358, 486); ctx.lineTo(402, 486); ctx.closePath(); }, B, 0);
  ctx.restore();
  shade(ctx, torso, RD);
  webLines(torso, 320, 330, 120);
  // Spider emblem
  ellipse(ctx, 320, 344, 13, 22, '#26202b', 0);
  ellipse(ctx, 320, 316, 9, 11, '#26202b', 0);
  for (const s of [-1, 1]) {
    limb(ctx, [[320, 330], [320 + s * 40, 306], [320 + s * 58, 322]], 7, '#26202b');
    limb(ctx, [[320, 348], [320 + s * 44, 344], [320 + s * 62, 362]], 7, '#26202b');
    limb(ctx, [[320, 362], [320 + s * 36, 382], [320 + s * 50, 402]], 7, '#26202b');
  }

  // Arms: guard pose, red sleeves + gloves
  limb(ctx, [[248, 292], [176, 356], [196, 442]], 54, R);
  limb(ctx, [[392, 292], [472, 340], [446, 430]], 54, R);
  ellipse(ctx, 200, 458, 34, 38, R, 9);
  ellipse(ctx, 442, 446, 34, 38, R, 9);
  // web-shooter bands
  limb(ctx, [[192, 424], [198, 448]], 50, '#c0c8d4');
  limb(ctx, [[450, 412], [444, 436]], 50, '#c0c8d4');

  // Head: narrow oval mask, big white eyes with black rims
  const head = () => {
    ctx.moveTo(320, 84);
    ctx.bezierCurveTo(396, 84, 434, 146, 428, 216);
    ctx.bezierCurveTo(422, 282, 378, 318, 320, 318);
    ctx.bezierCurveTo(262, 318, 218, 282, 212, 216);
    ctx.bezierCurveTo(206, 146, 244, 84, 320, 84);
    ctx.closePath();
  };
  path(ctx, head, R, 11);
  shade(ctx, head, RD);
  webLines(head, 320, 196, 118);
  for (const s of [-1, 1]) {
    path(ctx, () => {
      ctx.moveTo(320 + s * 18, 176);
      ctx.quadraticCurveTo(320 + s * 84, 158, 320 + s * 88, 204);
      ctx.quadraticCurveTo(320 + s * 70, 248, 320 + s * 30, 240);
      ctx.quadraticCurveTo(320 + s * 12, 214, 320 + s * 18, 176);
      ctx.closePath();
    }, '#ffffff', 10);
  }
  void BD;
}

// ── Avocado ────────────────────────────────────────────────────────────────
function drawAvocado(ctx: Ctx) {
  const SKIN = '#2e7d32';
  const SKIND = '#1d5524';
  const FLESH = '#cfe89a';
  const FLESHD = '#a8cf6e';

  // Leaf sprout
  limb(ctx, [[320, 128], [320, 92]], 20, '#7a4a21');
  for (const s of [-1, 1]) {
    path(ctx, () => {
      ctx.moveTo(320, 96);
      ctx.bezierCurveTo(320 + s * 66, 44, 320 + s * 118, 52, 320 + s * 122, 62);
      ctx.bezierCurveTo(320 + s * 96, 112, 320 + s * 40, 122, 320, 96);
      ctx.closePath();
    }, '#66bb4a', 9);
    ctx.beginPath();
    ctx.moveTo(320, 96);
    ctx.quadraticCurveTo(320 + s * 62, 76, 320 + s * 112, 64);
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(29,85,36,0.6)'; ctx.stroke();
  }

  // Feet
  ellipse(ctx, 256, FEET_Y - 14, 50, 22, SKIN, 9);
  ellipse(ctx, 384, FEET_Y - 14, 50, 22, SKIN, 9);

  // Pear body: dark skin shell
  const body = () => {
    ctx.moveTo(320, 118);
    ctx.bezierCurveTo(404, 118, 448, 216, 466, 330);
    ctx.bezierCurveTo(486, 462, 438, 592, 320, 596);
    ctx.bezierCurveTo(202, 592, 154, 462, 174, 330);
    ctx.bezierCurveTo(192, 216, 236, 118, 320, 118);
    ctx.closePath();
  };
  path(ctx, body, SKIN, 11);
  // bumpy skin speckle
  ctx.save();
  ctx.beginPath(); body(); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 130; i++) {
    const x = 160 + rnd() * 320;
    const y = 130 + rnd() * 450;
    ctx.beginPath(); ctx.ellipse(x, y, 7 + rnd() * 9, 5 + rnd() * 7, rnd(), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  shade(ctx, body, SKIND);

  // Flesh front, same pear silhouette inset
  const flesh = () => {
    ctx.moveTo(320, 162);
    ctx.bezierCurveTo(384, 162, 418, 244, 432, 340);
    ctx.bezierCurveTo(448, 452, 408, 556, 320, 560);
    ctx.bezierCurveTo(232, 556, 192, 452, 208, 340);
    ctx.bezierCurveTo(222, 244, 256, 162, 320, 162);
    ctx.closePath();
  };
  path(ctx, flesh, FLESH, 8, 'rgba(38,32,43,0.35)');
  shade(ctx, flesh, FLESHD, 36, 32);
  // pale inner glow around pit
  ellipse(ctx, 320, 452, 96, 104, 'rgba(244,250,214,0.75)', 0);

  // Arms
  limb(ctx, [[196, 392], [158, 462], [186, 506]], 38, SKIN);
  limb(ctx, [[444, 392], [482, 462], [454, 506]], 38, SKIN);

  // Pit in the belly
  ellipse(ctx, 320, 466, 62, 72, '#8a4b23', 10);
  ellipse(ctx, 296, 434, 20, 28, 'rgba(255,220,180,0.65)', 0, -0.4);
  shade(ctx, () => ctx.ellipse(320, 466, 62, 72, 0, 0, Math.PI * 2), '#5e3013', 26, 24);

  // Face on the flesh, above the pit
  eye(ctx, 272, 300, 17, 23);
  eye(ctx, 368, 300, 17, 23);
  ctx.beginPath();
  ctx.arc(320, 330, 20, Math.PI * 0.15, Math.PI * 0.85);
  ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round'; ctx.stroke();
  ellipse(ctx, 238, 338, 24, 14, 'rgba(249,168,212,0.8)', 0);
  ellipse(ctx, 402, 338, 24, 14, 'rgba(249,168,212,0.8)', 0);
}

// ── 青鬼 (218FS) ───────────────────────────────────────────────────────────
function drawAooni(ctx: Ctx) {
  const HOOD = '#5b21b6'; const HOODD = '#3b1478'; const SKIN = '#f3c6b8';
  // body: dark teal-purple robe
  const body = () => {
    ctx.moveTo(320, 430);
    ctx.bezierCurveTo(430, 430, 478, 510, 470, 596);
    ctx.lineTo(170, 596);
    ctx.bezierCurveTo(162, 510, 210, 430, 320, 430);
    ctx.closePath();
  };
  path(ctx, body, '#134e4a', 11); shade(ctx, body, '#0a2e2b');
  limb(ctx, [[214, 478], [150, 540], [176, 584]], 42, HOOD);
  limb(ctx, [[426, 478], [492, 528], [462, 578]], 42, HOOD);
  // milk egg in right hand
  ellipse(ctx, 470, 556, 40, 48, '#f7d038', 9);
  ellipse(ctx, 456, 540, 9, 12, '#22c55e', 0); ellipse(ctx, 484, 540, 9, 12, '#22c55e', 0);
  // huge hood head
  const hood = () => {
    ctx.moveTo(320, 58);
    ctx.bezierCurveTo(452, 58, 522, 168, 514, 300);
    ctx.bezierCurveTo(508, 428, 432, 500, 320, 500);
    ctx.bezierCurveTo(208, 500, 132, 428, 126, 300);
    ctx.bezierCurveTo(118, 168, 188, 58, 320, 58);
    ctx.closePath();
  };
  path(ctx, hood, HOOD, 12); shade(ctx, hood, HOODD);
  const face = () => {
    ctx.moveTo(320, 104);
    ctx.bezierCurveTo(428, 104, 478, 196, 472, 302);
    ctx.bezierCurveTo(466, 404, 406, 462, 320, 462);
    ctx.bezierCurveTo(234, 462, 174, 404, 168, 302);
    ctx.bezierCurveTo(162, 196, 212, 104, 320, 104);
    ctx.closePath();
  };
  path(ctx, face, SKIN, 8, 'rgba(38,32,43,0.4)');
  // squinting evil-laugh eyes
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(320 + s * 96, 238);
    ctx.quadraticCurveTo(320 + s * 58, 216, 320 + s * 22, 240);
    ctx.lineWidth = 11; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round'; ctx.stroke();
  }
  ellipse(ctx, 320, 282, 13, 20, '#e8a58f', 0);
  // huge grin with teeth
  path(ctx, () => {
    ctx.moveTo(212, 330);
    ctx.quadraticCurveTo(320, 372, 428, 330);
    ctx.quadraticCurveTo(416, 438, 320, 444);
    ctx.quadraticCurveTo(224, 438, 212, 330);
    ctx.closePath();
  }, '#3d0a14', 9);
  path(ctx, () => { ctx.rect(238, 342, 164, 34); }, '#ffffff', 0);
  ctx.strokeStyle = 'rgba(38,32,43,0.5)'; ctx.lineWidth = 4;
  for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(238 + i * 27, 342); ctx.lineTo(238 + i * 27, 376); ctx.stroke(); }
  ellipse(ctx, 320, 424, 52, 16, '#e2547a', 0);
}

// ── 大鋼門 (218FS) ─────────────────────────────────────────────────────────
function drawSteelgate(ctx: Ctx) {
  const RED = '#b91c1c'; const REDD = '#7f1d1d';
  // stick legs + shoes
  limb(ctx, [[262, 520], [252, 586]], 17, '#26202b');
  limb(ctx, [[380, 520], [392, 586]], 17, '#26202b');
  ellipse(ctx, 248, FEET_Y - 8, 34, 15, '#f59e0b', 8);
  ellipse(ctx, 398, FEET_Y - 8, 34, 15, '#f59e0b', 8);
  // boxy red armor body (steel gate)
  const armor = () => {
    const r = 46;
    ctx.moveTo(196 + r, 300); ctx.lineTo(444 - r, 300); ctx.quadraticCurveTo(444, 300, 444, 300 + r);
    ctx.lineTo(444, 500 - r); ctx.quadraticCurveTo(444, 500, 444 - r, 500);
    ctx.lineTo(196 + r, 500); ctx.quadraticCurveTo(196, 500, 196, 500 - r);
    ctx.lineTo(196, 300 + r); ctx.quadraticCurveTo(196, 300, 196 + r, 300);
    ctx.closePath();
  };
  path(ctx, armor, RED, 12); shade(ctx, armor, REDD);
  // armor panel lines + gold trim
  ctx.strokeStyle = 'rgba(38,32,43,0.65)'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(216, 392); ctx.lineTo(424, 392); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(320, 392); ctx.lineTo(320, 492); ctx.stroke();
  for (const s of [-1, 1]) {
    path(ctx, () => { ctx.rect(320 + s * 88 - 26, 412, 52, 16); }, '#f59e0b', 5);
    path(ctx, () => { ctx.rect(320 + s * 88 - 26, 442, 52, 16); }, '#f59e0b', 5);
  }
  // cyan arc core
  ellipse(ctx, 320, 348, 44, 44, '#164e63', 9);
  ellipse(ctx, 320, 348, 30, 30, '#a5f3fc', 0);
  ellipse(ctx, 320, 348, 17, 17, '#22d3ee', 0);
  // stick arms with claw hands
  limb(ctx, [[202, 380], [126, 436]], 16, '#26202b');
  limb(ctx, [[438, 380], [514, 424]], 16, '#26202b');
  for (const [hx, hy, s] of [[118, 442, -1], [522, 430, 1]] as const) {
    for (const a of [-0.7, 0, 0.7]) limb(ctx, [[hx, hy], [hx + s * Math.cos(a) * 34, hy + Math.sin(a) * 34]], 11, '#26202b');
  }
  // wide grinning face squashed on top of armor
  const face = () => {
    ctx.moveTo(320, 150);
    ctx.bezierCurveTo(448, 150, 512, 214, 500, 282);
    ctx.bezierCurveTo(488, 344, 414, 372, 320, 372);
    ctx.bezierCurveTo(226, 372, 152, 344, 140, 282);
    ctx.bezierCurveTo(128, 214, 192, 150, 320, 150);
    ctx.closePath();
  };
  path(ctx, face, '#f3c6b8', 11);
  // closed happy eyes + round glasses
  for (const s of [-1, 1]) {
    ellipse(ctx, 320 + s * 78, 248, 62, 52, 'rgba(255,255,255,0.16)', 7, 0);
    ctx.beginPath();
    ctx.moveTo(320 + s * 112, 248);
    ctx.quadraticCurveTo(320 + s * 78, 268, 320 + s * 44, 248);
    ctx.lineWidth = 9; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(258, 240); ctx.lineTo(382, 240);
  ctx.lineWidth = 7; ctx.strokeStyle = OUTLINE; ctx.stroke();
  // toothy grin
  path(ctx, () => {
    ctx.moveTo(252, 308); ctx.quadraticCurveTo(320, 336, 388, 308);
    ctx.quadraticCurveTo(378, 352, 320, 356); ctx.quadraticCurveTo(262, 352, 252, 308);
    ctx.closePath();
  }, '#ffffff', 8);
  // sprout on head
  limb(ctx, [[320, 152], [320, 108]], 13, '#26202b');
  for (const s of [-1, 1]) {
    path(ctx, () => {
      ctx.moveTo(320, 110);
      ctx.bezierCurveTo(320 + s * 44, 66, 320 + s * 88, 66, 320 + s * 92, 74);
      ctx.bezierCurveTo(320 + s * 70, 116, 320 + s * 28, 124, 320, 110);
      ctx.closePath();
    }, '#4ade80', 8);
  }
}

// ── 冬瓜哥哥 (218FS) ───────────────────────────────────────────────────────
function drawDonggua(ctx: Ctx) {
  const PINK = '#ec4899'; const PINKD = '#be185d'; const YEL = '#facc15';
  // caterpillar segmented body curling right
  const segs: [number, number, number][] = [[252, 548, 62], [340, 562, 58], [424, 540, 54], [452, 478, 50]];
  for (const [x, y, r] of segs) {
    ellipse(ctx, x, y, r, r * 0.92, PINK, 10);
    ellipse(ctx, x + 6, y + 12, r * 0.52, r * 0.44, '#fde8d7', 0);
  }
  // yellow feet + hands
  for (const [x, y] of [[228, 596], [330, 600], [428, 584], [486, 512], [398, 452], [292, 470]] as const) {
    ellipse(ctx, x, y, 26, 18, YEL, 8, 0.4);
  }
  // tail ball
  limb(ctx, [[206, 536], [150, 512]], 14, '#e7e5e4');
  ellipse(ctx, 132, 502, 34, 34, YEL, 9);
  // giant pink ring head
  ellipse(ctx, 320, 268, 196, 196, PINK, 12);
  shade(ctx, () => ctx.ellipse(320, 268, 196, 196, 0, 0, Math.PI * 2), PINKD, 60, 52);
  ellipse(ctx, 320, 268, 138, 138, '#f3c6b8', 10);
  // antennae with yellow balls
  limb(ctx, [[176, 168], [104, 128]], 13, '#e7e5e4');
  limb(ctx, [[464, 168], [540, 118]], 13, '#e7e5e4');
  ellipse(ctx, 88, 118, 42, 42, YEL, 10);
  ellipse(ctx, 556, 106, 46, 46, YEL, 10);
  // red cheek discs on ring
  ellipse(ctx, 178, 356, 40, 40, '#ef4444', 8);
  ellipse(ctx, 470, 330, 36, 36, '#ef4444', 8);
  // face: black glasses, side glance, tongue-out smirk
  for (const s of [-1, 1]) {
    path(ctx, () => { ctx.rect(320 + s * 74 - 52, 222, 104, 76); }, 'rgba(255,255,255,0.14)', 10);
    ellipse(ctx, 320 + s * 74 + 20, 262, 11, 15, '#1d1a24', 0);
  }
  ctx.beginPath(); ctx.moveTo(272, 248); ctx.lineTo(368, 248);
  ctx.lineWidth = 9; ctx.strokeStyle = OUTLINE; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(286, 344); ctx.quadraticCurveTo(330, 362, 368, 340);
  ctx.lineWidth = 9; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round'; ctx.stroke();
  ellipse(ctx, 352, 362, 22, 14, '#f472b6', 6, 0.3);
}

// ── 溪魚許 (218FS) ─────────────────────────────────────────────────────────
function drawXiyuxu(ctx: Ctx) {
  const HAIR = '#155e75'; const HAIRD = '#0c3a4a';
  // long skirt
  const skirt = () => {
    ctx.moveTo(252, 452); ctx.lineTo(392, 452);
    ctx.bezierCurveTo(470, 520, 520, 566, 548, 600);
    ctx.lineTo(104, 600);
    ctx.bezierCurveTo(140, 556, 196, 504, 252, 452);
    ctx.closePath();
  };
  path(ctx, skirt, '#3b2438', 11); shade(ctx, skirt, '#241423');
  ctx.strokeStyle = 'rgba(236,72,153,0.35)'; ctx.lineWidth = 6;
  for (const dx of [-120, -60, 0, 60, 120]) {
    ctx.beginPath(); ctx.moveTo(322 + dx * 0.4, 466); ctx.lineTo(322 + dx, 596); ctx.stroke();
  }
  // arms spread wide with tattoo swirls
  limb(ctx, [[272, 330], [150, 306], [64, 322]], 46, '#f3c6b8');
  limb(ctx, [[372, 330], [492, 300], [578, 282]], 46, '#f3c6b8');
  ctx.strokeStyle = 'rgba(21,94,117,0.75)'; ctx.lineWidth = 7;
  for (const [x, y] of [[150, 308], [196, 318], [486, 302]] as const) {
    ctx.beginPath(); ctx.arc(x, y, 20, 0.4, 5.2); ctx.stroke();
  }
  // black crop top with tan cross lacing
  const top = () => {
    ctx.moveTo(258, 300); ctx.lineTo(388, 300);
    ctx.bezierCurveTo(398, 368, 392, 420, 384, 458);
    ctx.lineTo(262, 458);
    ctx.bezierCurveTo(252, 420, 248, 364, 258, 300);
    ctx.closePath();
  };
  path(ctx, top, '#1f1a24', 11);
  limb(ctx, [[288, 338], [360, 402]], 15, '#d9a05b');
  limb(ctx, [[360, 338], [288, 402]], 15, '#d9a05b');
  path(ctx, () => { ctx.rect(252, 440, 142, 26); }, '#4a2c1a', 7);
  ellipse(ctx, 322, 453, 17, 13, '#f59e0b', 6);
  // face
  ellipse(ctx, 322, 216, 88, 98, '#f3c6b8', 10);
  eye(ctx, 288, 222, 14, 19); eye(ctx, 358, 222, 14, 19);
  ctx.beginPath(); ctx.arc(322, 252, 26, Math.PI * 0.12, Math.PI * 0.88);
  ctx.lineWidth = 8; ctx.strokeStyle = OUTLINE; ctx.lineCap = 'round'; ctx.stroke();
  path(ctx, () => { ctx.rect(300, 262, 46, 15); }, '#ffffff', 0);
  ellipse(ctx, 258, 258, 20, 12, 'rgba(249,168,212,0.85)', 0);
  ellipse(ctx, 388, 258, 20, 12, 'rgba(249,168,212,0.85)', 0);
  // teal hair cap + long braid down the right side
  const hair = () => {
    ctx.moveTo(322, 96);
    ctx.bezierCurveTo(424, 96, 456, 170, 438, 248);
    ctx.bezierCurveTo(428, 196, 398, 156, 352, 146);
    ctx.bezierCurveTo(300, 134, 252, 158, 232, 214);
    ctx.bezierCurveTo(214, 158, 244, 96, 322, 96);
    ctx.closePath();
  };
  path(ctx, hair, HAIR, 11); shade(ctx, hair, HAIRD);
  for (let i = 0; i < 6; i++) {
    const bx = 428 + Math.sin(i * 1.9) * 22;
    const by = 268 + i * 52;
    ellipse(ctx, bx, by, 34 - i * 2, 30 - i * 2, i % 2 ? HAIRD : HAIR, 8, 0.5);
  }
  ellipse(ctx, 436, 592, 15, 20, '#d9a05b', 7);
  // side lock left
  limb(ctx, [[240, 190], [228, 300], [244, 392]], 34, HAIR);
}


const DRAWERS: Record<CharacterModelArchetype, (ctx: Ctx) => void> = {
  pikachu: drawPikachu,
  cinnamoroll: drawCinnamoroll,
  spiderman: drawSpiderman,
  avocado: drawAvocado,
  aooni: drawAooni,
  steelgate: drawSteelgate,
  donggua: drawDonggua,
  xiyuxu: drawXiyuxu,
};

const canvasCache = new Map<CharacterModelArchetype, HTMLCanvasElement>();
const edgeCanvasCache = new Map<CharacterModelArchetype, HTMLCanvasElement>();
const textureCache = new Map<CharacterModelArchetype, THREE.CanvasTexture>();
const edgeTextureCache = new Map<CharacterModelArchetype, THREE.CanvasTexture>();
const urlCache = new Map<CharacterModelArchetype, string>();
const imageStarted = new Set<CharacterModelArchetype>();

/**
 * User-supplied character artwork (background-removed, height-normalized in
 * public/assets/characters/). Avocado keeps the procedural illustration.
 * Custom characters later = drop in another PNG + one entry here.
 */
const IMAGE_ART: Partial<Record<CharacterModelArchetype, { file: string; targetH: number }>> = {
  pikachu: { file: 'pikachu.png', targetH: 580 },
  cinnamoroll: { file: 'cinnamoroll.png', targetH: 460 },
  spiderman: { file: 'spiderman.png', targetH: 560 },
  aooni: { file: 'aooni.png', targetH: 560 },
  steelgate: { file: 'steelgate.png', targetH: 520 },
  donggua: { file: 'donggua.png', targetH: 580 },
  xiyuxu: { file: 'xiyuxu.png', targetH: 580 },
};

/** Canvas is wider for Cinnamoroll (long ears) so height stays comparable. */
const CANVAS_W: Record<CharacterModelArchetype, number> = {
  pikachu: PAPER_CANVAS_SIZE,
  cinnamoroll: 1024,
  spiderman: PAPER_CANVAS_SIZE,
  avocado: PAPER_CANVAS_SIZE,
  aooni: PAPER_CANVAS_SIZE,
  steelgate: PAPER_CANVAS_SIZE,
  donggua: PAPER_CANVAS_SIZE,
  xiyuxu: 768,
};

export function getPaperAspect(arch: CharacterModelArchetype): number {
  return CANVAS_W[arch] / PAPER_CANVAS_SIZE;
}

function artUrl(arch: CharacterModelArchetype): string {
  return `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/characters/${IMAGE_ART[arch]!.file}`;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawProcedural(arch: CharacterModelArchetype, c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.translate((c.width - PAPER_CANVAS_SIZE) / 2, 0);
  DRAWERS[arch](ctx);
  ctx.restore();
}

/** Redraw the acrylic edge silhouette from the current paper canvas alpha. */
function redrawEdge(arch: CharacterModelArchetype) {
  const src = getPaperCanvas(arch);
  let c = edgeCanvasCache.get(arch);
  if (!c) {
    c = makeCanvas(src.width, src.height);
    edgeCanvasCache.set(arch, c);
  }
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-over';
  const R = 7;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.drawImage(src, Math.cos(a) * R, Math.sin(a) * R);
  }
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  const t = edgeTextureCache.get(arch);
  if (t) t.needsUpdate = true;
}

function loadImageArt(arch: CharacterModelArchetype) {
  if (!IMAGE_ART[arch] || imageStarted.has(arch)) return;
  imageStarted.add(arch);
  const img = new Image();
  img.decoding = 'async';
  (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
  img.onload = () => {
    const c = getPaperCanvas(arch);
    const ctx = c.getContext('2d')!;
    const targetH = IMAGE_ART[arch]!.targetH;
    const scale = Math.min(targetH / img.height, (c.width - 24) / img.width);
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(img, (c.width - w) / 2, FEET_Y - h, w, h);
    const t = textureCache.get(arch);
    if (t) t.needsUpdate = true;
    redrawEdge(arch);
  };
  img.src = artUrl(arch);
}

/** Warm the supplied-art PNGs during idle time so encyclopedia/select
 *  portraits are already decoded when opened (not on first paint). */
export function preloadPaperArt(archs: CharacterModelArchetype[]): void {
  for (const arch of archs) if (IMAGE_ART[arch]) loadImageArt(arch);
}

export function getPaperCanvas(arch: CharacterModelArchetype): HTMLCanvasElement {
  let c = canvasCache.get(arch);
  if (c) return c;
  c = makeCanvas(CANVAS_W[arch], PAPER_CANVAS_SIZE);
  canvasCache.set(arch, c);
  // Supplied/original art only: never flash the crude procedural face while
  // the PNG is in flight (li: 青鬼模型要用原圖). Avocado has no PNG and
  // keeps its procedural illustration.
  if (IMAGE_ART[arch]) loadImageArt(arch);
  else drawProcedural(arch, c);
  return c;
}

/** Shared texture per archetype — every rig of that character reuses it. */
export function getPaperTexture(arch: CharacterModelArchetype): THREE.CanvasTexture {
  let t = textureCache.get(arch);
  if (t) return t;
  t = new THREE.CanvasTexture(getPaperCanvas(arch));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  textureCache.set(arch, t);
  return t;
}

/**
 * Acrylic-standee edge texture: the artwork alpha silhouette dilated by a
 * few px and filled flat white. Stacked between the front/back planes it
 * reads as the clear acrylic border + extruded edge when the fighter turns.
 */
export function getPaperEdgeTexture(arch: CharacterModelArchetype): THREE.CanvasTexture {
  let t = edgeTextureCache.get(arch);
  if (t) return t;
  redrawEdge(arch);
  t = new THREE.CanvasTexture(edgeCanvasCache.get(arch)!);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  edgeTextureCache.set(arch, t);
  return t;
}

/** Portrait URL: supplied PNG directly, procedural data URL for avocado. */
export function getPaperPortraitUrl(arch: CharacterModelArchetype): string {
  if (IMAGE_ART[arch]) return artUrl(arch);
  let u = urlCache.get(arch);
  if (u) return u;
  u = getPaperCanvas(arch).toDataURL('image/png');
  urlCache.set(arch, u);
  return u;
}
