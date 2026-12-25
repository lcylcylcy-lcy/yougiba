/**
 * Core data-driven types for the 優級吧！ 4-Player 3D Platform Party Fighting Engine.
 * Zero Three.js, React, or DOM imports inside `src/core/`.
 */

import { IndependentSkillDef, SkillSequenceId, SkillSfxKey, SkillSlotKey, SkillVfxStyle } from './skillTypes';

export type GameMode = 'stock' | 'timed' | 'team';

export type ItemFrequency = 'off' | 'low' | 'normal' | 'high';

export type ItemType = 'heal' | 'power' | 'bomb' | 'speed';

export type SlotController = 'human' | 'ai' | 'off';

export type TeamColor = 'none' | 'red' | 'blue';

export type MatchPhase =
  | 'attract'
  | 'intro'
  | 'fighting'
  | 'ko_slow'
  | 'match_over';

export type FighterState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'attack'
  | 'shield'
  | 'dodge'
  | 'hitstun'
  | 'guard_break'
  | 'respawn'
  | 'ko'
  | 'victory';

export type CharacterModelArchetype = 'pikachu' | 'cinnamoroll' | 'spiderman' | 'avocado' | 'aooni' | 'steelgate' | 'donggua' | 'xiyuxu';

export interface CharacterStats {
  weight: number;
  walkSpeed: number;
  runSpeed: number;
  airSpeed: number;
  jumpForce: number;
  doubleJumpForce: number;
  maxJumps: number;
  gravityScale: number;
  fastFallSpeed: number;
  hurtboxWidth: number;
  hurtboxHeight: number;
}

export interface CharacterPalette {
  primary: string;
  secondary: string;
  accent: string;
  skin: string;
  eye: string;
  emissive: string;
  metalness: number;
  roughness: number;
}

export interface CharacterRigConfig {
  modelArchetype: CharacterModelArchetype;
  bodyScale: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  englishName: string;
  title: string;
  archetypeLabel: string;
  tagline: string;
  seriesColor: string;
  /** Whether all 15 independent permutation skills are fully authored. */
  skillsReady: boolean;
  /** Fallback image URL if 3D portrait baking hasn't run yet. */
  portraitUrl: string;
  stats: CharacterStats;
  palette: CharacterPalette;
  rig: CharacterRigConfig;
  /** Independent 3-skill permutation database (1..3, 6 doubles, 6 triples). */
  skills: Partial<Record<SkillSequenceId, IndependentSkillDef>>;
}

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  width: number;
  thickness: number;
  passThrough: boolean;
}

export interface StageDef {
  id: string;
  name: string;
  englishName: string;
  themeLabel: string;
  description: string;
  theme: 'sky_sanctum' | 'solar_foundry' | 'blossom_spire';
  previewUrl?: string;
  mainGroundY: number;
  mainWidth: number;
  platforms: PlatformDef[];
  blastZones: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
  spawnPoints: [number, number, number, number];
}

export interface FrameInput {
  moveX: -1 | 0 | 1;
  moveY: -1 | 0 | 1;
  jump: boolean;
  /** Skill 1 button (Touch [1], Key J / Digit1) */
  skill1: boolean;
  /** Skill 2 button (Touch [2], Key K / Digit2) */
  skill2: boolean;
  /** Skill 3 button (Touch [3], Key L / Digit3) */
  skill3: boolean;
  shield: boolean;
  dash: boolean;
  /** Full-tilt run (joystick pushed far). Separate from dash=dodge. */
  run: boolean;
  item: boolean;
}

export interface PlayerSlotConfig {
  slot: 0 | 1 | 2 | 3;
  controller: SlotController;
  characterId: string;
  team: TeamColor;
  aiLevel: number;
}

