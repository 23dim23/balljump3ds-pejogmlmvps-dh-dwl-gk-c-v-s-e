import { useMemo, type ChangeEvent } from 'react';
import { Pipette, X } from 'lucide-react';
import {
  BALL_COLOR_SWATCHES,
  BALL_SKINS,
  findBallSkin,
  getBallColorName,
  type BallSkinDef,
} from '../game/ballSkins';

interface BallStudioSheetProps {
  selectedSkinId: string;
  selectedColorPref: string;
  defaultLevelBallHex: string;
  onSelectSkin: (skinId: string) => void;
  onSelectColor: (colorPref: string) => void;
  onClose: () => void;
}

function buildSvgDataUrl(skin: BallSkinDef, color: string): string {
  const raw = skin.thumb(color).trim();
  const withNs = raw.includes('xmlns=')
    ? raw
    : raw.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}`;
}

function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value);
}

export function BallStudioSheet({
  selectedSkinId,
  selectedColorPref,
  defaultLevelBallHex,
  onSelectSkin,
  onSelectColor,
  onClose,
}: BallStudioSheetProps) {
  const activeSkin = useMemo(() => findBallSkin(selectedSkinId), [selectedSkinId]);

  const effectiveHex =
    selectedColorPref !== 'auto' && isHexColor(selectedColorPref)
      ? selectedColorPref
      : activeSkin.defaultColor ?? defaultLevelBallHex;

  const isCustomHex =
    selectedColorPref !== 'auto' &&
    !BALL_COLOR_SWATCHES.some(
      (sw) => sw.id.toLowerCase() === selectedColorPref.toLowerCase()
    );

  const colorLabel = getBallColorName(selectedColorPref, effectiveHex);

  const skinThumbUrls = useMemo(() => {
    return BALL_SKINS.map((skin) => {
      const thumbColor =
        selectedColorPref !== 'auto' && isHexColor(selectedColorPref)
          ? selectedColorPref
          : skin.defaultColor ?? defaultLevelBallHex;
      return {
        id: skin.id,
        name: skin.name,
        url: buildSvgDataUrl(skin, thumbColor),
      };
    });
  }, [selectedColorPref, defaultLevelBallHex]);

  const handleCustomColorChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (isHexColor(val)) {
      onSelectColor(val.toLowerCase());
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex max-h-[56dvh] flex-col rounded-t-[28px] border-t border-white/14 bg-[#0B0E14]/96 text-slate-50 shadow-[0_-18px_48px_rgba(0,0,0,0.65)]"
      role="dialog"
      aria-label="Выбор шара"
    >
      <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20" />

      <div className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-tight text-white">
            Внешность шара
          </h2>
          <p className="truncate text-xs text-slate-400">
            {activeSkin.name} · {colorLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть меню шаров"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/6 text-slate-200 transition active:scale-95 hover:bg-white/12"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="shrink-0 px-4 pb-3">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5 [touch-action:pan-x]">
          {BALL_COLOR_SWATCHES.map((swatch) => {
            const active =
              selectedColorPref.toLowerCase() === swatch.id.toLowerCase();
            return (
              <button
                key={swatch.id}
                type="button"
                onClick={() => onSelectColor(swatch.id)}
                title={swatch.label}
                aria-label={`Цвет: ${swatch.label}`}
                aria-pressed={active}
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-95 ${
                  active
                    ? 'scale-105 border-[#00D2FF] shadow-[0_0_0_2px_rgba(0,210,255,0.28)]'
                    : 'border-white/20 hover:border-white/45'
                }`}
                style={
                  swatch.hex
                    ? { backgroundColor: swatch.hex }
                    : {
                        background:
                          'conic-gradient(#00D2FF, #F5B942, #FB7185, #A855F7, #00D2FF)',
                      }
                }
              >
                {swatch.id === 'auto' && (
                  <span className="text-[10px] font-extrabold text-[#0B0E14] drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)]">
                    А
                  </span>
                )}
              </button>
            );
          })}

          <label
            title="Свой цвет"
            aria-label="Выбрать свой цвет"
            className={`relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition active:scale-95 ${
              isCustomHex
                ? 'scale-105 border-[#00D2FF] shadow-[0_0_0_2px_rgba(0,210,255,0.28)]'
                : 'border-white/25 bg-white/10 hover:border-white/50'
            }`}
            style={isCustomHex ? { backgroundColor: effectiveHex } : undefined}
          >
            <Pipette
              className={`h-4 w-4 ${
                isCustomHex ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]' : 'text-slate-200'
              }`}
            />
            <input
              type="color"
              value={isHexColor(effectiveHex) ? effectiveHex : '#00d2ff'}
              onChange={handleCustomColorChange}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      <div className="safe-bottom no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pt-1 [touch-action:pan-y]">
        <div className="grid grid-cols-4 gap-2 pb-2 sm:grid-cols-5">
          {skinThumbUrls.map((skin) => {
            const active = skin.id === selectedSkinId;
            return (
              <button
                key={skin.id}
                type="button"
                onClick={() => onSelectSkin(skin.id)}
                aria-pressed={active}
                className={`flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl border p-1.5 transition active:scale-95 ${
                  active
                    ? 'border-[#00D2FF] bg-[#00D2FF]/14 text-white shadow-[0_0_0_1px_rgba(0,210,255,0.35)]'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:bg-white/[0.08]'
                }`}
              >
                <img
                  src={skin.url}
                  alt={skin.name}
                  className="h-10 w-10 object-contain"
                  draggable={false}
                />
                <span className="w-full truncate text-center text-[10px] font-semibold leading-tight">
                  {skin.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
