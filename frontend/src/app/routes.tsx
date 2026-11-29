import React, { useState } from 'react';
import { Header } from '../shared/ui';
import { Onboarding, IntakeScreen, ReviewScreen, DoneScreen } from '../features/patient';
import { StaffLogin, DoctorQueue, DoctorBriefDetail } from '../features/doctor';
import { IntakeState, Brief } from '../shared/api/types';

export const AppRoutes: React.FC = () => {
  const [activeRole, setActiveRole] = useState<'patient' | 'doctor'>('patient');
  
  // Patient flow states
  const [patientStep, setPatientStep] = useState<'onboarding' | 'intake' | 'review' | 'done'>('onboarding');
  const [intakeState, setIntakeState] = useState<IntakeState | null>(null);
  const [activeBrief, setActiveBrief] = useState<Brief | null>(null);

  // Doctor flow states
  const [isStaffAuthenticated, setIsStaffAuthenticated] = useState<boolean>(false);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null);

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
          <div className="doctor-portal-container">
            {!isStaffAuthenticated ? (
              <StaffLogin onLoginSuccess={() => setIsStaffAuthenticated(true)} />
            ) : selectedAppointmentId ? (
              <DoctorBriefDetail
                appointmentId={selectedAppointmentId}
                onBackToQueue={() => setSelectedAppointmentId(null)}
              />
            ) : (
              <DoctorQueue
                onSelectAppointment={(id) => setSelectedAppointmentId(id)}
                onLogout={() => setIsStaffAuthenticated(false)}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
};
