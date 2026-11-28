/**
 * MediBrief AI - Patient Localization Dictionary & Unsupported Features Specification
 * TypeScript declarations and re-exports.
 */

import { Language } from './types';
const { LOCALES: rawLocales, UNSUPPORTED_FEATURES: rawUnsupported } = require('./locales.js');

export interface PatientLocaleStrings {
  appName: string;
  appSubtitle: string;
  tokenLabel: string;
  tokenPlaceholder: string;
  tokenHelp: string;
  selectLanguage: string;
  safetyNoticeTitle: string;
  safetyNoticeBody: string;
  safetyNoticeAccept: string;
  voiceConsentTitle: string;
  voiceConsentDesc: string;
  alertConsentTitle: string;
  alertConsentDesc: string;
  startBtn: string;
  resumeBannerTitle: string;
  resumeBtn: string;
  startNewBtn: string;
  micTapToSpeak: string;
  micListening: string;
  listenQuestion: string;
  stopReading: string;
  yourAnswerLabel: string;
  answerPlaceholder: string;
  sendAnswerBtn: string;
  skipQuestionBtn: string;
  summaryTitle: string;
  recordedDetailsTitle: string;
  editFieldBtn: string;
  uploadDocBtn: string;
  confirmRevisionBtn: string;
  shareConsentLabel: string;
  shareWithDoctorBtn: string;
  sharedSuccessTitle: string;
  sharedSuccessDesc: string;
  withdrawBtn: string;
  withdrawnTitle: string;
  withdrawnDesc: string;
  urgentAlertTitle: string;
  urgentAlertAck: string;
}

export interface UnsupportedFeatureItem {
  feature: string;
  status: string;
  rationale: string;
  fallback: string;
}

export const LOCALES: Record<Language, PatientLocaleStrings> = rawLocales;
export const UNSUPPORTED_FEATURES: UnsupportedFeatureItem[] = rawUnsupported;
