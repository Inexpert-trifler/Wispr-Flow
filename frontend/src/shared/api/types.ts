/**
 * Shared API & Domain Data Models
 * MediBrief AI - Ratified API v1 Contract Types
 */

export type Language = 'en-IN' | 'hi-IN' | 'kn-IN' | 'mixed';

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

export type AppointmentStatus =
  | 'ISSUED'
  | 'INTAKE'
  | 'DRAFT'
  | 'CONFIRMED'
  | 'SHARED'
  | 'VERIFIED'
  | 'WITHDRAWN'
  | 'EXPIRED';

export interface IntakeState {
  appointment_id: string;
  token_hint: string;
  status: AppointmentStatus;
  language: Language;
  revision: number;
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

export interface QueueItem {
  appointment_id: string;
  token_hint: string;
  status: AppointmentStatus;
  urgent_alert: boolean;
  updated_at: string;
}

export interface Amendment {
  key: string;
  value: string | null;
  status: FieldStatus;
  rationale: string;
}

export interface ReviewRecord {
  review_revision: number;
  amendments: Amendment[];
  verified_at: string;
}

export interface DoctorAppointmentDetail {
  appointment_id: string;
  token_hint: string;
  status: AppointmentStatus;
  brief: Brief | null;
  messages: Message[];
  documents: DocumentMeta[];
  review: ReviewRecord | null;
}

export interface StaffLoginRequest {
  code: string;
}

export interface StaffLoginResponse {
  role: 'staff';
  mode: 'demo';
}

export interface CreateAppointmentResponse {
  appointment_id: string;
  token: string;
  token_hint: string;
  expires_at: string;
}

export interface VerifyBriefRequest {
  brief_revision: number;
  expected_review_revision: number;
  amendments: Amendment[];
}

export interface VerifyBriefResponse {
  status: 'VERIFIED';
  review_revision: number;
  verified_at: string;
}

export interface ApiError {
  code: string;
  message: string;
  request_id?: string;
}
