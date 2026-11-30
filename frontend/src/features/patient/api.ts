/**
 * Patient API client and fixture simulation
 * Communicates with backend endpoints (/api/v1/patient/*)
 * Provides explicit, clearly-labeled fixture fallback when backend is unavailable.
 */

import {
  ClaimSessionRequest,
  SubmitAnswerRequest,
  SkipQuestionRequest,
  CorrectionRequest,
  UploadDocumentRequest,
  ShareBriefRequest,
  ShareBriefResponse,
  WithdrawBriefResponse,
  IntakeState,
  Brief,
  ApiError,
  Language,
  Question,
  Field,
  Message,
  DocumentMeta,
} from './types';

const API_BASE = '/api/v1';
const FIXTURE_STORAGE_KEY = 'medibrief_patient_fixture_session';
const FIXTURE_BRIEF_STORAGE_KEY = 'medibrief_patient_fixture_brief';
const FIXTURE_IDEMPOTENCY_KEY = 'medibrief_patient_idempotency_cache';

export interface PatientClientOptions {
  forceFixtureMode?: boolean;
}

const CLINICAL_QUESTIONS: Partial<Record<Language, Question[]>> = {
  'en-IN': [
    {
      id: 'q-chief-complaint',
      field_key: 'chief_complaint',
      text: 'What brings you in today? What main symptom or discomfort are you experiencing?',
      skippable: false,
    },
    {
      id: 'q-onset-duration',
      field_key: 'onset_duration',
      text: 'How long have you had this issue (e.g. 2 days, 1 week), and did it start suddenly or gradually?',
      skippable: false,
    },
    {
      id: 'q-severity',
      field_key: 'severity',
      text: 'How severe is your discomfort (mild, moderate, or severe), and is it constant or coming and going?',
      skippable: true,
    },
    {
      id: 'q-medical-history',
      field_key: 'medical_history',
      text: 'Do you have any existing medical conditions (such as diabetes, high blood pressure, thyroid)?',
      skippable: true,
    },
    {
      id: 'q-medications',
      field_key: 'medications',
      text: 'Are you currently taking any prescription medicines or regular tablets?',
      skippable: true,
    },
    {
      id: 'q-allergies',
      field_key: 'allergies',
      text: 'Do you have any known allergies to medicines, foods, or injections?',
      skippable: true,
    },
  ],
  'hi-IN': [
    {
      id: 'q-chief-complaint',
      field_key: 'chief_complaint',
      text: 'आज आपको क्या मुख्य परेशानी या लक्षण महसूस हो रहे हैं? (जैसे बुखार, सिरदर्द, आदि)',
      skippable: false,
    },
    {
      id: 'q-onset-duration',
      field_key: 'onset_duration',
      text: 'यह समस्या आपको कितने दिनों या घंटों से है? क्या यह अचानक शुरू हुई थी?',
      skippable: false,
    },
    {
      id: 'q-severity',
      field_key: 'severity',
      text: 'तकलीफ कितनी ज्यादा है (हल्की, मध्यम, या बहुत तेज)?',
      skippable: true,
    },
    {
      id: 'q-medical-history',
      field_key: 'medical_history',
      text: 'क्या आपको पहले से कोई बीमारी है (जैसे शुगर/डायबिटीज, बीपी, थायरॉइड)?',
      skippable: true,
    },
    {
      id: 'q-medications',
      field_key: 'medications',
      text: 'क्या आप अभी कोई नियमित दवाई ले रहे हैं?',
      skippable: true,
    },
    {
      id: 'q-allergies',
      field_key: 'allergies',
      text: 'क्या आपको किसी दवाई या खाद्य पदार्थ से कोई एलर्जी है?',
      skippable: true,
    },
  ],
  'kn-IN': [
    {
      id: 'q-chief-complaint',
      field_key: 'chief_complaint',
      text: 'ಇಂದು ನಿಮಗೆ ಮುಖ್ಯವಾಗಿ ಏನು ತೊಂದರೆಯಾಗಿದೆ? (ಉದಾಹರಣೆಗೆ ಜ್ವರ, ತಲೆನೋವು)',
      skippable: false,
    },
    {
      id: 'q-onset-duration',
      field_key: 'onset_duration',
      text: 'ಈ ತೊಂದರೆ ಎಷ್ಟು ದಿನಗಳಿಂದ ಇದೆ? (ಉದಾ: ೩ ದಿನಗಳು)',
      skippable: false,
    },
    {
      id: 'q-severity',
      field_key: 'severity',
      text: 'ತೊಂದರೆ ಎಷ್ಟು ತೀವ್ರವಾಗಿದೆ (ಕಡಿಮೆ, ಮಧ್ಯಮ, ಅಥವಾ ಹೆಚ್ಚು)?',
      skippable: true,
    },
    {
      id: 'q-medical-history',
      field_key: 'medical_history',
      text: 'ನಿಮಗೆ ಡಯಾಬಿಟಿಸ್, ಬಿಪಿ ಅಥವಾ ಇತರ ಆರೋಗ್ಯ ಸಮಸ್ಯೆಗಳಿವೆಯೇ?',
      skippable: true,
    },
    {
      id: 'q-medications',
      field_key: 'medications',
      text: 'ನೀವು ಪ್ರಸ್ತುತ ಯಾವುದಾದರೂ ಔಷಧಿಗಳನ್ನು ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೀರಾ?',
      skippable: true,
    },
    {
      id: 'q-allergies',
      field_key: 'allergies',
      text: 'ನಿಮಗೆ ಯಾವುದಾದರೂ ಔಷಧಿ ಅಥವಾ ಆಹಾರದಿಂದ ಅಲರ್ಜಿ ಇದೆಯೇ?',
      skippable: true,
    },
  ],
  'mixed': [
    {
      id: 'q-chief-complaint',
      field_key: 'chief_complaint',
      text: 'What main complaint brings you in today? (e.g. fever, headache, body pain)',
      skippable: false,
    },
    {
      id: 'q-onset-duration',
      field_key: 'onset_duration',
      text: 'Kitne din se ye problem hai? How many days or hours?',
      skippable: false,
    },
    {
      id: 'q-severity',
      field_key: 'severity',
      text: 'Takleef kitni severe hai (mild, moderate ya high)?',
      skippable: true,
    },
    {
      id: 'q-medical-history',
      field_key: 'medical_history',
      text: 'Any past medical history jaise Diabetes, BP ya Asthma?',
      skippable: true,
    },
    {
      id: 'q-medications',
      field_key: 'medications',
      text: 'Koi daily medicines le rahe hain abhi?',
      skippable: true,
    },
    {
      id: 'q-allergies',
      field_key: 'allergies',
      text: 'Koi known drug allergy ya food allergy hai?',
      skippable: true,
    },
  ],
  'gu-IN': [
    {
      id: 'q-chief-complaint',
      field_key: 'chief_complaint',
      text: 'આજે તમને શું મુખ્ય તકલીફ અથવા સમસ્યા છે?',
      skippable: false,
    },
    {
      id: 'q-onset-duration',
      field_key: 'onset_duration',
      text: 'આ તકલીફ ક્યારથી શરૂ થઈ અને કેવી રીતે શરૂ થઈ?',
      skippable: false,
    },
    {
      id: 'q-severity',
      field_key: 'severity',
      text: 'તકલીફ કેટલી ગંભીર છે: ઓછી, મધ્યમ કે વધારે?',
      skippable: true,
    },
    {
      id: 'q-medical-history',
      field_key: 'medical_history',
      text: 'શું તમને કોઈ જૂની બીમારી છે (જેમ કે ડાયાબિટીસ, બીપી, એસ્થમા)?',
      skippable: true,
    },
    {
      id: 'q-medications',
      field_key: 'medications',
      text: 'શું તમે નિયમિત કોઈ દવાઓ લો છો?',
      skippable: true,
    },
    {
      id: 'q-allergies',
      field_key: 'allergies',
      text: 'શું તમને કોઈ દવા અથવા ખોરાકની એલર્જી છે?',
      skippable: true,
    },
  ],
};

