/**
 * Patient Feature Types
 * Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and 07_DATA_MODELS.md
 */

export type Language =
  | 'en-IN' | 'hi-IN' | 'gu-IN' | 'bn-IN' | 'te-IN' | 'mr-IN' | 'ta-IN' | 'ur-IN'
  | 'kn-IN' | 'or-IN' | 'ml-IN' | 'pa-IN' | 'as-IN' | 'mai-IN' | 'sat-IN' | 'ks-IN'
  | 'ne-IN' | 'kok-IN' | 'sd-IN' | 'doi-IN' | 'mni-IN' | 'brx-IN' | 'sa-IN' | 'mixed';

export type FieldStatus = 'known' | 'unknown' | 'uncertain';
export type FieldSource = 'patient_reported' | 'document_extracted';
export type EvidenceType = 'message' | 'document';

export interface FieldEvidence {
  type: EvidenceType;
  id: string;
  excerpt: string;
  page?: number;
}

export interface Field {
  key: string;
  value: string | null;
  status: FieldStatus;
  source: FieldSource;
  evidence: FieldEvidence | null;
}

export interface Question {
  id: string;
  field_key: string;
  text: string;
  skippable: boolean;
}

export interface Message {
  id: string;
  role: 'patient' | 'assistant';
  text: string;
  question_id: string | null;
  input_mode: 'voice' | 'text' | 'system';
  created_at: string;
}

export interface DocumentMeta {
  id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  extraction_status: 'not_requested' | 'pending' | 'complete' | 'failed' | 'sample';
}

export interface UrgentState {
  flagged: boolean;
  acknowledged: boolean;
  message: string | null;
}

export interface IntakeState {
  appointment_id: string;
  token_hint: string;
  status: 'ISSUED' | 'INTAKE' | 'DRAFT' | 'CONFIRMED' | 'SHARED' | 'VERIFIED' | 'WITHDRAWN' | 'EXPIRED';
  language: Language;
  revision: number;
  voice_consent?: boolean;
  staff_alert_consent?: boolean;
  question: Question | null;
  messages: Message[];
  fields: Field[];
  urgent: UrgentState;
  documents: DocumentMeta[];
}

export interface Brief {
  appointment_id: string;
  revision: number;
  fields: Field[];
  patient_summary: string;
  missing_fields: string[];
  confirmed_revision: number | null;
  shared_revision: number | null;
}

export interface ClaimSessionRequest {
  token: string;
  language: Language;
  notice_accepted: true;
  voice_consent: boolean;
  staff_alert_consent: boolean;
}

export interface SubmitAnswerRequest {
  question_id: string;
  text: string;
  input_mode: 'voice' | 'text';
  expected_revision: number;
  client_request_id: string;
}

export interface SkipQuestionRequest {
  question_id: string;
  expected_revision: number;
  client_request_id: string;
}

export interface CorrectionRequest {
  field_key: string;
  value: string | null;
  status: FieldStatus;
  input_mode: 'voice' | 'text';
  expected_revision: number;
  client_request_id: string;
}

export interface UploadDocumentRequest {
  file: File;
  expected_revision: number;
  idempotency_key: string;
}

export interface ShareBriefRequest {
  revision: number;
  consent: true;
  idempotency_key: string;
}

export interface ShareBriefResponse {
  appointment_id: string;
  status: 'SHARED';
  shared_revision: number;
}

export interface WithdrawBriefResponse {
  status: 'WITHDRAWN';
}

export interface ApiError {
  code: string;
  message: string;
  request_id?: string;
}

export type SpeechRecognitionState = 'idle' | 'listening' | 'processing' | 'error';
export type SpeechSynthesisState = 'idle' | 'speaking' | 'paused' | 'unsupported';
