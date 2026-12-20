import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type NeuCardVariant = 'elevated' | 'inset';
export type NeuCardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface NeuCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: NeuCardVariant;
  padding?: NeuCardPadding;
}

const paddingClasses: Record<NeuCardPadding, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

const variantClasses: Record<NeuCardVariant, string> = {
  elevated: '',
  inset: 'neu-card--inset',
};

/** Flat, bordered surface used for cards and main content containers. */
export function NeuCard({
  variant = 'elevated',
  padding = 'none',
  className,
  ...rest
}: NeuCardProps) {
  return (
    <div
      className={cn('neu-card', variantClasses[variant], paddingClasses[padding], className)}
      {...rest}
    />
  );
}
