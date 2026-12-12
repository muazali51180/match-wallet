import React, { useState } from 'react';
import {
  Check,
  Lock,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import type { FriendInviteRole, TeamState } from '../types/ledger';
import { buildInviteLink, copyToClipboardSafe } from '../utils/sync';

interface TeamShareTabProps {
  state: TeamState;
  isOwnerDevice: boolean;
  pinUnlocked: boolean;
  onRequestUnlockPin: () => void;
  onLockPinNow: () => void;
  onSetOwnerPin: (pin: string | undefined) => void;
  onUpdateTeamMeta: (teamName: string, defaultMatchFee: number) => void;
  onAddTeamMember: (name: string, tag: string, role: FriendInviteRole) => void;
  onChangeMemberRole: (memberId: string, role: FriendInviteRole) => void;
  onRemoveMember: (memberId: string) => void;
  onJoinTeam: (codeOrLink: string) => Promise<boolean>;
  onStartFresh: () => void;
  onNotify: (msg: string) => void;
}

export const TeamShareTab: React.FC<TeamShareTabProps> = ({
  state,
  isOwnerDevice,
  pinUnlocked,
  onRequestUnlockPin,
  onLockPinNow,
  onSetOwnerPin,
  onUpdateTeamMeta,
  onAddTeamMember,
  onChangeMemberRole,
  onRemoveMember,
  onJoinTeam,
  onStartFresh,
  onNotify,
}) => {
  const [shareRole, setShareRole] = useState<FriendInviteRole>('viewer');
  const [teamNameInput, setTeamNameInput] = useState(state.teamName);
  const [feeInput, setFeeInput] = useState(String(state.defaultMatchFee));
  const [friendName, setFriendName] = useState('');
  const [friendRole, setFriendRole] = useState<FriendInviteRole>('viewer');
  const [joinInput, setJoinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [copied, setCopied] = useState(false);

  const isAdminView = state.activeUserRole === 'admin';

  const handleCopyInvite = async () => {
    const link = buildInviteLink(state.teamCode, shareRole);
    const ok = await copyToClipboardSafe(link);
    if (ok) {
      setCopied(true);
      onNotify(
        `${shareRole === 'cashier' ? 'Cashier' : 'Viewer'} invite copied`
      );
      setTimeout(() => setCopied(false), 1800);
    } else {
      onNotify('Could not copy');
    }
  };

  return (
    <div className="stack-lg">
      {/* Clean Consumer Invite & Join Card */}
      <section className="card stack-md anim-card stagger-1">
        <div className="row-between">
          <h1 className="page-title">🤝 Friends &amp; Team</h1>
          <span className="badge badge-green">{state.teamCode}</span>
        </div>

        {isAdminView && (
          <>
            <div className="grid-cards-2">
              <button
                type="button"
                className={`chip ${shareRole === 'viewer' ? 'active' : ''}`}
                style={{ justifyContent: 'center' }}
                onClick={() => setShareRole('viewer')}
              >
                Viewer (Sirf Dekhe)
              </button>
              <button
                type="button"
                className={`chip ${shareRole === 'cashier' ? 'active' : ''}`}
                style={{ justifyContent: 'center' }}
                onClick={() => setShareRole('cashier')}
              >
                Cashier (Enter / Edit)
              </button>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => void handleCopyInvite()}
            >
              {copied ? <Check size={17} /> : <Share2 size={17} />}
              {copied
                ? 'Invite Link Copied!'
                : `Share ${shareRole === 'cashier' ? 'Cashier' : 'Viewer'} Invite Link`}
            </button>
          </>
        )}

        <form
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!joinInput.trim()) return;
            const ok = await onJoinTeam(joinInput);
            if (ok) setJoinInput('');
          }}
        >
          <input
            className="input"
            style={{ flex: 1, minWidth: 180 }}
            placeholder="Team code ya invite link..."
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
          />
          <button type="submit" className="btn btn-ghost">
            Join
          </button>
        </form>
      </section>

      {/* Connected Friends Roster */}
      <section className="card stack-md anim-card stagger-2">
        <h2 className="section-title">
          <Users size={17} /> Team Members ({state.teamMembers.length})
        </h2>

        <div className="grid-cards-2">
          {state.teamMembers.map((m) => {
            const isOwnerRow = m.role === 'admin';
            return (
              <div key={m.id} className="card-nested row-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span className="avatar" style={{ backgroundColor: m.avatarColor }}>
                    {m.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <p
                      style={{
                        fontSize: 14,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {m.name}
                    </p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {isOwnerRow
                        ? 'Owner'
                        : m.role === 'cashier'
                        ? 'Cashier'
                        : 'Viewer'}
                    </p>
                  </div>
                </div>

                {isOwnerRow ? (
                  <span className="badge badge-green">
                    <ShieldCheck size={12} /> Owner
                  </span>
                ) : !isAdminView ? (
                  <span
                    className={`badge ${
                      m.role === 'cashier' ? 'badge-sky' : 'badge-neutral'
                    }`}
                  >
                    {m.role === 'cashier' ? 'Cashier' : 'Viewer'}
                  </span>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <select
                      className="select"
                      style={{ minHeight: 36, padding: '4px 8px', width: 'auto', fontSize: 13 }}
                      value={m.role === 'cashier' ? 'cashier' : 'viewer'}
                      onChange={(e) =>
                        onChangeMemberRole(m.id, e.target.value as FriendInviteRole)
                      }
                    >
                      <option value="viewer">Viewer</option>
                      <option value="cashier">Cashier</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minHeight: 36, padding: '0 8px', color: 'var(--accent-coral)' }}
                      onClick={() => onRemoveMember(m.id)}
                      aria-label={`Remove ${m.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {isAdminView && (
          <form
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!friendName.trim()) return;
              onAddTeamMember(
                friendName.trim(),
                `@${friendName.trim().toLowerCase().replace(/\s+/g, '_')}`,
                friendRole
              );
              setFriendName('');
            }}
          >
            <input
              className="input"
              style={{ flex: 1, minWidth: 150 }}
              placeholder="Add friend name..."
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              required
            />
            <select
              className="select"
              style={{ width: 'auto' }}
              value={friendRole}
              onChange={(e) => setFriendRole(e.target.value as FriendInviteRole)}
            >
              <option value="viewer">Viewer</option>
              <option value="cashier">Cashier</option>
            </select>
            <button type="submit" className="btn btn-primary">
              <UserPlus size={16} /> Add
            </button>
          </form>
        )}
      </section>

      {/* Minimal Team Settings & Owner PIN Lock (Owner Only) */}
      {isAdminView && isOwnerDevice && (
        <section className="card stack-md anim-card stagger-3">
          <div className="row-between">
            <h2 style={{ fontSize: 16, fontWeight: 800 }}>Team Settings</h2>
            {state.ownerPin && (
              <span className={`badge ${pinUnlocked ? 'badge-green' : 'badge-amber'}`}>
                {pinUnlocked ? <Unlock size={12} /> : <Lock size={12} />}
                {pinUnlocked ? 'PIN Unlocked' : 'PIN Locked'}
              </span>
            )}
          </div>

          {state.ownerPin && !pinUnlocked ? (
            <button
              type="button"
              className="btn btn-amber"
              style={{ width: '100%' }}
              onClick={onRequestUnlockPin}
            >
              <Lock size={16} /> Unlock Owner Settings
            </button>
          ) : (
            <>
              <form
                className="grid-cards-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateTeamMeta(
                    teamNameInput.trim() || state.teamName,
                    Math.max(0, Number(feeInput) || 100)
                  );
                }}
              >
                <div className="field-group">
                  <label className="field-label">Team Name</label>
                  <input
                    className="input"
                    value={teamNameInput}
                    onChange={(e) => setTeamNameInput(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Match Fee ({state.currency})</label>
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    value={feeInput}
                    onChange={(e) => setFeeInput(e.target.value)}
                  />
                </div>
                <div className="field-group" style={{ justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-sky">
                    Save
                  </button>
                </div>
              </form>

              {/* 4-Digit Owner PIN Setup / Manage */}
              <div
                className="card-nested stack-sm"
                style={{ borderTop: '1px solid var(--border-card)' }}
              >
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <p style={{ fontSize: 13, fontWeight: 800 }}>
                    <Lock size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                    Owner 4-Digit PIN
                  </p>
                  {state.ownerPin && (
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={onLockPinNow}
                      >
                        <Lock size={13} /> Lock Now
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--accent-coral)' }}
                        onClick={() => onSetOwnerPin(undefined)}
                      >
                        Remove PIN
                      </button>
                    </div>
                  )}
                </div>

                {!state.ownerPin && (
                  <form
                    style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newPinInput.length !== 4) return;
                      onSetOwnerPin(newPinInput);
                      setNewPinInput('');
                    }}
                  >
                    <input
                      className="input tabular-nums"
                      style={{ flex: 1, minWidth: 140 }}
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="Set 4-digit PIN..."
                      value={newPinInput}
                      onChange={(e) =>
                        setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                    />
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      style={{ minHeight: 48, opacity: newPinInput.length === 4 ? 1 : 0.55 }}
                      disabled={newPinInput.length !== 4}
                    >
                      Set PIN
                    </button>
                  </form>
                )}
              </div>

              <div
                className="row-wrap"
                style={{ paddingTop: 4 }}
              >
                <button type="button" className="btn btn-coral btn-sm" onClick={onStartFresh}>
                  <RotateCcw size={15} /> Reset Data
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
