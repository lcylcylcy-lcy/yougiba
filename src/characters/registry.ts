import { IndependentSkillDef, SkillSequenceId } from '../core/skillTypes';
import { CharacterDef } from '../core/types';
import { AVOCADO_SKILLS } from './avocadoSkills';
import { CINNAMOROLL_SKILLS } from './cinnamorollSkills';
import { PIKACHU_SKILLS } from './pikachuSkills';
import { SPIDERMAN_SKILLS } from './spidermanSkills';

const characterMap = new Map<string, CharacterDef>();

export function validateCharacterDef(def: unknown): string[] {
  const errors: string[] = [];
  if (!def || typeof def !== 'object') return ['角色資料必須是 JSON 物件'];
  const c = def as Partial<CharacterDef>;
  if (!c.id || typeof c.id !== 'string' || !/^[a-z0-9_-]+$/i.test(c.id)) {
    errors.push('id 僅允許英數字、底線與連字號');
  }
  if (!c.name || typeof c.name !== 'string') errors.push('缺少角色名稱 name');
  if (!c.stats || typeof c.stats !== 'object') errors.push('缺少數值 stats');
  if (!c.palette || typeof c.palette !== 'object') errors.push('缺少配色 palette');
  if (!c.rig || typeof c.rig !== 'object') errors.push('缺少骨架設定 rig');
  if (!c.skills || typeof c.skills !== 'object') {
    errors.push('缺少技能資料庫 skills');
  } else {
    for (const k of ['1', '2', '3'] as SkillSequenceId[]) {
      const sk = (c.skills as Record<string, IndependentSkillDef>)[k];
      if (!sk || typeof sk.totalFrames !== 'number') {
        errors.push(`至少需定義單鍵技能 skills["${k}"]`);
      }
    }
  }
  return errors;
}

export function registerCharacter(def: CharacterDef): void {
  characterMap.set(def.id, def);
}

export function getCharacters(): CharacterDef[] {
  return Array.from(characterMap.values());
}

export function getCharacter(id: string): CharacterDef {
  return characterMap.get(id) ?? Array.from(characterMap.values())[0];
}

// ============================================================================
// 1. 皮卡丘 (Pikachu) — 15/15 完整獨立技能與特效已實裝（13、1 為原始驗收樣板）
// ============================================================================
const PIKACHU: CharacterDef = {
  id: 'pikachu',
  name: '皮卡丘',
  englishName: 'PIKACHU',
  title: '疾電先鋒',
  archetypeLabel: '高機動・電擊',
  tagline: '高機動電磁系鬥士。已完成全 15 招獨立創意技能、專屬 3D 特效、多段動作與音效（其餘 3 位角色 45 招待製作）。',
  seriesColor: '#eab308',
  skillsReady: true,
  portraitUrl: '',
  stats: {
    weight: 82,
    walkSpeed: 8.6,
    runSpeed: 14.8,
    airSpeed: 10.6,
    jumpForce: 16.8,
    doubleJumpForce: 15.2,
    maxJumps: 2,
    gravityScale: 0.98,
    fastFallSpeed: 22.0,
    hurtboxWidth: 1.05,
    hurtboxHeight: 1.95,
  },
  palette: {
    primary: '#f7cc2f',
    secondary: '#e6b11c',
    accent: '#ef4444',
    skin: '#f7cc2f',
    eye: '#18181b',
    emissive: '#fef08a',
    metalness: 0.04,
    roughness: 0.72,
  },
  rig: {
    modelArchetype: 'pikachu',
    bodyScale: 1.02,
  },
  skills: PIKACHU_SKILLS,
};

