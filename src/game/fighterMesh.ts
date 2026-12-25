import * as THREE from 'three';
import { getCharacter } from '../characters/registry';
import { CharacterDef, FighterSnapshot, PLAYER_COLORS } from '../core/types';
import { ProceduralTextureSet } from './materials';
import { getPaperAspect, getPaperEdgeTexture, getPaperTexture } from './paperArt';

/**
 * 2.5D paper fighters (batch 24).
 *
 * The procedural 3D rigs read as misaligned parts on a real phone, so each
 * fighter is now a high-fidelity Canvas illustration (see paperArt.ts) on a
 * billboard plane inside the 3D stage. Animation is 2D deformation:
 * squash/stretch, lean, bob, attack lunge, hit flash — driven by the same
 * snapshot states, with zero simulation changes.
 *
 * The FighterRig interface is preserved (dummy joint groups included) so the
 * renderer / portrait code keep working unchanged.
 */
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
  earL?: THREE.Group;
  earR?: THREE.Group;
  tail?: THREE.Group;
  leaf?: THREE.Group;
  cheekGlows?: THREE.Mesh[];
  pitCore?: THREE.Mesh;
  slashArc: THREE.Mesh;
  auraShell?: THREE.Mesh;
  contactShadow: THREE.Mesh;
  slotRing: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  buffRing: THREE.Mesh;
  /** Paper sprite material(s) — tinted white on hit flash. */
  flashMaterials: THREE.MeshBasicMaterial[];
  disposables: { dispose: () => void }[];
  earVelL: number;
  earVelR: number;
  tailSwing: number;
  smoothYaw: number | null;
  prevVy: number;
  landSquash: number;
  // 2.5D paper state (visual only)
  paper: THREE.Group;
  paperMat: THREE.MeshBasicMaterial;
  edgeMat: THREE.MeshBasicMaterial;
  flip: number; // smoothed facing flip -1..1
  prevGrounded: boolean;
}

/** World height of the paper plane; feet sit at the rig origin. */
const PAPER_H = 2.35;
/** Acrylic standee thickness (world units) and stacked edge layers. */
const PAPER_DEPTH = 0.16;
const EDGE_LAYERS = 7;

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

  // Acrylic standee: front + back illustration planes with stacked white
  // silhouette layers between them, so turning shows a real extruded edge
  // and the dilated silhouette peeks out as the clear acrylic border.
  // Feet anchored at y=0. One shared geometry; 9 planes per fighter.
  const paperGeo = new THREE.PlaneGeometry(PAPER_H * getPaperAspect(def.rig.modelArchetype), PAPER_H);
  paperGeo.translate(0, PAPER_H / 2, 0);
  const paperMat = new THREE.MeshBasicMaterial({
    map: getPaperTexture(def.rig.modelArchetype),
    transparent: true,
    alphaTest: 0.04,
    depthWrite: true,
  });
  const edgeMat = new THREE.MeshBasicMaterial({
    map: getPaperEdgeTexture(def.rig.modelArchetype),
    transparent: true,
    alphaTest: 0.04,
    color: '#dff1ff',
    depthWrite: true,
  });
  const paper = new THREE.Group();
  for (let i = 0; i < EDGE_LAYERS; i++) {
    const layer = new THREE.Mesh(paperGeo, edgeMat);
    layer.position.z = -PAPER_DEPTH / 2 + (PAPER_DEPTH * i) / (EDGE_LAYERS - 1);
    layer.renderOrder = 2;
    paper.add(layer);
  }
  const front = new THREE.Mesh(paperGeo, paperMat);
  front.position.z = PAPER_DEPTH / 2 + 0.001;
  front.renderOrder = 3;
  paper.add(front);
  const back = new THREE.Mesh(paperGeo, paperMat);
  back.position.z = -PAPER_DEPTH / 2 - 0.001;
  back.rotation.y = Math.PI;
  back.renderOrder = 3;
  paper.add(back);
  bodyTilt.add(paper);
  disposables.push(paperGeo, paperMat, edgeMat);

  // Soft aura ring behind sprite for skill charge glow
  const auraGeo = new THREE.BufferGeometry(); // no generic aura ring
  const auraMat = new THREE.MeshBasicMaterial({
    color: def.palette.emissive,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auraShell = new THREE.Mesh(auraGeo, auraMat);
  auraShell.position.set(0, 1.05, -0.06);
  bodyTilt.add(auraShell);
  disposables.push(auraGeo, auraMat);

  // Dynamic attack slash arc ribbon
  const slashGeo = new THREE.BufferGeometry(); // no generic sector slash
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

  // Ground contact shadow + slot ring (unchanged from 3D rig)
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
  const ringGeo = new THREE.CircleGeometry(0.95, 28); // cancel-window foot glow (hidden unless chainable)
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

  // Energy shield bubble (flat circle reads better behind paper)
  const shieldGeo = new THREE.CircleGeometry(1.18, 32);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: slotColor,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.set(0, 0.98, -0.05);
  shieldMesh.visible = false;
  root.add(shieldMesh);
  disposables.push(shieldGeo, shieldMat);

  // Item buff ring
  const buffGeo = new THREE.BufferGeometry(); // no generic buff ring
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
    archetype: def.rig.modelArchetype,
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
    slashArc,
    auraShell,
    contactShadow,
    slotRing,
    shieldMesh,
    buffRing,
    flashMaterials: [paperMat, edgeMat],
    disposables,
    earVelL: 0,
    earVelR: 0,
    tailSwing: 0,
    smoothYaw: null,
    prevVy: 0,
    landSquash: 0,
    paper,
    paperMat,
    edgeMat,
    flip: 1,
    prevGrounded: true,
  };
}

