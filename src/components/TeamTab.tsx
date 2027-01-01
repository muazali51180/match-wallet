import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import type {
  FriendInviteRole,
  MemberPermissions,
  TeamChatMessage,
  TeamMember,
  TeamState,
} from '../types/ledger';
import type { AuthSessionUser } from '../utils/supabaseClient';
import { normalizeTeamCodeInput } from '../utils/teamCode';
import {
  copyToClipboardSafe,
  isChatMessageFromUser,
  openWhatsAppContactPicker,
  type SessionMode,
} from '../utils/sync';
import { AdminRequestsPage } from './AdminRequestsPage';
import { PitchBrandIcon } from './CricketGraphics';
import { WaveDecor } from './WaveDecor';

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
  sessionMode: SessionMode;
  authUser: AuthSessionUser | null;
  supabaseConfigured: boolean;
  pendingMeta?: {
    teamCode: string;
    teamName: string;
    memberName: string;
  };
  prefilledCode?: string | null;
  currentDeviceId: string;
  pinUnlocked: boolean;
  activeSubView: 'manage' | 'requests' | 'chat';
  onChangeSubView: (view: 'manage' | 'requests' | 'chat') => void;
  unreadChatCount: number;
  unreadDivider?: { messageId: string; count: number } | null;
  onSignIn: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }>;
  onSignUp: (
    email: string,
    password: string,
    fullName?: string,
    phone?: string
  ) => Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }>;
  onVerifyOtp: (
    email: string,
    token: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onResendOtp: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => Promise<void>;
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
  onRefreshPending: () => Promise<void>;
  onRefreshTeamRequests: () => Promise<void>;
  onCancelPendingOrLeaveTeam: () => void;
  onRequestUnlockPin: () => void;
  onLockPinNow: () => void;
  onSetOwnerPin: (pin: string | undefined) => Promise<void> | void;
  onToggleJoinLocked: (locked: boolean) => void;
  onToggleAutoSquad: (enabled: boolean) => void;
  onToggleRequireExpenseApproval: (enabled: boolean) => void;
  onApproveMember: (memberId: string, grantRole: FriendInviteRole) => void;
  onApproveAllPending: () => void;
  onRejectMember: (memberId: string) => void;
  onChangeMemberRole: (memberId: string, role: FriendInviteRole) => void;
  onUpdateMemberPermissions: (memberId: string, perms: MemberPermissions) => void;
  onRemoveMember: (memberId: string) => void;
  onApprovePendingExpense: (reqId: string) => void;
  onRejectPendingExpense: (reqId: string) => void;
  onAddMemberToSquad: (member: TeamMember) => void;
  onSendChatMessage: (text: string) => void;
  onEditChatMessage: (messageId: string, nextText: string) => void;
  onReportChatMessage: (messageId: string) => void;
  onDeleteChatMessage: (messageId: string) => void;
  onUpdateTeamMeta: (teamName: string, defaultMatchFee: number) => void;
  onStartFresh: () => void;
  onNotify: (msg: string) => void;
}

