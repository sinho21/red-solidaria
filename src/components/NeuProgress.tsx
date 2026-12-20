import { useId } from 'react';
import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export interface NeuProgressProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  value: number;
  max?: number;
  label?: string;
  valueLabel?: string;
  secondaryLabel?: string;
  size?: 'sm' | 'md';
}

/** Accessible progress bar with a bordered track and solid primary fill. */
export function NeuProgress({
  value,
  max = 100,
  label,
  valueLabel,
  secondaryLabel,
  size = 'md',
  className,
  ...rest
}: NeuProgressProps) {
  const labelId = useId();
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), safeMax);
  const percent = (safeValue / safeMax) * 100;
  const hasHeader = Boolean(label || valueLabel || secondaryLabel);

  return (
    <div
      className={cn('neu-progress', size === 'sm' && 'neu-progress--sm', className)}
      {...rest}
    >
      {hasHeader ? (
        <div className="neu-progress__header">
          <span id={label ? labelId : undefined} className="font-medium">
            {label}
          </span>
          <span className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-1">
            {valueLabel ? <span className="neu-progress__value">{valueLabel}</span> : null}
            {secondaryLabel ? <span>{secondaryLabel}</span> : null}
          </span>
        </div>
      ) : null}
      <div
        className="neu-progress__track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={safeValue}
        aria-valuetext={valueLabel}
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : 'Progreso'}
      >
        <div className="neu-progress__bar" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
