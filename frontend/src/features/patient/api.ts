/**
 * Patient API client and fixture simulation
 * Communicates with backend endpoints (/api/v1/patient/*)
 * Provides explicit, clearly-labeled fixture fallback when backend is unavailable.
 */

import { ClaimSessionRequest, IntakeState, ApiError, Language } from './types';

const API_BASE = '/api/v1';

// In-memory or localStorage fixture storage for demo continuity across page refreshes
const FIXTURE_STORAGE_KEY = 'medibrief_patient_fixture_session';

export interface PatientClientOptions {
  forceFixtureMode?: boolean;
}

export class PatientApiClient {
  private useFixture: boolean;

  constructor(options?: PatientClientOptions) {
    this.useFixture = options?.forceFixtureMode ?? false;
  }

  public setFixtureMode(enabled: boolean) {
    this.useFixture = enabled;
  }

  public isFixtureMode(): boolean {
    return this.useFixture;
  }

  /**
   * Claim an appointment token to establish a patient session
   * POST /api/v1/patient/session
   */
  async claimSession(request: ClaimSessionRequest): Promise<IntakeState> {
    if (!request.notice_accepted) {
      throw new Error('Mandatory synthetic notice must be accepted before starting.');
    }

    const trimmedToken = request.token.trim();
    if (!trimmedToken) {
      throw new Error('Appointment token is required.');
    }

    if (this.useFixture) {
      return this.simulateClaim(trimmedToken, request.language, request.voice_consent, request.staff_alert_consent);
    }

    try {
      const response = await fetch(`${API_BASE}/patient/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          token: trimmedToken,
          language: request.language,
          notice_accepted: true,
          voice_consent: request.voice_consent,
          staff_alert_consent: request.staff_alert_consent,
        }),
      });

      if (!response.ok) {
        const errorData: { error?: ApiError } = await response.json().catch(() => ({}));
        const message = errorData.error?.message || `Claim failed with status ${response.status}`;
        const err = new Error(message);
        (err as any).code = errorData.error?.code || 'CLAIM_FAILED';
        (err as any).status = response.status;
        throw err;
      }

      return await response.json();
    } catch (err: any) {
      // If network error (e.g. backend not running yet), allow fallback to demo fixture if suitable
      if (err.name === 'TypeError' && err.message?.includes('fetch')) {
        console.warn('[MediBrief Patient API] Backend not reachable. Falling back to Demo Fixture Mode.');
        this.useFixture = true;
        return this.simulateClaim(trimmedToken, request.language, request.voice_consent, request.staff_alert_consent);
      }
      throw err;
    }
  }

  /**
   * Resume existing active intake session if cookie exists
   * GET /api/v1/patient/intake
   */
  async getActiveSession(): Promise<IntakeState | null> {
    if (this.useFixture) {
      return this.loadFixtureSession();
    }

    try {
      const response = await fetch(`${API_BASE}/patient/intake`, {
        method: 'GET',
        credentials: 'same-origin',
      });

      if (response.status === 401 || response.status === 403 || response.status === 404) {
        return null;
      }

      if (!response.ok) {
        return null;
      }

      return await response.json();
    } catch {
      // If backend not reachable, check if a fixture session exists in storage
      const fixture = this.loadFixtureSession();
      if (fixture) {
        this.useFixture = true;
        return fixture;
      }
      return null;
    }
  }

  /**
   * Log out patient and revoke session
   * POST /api/v1/patient/logout
   */
  async logout(): Promise<void> {
    if (this.useFixture) {
      this.clearFixtureSession();
      return;
    }

    try {
      await fetch(`${API_BASE}/patient/logout`, {
        method: 'POST',
        credentials: 'same-origin',
      });
    } finally {
      this.clearFixtureSession();
    }
  }

  // --- Fixture / Mock Simulation Helpers ---

  private simulateClaim(token: string, language: Language, voiceConsent: boolean, staffAlertConsent: boolean): IntakeState {
    // Validate known fixture token behaviors
    if (token.toUpperCase().includes('INVALID') || token.length < 4) {
      const err = new Error('The entered appointment token was not found or is invalid.');
      (err as any).code = 'INVALID_TOKEN';
      (err as any).status = 404;
      throw err;
    }

    if (token.toUpperCase().includes('EXPIRED')) {
      const err = new Error('This appointment token has expired. Please ask hospital staff for a new token.');
      (err as any).code = 'EXPIRED_TOKEN';
      (err as any).status = 409;
      throw err;
    }

    const state: IntakeState = {
      appointment_id: 'demo-appt-' + Math.random().toString(36).substring(2, 9),
      token_hint: token.slice(0, 4) + '***',
      status: 'INTAKE',
      language,
      revision: 0,
      question: {
        id: 'q-chief-complaint',
        field_key: 'chief_complaint',
        text: language === 'hi-IN' 
          ? 'आज आपको क्या परेशानी हो रही है? (जैसे बुखार, सिरदर्द या खांसी)'
          : language === 'kn-IN'
          ? 'ಇಂದು ನಿಮಗೆ ಏನು ತೊಂದರೆಯಾಗಿದೆ? (ಉದಾಹರಣೆಗೆ ಜ್ವರ, ತಲೆನೋವು ಅಥವಾ ಕೆಮ್ಮು)'
          : 'What brings you in today? What main symptom are you experiencing?',
        skippable: false,
      },
      messages: [
        {
          id: 'msg-welcome-01',
          role: 'assistant',
          text: 'Welcome to MediBrief AI. I will ask you a few short questions to prepare a summary for your doctor.',
          question_id: null,
          input_mode: 'system',
          created_at: new Date().toISOString(),
        },
      ],
      fields: [],
      urgent: {
        flagged: false,
        acknowledged: false,
        message: null,
      },
      documents: [],
    };

    this.saveFixtureSession(state);
    return state;
  }

  private saveFixtureSession(state: IntakeState) {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(FIXTURE_STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // ignore storage errors
    }
  }

  private loadFixtureSession(): IntakeState | null {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const raw = window.sessionStorage.getItem(FIXTURE_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch {
      // ignore
    }
    return null;
  }

  private clearFixtureSession() {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(FIXTURE_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }
}

export const defaultPatientClient = new PatientApiClient();
