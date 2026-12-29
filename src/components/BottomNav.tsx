import { ClipboardList, PlayCircle, Trophy, Users } from 'lucide-react';
import type { AppScreen } from '../types/match';

interface BottomNavProps {
  currentScreen: AppScreen;
  hasActiveMatch: boolean;
  hasLastSummary: boolean;
  onNavigate: (screen: AppScreen) => void;
}

export function BottomNav({
  currentScreen,
  hasActiveMatch,
  hasLastSummary,
  onNavigate,
}: BottomNavProps) {
  const items: Array<{
    id: AppScreen;
    label: string;
    icon: typeof Users;
    disabled?: boolean;
    badge?: boolean;
  }> = [
    { id: 'teams', label: 'الفرق', icon: Users },
    { id: 'setup', label: 'إعداد مباراة', icon: ClipboardList },
    {
      id: 'live',
      label: 'المباراة',
      icon: PlayCircle,
      disabled: !hasActiveMatch,
      badge: hasActiveMatch,
    },
    {
      id: 'summary',
      label: 'الملخص',
      icon: Trophy,
      disabled: !hasLastSummary,
    },
  ];

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-[#0C131C]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = currentScreen === item.id;
          return (
            <button
              key={item.id}
              id={`nav-${item.id}`}
              type="button"
              disabled={item.disabled}
              onClick={() => onNavigate(item.id)}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl px-1 text-xs font-bold transition ${
                active
                  ? 'bg-emerald-500/18 text-emerald-400'
                  : item.disabled
                    ? 'cursor-not-allowed text-slate-600'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon size={21} strokeWidth={active ? 2.5 : 2} />
                {item.badge && !active && (
                  <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0C131C]" />
                )}
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
