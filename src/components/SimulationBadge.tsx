import { FlaskConical } from 'lucide-react';
import { NeuBadge } from './NeuBadge';
import { cn } from './cn';

export interface SimulationBadgeProps {
  /** True while the app runs with local demo data instead of live services. */
  isDemoMode?: boolean;
  /** True when a specific action or view is simulated. */
  isSimulated?: boolean;
  className?: string;
}

/** Discreet pill that announces simulated data without adding visual clutter. */
export function SimulationBadge({
  isDemoMode = false,
  isSimulated = false,
  className,
}: SimulationBadgeProps) {
  if (!isDemoMode && !isSimulated) {
    return null;
  }

  return (
    <NeuBadge
      tone="warning"
      icon={<FlaskConical className="h-3.5 w-3.5" />}
      className={cn('px-2.5 py-1 text-[11px]', className)}
    >
      Modo simulación Testnet
    </NeuBadge>
  );
}
