import { useEffect, useRef, useState } from 'react';
import { ChevronUp, Shield, Zap } from 'lucide-react';
import { getCharacter } from '../characters/registry';
import { SkillSlotKey } from '../core/skillTypes';
import { FrameInput } from '../core/types';
import { HudFighterSnapshot } from '../game/renderer';

interface MobileControlsProps {
  player: HudFighterSnapshot;
  onPatchInput: (patch: Partial<FrameInput>) => void;
}

/**
 * Multi-touch mobile game controller for 優級吧！
 * - NO standalone Jump button: fast swipe-up / flick-up on the left virtual joystick triggers Jump!
 * - Skill buttons render the active character's bespoke generated PNG skill icons.
 */
export function MobileControls({ player, onPatchInput }: MobileControlsProps) {
  const def = getCharacter(player.characterId);
  const padRef = useRef<HTMLDivElement>(null);
  const stickPointerId = useRef<number | null>(null);
  const swipeSamplesRef = useRef<{ y: number; t: number }[]>([]);
  const jumpFiredInFlickRef = useRef(false);
  const jumpTimerRef = useRef<number | null>(null);

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  // Floating origin (batch 33, li: joystick drops touch / too small):
  // the base spawns under the thumb wherever it lands in the hit zone and
  // follows if the thumb slides far, so control never breaks mid-slide.
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const originRef = useRef({ x: 0, y: 0 });
  const [jumpPulse, setJumpPulse] = useState(false);
  const [activeBtn, setActiveBtn] = useState<Record<string, boolean>>({});

  const patchRef = useRef(onPatchInput);
  patchRef.current = onPatchInput;
  useEffect(() => {
    return () => {
      if (jumpTimerRef.current !== null) {
        window.clearTimeout(jumpTimerRef.current);
      }
      // Never leave inputs stuck on when controls unmount mid-touch
      patchRef.current({
        moveX: 0, moveY: 0, dash: false, run: false, jump: false,
        skill1: false, skill2: false, skill3: false, shield: false,
      });
    };
  }, []);

  const haptic = (ms: number) => {
    try { navigator.vibrate?.(ms); } catch { /* unsupported */ }
  };

  const triggerJoystickJump = () => {
    jumpFiredInFlickRef.current = true;
    haptic(12);
    setJumpPulse(true);
    onPatchInput({ jump: true });
    if (jumpTimerRef.current !== null) {
      window.clearTimeout(jumpTimerRef.current);
    }
    jumpTimerRef.current = window.setTimeout(() => {
      onPatchInput({ jump: false });
      setJumpPulse(false);
      jumpTimerRef.current = null;
    }, 85);
  };

  const STICK_MAX_R = 36; // AoV proportion: compact stick, travel matched to 104px base / 52px knob
  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2 + originRef.current.x;
    const cy = rect.top + rect.height / 2 + originRef.current.y;
    const maxR = STICK_MAX_R;
    let dx = clientX - cx;
    let dy = clientY - cy;
    let dist = Math.hypot(dx, dy);
    // Thumb slid far past the rim: drag the base along instead of
    // saturating/dropping, keeping the same direction held.
    if (dist > maxR + 28 && dist > 0) {
      const pull = dist - (maxR + 28);
      originRef.current = {
        x: Math.max(-34, Math.min(34, originRef.current.x + (dx / dist) * pull)),
        y: Math.max(-34, Math.min(34, originRef.current.y + (dy / dist) * pull)),
      };
      setOrigin(originRef.current);
      dx = clientX - (rect.left + rect.width / 2 + originRef.current.x);
      dy = clientY - (rect.top + rect.height / 2 + originRef.current.y);
      dist = Math.hypot(dx, dy);
    }
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });

    const normX = dx / maxR;
    const normY = dy / maxR;

    // Track recent Y samples for fast flick-up detection (clearly separated from gentle tilt)
    const now = performance.now();
    const samples = swipeSamplesRef.current;
    samples.push({ y: clientY, t: now });
    while (samples.length > 0 && now - samples[0].t > 165) {
      samples.shift();
    }

    // Re-arm swipe-up jump once thumb returns near center/neutral
    if (normY > -0.25) {
      jumpFiredInFlickRef.current = false;
    }

    if (!jumpFiredInFlickRef.current && samples.length >= 2) {
      const oldest = samples[0];
      const deltaY = clientY - oldest.y;
      const elapsed = now - oldest.t;
      const isFastSwipeUp = deltaY <= -26 && elapsed <= 165 && normY < -0.35;
      const isFullFlickUp = normY <= -0.82 && Math.abs(normX) < 0.78;
      if (isFastSwipeUp || isFullFlickUp) {
        triggerJoystickJump();
      }
    }

    const moveX: -1 | 0 | 1 = normX < -0.18 ? -1 : normX > 0.18 ? 1 : 0; // smaller deadzone, drift-safe with floating origin
    const moveY: -1 | 0 | 1 = normY > 0.42 ? -1 : 0;
    onPatchInput({ moveX, moveY, run: Math.abs(normX) > 0.82 }); // full tilt = run, light tilt = walk (dash=dodge is separate)
  };

  const resetStick = () => {
    stickPointerId.current = null;
    swipeSamplesRef.current = [];
    jumpFiredInFlickRef.current = false;
    setKnob({ x: 0, y: 0 });
    originRef.current = { x: 0, y: 0 };
    setOrigin(originRef.current);
    onPatchInput({ moveX: 0, moveY: 0, run: false });
  };

  const bindBtn = (key: keyof FrameInput, labelId: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setActiveBtn((prev) => ({ ...prev, [labelId]: true }));
      haptic(8);
      onPatchInput({ [key]: true });
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      setActiveBtn((prev) => ({ ...prev, [labelId]: false }));
      onPatchInput({ [key]: false });
    },
    onPointerCancel: () => {
      setActiveBtn((prev) => ({ ...prev, [labelId]: false }));
      onPatchInput({ [key]: false });
    },
  });

  const skillMeta: { key: SkillSlotKey; field: keyof FrameInput; ring: string; glow: string }[] = [
    { key: '1', field: 'skill1', ring: 'border-amber-300', glow: 'shadow-[0_0_16px_rgba(251,191,36,0.45)]' },
    { key: '2', field: 'skill2', ring: 'border-sky-300', glow: 'shadow-[0_0_16px_rgba(56,189,248,0.45)]' },
    { key: '3', field: 'skill3', ring: 'border-rose-300', glow: 'shadow-[0_0_16px_rgba(251,113,133,0.45)]' },
  ];

  const queue = player.skillQueue;

  // Preload/decode every skill icon for this fighter before combos need
  // them; first-use image decode on a phone reads as a sudden hitch.
  useEffect(() => {
    for (const sk of Object.values(def.skills)) {
      if (!sk?.iconUrl) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = sk.iconUrl;
      void img.decode?.().catch(() => undefined);
    }
  }, [def]);

  return (
    <div className="mobile-controls pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-7 [-webkit-touch-callout:none] pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.6rem))] select-none" onContextMenu={(e) => e.preventDefault()}>
      {/* LEFT: 360° Virtual Joystick with Integrated Fast Swipe-Up Jump */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          if (stickPointerId.current !== null) return;
          e.preventDefault();
          stickPointerId.current = e.pointerId;
          swipeSamplesRef.current = [{ y: e.clientY, t: performance.now() }];
          jumpFiredInFlickRef.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          originRef.current = {
            x: Math.max(-30, Math.min(30, e.clientX - (rect.left + rect.width / 2))),
            y: Math.max(-30, Math.min(30, e.clientY - (rect.top + rect.height / 2))),
          };
          setOrigin(originRef.current);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.preventDefault();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.preventDefault();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          resetStick();
        }}
        onLostPointerCapture={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          resetStick();
        }}
        className={`mobile-joystick pointer-events-auto relative w-[148px] h-[148px] rounded-full touch-none flex items-center justify-center ${
          jumpPulse ? 'border-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.65)]' : 'border-white/25'
        }`}
      >
        {/* Visual base (104px) floats to the thumb inside the 148px hit zone */}
        <div
          className={`mobile-joystick-base absolute w-[104px] h-[104px] rounded-full bg-white/10 backdrop-blur-md border shadow-[0_8px_24px_rgba(0,0,0,0.48)] flex items-center justify-center transition-colors ${
            jumpPulse ? 'border-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.65)]' : 'border-white/25'
          }`}
          style={{ transform: `translate(${origin.x}px, ${origin.y}px)` }}
        >
          <div className="w-14 h-14 rounded-full border border-white/15" />
        </div>
        <ChevronUp
          className={`absolute top-[8px] w-5 h-5 transition-all ${
            jumpPulse ? 'text-emerald-300 -translate-y-1 scale-125' : 'text-white/55'
          }`}
          strokeWidth={3}
        />

        {/* Thumbstick Knob */}
        <div
          className="absolute w-[52px] h-[52px] rounded-full bg-gradient-to-br from-white/95 to-slate-300/90 border-2 border-white shadow-[0_4px_12px_rgba(0,0,0,0.45)] will-change-transform"
          style={{ transform: `translate(${origin.x + knob.x}px, ${origin.y + knob.y}px)` }}
        />

        <span
          className={`absolute top-0 text-[10px] font-black tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
            jumpPulse ? 'text-emerald-300' : 'text-white/80'
          }`}
        >
          {jumpPulse ? '跳躍!' : '移動・上滑跳躍'}
        </span>
      </div>

      {/* RIGHT: Live Combo Sequence Strip + Shield + 3 Bespoke PNG Icon Skill Buttons */}
      <div className="mobile-right pointer-events-auto flex flex-col items-end gap-2 touch-none">
        {/* Active 1/2/3 Combo Queue (shows tiny real PNG icons!) */}
        <div className="mobile-combo flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/25">
          <Zap className="w-3 h-3 text-yellow-300 shrink-0" />
          {[0, 1, 2].map((idx) => {
            const k = queue[idx];
            const queuedSk = k ? def.skills[k] : null;
            return (
              <span
                key={idx}
                className={`w-6 h-6 rounded-full overflow-hidden flex items-center justify-center border transition-all ${
                  queuedSk
                    ? 'border-yellow-300 scale-110 bg-[#0a1730]'
                    : 'bg-white/10 border-white/15'
                }`}
              >
                {queuedSk?.iconUrl ? (
                  <img
                    src={queuedSk.iconUrl}
                    alt={queuedSk.label}
                    className="w-full h-full object-cover [filter:saturate(1.5)_contrast(1.15)] opacity-95"
                    draggable={false}
                  />
                ) : (
                  <span className="text-[10px] text-white/35 font-black">·</span>
                )}
              </span>
            );
          })}
          {player.cancelReady && player.recommendedLabel ? (
            <span className="ml-1 text-[10px] font-black text-yellow-200 max-w-[150px] truncate animate-pulse">
              接 {player.recommendedLabel}
            </span>
          ) : player.activeSkillLabel && (
            <span className="ml-1 text-[10px] font-black text-white/85 max-w-[96px] truncate">
              {player.activeSkillLabel}
            </span>
          )}
        </div>

        {/* Ergonomic Right-Thumb Cluster: Shield + 3 Real Icon Skill Arc (NO standalone Jump!) */}
        <div className="mobile-cluster relative w-[248px] h-[168px]">
          {/* Shield / Dodge */}
          <button
            type="button"
            {...bindBtn('shield', 'shield')}
            className={`mobile-shield absolute left-0 bottom-[6px] w-14 h-14 rounded-full flex flex-col items-center justify-center border text-white shadow-lg transition-transform touch-none ${
              activeBtn.shield
                ? 'scale-90 bg-cyan-500 border-white'
                : 'bg-white/10 backdrop-blur-md border-white/35'
            }`}
          >
            <Shield className="w-4 h-4 text-cyan-200" />
            <span className="text-[9px] font-black leading-none mt-0.5">防禦</span>
          </button>

          {/* 3 Bespoke PNG Skill Icon Buttons in Natural Thumb Arc */}
          {skillMeta.map((sm, idx) => {
            const cdFrames = player.skillCooldowns[sm.key] ?? 0;
            const sk = def.skills[sm.key];
            const cdRatio = sk && sk.cooldownFrames > 0 ? Math.min(1, cdFrames / sk.cooldownFrames) : 0;
            const cdSec = cdFrames > 0 ? (cdFrames / 60).toFixed(1) : null;
            const posClass =
              idx === 0
                ? 'right-[96px] bottom-[6px]'
                : idx === 1
                  ? 'right-[58px] bottom-[88px]'
                  : 'right-[2px] bottom-[34px]';
            const isPressed = activeBtn[sm.key];
            const isReady = cdFrames === 0;
            const isRecommended = player.cancelReady && player.recommendedKeys.includes(sm.key);
            return (
              <button
                key={`${player.characterId}-${sm.key}`}
                type="button"
                aria-label={sk?.label ?? `技能 ${sm.key}`}
                {...bindBtn(sm.field, sm.key)}
                style={{ background: `radial-gradient(circle at 35% 30%, ${def.palette.accent}55, ${def.palette.primary}66 70%)`, borderColor: isRecommended ? '#fde68a' : `${def.palette.accent}99`, boxShadow: `0 6px 18px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.35)` }}
                className={`mobile-skill mobile-skill-${sm.key} absolute ${posClass} w-[76px] h-[76px] rounded-full border-2 flex items-center justify-center ${
                  isRecommended
                    ? 'border-yellow-200 shadow-[0_0_22px_rgba(250,204,21,0.85)] animate-pulse scale-110'
                    : isReady ? 'border-white/40' : 'border-white/15'
                } bg-white/10 backdrop-blur-md overflow-hidden touch-none transition-transform ${
                  isPressed ? 'scale-90 brightness-150' : ''
                }`}
              >
                {/* Full-bleed Generated Skill Icon PNG */}
                {sk?.iconUrl ? (
                  <img
                    src={sk.iconUrl}
                    alt={sk.label}
                    draggable={false}
                    className={`w-[74%] h-[74%] rounded-full object-cover pointer-events-none ring-1 ring-white/40 transition-opacity [filter:saturate(1.6)_contrast(1.12)_brightness(1.08)] ${
                      isReady ? 'opacity-95' : 'opacity-35'
                    }`}
                  />
                ) : (
                  <span className="text-lg font-black text-white">{sm.key}</span>
                )}

                {/* Vertical Sweep Cooldown Mask */}
                {cdRatio > 0 && (
                  <div
                    className="absolute inset-x-0 bottom-0 bg-[#040812]/72 border-t border-white/40 pointer-events-none"
                    style={{ height: `${cdRatio * 100}%` }}
                  />
                )}

                {/* Cooldown Countdown Seconds */}
                {cdSec && (
                  <span className="absolute inset-0 flex items-center justify-center text-xs font-black text-white drop-shadow-[0_1px_3px_#000] pointer-events-none tabular-nums">
                    {cdSec}
                  </span>
                )}

                <span className="mobile-skill-key absolute top-0.5 left-1 text-[10px] font-black text-white drop-shadow-[0_1px_2px_#000] pointer-events-none">{sm.key}</span>
                {/* Subtle Bottom Skill Label Strip */}
{isRecommended && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-yellow-300 text-slate-950 text-[10px] font-black flex items-center justify-center pointer-events-none">接</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
