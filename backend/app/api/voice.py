"""Local dictation and question narration for voice-enabled patient sessions."""
import hashlib
import io
import os
import re
import shutil
import subprocess
import tempfile
import wave
from functools import lru_cache
from pathlib import Path
from threading import BoundedSemaphore

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool

from app import config
from app.auth.guards import get_current_patient_session
from app.db.repository import get_intake_state
from app.services.questions import CLINICAL_QUESTIONS

router = APIRouter(prefix="/patient/voice", tags=["patient"])
SAMPLE_RATE = 16000
MAX_SECONDS = 60
MAX_BYTES = SAMPLE_RATE * 2 * MAX_SECONDS + 4096
slots = BoundedSemaphore(int(os.getenv("MEDIBRIEF_VOICE_JOBS", "2")))
LANGUAGES = {
    "en-IN": "en", "hi-IN": "hi", "gu-IN": "gu", "bn-IN": "bn", "te-IN": "te",
    "mr-IN": "mr", "ta-IN": "ta", "ur-IN": "ur", "kn-IN": "kn", "or-IN": "or",
    "ml-IN": "ml", "pa-IN": "pa", "as-IN": "as", "mai-IN": "hi", "sat-IN": "auto",
    "ks-IN": "ks", "ne-IN": "ne", "kok-IN": "kok", "sd-IN": "sd", "doi-IN": "hi",
    "mni-IN": "mni", "brx-IN": "auto", "sa-IN": "sa", "mixed": "auto"
}

VOICES = {
    "en-IN": "Tara", "hi-IN": "Lekha", "gu-IN": "Lekha", "bn-IN": "Lekha",
    "te-IN": "Soumya", "mr-IN": "Lekha", "ta-IN": "Soumya", "ur-IN": "Lekha",
    "kn-IN": "Soumya", "ml-IN": "Soumya", "pa-IN": "Lekha", "or-IN": "Lekha",
    "as-IN": "Lekha", "mixed": "Tara"
}


def voice_session(session=Depends(get_current_patient_session)):
    state = get_intake_state(session["appointment_id"])
    if not state.voice_consent:
        raise HTTPException(403, "Voice permission is required for this visit.")
    return state


def transcribe(data: bytes, language: str) -> str:
    try:
        with wave.open(io.BytesIO(data)) as audio:
            frames = audio.getnframes()
            if (audio.getnchannels(), audio.getsampwidth(), audio.getframerate()) != (1, 2, SAMPLE_RATE):
                raise ValueError
            if not SAMPLE_RATE // 4 <= frames <= SAMPLE_RATE * MAX_SECONDS:
                raise ValueError
            if len(audio.readframes(frames)) != frames * 2:
                raise ValueError
    except (ValueError, EOFError, wave.Error):
        raise HTTPException(422, "Please record a short answer of up to one minute.")

    model = Path(os.getenv("MEDIBRIEF_WHISPER_MODEL", config.BASE_DIR / ".voice/ggml-large-v3-turbo-q5_0.bin"))
    cli = shutil.which("whisper-cli")
    if not cli or not model.is_file():
        raise HTTPException(503, "Local dictation is unavailable. Check the voice setup on the clinic server.")
    if not slots.acquire(blocking=False):
        raise HTTPException(503, "The voice service is busy. Please try again in a moment.")
    try:
        with tempfile.TemporaryDirectory() as directory:
            clip = Path(directory) / "answer.wav"
            clip.write_bytes(data)
            # A short script cue helps the multilingual decoder choose the intended alphabet.
            cue = {"hi-IN": "नमस्ते।", "kn-IN": "ನಮಸ್ಕಾರ."}.get(language)
            prompt = ["--prompt", cue] if cue else []
            result = subprocess.run(
                [cli, "-t", "4", "-m", str(model), "-f", str(clip),
                 "-l", LANGUAGES[language], *prompt, "-nt", "-np"],
                capture_output=True, text=True, timeout=90, check=True,
            )
    except (OSError, subprocess.SubprocessError):
        raise HTTPException(503, "The local transcriber could not finish. Please try a shorter recording.")
    finally:
        slots.release()
    text = " ".join(result.stdout.split())
    if not text or re.fullmatch(r"(\[.*?\]|\(.*?\)|[.\s]+)", text):
        raise HTTPException(422, "No clear speech was detected. Please move closer to the microphone and try again.")
    return text


@router.post("/transcribe")
async def transcribe_answer(request: Request, state=Depends(voice_session)):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Please record up to one minute at a time.")
        data.extend(chunk)
    return {"text": await run_in_threadpool(transcribe, bytes(data), state.language)}


@lru_cache(maxsize=32)
def narrate(text: str, language: str) -> bytes:
    with tempfile.TemporaryDirectory() as directory:
        output = str(Path(directory) / "question.wav")
        voice_name = VOICES.get(language, "Tara")
        if shutil.which("say"):
            command = ["say", "-v", voice_name, "-r", "160", "-o", output,
                       "--file-format=WAVE", "--data-format=LEI16@22050", text]
        elif shutil.which("espeak-ng"):
            locale = LANGUAGES.get(language, "en")
            command = ["espeak-ng", "-v", locale + "+f3", "-s", "150", "-w", output, text]
        else:
            raise HTTPException(503, "Question narration is unavailable on this server.")
        try:
            subprocess.run(command, check=True, timeout=20, capture_output=True)
            return Path(output).read_bytes()
        except (OSError, subprocess.SubprocessError):
            raise HTTPException(503, "The selected narration voice is unavailable.")


@router.get("/questions/{question_id}")
def read_question(question_id: str, state=Depends(voice_session)):
    question = next((q for q in CLINICAL_QUESTIONS[state.language] if q.id == question_id), None)
    if not question:
        raise HTTPException(404, "Unknown intake question.")
    # A changed prompt must never replay an older recording.
    digest = hashlib.sha256(question.text.encode()).hexdigest()[:12]
    clip = config.BASE_DIR / "app/narration" / f"{question.id}-{digest}.wav"
    audio = clip.read_bytes() if clip.is_file() else narrate(question.text, state.language)
    return Response(audio, media_type="audio/wav",
                    headers={"Cache-Control": "private, no-store"})
