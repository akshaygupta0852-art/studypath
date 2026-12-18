import { AlertCircle, AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import type { TopicStatus } from '../../shared/types';

export const STATUS_META: Record<
  TopicStatus,
  {
    label: string;
    textClass: string;
    borderClass: string;
    surfaceClass: string;
    strokeHex: string;
  }
> = {
  mastered: {
    label: 'Mastered',
    textClass: 'text-mastered',
    borderClass: 'border-emerald-200',
    surfaceClass: 'bg-mastered-wash',
    strokeHex: '#047857',
  },
  review: {
    label: 'Needs Review',
    textClass: 'text-review',
    borderClass: 'border-amber-200',
    surfaceClass: 'bg-review-wash',
    strokeHex: '#B45309',
  },
  gap: {
    label: 'Weak Gap',
    textClass: 'text-gap',
    borderClass: 'border-red-200',
    surfaceClass: 'bg-gap-wash',
    strokeHex: '#B91C1C',
  },
  untested: {
    label: 'Not Tested',
    textClass: 'text-ink-secondary',
    borderClass: 'border-line',
    surfaceClass: 'bg-surface-subtle',
    strokeHex: '#94A3B8',
  },
};

export function StatusLabel({
  status,
  score,
  compact = false,
}: {
  status: TopicStatus;
  score?: number;
  compact?: boolean;
}) {
  const meta = STATUS_META[status];
  const Icon =
    status === 'mastered'
      ? CheckCircle2
      : status === 'review'
        ? AlertTriangle
        : status === 'gap'
          ? AlertCircle
          : Circle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 ${
        compact ? 'text-xs' : 'text-xs'
      } ${meta.textClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
      {typeof score === 'number' && status !== 'untested' && (
        <span className="font-mono tabular-nums text-ink-secondary">· {score}%</span>
      )}
    </span>
  );
}
