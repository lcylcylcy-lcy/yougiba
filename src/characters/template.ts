import { CharacterDef } from '../core/types';
import { getCharacter } from './registry';

export function createCustomCharacterTemplate(id = 'custom_hero'): CharacterDef {
  const base = getCharacter('pikachu');
  return {
    ...base,
    id,
    name: '自訂鬥士',
    englishName: 'CUSTOM',
    title: '原創測試角',
    archetypeLabel: '自訂型',
    tagline: '可修改數值、配色與 skills 欄位測試自訂角色。',
    seriesColor: '#10b981',
    skillsReady: false,
    palette: {
      primary: '#10b981',
      secondary: '#065f46',
      accent: '#facc15',
      skin: '#10b981',
      eye: '#18181b',
      emissive: '#34d399',
      metalness: 0.12,
      roughness: 0.65,
    },
    rig: {
      modelArchetype: 'avocado',
      bodyScale: 1.0,
    },
    skills: {
      '1': base.skills['1'],
      '2': base.skills['2'],
      '3': base.skills['3'],
    },
  };
}
