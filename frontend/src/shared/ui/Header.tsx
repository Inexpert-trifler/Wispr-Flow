import React from 'react';
import { sharedApiClient } from '../api/client';

interface HeaderProps {
  title?: string;
  roleBadge?: string;
  onNavigateRole?: (role: 'patient' | 'doctor') => void;
  activeRole?: 'patient' | 'doctor';
}

export const Header: React.FC<HeaderProps> = ({
  title = 'MediBrief AI',
  roleBadge,
  onNavigateRole,
  activeRole = 'patient',
}) => {
  const isFixture = sharedApiClient.isFixtureMode();

  return (
    <header className="medibrief-header">
      <div className="medibrief-header-brand">
        <span className="medibrief-logo-icon">🩺</span>
        <h1 className="medibrief-title">{title}</h1>
        {roleBadge && <span className="medibrief-badge">{roleBadge}</span>}
        {isFixture && (
          <span
            className="medibrief-demo-badge"
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              backgroundColor: '#fef3c7',
              color: '#b45309',
              border: '1px solid #fde68a',
              padding: '0.2rem 0.5rem',
              borderRadius: '9999px',
              marginLeft: '0.5rem',
            }}
          >
            [DEMO FIXTURES ACTIVE]
          </span>
        )}
      </div>
      {onNavigateRole && (
        <nav className="medibrief-nav-toggle">
          <button
            type="button"
            className={`medibrief-toggle-btn ${activeRole === 'patient' ? 'active' : ''}`}
            onClick={() => onNavigateRole('patient')}
          >
            Patient Portal
          </button>
          <button
            type="button"
            className={`medibrief-toggle-btn ${activeRole === 'doctor' ? 'active' : ''}`}
            onClick={() => onNavigateRole('doctor')}
          >
            Doctor Portal
          </button>
        </nav>
      )}
    </header>
  );
};
