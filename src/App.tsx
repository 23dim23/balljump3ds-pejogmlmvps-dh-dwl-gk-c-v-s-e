import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BallStudioSheet } from './components/BallStudioSheet';
import { BgStudioSheet } from './components/BgStudioSheet';
import { BoostersSheet } from './components/BoostersSheet';
import { LevelPickerSheet } from './components/LevelPickerSheet';
import { LEVEL_PALETTES, type GameSnapshot } from './game/constants';
import { HelixEngine } from './game/HelixEngine';
import { SoundEngine } from './game/sound';
import { HUB_ITEMS, hubBridge } from './services/hubBridge';

type ActiveSheet = 'none' | 'balls' | 'bgs' | 'boosters' | 'levels';

interface ToastItem {
  id: number;
  tone: 'info' | 'success' | 'gold' | 'error';
  text: string;
}

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'start',
  level: 1,
  maxUnlockedLevel: 1,
  score: 0,
  bestScore: 0,
  isNewRecord: false,
  floorsPassed: 0,
  totalFloors: 1,
  comboCount: 0,
  isSuperMode: false,
  smashBonusCount: 0,
  bonusSpheresCollected: 0,
  isPaused: false,
  soundEnabled: true,
  ballSkinId: 'classic',
  ballColorPref: 'auto',
  bgThemeId: 'auto',
  effectiveBgId: 'cosmos',
  durationSec: 0,
  scoreBumpKey: 0,
};

function getBoosterLabel(itemId: string): string {
  switch (itemId) {
    case HUB_ITEMS.COIN_X2:
      return 'Монеты ×2';
    case HUB_ITEMS.XP_BOOST:
      return 'XP +50%';
    case HUB_ITEMS.PRANK_KIT:
      return 'Набор ловушек';
    default:
      return itemId;
  }
}

function formatNumber(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('ru-RU');
}

