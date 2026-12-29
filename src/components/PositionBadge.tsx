import {
  POSITION_LABELS,
  POSITION_SHORT_LABELS,
  type PlayerPosition,
} from '../types/match';

interface PositionBadgeProps {
  position: PlayerPosition;
  compact?: boolean;
  className?: string;
}

const POSITION_STYLES: Record<PlayerPosition, string> = {
  GK: 'bg-amber-500/18 text-amber-300 border-amber-400/35',
  DEF: 'bg-sky-500/18 text-sky-300 border-sky-400/35',
  MID: 'bg-emerald-500/18 text-emerald-300 border-emerald-400/35',
  FWD: 'bg-rose-500/18 text-rose-300 border-rose-400/35',
};

export function PositionBadge({
  position,
  compact = false,
  className = '',
}: PositionBadgeProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg border font-bold leading-none ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${POSITION_STYLES[position]} ${className}`}
    >
      {compact ? POSITION_SHORT_LABELS[position] : POSITION_LABELS[position]}
    </span>
  );
}
