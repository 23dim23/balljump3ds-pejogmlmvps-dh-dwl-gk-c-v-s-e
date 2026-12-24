/**
 * Протокол обмена сообщениями HUB_BRIDGE_V1 между игрой (iframe)
 * и родительским игровым хабом NEXUS PLAY.
 */

import type { GameCloudState } from '../game/gameState';

export const HUB_PROTOCOL = 'HUB_BRIDGE_V1' as const;
export const HUB_ORIGIN = 'https://gamehubtg-orinao-icjnvsl-e-pkwnd.karpenkoov32.workers.dev';
export const GAME_ID = 'balljump';
export const GAME_VERSION = '1.0.0';

export const HUB_ITEMS = {
  COIN_X2: 'cons_coin_x2',
  XP_BOOST: 'cons_xp_boost',
  PRANK_KIT: 'cons_prank_kit',
} as const;

export type HubGameResult = 'win' | 'loss' | 'abort';

export interface HubUser {
  id: number;
  username: string;
  avatarUrl: string | null;
  equippedSkins: string[];
}

export interface HubInitPayload {
  sessionToken: string;
  gameId: string;
  user: HubUser;
  locale: string;
  soundEnabled: boolean;
  theme?: string;
  gameState?: unknown;
}

export interface HubGameStateSavedPayload {
  savedAt?: string | number;
  state?: unknown;
  version?: number;
}

export interface HubGameStateErrorPayload {
  code?: string;
  message?: string;
  reason?: string;
}

export interface HubPurchaseGrantedPayload {
  itemId: string;
  grantedAt: string | number;
}

export interface HubPurchaseFailedPayload {
  itemId: string;
  reason?: string;
}

export interface HubAchievementUnlockedPayload {
  achievementId: string;
  title?: string;
  rewardCoins?: number;
  rewardXp?: number;
  alreadyUnlocked?: boolean;
}

export interface HubMessage<TPayload = unknown> {
  protocol: typeof HUB_PROTOCOL;
  type: string;
  requestId: string;
  payload: TPayload;
}

export interface HubBridgeHandlers {
  onInit?: (payload: HubInitPayload) => void;
  onPause?: () => void;
  onResume?: () => void;
  onAudioToggle?: (soundEnabled: boolean) => void;
  onPurchaseGranted?: (payload: HubPurchaseGrantedPayload) => void;
  onPurchaseFailed?: (payload: HubPurchaseFailedPayload) => void;
  onAchievementUnlocked?: (payload: HubAchievementUnlockedPayload) => void;
  onGameStateSaved?: (payload: HubGameStateSavedPayload) => void;
  onGameStateError?: (payload: HubGameStateErrorPayload) => void;
}

const STANDALONE_USER: HubUser = {
  id: 10001,
  username: 'Игрок',
  avatarUrl: null,
  equippedSkins: [],
};

function generateRequestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getSafeReferrerOrigin(): string | null {
  try {
    if (!document.referrer) return null;
    const parsed = new URL(document.referrer);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function isLocalDevHost(): boolean {
  const host = window.location.hostname;
  return Boolean(import.meta.env.DEV) || host === 'localhost' || host === '127.0.0.1';
}

function buildAllowedOrigins(): Set<string> {
  const set = new Set<string>([HUB_ORIGIN]);
  if (isLocalDevHost()) {
    const refOrigin = getSafeReferrerOrigin();
    if (refOrigin) {
      set.add(refOrigin);
    }
  }
  return set;
}

class HubBridgeClient {
  private readonly allowedOrigins: Set<string>;
  private readonly isInsideHubFrame: boolean;
  private targetOrigin: string | null = null;

  private sessionToken: string | null = null;
  private sessionConsumed = false;
  private readySent = false;
  private initialized = false;

  private user: HubUser = { ...STANDALONE_USER };
  private soundEnabled = true;
  private locale = 'ru';
  private theme = 'dark';

  private handlers: HubBridgeHandlers = {};
  private heartbeatTimer: number | null = null;
  private initFallbackTimer: number | null = null;
  private saveThrottleTimer: number | null = null;
  private lastSaveSentAt = 0;
  private lastSavedJson = '';
  private pendingSaveState: GameCloudState | null = null;
  private isHeartbeatActive = false;
  private isListening = false;

  constructor() {
    this.isInsideHubFrame = window.parent !== window;
    this.allowedOrigins = buildAllowedOrigins();

    if (this.isInsideHubFrame) {
      const refOrigin = getSafeReferrerOrigin();
      if (refOrigin && this.allowedOrigins.has(refOrigin)) {
        this.targetOrigin = refOrigin;
      } else {
        this.targetOrigin = HUB_ORIGIN;
      }
    }
  }

  public get isInsideHub(): boolean {
    return this.isInsideHubFrame;
  }

  public get isConnectedToHub(): boolean {
    return this.initialized && this.sessionToken !== null;
  }

  public get currentUser(): HubUser {
    return this.user;
  }

  public get currentSessionToken(): string | null {
    return this.sessionToken;
  }

  public get initialSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  public get currentLocale(): string {
    return this.locale;
  }

  public get currentTheme(): string {
    return this.theme;
  }

  public start(handlers: HubBridgeHandlers): () => void {
    this.handlers = handlers;

    if (!this.isListening) {
      window.addEventListener('message', this.handleMessage);
      this.isListening = true;
    }

    if (!this.isInsideHubFrame) {
      this.activateStandalone();
    } else {
      if (!this.readySent) {
        this.readySent = true;
        this.send('GAME_READY', {
          gameId: GAME_ID,
          version: GAME_VERSION,
        });
      }

      // Если превью открыто внутри стороннего iframe (например, AI Studio), не зависаем в ожидании GAME_INIT
      if (!this.initialized && this.initFallbackTimer === null) {
        this.initFallbackTimer = window.setTimeout(() => {
          this.initFallbackTimer = null;
          if (!this.initialized) {
            this.activateStandalone();
          }
        }, 1200);
      }
    }

    return () => {
      this.stopHeartbeat();
      if (this.saveThrottleTimer !== null) {
        window.clearTimeout(this.saveThrottleTimer);
        this.saveThrottleTimer = null;
      }
      if (this.initFallbackTimer !== null) {
        window.clearTimeout(this.initFallbackTimer);
        this.initFallbackTimer = null;
      }
      if (this.isListening) {
        window.removeEventListener('message', this.handleMessage);
        this.isListening = false;
      }
    };
  }

  public setHandlers(handlers: HubBridgeHandlers): void {
    this.handlers = handlers;
  }

  private activateStandalone(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.user = { ...STANDALONE_USER };
    this.soundEnabled = true;
    this.sessionToken = null;
    this.handlers.onInit?.({
      sessionToken: '',
      gameId: GAME_ID,
      user: this.user,
      locale: 'ru',
      soundEnabled: true,
      theme: 'dark',
      gameState: null,
    });
  }

  private send<TPayload>(type: string, payload: TPayload): boolean {
    if (!this.isInsideHubFrame || !this.targetOrigin) {
      return false;
    }
    if (!this.allowedOrigins.has(this.targetOrigin)) {
      return false;
    }

    const message: HubMessage<TPayload> = {
      protocol: HUB_PROTOCOL,
      type,
      requestId: generateRequestId(),
      payload,
    };

    try {
      window.parent.postMessage(message, this.targetOrigin);
      return true;
    } catch {
      return false;
    }
  }

  private readonly handleMessage = (event: MessageEvent): void => {
    if (event.source !== window.parent) return;
    if (!this.allowedOrigins.has(event.origin)) return;

    const data = event.data as Partial<HubMessage<unknown>> | null | undefined;
    if (!data || data.protocol !== HUB_PROTOCOL || typeof data.type !== 'string') {
      return;
    }

    // Фиксируем проверенный origin родительского хаба для всех ответных сообщений
    this.targetOrigin = event.origin;

    switch (data.type) {
      case 'GAME_INIT': {
        if (this.initFallbackTimer !== null) {
          window.clearTimeout(this.initFallbackTimer);
          this.initFallbackTimer = null;
        }
        const payload = data.payload as Partial<HubInitPayload> | undefined;
        if (!payload) return;

        this.initialized = true;
        this.sessionToken = typeof payload.sessionToken === 'string' && payload.sessionToken.length > 0
          ? payload.sessionToken
          : null;
        this.sessionConsumed = false;

        this.user = {
          id: typeof payload.user?.id === 'number' ? payload.user.id : STANDALONE_USER.id,
          username: typeof payload.user?.username === 'string' && payload.user.username.trim().length > 0
            ? payload.user.username.trim()
            : STANDALONE_USER.username,
          avatarUrl: typeof payload.user?.avatarUrl === 'string' ? payload.user.avatarUrl : null,
          equippedSkins: Array.isArray(payload.user?.equippedSkins)
            ? payload.user.equippedSkins.filter((id): id is string => typeof id === 'string')
            : [],
        };

        this.locale = typeof payload.locale === 'string' ? payload.locale : 'ru';
        this.soundEnabled = typeof payload.soundEnabled === 'boolean' ? payload.soundEnabled : true;
        this.theme = typeof payload.theme === 'string' ? payload.theme : 'dark';

        this.handlers.onInit?.({
          sessionToken: this.sessionToken ?? '',
          gameId: typeof payload.gameId === 'string' ? payload.gameId : GAME_ID,
          user: this.user,
          locale: this.locale,
          soundEnabled: this.soundEnabled,
          theme: this.theme,
          gameState: payload.gameState ?? null,
        });
        break;
      }

      case 'HUB_PAUSE': {
        this.handlers.onPause?.();
        break;
      }

      case 'HUB_RESUME': {
        this.handlers.onResume?.();
        break;
      }

      case 'AUDIO_TOGGLE': {
        const payload = data.payload as { soundEnabled?: unknown } | undefined;
        if (typeof payload?.soundEnabled === 'boolean') {
          this.soundEnabled = payload.soundEnabled;
          this.handlers.onAudioToggle?.(payload.soundEnabled);
        }
        break;
      }

      case 'PURCHASE_GRANTED': {
        const payload = data.payload as Partial<HubPurchaseGrantedPayload> | undefined;
        if (typeof payload?.itemId === 'string') {
          this.handlers.onPurchaseGranted?.({
            itemId: payload.itemId,
            grantedAt: payload.grantedAt ?? Date.now(),
          });
        }
        break;
      }

      case 'PURCHASE_FAILED': {
        const payload = data.payload as Partial<HubPurchaseFailedPayload> | undefined;
        if (typeof payload?.itemId === 'string') {
          this.handlers.onPurchaseFailed?.({
            itemId: payload.itemId,
            reason: typeof payload.reason === 'string' ? payload.reason : undefined,
          });
        }
        break;
      }

      case 'ACHIEVEMENT_UNLOCKED': {
        const payload = data.payload as Partial<HubAchievementUnlockedPayload> | undefined;
        if (typeof payload?.achievementId === 'string') {
          this.handlers.onAchievementUnlocked?.({
            achievementId: payload.achievementId,
            title: typeof payload.title === 'string' ? payload.title : undefined,
            rewardCoins: typeof payload.rewardCoins === 'number' ? payload.rewardCoins : undefined,
            rewardXp: typeof payload.rewardXp === 'number' ? payload.rewardXp : undefined,
            alreadyUnlocked: Boolean(payload.alreadyUnlocked),
          });
        }
        break;
      }

      case 'GAME_STATE_SAVED': {
        const payload = (data.payload ?? {}) as Partial<HubGameStateSavedPayload>;
        this.handlers.onGameStateSaved?.({
          savedAt: payload.savedAt,
          state: payload.state,
          version: typeof payload.version === 'number' ? payload.version : undefined,
        });
        break;
      }

      case 'GAME_STATE_ERROR': {
        const payload = (data.payload ?? {}) as Partial<HubGameStateErrorPayload>;
        this.handlers.onGameStateError?.({
          code: typeof payload.code === 'string' ? payload.code : undefined,
          message: typeof payload.message === 'string' ? payload.message : undefined,
          reason: typeof payload.reason === 'string' ? payload.reason : undefined,
        });
        break;
      }

      default:
        break;
    }
  };

  public startHeartbeat(): void {
    if (this.isHeartbeatActive) return;
    this.isHeartbeatActive = true;
    this.sendHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      this.sendHeartbeat();
    }, 15_000);
  }

  public stopHeartbeat(): void {
    this.isHeartbeatActive = false;
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private sendHeartbeat(): void {
    if (!this.sessionToken || this.sessionConsumed) return;
    this.send('GAME_HEARTBEAT', {
      sessionToken: this.sessionToken,
    });
  }

  public finishMatch(score: number, result: HubGameResult, durationSec: number): boolean {
    this.stopHeartbeat();
    if (!this.sessionToken || this.sessionConsumed) {
      return false;
    }

    const safeDuration = Math.max(1, Math.round(durationSec));
    const safeRawScore = Math.max(0, Math.floor(Number.isFinite(score) ? score : 0));
    // Страховка античита: не превышаем разумный потолок очков в секунду
    const safeScore = result === 'abort' ? 0 : Math.min(safeRawScore, safeDuration * 120);

    this.sessionConsumed = true;
    return this.send('GAME_FINISH', {
      sessionToken: this.sessionToken,
      score: safeScore,
      result,
      durationSec: safeDuration,
      telemetry: { cheatFlag: false },
    });
  }

  public requestPurchase(itemId: string, context: string): boolean {
    return this.send('REQUEST_PURCHASE', { itemId, context });
  }

  public unlockAchievement(achievementId: string): boolean {
    return this.send('UNLOCK_ACHIEVEMENT', { achievementId });
  }

  public reportError(code: string, message: string): void {
    this.send('GAME_ERROR', { code, message });
  }

  public markSyncedStateJson(state: GameCloudState): void {
    try {
      this.lastSavedJson = JSON.stringify(state);
    } catch {
      this.lastSavedJson = '';
    }
  }

  public saveGameState(state: GameCloudState, options?: { immediate?: boolean }): boolean {
    const SAVE_THROTTLE_MS = 1500;
    let serialized = '';
    try {
      serialized = JSON.stringify(state);
    } catch {
      return false;
    }

    if (serialized === this.lastSavedJson && this.pendingSaveState === null) {
      return false;
    }

    this.pendingSaveState = state;

    const dispatch = (): boolean => {
      const latest = this.pendingSaveState;
      this.pendingSaveState = null;
      if (this.saveThrottleTimer !== null) {
        window.clearTimeout(this.saveThrottleTimer);
        this.saveThrottleTimer = null;
      }
      if (!latest) return false;

      let latestJson = '';
      try {
        latestJson = JSON.stringify(latest);
      } catch {
        return false;
      }
      if (latestJson === this.lastSavedJson) {
        return false;
      }

      const sent = this.send('SAVE_GAME_STATE', { state: latest });
      if (sent) {
        this.lastSavedJson = latestJson;
        this.lastSaveSentAt = Date.now();
      }
      return sent;
    };

    const elapsed = Date.now() - this.lastSaveSentAt;
    if (options?.immediate || elapsed >= SAVE_THROTTLE_MS) {
      return dispatch();
    }

    if (this.saveThrottleTimer === null) {
      const delay = Math.max(250, SAVE_THROTTLE_MS - elapsed);
      this.saveThrottleTimer = window.setTimeout(() => {
        this.saveThrottleTimer = null;
        dispatch();
      }, delay);
    }
    return false;
  }

  public flushPendingGameState(): void {
    if (!this.pendingSaveState) return;
    this.saveGameState(this.pendingSaveState, { immediate: true });
  }
}

export const hubBridge = new HubBridgeClient();