export interface FighterSnapshot {
  slot: 0 | 1 | 2 | 3;
  active: boolean;
  characterId: string;
  team: TeamColor;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  onPassThrough: boolean;
  dropThroughFrames: number;
  jumpsRemaining: number;
  state: FighterState;
  stateFrame: number;
  /** Currently executing standalone skill ID ('1'..'321'). */
  activeSkillId: SkillSequenceId | null;
  /** Live pending 1/2/3 key input sequence before commit. */
  skillQueue: SkillSlotKey[];
  /** Remaining frames to accept next sequence key before committing. */
  skillQueueTimer: number;
  /** Per-skill independent cooldown timers (in frames). */
  skillCooldowns: Partial<Record<SkillSequenceId, number>>;
  moveHasHitIds: string[];
  spawnedProjIndices: number[];
  appliedLungeIndices: number[];
  /** Smash percentage damage (0 - 999) */
  damagePercent: number;
  stocks: number;
  energy: number;
  shieldHp: number;
  hitstunFrames: number;
  invulnFrames: number;
  hitFlashFrames: number;
  comboCount: number;
  comboTimerFrames: number;
  lastAttackerSlot: (0 | 1 | 2 | 3) | null;
  lastAttackerTimer: number;
  heldItem: ItemType | null;
  powerBuffFrames: number;
  speedBuffFrames: number;
  /** Sticky/gaze slow remaining frames (move speed x0.55). */
  slowFrames: number;
  /** Per-fighter hitstop freeze (Smash: only attacker+victim pause). */
  freezeFrames: number;
  /** Charge frames accumulated on current charge skill. */
  chargeFrames: number;
  kos: number;
  falls: number;
  damageDealt: number;
  maxLaunch: number;
  prevInput: FrameInput;
  dodgeDir: -1 | 0 | 1;
  landBounceFrames: number;
  tumbleAngle: number;
  /** Optional skill requested directly from the showcase panel */
  forcedSkillId: SkillSequenceId | null;
}

export interface ProjectileSnapshot {
  id: number;
  ownerSlot: 0 | 1 | 2 | 3;
  team: TeamColor;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lifeFrames: number;
  damage: number;
  knockbackBase: number;
  knockbackScaling: number;
  angleDeg: number;
  hitstun: number;
  hitstop: number;
  color: string;
  shape: 'orb' | 'blade' | 'wave' | 'star' | 'cloud' | 'web' | 'pit' | 'bolt';
  isBomb?: boolean;
  gravityScale?: number;
  bouncesRemaining?: number;
  bounceCount?: number;
  restitution?: number;
  wallBounce?: boolean;
  visualVariant?: 'static_hop' | 'charge_minus' | 'capacitor_blade' | 'cloud_bolt' | 'faraday_dart' | 'emp_wave' | 'aooni_egg' | 'aooni_clone' | 'aooni_bolt' | 'aooni_clone' | 'aooni_bolt';
  effect?: { kind: 'slow' | 'trip' | 'push'; frames: number };
  pierce?: boolean;
  sourceSkillId?: SkillSequenceId;
  /** Aooni egg: last fighter slot bounced off (no immediate re-hit). */
  lastHitSlot?: number;
}

export interface ItemSnapshot {
  id: number;
  type: ItemType;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  lifeFrames: number;
}

export type SimEvent =
  | {
      type: 'hit';
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      damage: number;
      color: string;
      impact: 'light' | 'medium' | 'heavy' | 'super';
      blocked: boolean;
      victimSlot: 0 | 1 | 2 | 3;
      attackerSlot: 0 | 1 | 2 | 3;
      attackerCharacterId: string;
      skillId: SkillSequenceId | null;
    }
  | {
      type: 'skill_cast';
      slot: 0 | 1 | 2 | 3;
      skillId: SkillSequenceId;
      label: string;
      vfxStyle: SkillVfxStyle;
      sfxKey: SkillSfxKey;
      color: string;
      x: number;
      y: number;
      facing: 1 | -1;
    }
  | { type: 'jump'; x: number; y: number; doubleJump: boolean }
  | { type: 'land'; x: number; y: number; speed: number }
  | { type: 'dash'; x: number; y: number; dir: 1 | -1 }
  | { type: 'skid'; x: number; y: number; dir: 1 | -1 }
  | { type: 'shield_up'; x: number; y: number }
  | { type: 'ko'; slot: 0 | 1 | 2 | 3; x: number; y: number; color: string; killerSlot: (0 | 1 | 2 | 3) | null; dirX: number; dirY: number; stocksLeft: number }
  | { type: 'projectile_spawn'; x: number; y: number; color: string }
  | {
      type: 'projectile_bounce';
      projId: number;
      x: number;
      y: number;
      color: string;
      bounceIndex: number;
      visualVariant?: 'static_hop' | 'charge_minus' | 'capacitor_blade' | 'cloud_bolt' | 'faraday_dart' | 'emp_wave' | 'aooni_egg' | 'aooni_clone' | 'aooni_bolt';
    }
  | {
      type: 'projectile_expire';
      projId: number;
      x: number;
      y: number;
      color: string;
      visualVariant?: 'static_hop' | 'charge_minus' | 'capacitor_blade' | 'cloud_bolt' | 'faraday_dart' | 'emp_wave' | 'aooni_egg' | 'aooni_clone' | 'aooni_bolt';
      hitTarget?: boolean;
      targetX?: number;
      targetY?: number;
    }
  | { type: 'item_spawn'; x: number; y: number; itemType: ItemType }
  | { type: 'item_pickup'; x: number; y: number; itemType: ItemType }
  | { type: 'item_use'; x: number; y: number; itemType: ItemType }
  | { type: 'explosion'; x: number; y: number; color: string }
  | { type: 'guard_break'; slot: 0 | 1 | 2 | 3; x: number; y: number }
  | { type: 'phase_change'; phase: MatchPhase; winnerSlot: number | null; winnerTeam: TeamColor };