export default function App() {
  const webglContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HelixEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const toastIdRef = useRef(0);
  const toastTimersRef = useRef<number[]>([]);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>('none');
  const [activeBoosters, setActiveBoosters] = useState<string[]>([]);
  const [isConnectedToHub, setIsConnectedToHub] = useState(false);
  const [errorState, setErrorState] = useState<{ code: string; message: string } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((tone: ToastItem['tone'], text: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, tone, text }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
      toastTimersRef.current = toastTimersRef.current.filter((t) => t !== timer);
    }, 3200);
    toastTimersRef.current.push(timer);
  }, []);

  useEffect(() => {
    const container = webglContainerRef.current;
    if (!container) return;

    const sound = new SoundEngine();
    soundRef.current = sound;

    const engine = new HelixEngine(
      container,
      {
        onSnapshot(nextSnap) {
          setSnapshot(nextSnap);
        },
        onMatchStart() {
          hubBridge.startHeartbeat();
        },
        onMatchFinish({ score, result, durationSec }) {
          hubBridge.finishMatch(score, result, durationSec);
        },
        onStateChange(nextState, options) {
          hubBridge.saveGameState(nextState, options);
        },
        onError(code, message) {
          setErrorState({ code, message });
          hubBridge.reportError(code, message);
        },
      },
      sound
    );
    engineRef.current = engine;

    const stopBridge = hubBridge.start({
      onInit(payload) {
        setIsConnectedToHub(Boolean(payload.sessionToken));
        engine.setSoundEnabled(payload.soundEnabled, false);
        if (payload.gameState !== null && payload.gameState !== undefined) {
          const applied = engine.applyCloudState(payload.gameState);
          if (applied) {
            hubBridge.markSyncedStateJson(applied);
          }
        }
        engine.setHubEquippedSkins(payload.user.equippedSkins);
      },
      onPause() {
        engine.setHubPaused(true);
      },
      onResume() {
        engine.setHubPaused(false);
      },
      onAudioToggle(soundEnabled) {
        sound.setEnabled(soundEnabled);
        engine.setSoundEnabled(soundEnabled);
      },
      onPurchaseGranted(payload) {
        setActiveBoosters((prev) =>
          prev.includes(payload.itemId) ? prev : [...prev, payload.itemId]
        );
        pushToast('gold', `Активировано: ${getBoosterLabel(payload.itemId)}`);
      },
      onPurchaseFailed(payload) {
        pushToast(
          'error',
          payload.reason?.trim()
            ? payload.reason.trim()
            : `Не удалось активировать ${getBoosterLabel(payload.itemId)}`
        );
      },
      onAchievementUnlocked(payload) {
        const title = payload.title?.trim() || 'Новое достижение';
        const rewardParts: string[] = [];
        if (typeof payload.rewardCoins === 'number' && payload.rewardCoins > 0) {
          rewardParts.push(`+${payload.rewardCoins} мон.`);
        }
        if (typeof payload.rewardXp === 'number' && payload.rewardXp > 0) {
          rewardParts.push(`+${payload.rewardXp} XP`);
        }
        const suffix = rewardParts.length > 0 ? ` · ${rewardParts.join(' ')}` : '';
        pushToast('gold', `${title}${suffix}`);
      },
      onGameStateSaved() {
        // Облачное сохранение подтверждено хабом — не шумим тостом на каждое действие
      },
      onGameStateError(payload) {
        const msg =
          payload.message?.trim() ||
          payload.reason?.trim() ||
          'Не удалось сохранить прогресс в хабе';
        pushToast('error', msg);
      },
    });

    const handleGlobalError = (event: ErrorEvent) => {
      hubBridge.reportError('RUNTIME_ERROR', event.message || 'Непредвиденная ошибка');
    };
    window.addEventListener('error', handleGlobalError);

    return () => {
      window.removeEventListener('error', handleGlobalError);
      hubBridge.flushPendingGameState();
      stopBridge();
      toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      toastTimersRef.current = [];
      engine.dispose();
      engineRef.current = null;
      sound.dispose();
      soundRef.current = null;
    };
  }, [pushToast]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (activeSheet === 'balls') {
      engine.setStudioMode('balls');
    } else if (activeSheet === 'bgs') {
      engine.setStudioMode('bgs');
    } else {
      engine.setStudioMode('none');
      engine.setModalOpen(activeSheet === 'boosters' || activeSheet === 'levels');
    }
  }, [activeSheet]);

  const handleToggleSheet = useCallback((sheet: ActiveSheet) => {
    soundRef.current?.unlock();
    setActiveSheet((prev) => (prev === sheet ? 'none' : sheet));
  }, []);

  const handleToggleSound = useCallback(() => {
    soundRef.current?.unlock();
    engineRef.current?.toggleSound();
  }, []);

  const handleSelectSkin = useCallback((skinId: string) => {
    soundRef.current?.unlock();
    engineRef.current?.selectBallSkin(skinId);
  }, []);

  const handleSelectColor = useCallback((colorPref: string) => {
    soundRef.current?.unlock();
    engineRef.current?.selectBallColor(colorPref);
  }, []);

  const handleSelectBg = useCallback((bgId: string) => {
    soundRef.current?.unlock();
    engineRef.current?.selectBgTheme(bgId);
  }, []);

  const handleStart = useCallback(() => {
    soundRef.current?.unlock();
    setActiveSheet('none');
    engineRef.current?.startFromOverlay();
  }, []);

  const handleRestart = useCallback(() => {
    soundRef.current?.unlock();
    setActiveSheet('none');
    engineRef.current?.restartLevel();
  }, []);

  const handleNextLevel = useCallback(() => {
    soundRef.current?.unlock();
    setActiveSheet('none');
    engineRef.current?.goNextLevel();
  }, []);

  const handleSelectLevel = useCallback((levelNum: number) => {
    soundRef.current?.unlock();
    setActiveSheet('none');
    engineRef.current?.selectLevel(levelNum);
  }, []);

  const handleRequestPurchase = useCallback(
    (itemId: string, context: string) => {
      soundRef.current?.unlock();
      const sent = hubBridge.requestPurchase(itemId, context);
      if (!sent) {
        pushToast('info', 'Покупка бустеров доступна внутри хаба NEXUS PLAY');
      }
    },
    [pushToast]
  );

  const defaultLevelBallHex = useMemo(() => {
    const pal = LEVEL_PALETTES[(snapshot.level - 1) % LEVEL_PALETTES.length];
    return `#${pal.ball.toString(16).padStart(6, '0')}`;
  }, [snapshot.level]);

  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((snapshot.floorsPassed / Math.max(1, snapshot.totalFloors)) * 100))
  );

  const isStudioOpen = activeSheet === 'balls' || activeSheet === 'bgs';
  const showScoreHud = snapshot.phase !== 'start' && !isStudioOpen;
  const activeBoosterLabels = activeBoosters.map(getBoosterLabel);
  const hasCoinX2 = activeBoosters.includes(HUB_ITEMS.COIN_X2);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#0B0E14] text-slate-50">
      {/* Изолированный контейнер для WebGL Canvas */}
      <div
        ref={webglContainerRef}
        className="absolute inset-0 z-0 h-full w-full touch-none"
      />

      {/* Слой HUD и экранов */}
      <div className="pointer-events-none relative z-10 flex h-full w-full flex-col justify-between">
        {/* Верхняя панель */}
        <header className="safe-top flex shrink-0 items-center justify-between gap-2.5 px-3.5">
          <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleSheet('levels')}
              aria-label={`Выбор уровня. Текущий: ${snapshot.level}, открыто: ${snapshot.maxUnlockedLevel}`}
              aria-pressed={activeSheet === 'levels'}
              className="font-display flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl bg-[#00D2FF] px-2 text-sm font-extrabold tabular-nums text-[#0B0E14] transition active:scale-95 hover:bg-[#3adfff]"
            >
              {snapshot.level}
            </button>
            <div className="h-2.5 min-w-[60px] max-w-[140px] flex-1 overflow-hidden rounded-full bg-white/14">
              <div
                className="h-full rounded-full bg-[#00D2FF] transition-[width] duration-150 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-display flex h-8 min-w-8 shrink-0 items-center justify-center rounded-xl border border-white/14 bg-[#0B0E14]/70 px-2 text-sm font-bold tabular-nums text-slate-200">
              {snapshot.level + 1}
            </span>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleSheet('boosters')}
              aria-label="Бустеры хаба"
              aria-pressed={activeSheet === 'boosters'}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 ${
                activeSheet === 'boosters' || activeBoosters.length > 0
                  ? 'border-[#F5B942]/60 bg-[#F5B942]/18 text-[#F5B942]'
                  : 'border-white/12 bg-[#0B0E14]/72 text-slate-200 hover:bg-[#161E2E]/85'
              }`}
            >
              <Zap className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => handleToggleSheet('balls')}
              aria-label="Внешность шара"
              aria-pressed={activeSheet === 'balls'}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 ${
                activeSheet === 'balls'
                  ? 'border-[#00D2FF] bg-[#00D2FF]/20 text-[#00D2FF]'
                  : 'border-white/12 bg-[#0B0E14]/72 text-slate-200 hover:bg-[#161E2E]/85'
              }`}
            >
              <Palette className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => handleToggleSheet('bgs')}
              aria-label="Мир и фон"
              aria-pressed={activeSheet === 'bgs'}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 ${
                activeSheet === 'bgs'
                  ? 'border-[#00D2FF] bg-[#00D2FF]/20 text-[#00D2FF]'
                  : 'border-white/12 bg-[#0B0E14]/72 text-slate-200 hover:bg-[#161E2E]/85'
              }`}
            >
              <Globe className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={snapshot.soundEnabled ? 'Выключить звук' : 'Включить звук'}
              aria-pressed={snapshot.soundEnabled}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 ${
                snapshot.soundEnabled
                  ? 'border-white/12 bg-[#0B0E14]/72 text-slate-200 hover:bg-[#161E2E]/85'
                  : 'border-[#FF2E55]/45 bg-[#FF2E55]/15 text-[#FF2E55]'
              }`}
            >
              {snapshot.soundEnabled ? (
                <Volume2 className="h-5 w-5" />
              ) : (
                <VolumeX className="h-5 w-5" />
              )}
            </button>
          </div>
        </header>

        {/* Тосты событий от хаба */}
        {toasts.length > 0 && (
          <div className="pointer-events-none fixed inset-x-4 top-[72px] z-50 flex flex-col items-center gap-1.5">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`animate-toast-enter max-w-[92vw] rounded-2xl border px-3.5 py-2 text-center text-xs font-bold shadow-[0_10px_28px_rgba(0,0,0,0.45)] ${
                  toast.tone === 'gold'
                    ? 'border-[#F5B942]/45 bg-[#0B0E14]/95 text-[#F5B942]'
                    : toast.tone === 'error'
                      ? 'border-[#FF2E55]/45 bg-[#0B0E14]/95 text-[#FF6B86]'
                      : 'border-[#00D2FF]/35 bg-[#0B0E14]/95 text-slate-100'
                }`}
              >
                {toast.text}
              </div>
            ))}
          </div>
        )}

        {/* Центральный счёт во время игры */}
        {showScoreHud && (
          <div className="flex shrink-0 flex-col items-center px-4 pt-1.5">
            <div
              key={snapshot.scoreBumpKey}
              className="animate-score-bump font-display text-[56px] font-black leading-none tracking-tight tabular-nums text-white drop-shadow-[0_6px_22px_rgba(0,0,0,0.55)] sm:text-[64px]"
            >
              {formatNumber(snapshot.score)}
            </div>

            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 text-xs font-semibold tabular-nums text-slate-200/80 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
              <span>Рекорд {formatNumber(snapshot.bestScore)}</span>
              {activeBoosterLabels.length > 0 && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="text-[#F5B942]">
                    {activeBoosterLabels.join(' · ')}
                  </span>
                </>
              )}
            </div>

            {snapshot.comboCount >= 2 && snapshot.phase === 'playing' && (
              <div
                className={`mt-1.5 font-display text-sm font-extrabold uppercase tracking-wider drop-shadow-[0_3px_12px_rgba(0,0,0,0.65)] ${
                  snapshot.isSuperMode ? 'text-[#FF9E2C]' : 'text-[#00D2FF]'
                }`}
              >
                {snapshot.isSuperMode
                  ? `СУПЕР-УДАР ×${snapshot.comboCount}`
                  : `КОМБО ×${snapshot.comboCount}`}
              </div>
            )}
          </div>
        )}

        {/* Заполнитель середины для start overlay */}
        <div className="flex flex-1 flex-col justify-between">
          {snapshot.phase === 'start' && !isStudioOpen && (
            <>
              <div className="flex flex-col items-center px-4 pt-6 text-center">
                <h1 className="font-display text-[48px] font-black leading-none tracking-tight text-white drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)] sm:text-[56px]">
                  BallJump{' '}
                  <span className="text-[#00D2FF]">3D</span>
                </h1>
                <p className="mt-2 text-xs font-semibold tracking-wide text-slate-200/80 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
                  Уровень {snapshot.level} · Рекорд {formatNumber(snapshot.bestScore)}
                  {activeBoosterLabels.length > 0
                    ? ` · ${activeBoosterLabels.join(' · ')}`
                    : ''}
                </p>
              </div>

              <div className="safe-bottom flex flex-col items-center gap-4 px-4">
                <div className="flex flex-col items-center gap-2">
                  <div className="relative flex h-3 w-36 items-center justify-center rounded-full border border-white/18 bg-[#0B0E14]/55">
                    <div className="animate-swipe-knob h-6 w-6 rounded-full border-2 border-[#00D2FF] bg-[#0B0E14] shadow-[0_0_16px_rgba(0,210,255,0.55)]" />
                  </div>
                  <span className="text-xs font-bold tracking-wide text-slate-100 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                    Свайпай, чтобы вращать
                  </span>
                </div>

                <div className="pointer-events-auto flex w-full max-w-[340px] flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleStart}
                    className="flex min-h-[50px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#00D2FF] px-5 font-display text-base font-extrabold text-[#0B0E14] shadow-[0_10px_30px_rgba(0,210,255,0.3)] transition active:scale-[0.98] hover:bg-[#3adfff]"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    Играть
                  </button>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleSheet('balls')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/14 bg-[#0B0E14]/82 px-2 text-xs font-bold text-slate-100 transition active:scale-95 hover:border-white/30"
                    >
                      <Palette className="h-4 w-4 text-[#00D2FF]" />
                      Шары
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSheet('bgs')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/14 bg-[#0B0E14]/82 px-2 text-xs font-bold text-slate-100 transition active:scale-95 hover:border-white/30"
                    >
                      <Globe className="h-4 w-4 text-[#00D2FF]" />
                      Мир
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSheet('boosters')}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/14 bg-[#0B0E14]/82 px-2 text-xs font-bold text-slate-100 transition active:scale-95 hover:border-white/30"
                    >
                      <Zap className="h-4 w-4 text-[#F5B942]" />
                      Бусты
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Пауза от родительского хаба */}
      {snapshot.isPaused && snapshot.phase === 'playing' && !errorState && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0B0E14]/80 px-6">
          <div className="flex w-full max-w-[280px] flex-col items-center rounded-3xl border border-white/14 bg-[#0B0E14]/96 p-6 text-center shadow-2xl">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00D2FF]/35 bg-[#00D2FF]/12 text-[#00D2FF]">
              <Pause className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-extrabold text-white">
              Пауза
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              Партия приостановлена хабом NEXUS PLAY
            </p>
          </div>
        </div>
      )}

      {/* Окно поражения */}
      {snapshot.phase === 'gameover' && activeSheet === 'none' && !errorState && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0B0E14]/65 px-5">
          <div className="flex w-full max-w-[330px] flex-col items-center rounded-[28px] border border-white/14 bg-[#0B0E14]/96 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
            <h2 className="font-display text-2xl font-extrabold text-white">
              Уровень не пройден
            </h2>
            <p className="mt-1 text-xs font-semibold tabular-nums text-slate-400">
              Уровень {snapshot.level} · Пройдено {progressPct}%
            </p>

            <div className="mt-5 flex w-full flex-col items-center rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4">
              <span className="font-display text-5xl font-black leading-none tabular-nums text-white">
                {formatNumber(snapshot.score)}
              </span>
              <span
                className={`mt-2 text-xs font-bold tabular-nums ${
                  snapshot.isNewRecord ? 'text-[#F5B942]' : 'text-slate-400'
                }`}
              >
                {snapshot.isNewRecord
                  ? `Новый рекорд · ${formatNumber(snapshot.bestScore)}`
                  : `Рекорд: ${formatNumber(snapshot.bestScore)}`}
              </span>
            </div>

            {!hasCoinX2 && (
              <button
                type="button"
                onClick={() =>
                  handleRequestPurchase(
                    HUB_ITEMS.COIN_X2,
                    'Удвоитель монет ×2 для следующего забега BallJump 3D'
                  )
                }
                className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#F5B942]/35 bg-[#F5B942]/12 px-3 text-xs font-bold text-[#F5B942] transition active:scale-[0.98] hover:bg-[#F5B942]/20"
              >
                <Sparkles className="h-4 w-4" />
                Монеты ×2 на след. раунд
              </button>
            )}

            <button
              type="button"
              onClick={handleRestart}
              className="mt-3 flex min-h-[50px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#00D2FF] px-5 font-display text-base font-extrabold text-[#0B0E14] shadow-[0_10px_28px_rgba(0,210,255,0.28)] transition active:scale-[0.98] hover:bg-[#3adfff]"
            >
              <RotateCcw className="h-5 w-5" />
              Заново
            </button>

            <div className="mt-2.5 grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleToggleSheet('balls')}
                className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/12 bg-white/[0.04] px-3 text-xs font-bold text-slate-200 transition active:scale-95 hover:bg-white/[0.09]"
              >
                <Palette className="h-4 w-4 text-[#00D2FF]" />
                Шары
              </button>
              <button
                type="button"
                onClick={() => handleToggleSheet('bgs')}
                className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/12 bg-white/[0.04] px-3 text-xs font-bold text-slate-200 transition active:scale-95 hover:bg-white/[0.09]"
              >
                <Globe className="h-4 w-4 text-[#00D2FF]" />
                Мир
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Окно победы */}
      {snapshot.phase === 'victory' && activeSheet === 'none' && !errorState && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0B0E14]/65 px-5">
          <div className="flex w-full max-w-[330px] flex-col items-center rounded-[28px] border border-[#F5B942]/30 bg-[#0B0E14]/96 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
            <h2 className="font-display text-2xl font-extrabold text-[#F5B942]">
              Уровень {snapshot.level} пройден!
            </h2>
            <p className="mt-1 text-xs font-semibold tabular-nums text-slate-400">
              Открыт уровень {snapshot.level + 1} · Разрушений {snapshot.smashBonusCount} · Сфер {snapshot.bonusSpheresCollected}
            </p>

            <div className="mt-5 flex w-full flex-col items-center rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4">
              <span className="font-display text-5xl font-black leading-none tabular-nums text-white">
                {formatNumber(snapshot.score)}
              </span>
              <span
                className={`mt-2 text-xs font-bold tabular-nums ${
                  snapshot.isNewRecord ? 'text-[#F5B942]' : 'text-slate-400'
                }`}
              >
                {snapshot.isNewRecord
                  ? `Новый рекорд · ${formatNumber(snapshot.bestScore)}`
                  : `Рекорд: ${formatNumber(snapshot.bestScore)}`}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNextLevel}
              className="mt-4 flex min-h-[50px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#F5B942] px-5 font-display text-base font-extrabold text-[#0B0E14] shadow-[0_10px_28px_rgba(245,185,66,0.28)] transition active:scale-[0.98] hover:bg-[#fbca5e]"
            >
              <Play className="h-5 w-5 fill-current" />
              Следующий уровень
            </button>

            <div className="mt-2.5 grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleToggleSheet('balls')}
                className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/12 bg-white/[0.04] px-3 text-xs font-bold text-slate-200 transition active:scale-95 hover:bg-white/[0.09]"
              >
                <Palette className="h-4 w-4 text-[#00D2FF]" />
                Шары
              </button>
              <button
                type="button"
                onClick={() => handleToggleSheet('bgs')}
                className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/12 bg-white/[0.04] px-3 text-xs font-bold text-slate-200 transition active:scale-95 hover:bg-white/[0.09]"
              >
                <Globe className="h-4 w-4 text-[#00D2FF]" />
                Мир
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Выдвижные панели */}
      {activeSheet === 'balls' && (
        <BallStudioSheet
          selectedSkinId={snapshot.ballSkinId}
          selectedColorPref={snapshot.ballColorPref}
          defaultLevelBallHex={defaultLevelBallHex}
          onSelectSkin={handleSelectSkin}
          onSelectColor={handleSelectColor}
          onClose={() => setActiveSheet('none')}
        />
      )}

      {activeSheet === 'bgs' && (
        <BgStudioSheet
          selectedBgId={snapshot.bgThemeId}
          effectiveBgId={snapshot.effectiveBgId}
          onSelectBg={handleSelectBg}
          onClose={() => setActiveSheet('none')}
        />
      )}

      {activeSheet === 'boosters' && (
        <BoostersSheet
          activeBoosters={activeBoosters}
          isConnectedToHub={isConnectedToHub}
          onRequestPurchase={handleRequestPurchase}
          onClose={() => setActiveSheet('none')}
        />
      )}

      {activeSheet === 'levels' && (
        <LevelPickerSheet
          currentLevel={snapshot.level}
          maxUnlockedLevel={snapshot.maxUnlockedLevel}
          onSelectLevel={handleSelectLevel}
          onClose={() => setActiveSheet('none')}
        />
      )}

      {/* Резервный экран при ошибке WebGL */}
      {errorState && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0B0E14] px-6">
          <div className="flex w-full max-w-[320px] flex-col items-center rounded-3xl border border-[#FF2E55]/35 bg-[#121824] p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-[#FF2E55]" />
            <h2 className="mt-3 font-display text-xl font-extrabold text-white">
              Не удалось запустить 3D
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {errorState.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 flex min-h-[46px] w-full items-center justify-center rounded-2xl bg-[#00D2FF] px-4 text-sm font-extrabold text-[#0B0E14]"
            >
              Перезагрузить
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
