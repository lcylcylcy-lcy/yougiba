import { IndependentSkillDef, SkillSequenceId } from '../core/skillTypes';

/**
 * 青鬼（Aooni）15 種完全獨立技能資料庫（218FS 新角色）
 * 定位：突進壓制——傷害比酪梨略低、出招更快、冷卻更短、只有衝撞/撲擊/瞬移帶位移，
 * 奶蛋投射物 shape='orb' + gravityScale + maxBounces 地面彈跳追人。
 * 第1部重做（卡比原則）：每招機制真不同、預備→出招→收招、特效小而準不擋角色；
 * 黏臉/凝視減速、絆倒跪地、反射/擋彈、推擠、蓄力貫穿皆落 sim。
 * 15 招專屬 sfx；qualityStatus=needs_rework 待視覺驗收。
 * 圖示一一對應 /public/assets/skills/aooni/{skillId}.png
 */
export const AOONI_SKILLS: Record<SkillSequenceId, IndependentSkillDef> = {
  '1': {
    id: '1', code: 'AOONI_1', label: '奶蛋彈射',
    summary: '把奶蛋甩出去沿地面彈跳封路，虛線先畫出彈道，黏臉讓人慢下來。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/1.png`, attackType: '彈跳投射', rangeLabel: '遠距離・地面',
    category: 'single', totalFrames: 26, cooldownFrames: 20, energyGain: 7,
    cancelWindow: { start: 14, end: 26, into: ['2', '12', '13'] }, // 奶蛋起手→衝撞/打小腿/鬼爪追擊
    animId: 'aooni_naidan_bounce', vfxStyle: 'aooni_naidan_bounce', sfxKey: 'aooni_naidan_bounce', qualityStatus: 'needs_rework', designNote: '小蛋原圖+虛線預判+黏臉減速1秒，彈跳封路', fxColor: '#2dd4bf',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [],
    projectiles: [{ spawnFrame: 10, offsetX: 1.0, offsetY: 0.95, speedX: 15, speedY: 4.6, radius: 0.52, lifeFrames: 95, damage: 8, knockbackBase: 5.6, knockbackScaling: 0.38, angleDeg: 24, hitstun: 17, hitstop: 4, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.85, maxBounces: 3, restitution: 0.82, effect: { kind: 'slow', frames: 60 } }],
  },
  '2': {
    id: '2', code: 'AOONI_2', label: '青鬼衝撞',
    summary: '本體原地奸笑，只派一隻小青鬼分身衝出去騙位，衝到才咬。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/2.png`, attackType: '霸體突進', rangeLabel: '中距離',
    category: 'single', totalFrames: 28, cooldownFrames: 28, energyGain: 9,
    cancelWindow: { start: 16, end: 28, into: ['12', '13', '3'] }, // 衝撞命中→打小腿浮空/鬼爪/奸笑
    armorFrames: [3, 16],
    animId: 'aooni_oni_dash', vfxStyle: 'aooni_oni_dash', sfxKey: 'aooni_oni_dash', qualityStatus: 'needs_rework', designNote: '假身投射物騙位，本體不動奸笑', fxColor: '#14b8a6',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [],
    projectiles: [{ spawnFrame: 12, offsetX: 0.9, offsetY: 0.85, speedX: 16.5, speedY: 0, radius: 0.72, lifeFrames: 34, damage: 11, knockbackBase: 10.4, knockbackScaling: 0.88, angleDeg: 38, hitstun: 21, hitstop: 6, color: '#14b8a6', shape: 'orb', visualVariant: 'aooni_clone' }],
  },
  '3': {
    id: '3', code: 'AOONI_3', label: '奸笑',
    summary: '眼睛從地面一顆顆冒出來盯著人，被盯住的人腳步變慢。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/3.png`, attackType: '音波反擊', rangeLabel: '周身中距',
    category: 'single', totalFrames: 34, cooldownFrames: 44, energyGain: 12,
    cancelWindow: { start: 18, end: 30, into: ['1', '23'] }, // 奸笑震開→奶蛋/雷鳴突刺
    armorFrames: [2, 16],
    animId: 'aooni_sly_laugh_guard', vfxStyle: 'aooni_sly_laugh_guard', sfxKey: 'aooni_sly_laugh_guard', qualityStatus: 'needs_rework', designNote: '地面凝視眼+減速壓制，不用大頭', fxColor: '#a855f7',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [{ id: 'ao3_wave', offsetX: 0, offsetY: 0.75, radius: 2.05, activeStart: 14, activeEnd: 26, damage: 7, knockbackBase: 6.2, knockbackScaling: 0.42, angleDeg: 22, hitstun: 16, hitstop: 4, shieldDamage: 10, fxColor: '#a855f7', impact: 'medium', effect: { kind: 'slow', frames: 95 } }],
    projectiles: [],
  },
  '12': {
    id: '12', code: 'AOONI_12', label: '許光漢打小腿',
    summary: '鬼手從地面伸出來只拍小腿，拍中直接跪地喊痛。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/12.png`, attackType: '低掃滑鏟', rangeLabel: '中距離・下段',
    category: 'double', totalFrames: 30, cooldownFrames: 56, energyGain: 13,
    cancelWindow: { start: 16, end: 30, into: ['23', '13', '312'] }, // 打小腿浮空→雷鳴突刺對空/鬼爪/交叉終結
    armorFrames: [3, 10],
    animId: 'aooni_calf_kick', vfxStyle: 'aooni_calf_kick', sfxKey: 'aooni_calf_kick', qualityStatus: 'needs_rework', designNote: '地面鬼手低段絆倒，拍中跪地', fxColor: '#0d9488',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [{ id: 'ao12_calf', offsetX: 1.75, offsetY: 0.32, radius: 1.05, activeStart: 15, activeEnd: 21, damage: 11, knockbackBase: 7.4, knockbackScaling: 0.55, angleDeg: 16, hitstun: 30, hitstop: 7, shieldDamage: 14, fxColor: '#0d9488', impact: 'heavy', effect: { kind: 'trip', frames: 38 } }],
    projectiles: [],
  },
  '21': {
    id: '21', code: 'AOONI_21', label: '奶蛋環繞',
    summary: '三顆奶蛋繞著青鬼護駕，還能把飛來的投射物擋掉。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/21.png`, attackType: '環繞攻防', rangeLabel: '周身中距',
    category: 'double', totalFrames: 32, cooldownFrames: 60, energyGain: 13,
    cancelWindow: { start: 20, end: 32, into: ['2', '31'] }, // 環繞壓制→衝撞/撲擊
    projectileGuard: { frames: [6, 27], mode: 'block', radius: 1.95 },
    animId: 'aooni_naidan_orbit', vfxStyle: 'aooni_naidan_orbit', sfxKey: 'aooni_naidan_orbit', qualityStatus: 'needs_rework', designNote: '小蛋環繞護衛+擋投射物', fxColor: '#8b5cf6',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [
      { id: 'ao21_l', offsetX: -1.4, offsetY: 1.0, radius: 0.8, activeStart: 6, activeEnd: 24, damage: 9, knockbackBase: 9.0, knockbackScaling: 0.78, angleDeg: 130, hitstun: 18, hitstop: 5, shieldDamage: 12, fxColor: '#facc15', impact: 'medium' },
      { id: 'ao21_r', offsetX: 1.4, offsetY: 1.0, radius: 0.8, activeStart: 6, activeEnd: 24, damage: 9, knockbackBase: 9.0, knockbackScaling: 0.78, angleDeg: 50, hitstun: 18, hitstop: 5, shieldDamage: 12, fxColor: '#facc15', impact: 'medium' },
    ],
    projectiles: [],
  },
  '13': {
    id: '13', code: 'AOONI_13', label: '鬼爪撕裂',
    summary: '先聽到撕裂聲，三道細爪痕才遲一步顯形切過來。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/13.png`, attackType: '中距爪擊', rangeLabel: '中遠距離',
    category: 'double', totalFrames: 30, cooldownFrames: 56, energyGain: 13,
    cancelWindow: { start: 16, end: 30, into: ['31', '23', '312'] }, // 鬼爪→撲擊/突刺/交叉
    animId: 'aooni_oni_claw', vfxStyle: 'aooni_oni_claw', sfxKey: 'aooni_oni_claw', qualityStatus: 'needs_rework', designNote: '延遲顯形細爪痕', fxColor: '#5eead4',
    lunges: [], // Smash: stationary cast,
    hitboxes: [{ id: 'ao13_claw', offsetX: 2.25, offsetY: 1.15, radius: 1.25, activeStart: 17, activeEnd: 22, damage: 12, knockbackBase: 10.8, knockbackScaling: 0.88, angleDeg: 42, hitstun: 21, hitstop: 6, shieldDamage: 14, fxColor: '#5eead4', impact: 'heavy' }],
    projectiles: [],
  },
  '31': {
    id: '31', code: 'AOONI_31', label: '陰森撲擊',
    summary: '小門開一條縫，青鬼探頭出來咬一口就縮回去。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/31.png`, attackType: '飛撲壓制', rangeLabel: '中距離',
    category: 'double', totalFrames: 32, cooldownFrames: 62, energyGain: 14,
    cancelWindow: { start: 20, end: 32, into: ['3', '132'] }, // 撲擊壓倒→奸笑/奶蛋爆裂
    armorFrames: [3, 14],
    animId: 'aooni_eerie_pounce', vfxStyle: 'aooni_eerie_pounce', sfxKey: 'aooni_eerie_pounce', qualityStatus: 'needs_rework', designNote: '門縫探頭偷襲咬合', fxColor: '#6d28d9',
    lunges: [{ frame: 14, vx: 7 }],
    hitboxes: [{ id: 'ao31_pounce', offsetX: 1.85, offsetY: 0.95, radius: 1.05, activeStart: 16, activeEnd: 23, damage: 14, knockbackBase: 12.2, knockbackScaling: 0.95, angleDeg: 48, hitstun: 24, hitstop: 8, shieldDamage: 18, fxColor: '#6d28d9', impact: 'heavy' }],
    projectiles: [],
  },
  '23': {
    id: '23', code: 'AOONI_23', label: '雷鳴突刺',
    summary: '按住蓄力，金雷越蓄越粗，放開一線貫穿。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/23.png`, attackType: '對空突刺', rangeLabel: '中・高空',
    category: 'double', totalFrames: 32, cooldownFrames: 64, energyGain: 14,
    cancelWindow: { start: 20, end: 32, into: ['32', '312'] }, // 突刺挑空→天花板墜落/交叉
    animId: 'aooni_thunder_thrust', vfxStyle: 'aooni_thunder_thrust', sfxKey: 'aooni_thunder_thrust', qualityStatus: 'needs_rework', designNote: '按住蓄力細金雷貫穿', fxColor: '#99f6e4',
    charge: { holdFrame: 10, maxFrames: 26 },
    lunges: [{ frame: 12, vx: 4, vy: 8, overrideY: true }],
    hitboxes: [],
    projectiles: [{ spawnFrame: 14, offsetX: 1.0, offsetY: 1.25, speedX: 23, speedY: 9.5, radius: 0.62, lifeFrames: 42, damage: 16, knockbackBase: 14.5, knockbackScaling: 1.15, angleDeg: 72, hitstun: 24, hitstop: 7, color: '#facc15', shape: 'bolt', visualVariant: 'aooni_bolt', pierce: true }],
  },
  '32': {
    id: '32', code: 'AOONI_32', label: '天花板墜落',
    summary: '影子先在地上擴大預警，青鬼才從天花板墜落砸下。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/32.png`, attackType: '空中墜砸', rangeLabel: '中遠・廣域',
    category: 'double', totalFrames: 36, cooldownFrames: 70, energyGain: 15,
    cancelWindow: { start: 28, end: 36, into: ['3', '123'] }, // 墜砸→奸笑/迴廊
    armorFrames: [4, 17],
    animId: 'aooni_ceiling_drop', vfxStyle: 'aooni_ceiling_drop', sfxKey: 'aooni_ceiling_drop', qualityStatus: 'needs_rework', designNote: '影子預警落點墜砸', fxColor: '#7c3aed',
    lunges: [{ frame: 3, vx: 2, vy: 14, overrideY: true }, { frame: 14, vx: 14, vy: -21, overrideY: true }],
    hitboxes: [{ id: 'ao32_drop', offsetX: 0.5, offsetY: 0.55, radius: 1.65, activeStart: 22, activeEnd: 29, damage: 16, knockbackBase: 13.6, knockbackScaling: 0.98, angleDeg: 64, hitstun: 26, hitstop: 8, shieldDamage: 20, fxColor: '#7c3aed', impact: 'heavy' }],
    projectiles: [],
  },
  '123': {
    id: '123', code: 'AOONI_123', label: '奸笑迴廊',
    summary: '兩側小門輪流打開，笑聲一波波把人往外推。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/123.png`, attackType: '聚怪旋渦', rangeLabel: '廣範圍',
    category: 'triple', totalFrames: 42, cooldownFrames: 148, energyGain: 20,
    cancelWindow: { start: 32, end: 42, into: ['321'] }, // 迴廊甩飛→降臨終結
    armorFrames: [4, 24],
    animId: 'aooni_laugh_corridor', vfxStyle: 'aooni_laugh_corridor', sfxKey: 'aooni_laugh_corridor', qualityStatus: 'needs_rework', designNote: '雙門笑聲推擠控場', fxColor: '#2dd4bf',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [
      { id: 'ao123_push1', offsetX: 0, offsetY: 1.0, radius: 2.2, activeStart: 12, activeEnd: 19, damage: 6, knockbackBase: 8.5, knockbackScaling: 0.5, angleDeg: 12, hitstun: 15, hitstop: 4, shieldDamage: 10, fxColor: '#2dd4bf', impact: 'medium', effect: { kind: 'push', frames: 0 } },
      { id: 'ao123_push2', offsetX: 0, offsetY: 1.1, radius: 2.45, activeStart: 26, activeEnd: 34, damage: 13, knockbackBase: 13.2, knockbackScaling: 1.05, angleDeg: 24, hitstun: 24, hitstop: 8, shieldDamage: 17, fxColor: '#a855f7', impact: 'heavy', effect: { kind: 'push', frames: 0 } },
    ],
    projectiles: [],
  },
  '132': {
    id: '132', code: 'AOONI_132', label: '奶蛋爆裂',
    summary: '奶蛋膨脹抖動一拍後爆開，範圍小、擊飛大。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/132.png`, attackType: '放射爆裂', rangeLabel: '廣範圍',
    category: 'triple', totalFrames: 40, cooldownFrames: 146, energyGain: 20,
    armorFrames: [3, 16],
    animId: 'aooni_naidan_burst', vfxStyle: 'aooni_naidan_burst', sfxKey: 'aooni_naidan_burst', qualityStatus: 'needs_rework', designNote: '定時膨脹爆彈，小範圍大擊飛', fxColor: '#c084fc',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [{ id: 'ao132_burst', offsetX: 0.9, offsetY: 0.95, radius: 1.85, activeStart: 24, activeEnd: 30, damage: 19, knockbackBase: 16.2, knockbackScaling: 1.34, angleDeg: 48, hitstun: 30, hitstop: 10, shieldDamage: 22, fxColor: '#c084fc', impact: 'super' }],
    projectiles: [],
  },
  '213': {
    id: '213', code: 'AOONI_213', label: '青鬼結界',
    summary: '小穹頂只罩住自己，飛來的投射物會被反彈回去。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/213.png`, attackType: '絕對防禦', rangeLabel: '周身廣域',
    category: 'triple', totalFrames: 44, cooldownFrames: 144, energyGain: 20,
    invulnFrames: [2, 20],
    projectileGuard: { frames: [2, 26], mode: 'reflect', radius: 2.05 },
    animId: 'aooni_oni_barrier', vfxStyle: 'aooni_oni_barrier', sfxKey: 'aooni_oni_barrier', qualityStatus: 'needs_rework', designNote: '小結界反射投射物', fxColor: '#14b8a6',
    lunges: [], // 結界原地
    hitboxes: [{ id: 'ao213_dome', offsetX: 0, offsetY: 1.05, radius: 1.95, activeStart: 28, activeEnd: 35, damage: 18, knockbackBase: 12.8, knockbackScaling: 1.05, angleDeg: 44, hitstun: 24, hitstop: 8, shieldDamage: 17, fxColor: '#14b8a6', impact: 'heavy', effect: { kind: 'push', frames: 0 } }],
    projectiles: [],
  },
  '231': {
    id: '231', code: 'AOONI_231', label: '三連奶蛋',
    summary: '三顆奶蛋以不同高度彈跳封鎖高低兩條線。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/231.png`, attackType: '連發彈跳砲', rangeLabel: '全距離・地面',
    category: 'triple', totalFrames: 42, cooldownFrames: 150, energyGain: 19,
    cancelWindow: { start: 28, end: 42, into: ['2', '312'] }, // 三連封線→衝撞/交叉
    animId: 'aooni_triple_naidan', vfxStyle: 'aooni_triple_naidan', sfxKey: 'aooni_triple_naidan', qualityStatus: 'needs_rework', designNote: '三蛋高低彈跳封路', fxColor: '#a855f7',
    lunges: [], // Smash: stationary cast, player walks into range,
    hitboxes: [],
    projectiles: [
      { spawnFrame: 8, offsetX: 1.2, offsetY: 1.35, speedX: 14.5, speedY: 9.5, radius: 0.5, lifeFrames: 85, damage: 9, knockbackBase: 9.0, knockbackScaling: 0.78, angleDeg: 44, hitstun: 17, hitstop: 5, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.8, maxBounces: 3, restitution: 0.82, effect: { kind: 'slow', frames: 32 } },
      { spawnFrame: 15, offsetX: 1.3, offsetY: 1.25, speedX: 16.5, speedY: 5.2, radius: 0.55, lifeFrames: 85, damage: 10, knockbackBase: 9.8, knockbackScaling: 0.84, angleDeg: 47, hitstun: 19, hitstop: 5, color: '#fde047', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.8, maxBounces: 3, restitution: 0.82 },
      { spawnFrame: 22, offsetX: 1.4, offsetY: 1.15, speedX: 19, speedY: 1.4, radius: 0.6, lifeFrames: 85, damage: 12, knockbackBase: 11.4, knockbackScaling: 0.98, angleDeg: 50, hitstun: 22, hitstop: 6, color: '#eab308', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.8, maxBounces: 2, restitution: 0.8 },
    ],
  },
  '312': {
    id: '312', code: 'AOONI_312', label: '鬼影交叉',
    summary: '青鬼瞬移到對面交叉斬，原地只留殘影。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/312.png`, attackType: '交叉爪擊', rangeLabel: '中遠距離',
    category: 'triple', totalFrames: 42, cooldownFrames: 140, energyGain: 21,
    cancelWindow: { start: 30, end: 42, into: ['321'] }, // 交叉→降臨終結
    armorFrames: [5, 18],
    animId: 'aooni_ghost_cross', vfxStyle: 'aooni_ghost_cross', sfxKey: 'aooni_ghost_cross', qualityStatus: 'needs_rework', designNote: '瞬移換位交叉，殘影留原地', fxColor: '#0d9488',
    lunges: [{ frame: 12, vx: 3, blinkX: 4.6 }],
    hitboxes: [
      { id: 'ao312_c1', offsetX: 0.4, offsetY: 1.15, radius: 1.45, activeStart: 13, activeEnd: 19, damage: 10, knockbackBase: 6.4, knockbackScaling: 0.36, angleDeg: 46, hitstun: 19, hitstop: 6, shieldDamage: 16, fxColor: '#0d9488', impact: 'heavy' },
      { id: 'ao312_c2', offsetX: -0.5, offsetY: 1.15, radius: 1.8, activeStart: 22, activeEnd: 30, damage: 17, knockbackBase: 15.2, knockbackScaling: 1.3, angleDeg: 52, hitstun: 31, hitstop: 11, shieldDamage: 27, fxColor: '#a855f7', impact: 'super' },
    ],
    projectiles: [],
  },
  '321': {
    id: '321', code: 'AOONI_321', label: '青鬼降臨・終',
    summary: '小血月掛在背景，巨青鬼只露頭咬下終結一口。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/321.png`, attackType: '終極爆發', rangeLabel: '全範圍',
    category: 'triple', totalFrames: 46, cooldownFrames: 155, energyGain: 22,
    armorFrames: [3, 22],
    animId: 'aooni_descent_ult', vfxStyle: 'aooni_descent_ult', sfxKey: 'aooni_descent_ult', qualityStatus: 'needs_rework', designNote: '背景小血月+露頭咬合終結', fxColor: '#c084fc',
    lunges: [{ frame: 4, vx: 0, vy: 7, overrideY: true }, { frame: 16, vx: 10, vy: -4, overrideY: true }],
    hitboxes: [{ id: 'ao321_ult', offsetX: 1.55, offsetY: 1.05, radius: 1.85, activeStart: 22, activeEnd: 31, damage: 23, knockbackBase: 16.4, knockbackScaling: 1.4, angleDeg: 52, hitstun: 34, hitstop: 12, shieldDamage: 26, fxColor: '#c084fc', impact: 'super' }],
    projectiles: [],
  },
};
