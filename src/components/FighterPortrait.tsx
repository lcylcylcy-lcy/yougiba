import { useState } from 'react';
import { getCharacter } from '../characters/registry';
import { getBakedPortraitUrl } from '../game/portraitBaker';

interface FighterPortraitProps {
  characterId: string;
  className?: string;
}

/**
 * Displays the exact 2.5D paper illustration used on stage,
 * ensuring 100% visual consistency between HUD/Select portraits and in-game fighters.
 */
export function FighterPortrait({ characterId, className = 'w-full h-full' }: FighterPortraitProps) {
  const def = getCharacter(characterId);
  const [imgFailed, setImgFailed] = useState(false);

  const bakedUrl = getBakedPortraitUrl(characterId);
  const src = bakedUrl || def.portraitUrl;

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={def.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} select-none`}
        loading="eager"
        decoding="async"
        fetchPriority="high"
        style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center bottom', padding: '2%' }}
        draggable={false}
      />
    );
  }

  const p = def.palette;
  return (
    <svg viewBox="0 0 120 120" className={className} aria-label={def.name}>
      <rect width="120" height="120" fill={p.secondary} />
      <path d="M18 120 L26 84 Q60 72 94 84 L102 120 Z" fill={p.primary} />
      <circle cx="60" cy="54" r="24" fill={p.skin} />
      <circle cx="51" cy="54" r="3.5" fill={p.eye} />
      <circle cx="69" cy="54" r="3.5" fill={p.eye} />
    </svg>
  );
}
