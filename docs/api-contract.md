# MediBrief AI - API Contracts (v1 Ratified)

Base Path: `/api/v1`  
Protocol: HTTPS / HTTP (JSON over same-origin cookie session unless binary/multipart)

---

## 1. Overview & General Error Protocol

All API calls are relative to `/api/v1`.  
Credentials are handled via HTTP-only same-origin cookies:
- **Patient Session**: Cookie `medibrief_patient_session`
- **Staff Session**: Cookie `medibrief_staff_session`

### Error Response Format
```json
{
  "error": {
    "code": "STALE_REVISION",
    "message": "Reload and confirm the current brief.",
    "request_id": "8f3b2a1c-..."
  }
}
```

### Standard HTTP Status Codes
- `200 OK`: Successful request.
- `201 Created`: Resource created.
- `400 Bad Request`: Invalid payload or missing fields.
- `401 Unauthorized`: No active session or expired cookie.
- `403 Forbidden`: Cross-appointment access or consent denied.
- `404 Not Found`: Resource or token not found.
- `409 Conflict`: Stale revision or idempotency conflict.
- `413 Payload Too Large`: Upload exceeds size limit (10MB max).
- `415 Unsupported Media Type`: Non-PDF/JPEG/PNG upload.
- `422 Unprocessable Entity`: Validation failure.
- `429 Too Many Requests`: Rate limit exceeded.
- `503 Service Unavailable`: Backend service or DB unavailable.

---

## 2. Public & Health Endpoints

### `GET /api/v1/health`
- **Auth**: Public
- **Response**: `200 OK`
```json
{
  "status": "ok",
  "mode": "demo"
}
```

### `GET /api/v1/config`
- **Auth**: Public
- **Response**: `200 OK`
```json
{
  "mode": "demo",
  "voice_provider": "local-whisper",
  "ai_provider": "rules",
  "languages": ["en-IN", "hi-IN", "kn-IN", "mixed"]
}
```

---

## 3. Staff & Authentication Endpoints

### `POST /api/v1/staff/login`
- **Auth**: Public
- **Request**:
```json
{
  "code": "demo-staff-123"
}
```
- **Response**: `200 OK` (Sets `medibrief_staff_session` cookie)
```json
{
  "role": "staff",
  "mode": "demo"
}
```

### `POST /api/v1/staff/logout`
- **Auth**: Staff Session
- **Response**: `200 OK`
```json
{
  "ok": true
}
```

### `POST /api/v1/staff/appointments`
- **Auth**: Staff Session
- **Request**: `{}`
- **Response**: `201 Created`
```json
{
  "appointment_id": "appt-98213",
  "token": "789123",
  "token_hint": "789***",
  "expires_at": "2026-11-29T23:59:59Z"
}
```

### `GET /api/v1/staff/appointments`
- **Auth**: Staff Session
- **Response**: `200 OK`
```json
{
  "items": [
    {
      "appointment_id": "appt-98213",
      "token_hint": "789***",
      "status": "SHARED",
      "urgent_alert": false,
      "updated_at": "2026-11-29T18:00:00Z"
    }
  ]
}
```

### `GET /api/v1/staff/appointments/{id}`
- **Auth**: Staff Session (Only if appointment status is `SHARED` or `VERIFIED`)
- **Response**: `200 OK`
```json
{
  "appointment_id": "appt-98213",
  "token_hint": "789***",
  "status": "SHARED",
  "brief": {
    "appointment_id": "appt-98213",
    "revision": 3,
    "fields": [
      {
        "key": "chief_complaint",
        "value": "High fever and cough for 3 days",
        "status": "known",
        "source": "patient_reported",
        "evidence": {
          "type": "message",
          "id": "msg-001",
          "excerpt": "High fever and cough"
        }
      }
    ],
    "patient_summary": "Patient reports high fever and cough for 3 days.",
    "missing_fields": ["allergies"],
    "confirmed_revision": 3,
    "shared_revision": 3
  },
  "messages": [],
  "documents": [],
  "review": null
}
```

