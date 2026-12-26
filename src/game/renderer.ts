import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getCharacter } from '../characters/registry';
import { recommendedNext } from '../characters/comboRoutes';
import { computeAIInput } from '../core/ai';
import { InputManager } from '../core/input';
import { RollbackBuffer, RollbackSession, SessionSnapshot } from '../core/netcode';
import type { FirebaseRoomTransport } from '../core/firebaseTransport';
import { FIXED_DT } from '../core/rules';
import { createInitialState, resetPositions, stepProjectileMotion, stepSimulation } from '../core/simulation';
import { SkillSequenceId, SkillSlotKey } from '../core/skillTypes';
import {
  EMPTY_INPUT,
  FighterSnapshot,
  FrameInput,
  GameStateSnapshot,
  ItemSnapshot,
  ItemType,
  MatchConfig,
  ProjectileSnapshot,
  SimEvent,
  TeamColor,
} from '../core/types';
import { getStage } from '../stages/registry';
import { AudioEngine } from './audio';
import { FighterRig, buildFighterRig, disposeFighterRig, updateFighterRig } from './fighterMesh';
import { HitboxDebugger } from './hitboxDebug';
import { ProceduralTextureSet, createProceduralTextures } from './materials';
import { StageVisual, buildStageVisual } from './stageMesh';
import { bakeFighterPortraits } from './portraitBaker';
import { VFXManager } from './vfx';
import { FrameStats, cappedPixelRatio } from './perf';
import { battleCameraTarget, shakeOffset, stepCamera } from './camera';

export type SceneViewMode = 'battle' | 'char_preview' | 'podium' | 'encyclopedia';

export interface HudFighterSnapshot {
  slot: 0 | 1 | 2 | 3;
  active: boolean;
  characterId: string;
  team: TeamColor;
  damagePercent: number;
  stocks: number;
  energy: number;
  shieldHp: number;
  comboCount: number;
  state: string;
  activeSkillId: SkillSequenceId | null;
  activeSkillLabel: string | null;
  skillQueue: SkillSlotKey[];
  skillCooldowns: Partial<Record<SkillSequenceId, number>>;
  stateFrame: number;
  cancelReady: boolean;
  recommendedKeys: SkillSlotKey[];
  recommendedLabel: string | null;
  heldItem: ItemType | null;
  powerBuffFrames: number;
  speedBuffFrames: number;
  kos: number;
  falls: number;
  damageDealt: number;
  maxLaunch: number;
}

export interface HudStateSnapshot {
  frame: number;
  mode: GameStateSnapshot['mode'];
  phase: GameStateSnapshot['phase'];
  stageId: string;
  timerSeconds: number;
  superActive: boolean;
  superFocusSlot: (0 | 1 | 2 | 3) | null;
  winnerSlot: (0 | 1 | 2 | 3) | null;
  winnerTeam: TeamColor;
  /** Most recent KO for the Smash-style kill banner (presentation only). */
  lastKo: {
    victimSlot: 0 | 1 | 2 | 3;
    killerSlot: (0 | 1 | 2 | 3) | null;
    stocksLeft: number;
    frame: number;
  } | null;
  fighters: [HudFighterSnapshot, HudFighterSnapshot, HudFighterSnapshot, HudFighterSnapshot];
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeHudFighter(f: FighterSnapshot): HudFighterSnapshot {
  const def = getCharacter(f.characterId);
  const activeSkillLabel = f.activeSkillId ? def.skills[f.activeSkillId]?.label ?? f.activeSkillId : null;
  const activeSkill = f.activeSkillId ? def.skills[f.activeSkillId] : null;
  const nextIds = (activeSkill
    ? (activeSkill.cancelWindow?.into ?? recommendedNext(f.characterId, activeSkill.id))
    : []).slice(0, 1); // only ONE recommendation (li)
  const cwStart = activeSkill
    ? (activeSkill.cancelWindow?.start ?? Math.max(10, Math.floor(activeSkill.totalFrames * 0.45)))
    : 0;
  const cancelReady = Boolean(activeSkill && f.state === 'attack' && f.stateFrame >= cwStart
    && (f.moveHasHitIds.length > 0 || f.spawnedProjIndices.length > 0));
  const recommendedKeys = cancelReady
    ? [...new Set(nextIds.map((id) => id[0] as SkillSlotKey))]
    : [];
  const recommendedLabel = cancelReady && nextIds.length > 0
    ? nextIds.map((id) => `${id.split('').join('→')} ${def.skills[id]?.label ?? id}`).join('・')
    : null;
  return {
    slot: f.slot,
    active: f.active,
    characterId: f.characterId,
    team: f.team,
    damagePercent: f.damagePercent,
    stocks: f.stocks,
    energy: f.energy,
    shieldHp: f.shieldHp,
    comboCount: f.comboCount,
    state: f.state,
    activeSkillId: f.activeSkillId,
    activeSkillLabel,
    skillQueue: [...f.skillQueue],
    skillCooldowns: { ...f.skillCooldowns },
    stateFrame: f.stateFrame,
    cancelReady,
    recommendedKeys,
    recommendedLabel,
    heldItem: f.heldItem,
    powerBuffFrames: f.powerBuffFrames,
    speedBuffFrames: f.speedBuffFrames,
    kos: f.kos,
    falls: f.falls,
    damageDealt: f.damageDealt,
    maxLaunch: f.maxLaunch,
  };
}

function cloneConfig(cfg: MatchConfig): MatchConfig {
  return {
    ...cfg,
    slots: [
      { ...cfg.slots[0] },
      { ...cfg.slots[1] },
      { ...cfg.slots[2] },
      { ...cfg.slots[3] },
    ],
  };
}

export class GameSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private stageVisual: StageVisual | null = null;
  private rigs: (FighterRig | null)[] = [null, null, null, null];
  private previewRig: FighterRig | null = null;
  private previewCharId: string | null = null;
  private previewDummySnap: FighterSnapshot | null = null;
  private previewYawOffset = 0.28;
  private previewZoom = 7.4;
  private previewActiveSkillId: SkillSequenceId | null = null;
  private previewSkillFrame = 0;
  private previewSkillAccum = 0;
  private previewCastFired = false;
  private previewSpawnedProjs = new Set<number>();
  private previewHitFlashedIds = new Set<string>();
  private previewProjectiles: ProjectileSnapshot[] = [];
  private previewProjNextId = 90000;
  private previewItems: ItemSnapshot[] = [];
  private podiumPedestal: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;