type PaperMotion = 'lunge' | 'spin' | 'rise' | 'slam' | 'shoot' | 'guard' | 'dash' | 'hop';
const SKILL_PAPER_ANIM: Record<string, PaperMotion> = {
  avo_1_pit: 'shoot',
  avo_2_spin: 'spin',
  avo_3_counter: 'guard',
  avo_12_stomp: 'slam',
  avo_21_orbit: 'lunge',
  avo_13_vine: 'lunge',
  avo_31_slam: 'slam',
  avo_23_root: 'lunge',
  avo_32_meteor: 'slam',
  avo_123_vortex: 'spin',
  avo_132_shrap: 'lunge',
  avo_213_dome: 'guard',
  avo_231_cannon: 'shoot',
  avo_312_cross: 'slam',
  avo_321_titan: 'rise',
  aooni_naidan_bounce: 'shoot',
  aooni_oni_dash: 'dash',
  aooni_sly_laugh_guard: 'guard',
  aooni_calf_kick: 'slam',
  aooni_naidan_orbit: 'lunge',
  aooni_oni_claw: 'lunge',
  aooni_eerie_pounce: 'slam',
  aooni_thunder_thrust: 'hop',
  aooni_ceiling_drop: 'slam',
  aooni_laugh_corridor: 'spin',
  aooni_naidan_burst: 'lunge',
  aooni_oni_barrier: 'guard',
  aooni_triple_naidan: 'shoot',
  aooni_ghost_cross: 'slam',
  aooni_descent_ult: 'rise',
  gate_coin_scatter: 'shoot',
  gate_gate_clamp: 'dash',
  gate_money_shield: 'guard',
  gate_gate_stomp: 'slam',
  gate_coin_orbit: 'lunge',
  gate_bill_whip: 'lunge',
  gate_butt_flame: 'slam',
  gate_jet_liftoff: 'hop',
  gate_gate_meteor: 'slam',
  gate_coin_tornado: 'spin',
  gate_vault_burst: 'lunge',
  gate_gate_fortress: 'guard',
  gate_coin_cannon: 'shoot',
  gate_double_gate_cross: 'slam',
  gate_trump_nuke: 'rise',
  donggua_momo_family: 'shoot',
  donggua_revolution67: 'dash',
  donggua_joy_shield: 'guard',
  donggua_garbage_truck: 'slam',
  donggua_rainbow_orbit: 'lunge',
  donggua_mic_whip: 'lunge',
  donggua_bedwetting_flood: 'slam',
  donggua_joy_bounce: 'hop',
  donggua_donggua_drop: 'slam',
  donggua_kids_tornado: 'spin',
  donggua_fireworks67: 'lunge',
  donggua_momo_dome: 'guard',
  donggua_joy_cannon: 'shoot',
  donggua_rainbow_cross: 'slam',
  donggua_donggua_ult: 'rise',
  xiyu_gatling: 'shoot',
  xiyu_skate_dash: 'dash',
  xiyu_sonic_guard: 'guard',
  xiyu_bass_slam: 'slam',
  xiyu_graffiti_orbit: 'lunge',
  xiyu_bite_grenade: 'lunge',
  xiyu_bass_stomp: 'slam',
  xiyu_spray_upper: 'hop',
  xiyu_reaper_meteor: 'slam',
  xiyu_bass_vortex: 'spin',
  xiyu_graffiti_burst: 'lunge',
  xiyu_rock_dome: 'guard',
  xiyu_triple_missile: 'shoot',
  xiyu_sonic_cross: 'slam',
  xiyu_reaper_bass_ult: 'rise',
  cinna_1_cloud: 'shoot',
  cinna_2_whirl: 'spin',
  cinna_3_sweet: 'shoot',
  cinna_12_glide: 'dash',
  cinna_21_bounce: 'hop',
  cinna_13_pillar: 'rise',
  cinna_31_moon: 'lunge',
  cinna_23_feather: 'lunge',
  cinna_32_sugar: 'lunge',
  cinna_123_aurora: 'rise',
  cinna_132_ribbon: 'lunge',
  cinna_213_bubble: 'lunge',
  cinna_231_rain: 'lunge',
  cinna_312_cross: 'slam',
  cinna_321_crown: 'rise',
  pika_1_static_hop: 'hop',
  pika_2_zigzag: 'dash',
  pika_3_repel: 'guard',
  pika_12_merge: 'dash',
  pika_21_capacitor: 'dash',
  pika_13_dipole: 'lunge',
  pika_31_ironwhip: 'lunge',
  pika_23_lorentz: 'dash',
  pika_32_ballslam: 'slam',
  pika_123_faraday: 'guard',
  pika_132_railgun: 'shoot',
  pika_213_aurora: 'rise',
  pika_231_storm: 'spin',
  pika_312_scope: 'lunge',
  pika_321_emp: 'rise',
  spidey_1_shot: 'shoot',
  spidey_2_swing: 'dash',
  spidey_3_net: 'shoot',
  spidey_12_twin: 'shoot',
  spidey_21_lasso: 'lunge',
  spidey_13_drop: 'slam',
  spidey_31_shock: 'lunge',
  spidey_23_tornado: 'spin',
  spidey_32_sense: 'guard',
  spidey_123_blades: 'lunge',
  spidey_132_upper: 'rise',
  spidey_213_cocoon: 'guard',
  spidey_231_volley: 'shoot',
  spidey_312_crater: 'lunge',
  spidey_321_nova: 'rise',
};

