import React from 'react';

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
  return (
    <header className="medibrief-header">
      <div className="medibrief-header-brand">
        <span className="medibrief-logo-icon">🩺</span>
        <h1 className="medibrief-title">{title}</h1>
        {roleBadge && <span className="medibrief-badge">{roleBadge}</span>}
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