  private vfx = new VFXManager();
  private hitboxDebug = new HitboxDebugger();
  private input = new InputManager();
  readonly audio = new AudioEngine();
  readonly rollback = new RollbackBuffer(120);

  private config: MatchConfig;
  private state: GameStateSnapshot;
  private viewMode: SceneViewMode = 'battle';
  private showHitboxes = false;
  private paused = false;
  private slowMo = false;
  private webglLost = false;
  private isSoftwareGl: boolean;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private accumulator = 0;
  private totalTimeSec = 0;
  private lastHudEmitFrame = -10;
  private lastHudPhase: GameStateSnapshot['phase'] | null = null;
  readonly frameStats = new FrameStats(120);
  private shadowTick = 0;
  /** Perf overlay toggle (?perf=1 or F3); read by App via getPerfSnapshot. */
  perfOverlay = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('perf');
  /** Online match: when set, the sim is driven by RollbackSession. */
  private onlineSession: RollbackSession | null = null;
  private onlineTransport: FirebaseRoomTransport | null = null;
  private onlineSlot: 0 | 1 | 2 | 3 = 0;
  private onlineMatchId = -1;
  private unwatchReconnect: (() => void) | null = null;
  private answeredReconnectNonces = new Set<string>();
  private onBrowserOnline = (): void => {
    // Network came back in-page: restore presence (onDisconnect had
    // marked us offline server-side) and re-arm subscriptions. The
    // session kept predicting meanwhile; ack+resend fills the gap.
    this.onlineTransport?.resume();
  };
  private lastKo: HudStateSnapshot['lastKo'] = null;

  private camPos = new THREE.Vector3(0, 5.2, 31.5);

