import * as THREE from 'three';
import { getCharacters, getCharacter } from '../characters/registry';
import { ProceduralTextureSet } from './materials';
import { getPaperPortraitUrl } from './paperArt';

const bakedPortraits = new Map<string, string>();

/**
 * Portraits are the exact 2.5D paper illustration used on stage
 * (paperArt.ts), so select / encyclopedia / HUD match the fighter 1:1.
 * Kept under the old baker name/signature for the renderer's call site;
 * no WebGL render pass is needed anymore.
 */
export function bakeFighterPortraits(
  _renderer?: THREE.WebGLRenderer,
  _textures?: ProceduralTextureSet,
  _envMap?: THREE.Texture | null
): Map<string, string> {
  for (const def of getCharacters()) {
    if (!bakedPortraits.has(def.id)) {
      bakedPortraits.set(def.id, getPaperPortraitUrl(def.rig.modelArchetype));
    }
  }
  return bakedPortraits;
}

export function getBakedPortraitUrl(characterId: string): string | undefined {
  const hit = bakedPortraits.get(characterId);
  if (hit) return hit;
  try {
    const url = getPaperPortraitUrl(getCharacter(characterId).rig.modelArchetype);
    bakedPortraits.set(characterId, url);
    return url;
  } catch {
    return undefined;
  }
}
