/**
 * Independent 3-Skill Permutation Data Types (優級吧！).
 * Every single sequence ('1'..'321') across all 8 fighters (120 total skills)
 * is a completely standalone skill asset with its own icon PNG, animId, vfxStyle,
 * sfxKey, cooldown, hitboxes, multi-beat lunges, projectiles, and Encyclopedia specs.
 */

export type SkillSlotKey = '1' | '2' | '3';

export type SkillSequenceId =
  | '1'
  | '2'
  | '3'
  | '12'
  | '21'
  | '13'
  | '31'
  | '23'
  | '32'
  | '123'
  | '132'
  | '213'
  | '231'
  | '312'
  | '321';

export const ALL_SKILL_IDS: SkillSequenceId[] = [
  '1',
  '2',
  '3',
  '12',
  '21',
  '13',
  '31',
  '23',
  '32',
  '123',
  '132',
  '213',
  '231',
  '312',
  '321',
];

export type SkillVfxStyle =
  | 'none'
  // Pikachu (15 bespoke volumetric electric/thunder VFX)
  | 'pika_orb'
  | 'pika_dash'
  | 'pika_ring'
  | 'pika_spark_blink'
  | 'pika_rebound_arc'
  | 'pika_thunder_pillar'
  | 'pika_tail_whip'
  | 'pika_volt_upper'
  | 'pika_comet_slam'
  | 'pika_sky_judgment'
  | 'pika_plasma_lance'
  | 'pika_volt_tornado'
  | 'pika_thunder_rain'
  | 'pika_plasma_cross'
  | 'pika_super_volt_ball'
  // Cinnamoroll (15 bespoke cloud/wind/sweet-magic VFX)
  | 'cinna_cloud'
  | 'cinna_whirl'
  | 'cinna_sweet'
  | 'cinna_wing_glide'
  | 'cinna_rainbow_bounce'
  | 'cinna_cumulus_pillar'
  | 'cinna_moon_swirl'
  | 'cinna_feather_updraft'
  | 'cinna_sugar_meteor'
  | 'cinna_aurora_pillar'
  | 'cinna_ribbon_cyclone'
  | 'cinna_bubble_shield'
  | 'cinna_heart_shower'
  | 'cinna_gust_cross'
  | 'cinna_cloud_crown'
  // Spider-Man (15 bespoke web/swing/acrobat VFX)
  | 'spidey_web_shot'
  | 'spidey_web_swing'
  | 'spidey_web_net'
  | 'spidey_twin_stream'
  | 'spidey_web_lasso'
  | 'spidey_anchor_drop'
  | 'spidey_web_shock'
  | 'spidey_web_tornado'
  | 'spidey_spider_sense'
  | 'spidey_web_blades'
  | 'spidey_grapple_upper'
  | 'spidey_cocoon_dome'
  | 'spidey_dart_volley'
  | 'spidey_web_crater'
  | 'spidey_spider_nova'
  // Avocado (15 bespoke pit/rind/earth/heavy VFX)
  | 'avo_pit_toss'
  | 'avo_spin_crash'
  | 'avo_shell_counter'
  | 'avo_earth_stomp'
  | 'avo_orbit_pits'
  | 'avo_vine_whip'
  | 'avo_emerald_slam'
  | 'avo_root_upper'
  | 'avo_meteor_drop'
  | 'avo_guac_vortex'
  | 'avo_seed_shrapnel'
  | 'avo_botanical_dome'
  | 'avo_triple_cannon'
  | 'avo_fissure_cross'
  | 'avo_titan_burst'
  // 青鬼 (15 bespoke 218FS VFX)
  | 'aooni_naidan_bounce'
  | 'aooni_oni_dash'
  | 'aooni_sly_laugh_guard'
  | 'aooni_calf_kick'
  | 'aooni_naidan_orbit'
  | 'aooni_oni_claw'
  | 'aooni_eerie_pounce'
  | 'aooni_thunder_thrust'
  | 'aooni_ceiling_drop'
  | 'aooni_laugh_corridor'
  | 'aooni_naidan_burst'
  | 'aooni_oni_barrier'
  | 'aooni_triple_naidan'
  | 'aooni_ghost_cross'
  | 'aooni_descent_ult'
  // 大鋼門 (15 bespoke 218FS VFX)
  | 'gate_coin_scatter'
  | 'gate_gate_clamp'
  | 'gate_money_shield'
  | 'gate_gate_stomp'
  | 'gate_coin_orbit'
  | 'gate_bill_whip'
  | 'gate_butt_flame'
  | 'gate_jet_liftoff'
  | 'gate_gate_meteor'
  | 'gate_coin_tornado'
  | 'gate_vault_burst'
  | 'gate_gate_fortress'
  | 'gate_coin_cannon'
  | 'gate_double_gate_cross'
  | 'gate_trump_nuke'
  // 冬瓜哥哥 (15 bespoke 218FS VFX)
  | 'donggua_momo_family'
  | 'donggua_revolution67'
  | 'donggua_joy_shield'
  | 'donggua_garbage_truck'
  | 'donggua_rainbow_orbit'
  | 'donggua_mic_whip'
  | 'donggua_bedwetting_flood'
  | 'donggua_joy_bounce'
  | 'donggua_donggua_drop'
  | 'donggua_kids_tornado'
  | 'donggua_fireworks67'
  | 'donggua_momo_dome'
  | 'donggua_joy_cannon'
  | 'donggua_rainbow_cross'
  | 'donggua_donggua_ult'
  // 溪魚許 (15 bespoke 218FS VFX)
  | 'xiyu_gatling'
  | 'xiyu_skate_dash'
  | 'xiyu_sonic_guard'
  | 'xiyu_bass_slam'
  | 'xiyu_graffiti_orbit'
  | 'xiyu_bite_grenade'
  | 'xiyu_bass_stomp'
  | 'xiyu_spray_upper'
  | 'xiyu_reaper_meteor'
  | 'xiyu_bass_vortex'
  | 'xiyu_graffiti_burst'
  | 'xiyu_rock_dome'
  | 'xiyu_triple_missile'
  | 'xiyu_sonic_cross'
  | 'xiyu_reaper_bass_ult';

