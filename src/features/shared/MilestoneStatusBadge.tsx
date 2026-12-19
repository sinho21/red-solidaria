import { CircleCheck, Clock, Lock } from 'lucide-react';
import { NeuBadge } from '../../components';
import type { MilestoneStatus } from '../../domain';

export interface MilestoneStatusBadgeProps {
  status: MilestoneStatus;
}

/** Human-friendly status pill shared by campaigns and transparency views. */
export function MilestoneStatusBadge({ status }: MilestoneStatusBadgeProps) {
  switch (status) {
    case 'RELEASED':
      return (
        <NeuBadge tone="success" icon={<CircleCheck className="h-3.5 w-3.5" />}>
          Liberado
        </NeuBadge>
      );
    case 'IN_REVIEW':
      return (
        <NeuBadge tone="warning" icon={<Clock className="h-3.5 w-3.5" />}>
          En revisión
        </NeuBadge>
      );
    case 'LOCKED':
      return (
        <NeuBadge tone="locked" icon={<Lock className="h-3.5 w-3.5" />}>
          Protegido
        </NeuBadge>
      );
  }
}
