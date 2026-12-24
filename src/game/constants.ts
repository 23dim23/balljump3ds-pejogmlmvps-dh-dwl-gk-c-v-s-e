import * as THREE from 'three';

export const PREF_KEYS = {
  CLOUD_STATE: 'balljump_game_state_v1',
  BEST_LOCAL: 'balljump_local_best_v1',
  LEVEL: 'balljump_level_v1',
  MAX_UNLOCKED_LEVEL: 'balljump_max_unlocked_level_v1',
  BALL_SKIN: 'balljump_skin_id_v1',
  BALL_COLOR: 'balljump_ball_color_v1',
  BG_THEME: 'balljump_bg_id_v1',
} as const;

export const SECTOR_COUNT = 12;
export const SECTOR_ANGLE = (Math.PI * 2) / SECTOR_COUNT;

export const SECTOR_TYPE = {
  EMPTY: 0,
  SAFE: 1,
  DANGER: 2,
  FINISH: 3,
} as const;

export type SectorType = (typeof SECTOR_TYPE)[keyof typeof SECTOR_TYPE];

export const COLUMN_RADIUS = 1.12;
export const PLATFORM_RADIUS = 3.35;
export const PLATFORM_HEIGHT = 0.46;
export const FLOOR_SPACING = 3.15;

export const BALL_RADIUS = 0.42;
export const BALL_ORBIT_RADIUS = 2.25;
export const GRAVITY = -34.0;
export const MAX_FALL_SPEED = -24.0;
export const BOUNCE_VELOCITY = 10.6;

export const SUPER_COMBO_THRESHOLD = 3;
export const MAX_DECALS = 28;
export const TRAIL_COUNT = 14;
export const PARTICLE_POOL_SIZE = 44;
export const SHARD_POOL_SIZE = 72;

export type GamePhase = 'start' | 'playing' | 'gameover' | 'victory';

export interface LevelPalette {
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  fog: number;
  safe: number;
  column: number;
  ball: number;
  ballBand: number;
  danger: number;
  accentCss: string;
}

export const LEVEL_PALETTES: LevelPalette[] = [
  {
    bgTop: '#0B0E14',
    bgMid: '#121926',
    bgBottom: '#1C2840',
    fog: 0x0f1624,
    safe: 0xf5b942,
    column: 0x161d2b,
    ball: 0x00d2ff,
    ballBand: 0xffffff,
    danger: 0xff2247,
    accentCss: '#00D2FF',
  },
  {
    bgTop: '#0E1220',
    bgMid: '#1E2542',
    bgBottom: '#343D6B',
    fog: 0x1b223d,
    safe: 0x34d399,
    column: 0x131826,
    ball: 0xf5b942,
    ballBand: 0xf97316,
    danger: 0xff1e42,
    accentCss: '#34D399',
  },
  {
    bgTop: '#0B171B',
    bgMid: '#12313A',
    bgBottom: '#1F5661',
    fog: 0x14333b,
    safe: 0xf8fafc,
    column: 0x131a24,
    ball: 0x00d2ff,
    ballBand: 0xf5b942,
    danger: 0xff2244,
    accentCss: '#00D2FF',
  },
  {
    bgTop: '#0D1321',
    bgMid: '#1B2A47',
    bgBottom: '#2F4D78',
    fog: 0x1b2d4d,
    safe: 0x38bdf8,
    column: 0x141b28,
    ball: 0xf5b942,
    ballBand: 0xfb7185,
    danger: 0xff2448,
    accentCss: '#F5B942',
  },
  {
    bgTop: '#101224',
    bgMid: '#1F254A',
    bgBottom: '#37427A',
    fog: 0x20274a,
    safe: 0xc084fc,
    column: 0x141926,
    ball: 0x4ade80,
    ballBand: 0xfef08a,
    danger: 0xff1e3c,
    accentCss: '#C084FC',
  },
];

export function setTextureColorSpace(tex: THREE.Texture): void {
  tex.colorSpace = THREE.SRGBColorSpace;
}

export function makePrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const loseExt = gl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface GameSnapshot {
  phase: GamePhase;
  level: number;
  maxUnlockedLevel: number;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  floorsPassed: number;
  totalFloors: number;
  comboCount: number;
  isSuperMode: boolean;
  smashBonusCount: number;
  bonusSpheresCollected: number;
  isPaused: boolean;
  soundEnabled: boolean;
  ballSkinId: string;
  ballColorPref: string;
  bgThemeId: string;
  effectiveBgId: string;
  durationSec: number;
  scoreBumpKey: number;
}
