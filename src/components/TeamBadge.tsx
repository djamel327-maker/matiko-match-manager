import { Shield } from 'lucide-react';

interface TeamBadgeProps {
  color: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function TeamBadge({ color, size = 'md', className = '' }: TeamBadgeProps) {
  const sizeClasses =
    size === 'sm'
      ? 'h-7 w-7 rounded-lg'
      : size === 'lg'
        ? 'h-12 w-12 rounded-2xl'
        : 'h-9 w-9 rounded-xl';

  const iconSize = size === 'sm' ? 15 : size === 'lg' ? 24 : 18;
  const isLight = color.toUpperCase() === '#F1F5F9' || color.toUpperCase() === '#F59E0B';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-white/20 shadow-inner ${sizeClasses} ${className}`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      <Shield
        size={iconSize}
        className={isLight ? 'text-slate-900' : 'text-white'}
        strokeWidth={2.4}
      />
    </span>
  );
}
