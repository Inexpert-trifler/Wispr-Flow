/**
 * MediBrief AI - Patient Experience Feature Module
 * Owned by: Saransh (Gemini)
 * Task: S-01 through S-06
 * Exported components and types for wiring into frontend/src/app/routes.tsx by Shruti
 */

export * from './types';
export * from './api';
export { Onboarding } from './Onboarding';
export type { OnboardingProps } from './Onboarding';
export { IntakeScreen } from './IntakeScreen';
export type { IntakeScreenProps } from './IntakeScreen';
export { ReviewScreen } from './ReviewScreen';
export type { ReviewScreenProps } from './ReviewScreen';
export { DoneScreen } from './DoneScreen';
export type { DoneScreenProps } from './DoneScreen';

export { LanguageSelector } from './components/LanguageSelector';
export { SyntheticNotice } from './components/SyntheticNotice';
export { ConsentControls } from './components/ConsentControls';