/**
 * 2D deformation driver. Reads the same snapshot the 3D rig did; writes only
 * visual transforms (position is the simulation's, never fed back).
 */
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
  const t = timeSec;

  rig.root.position.set(f.x, f.y, 0);
  rig.bodyTilt.scale.set(sc, sc, sc);
  rig.bodyTilt.rotation.set(0, 0, 0);
  rig.bodyTilt.position.set(0, 0, 0);

  // Facing: real Y-rotation turn, so the acrylic edge shows mid-flip
  // instead of the sprite vanishing paper-thin. flip 1 -> 0 rad (front),
  // flip -1 -> PI (back plane, illustration mirrored = facing other way).
  const targetFlip = manualYawOffset !== undefined || previewTurn ? 1 : f.facing;
  rig.flip += (targetFlip - rig.flip) * 0.32;
  if (Math.abs(targetFlip - rig.flip) < 0.02) rig.flip = targetFlip;

  // Landing squash trigger
  if (f.grounded && !rig.prevGrounded && rig.prevVy < -6) {
    rig.landSquash = Math.min(1, -rig.prevVy / 26);
  }
  rig.prevGrounded = f.grounded;
  rig.prevVy = f.vy;
  rig.landSquash *= 0.82;

  let sx = 1;
  let sy = 1;
  let lean = 0; // radians; negative = lean toward facing
  let bobY = 0;
  let lungeX = 0;
  let aura = 0;
  let slash = 0;

  switch (f.state) {
    case 'idle': {
      const breath = Math.sin(t * 3.4);
      sy = 1 + breath * 0.018;
      sx = 1 - breath * 0.012;
      bobY = Math.abs(Math.sin(t * 3.4)) * 0.02;
      lean = Math.sin(t * 1.7) * 0.015;
      break;
    }
    case 'walk':
    case 'run': {
      const spd = Math.min(1, Math.abs(f.vx) / 15);
      const freq = 7 + spd * 9; // step cycle follows actual speed
      const cyc = Math.sin(t * freq);
      bobY = Math.abs(cyc) * (0.04 + spd * 0.1);
      sy = 1 + cyc * 0.045;
      sx = 1 - cyc * 0.03;
      lean = -(0.05 + spd * 0.13) - cyc * 0.03;
      break;
    }
    case 'jump':
    case 'fall': {
      const stretch = THREE.MathUtils.clamp(Math.abs(f.vy) / 60, 0, 0.16);
      sy = 1 + stretch;
      sx = 1 - stretch * 0.55;
      lean = THREE.MathUtils.clamp(-f.vx * 0.012, -0.22, 0.22) * f.facing;
      break;
    }
    case 'attack': {
      const p = Math.min(1, f.stateFrame / 14);
      const thrust = Math.sin(p * Math.PI);
      lungeX = thrust * 0.34;
      lean = -thrust * 0.2;
      sx = 1 + thrust * 0.1;
      sy = 1 - thrust * 0.06;
      slash = thrust;
      aura = thrust * 0.5;
      break;
    }
    case 'shield': {
      const pulse = Math.sin(t * 6) * 0.02;
      sx = 1.04 + pulse;
      sy = 0.96 - pulse;
      break;
    }
    case 'dodge': {
      const p = Math.min(1, f.stateFrame / 16);
      lean = -Math.sin(p * Math.PI) * 0.5;
      sx = 1.12;
      sy = 0.88;
      lungeX = Math.sin(p * Math.PI) * 0.2;
      break;
    }
    case 'hitstun': {
      lean = 0.24 + Math.sin(t * 40) * 0.03;
      sx = 0.94;
      sy = 1.05;
      break;
    }
    case 'guard_break': {
      lean = Math.sin(t * 9) * 0.14;
      sy = 0.94;
      break;
    }
    case 'respawn': {
      bobY = Math.sin(t * 2.6) * 0.08 + 0.08;
      aura = 0.4 + Math.sin(t * 5) * 0.15;
      break;
    }
    case 'victory': {
      bobY = Math.abs(Math.sin(t * 6.5)) * 0.3;
      const cyc = Math.sin(t * 13);
      sy = 1 + cyc * 0.05;
      sx = 1 - cyc * 0.035;
      lean = Math.sin(t * 6.5) * 0.07;
      aura = 0.35;
      break;
    }
    default:
      break;
  }

  if (f.activeSkillId) {
    aura = Math.max(aura, 0.45);
    slash = Math.max(slash, 0.7);
    const motion = SKILL_PAPER_ANIM[def.skills[f.activeSkillId]?.animId ?? ''] ?? 'lunge';
    const p = Math.min(1, f.stateFrame / 18);
    const thrust = Math.sin(p * Math.PI);
    switch (motion) {
      case 'spin': lean += Math.sin(p * Math.PI * 2) * 0.45; sx *= 1 - Math.abs(Math.sin(p * Math.PI * 2)) * 0.35; break;
      case 'rise': bobY += thrust * 0.42; sy *= 1 + thrust * 0.1; break;
      case 'slam': bobY += Math.sin(p * Math.PI) * 0.3 - p * p * 0.12; sy *= 1 - thrust * 0.12; sx *= 1 + thrust * 0.1; break;
      case 'shoot': lean -= thrust * 0.14; lungeX -= thrust * 0.1; break;
      case 'guard': sx *= 1 + thrust * 0.08; sy *= 1 - thrust * 0.05; aura = Math.max(aura, 0.7); break;
      case 'dash': lungeX += thrust * 0.5; lean -= thrust * 0.28; sx *= 1 + thrust * 0.14; break;
      case 'hop': bobY += thrust * 0.34; sy *= 1 + thrust * 0.08; break;
      default: lungeX += thrust * 0.3; lean -= thrust * 0.18; break;
    }
  }

  if (rig.landSquash > 0.01) {
    sy *= 1 - rig.landSquash * 0.22;
    sx *= 1 + rig.landSquash * 0.18;
  }

  rig.paper.scale.set(sx, sy, 1);
  rig.paper.rotation.set(0, ((1 - rig.flip) / 2) * Math.PI, lean * f.facing);
  rig.paper.position.set(lungeX * f.facing, bobY, 0);

  const slashMat = rig.slashArc.material as THREE.MeshBasicMaterial;
  slashMat.opacity = 0; void slash;
  rig.slashArc.rotation.z = -0.6 + slash * 1.5;
  rig.slashArc.scale.set(f.facing, 1, 1);
  if (rig.auraShell) {
    (rig.auraShell.material as THREE.MeshBasicMaterial).opacity = 0; void aura;
    const as = 1 + Math.sin(t * 7) * 0.05;
    rig.auraShell.scale.set(as, as * 1.15, 1);
  }

  // Contact shadow tracks surface directly below fighter
  const heightAbove = Math.max(0, f.y - groundY);
  const sScale = Math.max(0.32, 1.0 - heightAbove * 0.12) * sc;
  rig.contactShadow.position.set(f.x, groundY + 0.03, 0);
  rig.contactShadow.scale.setScalar(sScale);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.56 - heightAbove * 0.08);
  rig.slotRing.position.set(f.x, groundY + 0.035, 0);
  const activeSk = f.activeSkillId ? def.skills[f.activeSkillId] : null;
  const cwStart = activeSk
    ? (activeSk.cancelWindow?.start ?? Math.max(10, Math.floor(activeSk.totalFrames * 0.45)))
    : 0;
  const cancelReady = Boolean(activeSk && f.state === 'attack' && f.stateFrame >= cwStart
    && (f.moveHasHitIds.length > 0 || f.spawnedProjIndices.length > 0));
  rig.slotRing.visible = cancelReady;
  rig.slotRing.scale.setScalar(sc * (1.15 + Math.sin(t * 14) * 0.12));
  (rig.slotRing.material as THREE.MeshBasicMaterial).opacity = cancelReady ? 0.5 + Math.sin(t * 14) * 0.18 : 0;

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

  const invBlink = f.invulnFrames > 0 && Math.floor(f.invulnFrames / 3) % 2 === 0;
  rig.root.visible = f.active && f.state !== 'ko' && !invBlink;
  if (f.hitFlashFrames > 0) {
    // Tinted family flash, not a 2.6x white blowout (light pollution).
    const flash: Record<string, [number, number, number]> = {
      pikachu: [1.9, 1.55, 0.55], cinnamoroll: [1.75, 1.15, 1.5],
      spiderman: [1.85, 0.75, 0.8], avocado: [1.25, 1.75, 0.7],
    };
    const c = flash[f.characterId] ?? [1.6, 1.6, 1.6];
    rig.paperMat.color.setRGB(c[0], c[1], c[2]);
    rig.edgeMat.color.setRGB(c[0], c[1], c[2]);
  } else if (f.state === 'hitstun') {
    rig.paperMat.color.setRGB(1.45, 1.12, 1.12);
    rig.edgeMat.color.setRGB(1.45, 1.2, 1.25);
  } else {
    rig.paperMat.color.setRGB(1, 1, 1);
    rig.edgeMat.color.set('#dff1ff');
  }
}

export function disposeFighterRig(rig: FighterRig): void {
  for (const d of rig.disposables) d.dispose();
  // Paper textures are shared per archetype (paperArt cache) — not disposed.
}
