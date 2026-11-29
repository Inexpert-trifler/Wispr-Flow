/**
 * Shared Frozen Fixtures
 * For development & offline testing before backend integration
 */

import {
  QueueItem,
  DoctorAppointmentDetail,
  Brief,
  Message,
  DocumentMeta,
  IntakeState,
} from './types';

export const MOCK_QUEUE_ITEMS: QueueItem[] = [
  {
    appointment_id: 'demo-appt-78912',
    token_hint: '789***',
    status: 'SHARED',
    urgent_alert: false,
    updated_at: new Date(Date.now() - 15 * 60000).toISOString(),
  },
  {
    appointment_id: 'demo-appt-45631',
    token_hint: '456***',
    status: 'SHARED',
    urgent_alert: true,
    updated_at: new Date(Date.now() - 5 * 60000).toISOString(),
  },
  {
    appointment_id: 'demo-appt-11223',
    token_hint: '112***',
    status: 'VERIFIED',
    urgent_alert: false,
    updated_at: new Date(Date.now() - 45 * 60000).toISOString(),
  },
];

export const MOCK_BRIEF_SHARED: Brief = {
  appointment_id: 'demo-appt-78912',
  revision: 3,
  fields: [
    {
      key: 'chief_complaint',
      value: 'Moderate fever, chills and dry cough for 3 days',
      status: 'known',
      source: 'patient_reported',
      evidence: {
        type: 'message',
        id: 'msg-01',
        excerpt: 'Fever and chills for 3 days with cough',
      },
    },
    {
      key: 'onset_duration',
      value: '3 days ago, started after evening walk',
      status: 'known',
      source: 'patient_reported',
      evidence: {
        type: 'message',
        id: 'msg-02',
        excerpt: '3 days ago',
      },
    },
    {
      key: 'severity',
      value: 'Moderate (38.5 C recorded at home)',
      status: 'known',
      source: 'patient_reported',
      evidence: {
        type: 'message',
        id: 'msg-03',
        excerpt: 'recorded 38.5 C temperature',
      },
    },
    {
      key: 'medical_history',
      value: 'Type 2 Diabetes Mellitus (controlled)',
      status: 'known',
      source: 'document_extracted',
      evidence: {
        type: 'document',
        id: 'doc-lab-01',
        excerpt: 'HbA1c 6.8%, T2DM noted',
      },
    },
    {
      key: 'medications',
      value: 'Metformin 500mg BD',
      status: 'known',
      source: 'document_extracted',
      evidence: {
        type: 'document',
        id: 'doc-lab-01',
        excerpt: 'Tab Metformin 500 BD',
      },
    },
    {
      key: 'allergies',
      value: null,
      status: 'unknown',
      source: 'patient_reported',
      evidence: null,
    },
  ],
  patient_summary: '54yo patient presents with 3-day history of moderate fever (38.5 C) and dry cough. Known T2DM on Metformin.',
  missing_fields: ['allergies'],
  confirmed_revision: 3,
  shared_revision: 3,
};

export const MOCK_MESSAGES: Message[] = [
  {
    id: 'msg-sys-01',
    role: 'assistant',
    text: 'Welcome to MediBrief AI pre-consultation.',
    question_id: null,
    input_mode: 'system',
    created_at: new Date(Date.now() - 20 * 60000).toISOString(),
  },
  {
    id: 'msg-01',
    role: 'patient',
    text: 'Fever and chills for 3 days with cough',
    question_id: 'q-chief-complaint',
    input_mode: 'voice',
    created_at: new Date(Date.now() - 18 * 60000).toISOString(),
  },
];

export const MOCK_DOCUMENTS: DocumentMeta[] = [
  {
    id: 'doc-lab-01',
    original_name: 'Recent_Lab_Report_Nov2026.pdf',
    mime_type: 'application/pdf',
    size_bytes: 482000,
    extraction_status: 'sample',
  },
];

export const MOCK_DOCTOR_APPOINTMENT_DETAIL: DoctorAppointmentDetail = {
  appointment_id: 'demo-appt-78912',
  token_hint: '789***',
  status: 'SHARED',
  brief: MOCK_BRIEF_SHARED,
  messages: MOCK_MESSAGES,
  documents: MOCK_DOCUMENTS,
  review: null,
};