// ============================================================================
// 2. 大耳狗 (Cinnamoroll) — 15/15 完整獨立技能與圖示已實裝
// ============================================================================
const CINNAMOROLL: CharacterDef = {
  id: 'cinnamoroll',
  name: '大耳狗',
  englishName: 'CINNAMOROLL',
  title: '雲端甜風',
  archetypeLabel: '空中控場',
  tagline: '憑藉蓬鬆大耳在空中自由滑翔。15 招雲風魔法已有專屬 VFX 模組與音效，待視覺驗收升至皮卡丘基準。',
  seriesColor: '#38bdf8',
  skillsReady: true,
  portraitUrl: '',
  stats: {
    weight: 76,
    walkSpeed: 7.4,
    runSpeed: 11.8,
    airSpeed: 11.4,
    jumpForce: 16.2,
    doubleJumpForce: 15.6,
    maxJumps: 3,
    gravityScale: 0.76,
    fastFallSpeed: 17.5,
    hurtboxWidth: 1.25,
    hurtboxHeight: 1.82,
  },
  palette: {
    primary: '#f8fafc',
    secondary: '#bae6fd',
    accent: '#f9a8d4',
    skin: '#ffffff',
    eye: '#38bdf8',
    emissive: '#e0f2fe',
    metalness: 0.02,
    roughness: 0.88,
  },
  rig: {
    modelArchetype: 'cinnamoroll',
    bodyScale: 1.0,
  },
  skills: CINNAMOROLL_SKILLS,
};

// ============================================================================
// 3. 蜘蛛人 (Spider-Man) — 15/15 完整獨立技能與圖示已實裝
// ============================================================================
const SPIDERMAN: CharacterDef = {
  id: 'spiderman',
  name: '蜘蛛人',
  englishName: 'SPIDER-MAN',
  title: '蛛網游俠',
  archetypeLabel: '高速・牽制',
  tagline: '擅長蛛絲牽引、彈性擺盪與蛛網結構控場。15 招已有專屬 VFX 模組與音效，待視覺驗收升至皮卡丘基準。',
  seriesColor: '#dc2626',
  skillsReady: true,
  portraitUrl: '',
  stats: {
    weight: 94,
    walkSpeed: 8.8,
    runSpeed: 15.2,
    airSpeed: 11.2,
    jumpForce: 17.6,
    doubleJumpForce: 16.0,
    maxJumps: 2,
    gravityScale: 0.96,
    fastFallSpeed: 22.8,
    hurtboxWidth: 1.04,
    hurtboxHeight: 2.35,
  },
  palette: {
    primary: '#dc2626',
    secondary: '#1d4ed8',
    accent: '#0f172a',
    skin: '#dc2626',
    eye: '#f8fafc',
    emissive: '#e2e8f0',
    metalness: 0.14,
    roughness: 0.46,
  },
  rig: {
    modelArchetype: 'spiderman',
    bodyScale: 1.02,
  },
  skills: SPIDERMAN_SKILLS,
};

// ============================================================================
// 4. 酪梨 (Avocado) — 15/15 專屬 VFX 模組+專屬 sfx，待視覺驗收
// ============================================================================
const AVOCADO: CharacterDef = {
  id: 'avocado',
  name: '酪梨',
  englishName: 'AVOCADO',
  title: '重裝果核',
  archetypeLabel: '防禦・力量',
  tagline: '擁有厚實果皮與巨大果核的重量級戰士。15 招已有專屬 VFX 模組與音效，待視覺驗收升至皮卡丘基準。',
  seriesColor: '#16a34a',
  skillsReady: true,
  portraitUrl: '',
  stats: {
    weight: 128,
    walkSpeed: 6.4,
    runSpeed: 10.6,
    airSpeed: 7.4,
    jumpForce: 14.8,
    doubleJumpForce: 13.4,
    maxJumps: 2,
    gravityScale: 1.12,
    fastFallSpeed: 24.5,
    hurtboxWidth: 1.48,
    hurtboxHeight: 2.28,
  },
  palette: {
    primary: '#2d5a27',
    secondary: '#c8de7a',
    accent: '#713f12',
    skin: '#c8de7a',
    eye: '#1c1917',
    emissive: '#a3e635',
    metalness: 0.08,
    roughness: 0.65,
  },
  rig: {
    modelArchetype: 'avocado',
    bodyScale: 1.06,
  },
  skills: AVOCADO_SKILLS,
};

registerCharacter(PIKACHU);
registerCharacter(CINNAMOROLL);
registerCharacter(SPIDERMAN);
registerCharacter(AVOCADO);
