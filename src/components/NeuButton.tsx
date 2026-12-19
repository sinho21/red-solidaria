import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from './cn';

export type NeuButtonVariant = 'primary' | 'secondary' | 'ghost';
export type NeuButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface NeuButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: NeuButtonVariant;
  size?: NeuButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

const variantClasses: Record<NeuButtonVariant, string> = {
  primary: 'neu-button--primary',
  secondary: 'neu-button--secondary',
  ghost: 'neu-button--ghost',
};

const sizeClasses: Record<NeuButtonSize, string> = {
  sm: 'neu-button--sm',
  md: '',
  lg: 'neu-button--lg',
  icon: 'neu-button--icon',
};

/** Tactile neumorphic button with clear primary/secondary hierarchy. */
export const NeuButton = forwardRef<HTMLButtonElement, NeuButtonProps>(function NeuButton(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    fullWidth = false,
    leadingIcon,
    trailingIcon,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'neu-button',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && 'neu-button--full',
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : leadingIcon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {leadingIcon}
        </span>
      ) : null}
      {children}
      {trailingIcon && !loading ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {trailingIcon}
        </span>
      ) : null}
    </button>
  );
});
