import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Copy,
  Crown,
  Edit3,
  Eye,
  Lock,
  MessageCircle,
  MessageSquare,
  PlusCircle,
  RotateCcw,
  Send,
  Settings,
  Shield,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  FriendInviteRole,
  TeamChatMessage,
  TeamMember,
  TeamState,
} from '../types/ledger';
import { copyToClipboardSafe, openWhatsAppContactPicker } from '../utils/sync';

function formatChatTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

interface TeamTabProps {
  state: TeamState;
  currentDeviceId: string;
  pinUnlocked: boolean;
  onRequestUnlockPin: () => void;
  onLockPinNow: () => void;
  onSetOwnerPin: (pin: string | undefined) => void;
  onToggleJoinLocked: (locked: boolean) => void;
  onToggleAutoSquad: (enabled: boolean) => void;
  onApproveMember: (memberId: string, grantRole: FriendInviteRole) => void;
  onApproveAllPending: () => void;
  onRejectMember: (memberId: string) => void;
  onChangeMemberRole: (memberId: string, role: FriendInviteRole) => void;
  onRemoveMember: (memberId: string) => void;
  onAddMemberToSquad: (member: TeamMember) => void;
  onSendChatMessage: (text: string) => void;
  onDeleteChatMessage: (messageId: string) => void;
  onUpdateTeamMeta: (teamName: string, defaultMatchFee: number) => void;
  onOpenSwitchTeamModal: () => void;
  onStartFresh: () => void;
  onNotify: (msg: string) => void;
}

