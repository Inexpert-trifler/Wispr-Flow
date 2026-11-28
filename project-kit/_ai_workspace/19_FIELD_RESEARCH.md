# Field research / evidence and validation plan
## Desk research completed
1. Irving G et al., BMJ Open 2017;7:e017902, systematic review of consultation duration across 67 countries. Supports the problem of short primary-care consultations in several settings; historical evidence, not a current nationwide estimate. https://doi.org/10.1136/bmjopen-2017-017902
2. Ministry of Health and Family Welfare / PIB, Health Dynamics of India 2022-23 release, 9 Sep 2024. As at 31 Mar 2023: 31,882 PHCs, 6,359 CHCs, other public health facilities also reported. For conservative sizing use PHCs only (31,882 facility count, not customers or eligible users). https://www.pib.gov.in/PressReleasePage.aspx?PRID=2053070
3. MDN SpeechRecognition: browser compatibility limited; some recognition uses remote services; offline/locale coverage not guaranteed. https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
4. Docker Compose interpolation defaults: https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/

## Field research status
No interviews, on-site visits, wait-time observations, clinician validation or pilot data provided. Do not present desk research as field evidence. Suggested exploratory sample: 5 clinicians, 5 staff and 10 consenting adult participants using synthetic scenarios; seek clinic permission, do not collect identifiable health data, record only aggregate metrics or anonymized notes. Actual clinical study requires appropriate approvals and safeguards.

## Interview prompts
Clinician: how much routine history repeats? Which fields are essential? How long does review take? What errors would make a brief unusable? Staff: token workflow, queue visibility, language help, escalation responsibilities. Patient: language preference, comfort with voice in shared waiting room, privacy concerns, ability to correct transcript and opt out. Ask neutral questions before showing prototype.

## Pilot plan
Observe baseline time including staff assistance and doctor history collection; compare matched synthetic cases with prototype, measure review/verification time and essential-field accuracy against reference, completion without help, satisfaction, error severity and privacy issues. Log sample size, method, language, device, exclusions and adverse events. Targets: 30% reduction, >=80% unassisted, >=95% essential accuracy, >=85% satisfaction. Require no unresolved critical safety defects before any patient pilot. No real patient data for hackathon.

## Market and GTM hypotheses
PHC count is contextual facility universe, not TAM revenue. Initial serviceable segment: local clinics/OPDs with waiting areas, internet and clinician champion; validate buyer and willingness to pay. Illustrative reachable pilot: 5 clinics x 100 visits/day x 26 days = 13,000 visits/month at 100% uptake; 3,250 at 25%, 6,500 at 50%. No verified market share. Lead with clinician champion, assisted trial and weekly review; renew only if value and safety proven. Compare manual intake, digital forms, transcription/scribe products and existing clinic software through actual competitor research later. No competitor superiority claims verified.

## Dependencies and unit economics
Browser STT/TTS no app API key in supported browsers, but vendor/browser/network may fail; rules/text fallback. SQLite local storage for synthetic demo, production hosting/storage costs TBD. Optional LLM/OCR vendor usage cost = processed minutes or tokens/pages x current provider rate plus retries; no selected provider or validated quote. Local OCR reduces external dependency but adds CPU/maintenance. Track cost per completed intake, failure rate and latency during pilot; cap usage and disable optional providers if unavailable.