export type SkillSfxKey =
  | 'electric_zap'
  | 'electric_dash'
  | 'electric_boom'
  | 'electric_pillar'
  | 'electric_whip'
  | 'electric_upper'
  | 'electric_tornado'
  | 'electric_cross'
  | 'electric_super'
  | 'electric_rain'
  | 'electric_static_hop'
  | 'electric_zigzag'
  | 'electric_repel'
  | 'electric_merge'
  | 'electric_capacitor'
  | 'electric_ironwhip'
  | 'electric_lorentz'
  | 'electric_ballslam'
  | 'electric_faraday'
  | 'electric_railgun'
  | 'electric_aurora'
  | 'electric_storm'
  | 'electric_scope'
  | 'electric_emp'
  | 'cloud_puff'
  | 'cloud_swirl'
  | 'sweet_chime'
  | 'cinna_cloud_pop'
  | 'cinna_ear_whirl'
  | 'cinna_sweet_burst'
  | 'cinna_wing_glide'
  | 'cinna_rainbow_boing'
  | 'cinna_cumulus_rise'
  | 'cinna_moon_chime'
  | 'cinna_feather_lift'
  | 'cinna_sugar_meteor'
  | 'cinna_aurora_pillar'
  | 'cinna_ribbon_spin'
  | 'cinna_bubble_dome'
  | 'cinna_heart_rain'
  | 'cinna_gust_cross'
  | 'cinna_cloud_crown'
  | 'spidey_web_thwip'
  | 'spidey_swing_whoosh'
  | 'spidey_net_weave'
  | 'spidey_twin_thwip'
  | 'spidey_lasso_whip'
  | 'spidey_anchor_slam'
  | 'spidey_shock_rings'
  | 'spidey_tornado_spin'
  | 'spidey_sense_tingle'
  | 'spidey_blades_cross'
  | 'spidey_grapple_upper'
  | 'spidey_cocoon_weave'
  | 'spidey_dart_volley'
  | 'spidey_crater_smash'
  | 'spidey_nova_storm'
  | 'avo_pit_launch'
  | 'avo_wheel_crash'
  | 'avo_shell_guard'
  | 'avo_earth_stomp'
  | 'avo_orbit_guard'
  | 'avo_vine_crack'
  | 'avo_emerald_slam'
  | 'avo_root_rise'
  | 'avo_meteor_crash'
  | 'avo_vortex_spin'
  | 'avo_seed_burst'
  | 'avo_dome_bloom'
  | 'avo_triple_cannon'
  | 'avo_fissure_cross'
  | 'avo_titan_nova'
  | 'aooni_naidan_bounce'
  | 'aooni_oni_dash'
  | 'aooni_sly_laugh_guard'
  | 'aooni_calf_kick'
  | 'aooni_naidan_orbit'
  | 'aooni_oni_claw'
  | 'aooni_eerie_pounce'
  | 'aooni_thunder_thrust'
  | 'aooni_ceiling_drop'
  | 'aooni_laugh_corridor'
  | 'aooni_naidan_burst'
  | 'aooni_oni_barrier'
  | 'aooni_triple_naidan'
  | 'aooni_ghost_cross'
  | 'aooni_descent_ult'
  | 'gate_coin_scatter'
  | 'gate_gate_clamp'
  | 'gate_money_shield'
  | 'gate_gate_stomp'
  | 'gate_coin_orbit'
  | 'gate_bill_whip'
  | 'gate_butt_flame'
  | 'gate_jet_liftoff'
  | 'gate_gate_meteor'
  | 'gate_coin_tornado'
  | 'gate_vault_burst'
  | 'gate_gate_fortress'
  | 'gate_coin_cannon'
  | 'gate_double_gate_cross'
  | 'gate_trump_nuke'
  | 'donggua_momo_family'
  | 'donggua_revolution67'
  | 'donggua_joy_shield'
  | 'donggua_garbage_truck'
  | 'donggua_rainbow_orbit'
  | 'donggua_mic_whip'
  | 'donggua_bedwetting_flood'
  | 'donggua_joy_bounce'
  | 'donggua_donggua_drop'
  | 'donggua_kids_tornado'
  | 'donggua_fireworks67'
  | 'donggua_momo_dome'
  | 'donggua_joy_cannon'
  | 'donggua_rainbow_cross'
  | 'donggua_donggua_ult'
  | 'xiyu_gatling'
  | 'xiyu_skate_dash'
  | 'xiyu_sonic_guard'
  | 'xiyu_bass_slam'
  | 'xiyu_graffiti_orbit'
  | 'xiyu_bite_grenade'
  | 'xiyu_bass_stomp'
  | 'xiyu_spray_upper'
  | 'xiyu_reaper_meteor'
  | 'xiyu_bass_vortex'
  | 'xiyu_graffiti_burst'
  | 'xiyu_rock_dome'
  | 'xiyu_triple_missile'
  | 'xiyu_sonic_cross'
  | 'xiyu_reaper_bass_ult'
  | 'web_thwip'
  | 'web_swing'
  | 'web_net'
  | 'pit_toss'
  | 'avo_crash'
  | 'avo_counter';

