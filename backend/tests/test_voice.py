from types import SimpleNamespace
from io import BytesIO
import wave

from fastapi.testclient import TestClient

from app.auth.guards import get_current_patient_session
from app.api import voice
from app.api.voice import voice_session
from app.main import app
from app.services.questions import CLINICAL_QUESTIONS


def test_voice_requires_patient_session():
    client = TestClient(app)
    assert client.post("/api/v1/patient/voice/transcribe", content=b"").status_code == 401
    assert client.get("/api/v1/patient/voice/questions/q-severity").status_code == 401


def test_question_narration_and_recording_validation():
    app.dependency_overrides[voice_session] = lambda: SimpleNamespace(language="en-IN")
    try:
        client = TestClient(app)
        for question in CLINICAL_QUESTIONS["en-IN"]:
            result = client.get("/api/v1/patient/voice/questions/" + question.id)
            assert result.status_code == 200
            with wave.open(BytesIO(result.content)) as audio:
                assert audio.getnframes() > audio.getframerate()
        assert client.get("/api/v1/patient/voice/questions/missing").status_code == 404
        assert client.post("/api/v1/patient/voice/transcribe", content=b"invalid").status_code == 422
    finally:
        del app.dependency_overrides[voice_session]

def test_recording_requires_voice_consent(monkeypatch):
    app.dependency_overrides[get_current_patient_session] = lambda: {"appointment_id": "demo"}
    monkeypatch.setattr(voice, "get_intake_state", lambda _: SimpleNamespace(voice_consent=False))
    try:
        client = TestClient(app)
        assert client.post("/api/v1/patient/voice/transcribe", content=b"clip").status_code == 403
    finally:
        del app.dependency_overrides[get_current_patient_session]
