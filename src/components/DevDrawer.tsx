import { useState } from 'react';
import { Check, Code2, Eye, Gamepad2, Globe, Music, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { registerCharacter, validateCharacterDef } from '../characters/registry';
import { createCustomCharacterTemplate } from '../characters/template';
import { MatchConfig } from '../core/types';

interface DevDrawerProps {
  open: boolean;
  onClose: () => void;
  config: MatchConfig;
  showHitboxes: boolean;
  slowMo: boolean;
  muted: boolean;
  musicEnabled: boolean;
  onToggleHitboxes: () => void;
  onToggleSlowMo: () => void;
  onToggleInfiniteHp: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onResetPositions: () => void;
  onCharacterAdded: (id: string) => void;
}

export function DevDrawer({
  open,
  onClose,
  config,
  showHitboxes,
  slowMo,
  muted,
  musicEnabled,
  onToggleHitboxes,
  onToggleSlowMo,
  onToggleInfiniteHp,
  onToggleMute,
  onToggleMusic,
  onResetPositions,
  onCharacterAdded,
}: DevDrawerProps) {
  const [tab, setTab] = useState<'debug' | 'custom' | 'netcode'>('debug');
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(createCustomCharacterTemplate(), null, 2)
  );
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!open) return null;

  const handleRegister = () => {
    try {
      const parsed = JSON.parse(jsonText);
      const errs = validateCharacterDef(parsed);
      if (errs.length > 0) {
        setStatus({ ok: false, msg: errs.join('；') });
        return;
      }
      registerCharacter(parsed);
      onCharacterAdded(parsed.id);
      setStatus({ ok: true, msg: `已載入自訂角色「${parsed.name}」(${parsed.id})` });
    } catch (e) {
      setStatus({ ok: false, msg: `JSON 格式錯誤：${(e as Error).message}` });
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-y-0 right-0 z-50 w-full max-w-md bg-[#111827] text-white border-l-[4px] border-white/15 shadow-[-8px_0_0_rgba(0,0,0,0.65)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#1689ff] border-white/10 border-white/15">
        <div className="font-black text-base tracking-wider text-yellow-300">
          開發者工具 & 操作指南
        </div>
        <button
          onClick={onClose}
          className="w-8 h-8 flex items-center justify-center bg-black text-white border-2 border-white hover:bg-[#0f1c38]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-white/10 border-white/15 bg-[#1f2937] text-xs font-black">
        {(
          [
            { id: 'debug', label: '偵錯/按鍵', icon: Eye },
            { id: 'custom', label: '新增角色', icon: Code2 },
            { id: 'netcode', label: '連線架構', icon: Globe },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`py-2.5 flex items-center justify-center gap-1.5 border-r border-white/15 last:border-r-0 ${
              tab === id ? 'bg-yellow-300 text-black' : 'text-zinc-200 hover:bg-[#17294d]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
        {tab === 'debug' && (
          <>
            <div className="space-y-2">
              <div className="text-xs font-black text-yellow-300 tracking-wider">訓練與偵錯開關</div>
              <ToggleRow label="顯示 3D 判定框 (Hitbox / Hurtbox / 道具)" on={showHitboxes} onClick={onToggleHitboxes} />
              <ToggleRow label="0.5x 慢動作觀察幀數" on={slowMo} onClick={onToggleSlowMo} />
              <ToggleRow label="訓練無限血量 (不消耗命數)" on={config.trainingInfiniteHp} onClick={onToggleInfiniteHp} />
              <ToggleRow
                label={musicEnabled ? '背景音樂 (BGM) 開啟' : '背景音樂 (BGM) 關閉'}
                on={musicEnabled}
                onClick={onToggleMusic}
                icon={Music}
              />
              <ToggleRow
                label={muted ? '音效已靜音' : '音效開啟'}
                on={!muted}
                onClick={onToggleMute}
                icon={muted ? VolumeX : Volume2}
              />
              <button
                onClick={onResetPositions}
                className="w-full py-2 flex items-center justify-center gap-2 bg-[#2081f5] hover:bg-[#3b82f6] text-white font-black text-xs border border-white/15 rounded-full shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> 重置角色位置與傷害
              </button>
            </div>

            <div className="space-y-2 border-t border-white/15 pt-3">
              <div className="text-xs font-black text-yellow-300 tracking-wider flex items-center gap-1.5">
                <Gamepad2 className="w-4 h-4" /> 1～4 人鍵盤 / 手把操作
              </div>
              <div className="bg-black/45 border border-zinc-700 p-3 text-xs space-y-2 leading-relaxed text-zinc-200">
                <div>
                  <strong className="text-red-400">1P（PC / 觸控）：</strong>WASD 移動/跳・S 下平台・<strong className="text-yellow-300">J/K/L 或 1/2/3</strong> 施放技能 1/2/3（快速依序按下可觸發雙鍵/三鍵獨立組合技！）・Shift/U 防禦閃避・I 衝刺・E 道具
                </div>
                <div>
                  <strong className="text-blue-400">2P：</strong>方向鍵移動/跳・小鍵盤 1/2/3/4/5/6（或 , . / ; &apos; [）對應技能 1/2/3/防禦/閃避/道具
                </div>
                <div>
                  <strong className="text-yellow-300">手機端 / 手把：</strong>對戰中支援雙指虛擬搖桿與 [1][2][3] 按鍵，並支援 4 支 Web Gamepad
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'custom' && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300 leading-relaxed">
              角色完全資料驅動！你可以直接修改下方 JSON 並點擊「註冊角色」，系統會即時建構新角色的 3D 造型並加入選角牆（未來也可在 <code className="text-yellow-300">src/game/fighterMesh.ts</code> 替換為自製 <code className="text-yellow-300">.glb</code> 模型）。
            </p>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              spellCheck={false}
              className="w-full h-72 p-2.5 bg-black text-emerald-300 font-mono text-[11px] border-2 border-zinc-600 focus:border-yellow-300 outline-none"
            />
            {status && (
              <div
                className={`p-2 text-xs font-bold border border-white/15 rounded-full ${
                  status.ok ? 'bg-emerald-500 text-black' : 'bg-red-500 text-white'
                }`}
              >
                {status.msg}
              </div>
            )}
            <button
              onClick={handleRegister}
              className="w-full py-2.5 flex items-center justify-center gap-2 bg-yellow-300 hover:bg-yellow-200 text-black font-black text-sm border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              <Check className="w-4 h-4" strokeWidth={3} /> 驗證並註冊角色
            </button>
          </div>
        )}

        {tab === 'netcode' && (
          <div className="space-y-3 text-xs leading-relaxed text-zinc-200">
            <div className="p-3 bg-black/50 border border-zinc-700 space-y-1.5">
              <div className="font-black text-yellow-300">確定性 60Hz 核心分離</div>
              <p>
                <code className="text-sky-300">src/core/</code> 完全不含 Three.js、React 或 DOM 依賴。所有物理、碰撞、道具與亂數（<code className="text-sky-300">nextRandom</code>）皆為純資料計算。
              </p>
            </div>
            <div className="p-3 bg-black/50 border border-zinc-700 space-y-1.5">
              <div className="font-black text-yellow-300">11-Bit 輸入封包</div>
              <p>
                每位玩家每幀輸入可透過 <code className="text-sky-300">packInput()</code> 壓縮成 2 Bytes，4 人連線每秒僅需極低頻寬。
              </p>
            </div>
            <div className="p-3 bg-black/50 border border-zinc-700 space-y-1.5">
              <div className="font-black text-yellow-300">回滾緩衝 (Rollback)</div>
              <p>
                <code className="text-sky-300">RollbackBuffer</code> 與 <code className="text-sky-300">computeStateHash()</code> 已預先就緒，日後接上 WebSocket / WebRTC 即可替換 <code className="text-sky-300">LoopbackTransportStub</code> 實作低延遲跨網對戰。
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  on,
  onClick,
  icon: Icon,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
  icon?: typeof Music;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full px-3 py-2 flex items-center justify-between bg-[#1f2937] hover:bg-[#374151] border border-white/15 rounded-full text-xs font-bold"
    >
      <span className="flex items-center gap-2 text-left">
        {Icon && <Icon className="w-3.5 h-3.5 text-yellow-300" />}
        {label}
      </span>
      <span
        className={`px-2 py-0.5 text-[10px] font-black border border-white/15 ${
          on ? 'bg-[#22c55e] text-black' : 'bg-zinc-600 text-zinc-200'
        }`}
      >
        {on ? 'ON' : 'OFF'}
      </span>
    </button>
  );
}
