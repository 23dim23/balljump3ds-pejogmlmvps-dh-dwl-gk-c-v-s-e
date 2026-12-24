import { Check, Lock, X } from 'lucide-react';

interface LevelPickerSheetProps {
  currentLevel: number;
  maxUnlockedLevel: number;
  onSelectLevel: (levelNum: number) => void;
  onClose: () => void;
}

export function LevelPickerSheet({
  currentLevel,
  maxUnlockedLevel,
  onSelectLevel,
  onClose,
}: LevelPickerSheetProps) {
  const totalSlots = Math.max(12, Math.ceil((maxUnlockedLevel + 3) / 4) * 4);
  const levels = Array.from({ length: totalSlots }, (_, idx) => idx + 1);

  return (
    <div
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex max-h-[54dvh] flex-col rounded-t-[28px] border-t border-white/14 bg-[#0B0E14]/96 text-slate-50 shadow-[0_-18px_48px_rgba(0,0,0,0.65)]"
      role="dialog"
      aria-label="Выбор уровня"
    >
      <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20" />

      <div className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-tight text-white">
            Уровни
          </h2>
          <p className="truncate text-xs text-slate-400">
            Открыто: {maxUnlockedLevel} · Текущий: {currentLevel}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть выбор уровней"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/6 text-slate-200 transition active:scale-95 hover:bg-white/12"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="safe-bottom no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pt-1 [touch-action:pan-y]">
        <div className="grid grid-cols-4 gap-2 pb-2 sm:grid-cols-6">
          {levels.map((lvl) => {
            const isUnlocked = lvl <= maxUnlockedLevel;
            const isCurrent = lvl === currentLevel;
            const isPassed = lvl < maxUnlockedLevel;

            return (
              <button
                key={lvl}
                type="button"
                disabled={!isUnlocked}
                onClick={() => onSelectLevel(lvl)}
                aria-pressed={isCurrent}
                aria-label={isUnlocked ? `Уровень ${lvl}` : `Уровень ${lvl} закрыт`}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl border font-display text-base font-extrabold tabular-nums transition ${
                  isCurrent
                    ? 'border-[#00D2FF] bg-[#00D2FF]/18 text-[#00D2FF] shadow-[0_0_0_1px_rgba(0,210,255,0.35)]'
                    : isUnlocked
                      ? 'border-white/14 bg-white/[0.05] text-white active:scale-95 hover:border-white/30'
                      : 'cursor-not-allowed border-white/6 bg-white/[0.02] text-slate-600'
                }`}
              >
                {isUnlocked ? (
                  <>
                    <span>{lvl}</span>
                    {isPassed && !isCurrent && (
                      <Check className="h-3 w-3 text-[#F5B942]" />
                    )}
                  </>
                ) : (
                  <Lock className="h-4 w-4" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
