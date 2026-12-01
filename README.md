# MediBrief AI

MediBrief prepares a pre-consultation brief from a patient's own words. This prototype is for fictional appointments and sample files. Patients can use English, Hindi, Kannada, or mixed Hindi and English. The clinical workflow runs locally with a rules engine, FastAPI and SQLite. Dictation uses a microphone and a multilingual Whisper model on the clinic server. Patients stop recording, review the returned text, and can edit it before saving.

## Quickstart with Docker

From the repository root, start both services.

```sh
docker compose up --build
```

1. Open the [staff workspace](http://localhost:3000/doctor). Sign in with the default demo code `demo-staff-123`.
2. Choose **Issue token**. Copy the check-in link and open it in a second tab. The patient and staff portals use separate sessions.
3. Choose a language and accept the fictional-data notice. Voice and urgent staff alerts are optional. Select **Speak an answer**, allow microphone access, then select **Stop recording** to transcribe. Select **Read question aloud** for female narration. Answer the intake questions, review the brief, and correct any fields. You can attach up to three synthetic PDF, JPEG, or PNG files of up to 10 MB each.
4. Confirm the current revision, give permission to share, and select **Share with my doctor**. Until sharing, the queue shows appointment metadata and any consented alert. Patients can withdraw sharing until verification.
5. In the staff queue, open the shared brief. Review the source transcript and attachments, enter any amendment with its rationale, and select **Verify brief**.

The [patient portal](http://localhost:3000/patient) also accepts a token entered manually. The [service health endpoint](http://localhost:8000/api/v1/health) checks database connectivity. Compose stores the database and private uploads in its named volume.

## Run directly for development

Use Python 3.11+ and Node.js 20+. In one terminal, start the API from the repository root.

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
# Local macOS voice setup (Docker includes the engine and 574 MB model)
brew install whisper-cpp
python download_voice_model.py
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, start the frontend from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

The English questions include prerecorded neural narration. On macOS, other questions use installed female voices. The Linux container includes eSpeak NG for those languages. Browser speech synthesis handles summary readback using an available voice for the chosen language.

Open the local URL Vite prints. Requests under `/api/v1` use the same origin through the Vite proxy. Set `STAFF_DEMO_CODE` on the API process to override the demo sign-in code.

## Verification

Run `python -m pytest -q` from `backend/` with the virtual environment active. Run `npm run build` from `frontend/` for TypeScript checks and a production bundle. From the repository root, `node tests/release/final_signoff_check.test.js` runs the JavaScript checks, including simulated scenarios. With both services running and Google Chrome installed, run `npm run test:live` from `frontend/` to exercise an actual mobile patient check-in and staff verification in separate browser sessions. The test creates one synthetic appointment per run. Run `npm run test:voice` to check recorded microphone audio, real transcription and narration with Chrome’s synthetic microphone.

## Scope

The app records what the patient reports and preserves evidence and revisions for physician review. The optional local PDF reader proposes fields from selectable text. Images and scanned PDFs can be shared as originals. Urgent-language rules prompt the patient to contact staff directly. The demo provides neither diagnosis nor emergency monitoring.

## Hosted demo on Render and Vercel

The Render Blueprint at `render.yaml` builds the backend from `backend/` and places the SQLite database and uploads on its `/data` disk. The service requires a unique staff access code of at least 12 characters. Set `STAFF_DEMO_CODE` in Render's environment settings and keep the value out of Git.

After Render's `/api/v1/health` responds, configure Vercel with the same source branch, the Vite preset, and `frontend` as the project root. Set `MEDIBRIEF_BACKEND_URL` in Vercel to the Render HTTPS origin. The Vercel configuration sends `/api/v1/*` to Render and serves patient and staff page routes from the SPA.

Set `PUBLIC_ORIGIN` on Render to the final Vercel HTTPS origin. Redeploy after changing either platform's environment, then verify the API from the Vercel hostname. Run the frontend's `test:live` and `test:voice` tasks with `MEDIBRIEF_TEST_URL` set to that origin and `STAFF_DEMO_CODE` injected securely. These checks create fictional appointments in the hosted demo.
