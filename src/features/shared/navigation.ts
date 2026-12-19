import type { Role } from '../../domain';

export type AppView =
  | 'home'
  | 'training'
  | 'campaign'
  | 'donation'
  | 'evidence'
  | 'transparency';

export const ROLE_LANDING_VIEW: Record<Role, AppView> = {
  donante: 'home',
  organizacion: 'training',
  fundacion_admin: 'evidence',
};