export interface MatchConfig {
  mode: GameMode;
  stageId: string;
  stocks: number;
  timerMinutes: number;
  itemFrequency: ItemFrequency;
  trainingInfiniteHp: boolean;
  slots: [PlayerSlotConfig, PlayerSlotConfig, PlayerSlotConfig, PlayerSlotConfig];
}

export interface GameStateSnapshot {
  frame: number;
  mode: GameMode;
  stageId: string;
  phase: MatchPhase;
  phaseFrames: number;
  timerFrames: number;
  hitstopFrames: number;
  superCutsceneFrames: number;
  superFocusSlot: (0 | 1 | 2 | 3) | null;
  screenShake: number;
  winnerSlot: (0 | 1 | 2 | 3) | null;
  winnerTeam: TeamColor;
  rngState: number;
  nextEntityId: number;
  itemSpawnCooldown: number;
  fighters: [FighterSnapshot, FighterSnapshot, FighterSnapshot, FighterSnapshot];
  projectiles: ProjectileSnapshot[];
  items: ItemSnapshot[];
  events: SimEvent[];
}

export const EMPTY_INPUT: FrameInput = {
  moveX: 0,
  moveY: 0,
  jump: false,
  skill1: false,
  skill2: false,
  skill3: false,
  shield: false,
  dash: false,
  run: false,
  item: false,
};

export const PLAYER_COLORS: Record<0 | 1 | 2 | 3, { hex: string; light: string; label: string }> = {
  0: { hex: '#e6232f', light: '#ff6b6b', label: '1P' },
  1: { hex: '#2081f5', light: '#60a5fa', label: '2P' },
  2: { hex: '#eab308', light: '#fde047', label: '3P' },
  3: { hex: '#16a34a', light: '#4ade80', label: '4P' },
};

/** Bit-pack a FrameInput into 11 bits (2 bytes per player per frame over netplay). */
export function packInput(input: FrameInput): number {
  let bits = 0;
  if (input.moveX < 0) bits |= 1 << 0;
  else if (input.moveX > 0) bits |= 1 << 1;
  if (input.moveY < 0) bits |= 1 << 2;
  else if (input.moveY > 0) bits |= 1 << 3;
  if (input.jump) bits |= 1 << 4;
  if (input.skill1) bits |= 1 << 5;
  if (input.skill2) bits |= 1 << 6;
  if (input.skill3) bits |= 1 << 7;
  if (input.shield) bits |= 1 << 8;
  if (input.dash) bits |= 1 << 9;
  if (input.item) bits |= 1 << 10;
  if (input.run) bits |= 1 << 11;
  return bits;
}

export function unpackInput(bits: number): FrameInput {
  const moveX: -1 | 0 | 1 = bits & (1 << 0) ? -1 : bits & (1 << 1) ? 1 : 0;
  const moveY: -1 | 0 | 1 = bits & (1 << 2) ? -1 : bits & (1 << 3) ? 1 : 0;
  return {
    moveX,
    moveY,
    jump: Boolean(bits & (1 << 4)),
    skill1: Boolean(bits & (1 << 5)),
    skill2: Boolean(bits & (1 << 6)),
    skill3: Boolean(bits & (1 << 7)),
    shield: Boolean(bits & (1 << 8)),
    dash: Boolean(bits & (1 << 9)),
    run: Boolean(bits & (1 << 11)),
    item: Boolean(bits & (1 << 10)),
  };
}
