/**
 * Doctor Dashboard Types & State Interfaces
 */

import { QueueItem, DoctorAppointmentDetail } from '../../shared/api/types';

export interface StaffSession {
  isAuthenticated: boolean;
  role: 'staff';
  mode: 'demo' | 'live';
}

export interface DoctorQueueProps {
  onSelectAppointment?: (id: string) => void;
  onLogout?: () => void;
}

export interface TokenGeneratorProps {
  onTokenCreated?: (token: string, hint: string) => void;
}
