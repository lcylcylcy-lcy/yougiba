import { IndependentSkillDef, SkillSequenceId } from '../core/skillTypes';

/**
 * 青鬼（Aooni）15 種完全獨立技能資料庫（218FS 新角色）
 * 定位：突進壓制——傷害比酪梨略低、出招更快、冷卻更短、lunges 多（vx≤17 第四輪上限），
 * 奶蛋投射物 shape='orb' + gravityScale + maxBounces 地面彈跳追人。
 * 第1部獨立製作：aooniVfx.ts 逐招實體建模（禁用 fs218VfxEngine 模板）；
 * 15 招專屬 sfx；qualityStatus=needs_rework 待視覺驗收。
 * 圖示一一對應 /public/assets/skills/aooni/{skillId}.png
 */
export const AOONI_SKILLS: Record<SkillSequenceId, IndependentSkillDef> = {
  '1': {
    id: '1', code: 'AOONI_1', label: '奶蛋彈射',
    summary: '把奶蛋當彈力球甩出去，黃蛋在地面連跳三下追著對手的小腿跑，綠眼睛還盯著人看。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/1.png`, attackType: '彈跳投射', rangeLabel: '遠距離・地面',
    category: 'single', totalFrames: 26, cooldownFrames: 20, energyGain: 7,
    cancelWindow: { start: 14, end: 26, into: ['2', '12', '13'] }, // 奶蛋起手→衝撞/打小腿/鬼爪追擊
    animId: 'aooni_naidan_bounce', vfxStyle: 'aooni_naidan_bounce', sfxKey: 'aooni_naidan_bounce', qualityStatus: 'needs_rework', designNote: '第1部實體建模：奶蛋拋物彈跳軌跡+青綠殘影；專屬音效，待 li 驗收', fxColor: '#2dd4bf',
    lunges: [{ frame: 6, vx: 5 }],
    hitboxes: [],
    projectiles: [{ spawnFrame: 8, offsetX: 1.1, offsetY: 1.15, speedX: 16, speedY: 5, radius: 0.55, lifeFrames: 90, damage: 8, knockbackBase: 6.8, knockbackScaling: 0.45, angleDeg: 30, hitstun: 26, hitstop: 5, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.85, maxBounces: 3, restitution: 0.82 }],
  },
  '2': {
    id: '2', code: 'AOONI_2', label: '青鬼衝撞',
    summary: '青鬼低頭亮角全速衝撞，陰森森地貼臉壓制，不給對手喘氣的距離。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/2.png`, attackType: '霸體突進', rangeLabel: '中距離',
    category: 'single', totalFrames: 28, cooldownFrames: 28, energyGain: 9,
    cancelWindow: { start: 16, end: 28, into: ['12', '13', '3'] }, // 衝撞命中→打小腿浮空/鬼爪/奸笑
    armorFrames: [3, 16],
    animId: 'aooni_oni_dash', vfxStyle: 'aooni_oni_dash', sfxKey: 'aooni_oni_dash', qualityStatus: 'needs_rework', designNote: '第1部實體建模：青綠速度線+鬼角殘影突進；專屬音效，待 li 驗收', fxColor: '#14b8a6',
    lunges: [{ frame: 4, vx: 17, vy: 1, overrideY: true }],
    hitboxes: [{ id: 'ao2_dash', offsetX: 0.55, offsetY: 1.05, radius: 1.5, activeStart: 4, activeEnd: 18, damage: 11, knockbackBase: 10.6, knockbackScaling: 0.9, angleDeg: 40, hitstun: 20, hitstop: 6, shieldDamage: 15, fxColor: '#14b8a6', impact: 'heavy' }],
    projectiles: [],
  },
  '3': {
    id: '3', code: 'AOONI_3', label: '奸笑',
    summary: '青鬼咧嘴奸笑，笑聲化成紫色音波一圈圈震開逼近的人，聽了背脊發涼。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/3.png`, attackType: '音波反擊', rangeLabel: '周身中距',
    category: 'single', totalFrames: 30, cooldownFrames: 40, energyGain: 12,
    cancelWindow: { start: 18, end: 30, into: ['1', '23'] }, // 奸笑震開→奶蛋/雷鳴突刺
    armorFrames: [2, 16],
    animId: 'aooni_sly_laugh_guard', vfxStyle: 'aooni_sly_laugh_guard', sfxKey: 'aooni_sly_laugh_guard', qualityStatus: 'needs_rework', designNote: '第1部實體建模：奸笑音波環擴散+紫色護罩反擊；專屬音效，待 li 驗收', fxColor: '#a855f7',
    lunges: [{ frame: 12, vx: 4 }],
    hitboxes: [{ id: 'ao3_wave', offsetX: 0, offsetY: 1.0, radius: 2.4, activeStart: 10, activeEnd: 20, damage: 13, knockbackBase: 12.0, knockbackScaling: 1.0, angleDeg: 66, hitstun: 23, hitstop: 7, shieldDamage: 19, fxColor: '#a855f7', impact: 'heavy' }],
    projectiles: [],
  },
  '12': {
    id: '12', code: 'AOONI_12', label: '許光漢打小腿',
    summary: '218FS 經典招式：貼地滑鏟專打小腿，對手還沒反應過來就先跳起來喊痛。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/12.png`, attackType: '低掃滑鏟', rangeLabel: '中距離・下段',
    category: 'double', totalFrames: 30, cooldownFrames: 56, energyGain: 13,
    cancelWindow: { start: 16, end: 30, into: ['23', '13', '312'] }, // 打小腿浮空→雷鳴突刺對空/鬼爪/交叉終結
    armorFrames: [3, 10],
    animId: 'aooni_calf_kick', vfxStyle: 'aooni_calf_kick', sfxKey: 'aooni_calf_kick', qualityStatus: 'needs_rework', designNote: '第1部實體建模：貼地低掃衝擊環+小腿高度爆點；專屬音效，待 li 驗收', fxColor: '#0d9488',
    lunges: [{ frame: 4, vx: 15, vy: 0, overrideY: true }],
    hitboxes: [{ id: 'ao12_calf', offsetX: 1.4, offsetY: 0.35, radius: 1.9, activeStart: 8, activeEnd: 18, damage: 13, knockbackBase: 10.2, knockbackScaling: 0.8, angleDeg: 72, hitstun: 30, hitstop: 7, shieldDamage: 18, fxColor: '#0d9488', impact: 'heavy' }],
    projectiles: [],
  },
  '21': {
    id: '21', code: 'AOONI_21', label: '奶蛋環繞',
    summary: '三顆奶蛋繞著青鬼轉圈圈護駕，誰靠近就被蛋殼敲誰，邊轉邊往前壓。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/21.png`, attackType: '環繞攻防', rangeLabel: '周身中距',
    category: 'double', totalFrames: 32, cooldownFrames: 60, energyGain: 13,
    cancelWindow: { start: 20, end: 32, into: ['2', '31'] }, // 環繞壓制→衝撞/撲擊
    animId: 'aooni_naidan_orbit', vfxStyle: 'aooni_naidan_orbit', sfxKey: 'aooni_naidan_orbit', qualityStatus: 'needs_rework', designNote: '第1部實體建模：三顆奶蛋軌道環繞+青紫軌跡；專屬音效，待 li 驗收', fxColor: '#8b5cf6',
    lunges: [{ frame: 5, vx: 6 }],
    hitboxes: [
      { id: 'ao21_l', offsetX: -1.7, offsetY: 1.1, radius: 1.25, activeStart: 6, activeEnd: 24, damage: 9, knockbackBase: 9.0, knockbackScaling: 0.78, angleDeg: 130, hitstun: 18, hitstop: 5, shieldDamage: 12, fxColor: '#facc15', impact: 'medium' },
      { id: 'ao21_r', offsetX: 1.7, offsetY: 1.1, radius: 1.25, activeStart: 6, activeEnd: 24, damage: 9, knockbackBase: 9.0, knockbackScaling: 0.78, angleDeg: 50, hitstun: 18, hitstop: 5, shieldDamage: 12, fxColor: '#facc15', impact: 'medium' },
    ],
    projectiles: [],
  },
  '13': {
    id: '13', code: 'AOONI_13', label: '鬼爪撕裂',
    summary: '青鬼伸長鬼爪隔空撕裂，三道青綠爪痕撕開空氣，順勢往前踏一步追擊。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/13.png`, attackType: '中距爪擊', rangeLabel: '中遠距離',
    category: 'double', totalFrames: 30, cooldownFrames: 56, energyGain: 13,
    cancelWindow: { start: 16, end: 30, into: ['31', '23', '312'] }, // 鬼爪→撲擊/突刺/交叉
    animId: 'aooni_oni_claw', vfxStyle: 'aooni_oni_claw', sfxKey: 'aooni_oni_claw', qualityStatus: 'needs_rework', designNote: '第1部實體建模：三道鬼爪弧光橫掃+踏步追擊；專屬音效，待 li 驗收', fxColor: '#5eead4',
    lunges: [{ frame: 6, vx: 11 }],
    hitboxes: [{ id: 'ao13_claw', offsetX: 2.4, offsetY: 1.25, radius: 1.8, activeStart: 8, activeEnd: 18, damage: 12, knockbackBase: 10.8, knockbackScaling: 0.88, angleDeg: 42, hitstun: 20, hitstop: 6, shieldDamage: 14, fxColor: '#5eead4', impact: 'heavy' }],
    projectiles: [],
  },
  '31': {
    id: '31', code: 'AOONI_31', label: '陰森撲擊',
    summary: '教室燈一暗，青鬼陰森森地從死角撲出來壓倒對手，奸笑聲先到、人後到。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/31.png`, attackType: '飛撲壓制', rangeLabel: '中距離',
    category: 'double', totalFrames: 32, cooldownFrames: 62, energyGain: 14,
    cancelWindow: { start: 20, end: 32, into: ['3', '132'] }, // 撲擊壓倒→奸笑/奶蛋爆裂
    armorFrames: [3, 14],
    animId: 'aooni_eerie_pounce', vfxStyle: 'aooni_eerie_pounce', sfxKey: 'aooni_eerie_pounce', qualityStatus: 'needs_rework', designNote: '第1部實體建模：陰森紫影飛撲+落地壓制衝擊；專屬音效，待 li 驗收', fxColor: '#6d28d9',
    lunges: [{ frame: 5, vx: 14, vy: 6, overrideY: true }, { frame: 13, vx: 10, vy: -12, overrideY: true }],
    hitboxes: [{ id: 'ao31_pounce', offsetX: 1.4, offsetY: 0.8, radius: 2.2, activeStart: 11, activeEnd: 20, damage: 15, knockbackBase: 12.8, knockbackScaling: 0.98, angleDeg: 55, hitstun: 25, hitstop: 8, shieldDamage: 21, fxColor: '#6d28d9', impact: 'heavy' }],
    projectiles: [],
  },
  '23': {
    id: '23', code: 'AOONI_23', label: '雷鳴突刺',
    summary: '青鬼蹬地沖天突刺，爪尖帶著雷鳴般的爆響，把跳起來的對手直接戳下來。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/23.png`, attackType: '對空突刺', rangeLabel: '中・高空',
    category: 'double', totalFrames: 32, cooldownFrames: 64, energyGain: 14,
    cancelWindow: { start: 20, end: 32, into: ['32', '312'] }, // 突刺挑空→天花板墜落/交叉
    animId: 'aooni_thunder_thrust', vfxStyle: 'aooni_thunder_thrust', sfxKey: 'aooni_thunder_thrust', qualityStatus: 'needs_rework', designNote: '第1部實體建模：沖天爪刺+青紫雷光柱；專屬音效，待 li 驗收', fxColor: '#99f6e4',
    lunges: [{ frame: 4, vx: 7, vy: 16.5, overrideY: true }],
    hitboxes: [{ id: 'ao23_thrust', offsetX: 1.1, offsetY: 1.9, radius: 1.9, activeStart: 8, activeEnd: 20, damage: 14, knockbackBase: 12.6, knockbackScaling: 1.04, angleDeg: 82, hitstun: 24, hitstop: 7, shieldDamage: 18, fxColor: '#99f6e4', impact: 'heavy' }],
    projectiles: [],
  },
  '32': {
    id: '32', code: 'AOONI_32', label: '天花板墜落',
    summary: '青鬼爬上天花板陰森地倒吊著，找準時機整隻墜落砸下來，教室地板都震一下。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/32.png`, attackType: '空中墜砸', rangeLabel: '中遠・廣域',
    category: 'double', totalFrames: 36, cooldownFrames: 70, energyGain: 15,
    cancelWindow: { start: 28, end: 36, into: ['3', '123'] }, // 墜砸→奸笑/迴廊
    armorFrames: [4, 17],
    animId: 'aooni_ceiling_drop', vfxStyle: 'aooni_ceiling_drop', sfxKey: 'aooni_ceiling_drop', qualityStatus: 'needs_rework', designNote: '第1部實體建模：天花板倒吊墜落+紫色震坑裂環；專屬音效，待 li 驗收', fxColor: '#7c3aed',
    lunges: [{ frame: 3, vx: 2, vy: 14, overrideY: true }, { frame: 14, vx: 14, vy: -21, overrideY: true }],
    hitboxes: [{ id: 'ao32_drop', offsetX: 0.5, offsetY: 0.6, radius: 2.7, activeStart: 20, activeEnd: 28, damage: 16, knockbackBase: 13.6, knockbackScaling: 0.98, angleDeg: 64, hitstun: 26, hitstop: 8, shieldDamage: 23, fxColor: '#7c3aed', impact: 'heavy' }],
    projectiles: [],
  },
  '123': {
    id: '123', code: 'AOONI_123', label: '奸笑迴廊',
    summary: '奸笑聲在迴廊裡來回反射成紫色旋渦，把人吸進來聽個夠，再笑著甩飛出去。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/123.png`, attackType: '聚怪旋渦', rangeLabel: '廣範圍',
    category: 'triple', totalFrames: 42, cooldownFrames: 148, energyGain: 20,
    cancelWindow: { start: 32, end: 42, into: ['321'] }, // 迴廊甩飛→降臨終結
    armorFrames: [4, 24],
    animId: 'aooni_laugh_corridor', vfxStyle: 'aooni_laugh_corridor', sfxKey: 'aooni_laugh_corridor', qualityStatus: 'needs_rework', designNote: '第1部實體建模：奸笑音波螺旋迴廊+吸捲甩飛；專屬音效，待 li 驗收', fxColor: '#2dd4bf',
    lunges: [{ frame: 5, vx: 13, vy: 2, overrideY: true }],
    hitboxes: [
      { id: 'ao123_suck', offsetX: 0, offsetY: 1.2, radius: 2.4, activeStart: 5, activeEnd: 16, damage: 8, knockbackBase: 4.6, knockbackScaling: 0.22, angleDeg: 78, hitstun: 15, hitstop: 4, shieldDamage: 11, fxColor: '#2dd4bf', impact: 'medium' },
      { id: 'ao123_fling', offsetX: 0, offsetY: 1.6, radius: 3.0, activeStart: 20, activeEnd: 31, damage: 17, knockbackBase: 15.0, knockbackScaling: 1.26, angleDeg: 66, hitstun: 30, hitstop: 10, shieldDamage: 23, fxColor: '#a855f7', impact: 'super' },
    ],
    projectiles: [],
  },
  '132': {
    id: '132', code: 'AOONI_132', label: '奶蛋爆裂',
    summary: '青鬼捏爆一顆灌滿鬼氣的奶蛋，蛋殼碎片混著紫煙四散，碎蛋還會在地上彈。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/132.png`, attackType: '放射爆裂', rangeLabel: '廣範圍',
    category: 'triple', totalFrames: 40, cooldownFrames: 146, energyGain: 20,
    armorFrames: [3, 16],
    animId: 'aooni_naidan_burst', vfxStyle: 'aooni_naidan_burst', sfxKey: 'aooni_naidan_burst', qualityStatus: 'needs_rework', designNote: '第1部實體建模：奶蛋壓縮爆裂+蛋殼碎片放射；專屬音效，待 li 驗收', fxColor: '#c084fc',
    lunges: [{ frame: 6, vx: 5 }],
    hitboxes: [{ id: 'ao132_burst', offsetX: 0, offsetY: 1.3, radius: 3.1, activeStart: 12, activeEnd: 23, damage: 19, knockbackBase: 14.8, knockbackScaling: 1.26, angleDeg: 50, hitstun: 30, hitstop: 10, shieldDamage: 25, fxColor: '#c084fc', impact: 'super' }],
    projectiles: [
      { spawnFrame: 13, offsetX: 1.0, offsetY: 1.2, speedX: 18, speedY: 5, radius: 0.45, lifeFrames: 60, damage: 7, knockbackBase: 7.6, knockbackScaling: 0.65, angleDeg: 38, hitstun: 15, hitstop: 4, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.7, maxBounces: 2, restitution: 0.8 },
      { spawnFrame: 13, offsetX: -1.0, offsetY: 1.2, speedX: -18, speedY: 5, radius: 0.45, lifeFrames: 60, damage: 7, knockbackBase: 7.6, knockbackScaling: 0.65, angleDeg: 142, hitstun: 15, hitstop: 4, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.7, maxBounces: 2, restitution: 0.8 },
    ],
  },
  '213': {
    id: '213', code: 'AOONI_213', label: '青鬼結界',
    summary: '青鬼張開陰森結界穹頂，攻擊全被擋在外面，結界收束時還把近身的人震退。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/213.png`, attackType: '絕對防禦', rangeLabel: '周身廣域',
    category: 'triple', totalFrames: 44, cooldownFrames: 144, energyGain: 20,
    invulnFrames: [2, 20],
    animId: 'aooni_oni_barrier', vfxStyle: 'aooni_oni_barrier', sfxKey: 'aooni_oni_barrier', qualityStatus: 'needs_rework', designNote: '第1部實體建模：青紫結界穹頂無敵+收束震退；專屬音效，待 li 驗收', fxColor: '#14b8a6',
    lunges: [],
    hitboxes: [{ id: 'ao213_dome', offsetX: 0, offsetY: 1.2, radius: 3.2, activeStart: 18, activeEnd: 31, damage: 18, knockbackBase: 14.8, knockbackScaling: 1.24, angleDeg: 62, hitstun: 30, hitstop: 10, shieldDamage: 25, fxColor: '#14b8a6', impact: 'super' }],
    projectiles: [],
  },
  '231': {
    id: '231', code: 'AOONI_231', label: '三連奶蛋',
    summary: '三顆奶蛋連珠炮一樣射出，落地彈跳封鎖整條地面，青鬼還跟在蛋後面衝。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/231.png`, attackType: '連發彈跳砲', rangeLabel: '全距離・地面',
    category: 'triple', totalFrames: 42, cooldownFrames: 150, energyGain: 19,
    cancelWindow: { start: 28, end: 42, into: ['2', '312'] }, // 三連封線→衝撞/交叉
    animId: 'aooni_triple_naidan', vfxStyle: 'aooni_triple_naidan', sfxKey: 'aooni_triple_naidan', qualityStatus: 'needs_rework', designNote: '第1部實體建模：三段奶蛋砲口環錯拍連射+彈跳封線；專屬音效，待 li 驗收', fxColor: '#a855f7',
    lunges: [{ frame: 7, vx: -3 }, { frame: 30, vx: 9 }],
    hitboxes: [],
    projectiles: [
      { spawnFrame: 8, offsetX: 1.2, offsetY: 1.35, speedX: 16, speedY: 6.5, radius: 0.55, lifeFrames: 85, damage: 8, knockbackBase: 9.0, knockbackScaling: 0.78, angleDeg: 44, hitstun: 17, hitstop: 5, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.8, maxBounces: 3, restitution: 0.82 },
      { spawnFrame: 15, offsetX: 1.3, offsetY: 1.25, speedX: 18.5, speedY: 4.5, radius: 0.58, lifeFrames: 85, damage: 9, knockbackBase: 9.8, knockbackScaling: 0.84, angleDeg: 47, hitstun: 19, hitstop: 5, color: '#fde047', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.8, maxBounces: 3, restitution: 0.82 },
      { spawnFrame: 22, offsetX: 1.4, offsetY: 1.15, speedX: 21, speedY: 2.5, radius: 0.62, lifeFrames: 85, damage: 11, knockbackBase: 11.4, knockbackScaling: 0.98, angleDeg: 50, hitstun: 22, hitstop: 6, color: '#eab308', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.8, maxBounces: 2, restitution: 0.8 },
    ],
  },
  '312': {
    id: '312', code: 'AOONI_312', label: '鬼影交叉',
    summary: '青鬼化作鬼影瞬身交叉雙爪，兩道青紫爪痕在對手身上交疊成叉，陰森又俐落。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/312.png`, attackType: '交叉爪擊', rangeLabel: '中遠距離',
    category: 'triple', totalFrames: 42, cooldownFrames: 140, energyGain: 21,
    cancelWindow: { start: 30, end: 42, into: ['321'] }, // 交叉→降臨終結
    armorFrames: [5, 18],
    animId: 'aooni_ghost_cross', vfxStyle: 'aooni_ghost_cross', sfxKey: 'aooni_ghost_cross', qualityStatus: 'needs_rework', designNote: '第1部實體建模：鬼影瞬身雙爪X交叉斬；專屬音效，待 li 驗收', fxColor: '#0d9488',
    lunges: [{ frame: 7, vx: 16, vy: 2, overrideY: true }, { frame: 18, vx: 8 }],
    hitboxes: [
      { id: 'ao312_c1', offsetX: 1.5, offsetY: 1.2, radius: 2.0, activeStart: 9, activeEnd: 16, damage: 10, knockbackBase: 6.4, knockbackScaling: 0.36, angleDeg: 46, hitstun: 19, hitstop: 6, shieldDamage: 16, fxColor: '#0d9488', impact: 'heavy' },
      { id: 'ao312_c2', offsetX: 1.7, offsetY: 1.2, radius: 2.9, activeStart: 17, activeEnd: 29, damage: 17, knockbackBase: 15.2, knockbackScaling: 1.3, angleDeg: 52, hitstun: 31, hitstop: 11, shieldDamage: 27, fxColor: '#a855f7', impact: 'super' },
    ],
    projectiles: [],
  },
  '321': {
    id: '321', code: 'AOONI_321', label: '青鬼降臨・終',
    summary: '青鬼真身降臨，奸笑聲響徹整個教室，青紫鬼氣連同奶蛋一起爆開，陰森到最高點。',
    iconUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}assets/skills/aooni/321.png`, attackType: '終極爆發', rangeLabel: '全範圍',
    category: 'triple', totalFrames: 46, cooldownFrames: 155, energyGain: 22,
    armorFrames: [3, 22],
    animId: 'aooni_descent_ult', vfxStyle: 'aooni_descent_ult', sfxKey: 'aooni_descent_ult', qualityStatus: 'needs_rework', designNote: '第1部實體建模：青鬼真身降臨+奸笑鬼氣全屏爆發（終極）；專屬音效，待 li 驗收', fxColor: '#c084fc',
    lunges: [{ frame: 4, vx: 0, vy: 7, overrideY: true }, { frame: 16, vx: 10, vy: -4, overrideY: true }],
    hitboxes: [{ id: 'ao321_ult', offsetX: 0, offsetY: 1.45, radius: 3.8, activeStart: 16, activeEnd: 32, damage: 23, knockbackBase: 16.4, knockbackScaling: 1.4, angleDeg: 58, hitstun: 34, hitstop: 12, shieldDamage: 31, fxColor: '#c084fc', impact: 'super' }],
    projectiles: [
      { spawnFrame: 18, offsetX: 1.2, offsetY: 1.3, speedX: 17, speedY: 6, radius: 0.5, lifeFrames: 70, damage: 6, knockbackBase: 8.4, knockbackScaling: 0.7, angleDeg: 45, hitstun: 16, hitstop: 4, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.75, maxBounces: 2, restitution: 0.8 },
      { spawnFrame: 18, offsetX: -1.2, offsetY: 1.3, speedX: -17, speedY: 6, radius: 0.5, lifeFrames: 70, damage: 6, knockbackBase: 8.4, knockbackScaling: 0.7, angleDeg: 135, hitstun: 16, hitstop: 4, color: '#facc15', shape: 'orb', visualVariant: 'aooni_egg', gravityScale: 0.75, maxBounces: 2, restitution: 0.8 },
    ],
  },
};