### `POST /api/v1/staff/appointments/{id}/verify`
- **Auth**: Staff Session
- **Headers**: `Idempotency-Key: <uuid>`
- **Request**:
```json
{
  "brief_revision": 3,
  "expected_review_revision": 0,
  "amendments": [
    {
      "key": "chief_complaint",
      "value": "High fever, productive cough with sputum",
      "status": "known",
      "rationale": "Clarified cough characteristics during consultation"
    }
  ]
}
```
- **Response**: `200 OK`
```json
{
  "status": "VERIFIED",
  "review_revision": 1,
  "verified_at": "2026-11-29T18:15:00Z"
}
```

### `GET /api/v1/staff/appointments/{id}/documents/{doc_id}`
- **Auth**: Staff Session
- **Response**: Binary document download (`Content-Disposition: attachment`).

---

## 4. Patient Intake Endpoints

### `POST /api/v1/patient/session`
- **Auth**: Public
- **Request**:
```json
{
  "token": "789123",
  "language": "en-IN",
  "notice_accepted": true,
  "voice_consent": true,
  "staff_alert_consent": true
}
```
- **Response**: `201 Created` (Sets `medibrief_patient_session` cookie)

### `POST /api/v1/patient/messages`
- **Auth**: Patient Session
- **Request**:
```json
{
  "question_id": "q-chief-complaint",
  "text": "Fever for three days",
  "input_mode": "voice",
  "expected_revision": 0,
  "client_request_id": "uuid-1234"
}
```
- **Response**: `200 OK` (Returns updated `IntakeState`)

### `POST /api/v1/patient/skip`
- **Auth**: Patient Session
- **Request**:
```json
{
  "question_id": "q-allergies",
  "expected_revision": 1,
  "client_request_id": "uuid-1235"
}
```
- **Response**: `200 OK` (Returns updated `IntakeState`)

### `POST /api/v1/patient/urgent/ack`
- **Auth**: Patient Session
- **Request**:
```json
{
  "expected_revision": 2
}
```
- **Response**: `200 OK` (Returns updated `IntakeState`)

### `POST /api/v1/patient/documents`
- **Auth**: Patient Session
- **Headers**: `Idempotency-Key: <uuid>`
- **Body**: Multipart Form Data (`file`, `expected_revision`)
- **Response**: `201 Created` (`{ "document": DocumentMeta, "state": IntakeState }`)

### `GET /api/v1/patient/brief`
- **Auth**: Patient Session
- **Response**: `200 OK` (Returns `Brief`)

### `POST /api/v1/patient/brief/corrections`
- **Auth**: Patient Session
- **Request**:
```json
{
  "field_key": "chief_complaint",
  "value": "Fever and mild body ache",
  "status": "known",
  "input_mode": "text",
  "expected_revision": 3,
  "client_request_id": "uuid-1236"
}
```
- **Response**: `200 OK` (Returns updated `Brief`)

### `POST /api/v1/patient/brief/confirm`
- **Auth**: Patient Session
- **Request**:
```json
{
  "revision": 3
}
```
- **Response**: `200 OK` (Returns `Brief` with `confirmed_revision`)

### `POST /api/v1/patient/brief/share`
- **Auth**: Patient Session
- **Headers**: `Idempotency-Key: <uuid>`
- **Request**:
```json
{
  "revision": 3,
  "consent": true
}
```
- **Response**: `200 OK` (`{ "appointment_id": "...", "status": "SHARED", "shared_revision": 3 }`)

### `POST /api/v1/patient/brief/withdraw`
- **Auth**: Patient Session
- **Request**: `{}`
- **Response**: `200 OK` (`{ "status": "WITHDRAWN" }`)

### `GET /api/v1/patient/intake`
- **Auth**: Patient Session
- **Response**: `200 OK` (Returns `IntakeState` or `401` if no active session)

### `POST /api/v1/patient/logout`
- **Auth**: Patient Session
- **Response**: `200 OK` (`{ "ok": true }`)