export const TeamTab: React.FC<TeamTabProps> = ({
  state,
  sessionMode,
  authUser,
  supabaseConfigured,
  pendingMeta,
  prefilledCode,
  currentDeviceId,
  pinUnlocked,
  activeSubView,
  onChangeSubView,
  unreadChatCount,
  unreadDivider,
  onSignIn,
  onSignUp,
  onVerifyOtp,
  onResendOtp,
  onSignOut,
  onCreateTeam,
  onJoinTeam,
  onAdminLogin,
  onRefreshPending,
  onRefreshTeamRequests,
  onCancelPendingOrLeaveTeam,
  onRequestUnlockPin,
  onLockPinNow,
  onSetOwnerPin,
  onToggleJoinLocked,
  onToggleAutoSquad,
  onToggleRequireExpenseApproval,
  onApproveMember,
  onApproveAllPending,
  onRejectMember,
  onChangeMemberRole,
  onUpdateMemberPermissions,
  onRemoveMember,
  onApprovePendingExpense,
  onRejectPendingExpense,
  onAddMemberToSquad,
  onSendChatMessage,
  onEditChatMessage,
  onReportChatMessage,
  onDeleteChatMessage,
  onUpdateTeamMeta,
  onStartFresh,
  onNotify,
}) => {
  const [entryChoice, setEntryChoice] = useState<
    'none' | 'create' | 'join' | 'admin-login'
  >(() => (prefilledCode ? 'join' : 'none'));
  const [busy, setBusy] = useState(false);

  // Create Team
  const [newTeamName, setNewTeamName] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newDefaultFee, setNewDefaultFee] = useState('100');
  const [newAdminPin, setNewAdminPin] = useState('');

  // Join Team
  const [joinCode, setJoinCode] = useState(() => prefilledCode || '');
  const [joinPlayerName, setJoinPlayerName] = useState('');

  // Admin Login
  const [loginCode, setLoginCode] = useState('');
  const [loginName, setLoginName] = useState('');
  const [loginPin, setLoginPin] = useState('');

  // Active Team views (controlled by App so notifications & seen state stay synced)
  const subView = activeSubView;
  const setSubView = onChangeSubView;
  const [chatDraft, setChatDraft] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastSendStampRef = useRef<number>(0);

  // Auth Account + 5-Min OTP flow
  const [authView, setAuthView] = useState<'choose' | 'signup' | 'login' | 'otp'>('choose');
  const [otpReturnView, setOtpReturnView] = useState<'signup' | 'login'>('signup');
  const [authFullName, setAuthFullName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [showTermsNote, setShowTermsNote] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(300);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const pwdHasLen = authPassword.length >= 6;
  const pwdHasUpper = /[A-Z]/.test(authPassword);
  const pwdHasLower = /[a-z]/.test(authPassword);
  const pwdHasNum = /\d/.test(authPassword);
  const pwdStrong = pwdHasLen && pwdHasUpper && pwdHasLower && pwdHasNum;

  // Team roster & settings UI
  const [copiedCode, setCopiedCode] = useState(false);
  const [memberFilter, setMemberFilter] = useState<'all' | 'cashier' | 'viewer'>('all');
  const [showSettings, setShowSettings] = useState(false);
  const [teamNameInput, setTeamNameInput] = useState(state.teamName);
  const [feeInput, setFeeInput] = useState(String(state.defaultMatchFee));
  const [newPinInput, setNewPinInput] = useState('');

  const isAdmin = state.activeUserRole === 'admin';
  const hasAdminPin = Boolean(state.hasAdminPin || state.ownerPinHash);
  const chatMessages: TeamChatMessage[] = state.chatMessages ?? [];

  useEffect(() => {
    if (authView !== 'otp' || authUser) return;
    const timer = setInterval(() => {
      setOtpSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [authView, authUser]);

  useEffect(() => {
    if (sessionMode !== 'active' || subView !== 'chat') return;
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [sessionMode, subView, chatMessages.length]);

  const formatCountdown = (totalSec: number): string => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = authFullName.trim();
    const email = authEmail.trim();
    const password = authPassword;
    if (!agreedTerms) {
      setAuthNotice('Aage barhne ke liye Terms & Team Rules check karein.');
      return;
    }
    if (!cleanName || !email || !pwdStrong) {
      setAuthNotice(
        'Password mein 6+ chars, 1 Capital (A-Z), 1 Small (a-z) aur 1 Number (0-9) zaroor daalein — e.g. Match123'
      );
      return;
    }
    setAuthBusy(true);
    setAuthNotice('');
    try {
      const res = await onSignUp(email, password, cleanName, authPhone.trim() || undefined);
      if (!res.ok) {
        setAuthNotice(res.error || 'Account create nahi ho saka.');
        return;
      }
      if (res.needsEmailConfirm) {
        setOtpCode('');
        setOtpSecondsLeft(300);
        setOtpReturnView('signup');
        setAuthView('otp');
        onNotify('5-minute OTP code aapki email par bhej diya gaya!');
      } else {
        setAuthPassword('');
        onNotify('Account created & verified!');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = authEmail.trim();
    const password = authPassword;
    if (!email || password.length < 6) {
      setAuthNotice('Valid email aur kam az kam 6 characters ka password likhein.');
      return;
    }
    setAuthBusy(true);
    setAuthNotice('');
    try {
      const res = await onSignIn(email, password);
      if (res.ok) {
        setAuthPassword('');
        onNotify('Login successful!');
        return;
      }
      if (res.needsEmailConfirm) {
        setOtpCode('');
        setOtpSecondsLeft(300);
        setOtpReturnView('login');
        setAuthView('otp');
        setAuthNotice('Email abhi verify nahi hui — 6-digit OTP code enter karein ya Resend dabayein.');
        return;
      }
      setAuthNotice(res.error || 'Login failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpSecondsLeft <= 0) {
      setAuthNotice('OTP ka 5 minute time khatam ho gaya — Resend OTP dabayein.');
      return;
    }
    const cleanToken = otpCode.replace(/\s+/g, '');
    if (cleanToken.length < 6) {
      setAuthNotice('Email par aaya 6-digit OTP code enter karein.');
      return;
    }
    setAuthBusy(true);
    setAuthNotice('');
    try {
      const res = await onVerifyOtp(authEmail, cleanToken);
      if (res.ok) {
        setAuthPassword('');
        setOtpCode('');
        onNotify('Email OTP verified! Ab Create ya Join Team select karein.');
      } else {
        setAuthNotice(res.error || 'OTP ghalat ya expire ho gaya.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendOtpClick = async () => {
    if (!authEmail.trim()) return;
    setAuthBusy(true);
    setAuthNotice('');
    try {
      const res = await onResendOtp(authEmail);
      if (res.ok) {
        setOtpCode('');
        setOtpSecondsLeft(300);
        onNotify('Naya 5-minute OTP bhej diya gaya!');
      } else {
        setAuthNotice(res.error || 'OTP resend nahi ho saka.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  // ============================================================================
  // STATE A1: UNAUTHENTICATED -> WAVY MOBILE ACCOUNT & 5-MIN EMAIL OTP FLOW
  // ============================================================================
  if (sessionMode === 'unset' && supabaseConfigured && !authUser) {
    return (
      <div className="stack-lg view-enter">
        {authView === 'choose' && (
          <section className="wave-auth-card anim-card">
            <WaveDecor />
            <div className="wave-body stack-lg" style={{ paddingTop: 12, paddingBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <PitchBrandIcon size={44} />
                <div>
                  <span className="badge badge-green">Match Wallet</span>
                  <h1 className="page-title" style={{ fontSize: 22, marginTop: 4 }}>
                    Welcome Player
                  </h1>
                </div>
              </div>

              <div className="stack-sm">
                <button
                  type="button"
                  className="wave-cta-pill"
                  style={{ width: '100%' }}
                  onClick={() => {
                    setAuthNotice('');
                    setAuthView('signup');
                  }}
                >
                  <UserPlus size={17} /> Create account
                </button>

                <button
                  type="button"
                  className="wave-input"
                  style={{
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    fontWeight: 800,
                  }}
                  onClick={() => {
                    setAuthNotice('');
                    setAuthView('login');
                  }}
                >
                  <KeyRound size={16} /> Login
                </button>
              </div>

              <div className="row-wrap" style={{ justifyContent: 'center', gap: 14, paddingTop: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: 'var(--accent-green)' }}>
                  <ShieldCheck size={13} /> Encrypted
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  <Clock size={13} /> 5-Min OTP
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  <Zap size={13} /> Live Sync
                </span>
              </div>
            </div>
          </section>
        )}

        {authView === 'signup' && (
          <form className="wave-auth-card anim-card" onSubmit={(e) => void handleSignupSubmit(e)}>
            <WaveDecor />
            <div className="wave-body stack-md">
              <div className="row-between" style={{ paddingBottom: 4 }}>
                <h2 className="page-title" style={{ fontSize: 23 }}>Create Account</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0 10px', minHeight: 32 }}
                  onClick={() => {
                    setAuthNotice('');
                    setAuthView('choose');
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
              </div>

              <div className="stack-sm" style={{ gap: 11 }}>
                <input
                  className="wave-input"
                  placeholder="Full name"
                  aria-label="Full name"
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  required
                />

                <input
                  className="wave-input"
                  type="email"
                  placeholder="E-mail"
                  aria-label="E-mail"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                />

                <input
                  className="wave-input tabular-nums"
                  type="tel"
                  placeholder="Phone number (optional)"
                  aria-label="Phone number"
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                />

                <div className="wave-field-bar">
                  <input
                    className="wave-input"
                    style={{ paddingRight: 42 }}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password (e.g. Match123)"
                    aria-label="Password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="input-icon-right"
                    style={{ color: 'var(--text-secondary)' }}
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <div className="pwd-rules-row" aria-label="Password requirements">
                  <span className={`pwd-rule-pill ${pwdHasLen ? 'ok' : ''}`}>
                    {pwdHasLen && <Check size={11} />} 6+ chars
                  </span>
                  <span className={`pwd-rule-pill ${pwdHasUpper ? 'ok' : ''}`}>
                    {pwdHasUpper && <Check size={11} />} A-Z
                  </span>
                  <span className={`pwd-rule-pill ${pwdHasLower ? 'ok' : ''}`}>
                    {pwdHasLower && <Check size={11} />} a-z
                  </span>
                  <span className={`pwd-rule-pill ${pwdHasNum ? 'ok' : ''}`}>
                    {pwdHasNum && <Check size={11} />} 0-9
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 2 }}>
                <button
                  type="button"
                  aria-label="Toggle agree with terms"
                  onClick={() => setAgreedTerms((v) => !v)}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    border: agreedTerms ? 'none' : '2px solid var(--accent-amber)',
                    backgroundColor: agreedTerms ? 'var(--fill-amber)' : 'transparent',
                    color: '#1f1402',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  {agreedTerms && <Check size={13} strokeWidth={3} />}
                </button>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Agree with{' '}
                  <button
                    type="button"
                    onClick={() => setShowTermsNote((s) => !s)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--accent-amber)',
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Terms &amp; Team Rules
                  </button>
                </p>
              </div>

              {showTermsNote && (
                <p style={{ fontSize: 11.5, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Match khata aur chat sirf verified teammates ke liye hai — 5-minute OTP se account confirm hoga.
                </p>
              )}

              {authNotice && (
                <div className="auth-notice-box">{authNotice}</div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingTop: 4 }}>
                <button
                  type="submit"
                  className="wave-cta-pill"
                  disabled={authBusy || !agreedTerms || !authFullName.trim() || !authEmail.trim() || !authPassword}
                >
                  {authBusy ? 'Sending OTP...' : 'Create account'}
                </button>

                <div className="row-wrap" style={{ gap: 14, justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthNotice('');
                      setAuthView('login');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Already have an account? <span style={{ color: 'var(--accent-green)' }}>Login</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthNotice('');
                      setOtpSecondsLeft(300);
                      setOtpReturnView('signup');
                      setAuthView('otp');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-amber)',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Enter OTP Code
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {authView === 'otp' &&
          typeof document !== 'undefined' &&
          createPortal(
            <div className="otp-full-page view-enter">
            <div className="otp-full-page-inner stack-md">
              <div className="row-between">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0 12px', minHeight: 36 }}
                  onClick={() => {
                    setAuthNotice('');
                    setAuthView(otpReturnView);
                  }}
                >
                  <ArrowLeft size={15} /> Back
                </button>
                <span className={`badge ${otpSecondsLeft > 0 ? 'badge-green' : 'badge-coral'} tabular-nums`}>
                  <Clock size={12} /> {otpSecondsLeft > 0 ? formatCountdown(otpSecondsLeft) : 'Expired'}
                </span>
              </div>

              <form className="wave-auth-card anim-card" onSubmit={(e) => void handleVerifyOtpSubmit(e)}>
                <WaveDecor />
                <div className="wave-body stack-md" style={{ paddingTop: 10 }}>
                  <div style={{ textAlign: 'center' }} className="stack-xs">
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 16,
                        margin: '0 auto 6px',
                        backgroundColor: 'rgba(194, 245, 66, 0.16)',
                        color: 'var(--accent-green)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Mail size={22} />
                    </div>
                    <h2 className="page-title" style={{ justifyContent: 'center', fontSize: 23 }}>
                      Verify Email OTP
                    </h2>
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      5-minute 6-digit OTP code aapki email par check karein:
                    </p>
                  </div>

                  <input
                    className="wave-input"
                    type="email"
                    placeholder="E-mail address"
                    aria-label="OTP E-mail"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    required
                  />

                  <div className="otp-boxes-row" aria-label="6-digit OTP input">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        className="otp-digit-box tabular-nums"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        aria-label={`OTP digit ${idx + 1}`}
                        value={otpCode[idx] === ' ' ? '' : otpCode[idx] || ''}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          if (!digits) {
                            const chars = otpCode.padEnd(6, ' ').split('');
                            chars[idx] = ' ';
                            setOtpCode(chars.join('').replace(/\s+$/, ''));
                            return;
                          }
                          if (digits.length > 1) {
                            const combined = digits.slice(0, 6);
                            setOtpCode(combined);
                            const focusIdx = Math.min(5, combined.length - 1);
                            otpInputRefs.current[focusIdx]?.focus();
                            return;
                          }
                          const chars = otpCode.padEnd(6, ' ').split('');
                          chars[idx] = digits[0];
                          setOtpCode(chars.join('').replace(/\s+$/, ''));
                          if (idx < 5) {
                            otpInputRefs.current[idx + 1]?.focus();
                          }
                        }}
                        onKeyDown={(e) => {
                          if (
                            e.key === 'Backspace' &&
                            (!otpCode[idx] || otpCode[idx] === ' ') &&
                            idx > 0
                          ) {
                            otpInputRefs.current[idx - 1]?.focus();
                          }
                        }}
                        autoFocus={idx === 0}
                      />
                    ))}
                  </div>

                  <p style={{ fontSize: 11.5, textAlign: 'center', color: 'var(--text-muted)' }}>
                    Email na mile to Spam / Promotions folder bhi check karein.
                  </p>

                  {authNotice && (
                    <div className="auth-notice-box">{authNotice}</div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <button
                      type="submit"
                      className="wave-cta-pill"
                      style={{ width: '100%' }}
                      disabled={authBusy || otpSecondsLeft <= 0 || otpCode.replace(/\s+/g, '').length < 6}
                    >
                      {authBusy ? 'Verifying...' : 'Verify OTP & Continue'}
                    </button>

                    <div className="row-wrap" style={{ gap: 14, justifyContent: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={authBusy}
                        onClick={() => void handleResendOtpClick()}
                      >
                        <RefreshCw size={13} /> Resend OTP
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setAuthNotice('');
                          setAuthView('login');
                        }}
                      >
                        Login Instead
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          </div>,
            document.body
          )}

        {authView === 'login' && (
          <form className="wave-auth-card anim-card" onSubmit={(e) => void handleLoginSubmit(e)}>
            <WaveDecor />
            <div className="wave-body stack-md">
              <div className="row-between" style={{ paddingBottom: 4 }}>
                <h2 className="page-title" style={{ fontSize: 23 }}>Login</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0 10px', minHeight: 32 }}
                  onClick={() => {
                    setAuthNotice('');
                    setAuthView('choose');
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
              </div>

              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Apne verified E-mail aur Password se team options open karein.
              </p>

              <div className="stack-sm" style={{ gap: 11 }}>
                <input
                  className="wave-input"
                  type="email"
                  placeholder="E-mail"
                  aria-label="E-mail"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                />

                <div className="wave-field-bar">
                  <input
                    className="wave-input"
                    style={{ paddingRight: 42 }}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password"
                    aria-label="Password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="input-icon-right"
                    style={{ color: 'var(--text-secondary)' }}
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {authNotice && (
                <div className="auth-notice-box">{authNotice}</div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingTop: 6 }}>
                <button
                  type="submit"
                  className="wave-cta-pill"
                  disabled={authBusy || !authEmail.trim() || authPassword.length < 6}
                >
                  {authBusy ? 'Logging In...' : 'Login'}
                </button>

                <div className="row-wrap" style={{ gap: 14, justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthNotice('');
                      setAuthView('signup');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    New player? <span style={{ color: 'var(--accent-green)' }}>Create account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthNotice('');
                      setOtpSecondsLeft(300);
                      setOtpReturnView('login');
                      setAuthView('otp');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-amber)',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Enter OTP Code
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    );
  }

  // ============================================================================
  // STATE A2: AUTHENTICATED -> NEXT PAGE WITH 2 MODERN OPTIONS (CREATE / JOIN)
  // ============================================================================
  if (sessionMode === 'unset') {
    return (
      <div className="stack-lg view-enter">
        {entryChoice === 'none' && (
          <>
            {authUser && (
              <div className="card-compact row-between anim-card" style={{ padding: '10px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      backgroundColor: 'var(--fill-green)',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {authUser.name || 'Verified Player'}
                    </p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {authUser.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ minHeight: 32, padding: '0 10px' }}
                  onClick={() => void onSignOut()}
                >
                  <LogOut size={13} /> Sign Out
                </button>
              </div>
            )}

            <section className="hero-vault-card stack-xs anim-card stagger-1">
              <WaveDecor variant="hero" />
              <span className="badge badge-green" style={{ width: 'fit-content' }}>
                Step 2 of 2
              </span>
              <h1 className="page-title" style={{ fontSize: 22, marginTop: 4 }}>
                Team Setup
              </h1>
            </section>

            {/* Sleek 2-Option List Surface */}
            <section className="list-surface anim-card stagger-2">
              <button
                type="button"
                className="list-row card-interactive"
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: '16px',
                }}
                onClick={() => {
                  if (!newAdminName.trim() && authUser?.name) {
                    setNewAdminName(authUser.name);
                  }
                  setEntryChoice('create');
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                  <span
                    className="icon-squircle"
                    style={{
                      backgroundColor: 'var(--accent-green-bg)',
                      color: 'var(--accent-green)',
                      border: '1px solid var(--accent-green-border)',
                    }}
                  >
                    <Crown size={20} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <p style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                        Create Your Team
                      </p>
                      <span className="badge badge-green" style={{ fontSize: 10, padding: '2px 7px' }}>
                        Admin
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Nayi Team + Invite Code
                    </p>
                  </div>
                </div>
                <ChevronRight size={19} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              </button>

              <button
                type="button"
                className="list-row card-interactive"
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  borderTop: '1px solid var(--border-subtle)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: '16px',
                }}
                onClick={() => {
                  if (!joinPlayerName.trim() && authUser?.name) {
                    setJoinPlayerName(authUser.name);
                  }
                  setEntryChoice('join');
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                  <span
                    className="icon-squircle"
                    style={{
                      backgroundColor: 'var(--accent-sky-bg)',
                      color: 'var(--accent-sky)',
                      border: '1px solid var(--accent-sky-border)',
                    }}
                  >
                    <UserPlus size={20} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <p style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                        Join Team
                      </p>
                      <span className="badge badge-sky" style={{ fontSize: 10, padding: '2px 7px' }}>
                        Player
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      Team Code + Your Name
                    </p>
                  </div>
                </div>
                <ChevronRight size={19} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              </button>
            </section>

            <div style={{ textAlign: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  if (!loginName.trim() && authUser?.name) {
                    setLoginName(authUser.name);
                  }
                  setEntryChoice('admin-login');
                }}
              >
                <KeyRound size={14} /> Already Admin? Login with Code + PIN
              </button>
            </div>
          </>
        )}

        {/* OPTION 1: CREATE YOUR TEAM */}
        {entryChoice === 'create' && (
          <form
            className="wave-auth-card anim-card"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newTeamName.trim() || !newAdminName.trim()) return;
              setBusy(true);
              try {
                await onCreateTeam({
                  teamName: newTeamName.trim(),
                  adminName: newAdminName.trim(),
                  defaultMatchFee: Math.max(0, Number(newDefaultFee) || 100),
                  adminPin: newAdminPin.trim(),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            <WaveDecor />
            <div className="wave-body stack-md">
              <div className="row-between">
                <h2 className="page-title" style={{ fontSize: 22 }}>Create Your Team</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0 10px', minHeight: 32 }}
                  onClick={() => setEntryChoice('none')}
                >
                  <ArrowLeft size={14} /> Back
                </button>
              </div>

              <div className="stack-sm" style={{ gap: 11 }}>
                <input
                  className="wave-input"
                  placeholder="Team Name (e.g. Bagiwal Cricket Team)"
                  aria-label="Team Name"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  required
                />

                <input
                  className="wave-input"
                  placeholder="Your Name (Admin)"
                  aria-label="Your Name (Admin)"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  required
                />

                <div className="grid-cards-2" style={{ gap: 10 }}>
                  <input
                    className="wave-input tabular-nums"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    placeholder="Match Fee (Rs.)"
                    aria-label="Match Fee"
                    value={newDefaultFee}
                    onChange={(e) => setNewDefaultFee(e.target.value)}
                  />

                  <input
                    className="wave-input tabular-nums"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="4-Digit PIN (optional)"
                    aria-label="4-Digit Admin PIN"
                    value={newAdminPin}
                    onChange={(e) =>
                      setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
                <button
                  type="submit"
                  className="wave-cta-pill"
                  style={{ width: '100%' }}
                  disabled={busy || !newTeamName.trim() || !newAdminName.trim()}
                >
                  {busy ? 'Creating Team...' : 'Create Team & Generate Code'}
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          </form>
        )}

        {/* OPTION 2: JOIN TEAM */}
        {entryChoice === 'join' && (
          <form
            className="wave-auth-card anim-card"
            onSubmit={async (e) => {
              e.preventDefault();
              const normalizedCode = normalizeTeamCodeInput(joinCode);
              if (!normalizedCode || !joinPlayerName.trim()) return;
              setBusy(true);
              try {
                await onJoinTeam({
                  teamCode: normalizedCode,
                  memberName: joinPlayerName.trim(),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            <WaveDecor />
            <div className="wave-body stack-md">
              <div className="row-between">
                <h2 className="page-title" style={{ fontSize: 22 }}>Join Team</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0 10px', minHeight: 32 }}
                  onClick={() => setEntryChoice('none')}
                >
                  <ArrowLeft size={14} /> Back
                </button>
              </div>

              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Admin se mila hua Team Code aur apna Name enter karein.
              </p>

              <div className="stack-sm" style={{ gap: 11 }}>
                <input
                  className="wave-input tabular-nums font-display"
                  style={{
                    textTransform: 'uppercase',
                    fontWeight: 800,
                    letterSpacing: '0.14em',
                    fontSize: 18,
                  }}
                  placeholder="MW-XXXX"
                  aria-label="Team Code"
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeTeamCodeInput(e.target.value))}
                  required
                />

                <input
                  className="wave-input"
                  placeholder="Your Name (e.g. Bilal)"
                  aria-label="Your Name"
                  value={joinPlayerName}
                  onChange={(e) => setJoinPlayerName(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
                <button
                  type="submit"
                  className="wave-cta-pill"
                  style={{ width: '100%' }}
                  disabled={busy || !joinCode.trim() || !joinPlayerName.trim()}
                >
                  {busy ? 'Sending Request...' : 'Send Join Request'}
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          </form>
        )}

        {/* EXISTING ADMIN RE-LOGIN */}
        {entryChoice === 'admin-login' && (
          <form
            className="wave-auth-card anim-card"
            onSubmit={async (e) => {
              e.preventDefault();
              const normalizedCode = normalizeTeamCodeInput(loginCode);
              if (!normalizedCode || loginPin.length !== 4) return;
              setBusy(true);
              try {
                await onAdminLogin({
                  teamCode: normalizedCode,
                  adminName: loginName.trim() || 'Admin',
                  pin: loginPin,
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            <WaveDecor />
            <div className="wave-body stack-md">
              <div className="row-between">
                <h2 className="page-title" style={{ fontSize: 22 }}>Admin Login</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0 10px', minHeight: 32 }}
                  onClick={() => setEntryChoice('none')}
                >
                  <ArrowLeft size={14} /> Back
                </button>
              </div>

              <div className="stack-sm" style={{ gap: 11 }}>
                <input
                  className="wave-input tabular-nums font-display"
                  style={{ textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.12em' }}
                  placeholder="Team Code (e.g. MW-7K4P)"
                  aria-label="Team Code"
                  value={loginCode}
                  onChange={(e) => setLoginCode(normalizeTeamCodeInput(e.target.value))}
                  required
                />

                <div className="grid-cards-2" style={{ gap: 10 }}>
                  <input
                    className="wave-input"
                    placeholder="Admin Name"
                    aria-label="Admin Name"
                    value={loginName}
                    onChange={(e) => setLoginName(e.target.value)}
                  />

                  <input
                    className="wave-input tabular-nums"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="4-Digit PIN"
                    aria-label="4-Digit Admin PIN"
                    value={loginPin}
                    onChange={(e) =>
                      setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
                <button
                  type="submit"
                  className="wave-cta-pill"
                  style={{ width: '100%' }}
                  disabled={busy || !loginCode.trim() || loginPin.length !== 4}
                >
                  {busy ? 'Verifying...' : 'Unlock Admin Access'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    );
  }

  // ============================================================================
  // STATE B: PENDING APPROVAL / REJECTED LOCK SCREEN
  // ============================================================================
  if (sessionMode === 'pending' || sessionMode === 'rejected') {
    const isRejected = sessionMode === 'rejected';
    return (
      <section className="wave-auth-card anim-card view-enter" style={{ textAlign: 'center', padding: 26 }}>
        <WaveDecor />
        <div className="wave-body stack-md">
          <div
            className="icon-squircle"
            style={{
              width: 58,
              height: 58,
              borderRadius: 18,
              margin: '0 auto',
              background: isRejected
                ? 'var(--accent-coral-bg)'
                : 'var(--accent-amber-bg)',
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
            <h1 className="page-title" style={{ marginTop: 6, justifyContent: 'center' }}>
              {pendingMeta?.teamName || 'Cricket Team'}
            </h1>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Name: <strong style={{ color: 'var(--text-primary)' }}>{pendingMeta?.memberName}</strong>
              {' · '}Code: <strong className="tabular-nums">{pendingMeta?.teamCode}</strong>
            </p>
          </div>

          <div className="card-nested row-between" style={{ backgroundColor: 'var(--bg-surface-2)', padding: '10px 14px' }}>
            <span className="badge badge-amber">{isRejected ? 'Rejected' : 'Waiting Admin'}</span>
            <span className="pulse-nudge">
              <ArrowRight size={14} style={{ color: 'var(--accent-green)' }} />
            </span>
            <span className="badge badge-green">Live Team Data</span>
          </div>

          <div className="stack-sm">
            {!isRejected && (
              <button
                type="button"
                className="wave-cta-pill"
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

            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%' }}
              onClick={() => {
                setJoinCode(pendingMeta?.teamCode || '');
                setJoinPlayerName(pendingMeta?.memberName || '');
                setEntryChoice('none');
                onCancelPendingOrLeaveTeam();
              }}
            >
              <ArrowLeft size={15} /> Back to Create / Join Team
            </button>
          </div>
        </div>
      </section>
    );
  }

  // ============================================================================
  // STATE C: ACTIVE TEAM -> MODERN SEGMENTED CONTROL + HERO CODE + CLEAN ROSTER
  // ============================================================================
  const pendingMembers = state.teamMembers.filter((m) => m.status === 'pending');
  const pendingExpenses = state.pendingExpenses ?? [];
  const totalPendingCount = pendingMembers.length + pendingExpenses.length;
  const approvedMembers = state.teamMembers.filter(
    (m) => m.status === 'approved' || m.status === 'joined'
  );

  if (isAdmin && subView === 'requests') {
    return (
      <AdminRequestsPage
        state={state}
        onBack={() => setSubView('manage')}
        onRefreshRequests={onRefreshTeamRequests}
        onToggleJoinLocked={onToggleJoinLocked}
        onApproveMember={onApproveMember}
        onApproveAllPending={onApproveAllPending}
        onRejectMember={onRejectMember}
        onChangeMemberRole={onChangeMemberRole}
        onUpdateMemberPermissions={onUpdateMemberPermissions}
        onRemoveMember={onRemoveMember}
        onApprovePendingExpense={onApprovePendingExpense}
        onRejectPendingExpense={onRejectPendingExpense}
      />
    );
  }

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
    <div className="stack-lg view-enter">
      {/* Sleek Segmented Switcher */}
      <div
        className="segmented-control"
        style={{ gridTemplateColumns: isAdmin ? '1fr 1fr 1fr' : '1fr 1fr' }}
      >
        <button
          type="button"
          className={`segmented-btn ${subView === 'manage' ? 'active' : ''}`}
          onClick={() => setSubView('manage')}
        >
          <Shield size={14} /> My Team
        </button>

        {isAdmin && (
          <button
            type="button"
            className="segmented-btn"
            onClick={() => setSubView('requests')}
          >
            <Bell size={14} /> Requests
            {totalPendingCount > 0 && (
              <span
                className="tabular-nums"
                style={{
                  padding: '1px 6px',
                  borderRadius: 999,
                  fontSize: 11,
                  backgroundColor: '#f43f5e',
                  color: '#ffffff',
                }}
              >
                {totalPendingCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          className={`segmented-btn ${subView === 'chat' ? 'active' : ''}`}
          onClick={() => setSubView('chat')}
        >
          <MessageSquare size={14} /> Chat
          {unreadChatCount > 0 && (
            <span
              className="tabular-nums"
              aria-label={`${unreadChatCount} unread messages`}
              style={{
                minWidth: 18,
                height: 18,
                padding: '0 6px',
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 800,
                backgroundColor: 'var(--fill-green)',
                color: '#10210a',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1,
              }}
            >
              {unreadChatCount > 99 ? '99+' : unreadChatCount}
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
                {approvedMembers.length} teammates connected
              </p>
            </div>
            <span className="badge badge-green">● Live</span>
          </div>

          <div
            className="card-nested stack-sm"
            style={{
              minHeight: 300,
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
                const isMine = isChatMessageFromUser(msg, authUser?.id, currentDeviceId);
                const showUnreadDivider = unreadDivider?.messageId === msg.id;
                const canEditMsg = isMine || isAdmin;
                const canDelete = isMine || isAdmin;
                const isEditingThis = editingMsgId === msg.id;
                const selfReporterKey = authUser?.id || currentDeviceId;
                const alreadyReported = Boolean(msg.reportedBy?.includes(selfReporterKey));
                const reportCount = msg.reportedBy?.length ?? 0;

                return (
                  <React.Fragment key={msg.id}>
                    {showUnreadDivider && (
                      <div
                        role="separator"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          margin: '4px 0',
                        }}
                      >
                        <span
                          style={{
                            flex: 1,
                            height: 1,
                            backgroundColor: 'var(--accent-green-border)',
                          }}
                        />
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: 'var(--accent-green)',
                            backgroundColor: 'var(--accent-green-bg)',
                            border: '1px solid var(--accent-green-border)',
                            borderRadius: 999,
                            padding: '2px 10px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {unreadDivider.count}{' '}
                          {unreadDivider.count === 1 ? 'unread message' : 'unread messages'}
                        </span>
                        <span
                          style={{
                            flex: 1,
                            height: 1,
                            backgroundColor: 'var(--accent-green-border)',
                          }}
                        />
                      </div>
                    )}
                  <div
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

                        {isEditingThis ? (
                          <form
                            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = editingMsgText.trim();
                              if (trimmed && trimmed !== msg.text) {
                                onEditChatMessage(msg.id, trimmed);
                              }
                              setEditingMsgId(null);
                              setEditingMsgText('');
                            }}
                          >
                            <input
                              className="input"
                              style={{ minHeight: 34, fontSize: 13, padding: '4px 10px' }}
                              maxLength={500}
                              value={editingMsgText}
                              onChange={(e) => setEditingMsgText(e.target.value)}
                              autoFocus
                            />
                            <button
                              type="submit"
                              className="btn btn-primary btn-sm"
                              style={{ minHeight: 32, padding: '0 8px' }}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ minHeight: 32, padding: '0 8px' }}
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditingMsgText('');
                              }}
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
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
                        )}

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
                            {msg.editedAt ? ' · edited' : ''}
                          </span>

                          {reportCount > 0 && isAdmin && (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                color: 'var(--accent-coral)',
                              }}
                            >
                              · {reportCount} report
                            </span>
                          )}

                          {canEditMsg && !isEditingThis && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingMsgText(msg.text);
                              }}
                              aria-label={isMine ? 'Edit message' : 'Edit message as Admin'}
                              title={isMine ? 'Edit message' : 'Edit message (Admin)'}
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
                              <Pencil size={11} />
                            </button>
                          )}

                          {!isMine && !alreadyReported && (
                            <button
                              type="button"
                              onClick={() => onReportChatMessage(msg.id)}
                              aria-label="Report message"
                              title="Report message to Admin"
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
                              <Flag size={11} />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteChatMessage(msg.id)}
                              aria-label={isMine ? 'Delete message' : 'Delete message as Admin'}
                              title={isMine ? 'Delete message' : 'Delete message (Admin)'}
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
                  </React.Fragment>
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
              style={{ flex: 1, borderRadius: 999, paddingLeft: 18, paddingRight: 18 }}
              placeholder="Message your team..."
              maxLength={500}
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: 46, height: 46, padding: 0, borderRadius: '50%', flexShrink: 0 }}
              disabled={!chatDraft.trim()}
              aria-label="Send message"
            >
              <Send size={17} />
            </button>
          </form>
        </section>
      ) : (
        <>
          {/* 1. Hero Team Invite & Code Card */}
          <section className="hero-vault-card stack-md anim-card stagger-1">
            <WaveDecor variant="hero" />
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <div className="row-wrap" style={{ gap: 6, marginBottom: 6 }}>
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
                        <Crown size={11} /> Admin
                      </>
                    ) : state.activeUserRole === 'cashier' ? (
                      <>
                        <Edit3 size={11} /> Free Hand
                      </>
                    ) : (
                      <>
                        <Eye size={11} /> View Only
                      </>
                    )}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      className={`chip ${state.joinLocked ? '' : 'active'}`}
                      style={{ minHeight: 26, padding: '0 9px', fontSize: 11 }}
                      onClick={() => onToggleJoinLocked(!state.joinLocked)}
                      title="Allow or pause new join requests"
                    >
                      {state.joinLocked ? <Lock size={11} /> : <Unlock size={11} />}
                      {state.joinLocked ? 'Locked' : 'Requests Open'}
                    </button>
                  )}
                </div>
                <h1 className="page-title" style={{ fontSize: 21 }}>
                  {state.teamName}
                </h1>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Signed in as <strong>{state.activeUserName || 'Member'}</strong>
                </p>
              </div>
            </div>

            <div
              className="flat-metric row-between"
              style={{ padding: '12px 14px', borderRadius: 16, flexWrap: 'wrap', gap: 10 }}
            >
              <div style={{ minWidth: 0 }}>
                <p
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.07em',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Team Invite Code
                </p>
                <p
                  className="tabular-nums font-display"
                  style={{
                    fontSize: 'clamp(17px, 4.5vw, 23px)',
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    whiteSpace: 'nowrap',
                    color: 'var(--accent-green)',
                  }}
                >
                  {state.teamCode}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.12)',
                    borderColor: 'rgba(255,255,255,0.2)',
                    color: '#ffffff',
                  }}
                  onClick={() => void handleCopyTeamCode()}
                >
                  {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                  {copiedCode ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleOpenWhatsApp}
                >
                  <MessageCircle size={14} /> Send
                </button>
              </div>
            </div>
          </section>

          {/* 2. Admin Requests Entry Row */}
          {isAdmin && (
            <div className="list-surface anim-card stagger-2">
              <button
                type="button"
                className="list-row card-interactive"
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: '14px 16px',
                }}
                onClick={() => setSubView('requests')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <span
                    className="icon-squircle"
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      backgroundColor:
                        totalPendingCount > 0 ? 'var(--accent-amber-bg)' : 'var(--bg-surface-2)',
                      color:
                        totalPendingCount > 0 ? 'var(--accent-amber)' : 'var(--text-secondary)',
                    }}
                  >
                    <Bell size={18} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                      Requests ({totalPendingCount})
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {totalPendingCount > 0
                        ? `${pendingMembers.length} join · ${pendingExpenses.length} kharcha approval pending`
                        : 'Join approvals, Kharcha & member permissions'}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  {totalPendingCount > 0 && (
                    <span className="badge badge-amber">{totalPendingCount} New</span>
                  )}
                  <ChevronRight size={18} style={{ color: 'var(--text-muted)' }} />
                </div>
              </button>
            </div>
          )}

          {/* 3. Approved Teammates Roster (Clean Hairline List Surface) */}
          <div className="stack-sm anim-card stagger-3">
            <div className="section-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="section-title">
                <Users size={17} /> Teammates ({approvedMembers.length})
              </h2>
              {approvedMembers.length > 2 && (
                <div className="row-wrap" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className={`chip ${memberFilter === 'all' ? 'active' : ''}`}
                    style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                    onClick={() => setMemberFilter('all')}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className={`chip ${memberFilter === 'cashier' ? 'active' : ''}`}
                    style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                    onClick={() => setMemberFilter('cashier')}
                  >
                    Free Hand
                  </button>
                  <button
                    type="button"
                    className={`chip ${memberFilter === 'viewer' ? 'active' : ''}`}
                    style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                    onClick={() => setMemberFilter('viewer')}
                  >
                    View Only
                  </button>
                </div>
              )}
            </div>

            <div className="list-surface">
              {visibleMembers.map((m) => {
                const isAdminRow = m.role === 'admin';
                const isSelf = Boolean(
                  (authUser?.id && m.userId === authUser.id) ||
                    (m.deviceId && m.deviceId === currentDeviceId)
                );
                const inSquad = isMemberInSquad(m);

                return (
                  <div key={m.id} className="list-row">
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
                          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {isAdminRow
                              ? 'Admin'
                              : m.role === 'cashier'
                              ? 'Free Hand'
                              : 'View Only'}
                          </span>
                          {inSquad && (
                            <span className="badge badge-neutral" style={{ fontSize: 10.5, padding: '2px 7px' }}>
                              <UserCheck size={11} /> Squad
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
                      <span className={`badge ${m.role === 'cashier' ? 'badge-sky' : 'badge-neutral'}`}>
                        {m.role === 'cashier' ? 'Free Hand' : 'View Only'}
                      </span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {!inSquad && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ minHeight: 32, padding: '0 8px' }}
                            title="Add to Squad Players"
                            onClick={() => onAddMemberToSquad(m)}
                          >
                            + Squad
                          </button>
                        )}
                        <button
                          type="button"
                          className={`chip ${m.role === 'cashier' ? 'active' : ''}`}
                          style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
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
                          style={{ minHeight: 32, padding: '0 8px', color: 'var(--accent-coral)' }}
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
          </div>

          {/* 4. Admin Settings, Account & Leave Team */}
          <section className="card stack-md anim-card stagger-4">
            {supabaseConfigured && authUser && (
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <Mail size={14} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
                  <p style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {authUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ minHeight: 32, padding: '0 10px' }}
                  onClick={() => void onSignOut()}
                >
                  Sign Out
                </button>
              </div>
            )}

            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ flex: 1, minWidth: 150 }}
                  onClick={() => setShowSettings((s) => !s)}
                >
                  <Settings size={17} />
                  {showSettings ? 'Hide Settings' : 'Admin Settings'}
                </button>
              )}

              <button
                type="button"
                className="btn btn-ghost"
                style={{ color: 'var(--accent-coral)', flex: isAdmin ? undefined : 1 }}
                onClick={onCancelPendingOrLeaveTeam}
              >
                <LogOut size={16} /> Leave Team
              </button>
            </div>

            {isAdmin && showSettings && (
              <div
                className="stack-md"
                style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}
              >
                <div className="row-between">
                  <p style={{ fontSize: 14, fontWeight: 800 }}>Admin Team Settings</p>
                  {hasAdminPin && (
                    <span className={`badge ${pinUnlocked ? 'badge-green' : 'badge-amber'}`}>
                      {pinUnlocked ? <Unlock size={12} /> : <Lock size={12} />}
                      {pinUnlocked ? 'PIN Unlocked' : 'PIN Locked'}
                    </span>
                  )}
                </div>

                {hasAdminPin && !pinUnlocked ? (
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

                    <div className="list-surface">
                      <div className="list-row">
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

                      <div className="list-row">
                        <div>
                          <p style={{ fontSize: 13, fontWeight: 700 }}>
                            Require Admin approval for Free Hand Kharcha
                          </p>
                          <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                            ON hone par teammates ka kharcha pehle Requests mein aayega
                          </p>
                        </div>
                        <button
                          type="button"
                          className={`chip ${state.requireExpenseApproval ? 'active' : ''}`}
                          onClick={() =>
                            onToggleRequireExpenseApproval(!state.requireExpenseApproval)
                          }
                        >
                          {state.requireExpenseApproval ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>

                    <div className="stack-sm">
                      <div className="row-between" style={{ flexWrap: 'wrap' }}>
                        <p style={{ fontSize: 13, fontWeight: 800 }}>
                          <Lock size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                          Admin 4-Digit PIN
                        </p>
                        {hasAdminPin && (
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
                              onClick={() => void onSetOwnerPin(undefined)}
                            >
                              Remove PIN
                            </button>
                          </div>
                        )}
                      </div>

                      {!hasAdminPin && (
                        <form
                          style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (newPinInput.length !== 4) return;
                            void onSetOwnerPin(newPinInput);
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
