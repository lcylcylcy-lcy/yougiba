/**
 * Persisted player settings (localStorage). Pure parse/validate so it is
 * unit-testable without a DOM; storage access is injected by the caller.
 * Corrupt/old data falls back to defaults field-by-field, never throws.
 */
import { GameMode, ItemFrequency, MatchConfig, PlayerSlotConfig, SlotController, TeamColor } from './types';

export const SETTINGS_KEY = 'yougiba.settings.v1';

export interface PersistedSettings {
  muted: boolean;
  musicEnabled: boolean;
  /** Last local match setup (mode/stage/rules/slots), restored on launch. */
  config: MatchConfig | null;
}

export const DEFAULT_SETTINGS: PersistedSettings = { muted: false, musicEnabled: true, config: null };

const MODES: GameMode[] = ['stock', 'timed', 'team'];
const ITEM_FREQS: ItemFrequency[] = ['off', 'low', 'normal', 'high'];
const CONTROLLERS: SlotController[] = ['human', 'ai', 'off'];
const TEAMS: TeamColor[] = ['none', 'red', 'blue'];

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.max(min, Math.min(max, n));
}

function parseSlot(raw: unknown, slot: 0 | 1 | 2 | 3, validChars: Set<string>): PlayerSlotConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.characterId !== 'string' || (validChars.size > 0 && !validChars.has(s.characterId))) return null;
  return {
    slot,
    controller: CONTROLLERS.includes(s.controller as SlotController) ? (s.controller as SlotController) : slot === 0 ? 'human' : 'ai',
    characterId: s.characterId,
    team: TEAMS.includes(s.team as TeamColor) ? (s.team as TeamColor) : 'none',
    aiLevel: clampInt(s.aiLevel, 1, 9, 5),
  };
}

/** Validate a stored config against known characters/stages; null if unusable. */
export function parseMatchConfig(raw: unknown, validChars: string[], validStages: string[]): MatchConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.stageId !== 'string' || (validStages.length > 0 && !validStages.includes(c.stageId))) return null;
  if (!Array.isArray(c.slots) || c.slots.length !== 4) return null;
  const charSet = new Set(validChars);
  const slots = c.slots.map((s, i) => parseSlot(s, i as 0 | 1 | 2 | 3, charSet));
  if (slots.some((s) => s === null)) return null;
  // A match needs at least one human-controlled slot locally.
  if (!slots.some((s) => s!.controller === 'human')) slots[0] = { ...slots[0]!, controller: 'human' };
  return {
    mode: MODES.includes(c.mode as GameMode) ? (c.mode as GameMode) : 'stock',
    stageId: c.stageId,
    stocks: clampInt(c.stocks, 1, 10, 3),
    timerMinutes: clampInt(c.timerMinutes, 1, 10, 3),
    itemFrequency: ITEM_FREQS.includes(c.itemFrequency as ItemFrequency) ? (c.itemFrequency as ItemFrequency) : 'normal',
    trainingInfiniteHp: c.trainingInfiniteHp === true,
    slots: slots as MatchConfig['slots'],
  };
}

export function parseSettings(raw: string | null, validChars: string[], validStages: string[]): PersistedSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    return {
      muted: o.muted === true,
      musicEnabled: o.musicEnabled !== false,
      config: parseMatchConfig(o.config, validChars, validStages),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function serializeSettings(s: PersistedSettings): string {
  return JSON.stringify({ v: 1, muted: s.muted, musicEnabled: s.musicEnabled, config: s.config });
}

export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSettings(storage: SettingsStorage | null, validChars: string[], validStages: string[]): PersistedSettings {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    return parseSettings(storage.getItem(SETTINGS_KEY), validChars, validStages);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage: SettingsStorage | null, s: PersistedSettings): void {
  if (!storage) return;
  try {
    storage.setItem(SETTINGS_KEY, serializeSettings(s));
  } catch {
    /* private mode / quota: settings simply don't persist */
  }
}
