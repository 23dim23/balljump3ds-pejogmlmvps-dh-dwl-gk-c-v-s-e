import { BALL_SKINS } from './ballSkins';
import { BG_THEMES } from './bgThemes';
import { PREF_KEYS } from './constants';

export interface GameCloudSettings {
  soundEnabled: boolean;
  ballSkinId: string;
  ballColorPref: string;
  bestScore: number;
}

export interface GameCloudState {
  currentLevel: number;
  maxUnlockedLevel: number;
  selectedTheme: string;
  unlockedThemes: string[];
  settings: GameCloudSettings;
}

const VALID_THEME_IDS = new Set(BG_THEMES.map((t) => t.id));
const VALID_SKIN_IDS = new Set(BALL_SKINS.map((s) => s.id));
const ALL_THEME_IDS = BG_THEMES.map((t) => t.id);

export function createDefaultGameState(): GameCloudState {
  return {
    currentLevel: 1,
    maxUnlockedLevel: 1,
    selectedTheme: 'auto',
    unlockedThemes: [...ALL_THEME_IDS],
    settings: {
      soundEnabled: true,
      ballSkinId: 'classic',
      ballColorPref: 'auto',
      bestScore: 0,
    },
  };
}

function toPositiveInt(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(1, Math.floor(val));
  }
  if (typeof val === 'string') {
    const parsed = parseInt(val, 10);
    if (Number.isFinite(parsed)) {
      return Math.max(1, parsed);
    }
  }
  return fallback;
}

function toNonNegativeInt(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.floor(val));
  }
  if (typeof val === 'string') {
    const parsed = parseInt(val, 10);
    if (Number.isFinite(parsed)) {
      return Math.max(0, parsed);
    }
  }
  return fallback;
}

function normalizeThemeId(val: unknown, fallback: string): string {
  if (typeof val === 'string') {
    if (val === 'auto' || VALID_THEME_IDS.has(val)) {
      return val;
    }
  }
  return fallback;
}

function normalizeUnlockedThemes(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val)) return [...fallback];
  const unique = new Set<string>();
  for (let i = 0; i < val.length; i++) {
    const id = val[i];
    if (typeof id === 'string' && VALID_THEME_IDS.has(id)) {
      unique.add(id);
    }
  }
  if (unique.size === 0) return [...fallback];
  return Array.from(unique);
}

function normalizeSkinId(val: unknown, fallback: string): string {
  if (typeof val === 'string' && VALID_SKIN_IDS.has(val)) {
    return val;
  }
  return fallback;
}

function normalizeColorPref(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().toLowerCase();
  if (trimmed === 'auto' || /^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function normalizeGameCloudState(
  raw: unknown,
  base: GameCloudState = createDefaultGameState()
): GameCloudState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  const maxUnlockedLevel = Math.min(
    9999,
    Math.max(
      toPositiveInt(obj.maxUnlockedLevel, base.maxUnlockedLevel),
      toPositiveInt(obj.currentLevel, base.currentLevel)
    )
  );
  const currentLevel = Math.min(
    maxUnlockedLevel,
    toPositiveInt(obj.currentLevel, base.currentLevel)
  );

  const selectedTheme = normalizeThemeId(obj.selectedTheme, base.selectedTheme);
  const unlockedThemes = normalizeUnlockedThemes(obj.unlockedThemes, base.unlockedThemes);

  if (selectedTheme !== 'auto' && !unlockedThemes.includes(selectedTheme)) {
    unlockedThemes.push(selectedTheme);
  }

  return {
    currentLevel,
    maxUnlockedLevel,
    selectedTheme,
    unlockedThemes,
    settings: {
      soundEnabled:
        typeof rawSettings.soundEnabled === 'boolean'
          ? rawSettings.soundEnabled
          : base.settings.soundEnabled,
      ballSkinId: normalizeSkinId(rawSettings.ballSkinId, base.settings.ballSkinId),
      ballColorPref: normalizeColorPref(rawSettings.ballColorPref, base.settings.ballColorPref),
      bestScore: Math.max(
        base.settings.bestScore,
        toNonNegativeInt(rawSettings.bestScore, base.settings.bestScore)
      ),
    },
  };
}

export function readLocalGameState(): GameCloudState {
  const base = createDefaultGameState();
  try {
    const savedJson = localStorage.getItem(PREF_KEYS.CLOUD_STATE);
    if (savedJson) {
      const parsed = JSON.parse(savedJson) as unknown;
      const normalized = normalizeGameCloudState(parsed, base);
      if (normalized) {
        return normalized;
      }
    }

    const legacyLevel = toPositiveInt(localStorage.getItem(PREF_KEYS.LEVEL), 1);
    const legacyMax = Math.max(
      legacyLevel,
      toPositiveInt(localStorage.getItem(PREF_KEYS.MAX_UNLOCKED_LEVEL), legacyLevel)
    );
    const legacyBest = toNonNegativeInt(localStorage.getItem(PREF_KEYS.BEST_LOCAL), 0);
    const legacySkin = localStorage.getItem(PREF_KEYS.BALL_SKIN);
    const legacyColor = localStorage.getItem(PREF_KEYS.BALL_COLOR);
    const legacyBg = localStorage.getItem(PREF_KEYS.BG_THEME);

    return {
      currentLevel: legacyLevel,
      maxUnlockedLevel: legacyMax,
      selectedTheme: normalizeThemeId(legacyBg, 'auto'),
      unlockedThemes: [...ALL_THEME_IDS],
      settings: {
        soundEnabled: true,
        ballSkinId: normalizeSkinId(legacySkin, 'classic'),
        ballColorPref: normalizeColorPref(legacyColor, 'auto'),
        bestScore: legacyBest,
      },
    };
  } catch {
    return base;
  }
}

export function writeLocalGameState(state: GameCloudState): void {
  try {
    localStorage.setItem(PREF_KEYS.CLOUD_STATE, JSON.stringify(state));
    localStorage.setItem(PREF_KEYS.LEVEL, String(state.currentLevel));
    localStorage.setItem(PREF_KEYS.MAX_UNLOCKED_LEVEL, String(state.maxUnlockedLevel));
    localStorage.setItem(PREF_KEYS.BG_THEME, state.selectedTheme);
    localStorage.setItem(PREF_KEYS.BALL_SKIN, state.settings.ballSkinId);
    localStorage.setItem(PREF_KEYS.BALL_COLOR, state.settings.ballColorPref);
    localStorage.setItem(PREF_KEYS.BEST_LOCAL, String(state.settings.bestScore));
  } catch {
    // Ignore storage errors in sandboxed iframes
  }
}
