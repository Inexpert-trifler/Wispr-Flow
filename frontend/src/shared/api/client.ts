/**
 * Shared API Client
 * MediBrief AI - Same-origin API client with fixture fallback
 */

import {
  StaffLoginRequest,
  StaffLoginResponse,
  CreateAppointmentResponse,
  QueueItem,
  DoctorAppointmentDetail,
  VerifyBriefRequest,
  VerifyBriefResponse,
  ApiError,
} from './types';
import {
  MOCK_QUEUE_ITEMS,
  MOCK_DOCTOR_APPOINTMENT_DETAIL,
} from './fixtures';

const API_BASE = '/api/v1';

export class SharedApiClient {
  private fixtureMode: boolean;

  constructor(forceFixture = false) {
    this.fixtureMode = forceFixture;
  }

  public setFixtureMode(enabled: boolean) {
    this.fixtureMode = enabled;
  }

  public isFixtureMode(): boolean {
    return this.fixtureMode;
  }

  async healthCheck(): Promise<{ status: string; mode: string }> {
    if (this.fixtureMode) {
      return { status: 'ok', mode: 'demo-fixture' };
    }
    try {
      const res = await fetch(`${API_BASE}/health`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`Health check returned ${res.status}`);
      return await res.json();
    } catch {
      this.fixtureMode = true;
      return { status: 'ok', mode: 'demo-fixture' };
    }
  }

  // --- Staff API Endpoints ---

  async staffLogin(request: StaffLoginRequest): Promise<StaffLoginResponse> {
    if (!request.code || !request.code.trim()) {
      throw new Error('Staff authorization code is required.');
    }

    if (this.fixtureMode) {
      if (request.code.trim().toUpperCase() === 'INVALID') {
        const err = new Error('Invalid staff authorization code.');
        (err as any).status = 401;
        throw err;
      }
      return { role: 'staff', mode: 'demo' };
    }

    try {
      const res = await fetch(`${API_BASE}/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(request),
      });

      if (!res.ok) {
        const errData: { error?: ApiError } = await res.json().catch(() => ({}));
        const err = new Error(errData.error?.message || `Login failed (${res.status})`);
        (err as any).status = res.status;
        throw err;
      }

      return await res.json();
    } catch (err: any) {
      if (err.name === 'TypeError' && err.message?.includes('fetch')) {
        this.fixtureMode = true;
        return { role: 'staff', mode: 'demo' };
      }
      throw err;
    }
  }

  async staffLogout(): Promise<{ ok: boolean }> {
    if (this.fixtureMode) {
      return { ok: true };
    }

    try {
      const res = await fetch(`${API_BASE}/staff/logout`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      return res.ok ? await res.json() : { ok: true };
    } catch {
      return { ok: true };
    }
  }

  async createAppointment(): Promise<CreateAppointmentResponse> {
    if (this.fixtureMode) {
      const token = Math.floor(100000 + Math.random() * 900000).toString();
      return {
        appointment_id: 'appt-' + Math.random().toString(36).substring(2, 8),
        token,
        token_hint: token.slice(0, 3) + '***',
        expires_at: new Date(Date.now() + 24 * 3600000).toISOString(),
      };
    }

    try {
      const res = await fetch(`${API_BASE}/staff/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const errData: { error?: ApiError } = await res.json().catch(() => ({}));
        const err = new Error(errData.error?.message || `Token generation failed (${res.status})`);
        (err as any).status = res.status;
        throw err;
      }

      return await res.json();
    } catch (err: any) {
      if (err.name === 'TypeError' && err.message?.includes('fetch')) {
        this.fixtureMode = true;
        return this.createAppointment();
      }
      throw err;
    }
  }

  async getStaffQueue(): Promise<QueueItem[]> {
    if (this.fixtureMode) {
      return MOCK_QUEUE_ITEMS;
    }

    try {
      const res = await fetch(`${API_BASE}/staff/appointments`, {
        method: 'GET',
        credentials: 'same-origin',
      });

      if (!res.ok) {
        const errData: { error?: ApiError } = await res.json().catch(() => ({}));
        const err = new Error(errData.error?.message || `Failed to fetch queue (${res.status})`);
        (err as any).status = res.status;
        throw err;
      }

      const data = await res.json();
      return data.items || [];
    } catch (err: any) {
      if (err.name === 'TypeError' && err.message?.includes('fetch')) {
        this.fixtureMode = true;
        return MOCK_QUEUE_ITEMS;
      }
      throw err;
    }
  }

  async getAppointmentDetail(id: string): Promise<DoctorAppointmentDetail> {
    if (this.fixtureMode) {
      return {
        ...MOCK_DOCTOR_APPOINTMENT_DETAIL,
        appointment_id: id,
      };
    }

    try {
      const res = await fetch(`${API_BASE}/staff/appointments/${id}`, {
        method: 'GET',
        credentials: 'same-origin',
      });

      if (!res.ok) {
        const errData: { error?: ApiError } = await res.json().catch(() => ({}));
        const err = new Error(errData.error?.message || `Failed to load detail (${res.status})`);
        (err as any).status = res.status;
        throw err;
      }

      return await res.json();
    } catch (err: any) {
      if (err.name === 'TypeError' && err.message?.includes('fetch')) {
        this.fixtureMode = true;
        return {
          ...MOCK_DOCTOR_APPOINTMENT_DETAIL,
          appointment_id: id,
        };
      }
      throw err;
    }
  }

  async verifyBrief(
    arg1: string | (VerifyBriefRequest & { appointment_id?: string }),
    arg2?: VerifyBriefRequest | string,
    arg3?: string
  ): Promise<VerifyBriefResponse> {
    let appointmentId: string;
    let request: VerifyBriefRequest;
    let idempotencyKey: string;

    if (typeof arg1 === 'string') {
      appointmentId = arg1;
      request = arg2 as VerifyBriefRequest;
      idempotencyKey = (arg3 as string) || `verify-${Date.now()}`;
    } else {
      appointmentId = arg1.appointment_id || 'appt-333';
      request = arg1;
      idempotencyKey = (arg2 as string) || `verify-${Date.now()}`;
    }

    if (this.fixtureMode) {
      return {
        status: 'VERIFIED',
        review_revision: request.expected_review_revision + 1,
        verified_at: new Date().toISOString(),
      };
    }

    try {
      const res = await fetch(`${API_BASE}/staff/appointments/${appointmentId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        credentials: 'same-origin',
        body: JSON.stringify(request),
      });

      if (!res.ok) {
        const errData: { error?: ApiError } = await res.json().catch(() => ({}));
        const err = new Error(errData.error?.message || `Verification failed (${res.status})`);
        (err as any).status = res.status;
        throw err;
      }

      return await res.json();
    } catch (err: any) {
      if (err.name === 'TypeError' && err.message?.includes('fetch')) {
        this.fixtureMode = true;
        return {
          status: 'VERIFIED',
          review_revision: request.expected_review_revision + 1,
          verified_at: new Date().toISOString(),
        };
      }
      throw err;
    }
  }
}

export const sharedApiClient = new SharedApiClient();
