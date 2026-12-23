import * as THREE from 'three';
import { getCharacters } from '../characters/registry';
import { buildFighterRig, disposeFighterRig } from './fighterMesh';
import { ProceduralTextureSet } from './materials';

const bakedPortraits = new Map<string, string>();

/**
 * Renders crisp studio portraits DIRECTLY from the exact 3D fighter rigs on stage!
 * Guarantees 100% visual consistency between HUD portraits, Character Select,
 * Results Screen, and the actual on-stage 3D models.
 */
export function bakeFighterPortraits(
  renderer: THREE.WebGLRenderer,
  textures: ProceduralTextureSet,
  envMap: THREE.Texture | null
): Map<string, string> {
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevRatio = renderer.getPixelRatio();
  const prevTarget = renderer.getRenderTarget();

  const size = 256;
  const pScene = new THREE.Scene();
  if (envMap) pScene.environment = envMap;

  const hemi = new THREE.HemisphereLight('#e6f2ff', '#7c6a58', 1.3);
  const key = new THREE.DirectionalLight('#fff6e5', 2.4);
  key.position.set(2.4, 3.6, 3.8);
  const rim = new THREE.DirectionalLight('#93c5fd', 1.25);
  rim.position.set(-2.8, 2.2, -2.5);
  pScene.add(hemi, key, rim);

  const pCam = new THREE.PerspectiveCamera(28, 1, 0.2, 20);

  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);

  for (const def of getCharacters()) {
    if (bakedPortraits.has(def.id)) continue;

    // Subtle colored gradient backdrop behind each portrait matching fighter theme
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = 128;
    bgCanvas.height = 128;
    const ctx = bgCanvas.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, def.palette.primary);
    g.addColorStop(1, '#111827');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const bgTex = new THREE.CanvasTexture(bgCanvas);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    pScene.background = bgTex;

    const rig = buildFighterRig(def, 0, textures.contactShadow, textures);
    rig.bodyTilt.rotation.y = 0.26;
    rig.torso.rotation.y = -0.1;
    rig.armL.rotation.set(-0.25, 0, 0.22);
    rig.armR.rotation.set(-0.4, 0, -0.22);
    pScene.add(rig.root);

    const s = def.rig.bodyScale;
    const arch = def.rig.modelArchetype;
    const focusY =
      arch === 'pikachu'
        ? 1.48 * s
        : arch === 'cinnamoroll'
          ? 1.38 * s
          : arch === 'avocado'
            ? 1.56 * s
            : 1.88 * s;
    const camZ = arch === 'cinnamoroll' ? 3.55 * s : arch === 'pikachu' ? 3.05 * s : arch === 'avocado' ? 3.25 * s : 2.55 * s;
    pCam.position.set(0.28, focusY + 0.14, camZ);
    pCam.lookAt(0, focusY - 0.04, 0);

    renderer.render(pScene, pCam);
    try {
      bakedPortraits.set(def.id, renderer.domElement.toDataURL('image/png'));
    } catch {
      // Ignore rare taint issues
    }

    pScene.remove(rig.root);
    disposeFighterRig(rig);
    bgTex.dispose();
  }

  // Restore main renderer state cleanly
  renderer.setRenderTarget(prevTarget);
  renderer.setPixelRatio(prevRatio);
  renderer.setSize(prevSize.x, prevSize.y, false);

  return bakedPortraits;
}

export function getBakedPortraitUrl(characterId: string): string | undefined {
  return bakedPortraits.get(characterId);
}
