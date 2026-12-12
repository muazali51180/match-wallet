import React, { useState } from 'react';
import {
  ArrowRight,
  Clock,
  Crown,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Sun,
  SunMoon,
  UserPlus,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../types/ledger';
import { PitchBrandIcon } from './CricketGraphics';

interface TeamOnboardingScreenProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  prefilledCode?: string | null;
  pendingInfo?: {
    mode: 'pending' | 'rejected';
    teamCode: string;
    teamName: string;
    memberName: string;
  } | null;
  isModal?: boolean;
  onCloseModal?: () => void;
  onCreateTeam: (payload: {
    teamName: string;
    adminName: string;
    defaultMatchFee: number;
    adminPin: string;
  }) => Promise<void>;
  onJoinTeam: (payload: {
    teamCode: string;
    memberName: string;
  }) => Promise<void>;
  onAdminLogin: (payload: {
    teamCode: string;
    adminName: string;
    pin: string;
  }) => Promise<void>;
  onRefreshPending?: () => Promise<void>;
  onCancelPending?: () => void;
}

export const TeamOnboardingScreen: React.FC<TeamOnboardingScreenProps> = ({
  themeMode,
  onToggleTheme,
  prefilledCode,
  pendingInfo,
  isModal = false,
  onCloseModal,
  onCreateTeam,
  onJoinTeam,
  onAdminLogin,
  onRefreshPending,
  onCancelPending,
}) => {
  const [activeOption, setActiveOption] = useState<'create' | 'join' | 'admin-login'>(
    () => (prefilledCode ? 'join' : 'create')
  );
  const [busy, setBusy] = useState(false);

  // Option 1: Create Team (Admin)
  const [teamName, setTeamName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [defaultFee, setDefaultFee] = useState('100');
  const [adminPin, setAdminPin] = useState('');

  // Option 2: Join Team (Strictly ONLY 2 fields: Team Code + Name)
  const [joinCode, setJoinCode] = useState(
    () => pendingInfo?.teamCode || prefilledCode || ''
  );
  const [playerName, setPlayerName] = useState(
    () => pendingInfo?.memberName || ''
  );

  // Admin Re-login on new phone
  const [loginCode, setLoginCode] = useState('');
  const [loginName, setLoginName] = useState('');
  const [loginPin, setLoginPin] = useState('');

  // Strict Pending / Rejected Gate (Shows ZERO team financial data before approval!)
  if (pendingInfo && !isModal) {
    const isRejected = pendingInfo.mode === 'rejected';
    return (
      <div className="app-shell">
        <header className="top-bar">
          <div className="top-bar-inner">
            <div className="brand-lockup">
              <PitchBrandIcon size={36} />
              <div className="brand-text">
                <div className="brand-title">Match Wallet</div>
                <div className="brand-sub">
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    {pendingInfo.teamCode}
                  </span>
                </div>
              </div>
            </div>
            <div className="top-actions">
              <button
                type="button"
                className="btn btn-icon"
                onClick={onToggleTheme}
                aria-label="Toggle theme"
              >
                {themeMode === 'daylight' ? <SunMoon size={17} /> : <Sun size={17} />}
              </button>
            </div>
          </div>
        </header>

        <main
          className="app-container"
          style={{
            maxWidth: 460,
            margin: '0 auto',
            paddingTop: 28,
          }}
        >
          <section className="card stack-md anim-card" style={{ textAlign: 'center', padding: 24 }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 18,
                margin: '0 auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: isRejected
                  ? 'rgba(244, 63, 94, 0.14)'
                  : 'rgba(245, 158, 11, 0.14)',
                color: isRejected ? 'var(--accent-coral)' : 'var(--accent-amber)',
              }}
            >
              {isRejected ? <ShieldAlert size={28} /> : <Clock size={28} />}
            </div>

            <div className="stack-xs">
              <span
                className={`badge ${isRejected ? 'badge-coral' : 'badge-amber'}`}
                style={{ margin: '0 auto' }}
              >
                {isRejected ? 'Request Rejected' : 'Pending Admin Approval'}
              </span>
              <h1 className="page-title" style={{ marginTop: 6 }}>
                {pendingInfo.teamName || 'Cricket Team'}
              </h1>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Player Name: <strong style={{ color: 'var(--text-primary)' }}>{pendingInfo.memberName}</strong>
                {' · '}Code: <strong className="tabular-nums">{pendingInfo.teamCode}</strong>
              </p>
            </div>

            <div className="card-nested" style={{ textAlign: 'left' }}>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {isRejected
                  ? 'Admin ne yeh request approve nahi ki. Aap sahi naam ke saath dobara request bhej sakte hain ya doosra Team Code enter kar sakte hain.'
                  : 'Aapki request Admin ke paas bhej di gayi hai. Admin approve karte hi team ka live data khud-ba-khud khul jayega.'}
              </p>
            </div>

            <div className="stack-sm">
              {!isRejected && onRefreshPending && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onRefreshPending();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <RefreshCw size={16} />
                  {busy ? 'Checking...' : 'Check Approval Status'}
                </button>
              )}

              {onCancelPending && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%' }}
                  onClick={onCancelPending}
                >
                  {isRejected ? 'Try Another Code / Resend' : 'Edit Name / Change Team Code'}
                </button>
              )}
            </div>
          </section>
        </main>
      </div>
    );
  }

  const content = (
    <div className="stack-md">
      {!isModal && (
        <div className="hero-vault-card stack-sm anim-card" style={{ padding: '20px 18px' }}>
          <span className="badge badge-green" style={{ width: 'fit-content' }}>
            Match Wallet · Live Cloud
          </span>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
            Apni Cricket Team Start Ya Join Karein
          </h1>
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.86)' }}>
            Option 1 mein Admin ban kar nayi team banayein, ya Option 2 mein Team Code aur Name se join karein.
          </p>
        </div>
      )}

      {/* 2 Clear Main Options Switch */}
      <div className="grid-cards-2">
        <button
          type="button"
          className={`card-nested stack-xs ${activeOption === 'create' ? 'option-card-active' : ''}`}
          style={{
            textAlign: 'left',
            cursor: 'pointer',
            border:
              activeOption === 'create'
                ? '2px solid var(--accent-green)'
                : '1px solid var(--border-card)',
          }}
          onClick={() => setActiveOption('create')}
        >
          <div className="row-between">
            <span className="badge badge-green">
              <Crown size={12} /> Option 1
            </span>
          </div>
          <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
            Create Team
          </p>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            As Admin (Generate Code)
          </p>
        </button>

        <button
          type="button"
          className={`card-nested stack-xs ${activeOption === 'join' ? 'option-card-active' : ''}`}
          style={{
            textAlign: 'left',
            cursor: 'pointer',
            border:
              activeOption === 'join'
                ? '2px solid var(--accent-green)'
                : '1px solid var(--border-card)',
          }}
          onClick={() => setActiveOption('join')}
        >
          <div className="row-between">
            <span className="badge badge-sky">
              <UserPlus size={12} /> Option 2
            </span>
          </div>
          <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
            Join Team
          </p>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Team Code + Name
          </p>
        </button>
      </div>

      {/* OPTION 1: CREATE TEAM AS ADMIN */}
      {activeOption === 'create' && (
        <form
          className="card stack-md anim-card"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!teamName.trim() || !adminName.trim()) return;
            setBusy(true);
            try {
              await onCreateTeam({
                teamName: teamName.trim(),
                adminName: adminName.trim(),
                defaultMatchFee: Math.max(0, Number(defaultFee) || 100),
                adminPin: adminPin.trim(),
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="row-between">
            <h2 className="section-title">
              <Crown size={17} /> Create New Team (Admin)
            </h2>
          </div>

          <div className="field-group">
            <label className="field-label">Team Name *</label>
            <input
              className="input"
              placeholder="e.g. Bagiwal Cricket Team"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">Your Name (Admin) *</label>
            <input
              className="input"
              placeholder="e.g. Ali Maaz"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              required
            />
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Match Fee (Rs.)</label>
              <input
                className="input tabular-nums"
                type="number"
                inputMode="numeric"
                min={0}
                value={defaultFee}
                onChange={(e) => setDefaultFee(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">4-Digit Admin PIN</label>
              <input
                className="input tabular-nums"
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="e.g. 1234"
                value={adminPin}
                onChange={(e) =>
                  setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={busy || !teamName.trim() || !adminName.trim()}
          >
            {busy ? 'Generating Supabase Code...' : 'Generate Team Code & Create'}
            <ArrowRight size={17} />
          </button>
        </form>
      )}

      {/* OPTION 2: JOIN EXISTING TEAM (STRICTLY 2 FIELDS: TEAM CODE + NAME) */}
      {activeOption === 'join' && (
        <form
          className="card stack-md anim-card"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!joinCode.trim() || !playerName.trim()) return;
            setBusy(true);
            try {
              await onJoinTeam({
                teamCode: joinCode.trim().toUpperCase(),
                memberName: playerName.trim(),
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="row-between">
            <h2 className="section-title">
              <UserPlus size={17} /> Join Existing Team
            </h2>
          </div>

          <div className="field-group">
            <label className="field-label">Team Code *</label>
            <input
              className="input tabular-nums"
              style={{
                textTransform: 'uppercase',
                fontWeight: 800,
                letterSpacing: '0.06em',
              }}
              placeholder="e.g. MW-7K4P"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">Your Name *</label>
            <input
              className="input"
              placeholder="e.g. Bilal"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={busy || !joinCode.trim() || !playerName.trim()}
          >
            {busy ? 'Sending Request...' : 'Send Request to Admin'}
            <ArrowRight size={17} />
          </button>
        </form>
      )}

      {/* ADMIN RE-LOGIN ON ANOTHER PHONE */}
      {activeOption === 'admin-login' ? (
        <form
          className="card stack-md anim-card"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!loginCode.trim() || loginPin.length !== 4) return;
            setBusy(true);
            try {
              await onAdminLogin({
                teamCode: loginCode.trim().toUpperCase(),
                adminName: loginName.trim() || 'Admin',
                pin: loginPin,
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="row-between">
            <h2 className="section-title">
              <KeyRound size={17} /> Admin Login (Existing Team)
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setActiveOption('join')}
            >
              Back
            </button>
          </div>

          <div className="field-group">
            <label className="field-label">Team Code *</label>
            <input
              className="input tabular-nums"
              style={{ textTransform: 'uppercase', fontWeight: 800 }}
              placeholder="e.g. BAGIWA-26"
              value={loginCode}
              onChange={(e) => setLoginCode(e.target.value.toUpperCase())}
              required
            />
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Admin Name</label>
              <input
                className="input"
                placeholder="e.g. Ali Maaz"
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">4-Digit Admin PIN *</label>
              <input
                className="input tabular-nums"
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="1234"
                value={loginPin}
                onChange={(e) =>
                  setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={busy || !loginCode.trim() || loginPin.length !== 4}
          >
            {busy ? 'Verifying...' : 'Unlock Admin Access'}
          </button>
        </form>
      ) : (
        <div style={{ textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setActiveOption('admin-login')}
          >
            <KeyRound size={14} /> Already Admin? Login with Team Code + PIN
          </button>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div className="sheet-backdrop" onClick={onCloseModal}>
        <div
          className="sheet-panel stack-md"
          onClick={(e) => e.stopPropagation()}
          style={{ maxHeight: '90vh', overflowY: 'auto' }}
        >
          <div className="row-between">
            <h2 className="section-title">Create or Switch Team</h2>
            {onCloseModal && (
              <button
                type="button"
                className="btn btn-icon"
                onClick={onCloseModal}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            )}
          </div>
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand-lockup">
            <PitchBrandIcon size={36} />
            <div className="brand-text">
              <div className="brand-title">Match Wallet</div>
              <div className="brand-sub">
                <span style={{ color: 'var(--accent-green)', fontWeight: 700, fontSize: 12 }}>
                  Cricket Ledger
                </span>
              </div>
            </div>
          </div>

          <div className="top-actions">
            <button
              type="button"
              className="btn btn-icon"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
            >
              {themeMode === 'daylight' ? <SunMoon size={17} /> : <Sun size={17} />}
            </button>
          </div>
        </div>
      </header>

      <main
        className="app-container"
        style={{
          maxWidth: 500,
          margin: '0 auto',
          paddingBottom: 40,
        }}
      >
        {content}
      </main>
    </div>
  );
};
