import React, { useCallback, useEffect, useState } from 'react';
import { Header } from '../shared/ui';
import { Onboarding, IntakeScreen, ReviewScreen, DoneScreen, defaultPatientClient } from '../features/patient';
import type { IntakeState } from '../features/patient';
import { StaffLogin, DoctorQueue, DoctorBriefDetail } from '../features/doctor';

function patientPath(state: IntakeState) {
  if (['SHARED', 'VERIFIED', 'WITHDRAWN'].includes(state.status)) return '/patient/done';
  return state.question || (state.urgent.flagged && !state.urgent.acknowledged) ? '/patient/intake' : '/patient/review';
}

function VisitGuide({ doctor }: { doctor: boolean }) {
  const steps = doctor ? [
    ['Issue a token', 'Create a single-use appointment link for a patient.'],
    ['Review a shared brief', 'Read the summary alongside its source evidence.'],
    ['Verify the visit', 'Record clarifications and sign off on the brief.'],
  ] : [
    ['Check in', 'Use your appointment token and choose a language.'],
    ['Tell your story', 'Speak or type your answers at your own pace.'],
    ['Review and share', 'Check your brief and decide whether to share it with your doctor.'],
  ];
  return <aside className="visit-guide">
    <div className="voice-art" aria-hidden="true">{Array.from({ length: 64 }, (_, i) => {
      const height = 6 + Math.abs(Math.sin(i * .47) * Math.sin(i * .079)) * 78 + 30 * Math.abs(Math.sin(i * .19));
      return <i key={i} style={{ height }} />;
    })}</div>
    <div className="guide-body"><h2>{doctor ? 'In the workspace' : 'Your visit, step by step'}</h2>
      <ol>{steps.map(([title, body]) => <li key={title}><strong>{title}</strong><p>{body}</p></li>)}</ol>
    </div>
  </aside>;
}

export function AppRoutes() {
  const [path, setPath] = useState(window.location.pathname);
  const [patient, setPatient] = useState<IntakeState | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const [retry, setRetry] = useState(0);
  const [returnTo, setReturnTo] = useState('/doctor');
  const navigate = useCallback((url: string, replace = false) => {
    if (location.pathname + location.search !== url) {
      if (replace) history.replaceState(null, '', url);
      else history.pushState(null, '', url);
    }
    setPath(location.pathname);
  }, []);
  useEffect(() => {
    const pop = () => setPath(location.pathname);
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const updatePatient = useCallback((state: IntakeState) => {
    setPatient(state);
    navigate(patientPath(state), true);
  }, [navigate]);
  const doctor = path === '/doctor' || path.startsWith('/doctor/');
  const login = path === '/doctor/login';
  const landing = path === '/' || path === '/patient';
  useEffect(() => {
    if (doctor || landing) return;
    let active = true;
    setRestoreError('');
    if (patient) navigate(patientPath(patient), true);
    else defaultPatientClient.getActiveSession().then(state => {
      if (!active) return;
      if (state) updatePatient(state);
      else navigate('/patient', true);
    }).catch(e => { if (active) setRestoreError(e.message); });
    return () => { active = false; };
  }, [path, doctor, landing, patient, retry, navigate, updatePatient]);
  const signIn = useCallback(() => {
    setReturnTo(path.startsWith('/doctor/patients/') ? path : '/doctor');
    navigate('/doctor/login', true);
  }, [navigate, path]);
  const intro = landing || login;
  return <><Header doctor={doctor} navigate={url => { if (url === '/patient' && patient) updatePatient(patient); else navigate(url); }} />
    <main className="app-main">
      {intro && <div className="intro"><p className="eyebrow">{doctor ? 'Clinical workspace' : 'Patient check-in'}</p>
        <h1>{doctor ? 'Prepare for the consultation.' : 'Before your consultation.'}</h1>
        <p>{doctor ? 'Manage appointments and review patient-shared briefs.' : 'Prepare a brief for your doctor in your own words.'}</p></div>}
      <div className={intro ? 'entry-grid' : 'workspace'}>
        {doctor ? login ? <StaffLogin onLoginSuccess={() => navigate(returnTo, true)} />
          : path.startsWith('/doctor/patients/') ? <DoctorBriefDetail appointmentId={path.slice('/doctor/patients/'.length)} onBackToQueue={() => navigate('/doctor')} onSessionExpired={signIn}/>
          : <DoctorQueue onSelectAppointment={id => navigate('/doctor/patients/' + encodeURIComponent(id))} onLogout={signIn}/>
        : landing ? <Onboarding onSessionClaimed={updatePatient}/>
        : !patient ? <section role="status">{restoreError || 'Opening your check-in…'} {restoreError && <button onClick={() => setRetry(n => n + 1)}>Try again</button>}</section>
        : patientPath(patient) === '/patient/done' ? <DoneScreen state={patient} onStateChange={updatePatient} onStartNew={() => { setPatient(null); navigate('/patient', true); }}/>
        : patientPath(patient) === '/patient/review' ? <ReviewScreen state={patient} onUpdateState={updatePatient}/>
        : <IntakeScreen state={patient} onUpdateState={updatePatient}/>}
        {intro && <VisitGuide doctor={doctor}/>}
      </div>
    </main></>;
}
