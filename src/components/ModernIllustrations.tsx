import React from 'react';

export type EmptyKind = 'wallet' | 'match' | 'player' | 'search' | 'activity';

/** Minimal geometric vector illustration for empty states */
export const EmptyIllustration: React.FC<{ kind: EmptyKind }> = ({ kind }) => {
  if (kind === 'wallet') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="10" y="18" width="44" height="30" rx="9" fill="var(--accent-green-bg)" stroke="var(--accent-green-border)" strokeWidth="2" />
        <path d="M14 18C14 14.5 16.5 12 20 12H42C44 12 46 13.5 46 16V18" stroke="var(--accent-green)" strokeWidth="2" strokeLinecap="round" />
        <rect x="38" y="28" width="16" height="10" rx="5" fill="var(--bg-surface)" stroke="var(--accent-green)" strokeWidth="2" />
        <circle cx="44" cy="33" r="2" fill="var(--accent-green)" />
      </svg>
    );
  }
  if (kind === 'match') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle cx="32" cy="32" r="22" fill="var(--accent-green-bg)" stroke="var(--accent-green-border)" strokeWidth="2" />
        <line x1="25" y1="18" x2="25" y2="46" stroke="var(--accent-green)" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="32" y1="18" x2="32" y2="46" stroke="var(--accent-green)" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="39" y1="18" x2="39" y2="46" stroke="var(--accent-green)" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="23" y1="18" x2="41" y2="18" stroke="var(--accent-amber)" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="46" cy="43" r="7" fill="#D62839" stroke="#ffffff" strokeWidth="1.5" />
      </svg>
    );
  }
  if (kind === 'player') {
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle cx="32" cy="24" r="10" fill="var(--accent-sky-bg)" stroke="var(--accent-sky)" strokeWidth="2" />
        <path d="M16 50C16 41.5 23 36 32 36C41 36 48 41.5 48 50" stroke="var(--accent-sky)" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="47" cy="20" r="6" fill="var(--accent-green-bg)" stroke="var(--accent-green)" strokeWidth="2" />
        <path d="M44.5 20H49.5M47 17.5V22.5" stroke="var(--accent-green)" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'search') {
    return (
      <svg width="60" height="60" viewBox="0 0 60 60" fill="none" aria-hidden="true">
        <circle cx="27" cy="27" r="15" fill="var(--bg-surface-2)" stroke="var(--border-strong)" strokeWidth="2.2" />
        <line x1="38" y1="38" x2="49" y2="49" stroke="var(--accent-green)" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" fill="none" aria-hidden="true">
      <rect x="12" y="12" width="36" height="36" rx="10" fill="var(--bg-surface-2)" stroke="var(--border-strong)" strokeWidth="2" />
      <path d="M20 31H26L29 23L33 37L36 29H41" stroke="var(--accent-green)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/** Shimmer skeleton shown during initial cloud sync instead of blank/zero flashes */
export const DashboardSkeleton: React.FC = () => (
  <div className="stack-lg" aria-busy="true" aria-label="Loading team data">
    <div className="card stack-md" style={{ padding: 20 }}>
      <div className="row-between">
        <div className="skeleton" style={{ width: 120, height: 22 }} />
        <div className="skeleton" style={{ width: 70, height: 22 }} />
      </div>
      <div className="skeleton" style={{ width: 170, height: 42 }} />
      <div className="stats-strip">
        <div className="skeleton" style={{ height: 58 }} />
        <div className="skeleton" style={{ height: 58 }} />
        <div className="skeleton" style={{ height: 58 }} />
        <div className="skeleton" style={{ height: 58 }} />
      </div>
    </div>

    <div className="list-surface">
      <div className="list-row">
        <div className="skeleton" style={{ width: '48%', height: 20 }} />
        <div className="skeleton" style={{ width: 76, height: 22 }} />
      </div>
      <div className="list-row">
        <div className="skeleton" style={{ width: '58%', height: 20 }} />
        <div className="skeleton" style={{ width: 64, height: 22 }} />
      </div>
      <div className="list-row">
        <div className="skeleton" style={{ width: '42%', height: 20 }} />
        <div className="skeleton" style={{ width: 72, height: 22 }} />
      </div>
    </div>
  </div>
);