const URGENT_KEYWORDS = [
  'chest pain',
  'heart attack',
  'shortness of breath',
  'breathless',
  'difficulty breathing',
  'saans phoolna',
  'saans lene me dikkat',
  'chhati me dard',
  'fainted',
  'unconscious',
  'heavy bleeding',
  'severe dizziness',
];

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_DOC_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_DOC_COUNT = 3;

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

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(API_BASE + '/patient' + path, { credentials: 'same-origin', ...init });
    } catch {
      throw new Error('Could not reach the clinic service. Check your connection and try again.');
    }
    if (!response.ok) {
      const data: { error?: ApiError } = await response.json().catch(() => ({}));
      const message = data.error?.message || `The clinic service returned an error (${response.status}). Please try again.`;
      throw Object.assign(new Error(message), { status: response.status, code: data.error?.code });
    }
    return response.json();
  }

  private post<T>(path: string, body: unknown, key?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (key) headers['Idempotency-Key'] = key;
    return this.request<T>(path, { method: 'POST', headers, body: JSON.stringify(body) });
  }

  async claimSession(request: ClaimSessionRequest): Promise<IntakeState> {
    const token = request.token.trim();
    if (!token || !request.notice_accepted) throw new Error('Enter a token and accept the demo notice.');
    if (this.useFixture) return this.simulateClaim(token, request.language, request.voice_consent, request.staff_alert_consent);
    return this.post('/session', { ...request, token });
  }

  async submitAnswer(request: SubmitAnswerRequest): Promise<IntakeState> {
    if (!request.text.trim()) throw new Error('Please enter an answer.');
    if (this.useFixture) return this.simulateAnswer(request);
    return this.post('/messages', request);
  }

  async skipQuestion(request: SkipQuestionRequest): Promise<IntakeState> {
    if (this.useFixture) return this.simulateSkip(request);
    return this.post('/skip', request);
  }

  async acknowledgeUrgent(expectedRevision: number): Promise<IntakeState> {
    if (this.useFixture) return this.simulateUrgentAck(expectedRevision);
    return this.post('/urgent/ack', { expected_revision: expectedRevision });
  }

  async getBrief(): Promise<Brief> {
    if (this.useFixture) return this.simulateGetBrief();
    return this.request('/brief');
  }

  async submitCorrection(request: CorrectionRequest): Promise<Brief> {
    if (this.useFixture) return this.simulateCorrection(request);
    return this.post('/brief/corrections', request);
  }

  async uploadDocument(request: UploadDocumentRequest): Promise<{ document: DocumentMeta; state: IntakeState }> {
    if (!request.file.size || request.file.size > MAX_DOC_SIZE) throw new Error('Choose a non-empty file up to 10 MB.');
    if (!ALLOWED_MIME_TYPES.includes(request.file.type)) throw new Error('Choose a PDF, JPEG or PNG file.');
    if (this.useFixture) return this.simulateDocumentUpload(request);
    const body = new FormData();
    body.append('file', request.file);
    body.append('expected_revision', String(request.expected_revision));
    return this.request('/documents', { method: 'POST', headers: { 'Idempotency-Key': request.idempotency_key }, body });
  }

  async extractDocument(id: string): Promise<{ document: DocumentMeta; proposed_fields: Field[] }> {
    return this.post('/documents/' + encodeURIComponent(id) + '/extract', {});
  }

  async confirmBrief(revision: number): Promise<Brief> {
    if (this.useFixture) return this.simulateConfirmBrief(revision);
    return this.post('/brief/confirm', { revision });
  }

  async shareBrief(request: ShareBriefRequest): Promise<ShareBriefResponse> {
    if (!request.consent) throw new Error('Please give permission before sharing your brief.');
    if (this.useFixture) return this.simulateShareBrief(request);
    return this.post('/brief/share', { revision: request.revision, consent: true }, request.idempotency_key);
  }

  async withdrawBrief(): Promise<WithdrawBriefResponse> {
    if (this.useFixture) return this.simulateWithdrawBrief();
    return this.post('/brief/withdraw', {});
  }

  async getActiveSession(): Promise<IntakeState | null> {
    if (this.useFixture) return this.loadFixtureSession();
    try {
      return await this.request<IntakeState>('/intake');
    } catch (error) {
      if (error instanceof Error && 'status' in error && [401, 403, 404].includes(Number(error.status))) return null;
      throw error;
    }
  }

  async logout(): Promise<void> {
    if (this.useFixture) this.clearFixtureSession();
    else await this.post('/logout', {});
  }

  // --- Fixture / Mock Simulation Helpers ---

  private simulateClaim(token: string, language: Language, voiceConsent: boolean, staffAlertConsent: boolean): IntakeState {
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

    const qSet = CLINICAL_QUESTIONS[language] || CLINICAL_QUESTIONS['en-IN']!;
    const firstQuestion = qSet[0];

    const state: IntakeState = {
      appointment_id: 'demo-appt-' + Math.random().toString(36).substring(2, 9),
      token_hint: token.slice(0, 4) + '***',
      status: 'INTAKE',
      language,
      voice_consent: voiceConsent,
      staff_alert_consent: staffAlertConsent,
      revision: 0,
      question: firstQuestion,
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

  private simulateAnswer(request: SubmitAnswerRequest): IntakeState {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active intake session.');

    if (current.revision !== request.expected_revision) {
      const err = new Error('Stale revision. Please refresh current question.');
      (err as any).code = 'STALE_REVISION';
      (err as any).status = 409;
      throw err;
    }

    const msgId = 'msg-' + Math.random().toString(36).substring(2, 8);
    const newMsg: Message = {
      id: msgId,
      role: 'patient',
      text: request.text,
      question_id: request.question_id,
      input_mode: request.input_mode,
      created_at: new Date().toISOString(),
    };

    const lowerText = request.text.toLowerCase();
    const isUrgent = URGENT_KEYWORDS.some((kw) => lowerText.includes(kw));

    const qList = CLINICAL_QUESTIONS[current.language] || CLINICAL_QUESTIONS['en-IN']!;
    const currentQIndex = qList.findIndex((q) => q.id === request.question_id);
    const currentQ = qList[currentQIndex] || current.question;

    let updatedFields = [...current.fields];
    if (currentQ) {
      const newField: Field = {
        key: currentQ.field_key,
        value: request.text,
        status: 'known',
        source: 'patient_reported',
        evidence: {
          type: 'message',
          id: msgId,
          excerpt: request.text.slice(0, 100),
        },
      };
      const existingIdx = updatedFields.findIndex((f) => f.key === currentQ.field_key);
      if (existingIdx >= 0) {
        updatedFields[existingIdx] = newField;
      } else {
        updatedFields.push(newField);
      }
    }

    const nextQIndex = currentQIndex >= 0 ? currentQIndex + 1 : 0;
    const nextQ = nextQIndex < qList.length ? qList[nextQIndex] : null;

    const nextState: IntakeState = {
      ...current,
      revision: current.revision + 1,
      messages: [...current.messages, newMsg],
      fields: updatedFields,
      question: nextQ,
      status: nextQ ? 'INTAKE' : 'DRAFT',
      urgent: isUrgent
        ? {
            flagged: true,
            acknowledged: false,
            message: 'Urgent symptoms detected: If experiencing severe discomfort, chest pain, or trouble breathing, notify clinic staff immediately.',
          }
        : current.urgent,
    };

    this.saveFixtureSession(nextState);
    return nextState;
  }

  private simulateSkip(request: SkipQuestionRequest): IntakeState {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active intake session.');

    const qList = CLINICAL_QUESTIONS[current.language] || CLINICAL_QUESTIONS['en-IN']!;
    const currentQIndex = qList.findIndex((q) => q.id === request.question_id);
    const currentQ = qList[currentQIndex] || current.question;

    let updatedFields = [...current.fields];
    if (currentQ) {
      const skippedField: Field = {
        key: currentQ.field_key,
        value: null,
        status: 'unknown',
        source: 'patient_reported',
        evidence: null,
      };
      const existingIdx = updatedFields.findIndex((f) => f.key === currentQ.field_key);
      if (existingIdx >= 0) updatedFields[existingIdx] = skippedField;
      else updatedFields.push(skippedField);
    }

    const nextQIndex = currentQIndex >= 0 ? currentQIndex + 1 : 0;
    const nextQ = nextQIndex < qList.length ? qList[nextQIndex] : null;

    const nextState: IntakeState = {
      ...current,
      revision: current.revision + 1,
      fields: updatedFields,
      question: nextQ,
      status: nextQ ? 'INTAKE' : 'DRAFT',
    };

    this.saveFixtureSession(nextState);
    return nextState;
  }

  private simulateUrgentAck(expectedRevision: number): IntakeState {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active intake session.');

    const nextState: IntakeState = {
      ...current,
      urgent: {
        ...current.urgent,
        acknowledged: true,
      },
    };

    this.saveFixtureSession(nextState);
    return nextState;
  }

  private simulateGetBrief(): Brief {
    const current = this.loadFixtureSession();
    const apptId = current ? current.appointment_id : 'demo-appt-default';
    const fields = current ? current.fields : [];
    const rev = current ? current.revision : 1;

    const chief = fields.find((f) => f.key === 'chief_complaint')?.value || 'Not reported';
    const duration = fields.find((f) => f.key === 'onset_duration')?.value || 'duration unknown';
    const meds = fields.find((f) => f.key === 'medications');
    const medsText = meds && meds.status === 'known' ? meds.value : 'No active medications reported or unknown';
    const allergies = fields.find((f) => f.key === 'allergies');
    const allergiesText = allergies && allergies.status === 'known' ? allergies.value : 'Allergy history unknown';

    const patient_summary = `Patient presents with chief complaint of "${chief}" with onset of ${duration}. Current medications: ${medsText}. Allergies: ${allergiesText}. All details are patient-reported pre-consultation notes for doctor review.`;

    const allKeys = ['chief_complaint', 'onset_duration', 'severity', 'medical_history', 'medications', 'allergies'];
    const missing_fields = allKeys.filter((k) => !fields.some((f) => f.key === k && f.status === 'known'));

    const brief: Brief = {
      appointment_id: apptId,
      revision: rev,
      fields,
      patient_summary,
      missing_fields,
      confirmed_revision: current && ['CONFIRMED', 'SHARED', 'VERIFIED'].includes(current.status) ? rev : null,
      shared_revision: current && ['SHARED', 'VERIFIED'].includes(current.status) ? rev : null,
    };

    this.saveFixtureBrief(brief);
    return brief;
  }

  private simulateCorrection(request: CorrectionRequest): Brief {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active intake session.');

    if (current.revision !== request.expected_revision) {
      const err = new Error('Stale revision. Please reload and confirm the current brief.');
      (err as any).code = 'STALE_REVISION';
      (err as any).status = 409;
      throw err;
    }

    const msgId = 'msg-corr-' + Math.random().toString(36).substring(2, 7);
    const newMsg: Message = {
      id: msgId,
      role: 'patient',
      text: `Correction for ${request.field_key}: ${request.value ?? 'Unknown'}`,
      question_id: null,
      input_mode: request.input_mode,
      created_at: new Date().toISOString(),
    };

    let updatedFields = [...current.fields];
    const newField: Field = {
      key: request.field_key,
      value: request.value,
      status: request.status,
      source: 'patient_reported',
      evidence: request.value
        ? {
            type: 'message',
            id: msgId,
            excerpt: request.value,
          }
        : null,
    };

    const existingIdx = updatedFields.findIndex((f) => f.key === request.field_key);
    if (existingIdx >= 0) {
      updatedFields[existingIdx] = newField;
    } else {
      updatedFields.push(newField);
    }

    const nextState: IntakeState = {
      ...current,
      revision: current.revision + 1,
      fields: updatedFields,
      messages: [...current.messages, newMsg],
      status: 'DRAFT',
    };

    this.saveFixtureSession(nextState);
    return this.simulateGetBrief();
  }

  private simulateDocumentUpload(request: UploadDocumentRequest): { document: DocumentMeta; state: IntakeState } {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active intake session.');

    if (current.documents.length >= MAX_DOC_COUNT) {
      throw new Error(`Maximum of ${MAX_DOC_COUNT} documents allowed per appointment.`);
    }

    if (current.revision !== request.expected_revision) {
      const err = new Error('Stale revision. Please refresh.');
      (err as any).code = 'STALE_REVISION';
      (err as any).status = 409;
      throw err;
    }

    const docId = 'doc-' + Math.random().toString(36).substring(2, 8);
    const newDoc: DocumentMeta = {
      id: docId,
      original_name: request.file.name,
      mime_type: request.file.type || 'application/pdf',
      size_bytes: request.file.size,
      extraction_status: 'sample',
    };

    const nextState: IntakeState = {
      ...current,
      revision: current.revision + 1,
      status: 'DRAFT',
      documents: [...current.documents, newDoc],
    };

    this.saveFixtureSession(nextState);
    return { document: newDoc, state: nextState };
  }

  private simulateConfirmBrief(revision: number): Brief {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active session.');

    if (current.urgent.flagged && !current.urgent.acknowledged) {
      const err = new Error('You must acknowledge the critical symptom alert before confirming.');
      (err as any).code = 'URGENT_NOT_ACKNOWLEDGED';
      (err as any).status = 400;
      throw err;
    }

    if (current.revision !== revision) {
      const err = new Error('Stale revision. Please reload the current brief.');
      (err as any).code = 'STALE_REVISION';
      (err as any).status = 409;
      throw err;
    }

    const brief = this.simulateGetBrief();
    brief.confirmed_revision = revision;
    this.saveFixtureBrief(brief);

    current.status = 'CONFIRMED';
    this.saveFixtureSession(current);

    return brief;
  }

  private simulateShareBrief(request: ShareBriefRequest): ShareBriefResponse {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active session.');

    // Idempotency check
    const cached = this.getIdempotencyResponse(request.idempotency_key);
    if (cached) {
      return cached;
    }

    const brief = this.simulateGetBrief();
    if (brief.confirmed_revision !== request.revision) {
      const err = new Error('Cannot share unconfirmed or modified brief. Please confirm the latest revision first.');
      (err as any).code = 'REVISION_NOT_CONFIRMED';
      (err as any).status = 409;
      throw err;
    }

    const response: ShareBriefResponse = {
      appointment_id: current.appointment_id,
      status: 'SHARED',
      shared_revision: request.revision,
    };

    current.status = 'SHARED';
    this.saveFixtureSession(current);

    brief.shared_revision = request.revision;
    this.saveFixtureBrief(brief);

    this.saveIdempotencyResponse(request.idempotency_key, response);
    return response;
  }

  private simulateWithdrawBrief(): WithdrawBriefResponse {
    const current = this.loadFixtureSession();
    if (!current) throw new Error('No active session.');

    if (current.status !== 'SHARED') {
      const err = new Error('Only shared briefs can be withdrawn before verification.');
      (err as any).code = 'CANNOT_WITHDRAW';
      (err as any).status = 409;
      throw err;
    }

    current.status = 'WITHDRAWN';
    this.saveFixtureSession(current);

    return { status: 'WITHDRAWN' };
  }

  private getIdempotencyResponse(key: string): any | null {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const raw = window.sessionStorage.getItem(FIXTURE_IDEMPOTENCY_KEY + '_' + key);
        if (raw) return JSON.parse(raw);
      }
    } catch {}
    return null;
  }

  private saveIdempotencyResponse(key: string, data: any) {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(FIXTURE_IDEMPOTENCY_KEY + '_' + key, JSON.stringify(data));
      }
    } catch {}
  }

  private saveFixtureSession(state: IntakeState) {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(FIXTURE_STORAGE_KEY, JSON.stringify(state));
      }
    } catch {}
  }

  private loadFixtureSession(): IntakeState | null {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const raw = window.sessionStorage.getItem(FIXTURE_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch {}
    return null;
  }

  private saveFixtureBrief(brief: Brief) {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(FIXTURE_BRIEF_STORAGE_KEY, JSON.stringify(brief));
      }
    } catch {}
  }

  private clearFixtureSession() {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(FIXTURE_STORAGE_KEY);
        window.sessionStorage.removeItem(FIXTURE_BRIEF_STORAGE_KEY);
      }
    } catch {}
  }
}

export const defaultPatientClient = new PatientApiClient();