export const TeamTab: React.FC<TeamTabProps> = ({
  state,
  currentDeviceId,
  pinUnlocked,
  onRequestUnlockPin,
  onLockPinNow,
  onSetOwnerPin,
  onToggleJoinLocked,
  onToggleAutoSquad,
  onApproveMember,
  onApproveAllPending,
  onRejectMember,
  onChangeMemberRole,
  onRemoveMember,
  onAddMemberToSquad,
  onSendChatMessage,
  onDeleteChatMessage,
  onUpdateTeamMeta,
  onOpenSwitchTeamModal,
  onStartFresh,
  onNotify,
}) => {
  const [subView, setSubView] = useState<'manage' | 'chat'>('manage');
  const [chatDraft, setChatDraft] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastSendStampRef = useRef<number>(0);

  const [copiedCode, setCopiedCode] = useState(false);
  const [memberFilter, setMemberFilter] = useState<'all' | 'cashier' | 'viewer'>('all');
  const [showSettings, setShowSettings] = useState(false);
  const [teamNameInput, setTeamNameInput] = useState(state.teamName);
  const [feeInput, setFeeInput] = useState(String(state.defaultMatchFee));
  const [newPinInput, setNewPinInput] = useState('');

  const isAdmin = state.activeUserRole === 'admin';
  const chatMessages: TeamChatMessage[] = state.chatMessages ?? [];

  useEffect(() => {
    if (subView !== 'chat') return;
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [subView, chatMessages.length]);

  const pendingMembers = state.teamMembers.filter((m) => m.status === 'pending');
  const approvedMembers = state.teamMembers.filter(
    (m) => m.status === 'approved' || m.status === 'joined'
  );

  const visibleMembers = approvedMembers.filter((m) => {
    if (memberFilter === 'all') return true;
    if (memberFilter === 'cashier') return m.role === 'cashier' || m.role === 'admin';
    return m.role === 'viewer';
  });

  const handleCopyTeamCode = async () => {
    const ok = await copyToClipboardSafe(state.teamCode);
    if (ok) {
      setCopiedCode(true);
      onNotify(`Team Code ${state.teamCode} copied!`);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      onNotify('Could not copy code');
    }
  };

  const handleOpenWhatsApp = () => {
    openWhatsAppContactPicker(state.teamName, state.teamCode);
  };

  const isMemberInSquad = (m: TeamMember): boolean => {
    if (m.linkedPlayerId && state.players.some((p) => p.id === m.linkedPlayerId)) {
      return true;
    }
    const lower = m.name.trim().toLowerCase();
    return state.players.some((p) => p.name.trim().toLowerCase() === lower);
  };

  return (
    <div className="stack-lg">
      {/* Sub-Section Switcher inside Team Tab: Team Hub vs Real-Time Team Chat */}
      <div
        className="card-nested"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          padding: 6,
        }}
      >
        <button
          type="button"
          className={`chip ${subView === 'manage' ? 'active' : ''}`}
          style={{ justifyContent: 'center', minHeight: 40, fontWeight: 800 }}
          onClick={() => setSubView('manage')}
        >
          <Shield size={15} /> Team
          {isAdmin && pendingMembers.length > 0 && (
            <span
              className="tabular-nums"
              style={{
                marginLeft: 4,
                padding: '1px 6px',
                borderRadius: 999,
                fontSize: 11,
                backgroundColor: '#f43f5e',
                color: '#ffffff',
              }}
            >
              {pendingMembers.length}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`chip ${subView === 'chat' ? 'active' : ''}`}
          style={{ justifyContent: 'center', minHeight: 40, fontWeight: 800 }}
          onClick={() => setSubView('chat')}
        >
          <MessageSquare size={15} /> Team Chat
          {chatMessages.length > 0 && (
            <span
              className="tabular-nums"
              style={{
                marginLeft: 4,
                fontSize: 11.5,
                opacity: 0.85,
              }}
            >
              ({chatMessages.length})
            </span>
          )}
        </button>
      </div>

      {/* DEDICATED REAL-TIME TEAM GROUP CHAT VIEW */}
      {subView === 'chat' ? (
        <section className="card stack-md anim-card">
          <div className="row-between">
            <div>
              <h2 className="section-title">
                <MessageSquare size={17} style={{ color: 'var(--accent-green)' }} />
                {state.teamName} Chat
              </h2>
              <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                Real-time group chat ({approvedMembers.length} teammates)
              </p>
            </div>
            <span className="badge badge-green">● Live</span>
          </div>

          <div
            className="card-nested stack-sm"
            style={{
              minHeight: 290,
              maxHeight: '52vh',
              overflowY: 'auto',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {chatMessages.length === 0 ? (
              <div
                style={{
                  margin: 'auto 0',
                  textAlign: 'center',
                  padding: '28px 12px',
                }}
              >
                <p style={{ fontSize: 14, fontWeight: 800 }}>No messages yet</p>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                  Sunday match timing, pitch update, ya payment info yahan likhein.
                </p>
              </div>
            ) : (
              chatMessages.map((msg) => {
                const isMine = msg.senderDeviceId === currentDeviceId;
                const canDelete = isMine || isAdmin;

                return (
                  <div
                    key={msg.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isMine ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-end',
                        gap: 8,
                        maxWidth: '86%',
                        flexDirection: isMine ? 'row-reverse' : 'row',
                      }}
                    >
                      {!isMine && (
                        <span
                          className="avatar"
                          style={{
                            width: 28,
                            height: 28,
                            fontSize: 11,
                            backgroundColor: msg.avatarColor || '#C2F542',
                            flexShrink: 0,
                          }}
                        >
                          {msg.senderName.slice(0, 2).toUpperCase()}
                        </span>
                      )}

                      <div
                        style={{
                          padding: '9px 12px',
                          borderRadius: isMine
                            ? '16px 16px 4px 16px'
                            : '16px 16px 16px 4px',
                          backgroundColor: isMine
                            ? 'var(--accent-green-bg)'
                            : 'var(--bg-surface)',
                          border: isMine
                            ? '1px solid var(--accent-green-border)'
                            : '1px solid var(--border-card)',
                          minWidth: 0,
                        }}
                      >
                        {!isMine && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              marginBottom: 3,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 11.5,
                                fontWeight: 800,
                                color: 'var(--accent-green)',
                              }}
                            >
                              {msg.senderName}
                            </span>
                            {msg.senderRole === 'admin' && (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  color: 'var(--text-muted)',
                                }}
                              >
                                · Admin
                              </span>
                            )}
                          </div>
                        )}

                        <p
                          style={{
                            fontSize: 13.5,
                            lineHeight: 1.42,
                            color: 'var(--text-primary)',
                            wordBreak: 'break-word',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {msg.text}
                        </p>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: 8,
                            marginTop: 4,
                          }}
                        >
                          <span
                            className="tabular-nums"
                            style={{
                              fontSize: 10.5,
                              color: 'var(--text-muted)',
                            }}
                          >
                            {formatChatTime(msg.createdAt)}
                          </span>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteChatMessage(msg.id)}
                              aria-label="Delete message"
                              title="Delete message"
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                                color: 'var(--text-muted)',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            style={{ display: 'flex', gap: 8, alignItems: 'center' }}
            onSubmit={(e) => {
              e.preventDefault();
              const clean = chatDraft.trim();
              if (!clean) return;
              const now = Date.now();
              if (now - lastSendStampRef.current < 180) return;
              lastSendStampRef.current = now;
              setChatDraft('');
              onSendChatMessage(clean);
            }}
          >
            <input
              className="input"
              style={{ flex: 1 }}
              placeholder="Message your team..."
              maxLength={500}
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              style={{ padding: '0 16px', flexShrink: 0 }}
              disabled={!chatDraft.trim()}
              aria-label="Send message"
            >
              <Send size={17} />
            </button>
          </form>
        </section>
      ) : (
        <>
      {/* 1. Team Code & Direct WhatsApp Share Card */}
      <section className="card stack-md anim-card stagger-1">
        <div className="row-between">
          <div style={{ minWidth: 0 }}>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={20} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
              <span
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {state.teamName}
              </span>
            </h1>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Logged in as <strong>{state.activeUserName || 'Member'}</strong>
            </p>
          </div>

          <span
            className={`badge ${
              isAdmin
                ? 'badge-green'
                : state.activeUserRole === 'cashier'
                ? 'badge-sky'
                : 'badge-neutral'
            }`}
          >
            {isAdmin ? (
              <>
                <Crown size={12} /> Admin
              </>
            ) : state.activeUserRole === 'cashier' ? (
              <>
                <Edit3 size={12} /> Free Hand
              </>
            ) : (
              <>
                <Eye size={12} /> View Only
              </>
            )}
          </span>
        </div>

        {/* Big Crisp Supabase-Generated Team Code Box */}
        <div
          className="card-nested row-between"
          style={{
            padding: '14px 16px',
            border: '1px dashed var(--border-strong)',
          }}
        >
          <div>
            <p
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--text-secondary)',
              }}
            >
              Team Code
            </p>
            <p
              className="tabular-nums"
              style={{
                fontSize: 'clamp(17px, 4.8vw, 22px)',
                fontWeight: 800,
                letterSpacing: '0.05em',
                whiteSpace: 'nowrap',
                color: 'var(--accent-green)',
              }}
            >
              {state.teamCode}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              className={`chip ${state.joinLocked ? '' : 'active'}`}
              onClick={() => onToggleJoinLocked(!state.joinLocked)}
              title="Allow or pause new join requests"
            >
              {state.joinLocked ? <Lock size={13} /> : <Unlock size={13} />}
              {state.joinLocked ? 'Requests Locked' : 'Requests Open'}
            </button>
          )}
        </div>

        {/* Copy Code + Direct WhatsApp Contact Picker Buttons */}
        <div className="grid-cards-2">
          <button
            type="button"
            className="btn btn-ghost"
            style={{ width: '100%' }}
            onClick={() => void handleCopyTeamCode()}
          >
            {copiedCode ? <Check size={17} /> : <Copy size={17} />}
            {copiedCode ? 'Code Copied!' : 'Copy Code'}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={handleOpenWhatsApp}
          >
            <MessageCircle size={17} />
            WhatsApp Send
          </button>
        </div>
      </section>

      {/* 2. Admin Only: Pending Join Requests Queue */}
      {isAdmin && (
        <section
          className="card stack-md anim-card stagger-2"
          style={
            pendingMembers.length > 0
              ? { border: '1.5px solid var(--accent-amber)' }
              : undefined
          }
        >
          <div className="row-between">
            <h2 className="section-title">
              <Bell
                size={17}
                style={{
                  color:
                    pendingMembers.length > 0
                      ? 'var(--accent-amber)'
                      : 'var(--text-secondary)',
                }}
              />
              Join Requests ({pendingMembers.length})
            </h2>

            {pendingMembers.length > 1 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onApproveAllPending}
              >
                <CheckCheck size={15} /> Approve All (View)
              </button>
            )}
          </div>

          {pendingMembers.length === 0 ? (
            <div className="card-nested" style={{ textAlign: 'center', padding: '14px 12px' }}>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Koi pending join request nahi hai. Jab koi Team Code aur Name enter karega to yahan show hoga.
              </p>
            </div>
          ) : (
            <div className="stack-sm">
              {pendingMembers.map((req) => (
                <div key={req.id} className="card-nested stack-sm">
                  <div className="row-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span className="avatar" style={{ backgroundColor: req.avatarColor }}>
                        {req.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <p
                          style={{
                            fontSize: 15,
                            fontWeight: 800,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {req.name}
                        </p>
                        <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          Wants to join as Player · {req.joinedAt}
                        </p>
                      </div>
                    </div>
                    <span className="badge badge-amber">Pending</span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1, minWidth: 115 }}
                      onClick={() => onApproveMember(req.id, 'viewer')}
                    >
                      <Eye size={14} /> Approve (View)
                    </button>

                    <button
                      type="button"
                      className="btn btn-sky btn-sm"
                      style={{ flex: 1, minWidth: 125 }}
                      onClick={() => onApproveMember(req.id, 'cashier')}
                    >
                      <Edit3 size={14} /> Free Hand
                    </button>

                    <button
                      type="button"
                      className="btn btn-coral btn-sm"
                      onClick={() => onRejectMember(req.id)}
                      aria-label={`Reject ${req.name}`}
                    >
                      <X size={15} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Approved Teammates & Live Permissions Manager */}
      <section className="card stack-md anim-card stagger-3">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2 className="section-title">
            <Users size={17} /> Teammates ({approvedMembers.length})
          </h2>

          {approvedMembers.length > 2 && (
            <div className="row-wrap">
              <button
                type="button"
                className={`chip ${memberFilter === 'all' ? 'active' : ''}`}
                onClick={() => setMemberFilter('all')}
              >
                All
              </button>
              <button
                type="button"
                className={`chip ${memberFilter === 'cashier' ? 'active' : ''}`}
                onClick={() => setMemberFilter('cashier')}
              >
                Free Hand
              </button>
              <button
                type="button"
                className={`chip ${memberFilter === 'viewer' ? 'active' : ''}`}
                onClick={() => setMemberFilter('viewer')}
              >
                View Only
              </button>
            </div>
          )}
        </div>

        <div className="stack-sm">
          {visibleMembers.map((m) => {
            const isAdminRow = m.role === 'admin';
            const isSelf = Boolean(m.deviceId && m.deviceId === currentDeviceId);
            const inSquad = isMemberInSquad(m);

            return (
              <div key={m.id} className="card-nested stack-xs">
                <div className="row-between">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span className="avatar" style={{ backgroundColor: m.avatarColor }}>
                      {m.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <p
                        style={{
                          fontSize: 14.5,
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {m.name} {isSelf ? '(You)' : ''}
                      </p>
                      <div className="row-wrap" style={{ gap: 6, marginTop: 2 }}>
                        <span
                          style={{
                            fontSize: 11.5,
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {isAdminRow
                            ? 'Admin'
                            : m.role === 'cashier'
                            ? 'Free Hand (Can Update)'
                            : 'View Only'}
                        </span>
                        {inSquad && (
                          <span className="badge badge-neutral" style={{ fontSize: 10.5, padding: '2px 7px' }}>
                            <UserCheck size={11} /> Player
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isAdminRow ? (
                    <span className="badge badge-green">
                      <Crown size={12} /> Admin
                    </span>
                  ) : !isAdmin ? (
                    <span
                      className={`badge ${
                        m.role === 'cashier' ? 'badge-sky' : 'badge-neutral'
                      }`}
                    >
                      {m.role === 'cashier' ? 'Free Hand' : 'View Only'}
                    </span>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {!inSquad && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ minHeight: 34, padding: '0 8px' }}
                          title="Add to Squad Players"
                          onClick={() => onAddMemberToSquad(m)}
                        >
                          + Squad
                        </button>
                      )}
                      <button
                        type="button"
                        className={`chip ${m.role === 'cashier' ? 'active' : ''}`}
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                        onClick={() =>
                          onChangeMemberRole(
                            m.id,
                            m.role === 'cashier' ? 'viewer' : 'cashier'
                          )
                        }
                        title="Toggle Free Hand vs View Only"
                      >
                        {m.role === 'cashier' ? (
                          <>
                            <Edit3 size={12} /> Free Hand
                          </>
                        ) : (
                          <>
                            <Eye size={12} /> View Only
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{
                          minHeight: 34,
                          padding: '0 8px',
                          color: 'var(--accent-coral)',
                        }}
                        onClick={() => onRemoveMember(m.id)}
                        aria-label={`Remove ${m.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Switch / Create Another Team & Admin Settings */}
      <section className="card stack-md anim-card stagger-4">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ flex: 1, minWidth: 190 }}
            onClick={onOpenSwitchTeamModal}
          >
            <PlusCircle size={17} /> Switch / Create New Team
          </button>

          {isAdmin && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowSettings((s) => !s)}
            >
              <Settings size={17} />
              {showSettings ? 'Hide Settings' : 'Admin Settings'}
            </button>
          )}
        </div>

        {isAdmin && showSettings && (
          <div
            className="card-nested stack-md"
            style={{ borderTop: '1px solid var(--border-card)', paddingTop: 14 }}
          >
            <div className="row-between">
              <p style={{ fontSize: 14, fontWeight: 800 }}>Admin Team Settings</p>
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
                <Lock size={16} /> Unlock Admin Settings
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
                      className="input tabular-nums"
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

                <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <p style={{ fontSize: 13, fontWeight: 700 }}>
                    Auto-add approved member to Squad
                  </p>
                  <button
                    type="button"
                    className={`chip ${state.autoAddApprovedToSquad !== false ? 'active' : ''}`}
                    onClick={() =>
                      onToggleAutoSquad(state.autoAddApprovedToSquad === false)
                    }
                  >
                    {state.autoAddApprovedToSquad !== false ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* 4-Digit Admin PIN */}
                <div
                  className="stack-sm"
                  style={{ borderTop: '1px solid var(--border-card)', paddingTop: 10 }}
                >
                  <div className="row-between" style={{ flexWrap: 'wrap' }}>
                    <p style={{ fontSize: 13, fontWeight: 800 }}>
                      <Lock size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                      Admin 4-Digit PIN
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
                        style={{ minHeight: 44 }}
                        disabled={newPinInput.length !== 4}
                      >
                        Set PIN
                      </button>
                    </form>
                  )}
                </div>

                <div className="row-wrap" style={{ paddingTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-coral btn-sm"
                    onClick={onStartFresh}
                  >
                    <RotateCcw size={15} /> Reset Team Data
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
};