export interface SkillLungeDef {
  frame: number;
  vx: number;
  vy?: number;
  overrideY?: boolean;
  blinkX?: number;
  blinkY?: number;
}

export interface SkillProjectileDef {
  spawnFrame: number;
  offsetX: number;
  offsetY: number;
  speedX: number;
  speedY: number;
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
  /** Optional deterministic gravity multiplier (0 or omitted = straight flight). */
  gravityScale?: number;
  /** Optional number of bounces off arena ground/platforms before expiring. */
  maxBounces?: number;
  /** Optional bounce energy retention multiplier (e.g. 0.84). */
  restitution?: number;
  /** Optional reflection at main stage edge bounds. */
  wallBounce?: boolean;
  /** Optional bespoke 3D projectile visual renderer key. */
  visualVariant?: 'static_hop' | 'charge_minus' | 'capacitor_blade' | 'cloud_bolt' | 'faraday_dart' | 'emp_wave' | 'aooni_egg' | 'aooni_clone' | 'aooni_bolt';
  /** On-hit status (Kirby-style distinct mechanics): sticky slow / trip / shove. */
  effect?: SkillEffectDef;
  /** Projectile keeps flying after a hit (piercing bolt). */
  pierce?: boolean;
}

export interface SkillEffectDef {
  kind: 'slow' | 'trip' | 'push';
  frames: number;
}

export interface SkillHitboxDef {
  id: string;
  offsetX: number;
  offsetY: number;
  radius: number;
  activeStart: number;
  activeEnd: number;
  damage: number;
  knockbackBase: number;
  knockbackScaling: number;
  angleDeg: number;
  hitstun: number;
  hitstop: number;
  shieldDamage: number;
  fxColor: string;
  impact: 'light' | 'medium' | 'heavy' | 'super';
  effect?: SkillEffectDef;
}

export type SkillQualityStatus = 'benchmark' | 'needs_rework';

export interface IndependentSkillDef {
  id: SkillSequenceId;
  code: string;
  label: string;
  summary: string;
  /** Unique standalone PNG icon asset in /public/assets/skills/{charId}/{skillId}.png */
  iconUrl?: string;
  /** Human-readable attack type shown in Encyclopedia */
  attackType?: string;
  /** Human-readable range label shown in Encyclopedia */
  rangeLabel?: string;
  /** Honest production audit status — prevents reskinned drafts from counting as finished. */
  qualityStatus?: SkillQualityStatus;
  /** Brief unique creative design concept (mechanics / pose / VFX silhouette). */
  designNote?: string;
  category: 'single' | 'double' | 'triple';
  totalFrames: number;
  cooldownFrames: number;
  energyGain: number;
  invulnFrames?: [number, number];
  armorFrames?: [number, number];
  animId: string;
  vfxStyle: SkillVfxStyle;
  sfxKey: SkillSfxKey;
  fxColor: string;
  /** Hit-confirm cancel window (frames): on hit, may cancel into listed
   *  skills during [start,end] instead of waiting out totalFrames. */
  cancelWindow?: { start: number; end: number; into: SkillSequenceId[] };
  /** Hold any skill button at holdFrame to charge (max +maxFrames); projectile damage/radius scale. */
  charge?: { holdFrame: number; maxFrames: number };
  /** During frames, incoming projectiles are reflected back or blocked. */
  projectileGuard?: { frames: [number, number]; mode: 'reflect' | 'block'; radius: number };
  lunges: SkillLungeDef[];
  hitboxes: SkillHitboxDef[];
  projectiles: SkillProjectileDef[];
}
