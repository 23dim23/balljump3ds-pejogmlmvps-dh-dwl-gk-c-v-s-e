import { Check, Coins, Sparkles, X, Zap } from 'lucide-react';
import { HUB_ITEMS } from '../services/hubBridge';

interface BoostersSheetProps {
  activeBoosters: string[];
  isConnectedToHub: boolean;
  onRequestPurchase: (itemId: string, context: string) => void;
  onClose: () => void;
}

const BOOSTER_DEFS = [
  {
    itemId: HUB_ITEMS.COIN_X2,
    title: 'Монеты ×2',
    description: 'Удваивает награду монетами от хаба за завершённую партию.',
    context: 'Удвоитель монет ×2 для BallJump 3D',
    icon: Coins,
    accent: 'text-[#F5B942]',
    buttonClass:
      'bg-[#F5B942] text-[#0B0E14] hover:bg-[#fbca5e]',
  },
  {
    itemId: HUB_ITEMS.XP_BOOST,
    title: 'XP +50%',
    description: 'Повышает начисление опыта профиля в NEXUS PLAY за этот забег.',
    context: 'Буст опыта XP +50% для BallJump 3D',
    icon: Zap,
    accent: 'text-[#00D2FF]',
    buttonClass:
      'bg-[#00D2FF] text-[#0B0E14] hover:bg-[#3adfff]',
  },
] as const;

export function BoostersSheet({
  activeBoosters,
  isConnectedToHub,
  onRequestPurchase,
  onClose,
}: BoostersSheetProps) {
  return (
    <div
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex max-h-[54dvh] flex-col rounded-t-[28px] border-t border-white/14 bg-[#0B0E14]/96 text-slate-50 shadow-[0_-18px_48px_rgba(0,0,0,0.65)]"
      role="dialog"
      aria-label="Бустеры NEXUS PLAY"
    >
      <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20" />

      <div className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-tight text-white">
            Бустеры хаба
          </h2>
          <p className="truncate text-xs text-slate-400">
            {isConnectedToHub
              ? 'Оплата и активация через NEXUS PLAY'
              : 'Автономное превью · оплата работает в хабе'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть меню бустеров"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/6 text-slate-200 transition active:scale-95 hover:bg-white/12"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="safe-bottom flex flex-col gap-2.5 overflow-y-auto px-4 pb-2 pt-1 [touch-action:pan-y]">
        {BOOSTER_DEFS.map((booster) => {
          const isActive = activeBoosters.includes(booster.itemId);
          const Icon = booster.icon;
          return (
            <div
              key={booster.itemId}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                isActive
                  ? 'border-[#F5B942]/45 bg-[#F5B942]/10'
                  : 'border-white/10 bg-white/[0.04]'
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05]">
                  <Icon className={`h-5 w-5 ${booster.accent}`} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">
                    {booster.title}
                  </div>
                  <p className="mt-0.5 text-xs leading-snug text-slate-400">
                    {booster.description}
                  </p>
                </div>
              </div>

              {isActive ? (
                <span className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#F5B942]/35 bg-[#F5B942]/15 px-3 text-xs font-bold text-[#F5B942]">
                  <Check className="h-4 w-4" />
                  Активен
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onRequestPurchase(booster.itemId, booster.context)}
                  className={`flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold transition active:scale-95 ${booster.buttonClass}`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  В хабе
                </button>
              )}
            </div>
          );
        })}

        <p className="px-1 pt-1 text-center text-[11px] leading-snug text-slate-500">
          Все шары и 20 миров открыты бесплатно. Монеты, опыт и рейтинги считает только хаб NEXUS PLAY.
        </p>
      </div>
    </div>
  );
}