  private onHudUpdate: (snap: HudStateSnapshot) => void;
  private onContextLost?: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    initialConfig: MatchConfig,
    onHudUpdate: (snap: HudStateSnapshot) => void,
    onContextLost?: (lost: boolean) => void
  ) {
    this.container = container;
    this.config = cloneConfig(initialConfig);
    this.onHudUpdate = onHudUpdate;
    this.onContextLost = onContextLost;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    // Tighter console focal length (34°) reduces fisheye and brings distant Sky Sanctum landmarks into grand scale
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.5, 280);
    this.camera.position.copy(this.camPos);
    this.camera.rotation.set(-0.06, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Neutral tone mapping keeps saturated colors vivid without the ACES
    // wash. Batch 32: exposure back down — 1.18 + boosted VFX read cheap
    // and blown-out on li's phone; shape/layering carries the spectacle.
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : cappedPixelRatio(w, h, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Shadow pass at half rate (Batch 20): same map size/softness, fighters
    // move at 60Hz but a 30Hz shadow refresh is visually indistinguishable
    // and halves the shadow draw cost. needsUpdate is set in tick().
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Subtle studio IBL environment so bronze moldings, armor & weapons catch crisp specular reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Natural daylight 3-point console arena lighting rig (warm key, cool sky hemisphere, crisp rim)
    const hemi = new THREE.HemisphereLight('#cfe7ff', '#6e5e4e', 0.95);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff2da', 2.25);
    this.keyLight = key;
    key.position.set(18, 30, 22);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -24;
      key.shadow.camera.right = 24;
      key.shadow.camera.top = 18;
      key.shadow.camera.bottom = -10;
      key.shadow.camera.near = 2;
      key.shadow.camera.far = 75;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#8ecaff', 0.9);
    this.rimLight = rim;
    rim.position.set(-16, 15, -20);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight('#fde8c8', 0.55);
    this.fillLight = fill;
    fill.position.set(-14, 8, 16);
    this.scene.add(fill);

    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy?.() ?? 4
    );

    // Bake exact studio portraits straight from the 3D fighter rigs for 100% consistency!
    bakeFighterPortraits(this.renderer, this.textures, this.scene.environment);
    this.renderer.setSize(w, h);

    // Decorative gold-trimmed turntable/podium disc used only in preview/podium modes
    this.podiumPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.75, 0.36, 36),
      new THREE.MeshStandardMaterial({
        color: '#2d3748',
        metalness: 0.65,
        roughness: 0.28,
        emissive: '#f5b041',
        emissiveIntensity: 0.14,
      })
    );
    this.podiumPedestal.visible = false;
    this.scene.add(this.podiumPedestal);

    this.scene.add(this.vfx.group);
    this.scene.add(this.vfx.prewarmGroup);
    this.scene.add(this.hitboxDebug.group);

    this.state = createInitialState(this.config, true);
    this.rebuildStage(this.config.stageId);
    this.rebuildAllFighters();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.input.attach();
    window.addEventListener('resize', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.addEventListener('keydown', this.handlePerfKey);

    this.emitHud();
    this.lastTimeMs = performance.now();
    this.tick();
  }

  /** Re-attach canvas if React remounted the mount node (Suspense etc.). */
  attachTo(container: HTMLElement): void {
    if (this.renderer.domElement.parentElement === container) return;
    this.container = container;
    container.appendChild(this.renderer.domElement);
    this.handleResize();
  }

  private handlePerfKey = (e: KeyboardEvent) => {
    if (e.code === 'F3') {
      e.preventDefault();
      this.perfOverlay = !this.perfOverlay;
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.webglLost = true;
    this.onContextLost?.(true);
  };

  private handleContextRestored = () => {
    this.webglLost = false;
    this.onContextLost?.(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.isSoftwareGl) {
      this.renderer.setPixelRatio(cappedPixelRatio(w, h, window.devicePixelRatio || 1));
    }
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.needsUpdate = true;
  };

  /** Live perf numbers for the debug overlay (F3 / ?perf=1). */
  getPerfSnapshot(): { fps: number; avgMs: number; p95Ms: number; worstMs: number; drawCalls: number; triangles: number; particles: number } {
    const info = this.renderer.info;
    return {
      ...this.frameStats.summary(),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      particles: this.vfx.particleCount,
    };
  }

  private rebuildStage(stageId: string): void {
    if (this.stageVisual) {
      this.stageVisual.dispose();
      this.stageVisual = null;
    }
    const stage = getStage(stageId);
    this.stageVisual = buildStageVisual(stage, this.textures, this.scene);
    // Match the light rig to the stage sky so characters sit in the scene
    // (previously every stage used noon daylight, washing out dusk/blossom themes).
    const rig =
      stage.theme === 'solar_foundry'
        ? { hemiSky: '#7a86b8', hemiGround: '#4a2d24', hemi: 0.72, key: '#ffb37a', keyI: 2.35, keyPos: [-18, 16, 22], rim: '#ff8a5c', rimI: 1.05, fill: '#5c7bb8', fillI: 0.4, exposure: 1.02 }
        : stage.theme === 'blossom_spire'
          ? { hemiSky: '#f3d7e4', hemiGround: '#5e4a52', hemi: 0.88, key: '#ffe3d0', keyI: 2.1, keyPos: [16, 20, 22], rim: '#ffb7d5', rimI: 0.95, fill: '#c9d8ff', fillI: 0.45, exposure: 1.04 }
          : { hemiSky: '#cfe7ff', hemiGround: '#6e5e4e', hemi: 0.95, key: '#fff2da', keyI: 2.25, keyPos: [18, 30, 22], rim: '#8ecaff', rimI: 0.9, fill: '#fde8c8', fillI: 0.55, exposure: 1.05 };
    this.hemiLight.color.set(rig.hemiSky);
    this.hemiLight.groundColor.set(rig.hemiGround);
    this.hemiLight.intensity = rig.hemi;
    this.keyLight.color.set(rig.key);
    this.keyLight.intensity = rig.keyI;
    this.keyLight.position.set(rig.keyPos[0], rig.keyPos[1], rig.keyPos[2]);
    this.rimLight.color.set(rig.rim);
    this.rimLight.intensity = rig.rimI;
    this.fillLight.color.set(rig.fill);
    this.fillLight.intensity = rig.fillI;
    this.renderer.toneMappingExposure = rig.exposure;
    this.podiumPedestal.position.set(0, stage.mainGroundY + 0.16, 0);
  }

  private clearFighterRig(slot: 0 | 1 | 2 | 3): void {
    const prev = this.rigs[slot];
    if (prev) {
      this.scene.remove(prev.root);
      this.scene.remove(prev.contactShadow);
      this.scene.remove(prev.slotRing);
      disposeFighterRig(prev);
      this.rigs[slot] = null;
    }
  }

  private rebuildFighter(slot: 0 | 1 | 2 | 3, characterId: string, active: boolean): void {
    this.clearFighterRig(slot);
    if (!active) return;
    const def = getCharacter(characterId);
    const rig = buildFighterRig(def, slot, this.textures.contactShadow, this.textures);
    this.rigs[slot] = rig;
    this.scene.add(rig.root);
    this.scene.add(rig.contactShadow);
    this.scene.add(rig.slotRing);
  }

  private rebuildAllFighters(): void {
    for (let i = 0; i < 4; i++) {
      const slot = i as 0 | 1 | 2 | 3;
      const cfg = this.config.slots[slot];
      const active = this.state.phase === 'attract' ? true : cfg.controller !== 'off';
      this.rebuildFighter(slot, cfg.characterId, active);
    }
  }

  private setPreviewCharacter(characterId: string): void {
    if (this.previewCharId === characterId && this.previewRig) return;
    if (this.previewRig) {
      this.scene.remove(this.previewRig.root);
      this.scene.remove(this.previewRig.contactShadow);
      this.scene.remove(this.previewRig.slotRing);
      disposeFighterRig(this.previewRig);
      this.previewRig = null;
    }
    const def = getCharacter(characterId);
    const rig = buildFighterRig(def, 0, this.textures.contactShadow, this.textures);
    this.previewRig = rig;
    this.previewCharId = def.id;
    this.scene.add(rig.root);
    this.scene.add(rig.contactShadow);
    this.scene.add(rig.slotRing);

    const stage = getStage(this.config.stageId);
    this.previewDummySnap = {
      slot: 0,
      active: true,
      characterId: def.id,
      team: 'none',
      x: 0,
      y: stage.mainGroundY + 0.34,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      onPassThrough: false,
      dropThroughFrames: 0,
      jumpsRemaining: 2,
      state: 'idle',
      stateFrame: 0,
      activeSkillId: null,
      skillQueue: [],
      skillQueueTimer: 0,
      skillCooldowns: {},
      moveHasHitIds: [],
      spawnedProjIndices: [],
      appliedLungeIndices: [],
      damagePercent: 0,
      stocks: 3,
      energy: 0,
      shieldHp: 100,
      hitstunFrames: 0,
      invulnFrames: 0,
      hitFlashFrames: 0,
      comboCount: 0,
      comboTimerFrames: 0,
      lastAttackerSlot: null,
      lastAttackerTimer: 0,
      heldItem: null,
      powerBuffFrames: 0,
      speedBuffFrames: 0,
      slowFrames: 0,
      freezeFrames: 0,
      chargeFrames: 0,
      kos: 0,
      falls: 0,
      damageDealt: 0,
      maxLaunch: 0,
      prevInput: { ...EMPTY_INPUT },
      dodgeDir: 0,
      landBounceFrames: 0,
      tumbleAngle: 0,
      forcedSkillId: null,
    };
  }

  /** Switch 3D camera & rig presentation between live combat, character turntable, encyclopedia, and victory podium. */
  setSceneViewMode(mode: SceneViewMode, focusCharId?: string): void {
    const prevMode = this.viewMode;
    this.viewMode = mode;
    const isPreview = mode === 'char_preview' || mode === 'encyclopedia';
    const isPodium = mode === 'podium';

    this.podiumPedestal.visible = isPreview || isPodium;
    this.vfx.group.visible = mode === 'battle' || mode === 'encyclopedia';

    if (prevMode !== mode && mode !== 'encyclopedia') {
      this.clearPreviewSkill();
    }

    if (isPreview) {
      this.setPreviewCharacter(focusCharId ?? this.config.slots[0].characterId);
      if (mode === 'encyclopedia' && prevMode !== 'encyclopedia') {
        this.previewYawOffset = 0.35;
        this.previewZoom = 8.4;
        this.vfx.clearAll();
      }
      if (this.previewRig) {
        this.previewRig.root.visible = true;
        this.previewRig.contactShadow.visible = true;
        this.previewRig.slotRing.visible = false;
      }
      for (const rig of this.rigs) {
        if (rig) {
          rig.root.visible = false;
          rig.contactShadow.visible = false;
          rig.slotRing.visible = false;
        }
      }
      this.input.setEnabled(false);
    } else {
      if (this.previewRig) {
        this.previewRig.root.visible = false;
        this.previewRig.contactShadow.visible = false;
        this.previewRig.slotRing.visible = false;
      }
      for (let i = 0; i < 4; i++) {
        const rig = this.rigs[i];
        const f = this.state.fighters[i];
        if (rig) {
          const vis = f.active && (isPodium || f.state !== 'ko');
          rig.root.visible = vis;
          rig.contactShadow.visible = vis;
          rig.slotRing.visible = vis && !isPodium;
        }
      }
      if (isPodium) {
        this.input.setEnabled(false);
      }
    }
  }

  /** Rotate the Encyclopedia 3D showcase model manually via pointer drag. */
  addPreviewYaw(deltaRad: number): void {
    this.previewYawOffset += deltaRad;
  }

  /** Adjust camera zoom distance in Encyclopedia 3D showcase view. */
  setPreviewZoom(z: number): void {
    this.previewZoom = THREE.MathUtils.clamp(z, 5.2, 13.5);
  }

  /** Trigger an isolated real 3D skill + VFX + SFX preview without affecting match state. */
  playPreviewSkill(characterId: string, skillId: SkillSequenceId): void {
    this.vfx.preloadCharacterVfx([characterId]);
    this.audio.unlock();
    this.setPreviewCharacter(characterId);
    const def = getCharacter(characterId);
    const sk = def.skills[skillId];
    if (!sk) return;
    this.vfx.clearAll();
    this.previewProjectiles = [];
    this.previewSpawnedProjs.clear();
    this.previewHitFlashedIds.clear();
    this.previewActiveSkillId = skillId;
    this.previewSkillFrame = 0;
    this.previewSkillAccum = 0;
    this.previewCastFired = false;
    this.previewYawOffset = Math.PI * 0.36;
  }

  /** Stop the currently playing skill preview and return model to idle pose. */
  clearPreviewSkill(): void {
    this.previewActiveSkillId = null;
    this.previewSkillFrame = 0;
    this.previewProjectiles = [];
    this.previewSpawnedProjs.clear();
    this.previewHitFlashedIds.clear();
    this.vfx.clearAll();
    if (this.previewDummySnap) {
      this.previewDummySnap.state = 'idle';
      this.previewDummySnap.activeSkillId = null;
      this.previewDummySnap.stateFrame = 0;
    }
  }

  updateConfig(next: MatchConfig, restartAttract = false): void {
    // 選角階段就預載出戰角色特效貼圖，開局時已在快取
    this.vfx.preloadCharacterVfx(
      next.slots.filter((s) => s.controller !== 'off').map((s) => s.characterId),
    );
    const stageChanged = next.stageId !== this.config.stageId;
    const prevSlots = this.config.slots;
    this.config = cloneConfig(next);

    if (stageChanged) this.rebuildStage(next.stageId);

    for (let i = 0; i < 4; i++) {
      const slot = i as 0 | 1 | 2 | 3;
      const oldS = prevSlots[slot];
      const newS = next.slots[slot];
      const activeNow = restartAttract || this.state.phase === 'attract' ? true : newS.controller !== 'off';
      if (oldS.characterId !== newS.characterId || oldS.controller !== newS.controller || restartAttract) {
        this.rebuildFighter(slot, newS.characterId, activeNow);
      }
      this.state.fighters[slot].characterId = getCharacter(newS.characterId).id;
      this.state.fighters[slot].team = newS.team;
      this.state.fighters[slot].active = activeNow;
    }

    if (this.viewMode === 'char_preview' && this.previewCharId) {
      this.setPreviewCharacter(this.previewCharId);
    }

    if (restartAttract) {
      this.vfx.clearEntities();
      this.state = createInitialState(this.config, true);
      this.rebuildAllFighters();
      this.emitHud();
    } else {
      this.state.mode = next.mode;
    }
  }

  refreshCharacters(): void {
    this.rebuildAllFighters();
    if (this.viewMode === 'char_preview' && this.previewCharId) {
      const id = this.previewCharId;
      this.previewCharId = null;
      this.setPreviewCharacter(id);
    }
  }

  get isOnline(): boolean {
    return this.onlineSession !== null;
  }

  get localSlot(): 0 | 1 | 2 | 3 {
    return this.onlineSlot;
  }

  /**
   * Start an online match: local input (always P1 controls on this
   * device) advances the RollbackSession and is sent to the room;
   * remote packets roll back / re-simulate inside the session.
   * Config must already be applied via updateConfig so every peer
   * simulates the identical match.
   */
  startOnlineMatch(
    transport: FirebaseRoomTransport,
    localSlot: 0 | 1 | 2 | 3,
    options?: { matchId?: number; snapshot?: SessionSnapshot },
  ): void {
    this.onlineTransport = transport;
    this.onlineSlot = localSlot;
    this.onlineMatchId = options?.matchId ?? -1;
    this.answeredReconnectNonces.clear();
    // Reconnect (Batch 18): adopt the peer snapshot instead of frame 0.
    this.onlineSession = options?.snapshot
      ? RollbackSession.fromSnapshot(this.config, localSlot, options.snapshot)
      : new RollbackSession(this.config, localSlot);
    this.startMatch();
    // startMatch created a fresh local state; adopt the session's.
    this.state = this.onlineSession.state;
    transport.start((packet) => {
      if (!this.onlineSession) return;
      this.onlineSession.receive(packet);
      this.state = this.onlineSession.state;
    });
    // Answer reconnect requests from peers rejoining this match.
    this.unwatchReconnect?.();
    this.unwatchReconnect = transport.watchReconnectRequests((requests) => {
      if (!this.onlineSession || !this.onlineTransport) return;
      for (const req of requests) {
        if (this.onlineMatchId >= 0 && req.request.matchId !== this.onlineMatchId) continue;
        const key = `${req.slot}:${req.request.nonce}`;
        if (this.answeredReconnectNonces.has(key)) continue;
        this.answeredReconnectNonces.add(key);
        this.onlineTransport.publishReconnectSnapshot(req, this.onlineSession.exportSnapshot());
      }
    });
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onBrowserOnline);
      window.addEventListener('online', this.onBrowserOnline);
    }
    this.emitHud();
  }

  /** Leave online play and return to the attract/local flow. */
  stopOnline(): void {
    this.unwatchReconnect?.();
    this.unwatchReconnect = null;
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onBrowserOnline);
    }
    this.onlineTransport?.disconnect();
    this.onlineTransport = null;
    this.onlineSession = null;
    this.onlineMatchId = -1;
  }

  startMatch(): void {
    // 開局預載本場出戰角色特效貼圖（選角 updateConfig 已先觸發，這裡兜底）
    this.vfx.preloadCharacterVfx(
      this.config.slots.filter((s) => s.controller !== 'off').map((s) => s.characterId),
    );
    this.audio.unlock();
    this.audio.playBell();
    this.audio.startMusic();
    this.paused = false;
    this.viewMode = 'battle';
    this.podiumPedestal.visible = false;
    this.vfx.group.visible = true;
    this.rollback.clear();
    this.vfx.clearEntities();
    this.rebuildStage(this.config.stageId);
    this.state = createInitialState(this.config, false);
    this.rebuildAllFighters();
    if (this.previewRig) {
      this.previewRig.root.visible = false;
      this.previewRig.contactShadow.visible = false;
      this.previewRig.slotRing.visible = false;
    }
    this.input.setEnabled(true);
    this.emitHud();
  }

  returnToAttract(): void {
    this.stopOnline();
    this.paused = false;
    this.viewMode = 'battle';
    this.podiumPedestal.visible = false;
    this.vfx.group.visible = true;
    this.vfx.clearEntities();
    this.state = createInitialState(this.config, true);
    this.rebuildAllFighters();
    if (this.previewRig) {
      this.previewRig.root.visible = false;
      this.previewRig.contactShadow.visible = false;
      this.previewRig.slotRing.visible = false;
    }
    this.input.setEnabled(false);
    this.emitHud();
  }

  resetRoundPositions(): void {
    this.vfx.clearEntities();
    resetPositions(this.state);
    this.emitHud();
  }

  setPaused(p: boolean): void {
    this.paused = p;
    this.input.setEnabled(!p && this.viewMode === 'battle');
  }

  setShowHitboxes(v: boolean): void {
    this.showHitboxes = v;
  }

  setSlowMo(v: boolean): void {
    this.slowMo = v;
  }

  /** Merge mobile touch overlay inputs into Player 1. */
  setTouchInput(patch: Partial<FrameInput>): void {
    this.input.setTouchState(patch);
  }

  /** Directly cast any independent skill ID ('1'..'321') from the Skill Showcase panel. */
  triggerShowcaseSkill(slot: 0 | 1 | 2 | 3, skillId: SkillSequenceId): void {
    this.audio.unlock();
    const f = this.state.fighters[slot];
    if (f && f.active) {
      f.forcedSkillId = skillId;
      f.skillCooldowns[skillId] = 0;
    }
  }

  private getGroundBelow(x: number, y: number): number {
    const stage = getStage(this.state.stageId);
    let best = stage.mainGroundY;
    for (const plat of stage.platforms) {
      if (Math.abs(x - plat.x) <= plat.width / 2 + 0.25 && y >= plat.y - 0.08 && plat.y > best) {
        best = plat.y;
      }
    }
    return best;
  }

  private emitHud(): void {
    const s = this.state;
    this.lastHudEmitFrame = s.frame;
    this.lastHudPhase = s.phase;
    this.onHudUpdate({
      frame: s.frame,
      mode: s.mode,
      phase: s.phase,
      stageId: s.stageId,
      timerSeconds: Math.ceil(s.timerFrames / 60),
      superActive: s.superCutsceneFrames > 0,
      superFocusSlot: s.superFocusSlot,
      winnerSlot: s.winnerSlot,
      winnerTeam: s.winnerTeam,
      lastKo: this.lastKo,
      fighters: [
        makeHudFighter(s.fighters[0]),
        makeHudFighter(s.fighters[1]),
        makeHudFighter(s.fighters[2]),
        makeHudFighter(s.fighters[3]),
      ],
    });
  }

  private processEvents(): void {
    const evs = this.state.events;
    if (evs.length === 0) return;

    this.vfx.handleEvents(evs, this.state.fighters);

    if (this.state.phase === 'attract') return;

    for (const ev of evs) {
      switch (ev.type) {
        case 'skill_cast':
          this.audio.playSkillSfx(ev.sfxKey);
          break;
        case 'hit':
          this.audio.playHit(ev.impact, ev.blocked);
          break;
        case 'jump':
          this.audio.playJump(ev.doubleJump);
          break;
        case 'dash':
          this.audio.playDash();
          break;
        case 'projectile_spawn':
          this.audio.playProjectile();
          break;
        case 'projectile_bounce':
          if (ev.visualVariant === 'static_hop') {
            this.audio.playStaticBounce(ev.bounceIndex);
          }
          break;
        case 'item_pickup':
          this.audio.playItem(true);
          break;
        case 'item_use':
          this.audio.playItem(false);
          break;
        case 'explosion':
          this.audio.playExplosion();
          break;
        case 'guard_break':
          this.audio.playClash();
          break;
        case 'ko':
          this.audio.playKO();
          this.lastKo = {
            victimSlot: ev.slot,
            killerSlot: ev.killerSlot,
            stocksLeft: ev.stocksLeft,
            frame: this.state.frame,
          };
          this.emitHud();
          break;
        case 'phase_change':
          if (ev.phase === 'fighting') this.audio.playBell();
          else if (ev.phase === 'match_over') {
            this.audio.playBell();
            this.setSceneViewMode('podium');
            // Batch 29: emit immediately — the tick-end HUD emit only runs
            // in battle view, so switching to podium first meant App never
            // received match_over and the results screen never appeared.
            this.emitHud();
          }
          break;
      }
    }
  }

  private updateCamera(dt: number): void {
    let targetX = 0;
    let targetY = 4.2;
    let targetZ = 26.5;

    if (this.viewMode === 'char_preview') {
      const stage = getStage(this.config.stageId);
      targetX = 0.0;
      targetY = stage.mainGroundY + 2.05;
      targetZ = 7.4;
    } else if (this.viewMode === 'encyclopedia') {
      const stage = getStage(this.config.stageId);
      const pid = this.previewCharId === 'pikachu' ? this.previewActiveSkillId : null;
      if (pid === '13') {
        targetX = 1.85;
        targetY = stage.mainGroundY + 2.55;
        targetZ = Math.max(this.previewZoom, 13.0);
      } else if (pid === '1') {
        targetX = 4.2;
        targetY = stage.mainGroundY + 2.2;
        targetZ = Math.max(this.previewZoom, 16.5);
      } else if (pid === '123' || pid === '231') {
        targetX = 3.2;
        targetY = stage.mainGroundY + 3.1;
        targetZ = Math.max(this.previewZoom, 16.8);
      } else if (pid === '132') {
        targetX = 4.4;
        targetY = stage.mainGroundY + 2.0;
        targetZ = Math.max(this.previewZoom, 18.2);
      } else if (pid === '213') {
        targetX = 0.2;
        targetY = stage.mainGroundY + 2.6;
        targetZ = Math.max(this.previewZoom, 15.8);
      } else if (pid === '321') {
        targetX = 0.0;
        targetY = stage.mainGroundY + 2.2;
        targetZ = Math.max(this.previewZoom, 17.6);
      } else if (pid === '312') {
        targetX = 1.9;
        targetY = stage.mainGroundY + 1.95;
        targetZ = Math.max(this.previewZoom, 13.8);
      } else if (pid === '2' || pid === '12' || pid === '32') {
        targetX = 2.4;
        targetY = stage.mainGroundY + 1.95;
        targetZ = Math.max(this.previewZoom, 13.4);
      } else if (pid === '23') {
        targetX = 1.2;
        targetY = stage.mainGroundY + 2.95;
        targetZ = Math.max(this.previewZoom, 13.6);
      } else if (pid === '21' || pid === '31') {
        targetX = 0.2;
        targetY = stage.mainGroundY + 1.95;
        targetZ = Math.max(this.previewZoom, 12.2);
      } else {
        targetX = this.previewActiveSkillId ? 1.0 : 0.0;
        targetY = stage.mainGroundY + 2.05;
        targetZ = this.previewActiveSkillId ? Math.max(this.previewZoom, 11.4) : this.previewZoom;
      }
    } else if (this.viewMode === 'podium') {
      const stage = getStage(this.config.stageId);
      targetX = 0.0;
      targetY = stage.mainGroundY + 2.4;
      targetZ = 10.6;
    } else {
      // Combat / Attract: smooth follow of the local player (yae: 運鏡不要
      // 太晃、只要跟隨玩家). No dramatic super-move zoom; zoom drifts
      // slowly inside a narrow range. See src/game/camera.ts.
      const focusSlot = this.onlineSession
        ? this.onlineSlot
        : this.config.slots.findIndex((slot) => slot.controller === 'human');
      const target = battleCameraTarget(
        this.state.fighters,
        focusSlot,
        this.state.phase === 'attract',
      );
      if (target) {
        // KO close-up: briefly push in on the killer, Smash-style.
        if (this.lastKo && this.state.frame - this.lastKo.frame < 50
          && this.lastKo.killerSlot !== null) {
          const killer = this.state.fighters[this.lastKo.killerSlot];
          if (killer?.active) {
            target.x = killer.x * 0.85;
            target.y = Math.max(3.4, killer.y + 2.2);
            target.z = 15.5;
          }
        }
        const koPush = this.lastKo && this.state.frame - this.lastKo.frame < 50 && this.lastKo.killerSlot !== null;
        const next = stepCamera(this.camPos, target, dt, koPush ? 3.2 : 1); // KO close-up actually arrives
        this.camPos.set(next.x, next.y, next.z);
      }
      this.applyCameraShake();
      return;
    }

    const damp = 1 - Math.exp(-8.2 * dt);
    this.camPos.x += (targetX - this.camPos.x) * damp;
    this.camPos.y += (targetY - this.camPos.y) * damp;
    this.camPos.z += (targetZ - this.camPos.z) * damp;

    this.applyCameraShake();
  }

  /**
   * Small, smooth impact shake on top of the smoothed camera position
   * (yae: 保留一點點打擊震動). Presentation only — the simulation's
   * screenShake value and rollback hashes are untouched.
   */
  private applyCameraShake(): void {
    let sh = this.viewMode === 'battle' ? this.state.screenShake : 0;
    if (
      this.viewMode === 'encyclopedia' &&
      this.previewCharId === 'pikachu' &&
      this.previewActiveSkillId === '13' &&
      this.previewSkillFrame >= 32 &&
      this.previewSkillFrame <= 44
    ) {
      sh = 0.55 * (1 - (this.previewSkillFrame - 32) / 12);
    }
    const off = shakeOffset(sh, this.totalTimeSec);
    this.camera.position.set(this.camPos.x + off.x, this.camPos.y + off.y, this.camPos.z);
    // Locked viewing direction: no yaw/pitch swivel while panning or zooming.
    this.camera.rotation.set(this.viewMode === 'battle' ? -0.06 : -0.05, 0, 0);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updatePodiumVisuals(): void {
    const stage = getStage(this.config.stageId);
    const active = this.state.fighters.filter((f) => f.active);
    // Sort by winner / stocks / KOs / lower %
    const ranked = [...active].sort((a, b) => {
      if (this.state.winnerSlot !== null) {
        if (a.slot === this.state.winnerSlot) return -1;
        if (b.slot === this.state.winnerSlot) return 1;
      }
      if (this.state.mode === 'team' && this.state.winnerTeam !== 'none') {
        if (a.team === this.state.winnerTeam && b.team !== this.state.winnerTeam) return -1;
        if (b.team === this.state.winnerTeam && a.team !== this.state.winnerTeam) return 1;
      }
      if (a.stocks !== b.stocks) return b.stocks - a.stocks;
      if (a.kos !== b.kos) return b.kos - a.kos;
      return a.damagePercent - b.damagePercent;
    });

    const slotsX = [0, -3.2, 3.2, -5.8];
    ranked.forEach((f, rank) => {
      const rig = this.rigs[f.slot];
      if (!rig) return;
      rig.root.visible = true;
      rig.contactShadow.visible = true;
      rig.slotRing.visible = false;
      const isWinner = rank === 0 || (this.state.mode === 'team' && this.state.winnerTeam !== 'none' && f.team === this.state.winnerTeam);
      const poseSnap: FighterSnapshot = {
        ...f,
        x: slotsX[rank] ?? 0,
        y: stage.mainGroundY + (rank === 0 ? 0.36 : 0),
        vx: 0,
        vy: 0,
        facing: 1,
        state: isWinner ? 'victory' : 'idle',
        stateFrame: Math.floor(this.totalTimeSec * 60),
        activeSkillId: null,
        invulnFrames: 0,
        hitFlashFrames: 0,
        tumbleAngle: 0,
      };
      updateFighterRig(rig, poseSnap, this.totalTimeSec, stage.mainGroundY, rank === 0);
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    if (this.lastTimeMs > 0) this.frameStats.push(now - this.lastTimeMs);
    const rawDt = Math.min(0.08, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    const scaledDt = this.slowMo ? rawDt * 0.5 : rawDt;
    this.totalTimeSec += scaledDt;

    if (this.viewMode === 'battle' && !this.paused) {
      this.accumulator = Math.min(0.1, this.accumulator + scaledDt);
      // Batch 29 anti-hitch: after a stall, catching up 6 sim steps in one
      // frame makes the next frame late too (spiral). Local play caps at 3
      // steps and drops the backlog (brief slow-mo); online keeps full
      // catch-up so input packets stay in sync.
      let stepsThisFrame = 0;
      while (this.accumulator >= FIXED_DT) {
        if (!this.onlineSession && ++stepsThisFrame > 3) {
          this.accumulator = 0;
          break;
        }
        if (this.onlineSession && this.state.phase !== 'attract') {
          // Online: one local input per fixed step; remote inputs are
          // predicted/confirmed inside RollbackSession. Events from
          // re-simulation are presentation-only and may repeat after a
          // rollback, so only the newest step's events are processed.
          const packet = this.onlineSession.advance(this.input.readPlayer(0));
          this.onlineTransport?.sendInput(packet);
          this.state = this.onlineSession.state;
          this.processEvents();
          this.accumulator -= FIXED_DT;
          continue;
        }
        const inputs: [FrameInput, FrameInput, FrameInput, FrameInput] = [
          { ...EMPTY_INPUT },
          { ...EMPTY_INPUT },
          { ...EMPTY_INPUT },
          { ...EMPTY_INPUT },
        ];

        for (let i = 0; i < 4; i++) {
          const slot = i as 0 | 1 | 2 | 3;
          const slotCfg = this.config.slots[slot];
          if (this.state.phase === 'attract') {
            inputs[slot] = computeAIInput(this.state, slot, 6);
          } else if (slotCfg.controller === 'human') {
            inputs[slot] = this.input.readPlayer(slot);
          } else if (slotCfg.controller === 'ai') {
            inputs[slot] = computeAIInput(this.state, slot, slotCfg.aiLevel);
          }
        }

        // Batch 20: local/attract play does not record rollback snapshots.
        // cloneSnapshot() deep-copied the whole state every fixed step and
        // nothing offline ever read it (online uses RollbackSession's own
        // buffer) — pure CPU/GC waste that grew with projectiles/items.
        stepSimulation(this.state, inputs, this.config);
        this.processEvents();
        this.accumulator -= FIXED_DT;
      }
    }

    // Update 3D stage environment
    this.stageVisual?.update(this.totalTimeSec);

    if (this.viewMode === 'char_preview') {
      if (this.previewRig && this.previewDummySnap) {
        const stage = getStage(this.config.stageId);
        this.previewDummySnap.y = stage.mainGroundY + 0.34;
        this.previewDummySnap.state = 'idle';
        this.previewDummySnap.activeSkillId = null;
        this.previewDummySnap.stateFrame = Math.floor(this.totalTimeSec * 60);
        updateFighterRig(this.previewRig, this.previewDummySnap, this.totalTimeSec, stage.mainGroundY, true);
      }
      this.hitboxDebug.update(this.state, false);
    } else if (this.viewMode === 'encyclopedia') {
      const stage = getStage(this.config.stageId);
      const baseGroundY = stage.mainGroundY + 0.34;
      if (this.previewRig && this.previewDummySnap) {
        this.previewDummySnap.x = 0;
        this.previewDummySnap.y = baseGroundY;

        if (this.previewActiveSkillId) {
          const def = getCharacter(this.previewDummySnap.characterId);
          const sk = def.skills[this.previewActiveSkillId];
          if (sk) {
            this.previewSkillAccum += scaledDt;
            while (this.previewSkillAccum >= FIXED_DT) {
              this.previewSkillAccum -= FIXED_DT;
              if (!this.previewCastFired && this.previewSkillFrame >= 0) {
                this.previewCastFired = true;
                this.vfx.spawnSkillCastVfx(sk.vfxStyle, 0, baseGroundY, 1, sk.fxColor);
                this.audio.playSkillSfx(sk.sfxKey);
              }
              // Spawn isolated preview projectiles exactly on spawnFrame (single-source-of-truth fields!)
              for (let pi = 0; pi < sk.projectiles.length; pi++) {
                const pd = sk.projectiles[pi];
                if (this.previewSkillFrame >= pd.spawnFrame && !this.previewSpawnedProjs.has(pi)) {
                  this.previewSpawnedProjs.add(pi);
                  this.previewProjectiles.push({
                    id: this.previewProjNextId++,
                    ownerSlot: 0,
                    team: 'none',
                    x: pd.offsetX,
                    y: baseGroundY + pd.offsetY,
                    vx: pd.speedX,
                    vy: pd.speedY,
                    radius: pd.radius,
                    lifeFrames: pd.lifeFrames,
                    damage: pd.damage,
                    knockbackBase: pd.knockbackBase,
                    knockbackScaling: pd.knockbackScaling,
                    angleDeg: pd.angleDeg,
                    hitstun: pd.hitstun,
                    hitstop: pd.hitstop,
                    color: pd.color,
                    shape: pd.shape,
                    gravityScale: pd.gravityScale,
                    bouncesRemaining: pd.maxBounces,
                    bounceCount: 0,
                    restitution: pd.restitution,
                    wallBounce: pd.wallBounce,
                    visualVariant: pd.visualVariant,
                  });
                  this.vfx.handleEvents([
                    { type: 'projectile_spawn', x: pd.offsetX, y: baseGroundY + pd.offsetY, color: pd.color },
                  ]);
                }
              }
              // Show subtle impact burst at hitbox activeStart so preview showcases hit phase!
              for (const hb of sk.hitboxes) {
                if (this.previewSkillFrame >= hb.activeStart && !this.previewHitFlashedIds.has(hb.id)) {
                  this.previewHitFlashedIds.add(hb.id);
                  this.vfx.handleEvents([
                    {
                      type: 'hit',
                      x: hb.offsetX,
                      y: baseGroundY + hb.offsetY,
                      dirX: 1,
                      dirY: 0.2,
                      damage: hb.damage,
                      color: hb.fxColor,
                      impact: hb.impact,
                      blocked: false,
                      victimSlot: 1,
                      attackerSlot: 0,
                      attackerCharacterId: this.previewCharId ?? 'aooni',
                      skillId: sk.id,
                    },
                  ]);
                }
              }
              // Advance isolated preview projectiles via shared deterministic physics engine!
              const previewEvents: SimEvent[] = [];
              const nextPreviewProjs: ProjectileSnapshot[] = [];
              for (const pp of this.previewProjectiles) {
                if (stepProjectileMotion(pp, stage, previewEvents)) {
                  nextPreviewProjs.push(pp);
                }
              }
              this.previewProjectiles = nextPreviewProjs;
              if (previewEvents.length > 0) {
                this.vfx.handleEvents(previewEvents);
                for (const ev of previewEvents) {
                  if (ev.type === 'projectile_bounce' && ev.visualVariant === 'static_hop') {
                    this.audio.playStaticBounce(ev.bounceIndex);
                  }
                }
              }

              this.previewSkillFrame++;
            }

            if (this.previewSkillFrame <= sk.totalFrames) {
              this.previewDummySnap.state = 'attack';
              this.previewDummySnap.activeSkillId = sk.id;
              this.previewDummySnap.stateFrame = this.previewSkillFrame;
            } else {
              this.previewDummySnap.state = 'idle';
              this.previewDummySnap.activeSkillId = null;
              this.previewDummySnap.stateFrame = Math.floor(this.totalTimeSec * 60);
              if (this.previewProjectiles.length === 0 && this.previewSkillFrame > sk.totalFrames + 56) {
                this.previewActiveSkillId = null;
              }
            }
          }
        } else {
          this.previewDummySnap.state = 'idle';
          this.previewDummySnap.activeSkillId = null;
          this.previewDummySnap.stateFrame = Math.floor(this.totalTimeSec * 60);
        }

        updateFighterRig(
          this.previewRig,
          this.previewDummySnap,
          this.totalTimeSec,
          stage.mainGroundY,
          false,
          this.previewYawOffset
        );
      }
      this.vfx.update(scaledDt, this.previewProjectiles, this.previewItems, this.totalTimeSec, (x, y) => this.getGroundBelow(x, y));
      this.hitboxDebug.update(this.state, false);
    } else if (this.viewMode === 'podium') {
      this.updatePodiumVisuals();
      this.hitboxDebug.update(this.state, false);
    } else {
      for (let i = 0; i < 4; i++) {
        const rig = this.rigs[i];
        const f = this.state.fighters[i];
        if (rig) {
          rig.root.visible = f.active;
          rig.contactShadow.visible = f.active && f.state !== 'ko';
          rig.slotRing.visible = f.active && f.state !== 'ko';
          if (f.active) {
            updateFighterRig(rig, f, this.totalTimeSec, this.getGroundBelow(f.x, f.y));
          }
        }
      }
      this.vfx.update(scaledDt, this.state.projectiles, this.state.items, this.totalTimeSec, (x, y) => this.getGroundBelow(x, y), this.state.fighters);
      this.hitboxDebug.update(this.state, this.showHitboxes);
    }

    // One VFX style prewarmed per frame while not fighting (Batch 28).
    if (this.viewMode === 'char_preview' || this.state.phase === 'attract') {
      this.vfx.prewarmStep();
    }

    this.updateCamera(rawDt);

    if (!this.isSoftwareGl && (this.shadowTick++ & 1) === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (!this.webglLost) {
      this.renderer.render(this.scene, this.camera);
    }

    if (
      this.viewMode === 'battle' &&
      this.state.phase !== 'attract' &&
      (this.state.frame - this.lastHudEmitFrame >= 4 || this.state.phase !== this.lastHudPhase)
    ) {
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.removeEventListener('keydown', this.handlePerfKey);
    this.input.detach();
    this.audio.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.stageVisual?.dispose();
    for (let i = 0; i < 4; i++) {
      this.clearFighterRig(i as 0 | 1 | 2 | 3);
    }
    if (this.previewRig) {
      this.scene.remove(this.previewRig.root);
      this.scene.remove(this.previewRig.contactShadow);
      this.scene.remove(this.previewRig.slotRing);
      disposeFighterRig(this.previewRig);
      this.previewRig = null;
    }
    this.podiumPedestal.geometry.dispose();
    (this.podiumPedestal.material as THREE.Material).dispose();
    this.vfx.dispose();
    this.hitboxDebug.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
