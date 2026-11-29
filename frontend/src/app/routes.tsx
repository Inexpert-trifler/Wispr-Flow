import React, { useState } from 'react';
import { Header } from '../shared/ui';
import { Onboarding, IntakeScreen, ReviewScreen, DoneScreen } from '../features/patient';
import { IntakeState, Brief } from '../shared/api/types';

export const AppRoutes: React.FC = () => {
  const [activeRole, setActiveRole] = useState<'patient' | 'doctor'>('patient');
  
  // Patient flow states
  const [patientStep, setPatientStep] = useState<'onboarding' | 'intake' | 'review' | 'done'>('onboarding');
  const [intakeState, setIntakeState] = useState<IntakeState | null>(null);
  const [activeBrief, setActiveBrief] = useState<Brief | null>(null);

  const handleStartIntake = (state: IntakeState) => {
    setIntakeState(state);
    setPatientStep('intake');
  };

  const handleIntakeComplete = (brief: Brief) => {
    setActiveBrief(brief);
    setPatientStep('review');
  };

  const handleBriefShared = () => {
    setPatientStep('done');
  };

  const handleRestartPatient = () => {
    setIntakeState(null);
    setActiveBrief(null);
    setPatientStep('onboarding');
  };

  return (
    <div className="medibrief-app">
      <Header
        title="MediBrief AI"
        roleBadge={activeRole === 'patient' ? 'Patient Pre-Consultation' : 'Doctor Dashboard'}
        activeRole={activeRole}
        onNavigateRole={(role) => setActiveRole(role)}
      />

      <main className="medibrief-main-container">
        {activeRole === 'patient' && (
          <div className="patient-flow-container">
            {patientStep === 'onboarding' && (
              <Onboarding onSessionStarted={handleStartIntake} />
            )}

            {patientStep === 'intake' && intakeState && (
              <IntakeScreen
                initialState={intakeState}
                onComplete={handleIntakeComplete}
              />
            )}

            {patientStep === 'review' && activeBrief && (
              <ReviewScreen
                initialBrief={activeBrief}
                onShared={handleBriefShared}
              />
            )}

            {patientStep === 'done' && (
              <DoneScreen onRestart={handleRestartPatient} />
            )}
          </div>
        )}

        {activeRole === 'doctor' && (
          <div className="doctor-portal-container" style={{ padding: '2rem', textAlign: 'center', backgroundColor: '#fff', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#0369a1' }}>🩺 Clinical Staff Portal</h2>
            <p style={{ color: '#475569', marginBottom: '1.5rem' }}>
              Doctor Dashboard & Queue Management module (Tasks H-02 & H-03).
            </p>
            <div style={{ background: '#f0f9ff', padding: '1rem', borderRadius: '8px', display: 'inline-block', border: '1px solid #bae6fd' }}>
              <span style={{ fontWeight: 600, color: '#0369a1' }}>Status:</span> Bootstrap Scaffold Integrated
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
