import { useMemo } from 'react';
import { Sparkles, X } from 'lucide-react';
import { BG_THEMES, drawBgCardDecor, findBgTheme, type BgThemeDef } from '../game/bgThemes';

interface BgStudioSheetProps {
  selectedBgId: string;
  effectiveBgId: string;
  onSelectBg: (bgId: string) => void;
  onClose: () => void;
}

const thumbCache = new Map<string, string>();

function getThemeThumbUrl(theme: BgThemeDef): string {
  const cached = thumbCache.get(theme.id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 150;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  theme.draw(ctx, canvas.width, canvas.height);
  drawBgCardDecor(ctx, canvas.width, canvas.height, theme.id);
  const url = canvas.toDataURL('image/png');
  thumbCache.set(theme.id, url);
  return url;
}

export function BgStudioSheet({
  selectedBgId,
  effectiveBgId,
  onSelectBg,
  onClose,
}: BgStudioSheetProps) {
  const isAuto = selectedBgId === 'auto';
  const currentTheme = useMemo(() => findBgTheme(effectiveBgId), [effectiveBgId]);

  const themeThumbs = useMemo(() => {
    return BG_THEMES.map((theme) => ({
      id: theme.id,
      name: theme.name,
      url: getThemeThumbUrl(theme),
    }));
  }, []);

  return (
    <div
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex max-h-[54dvh] flex-col rounded-t-[28px] border-t border-white/14 bg-[#0B0E14]/96 text-slate-50 shadow-[0_-18px_48px_rgba(0,0,0,0.65)]"
      role="dialog"
      aria-label="Выбор мира и фона"
    >
      <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20" />

      <div className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-tight text-white">
            Мир и фон
          </h2>
          <p className="truncate text-xs text-slate-400">
            {isAuto ? `Авто · ${currentTheme.name}` : currentTheme.name}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть меню миров"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/6 text-slate-200 transition active:scale-95 hover:bg-white/12"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="safe-bottom no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pt-1 [touch-action:pan-y]">
        <div className="grid grid-cols-3 gap-2.5 pb-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onSelectBg('auto')}
            aria-pressed={isAuto}
            className={`relative flex aspect-[4/5] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border p-2 transition active:scale-95 ${
              isAuto
                ? 'border-[#00D2FF] bg-[linear-gradient(155deg,#12223A_0%,#0B0E14_100%)] shadow-[0_0_0_1px_rgba(0,210,255,0.4)]'
                : 'border-white/12 bg-[linear-gradient(155deg,#151D2B_0%,#0B0E14_100%)] hover:border-white/30'
            }`}
          >
            <Sparkles className="h-6 w-6 text-[#00D2FF]" />
            <span className="text-xs font-bold text-white">Авто</span>
            <span className="text-[10px] leading-tight text-slate-400">
              По уровням
            </span>
          </button>

          {themeThumbs.map((theme) => {
            const active = selectedBgId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectBg(theme.id)}
                aria-pressed={active}
                className={`group relative aspect-[4/5] overflow-hidden rounded-2xl border transition active:scale-95 ${
                  active
                    ? 'border-[#00D2FF] shadow-[0_0_0_1px_rgba(0,210,255,0.4)]'
                    : 'border-white/12 hover:border-white/35'
                }`}
              >
                {theme.url ? (
                  <img
                    src={theme.url}
                    alt={theme.name}
                    className="h-full w-full object-cover"
                    draggable={false}
                  />
                ) : (
                  <div className="h-full w-full bg-[#141B29]" />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,rgba(11,14,20,0.92),rgba(11,14,20,0))] px-2 pb-1.5 pt-5 text-left">
                  <span className="block truncate text-[11px] font-semibold leading-tight text-white">
                    {theme.name}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
