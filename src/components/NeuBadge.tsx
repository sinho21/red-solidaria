import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

export type NeuBadgeTone = 'success' | 'warning' | 'neutral' | 'locked' | 'brand';

export interface NeuBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: NeuBadgeTone;
  icon?: ReactNode;
  dot?: boolean;
}

/** Compact flat status label for milestones, seals and status labels. */
export function NeuBadge({
  tone = 'neutral',
  icon,
  dot = false,
  className,
  children,
  ...rest
}: NeuBadgeProps) {
  return (
    <span className={cn('neu-badge', `neu-badge--${tone}`, className)} {...rest}>
      {dot ? (
        <span
          className="inline-block h-1.5 w-1.5 shrink-0 rounded-[2px] bg-current"
          aria-hidden="true"
        />
      ) : null}
      {icon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}
