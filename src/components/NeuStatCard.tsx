import type { ReactNode } from 'react';
import { NeuCard } from './NeuCard';
import { cn } from './cn';

export interface NeuStatCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  hint?: string;
  className?: string;
}

/** Compact KPI card used on Home and Transparency views. */
export function NeuStatCard({ icon, label, value, hint, className }: NeuStatCardProps) {
  const displayValue = typeof value === 'number' ? value.toLocaleString('es-CO') : value;

  return (
    <NeuCard padding="md" className={cn('h-full', className)}>
      <div className="flex items-center gap-2 text-sm font-medium text-neu-muted">
        <span className="inline-flex shrink-0 text-neu-primary-strong" aria-hidden="true">
          {icon}
        </span>
        <span>{label}</span>
      </div>
      <p className="mt-3 font-display text-3xl font-bold tabular-nums tracking-tight text-neu-ink">
        {displayValue}
      </p>
      {hint ? <p className="mt-1 text-xs text-neu-muted">{hint}</p> : null}
    </NeuCard>
  );
}
