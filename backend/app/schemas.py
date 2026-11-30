"""Pydantic schemas and contract definitions for MediBrief AI.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and 07_DATA_MODELS.md
"""

from typing import Literal, Optional
from pydantic import BaseModel, Field as PydanticField

Language = Literal[
    "en-IN", "hi-IN", "gu-IN", "bn-IN", "te-IN", "mr-IN", "ta-IN", "ur-IN",
    "kn-IN", "or-IN", "ml-IN", "pa-IN", "as-IN", "mai-IN", "sat-IN", "ks-IN",
    "ne-IN", "kok-IN", "sd-IN", "doi-IN", "mni-IN", "brx-IN", "sa-IN", "mixed"
]
FieldStatus = Literal["known", "unknown", "uncertain"]
FieldSource = Literal["patient_reported", "document_extracted"]
EvidenceType = Literal["message", "document"]
AppointmentStatus = Literal[
    "ISSUED", "INTAKE", "DRAFT", "CONFIRMED", "SHARED", "VERIFIED", "WITHDRAWN", "EXPIRED"
]
ExtractionStatus = Literal["not_requested", "pending", "complete", "failed", "sample"]


class FieldEvidence(BaseModel):
    type: EvidenceType
    id: str
    excerpt: str
    page: Optional[int] = None


class Field(BaseModel):
    key: str
    value: Optional[str] = None
    status: FieldStatus
    source: FieldSource
    evidence: Optional[FieldEvidence] = None


class Question(BaseModel):
    id: str
    field_key: str
    text: str
    skippable: bool


class Message(BaseModel):
    id: str
    role: Literal["patient", "assistant"]
    text: str
    question_id: Optional[str] = None
    input_mode: Literal["voice", "text", "system"]
    created_at: str


class DocumentMeta(BaseModel):
    id: str
    original_name: str
    mime_type: str
    size_bytes: int
    extraction_status: ExtractionStatus = "not_requested"


class UrgentState(BaseModel):
    flagged: bool = False
    acknowledged: bool = False
    message: Optional[str] = None


class IntakeState(BaseModel):
    appointment_id: str
    token_hint: str
    status: AppointmentStatus
    language: Language
    revision: int
    voice_consent: bool = False
    staff_alert_consent: bool = False
    question: Optional[Question] = None
    messages: list[Message] = []
    fields: list[Field] = []
    urgent: UrgentState = PydanticField(default_factory=UrgentState)
    documents: list[DocumentMeta] = []


class DocumentUploadResponse(BaseModel):
    document: DocumentMeta
    state: IntakeState


class DocumentExtractionResponse(BaseModel):
    document: DocumentMeta
    proposed_fields: list[Field] = []


class Brief(BaseModel):
    appointment_id: str
    revision: int
    fields: list[Field]
    patient_summary: str
    missing_fields: list[str]
    confirmed_revision: Optional[int] = None
    shared_revision: Optional[int] = None


# --- Staff Endpoints Schemas ---

class StaffLoginRequest(BaseModel):
    code: str


class StaffLoginResponse(BaseModel):
    role: Literal["staff"] = "staff"
    mode: str = "demo"


class StaffAppointmentResponse(BaseModel):
    appointment_id: str
    token: str
    token_hint: str
    expires_at: str


class QueueItem(BaseModel):
    appointment_id: str
    token_hint: str
    status: AppointmentStatus
    urgent_alert: bool
    updated_at: str


class QueueResponse(BaseModel):
    items: list[QueueItem]


class ReviewAmendment(BaseModel):
    key: str
    value: Optional[str] = None
    status: FieldStatus
    rationale: str


class ReviewDetail(BaseModel):
    review_revision: int
    amendments: list[ReviewAmendment] = []
    verified_at: str


class StaffAppointmentDetail(BaseModel):
    appointment_id: str
    token_hint: str
    status: AppointmentStatus
    brief: Optional[Brief] = None
    messages: list[Message] = []
    documents: list[DocumentMeta] = []
    review: Optional[ReviewDetail] = None


# --- Patient Claim Schemas ---

class ClaimSessionRequest(BaseModel):
    token: str
    language: Language
    notice_accepted: bool
    voice_consent: bool = False
    staff_alert_consent: bool = False


class SubmitAnswerRequest(BaseModel):
    question_id: str
    text: str
    input_mode: Literal["voice", "text"]
    expected_revision: int
    client_request_id: str = PydanticField(min_length=1, max_length=200)


class SkipQuestionRequest(BaseModel):
    question_id: str
    expected_revision: int
    client_request_id: str = PydanticField(min_length=1, max_length=200)


class UrgentAckRequest(BaseModel):
    expected_revision: Optional[int] = None


class CorrectionRequest(BaseModel):
    field_key: str
    value: Optional[str] = None
    status: FieldStatus
    input_mode: Literal["voice", "text"]
    expected_revision: int
    client_request_id: str = PydanticField(min_length=1, max_length=200)


class ConfirmBriefRequest(BaseModel):
    revision: int


class ShareBriefRequest(BaseModel):
    revision: int
    consent: bool


class ShareBriefResponse(BaseModel):
    appointment_id: str
    status: Literal["SHARED"] = "SHARED"
    shared_revision: int


class WithdrawResponse(BaseModel):
    status: Literal["WITHDRAWN"] = "WITHDRAWN"


class VerifyBriefRequest(BaseModel):
    brief_revision: int
    expected_review_revision: int = 0
    amendments: list[ReviewAmendment] = []


class VerifyBriefResponse(BaseModel):
    status: Literal["VERIFIED"] = "VERIFIED"
    review_revision: int
    verified_at: str


class OkResponse(BaseModel):
    ok: bool = True


# --- Error Envelope Schemas ---

class ApiErrorDetail(BaseModel):
    code: str
    message: str
    request_id: Optional[str] = None


class ApiErrorResponse(BaseModel):
    error: ApiErrorDetail
