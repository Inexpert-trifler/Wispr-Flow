"""Deterministic multilingual intake question templates.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and frontend patient questions.
"""

from app.schemas import Question, Language

CLINICAL_QUESTIONS: dict[Language, list[Question]] = {
    "en-IN": [
        Question(
            id="q-chief-complaint",
            field_key="chief_complaint",
            text="What brings you in today? What main symptom or discomfort are you experiencing?",
            skippable=False,
        ),
        Question(
            id="q-onset-duration",
            field_key="onset_duration",
            text="How long have you had this issue (e.g. 2 days, 1 week), and did it start suddenly or gradually?",
            skippable=False,
        ),
        Question(
            id="q-severity",
            field_key="severity",
            text="How severe is your discomfort (mild, moderate, or severe), and is it constant or coming and going?",
            skippable=True,
        ),
        Question(
            id="q-medical-history",
            field_key="medical_history",
            text="Do you have any existing medical conditions (such as diabetes, high blood pressure, thyroid)?",
            skippable=True,
        ),
        Question(
            id="q-medications",
            field_key="medications",
            text="Are you currently taking any prescription medicines or regular tablets?",
            skippable=True,
        ),
        Question(
            id="q-allergies",
            field_key="allergies",
            text="Do you have any known allergies to medicines, foods, or injections?",
            skippable=True,
        ),
    ],
    "hi-IN": [
        Question(
            id="q-chief-complaint",
            field_key="chief_complaint",
            text="आज आपको क्या मुख्य परेशानी या लक्षण महसूस हो रहे हैं? (जैसे बुखार, सिरदर्द, आदि)",
            skippable=False,
        ),
        Question(
            id="q-onset-duration",
            field_key="onset_duration",
            text="यह समस्या आपको कितने दिनों या घंटों से है? क्या यह अचानक शुरू हुई थी?",
            skippable=False,
        ),
        Question(
            id="q-severity",
            field_key="severity",
            text="तकलीफ कितनी ज्यादा है (हल्की, मध्यम, या बहुत तेज)?",
            skippable=True,
        ),
        Question(
            id="q-medical-history",
            field_key="medical_history",
            text="क्या आपको पहले से कोई बीमारी है (जैसे शुगर/डायबिटीज, बीपी, थायरॉइड)?",
            skippable=True,
        ),
        Question(
            id="q-medications",
            field_key="medications",
            text="क्या आप अभी कोई नियमित दवाई ले रहे हैं?",
            skippable=True,
        ),
        Question(
            id="q-allergies",
            field_key="allergies",
            text="क्या आपको किसी दवाई या खाद्य पदार्थ से कोई एलर्जी है?",
            skippable=True,
        ),
    ],
    "kn-IN": [
        Question(
            id="q-chief-complaint",
            field_key="chief_complaint",
            text="ಇಂದು ನಿಮಗೆ ಮುಖ್ಯವಾಗಿ ಏನು ತೊಂದರೆಯಾಗಿದೆ? (ಉದಾಹರಣೆಗೆ ಜ್ವರ, ತಲೆನೋವು)",
            skippable=False,
        ),
        Question(
            id="q-onset-duration",
            field_key="onset_duration",
            text="ಈ ತೊಂದರೆ ಎಷ್ಟು ದಿನಗಳಿಂದ ಇದೆ? (ಉದಾ: ೩ ದಿನಗಳು)",
            skippable=False,
        ),
        Question(
            id="q-severity",
            field_key="severity",
            text="ತೊಂದರೆ ಎಷ್ಟು ತೀವ್ರವಾಗಿದೆ (ಕಡಿಮೆ, ಮಧ್ಯಮ, ಅಥವಾ ಹೆಚ್ಚು)?",
            skippable=True,
        ),
        Question(
            id="q-medical-history",
            field_key="medical_history",
            text="ನಿಮಗೆ ಡಯಾಬಿಟಿಸ್, ಬಿಪಿ ಅಥವಾ ಇತರ ಆರೋಗ್ಯ ಸಮಸ್ಯೆಗಳಿವೆಯೇ?",
            skippable=True,
        ),
        Question(
            id="q-medications",
            field_key="medications",
            text="ನೀವು ಪ್ರಸ್ತುತ ಯಾವುದಾದರೂ ಔಷಧಿಗಳನ್ನು ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೀರಾ?",
            skippable=True,
        ),
        Question(
            id="q-allergies",
            field_key="allergies",
            text="ನಿಮಗೆ ಯಾವುದಾದರೂ ಔಷಧಿ ಅಥವಾ ಆಹಾರದಿಂದ ಅಲರ್ಜಿ ಇದೆಯೇ?",
            skippable=True,
        ),
    ],
    "mixed": [
        Question(
            id="q-chief-complaint",
            field_key="chief_complaint",
            text="What main complaint brings you in today? (e.g. fever, headache, body pain)",
            skippable=False,
        ),
        Question(
            id="q-onset-duration",
            field_key="onset_duration",
            text="Kitne din se ye problem hai? How many days or hours?",
            skippable=False,
        ),
        Question(
            id="q-severity",
            field_key="severity",
            text="Takleef kitni severe hai (mild, moderate ya high)?",
            skippable=True,
        ),
        Question(
            id="q-medical-history",
            field_key="medical_history",
            text="Any past medical history jaise Diabetes, BP ya Asthma?",
            skippable=True,
        ),
        Question(
            id="q-medications",
            field_key="medications",
            text="Koi daily medicines le rahe hain abhi?",
            skippable=True,
        ),
        Question(
            id="q-allergies",
            field_key="allergies",
            text="Koi known drug allergy ya food allergy hai?",
            skippable=True,
        ),
    ],
}


def get_first_question(language: Language) -> Question:
    questions = CLINICAL_QUESTIONS.get(language, CLINICAL_QUESTIONS["en-IN"])
    return questions[0]
