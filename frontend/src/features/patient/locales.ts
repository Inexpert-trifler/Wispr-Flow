import translations from './locale-data.json';
import type { Language } from './types';

export type PatientLocaleStrings = typeof translations.LOCALES['en-IN'];
export type UnsupportedFeatureItem = typeof translations.UNSUPPORTED_FEATURES[number];
export const LOCALES: Record<Language, PatientLocaleStrings> = new Proxy(translations.LOCALES as any, {
  get(target, prop: Language) {
    return target[prop] || target['en-IN'];
  }
});
export const UNSUPPORTED_FEATURES = translations.UNSUPPORTED_FEATURES;

const fieldNames: Record<string, Record<string, string>> = {
  chief_complaint: { 'en-IN': 'Main concern', 'hi-IN': 'मुख्य परेशानी', 'gu-IN': 'મુખ્ય તકલીફ', 'kn-IN': 'ಮುಖ್ಯ ತೊಂದರೆ', 'bn-IN': 'প্রধান সমস্যা', 'mr-IN': 'मुख्य त्रास', 'ta-IN': 'முக்கிய பிரச்சனை', 'te-IN': 'ముఖ్య సమస్య' },
  onset_duration: { 'en-IN': 'Onset and duration', 'hi-IN': 'शुरुआत और अवधि', 'gu-IN': 'શરૂઆત અને સમયગાળો', 'kn-IN': 'ಆರಂಭ ಮತ್ತು ಅವಧಿ', 'bn-IN': 'সূচনা এবং সময়কাল', 'mr-IN': 'सुरुवात आणि कालावधी', 'ta-IN': 'தொடக்கம் மற்றும் காலம்', 'te-IN': 'ప్రారంభం మరియు వ్యవధి' },
  severity: { 'en-IN': 'Severity', 'hi-IN': 'तीव्रता', 'gu-IN': 'ગંભીરતા', 'kn-IN': 'ತೀವ್ರತೆ', 'bn-IN': 'তীব্রতা', 'mr-IN': 'तीव्रता', 'ta-IN': 'தீவிரம்', 'te-IN': 'తీవ్రత' },
  medical_history: { 'en-IN': 'Medical history', 'hi-IN': 'चिकित्सा इतिहास', 'gu-IN': 'આરોગ્ય ઇતિહાસ', 'kn-IN': 'ಆರೋಗ್ಯ ಇತಿಹಾಸ', 'bn-IN': 'চিকিৎসার ইতিহাস', 'mr-IN': 'वैद्यकीय इतिहास', 'ta-IN': 'மருத்துவ வரலாறு', 'te-IN': 'ఆరోగ్య చరిత్ర' },
  medications: { 'en-IN': 'Medications', 'hi-IN': 'दवाएँ', 'gu-IN': 'દવાઓ', 'kn-IN': 'ಔಷಧಿಗಳು', 'bn-IN': 'ওষুধ', 'mr-IN': 'औषधे', 'ta-IN': 'மருந்துகள்', 'te-IN': 'మందులు' },
  allergies: { 'en-IN': 'Allergies', 'hi-IN': 'एलर्जी', 'gu-IN': 'એલર્જી', 'kn-IN': 'ಅಲರ್ಜಿಗಳು', 'bn-IN': 'অ্যালার্জি', 'mr-IN': 'ॲलर्जी', 'ta-IN': 'அலர்ஜி', 'te-IN': 'అలర్జీలు' },
  prior_treatments: { 'en-IN': 'Prior treatments', 'hi-IN': 'पिछले उपचार', 'gu-IN': 'અગાઉના ઉપચારો', 'kn-IN': 'ಪ್ರಯತ್ನಿಸಿದ ಚಿಕಿತ್ಸೆಗಳು', 'bn-IN': 'পূর্ববর্তী চিকিৎসা', 'mr-IN': 'मागील उपचार', 'ta-IN': 'முந்தைய சிகிச்சைகள்', 'te-IN': 'మునుపటి చికిత్సలు' },
  concerns: { 'en-IN': 'Other concerns', 'hi-IN': 'अन्य चिंताएँ', 'gu-IN': 'અન્ય ચિંતાઓ', 'kn-IN': 'ಇತರ ಕಳವಳಗಳು', 'bn-IN': 'অন্যান্য দুশ্চিন্তা', 'mr-IN': 'इतर चिंता', 'ta-IN': 'இதர கவலைகள்', 'te-IN': 'ఇతర సమస్యలు' },
};

export function fieldLabel(key: string, language: Language) {
  return fieldNames[key]?.[language] || fieldNames[key]?.['en-IN'] || key.replace(/_/g, ' ');
}
