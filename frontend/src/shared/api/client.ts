import type {
  CreateAppointmentResponse, DoctorAppointmentDetail, QueueItem,
  StaffLoginRequest, StaffLoginResponse, VerifyBriefRequest, VerifyBriefResponse,
} from './types';

const API_BASE = '/api/v1';

export class StaffApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'StaffApiError';
  }
}

async function request(path: string, options: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(API_BASE + path, { credentials: 'same-origin', cache: 'no-store', ...options });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new StaffApiError('Unable to reach the clinic service. Check your connection and try again.', 0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new StaffApiError(body?.error?.message || `The clinic service returned an error (${response.status}).`, response.status);
  }
  return response;
}

function post(body: unknown, headers: Record<string, string> = {}): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) };
}

function appointmentPath(id: string) {
  return '/staff/appointments/' + encodeURIComponent(id);
}

export class SharedApiClient {
  async healthCheck(): Promise<{ status: string; mode: string }> {
    return (await request('/health')).json();
  }

  async staffLogin(credentials: StaffLoginRequest): Promise<StaffLoginResponse> {
    return (await request('/staff/login', post(credentials))).json();
  }

  async staffLogout(): Promise<{ ok: boolean }> {
    return (await request('/staff/logout', { method: 'POST' })).json();
  }

  async createAppointment(): Promise<CreateAppointmentResponse> {
    return (await request('/staff/appointments', post({}))).json();
  }

  async getStaffQueue(signal?: AbortSignal): Promise<QueueItem[]> {
    const response = await request('/staff/appointments', { signal });
    return (await response.json()).items;
  }

  async getAppointmentDetail(id: string, signal?: AbortSignal): Promise<DoctorAppointmentDetail> {
    return (await request(appointmentPath(id), { signal })).json();
  }

  async downloadDocument(id: string, documentId: string): Promise<Blob> {
    return (await request(`${appointmentPath(id)}/documents/${encodeURIComponent(documentId)}`)).blob();
  }

  async verifyBrief(id: string, payload: VerifyBriefRequest, idempotencyKey: string): Promise<VerifyBriefResponse> {
    const response = await request(appointmentPath(id) + '/verify', post(payload, { 'Idempotency-Key': idempotencyKey }));
    return response.json();
  }
}

export const sharedApiClient = new SharedApiClient();
