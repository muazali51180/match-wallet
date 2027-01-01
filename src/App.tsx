import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Edit3,
  Eye,
  Home,
  Lock,
  RotateCcw,
  Search,
  Shield,
  Sun,
  SunMoon,
  Unlock,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  AddMoneyModal,
  NewExpenseModal,
  PinUnlockModal,
  SettlePlayerModal,
  TransferModal,
} from './components/ActionModals';
import { PitchBrandIcon } from './components/CricketGraphics';
import {
  ActivityLogsModal,
  ConfirmDialog,
  ExportReportsModal,
  GlobalSearchModal,
  NotificationsModal,
} from './components/GlobalOverlays';
import { DashboardSkeleton } from './components/ModernIllustrations';
import { OverviewTab } from './components/OverviewTab';
import { PreTeamGuide } from './components/PreTeamGuide';

const MatchesTab = lazy(() =>
  import('./components/MatchesTab').then((m) => ({ default: m.MatchesTab }))
);
const NewMatchModal = lazy(() =>
  import('./components/MatchesTab').then((m) => ({ default: m.NewMatchModal }))
);
const PlayersTab = lazy(() =>
  import('./components/PlayersTab').then((m) => ({ default: m.PlayersTab }))
);
const FinanceTab = lazy(() =>
  import('./components/FinanceTab').then((m) => ({ default: m.FinanceTab }))
);
const TeamTab = lazy(() =>
  import('./components/TeamTab').then((m) => ({ default: m.TeamTab }))
);
import {
  AVATAR_COLORS,
  createFreshTeamState,
  createShowcaseTeamState,
} from './data/seedData';
import type {
  ActivityLogEntry,
  AppNotification,
  ExpenseCategory,
  FriendInviteRole,
  HolderType,
  MatchRecord,
  MemberPermissions,
  MemberStatus,
  PendingExpenseRequest,
  Player,
  PlayerRole,
  PlayerType,
  TeamChatMessage,
  TeamMember,
  TeamRole,
  TeamState,
} from './types/ledger';
import {
  computeClubTotals,
  computeHolderSummaries,
  formatCurrency,
  generateWhatsAppSummary,
  reconcilePaymentChunks,
} from './utils/calculations';
import { hashAdminPin, verifyLocalPinWithRateLimit } from './utils/pinCrypto';
import {
  type AuthSessionUser,
  checkMyMembershipStatus,
  createTeamInSupabase,
  deleteTeamChatMessageInSupabase,
  editTeamChatMessageInSupabase,
  fetchMyChatLastSeen,
  getCurrentAuthUser,
  isSupabaseConfigured,
  markTeamChatSeenInSupabase,
  mergeUniqueChatMessages,
  pullTeamFromSupabase,
  pushTeamToSupabase,
  reportTeamChatMessageInSupabase,
  resendEmailSignupOtp,
  sendTeamChatMessageInSupabase,
  setAdminPinInSupabase,
  signInWithEmailPassword,
  signOutAuth,
  signUpWithEmailPassword,
  submitJoinRequestInSupabase,
  subscribeAuthChanges,
  subscribeToTeamRealtime,
  syncMemberDecisionToTable,
  verifyAdminPinInSupabase,
  verifyEmailSignupOtp,
} from './utils/supabaseClient';
import {
  advanceChatSeen,
  type ChatSeenState,
  clearTeamSession,
  copyToClipboardSafe,
  getOrCreateDeviceId,
  getUnreadChatMessages,
  isChatMessageFromUser,
  isChatMessageUnread,
  loadChatSeen,
  loadSavedState,
  loadTeamSession,
  persistState,
  readPrefilledCodeFromHash,
  rotateDeviceId,
  saveChatSeen,
  saveTeamSession,
  type TeamSession,
} from './utils/sync';

type TabKey = 'home' | 'matches' | 'players' | 'finance' | 'team';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function mergeAuthoritativeChat(
  prevMessages: TeamChatMessage[],
  remoteMessages: TeamChatMessage[],
  inFlightIds: Set<string>
): TeamChatMessage[] {
  if (inFlightIds.size === 0) {
    return remoteMessages;
  }
  const byId = new Map<string, TeamChatMessage>();
  for (const m of remoteMessages) {
    byId.set(m.id, m);
  }
  for (const m of prevMessages) {
    if (inFlightIds.has(m.id)) {
      byId.set(m.id, m);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
}

export function App() {
  const [isShowcaseMode] = useState(
    () => new URLSearchParams(window.location.search).get('showcase') === '1'
  );
  const [deviceId, setDeviceId] = useState(() => getOrCreateDeviceId());
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [prefilledCode] = useState(() => readPrefilledCodeFromHash());

  const [session, setSession] = useState<TeamSession>(() => {
    if (isShowcaseMode) {
      return {
        mode: 'active',
        teamCode: 'BAGIWA-26',
        teamName: 'Bagiwal Cricket Team',
        memberName: 'Maaz',
        role: 'admin',
      };
    }
    return loadTeamSession();
  });

  const [cloudStatus, setCloudStatus] = useState<
    'connecting' | 'connected' | 'error'
  >(() => (isShowcaseMode ? 'connected' : 'connecting'));
  const [pushRetryNonce, setPushRetryNonce] = useState(0);
  const lastRemoteStampRef = useRef<string>('');
  const hasInitialCloudPullRef = useRef<boolean>(false);
  const dirtyLocalRef = useRef<boolean>(false);
  const lastLocalMutationStampRef = useRef<string>('');
  const sessionRef = useRef<TeamSession>(session);
  const recentDecisionLocksRef = useRef<
    Map<string, { status: MemberStatus; role: TeamRole; expiresAt: number }>
  >(new Map());
  const inFlightChatIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const [state, setState] = useState<TeamState>(() => {
    if (isShowcaseMode) {
      return createShowcaseTeamState();
    }
    const initialSession = loadTeamSession();
    if (initialSession.mode === 'active' && initialSession.teamCode) {
      const saved = loadSavedState(initialSession.teamCode);
      if (saved) {
        return {
          ...saved,
          teamCode: initialSession.teamCode,
          activeUserRole: initialSession.role,
          activeUserName: initialSession.memberName || saved.activeUserName,
        };
      }
      return {
        ...createFreshTeamState(initialSession.teamName || 'Cricket Team'),
        teamCode: initialSession.teamCode,
        activeUserRole: initialSession.role,
        activeUserName: initialSession.memberName || 'Member',
      };
    }
    return createFreshTeamState();
  });

  const [tab, setTab] = useState<TabKey>(() =>
    !isShowcaseMode && session.mode !== 'active' ? 'team' : 'home'
  );
  const [teamSubView, setTeamSubView] = useState<'manage' | 'requests' | 'chat'>('manage');
  const [unreadDivider, setUnreadDivider] = useState<{
    messageId: string;
    count: number;
  } | null>(null);
  const [isPageHidden, setIsPageHidden] = useState<boolean>(() => {
    try {
      return typeof document !== 'undefined' ? document.hidden : false;
    } catch {
      return false;
    }
  });
  const tabRef = useRef<TabKey>(tab);
  const teamSubViewRef = useRef<'manage' | 'requests' | 'chat'>(teamSubView);
  const [chatSeenByScope, setChatSeenByScope] = useState<Record<string, ChatSeenState>>({});
  const chatSeenRef = useRef<ChatSeenState>({ lastSeenAt: '', seenIds: [] });
  const [chatNotifState, setChatNotifState] = useState<{
    latestId: string;
    count: number;
    mode: 'read' | 'cleared';
  } | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(
    () => state.matches[0]?.id || null
  );
  const [showNewMatchModal, setShowNewMatchModal] = useState(false);
  const [showNewExpenseModal, setShowNewExpenseModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [settlePlayerId, setSettlePlayerId] = useState<string | null>(null);
  const [addMoneyHolderId, setAddMoneyHolderId] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(false);
  const [showPinModal, setShowPinModal] = useState<boolean>(false);
  const pendingPinActionRef = useRef<(() => void) | null>(null);
  const pendingCountRef = useRef<number>(
    state.teamMembers.filter((m) => m.status === 'pending').length
  );

  useEffect(() => {
    pendingCountRef.current = state.teamMembers.filter(
      (m) => m.status === 'pending'
    ).length;
  }, [state.teamMembers]);

  const [isInitialCloudLoading, setIsInitialCloudLoading] = useState<boolean>(() => {
    if (isShowcaseMode) return false;
    const init = loadTeamSession();
    return init.mode === 'active' && Boolean(init.teamCode) && !loadSavedState(init.teamCode);
  });
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    action: () => void;
  } | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [pushEnabled, setPushEnabled] = useState<boolean>(() => {
    try {
      return (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      );
    } catch {
      return false;
    }
  });
  const pushEnabledRef = useRef<boolean>(pushEnabled);

  useEffect(() => {
    pushEnabledRef.current = pushEnabled;
  }, [pushEnabled]);

  const [toast, setToast] = useState<{
    message: string;
    onUndo?: () => void;
  } | null>(null);

  const notify = (message: string, onUndo?: () => void) => {
    setToast({ message, onUndo });
  };

  const pushAppAlert = useCallback(
    (
      title: string,
      body: string,
      accent: AppNotification['accent'] = 'green',
      alertTab?: TabKey,
      opts?: {
        id?: string;
        kind?: AppNotification['kind'];
        teamSubView?: 'manage' | 'requests' | 'chat';
        browserNotify?: boolean;
      }
    ) => {
      const next: AppNotification = {
        id: opts?.id || makeId('notif'),
        title,
        body,
        accent,
        read: false,
        tab: alertTab,
        teamSubView: opts?.teamSubView,
        kind: opts?.kind,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => {
        const filtered = opts?.id ? prev.filter((n) => n.id !== opts.id) : prev;
        return [next, ...filtered].slice(0, 30);
      });
      if (
        opts?.browserNotify !== false &&
        pushEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted' &&
        document.hidden
      ) {
        try {
          new window.Notification(title, { body });
        } catch {
          // Ignore notification permission edge error
        }
      }
    },
    [pushEnabled]
  );

  const chatUserKey = authUser?.id || deviceId;
  const chatScopeKey = isShowcaseMode
    ? 'showcase'
    : state.teamCode
    ? `${state.teamCode.trim().toUpperCase()}:${chatUserKey}`
    : '';

  const chatSeen: ChatSeenState = useMemo(() => {
    if (!chatScopeKey) return { lastSeenAt: '', seenIds: [] };
    const override = chatSeenByScope[chatScopeKey];
    if (override) return override;
    if (isShowcaseMode) {
      return advanceChatSeen(
        { lastSeenAt: '', seenIds: [] },
        createShowcaseTeamState().chatMessages ?? []
      );
    }
    return loadChatSeen(state.teamCode, chatUserKey);
  }, [chatScopeKey, chatSeenByScope, isShowcaseMode, state.teamCode, chatUserKey]);

  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  useEffect(() => {
    teamSubViewRef.current = teamSubView;
  }, [teamSubView]);

  useEffect(() => {
    chatSeenRef.current = chatSeen;
  }, [chatSeen]);

  useEffect(() => {
    const onVisibility = () => {
      setIsPageHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const commitChatSeen = useCallback(
    (messages: TeamChatMessage[], captureDivider: boolean) => {
      if (!chatScopeKey) return;
      const prevSeen = chatSeenRef.current;
      const unread = getUnreadChatMessages(messages, prevSeen, authUser?.id, deviceId);
      if (captureDivider) {
        setUnreadDivider(
          unread.length > 0 ? { messageId: unread[0].id, count: unread.length } : null
        );
      }
      const nextSeen = advanceChatSeen(prevSeen, messages);
      chatSeenRef.current = nextSeen;
      setChatSeenByScope((prev) => {
        const existing = prev[chatScopeKey];
        if (
          existing &&
          existing.lastSeenAt === nextSeen.lastSeenAt &&
          existing.seenIds.length === nextSeen.seenIds.length &&
          existing.seenIds.every((id, idx) => id === nextSeen.seenIds[idx])
        ) {
          return prev;
        }
        return { ...prev, [chatScopeKey]: nextSeen };
      });
      if (!isShowcaseMode && state.teamCode && nextSeen !== prevSeen) {
        saveChatSeen(state.teamCode, chatUserKey, nextSeen);
        if (authUser?.id && nextSeen.lastSeenAt) {
          void markTeamChatSeenInSupabase(state.teamCode, nextSeen.lastSeenAt);
        }
      }
      setChatNotifState(null);
    },
    [chatScopeKey, authUser?.id, deviceId, isShowcaseMode, state.teamCode, chatUserKey]
  );

  const handleSelectTab = useCallback(
    (nextTab: TabKey) => {
      const leavingChat = tab === 'team' && teamSubView === 'chat' && nextTab !== 'team';
      const enteringChat = nextTab === 'team' && teamSubView === 'chat' && tab !== 'team';
      if (leavingChat) {
        commitChatSeen(state.chatMessages ?? [], false);
        setUnreadDivider(null);
      } else if (enteringChat) {
        commitChatSeen(state.chatMessages ?? [], true);
      }
      setTab(nextTab);
    },
    [tab, teamSubView, commitChatSeen, state.chatMessages]
  );

  const handleChangeTeamSubView = useCallback(
    (nextView: 'manage' | 'requests' | 'chat') => {
      if (teamSubView === 'chat' && nextView !== 'chat') {
        commitChatSeen(state.chatMessages ?? [], false);
        setUnreadDivider(null);
      } else if (nextView === 'chat' && teamSubView !== 'chat') {
        commitChatSeen(state.chatMessages ?? [], true);
      }
      setTeamSubView(nextView);
    },
    [teamSubView, commitChatSeen, state.chatMessages]
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.onUndo ? 4500 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Global Keyboard Shortcuts (Ctrl/Cmd + K for Search, Escape to close topmost modal)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        if (confirmState) {
          setConfirmState(null);
        } else if (showPinModal) {
          pendingPinActionRef.current = null;
          setShowPinModal(false);
        } else if (showSearchModal) {
          setShowSearchModal(false);
        } else if (showNotificationsModal) {
          setShowNotificationsModal(false);
        } else if (showLogsModal) {
          setShowLogsModal(false);
        } else if (showExportModal) {
          setShowExportModal(false);
        } else if (showNewMatchModal) {
          setShowNewMatchModal(false);
        } else if (showNewExpenseModal) {
          setShowNewExpenseModal(false);
        } else if (showTransferModal) {
          setShowTransferModal(false);
        } else if (addMoneyHolderId) {
          setAddMoneyHolderId(null);
        } else if (settlePlayerId) {
          setSettlePlayerId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    confirmState,
    showPinModal,
    showSearchModal,
    showNotificationsModal,
    showLogsModal,
    showExportModal,
    showNewMatchModal,
    showNewExpenseModal,
    showTransferModal,
    addMoneyHolderId,
    settlePlayerId,
  ]);

  useEffect(() => {
    if (isShowcaseMode) return;
    if (session.mode !== 'active') return;
    persistState(state);
  }, [state, isShowcaseMode, session.mode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.themeMode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        state.themeMode === 'daylight' ? '#FFFFFF' : '#131C18'
      );
    }
  }, [state.themeMode]);

  useEffect(() => {
    if (
      window.location.hash.includes('code=') ||
      window.location.hash.includes('invite=')
    ) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (isShowcaseMode) return;
    void getCurrentAuthUser().then((u) => setAuthUser(u));
    return subscribeAuthChanges((u) => setAuthUser(u));
  }, [isShowcaseMode]);

  // Live Realtime Watcher while Pending Admin Approval (Unlocks 1s after Admin approves!)
  useEffect(() => {
    if (isShowcaseMode) return;
    if (session.mode !== 'pending' || !session.teamCode) return;

    let cancelled = false;

    const applyStatusCheck = async () => {
      const currentSess = sessionRef.current;
      const res = await checkMyMembershipStatus(currentSess.teamCode, deviceId, authUser?.id);
      if (cancelled) return;
      if (res.status === 'approved') {
        const pulled = await pullTeamFromSupabase(currentSess.teamCode);
        if (cancelled || pulled.error || !pulled.state) return;
        const nextSession: TeamSession = {
          mode: 'active',
          teamCode: currentSess.teamCode,
          teamName: pulled.state.teamName,
          memberName: res.memberName || currentSess.memberName,
          role: res.role,
        };
        hasInitialCloudPullRef.current = true;
        dirtyLocalRef.current = false;
        lastRemoteStampRef.current = pulled.state.updatedAt;
        saveTeamSession(nextSession);
        setSession(nextSession);
        setState((prev) => ({
          ...pulled.state!,
          themeMode: prev.themeMode,
          liteMotion: prev.liteMotion,
          activeUserRole: res.role,
          activeUserName: nextSession.memberName,
        }));
        setSelectedMatchId(pulled.state.matches[0]?.id || null);
        setCloudStatus('connected');
        notify(`Approved! Welcome to ${pulled.state.teamName}`);
      } else if (res.status === 'rejected') {
        const nextSession: TeamSession = { ...currentSess, mode: 'rejected' };
        saveTeamSession(nextSession);
        setSession(nextSession);
      }
    };

    void applyStatusCheck();

    const unsubscribe = subscribeToTeamRealtime(
      session.teamCode,
      (remote) => {
        if (cancelled) return;
        const currentSess = sessionRef.current;
        const me = (remote.teamMembers || []).find(
          (m) => (authUser?.id && m.userId === authUser.id) || m.deviceId === deviceId
        );
        if (!me) return;
        if (me.status === 'approved' || me.status === 'joined') {
          const nextSession: TeamSession = {
            mode: 'active',
            teamCode: currentSess.teamCode,
            teamName: remote.teamName,
            memberName: me.name,
            role: me.role,
          };
          hasInitialCloudPullRef.current = true;
          dirtyLocalRef.current = false;
          lastRemoteStampRef.current = remote.updatedAt;
          saveTeamSession(nextSession);
          setSession(nextSession);
          setState((prev) => ({
            ...remote,
            themeMode: prev.themeMode,
            liteMotion: prev.liteMotion,
            activeUserRole: me.role,
            activeUserName: me.name,
          }));
          setSelectedMatchId(remote.matches[0]?.id || null);
          setCloudStatus('connected');
          notify(`Approved! Welcome to ${remote.teamName}`);
        } else if (me.status === 'rejected') {
          const nextSession: TeamSession = { ...currentSess, mode: 'rejected' };
          saveTeamSession(nextSession);
          setSession(nextSession);
        }
      },
      undefined,
      undefined,
      undefined,
      () => {
        if (!cancelled) void applyStatusCheck();
      }
    );

    const pendingPoll = setInterval(() => {
      if (!cancelled) void applyStatusCheck();
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(pendingPoll);
      unsubscribe();
    };
  }, [isShowcaseMode, session.mode, session.teamCode, deviceId, authUser?.id]);

  // Active Team Supabase Pull + Realtime Subscription (Multi-Team Scoped by teamCode)
  useEffect(() => {
    if (isShowcaseMode) return;
    if (session.mode !== 'active' || !session.teamCode) return;

    let cancelled = false;
    const activeCode = session.teamCode;
    hasInitialCloudPullRef.current = false;
    dirtyLocalRef.current = false;

    const applyRemoteToActiveSession = (remote: TeamState) => {
      const currentSess = sessionRef.current;
      const nowMs = Date.now();
      for (const [uid, lock] of recentDecisionLocksRef.current.entries()) {
        if (lock.expiresAt <= nowMs) {
          recentDecisionLocksRef.current.delete(uid);
        }
      }

      const me = (remote.teamMembers || []).find(
        (m) => (authUser?.id && m.userId === authUser.id) || m.deviceId === deviceId
      );
      const isLegacyAdmin =
        (authUser?.id && remote.adminUserId === authUser.id) ||
        (currentSess.role === 'admin' &&
          (!remote.adminDeviceId || remote.adminDeviceId === deviceId));

      // Live revocation / rejection enforcement for non-Admin members
      if (!isLegacyAdmin && currentSess.role !== 'admin') {
        if (!me) {
          clearTeamSession();
          hasInitialCloudPullRef.current = false;
          dirtyLocalRef.current = false;
          setSession({
            mode: 'unset',
            teamCode: '',
            teamName: '',
            memberName: '',
            role: 'viewer',
          });
          notify('Admin removed your access from this team');
          return;
        }
        if (me.status === 'rejected') {
          hasInitialCloudPullRef.current = false;
          dirtyLocalRef.current = false;
          const rej: TeamSession = { ...currentSess, mode: 'rejected' };
          saveTeamSession(rej);
          setSession(rej);
          return;
        }
        if (me.status === 'pending') {
          hasInitialCloudPullRef.current = false;
          dirtyLocalRef.current = false;
          const pend: TeamSession = { ...currentSess, mode: 'pending' };
          saveTeamSession(pend);
          setSession(pend);
          return;
        }
      }

      // Guard against stale/out-of-order remote polls or overwriting unsaved local mutations
      const remoteChat = remote.chatMessages;
      const shouldSkipLedgerUpdate =
        (lastRemoteStampRef.current &&
          remote.updatedAt &&
          remote.updatedAt < lastRemoteStampRef.current) ||
        (dirtyLocalRef.current &&
          (!lastRemoteStampRef.current ||
            !remote.updatedAt ||
            remote.updatedAt <= lastRemoteStampRef.current));
      if (shouldSkipLedgerUpdate) {
        if (remoteChat) {
          setState((prev) => ({
            ...prev,
            chatMessages: mergeAuthoritativeChat(
              prev.chatMessages ?? [],
              remoteChat,
              inFlightChatIdsRef.current
            ),
          }));
        }
        return;
      }

      const resolvedRole = isLegacyAdmin
        ? 'admin'
        : me
        ? me.role
        : currentSess.role;
      const resolvedName = me?.name || currentSess.memberName || remote.activeUserName;

      if (resolvedRole !== currentSess.role || remote.teamName !== currentSess.teamName) {
        const updatedSess: TeamSession = {
          ...currentSess,
          teamName: remote.teamName,
          memberName: resolvedName,
          role: resolvedRole,
        };
        saveTeamSession(updatedSess);
        setSession(updatedSess);
      }

      // Preserve short in-flight Admin approval/rejection decisions against slightly lagging table reads
      let normalizedMembers = (remote.teamMembers || []).map((m) => {
        const lock = m.userId ? recentDecisionLocksRef.current.get(m.userId) : undefined;
        if (!lock) return m;
        return { ...m, status: lock.status, role: lock.role };
      });

      // Auto-attach deviceId/userId to legacy Admin row once so multi-device checks stay clean
      let needsAdminDeviceStamp = false;
      if (
        isLegacyAdmin &&
        !normalizedMembers.some(
          (m) => (authUser?.id && m.userId === authUser.id) || m.deviceId === deviceId
        )
      ) {
        const adminIdx = normalizedMembers.findIndex((m) => m.role === 'admin');
        if (adminIdx >= 0) {
          normalizedMembers = normalizedMembers.map((m, i) =>
            i === adminIdx
              ? { ...m, userId: authUser?.id || m.userId, deviceId, status: 'approved' }
              : m
          );
          needsAdminDeviceStamp = true;
        }
      }

      if (needsAdminDeviceStamp) {
        dirtyLocalRef.current = true;
      } else {
        lastRemoteStampRef.current = remote.updatedAt;
      }

      const stampedUpdatedAt = needsAdminDeviceStamp
        ? new Date().toISOString()
        : remote.updatedAt;
      if (needsAdminDeviceStamp) {
        lastLocalMutationStampRef.current = stampedUpdatedAt;
      }

      setState((prev) => ({
        ...remote,
        teamMembers: normalizedMembers,
        chatMessages: remoteChat
          ? mergeAuthoritativeChat(
              prev.chatMessages ?? [],
              remoteChat,
              inFlightChatIdsRef.current
            )
          : prev.chatMessages ?? [],
        adminUserId: remote.adminUserId || (isLegacyAdmin ? authUser?.id : undefined),
        adminDeviceId: remote.adminDeviceId || (isLegacyAdmin ? deviceId : undefined),
        ownerPinHash: prev.ownerPinHash,
        hasAdminPin: remote.hasAdminPin || Boolean(prev.ownerPinHash),
        themeMode: prev.themeMode,
        liteMotion: prev.liteMotion,
        activeUserRole: resolvedRole,
        activeUserName: resolvedName,
        updatedAt: stampedUpdatedAt,
      }));
    };

    void pullTeamFromSupabase(activeCode).then((res) => {
      if (cancelled) return;
      setIsInitialCloudLoading(false);
      if (res.error) {
        setCloudStatus('error');
        return;
      }
      hasInitialCloudPullRef.current = true;
      setCloudStatus('connected');
      if (res.state) {
        applyRemoteToActiveSession(res.state);
      }
    });

    const unsubscribe = subscribeToTeamRealtime(
      activeCode,
      (remote) => {
        if (cancelled) return;
        hasInitialCloudPullRef.current = true;
        setCloudStatus('connected');
        const nextPending = (remote.teamMembers || []).filter((m) => m.status === 'pending').length;
        if (nextPending > pendingCountRef.current && sessionRef.current.role === 'admin') {
          const newest = (remote.teamMembers || []).find((m) => m.status === 'pending');
          pushAppAlert(
            'New Join Request',
            `${newest?.name || 'Player'} wants to join ${remote.teamName}.`,
            'amber',
            'team'
          );
        }
        applyRemoteToActiveSession(remote);
      },
      (incomingMsg) => {
        if (cancelled) return;
        const isOwn = isChatMessageFromUser(incomingMsg, authUser?.id, deviceId);
        const isChatVisible =
          tabRef.current === 'team' &&
          teamSubViewRef.current === 'chat' &&
          !document.hidden;
        if (
          !isOwn &&
          !isChatVisible &&
          isChatMessageUnread(incomingMsg, chatSeenRef.current, authUser?.id, deviceId) &&
          pushEnabledRef.current &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted' &&
          document.hidden
        ) {
          try {
            new window.Notification(incomingMsg.senderName, {
              body: incomingMsg.text,
            });
          } catch {
            // Ignore notification permission edge error
          }
        }
        setState((prev) => ({
          ...prev,
          chatMessages: mergeUniqueChatMessages(prev.chatMessages ?? [], [
            incomingMsg,
          ]),
        }));
      },
      (editedMsg) => {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          chatMessages: (prev.chatMessages ?? []).map((m) =>
            m.id === editedMsg.id ? editedMsg : m
          ),
        }));
      },
      (deletedId) => {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          chatMessages: mergeUniqueChatMessages(
            prev.chatMessages ?? [],
            [],
            deletedId
          ),
        }));
      }
    );

    // Background 5s sync fallback in case mobile browser pauses WebSocket
    const syncInterval = setInterval(() => {
      void pullTeamFromSupabase(activeCode).then((res) => {
        if (cancelled) return;
        if (res.error) {
          setCloudStatus('error');
          return;
        }
        hasInitialCloudPullRef.current = true;
        setCloudStatus('connected');
        if (res.state) {
          applyRemoteToActiveSession(res.state);
        }
      });
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(syncInterval);
      unsubscribe();
    };
  }, [
    isShowcaseMode,
    session.mode,
    session.teamCode,
    deviceId,
    authUser?.id,
    pushAppAlert,
  ]);

  // Auto-retry unsaved local changes if a cloud push failed while offline/transiently
  useEffect(() => {
    if (isShowcaseMode || cloudStatus !== 'error') return;
    if (session.mode !== 'active' || state.activeUserRole === 'viewer') return;
    const retryTimer = setInterval(() => {
      if (dirtyLocalRef.current && hasInitialCloudPullRef.current) {
        setPushRetryNonce((n) => n + 1);
      }
    }, 8000);
    return () => clearInterval(retryTimer);
  }, [isShowcaseMode, cloudStatus, session.mode, state.activeUserRole]);

  // Silent Background Debounced Push to Supabase (Admin & Free-Hand Editors Only)
  useEffect(() => {
    if (isShowcaseMode) return;
    if (session.mode !== 'active' || !state.teamCode) return;
    if (state.activeUserRole === 'viewer') return;
    if (!hasInitialCloudPullRef.current || !dirtyLocalRef.current) return;
    if (state.updatedAt === lastRemoteStampRef.current) return;

    const snapshot = state;
    const expectedStamp = lastRemoteStampRef.current || undefined;

    const timer = setTimeout(() => {
      void pushTeamToSupabase(snapshot, {
        expectedUpdatedAt: expectedStamp,
      }).then((res) => {
        if (res.ok) {
          setCloudStatus('connected');
          lastRemoteStampRef.current = snapshot.updatedAt;
          if (lastLocalMutationStampRef.current === snapshot.updatedAt) {
            dirtyLocalRef.current = false;
          }
        } else if (res.conflict && res.remoteState) {
          setCloudStatus('connected');
          dirtyLocalRef.current = false;
          lastRemoteStampRef.current = res.remoteState.updatedAt;
          setState((prev) => ({
            ...res.remoteState!,
            chatMessages: res.remoteState!.chatMessages
              ? mergeAuthoritativeChat(
                  prev.chatMessages ?? [],
                  res.remoteState!.chatMessages,
                  inFlightChatIdsRef.current
                )
              : prev.chatMessages ?? [],
            themeMode: prev.themeMode,
            liteMotion: prev.liteMotion,
            activeUserRole: prev.activeUserRole,
            activeUserName: prev.activeUserName,
          }));
          notify(res.error || 'Team ledger refreshed with latest cloud changes.');
        } else {
          setCloudStatus('error');
        }
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [state, isShowcaseMode, session.mode, pushRetryNonce]);

  const myMemberRecord = state.teamMembers.find(
    (m) =>
      (authUser?.id && m.userId === authUser.id) ||
      (m.deviceId && m.deviceId === deviceId)
  );
  const isAdminUser = state.activeUserRole === 'admin';
  const myPermissions: MemberPermissions = isAdminUser
    ? { collectFees: true, addExpenses: true, managePlayers: true }
    : state.activeUserRole === 'cashier'
    ? myMemberRecord?.permissions ?? {
        collectFees: true,
        addExpenses: true,
        managePlayers: true,
      }
    : { collectFees: false, addExpenses: false, managePlayers: false };
  const canCollectFees =
    isAdminUser || (state.activeUserRole === 'cashier' && myPermissions.collectFees);
  const canAddExpenses =
    isAdminUser || (state.activeUserRole === 'cashier' && myPermissions.addExpenses);
  const canManagePlayers =
    isAdminUser || (state.activeUserRole === 'cashier' && myPermissions.managePlayers);
  const canEdit =
    isAdminUser ||
    (state.activeUserRole === 'cashier' &&
      (canCollectFees || canAddExpenses || canManagePlayers));
  const hasAdminPin = Boolean(state.hasAdminPin || state.ownerPinHash);

  const totals = computeClubTotals(state);
  const pendingRequestsCount =
    state.activeUserRole === 'admin'
      ? state.teamMembers.filter((m) => m.status === 'pending').length +
        (state.pendingExpenses?.length ?? 0)
      : 0;

  const appendLog = (
    prev: TeamState,
    action: string,
    detail: string,
    amount?: number,
    accent: ActivityLogEntry['accent'] = 'green'
  ): ActivityLogEntry[] => {
    const entry: ActivityLogEntry = {
      id: makeId('log'),
      action,
      detail,
      actorName: prev.activeUserName || 'Member',
      amount,
      accent,
      createdAt: new Date().toISOString(),
    };
    return [entry, ...(prev.activityLogs ?? [])].slice(0, 120);
  };

  const updateState = (
    updater: (prev: TeamState) => TeamState,
    logSpec?: {
      action: string;
      detail: string;
      amount?: number;
      accent?: ActivityLogEntry['accent'];
    }
  ) => {
    const nextStamp = new Date().toISOString();
    dirtyLocalRef.current = true;
    lastLocalMutationStampRef.current = nextStamp;
    setState((prev) => {
      const updated = updater(prev);
      return {
        ...updated,
        activityLogs: logSpec
          ? appendLog(
              updated,
              logSpec.action,
              logSpec.detail,
              logSpec.amount,
              logSpec.accent
            )
          : updated.activityLogs,
        updatedAt: nextStamp,
      };
    });
  };

  const requireOwnerPin = (action: () => void) => {
    if (!hasAdminPin || pinUnlocked) {
      action();
      return;
    }
    pendingPinActionRef.current = action;
    setShowPinModal(true);
  };

  // --- Onboarding Option 1: Create Team as Admin (Supabase-generated unique code) ---
  const handleCreateNewTeam = async (payload: {
    teamName: string;
    adminName: string;
    defaultMatchFee: number;
    adminPin: string;
  }) => {
    const res = await createTeamInSupabase({
      ...payload,
      deviceId,
      authUser,
    });
    if (!res.ok || !res.state) {
      notify(res.error || 'Could not create team on Supabase');
      return;
    }
    const created = res.state;
    const nextSession: TeamSession = {
      mode: 'active',
      teamCode: created.teamCode,
      teamName: created.teamName,
      memberName: payload.adminName,
      role: 'admin',
    };
    hasInitialCloudPullRef.current = true;
    dirtyLocalRef.current = false;
    lastRemoteStampRef.current = created.updatedAt;
    saveTeamSession(nextSession);
    setSession(nextSession);
    setState((prev) => ({
      ...created,
      themeMode: prev.themeMode,
      liteMotion: prev.liteMotion,
    }));
    setPinUnlocked(Boolean(payload.adminPin));
    setSelectedMatchId(null);
    setTab('team');
    setCloudStatus('connected');
    notify(`Team Created! Code: ${created.teamCode}`);
  };

  // --- Onboarding Option 2: Join Existing Team (Strictly Team Code + Name) ---
  const handleJoinExistingTeam = async (payload: {
    teamCode: string;
    memberName: string;
  }) => {
    const res = await submitJoinRequestInSupabase({
      teamCode: payload.teamCode,
      memberName: payload.memberName,
      deviceId,
      authUser,
    });
    if (!res.ok || !res.teamCode) {
      notify(res.error || 'Could not send join request');
      return;
    }

    if (res.status === 'approved') {
      const pulled = await pullTeamFromSupabase(res.teamCode);
      if (pulled.error || !pulled.state) {
        notify(pulled.error || 'Team data load nahi ho saka — dubara try karein.');
        return;
      }
      const role = res.role || 'viewer';
      const nextSession: TeamSession = {
        mode: 'active',
        teamCode: res.teamCode,
        teamName: res.teamName || pulled.state.teamName || 'Cricket Team',
        memberName: payload.memberName,
        role,
      };
      hasInitialCloudPullRef.current = true;
      dirtyLocalRef.current = false;
      lastRemoteStampRef.current = pulled.state.updatedAt;
      saveTeamSession(nextSession);
      setSession(nextSession);
      setState((prev) => ({
        ...pulled.state!,
        themeMode: prev.themeMode,
        liteMotion: prev.liteMotion,
        activeUserRole: role,
        activeUserName: payload.memberName,
      }));
      setSelectedMatchId(pulled.state.matches[0]?.id || null);
      setCloudStatus('connected');
      setTab('home');
      notify(`Connected to ${nextSession.teamName}`);
      return;
    }

    // Strict Pending Lock: clear local financial state & wait for Admin approval
    hasInitialCloudPullRef.current = false;
    dirtyLocalRef.current = false;
    lastRemoteStampRef.current = '';
    const pendingSession: TeamSession = {
      mode: 'pending',
      teamCode: res.teamCode,
      teamName: res.teamName || 'Cricket Team',
      memberName: payload.memberName,
      role: 'viewer',
    };
    saveTeamSession(pendingSession);
    setSession(pendingSession);
    setState((prev) => ({
      ...createFreshTeamState(pendingSession.teamName),
      teamCode: pendingSession.teamCode,
      themeMode: prev.themeMode,
      liteMotion: prev.liteMotion,
      activeUserRole: 'viewer',
      activeUserName: payload.memberName,
    }));
    notify('Join request sent to Admin!');
  };

  // --- Admin Multi-Device Login (Team Code + 4-Digit Admin PIN) ---
  const handleAdminPinLogin = async (payload: {
    teamCode: string;
    adminName: string;
    pin: string;
  }) => {
    const res = await verifyAdminPinInSupabase({
      teamCode: payload.teamCode,
      pin: payload.pin,
      deviceId,
      adminName: payload.adminName,
      authUser,
    });
    if (!res.ok || !res.teamCode) {
      notify(res.error || 'Admin login failed');
      return;
    }
    const pulled = await pullTeamFromSupabase(res.teamCode);
    if (pulled.error || !pulled.state) {
      notify(pulled.error || 'Team data load nahi ho saka — dubara try karein.');
      return;
    }
    const nextSession: TeamSession = {
      mode: 'active',
      teamCode: res.teamCode,
      teamName: res.teamName || pulled.state.teamName || 'Cricket Team',
      memberName: res.adminName || payload.adminName,
      role: 'admin',
    };
    hasInitialCloudPullRef.current = true;
    dirtyLocalRef.current = false;
    lastRemoteStampRef.current = pulled.state.updatedAt;
    saveTeamSession(nextSession);
    setSession(nextSession);
    setState((prev) => ({
      ...pulled.state!,
      themeMode: prev.themeMode,
      liteMotion: prev.liteMotion,
      activeUserRole: 'admin',
      activeUserName: nextSession.memberName,
    }));
    setSelectedMatchId(pulled.state.matches[0]?.id || null);
    setCloudStatus('connected');
    setPinUnlocked(true);
    setTab('team');
    notify(`Admin unlocked for ${nextSession.teamName}`);
  };

  // --- Helper: Ensure Approved Teammate Exists as Player in Squad ---
  const ensureMemberInPlayers = (
    players: Player[],
    member: TeamMember
  ): { nextPlayers: Player[]; linkedPlayerId: string } => {
    if (
      member.linkedPlayerId &&
      players.some((p) => p.id === member.linkedPlayerId)
    ) {
      return { nextPlayers: players, linkedPlayerId: member.linkedPlayerId };
    }
    const lowerName = member.name.trim().toLowerCase();
    const matchByName = players.find(
      (p) => p.name.trim().toLowerCase() === lowerName
    );
    if (matchByName) {
      return { nextPlayers: players, linkedPlayerId: matchByName.id };
    }
    const newPid = makeId('p');
    const newPlayer: Player = {
      id: newPid,
      name: member.name.trim(),
      type: 'regular',
      role: 'All-Rounder',
      avatarColor:
        member.avatarColor ||
        AVATAR_COLORS[players.length % AVATAR_COLORS.length],
      isFriend: true,
      joinedAt: new Date().toISOString().slice(0, 10),
    };
    return {
      nextPlayers: [newPlayer, ...players],
      linkedPlayerId: newPid,
    };
  };

  const handleApproveMember = (memberId: string, grantRole: FriendInviteRole) => {
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    const defaultPerms: MemberPermissions =
      grantRole === 'cashier'
        ? { collectFees: true, addExpenses: true, managePlayers: true }
        : { collectFees: false, addExpenses: false, managePlayers: false };

    let assignedPid = target.linkedPlayerId;
    if (target.userId) {
      recentDecisionLocksRef.current.set(target.userId, {
        status: 'approved',
        role: grantRole,
        expiresAt: Date.now() + 4000,
      });
    }
    updateState(
      (prev) => {
        let nextPlayers = prev.players;
        if (prev.autoAddApprovedToSquad !== false) {
          const res = ensureMemberInPlayers(prev.players, target);
          nextPlayers = res.nextPlayers;
          assignedPid = res.linkedPlayerId;
        }
        return {
          ...prev,
          players: nextPlayers,
          teamMembers: prev.teamMembers.map((m) =>
            m.id !== memberId
              ? m
              : {
                  ...m,
                  role: grantRole,
                  permissions: defaultPerms,
                  status: 'approved',
                  linkedPlayerId: assignedPid,
                }
          ),
        };
      },
      {
        action: 'Member Approved',
        detail: `${target.name} (${grantRole === 'cashier' ? 'Free Hand' : 'View Only'})`,
        accent: 'green',
      }
    );

    void syncMemberDecisionToTable({
      teamCode: state.teamCode,
      userId: target.userId,
      role: grantRole,
      permissions: defaultPerms,
      status: 'approved',
      linkedPlayerId: assignedPid,
    });

    notify(
      `${target.name} approved (${
        grantRole === 'cashier' ? 'Free Hand' : 'View Only'
      })`
    );
  };

  const handleApproveAllPending = () => {
    const pendingList = state.teamMembers.filter((m) => m.status === 'pending');
    if (pendingList.length === 0) return;
    const viewerPerms: MemberPermissions = {
      collectFees: false,
      addExpenses: false,
      managePlayers: false,
    };

    const assignedByMemberId = new Map<string, string | undefined>();
    let workingPlayers = state.players;
    for (const m of pendingList) {
      let pid = m.linkedPlayerId;
      if (state.autoAddApprovedToSquad !== false) {
        const res = ensureMemberInPlayers(workingPlayers, m);
        workingPlayers = res.nextPlayers;
        pid = res.linkedPlayerId;
      }
      assignedByMemberId.set(m.id, pid);
      if (m.userId) {
        recentDecisionLocksRef.current.set(m.userId, {
          status: 'approved',
          role: 'viewer',
          expiresAt: Date.now() + 4000,
        });
      }
    }

    updateState((prev) => {
      let nextPlayers = prev.players;
      const nextMembers = prev.teamMembers.map((m) => {
        if (m.status !== 'pending') return m;
        let pid = assignedByMemberId.get(m.id) ?? m.linkedPlayerId;
        if (prev.autoAddApprovedToSquad !== false) {
          const res = ensureMemberInPlayers(nextPlayers, m);
          nextPlayers = res.nextPlayers;
          pid = res.linkedPlayerId;
        }
        return {
          ...m,
          role: 'viewer' as const,
          permissions: viewerPerms,
          status: 'approved' as const,
          linkedPlayerId: pid,
        };
      });

      return {
        ...prev,
        players: nextPlayers,
        teamMembers: nextMembers,
      };
    });

    for (const m of pendingList) {
      void syncMemberDecisionToTable({
        teamCode: state.teamCode,
        userId: m.userId,
        role: 'viewer',
        permissions: viewerPerms,
        status: 'approved',
        linkedPlayerId: assignedByMemberId.get(m.id) ?? m.linkedPlayerId,
      });
    }

    notify(`${pendingList.length} teammates approved & added to Squad`);
  };

  const handleRejectMember = (memberId: string) => {
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    if (target.userId) {
      recentDecisionLocksRef.current.set(target.userId, {
        status: 'rejected',
        role: target.role,
        expiresAt: Date.now() + 4000,
      });
    }
    updateState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.map((m) =>
        m.id === memberId ? { ...m, status: 'rejected' } : m
      ),
    }));
    void syncMemberDecisionToTable({
      teamCode: state.teamCode,
      userId: target.userId,
      role: 'viewer',
      status: 'rejected',
    });
    notify(`${target.name} request rejected`);
  };

  const handleTogglePlayerPayment = (
    matchId: string,
    playerId: string,
    holderId: string,
    paidAmount: number,
    customFeeAmount?: number
  ) => {
    const safeAmount = Math.max(0, Math.round(paidAmount));
    const today = new Date().toISOString().slice(0, 10);
    const pName = state.players.find((p) => p.id === playerId)?.name || 'Player';
    updateState(
      (prev) => ({
        ...prev,
        matches: prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          return {
            ...m,
            updatedBy: prev.activeUserName,
            entries: m.entries.map((entry) => {
              if (entry.playerId !== playerId) return entry;
              const nextFee =
                customFeeAmount !== undefined
                  ? Math.max(0, Math.round(customFeeAmount))
                  : entry.feeAmount;
              const isPaid = safeAmount >= nextFee;
              const prevPayments =
                entry.payments && entry.payments.length > 0
                  ? entry.payments
                  : entry.paidAmount > 0 && entry.paidToHolderId
                  ? [
                      {
                        amount: entry.paidAmount,
                        holderId: entry.paidToHolderId,
                        date: entry.paidAt || today,
                      },
                    ]
                  : [];
              const nextPayments = reconcilePaymentChunks(
                prevPayments,
                safeAmount,
                holderId,
                today
              );
              const lastChunk = nextPayments[nextPayments.length - 1];
              return {
                ...entry,
                feeAmount: nextFee,
                paidAmount: safeAmount,
                status: isPaid ? 'paid' : safeAmount > 0 ? 'partial' : 'unpaid',
                paidToHolderId: lastChunk?.holderId,
                paidAt: lastChunk?.date,
                payments: nextPayments,
              };
            }),
          };
        }),
      }),
      {
        action: safeAmount > 0 ? 'Match Fee Collected' : 'Fee Reset',
        detail: pName,
        amount: safeAmount,
        accent: safeAmount > 0 ? 'green' : 'amber',
      }
    );
    notify(
      safeAmount > 0
        ? `${formatCurrency(safeAmount, state.currency)} saved`
        : 'Updated'
    );
  };

  const handleCreateMatch = (payload: {
    title: string;
    date: string;
    ground: string;
    opponent: string;
    defaultFee: number;
    selectedPlayerIds: string[];
    notes: string;
  }) => {
    const newId = makeId('m');
    const newMatch: MatchRecord = {
      id: newId,
      title: payload.title,
      date: payload.date,
      ground: payload.ground,
      opponent: payload.opponent || undefined,
      defaultFee: payload.defaultFee,
      notes: payload.notes || undefined,
      updatedBy: state.activeUserName,
      createdAt: new Date().toISOString(),
      entries: payload.selectedPlayerIds.map((pid) => ({
        playerId: pid,
        feeAmount: payload.defaultFee,
        paidAmount: 0,
        status: 'unpaid',
      })),
    };
    updateState(
      (prev) => ({
        ...prev,
        matches: [newMatch, ...prev.matches],
      }),
      {
        action: 'Match Created',
        detail: `${payload.title} (${payload.selectedPlayerIds.length} players)`,
        accent: 'sky',
      }
    );
    setSelectedMatchId(newId);
    setTab('matches');
    setShowNewMatchModal(false);
    notify(`${payload.title} added`);
  };

  const handleAddPlayerToMatch = (
    matchId: string,
    playerId: string,
    feeAmount: number
  ) => {
    updateState((prev) => ({
      ...prev,
      matches: prev.matches.map((m) => {
        if (m.id !== matchId) return m;
        if (m.entries.some((e) => e.playerId === playerId)) return m;
        return {
          ...m,
          entries: [
            ...m.entries,
            { playerId, feeAmount, paidAmount: 0, status: 'unpaid' },
          ],
        };
      }),
    }));
    notify('Player added');
  };

  const handleQuickCreateGuestInMatch = (
    matchId: string,
    name: string,
    feeAmount: number
  ) => {
    const newPlayerId = makeId('p');
    const color = AVATAR_COLORS[state.players.length % AVATAR_COLORS.length];
    updateState((prev) => ({
      ...prev,
      players: [
        ...prev.players,
        {
          id: newPlayerId,
          name,
          type: 'guest',
          role: 'All-Rounder',
          avatarColor: color,
          isFriend: false,
          joinedAt: new Date().toISOString().slice(0, 10),
        },
      ],
      matches: prev.matches.map((m) =>
        m.id !== matchId
          ? m
          : {
              ...m,
              entries: [
                ...m.entries,
                {
                  playerId: newPlayerId,
                  feeAmount,
                  paidAmount: 0,
                  status: 'unpaid',
                },
              ],
            }
      ),
    }));
    notify(`Guest "${name}" added`);
  };

  const handleAddPlayer = (payload: {
    name: string;
    nickname: string;
    type: PlayerType;
    role: PlayerRole;
    isFriend: boolean;
  }) => {
    const color = AVATAR_COLORS[state.players.length % AVATAR_COLORS.length];
    updateState(
      (prev) => ({
        ...prev,
        players: [
          {
            id: makeId('p'),
            name: payload.name,
            nickname: payload.nickname || undefined,
            type: payload.type,
            role: payload.role,
            avatarColor: color,
            isFriend: payload.isFriend,
            joinedAt: new Date().toISOString().slice(0, 10),
          },
          ...prev.players,
        ],
      }),
      {
        action: 'Player Added',
        detail: `${payload.name} (${payload.type})`,
        accent: 'green',
      }
    );
    notify(`${payload.name} added`);
  };

  const handleSettlePlayer = (
    playerId: string,
    amountToApply: number,
    holderId: string
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    updateState((prev) => {
      let remaining = amountToApply;
      const chronologicalIds = [...prev.matches]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) => m.id);

      const updatedMap = new Map<string, MatchRecord>(
        prev.matches.map((m) => [m.id, m])
      );

      for (const mId of chronologicalIds) {
        if (remaining <= 0) break;
        const match = updatedMap.get(mId);
        if (!match) continue;
        let changed = false;
        const nextEntries = match.entries.map((entry) => {
          if (entry.playerId !== playerId || remaining <= 0) return entry;
          const owed = Math.max(0, entry.feeAmount - entry.paidAmount);
          if (owed <= 0) return entry;
          const payNow = Math.min(owed, remaining);
          remaining -= payNow;
          changed = true;
          const newPaid = entry.paidAmount + payNow;
          const existingPayments =
            entry.payments && entry.payments.length > 0
              ? entry.payments
              : entry.paidAmount > 0 && entry.paidToHolderId
              ? [
                  {
                    amount: entry.paidAmount,
                    holderId: entry.paidToHolderId,
                    date: entry.paidAt || today,
                  },
                ]
              : [];
          return {
            ...entry,
            paidAmount: newPaid,
            status:
              newPaid >= entry.feeAmount
                ? ('paid' as const)
                : ('partial' as const),
            paidToHolderId: holderId,
            paidAt: today,
            payments: [
              ...existingPayments,
              { amount: payNow, holderId, date: today },
            ],
          };
        });
        if (changed) {
          updatedMap.set(mId, { ...match, entries: nextEntries });
        }
      }

      return {
        ...prev,
        matches: prev.matches.map((m) => updatedMap.get(m.id) || m),
      };
    });
    setSettlePlayerId(null);
    notify('Payment recorded');
  };

  const handleAddExpense = (payload: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    paidTo: string;
    paidFromHolderId: string;
    matchId?: string;
    date: string;
    note: string;
  }) => {
    if (!canAddExpenses) {
      notify('Admin ne Kharcha permission off rakhi hai');
      return;
    }
    const holderBalance =
      computeHolderSummaries(state).find(
        (h) => h.holder.id === payload.paidFromHolderId
      )?.balance ?? 0;
    if (payload.amount > holderBalance) {
      notify(
        `Wallet mein sirf ${formatCurrency(holderBalance, state.currency)} hain`
      );
      return;
    }
    if (!isAdminUser && state.requireExpenseApproval) {
      const pendingItem: PendingExpenseRequest = {
        id: makeId('pe'),
        title: payload.title,
        category: payload.category,
        amount: payload.amount,
        paidTo: payload.paidTo,
        paidFromHolderId: payload.paidFromHolderId,
        matchId: payload.matchId,
        date: payload.date,
        requestedUserId: authUser?.id,
        requestedBy: state.activeUserName || 'Member',
        createdAt: new Date().toISOString(),
      };
      updateState(
        (prev) => ({
          ...prev,
          pendingExpenses: [pendingItem, ...(prev.pendingExpenses ?? [])],
        }),
        {
          action: 'Kharcha Requested',
          detail: `${payload.title} · awaiting Admin approval`,
          amount: payload.amount,
          accent: 'amber',
        }
      );
      setShowNewExpenseModal(false);
      notify('Kharcha Admin approval ke liye Requests mein bhej diya!');
      return;
    }
    updateState(
      (prev) => ({
        ...prev,
        expenses: [
          {
            id: makeId('e'),
            title: payload.title,
            category: payload.category,
            amount: payload.amount,
            paidTo: payload.paidTo,
            paidFromHolderId: payload.paidFromHolderId,
            matchId: payload.matchId,
            date: payload.date,
            note: payload.note || undefined,
            updatedBy: prev.activeUserName,
            createdAt: new Date().toISOString(),
          },
          ...prev.expenses,
        ],
      }),
      {
        action: 'Kharcha Added',
        detail: `${payload.title} · ${payload.paidTo}`,
        amount: payload.amount,
        accent: 'coral',
      }
    );
    setShowNewExpenseModal(false);
    notify('Expense saved');
  };

  const handleApprovePendingExpense = (reqId: string) => {
    const req = (state.pendingExpenses ?? []).find((r) => r.id === reqId);
    if (!req) return;
    const holderBalance =
      computeHolderSummaries(state).find((h) => h.holder.id === req.paidFromHolderId)
        ?.balance ?? 0;
    if (req.amount > holderBalance) {
      notify(`Wallet mein sirf ${formatCurrency(holderBalance, state.currency)} hain`);
      return;
    }
    updateState(
      (prev) => ({
        ...prev,
        pendingExpenses: (prev.pendingExpenses ?? []).filter((r) => r.id !== reqId),
        expenses: [
          {
            id: makeId('e'),
            title: req.title,
            category: req.category,
            amount: req.amount,
            paidTo: req.paidTo,
            paidFromHolderId: req.paidFromHolderId,
            matchId: req.matchId,
            date: req.date,
            updatedBy: req.requestedBy,
            createdAt: new Date().toISOString(),
          },
          ...prev.expenses,
        ],
      }),
      {
        action: 'Kharcha Approved',
        detail: `${req.title} (by ${req.requestedBy})`,
        amount: req.amount,
        accent: 'green',
      }
    );
    notify(`Approved: ${req.title}`);
  };

  const handleRejectPendingExpense = (reqId: string) => {
    const req = (state.pendingExpenses ?? []).find((r) => r.id === reqId);
    if (!req) return;
    updateState(
      (prev) => ({
        ...prev,
        pendingExpenses: (prev.pendingExpenses ?? []).filter((r) => r.id !== reqId),
      }),
      {
        action: 'Kharcha Rejected',
        detail: `${req.title} (by ${req.requestedBy})`,
        amount: req.amount,
        accent: 'coral',
      }
    );
    notify(`Rejected: ${req.title}`);
  };

  const handleAddMoney = (payload: {
    holderId: string;
    amount: number;
    note: string;
    date: string;
  }) => {
    const hName =
      state.holders.find((h) => h.id === payload.holderId)?.name || 'Wallet';
    updateState(
      (prev) => ({
        ...prev,
        deposits: [
          {
            id: makeId('d'),
            holderId: payload.holderId,
            amount: payload.amount,
            note: payload.note,
            date: payload.date,
            updatedBy: prev.activeUserName,
            createdAt: new Date().toISOString(),
          },
          ...(prev.deposits ?? []),
        ],
      }),
      {
        action: 'Money Added',
        detail: hName,
        amount: payload.amount,
        accent: 'green',
      }
    );
    setAddMoneyHolderId(null);
    notify(`${formatCurrency(payload.amount, state.currency)} added`);
  };

  const handleTransfer = (payload: {
    fromHolderId: string;
    toHolderId: string;
    amount: number;
    note: string;
    date: string;
  }) => {
    const fromBalance =
      computeHolderSummaries(state).find(
        (h) => h.holder.id === payload.fromHolderId
      )?.balance ?? 0;
    if (payload.amount > fromBalance) {
      notify(
        `Wallet mein sirf ${formatCurrency(fromBalance, state.currency)} hain`
      );
      return;
    }
    const fromName =
      state.holders.find((h) => h.id === payload.fromHolderId)?.name || 'Wallet';
    const toName =
      state.holders.find((h) => h.id === payload.toHolderId)?.name || 'Wallet';
    updateState(
      (prev) => ({
        ...prev,
        transfers: [
          {
            id: makeId('t'),
            fromHolderId: payload.fromHolderId,
            toHolderId: payload.toHolderId,
            amount: payload.amount,
            note: payload.note,
            date: payload.date,
            updatedBy: prev.activeUserName,
            createdAt: new Date().toISOString(),
          },
          ...prev.transfers,
        ],
      }),
      {
        action: 'Move Paisa',
        detail: `${fromName} → ${toName}`,
        amount: payload.amount,
        accent: 'sky',
      }
    );
    setShowTransferModal(false);
    notify('Transfer saved');
  };

  const handleAddHolder = (payload: {
    name: string;
    ownerName: string;
    holderType: HolderType;
    note: string;
  }) => {
    const color = AVATAR_COLORS[state.holders.length % AVATAR_COLORS.length];
    updateState((prev) => ({
      ...prev,
      holders: [
        ...prev.holders,
        {
          id: makeId('h'),
          name: payload.name,
          ownerName: payload.ownerName,
          holderType: payload.holderType,
          color,
          note: payload.note || undefined,
        },
      ],
    }));
    notify(`Holder "${payload.name}" added`);
  };

  const handleShareWhatsApp = async (match?: MatchRecord) => {
    const text = generateWhatsAppSummary(state, match);
    const ok = await copyToClipboardSafe(text);
    notify(ok ? 'WhatsApp report copied' : 'Summary ready');
  };

  const toggleThemeOnly = () => {
    setState((prev) => ({
      ...prev,
      themeMode: prev.themeMode === 'balanced' ? 'daylight' : 'balanced',
    }));
  };

  const isTeamActive = isShowcaseMode || session.mode === 'active';
  const isChatCurrentlyVisible =
    isTeamActive && tab === 'team' && teamSubView === 'chat' && !isPageHidden;

  const unreadChatMessages = useMemo(
    () =>
      isTeamActive && !isChatCurrentlyVisible
        ? getUnreadChatMessages(
            state.chatMessages ?? [],
            chatSeen,
            authUser?.id,
            deviceId
          )
        : [],
    [
      isTeamActive,
      isChatCurrentlyVisible,
      state.chatMessages,
      chatSeen,
      authUser?.id,
      deviceId,
    ]
  );
  const unreadChatCount = unreadChatMessages.length;

  // Hydrate multi-device chat_last_seen_at from Supabase once per team/user
  useEffect(() => {
    if (isShowcaseMode || !state.teamCode || !authUser?.id || !chatScopeKey) return;
    let cancelled = false;
    void fetchMyChatLastSeen(state.teamCode, authUser.id).then((remoteSeenAt) => {
      if (cancelled || !remoteSeenAt) return;
      const prevSeen = chatSeenRef.current;
      if (prevSeen.lastSeenAt && remoteSeenAt <= prevSeen.lastSeenAt) return;
      const merged: ChatSeenState = {
        lastSeenAt: remoteSeenAt,
        seenIds: prevSeen.seenIds,
      };
      chatSeenRef.current = merged;
      setChatSeenByScope((prev) => ({ ...prev, [chatScopeKey]: merged }));
      saveChatSeen(state.teamCode, chatUserKey, merged);
    });
    return () => {
      cancelled = true;
    };
  }, [isShowcaseMode, state.teamCode, authUser?.id, chatScopeKey, chatUserKey]);

  // Persist advanced seen watermark to localStorage + Supabase while viewing Chat
  useEffect(() => {
    if (!isChatCurrentlyVisible || isShowcaseMode || !state.teamCode) return;
    const nextSeen = advanceChatSeen(chatSeenRef.current, state.chatMessages ?? []);
    if (nextSeen !== chatSeenRef.current) {
      chatSeenRef.current = nextSeen;
      saveChatSeen(state.teamCode, chatUserKey, nextSeen);
      if (authUser?.id && nextSeen.lastSeenAt) {
        void markTeamChatSeenInSupabase(state.teamCode, nextSeen.lastSeenAt);
      }
    }
  }, [isChatCurrentlyVisible, isShowcaseMode, state.teamCode, chatUserKey, authUser?.id, state.chatMessages]);

  // WhatsApp-style single grouped chat notification derived from live unread messages
  const latestUnreadChat =
    unreadChatMessages.length > 0
      ? unreadChatMessages[unreadChatMessages.length - 1]
      : null;

  const activeChatNotification: AppNotification | null = useMemo(() => {
    if (!latestUnreadChat || isChatCurrentlyVisible) return null;
    const isSameSummary =
      chatNotifState?.latestId === latestUnreadChat.id &&
      chatNotifState?.count === unreadChatMessages.length;
    if (isSameSummary && chatNotifState.mode === 'cleared') return null;

    const count = unreadChatMessages.length;
    return {
      id: 'notif-chat-group',
      kind: 'chat',
      tab: 'team',
      teamSubView: 'chat',
      accent: 'sky',
      title:
        count === 1
          ? `New message from ${latestUnreadChat.senderName}`
          : `${count} unread messages`,
      body:
        count === 1
          ? latestUnreadChat.text
          : `${latestUnreadChat.senderName}: ${latestUnreadChat.text}`,
      read: Boolean(isSameSummary && chatNotifState.mode === 'read'),
      createdAt: latestUnreadChat.createdAt,
    };
  }, [latestUnreadChat, isChatCurrentlyVisible, unreadChatMessages.length, chatNotifState]);

  const visibleNotifications = useMemo(
    () =>
      activeChatNotification
        ? [activeChatNotification, ...notifications]
        : notifications,
    [activeChatNotification, notifications]
  );

  const handleRefreshPendingStatus = async () => {
    if (!session.teamCode) return;
    const res = await checkMyMembershipStatus(session.teamCode, deviceId, authUser?.id);
    if (res.status === 'approved') {
      const pulled = await pullTeamFromSupabase(session.teamCode);
      if (pulled.error || !pulled.state) {
        notify(pulled.error || 'Approved! Team data load karne ke liye Refresh dabayein.');
        return;
      }
      const nextSess: TeamSession = {
        mode: 'active',
        teamCode: session.teamCode,
        teamName: pulled.state.teamName,
        memberName: res.memberName || session.memberName,
        role: res.role,
      };
      hasInitialCloudPullRef.current = true;
      dirtyLocalRef.current = false;
      lastRemoteStampRef.current = pulled.state.updatedAt;
      saveTeamSession(nextSess);
      setSession(nextSess);
      setState((prev) => ({
        ...pulled.state!,
        themeMode: prev.themeMode,
        liteMotion: prev.liteMotion,
        activeUserRole: res.role,
        activeUserName: nextSess.memberName,
      }));
      setSelectedMatchId(pulled.state.matches[0]?.id || null);
      setCloudStatus('connected');
      notify(`Approved! Welcome to ${pulled.state.teamName}`);
    } else if (res.status === 'rejected') {
      const rej: TeamSession = { ...session, mode: 'rejected' };
      saveTeamSession(rej);
      setSession(rej);
      notify('Request was rejected by Admin');
    } else {
      notify('Still waiting for Admin approval...');
    }
  };

  const handleLeaveOrResetSession = () => {
    clearTeamSession();
    hasInitialCloudPullRef.current = false;
    dirtyLocalRef.current = false;
    lastRemoteStampRef.current = '';
    lastLocalMutationStampRef.current = '';
    // Rotate local deviceId when leaving so if user tests Join Team on the same browser it submits a fresh pending request
    setDeviceId(rotateDeviceId());
    setSession({
      mode: 'unset',
      teamCode: '',
      teamName: '',
      memberName: '',
      role: 'viewer',
    });
    setState((prev) => ({
      ...createFreshTeamState(),
      themeMode: prev.themeMode,
      liteMotion: prev.liteMotion,
    }));
    setSelectedMatchId(null);
    setPinUnlocked(false);
    setTeamSubView('manage');
    setUnreadDivider(null);
    setChatNotifState(null);
    setTab('team');
  };

  const handleRefreshTeamRequests = async () => {
    if (!state.teamCode || isShowcaseMode) return;
    const res = await pullTeamFromSupabase(state.teamCode);
    if (res.error || !res.state) {
      if (res.error) notify(res.error);
      return;
    }
    hasInitialCloudPullRef.current = true;
    setCloudStatus('connected');

    const nowMs = Date.now();
    for (const [uid, lock] of recentDecisionLocksRef.current.entries()) {
      if (lock.expiresAt <= nowMs) {
        recentDecisionLocksRef.current.delete(uid);
      }
    }

    const remoteMembers = (res.state.teamMembers || []).map((m) => {
      const lock = m.userId ? recentDecisionLocksRef.current.get(m.userId) : undefined;
      return lock ? { ...m, status: lock.status, role: lock.role } : m;
    });

    // Never wipe unsaved local mutations during a background requests refresh
    if (
      dirtyLocalRef.current &&
      (!lastRemoteStampRef.current ||
        !res.state.updatedAt ||
        res.state.updatedAt <= lastRemoteStampRef.current)
    ) {
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers,
        chatMessages: res.state!.chatMessages
          ? mergeAuthoritativeChat(
              prev.chatMessages ?? [],
              res.state!.chatMessages,
              inFlightChatIdsRef.current
            )
          : prev.chatMessages ?? [],
      }));
      return;
    }

    dirtyLocalRef.current = false;
    lastRemoteStampRef.current = res.state.updatedAt;
    setState((prev) => ({
      ...res.state!,
      teamMembers: remoteMembers,
      chatMessages: res.state!.chatMessages
        ? mergeAuthoritativeChat(
            prev.chatMessages ?? [],
            res.state!.chatMessages,
            inFlightChatIdsRef.current
          )
        : prev.chatMessages ?? [],
      themeMode: prev.themeMode,
      liteMotion: prev.liteMotion,
      activeUserRole: prev.activeUserRole,
      activeUserName: prev.activeUserName,
    }));
  };

  const navItems: { key: TabKey; label: string; icon: typeof Home; badge?: number }[] = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'matches', label: 'Matches', icon: CalendarDays },
    { key: 'players', label: 'Squad', icon: Users },
    { key: 'finance', label: 'Paisa', icon: Wallet },
    {
      key: 'team',
      label: 'Team',
      icon: Shield,
      badge: isTeamActive ? pendingRequestsCount + unreadChatCount : 0,
    },
  ];

  return (
    <div className={`app-shell ${state.liteMotion ? 'lite-motion' : ''}`}>
      {/* Minimal Top Bar */}
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand-lockup">
            <PitchBrandIcon size={36} />
            <div className="brand-text">
              <div className="brand-title">
                {isTeamActive ? state.teamName : 'Match Wallet'}
              </div>
              <div className="brand-sub">
                {isTeamActive ? (
                  <span title={cloudStatus === 'connected' ? 'Live Cloud Sync' : 'Local / Syncing'}>
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        padding: 0,
                        border: 'none',
                        borderRadius: '50%',
                        backgroundColor:
                          cloudStatus === 'connected'
                            ? 'var(--fill-green)'
                            : 'var(--fill-amber)',
                      }}
                    />
                    {formatCurrency(totals.currentVaultBalance, state.currency)}
                    {cloudStatus === 'connected' ? ' · Live' : ''}
                  </span>
                ) : (
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    {session.mode === 'pending'
                      ? 'Pending Approval'
                      : 'Create or Join Team'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="top-actions">
            {isTeamActive && state.activeUserRole === 'cashier' && (
              <span className="badge badge-sky">
                <Edit3 size={12} /> Editor
              </span>
            )}
            {isTeamActive && state.activeUserRole === 'viewer' && (
              <span className="badge badge-sky">
                <Eye size={12} /> View
              </span>
            )}
            {isTeamActive && (
              <button
                type="button"
                className="btn btn-icon"
                title="Search (Ctrl+K)"
                aria-label="Global Search"
                onClick={() => setShowSearchModal(true)}
              >
                <Search size={17} />
              </button>
            )}
            {isTeamActive && (
              <button
                type="button"
                className="btn btn-icon"
                style={{ position: 'relative' }}
                title="Notifications"
                aria-label="Notifications"
                onClick={() => setShowNotificationsModal(true)}
              >
                <Bell size={17} />
                {(visibleNotifications.some((n) => !n.read) || pendingRequestsCount > 0) && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 7,
                      right: 7,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: '#f43f5e',
                    }}
                  />
                )}
              </button>
            )}
            {isTeamActive && hasAdminPin && state.activeUserRole === 'admin' && (
              <button
                type="button"
                className="btn btn-icon"
                title={pinUnlocked ? 'Lock Admin PIN' : 'Unlock Admin PIN'}
                aria-label={pinUnlocked ? 'Lock Admin PIN' : 'Unlock Admin PIN'}
                onClick={() => {
                  if (pinUnlocked) {
                    setPinUnlocked(false);
                    notify('Admin PIN locked');
                  } else {
                    pendingPinActionRef.current = null;
                    setShowPinModal(true);
                  }
                }}
              >
                {pinUnlocked ? (
                  <Unlock size={17} style={{ color: 'var(--accent-green)' }} />
                ) : (
                  <Lock size={17} style={{ color: 'var(--accent-amber)' }} />
                )}
              </button>
            )}
            <button
              type="button"
              className="btn btn-icon"
              title="Animation Mode"
              aria-label="Toggle Lite Motion"
              onClick={() => {
                updateState((prev) => ({
                  ...prev,
                  liteMotion: !prev.liteMotion,
                }));
                notify(state.liteMotion ? 'Animations ON' : 'Lite Mode ON');
              }}
            >
              <Zap
                size={17}
                style={{
                  color: state.liteMotion
                    ? 'var(--accent-amber)'
                    : 'var(--accent-green)',
                }}
              />
            </button>
            <button
              type="button"
              className="btn btn-icon"
              title="Theme Switch"
              aria-label="Toggle Balanced Theme"
              onClick={toggleThemeOnly}
            >
              {state.themeMode === 'balanced' ? (
                <Sun size={18} style={{ color: 'var(--accent-amber)' }} />
              ) : (
                <SunMoon size={18} style={{ color: 'var(--accent-sky)' }} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="app-container">
        <Suspense fallback={<DashboardSkeleton />}>
        {!isTeamActive && tab !== 'team' ? (
          <PreTeamGuide
            tab={tab}
            session={session}
            authUser={authUser}
            onOpenTeam={() => setTab('team')}
          />
        ) : isInitialCloudLoading && tab !== 'team' ? (
          <DashboardSkeleton />
        ) : (
          <>
        {tab === 'home' && (
          <OverviewTab
            state={state}
            canEdit={canEdit}
            onNavigate={(nextTab) => setTab(nextTab)}
            onOpenNewMatch={() => {
              if (!canCollectFees) {
                notify('Admin ne Match/Fees permission off rakhi hai');
                return;
              }
              setShowNewMatchModal(true);
            }}
            onOpenNewExpense={() => {
              if (!canAddExpenses) {
                notify('Admin ne Kharcha permission off rakhi hai');
                return;
              }
              setShowNewExpenseModal(true);
            }}
            onOpenTransfer={() => {
              if (!canAddExpenses) {
                notify('Admin ne Paisa permission off rakhi hai');
                return;
              }
              setShowTransferModal(true);
            }}
            onOpenSettlePlayer={(pid) => {
              if (!canCollectFees) {
                notify('Admin ne Fees permission off rakhi hai');
                return;
              }
              setSettlePlayerId(pid);
            }}
            onOpenMatchDetail={(mid) => {
              setSelectedMatchId(mid);
              setTab('matches');
            }}
            onOpenExport={() => setShowExportModal(true)}
            onOpenActivityLogs={() => setShowLogsModal(true)}
            onShareWhatsApp={handleShareWhatsApp}
          />
        )}

        {tab === 'matches' && (
          <MatchesTab
            state={state}
            canEdit={canCollectFees}
            selectedMatchId={selectedMatchId}
            onSelectMatch={setSelectedMatchId}
            onOpenNewMatch={() => setShowNewMatchModal(true)}
            onTogglePlayerPayment={handleTogglePlayerPayment}
            onRemovePlayerFromMatch={(mid, pid) => {
              const prevMatches = state.matches;
              updateState(
                (prev) => ({
                  ...prev,
                  matches: prev.matches.map((m) =>
                    m.id !== mid
                      ? m
                      : {
                          ...m,
                          entries: m.entries.filter(
                            (e) => e.playerId !== pid || e.paidAmount > 0
                          ),
                        }
                  ),
                }),
                {
                  action: 'Removed from match',
                  detail: 'Unpaid player entry removed',
                  accent: 'amber',
                }
              );
              notify('Removed from match', () => {
                updateState((prev) => ({ ...prev, matches: prevMatches }));
                notify('Restored!');
              });
            }}
            onAddPlayerToMatch={handleAddPlayerToMatch}
            onQuickCreateGuestInMatch={handleQuickCreateGuestInMatch}
            onDeleteMatch={(mid) => {
              const target = state.matches.find((m) => m.id === mid);
              if (!target) return;
              setConfirmState({
                title: `Delete ${target.title}?`,
                message: 'Match aur uski fee entries remove ho jayengi (Undo available).',
                confirmLabel: 'Delete Match',
                action: () =>
                  requireOwnerPin(() => {
                    const snapshot = state.matches;
                    updateState(
                      (prev) => ({
                        ...prev,
                        matches: prev.matches.filter((m) => m.id !== mid),
                      }),
                      {
                        action: 'Match Deleted',
                        detail: target.title,
                        accent: 'coral',
                      }
                    );
                    notify('Match deleted', () => {
                      updateState((prev) => ({ ...prev, matches: snapshot }));
                      notify('Match restored!');
                    });
                  }),
              });
            }}
            onShareWhatsApp={handleShareWhatsApp}
          />
        )}

        {tab === 'players' && (
          <PlayersTab
            state={state}
            canEdit={canManagePlayers}
            activeUserName={state.activeUserName}
            linkedPlayerId={myMemberRecord?.linkedPlayerId}
            onAddPlayer={handleAddPlayer}
            onTogglePlayerType={(pid) => {
              updateState((prev) => ({
                ...prev,
                players: prev.players.map((p) =>
                  p.id !== pid
                    ? p
                    : { ...p, type: p.type === 'regular' ? 'guest' : 'regular' }
                ),
              }));
              notify('Player updated');
            }}
            onEditPlayer={(pid, payload) => {
              updateState((prev) => ({
                ...prev,
                players: prev.players.map((p) =>
                  p.id !== pid
                    ? p
                    : {
                        ...p,
                        name: payload.name,
                        role: payload.role,
                        type: payload.type,
                      }
                ),
              }));
              notify('Player saved');
            }}
            onRemovePlayer={(pid) =>
              requireOwnerPin(() => {
                const target = state.players.find((p) => p.id === pid);
                const removedName = target?.name || 'Player';
                updateState((prev) => ({
                  ...prev,
                  players: prev.players.filter((p) => p.id !== pid),
                  matches: prev.matches.map((m) => ({
                    ...m,
                    entries: m.entries
                      .filter((e) => e.playerId !== pid || e.paidAmount > 0)
                      .map((e) =>
                        e.playerId !== pid
                          ? e
                          : {
                              ...e,
                              playerName: e.playerName || removedName,
                              feeAmount: e.paidAmount,
                              status: 'paid' as const,
                            }
                      ),
                  })),
                }));
                notify(`${removedName} removed`);
              })
            }
            onOpenSettlePlayer={(pid) => setSettlePlayerId(pid)}
          />
        )}

        {tab === 'finance' && (
          <FinanceTab
            state={state}
            canEdit={canAddExpenses}
            onOpenNewExpense={() => setShowNewExpenseModal(true)}
            onOpenTransfer={() => setShowTransferModal(true)}
            onOpenAddMoney={(hid) => setAddMoneyHolderId(hid)}
            onAddHolder={handleAddHolder}
            onDeleteHolder={(hid) => {
              const target = state.holders.find((h) => h.id === hid);
              if (!target) return;
              const bal =
                computeHolderSummaries(state).find(
                  (h) => h.holder.id === hid
                )?.balance ?? 0;
              if (bal !== 0) {
                notify(
                  `Pehle is wallet ka Rs. ${bal.toLocaleString('en-PK')} balance transfer/zero karein`
                );
                return;
              }
              setConfirmState({
                title: `Delete "${target.name}"?`,
                message: 'Yeh wallet remove ho jayega.',
                confirmLabel: 'Remove Wallet',
                action: () =>
                  requireOwnerPin(() => {
                    const snapshot = state.holders;
                    updateState(
                      (prev) => ({
                        ...prev,
                        holders: prev.holders.filter((h) => h.id !== hid),
                      }),
                      {
                        action: 'Wallet Removed',
                        detail: target.name,
                        accent: 'coral',
                      }
                    );
                    notify('Wallet removed', () => {
                      updateState((prev) => ({ ...prev, holders: snapshot }));
                      notify('Wallet restored!');
                    });
                  }),
              });
            }}
            onDeleteDeposit={(did) => {
              const dep = (state.deposits ?? []).find((d) => d.id === did);
              if (!dep) return;
              const bal =
                computeHolderSummaries(state).find(
                  (h) => h.holder.id === dep.holderId
                )?.balance ?? 0;
              if (bal < dep.amount) {
                notify('Pehle is wallet ka kharcha/transfer adjust karein');
                return;
              }
              const snapshot = state.deposits ?? [];
              updateState(
                (prev) => ({
                  ...prev,
                  deposits: (prev.deposits ?? []).filter((d) => d.id !== did),
                }),
                {
                  action: 'Deposit Deleted',
                  detail: dep.note || 'Added Money',
                  amount: dep.amount,
                  accent: 'coral',
                }
              );
              notify('Deposit removed', () => {
                updateState((prev) => ({ ...prev, deposits: snapshot }));
                notify('Deposit restored!');
              });
            }}
            onDeleteTransfer={(tid) => {
              const tr = state.transfers.find((t) => t.id === tid);
              if (!tr) return;
              const toBal =
                computeHolderSummaries(state).find(
                  (h) => h.holder.id === tr.toHolderId
                )?.balance ?? 0;
              if (toBal < tr.amount) {
                notify('Target wallet mein balance kam hai');
                return;
              }
              const snapshot = state.transfers;
              updateState(
                (prev) => ({
                  ...prev,
                  transfers: prev.transfers.filter((t) => t.id !== tid),
                }),
                {
                  action: 'Handover Deleted',
                  detail: tr.note || 'Wallet transfer',
                  amount: tr.amount,
                  accent: 'amber',
                }
              );
              notify('Handover removed', () => {
                updateState((prev) => ({ ...prev, transfers: snapshot }));
                notify('Handover restored!');
              });
            }}
            onEditExpense={(eid, payload) => {
              const orig = state.expenses.find((e) => e.id === eid);
              if (!orig) return;
              const targetBal =
                computeHolderSummaries(state).find(
                  (h) => h.holder.id === payload.paidFromHolderId
                )?.balance ?? 0;
              const maxAvail =
                targetBal +
                (payload.paidFromHolderId === orig.paidFromHolderId
                  ? orig.amount
                  : 0);
              if (payload.amount > maxAvail) {
                notify(
                  `Max available: ${formatCurrency(maxAvail, state.currency)}`
                );
                return;
              }
              const snapshot = state.expenses;
              updateState(
                (prev) => ({
                  ...prev,
                  expenses: prev.expenses.map((e) =>
                    e.id !== eid
                      ? e
                      : {
                          ...e,
                          title: payload.title,
                          category: payload.category,
                          amount: payload.amount,
                          paidTo: payload.paidTo,
                          paidFromHolderId: payload.paidFromHolderId,
                          date: payload.date,
                          updatedBy: prev.activeUserName,
                        }
                  ),
                }),
                {
                  action: 'Kharcha Edited',
                  detail: payload.title,
                  amount: payload.amount,
                  accent: 'sky',
                }
              );
              notify('Kharcha updated', () => {
                updateState((prev) => ({ ...prev, expenses: snapshot }));
                notify('Edit undone!');
              });
            }}
            onDeleteExpense={(eid) => {
              const target = state.expenses.find((e) => e.id === eid);
              if (!target) return;
              const snapshot = state.expenses;
              updateState(
                (prev) => ({
                  ...prev,
                  expenses: prev.expenses.filter((e) => e.id !== eid),
                }),
                {
                  action: 'Kharcha Deleted',
                  detail: target.title,
                  amount: target.amount,
                  accent: 'coral',
                }
              );
              notify(`"${target.title}" removed`, () => {
                updateState((prev) => ({ ...prev, expenses: snapshot }));
                notify('Kharcha restored!');
              });
            }}
          />
        )}
          </>
        )}

        {tab === 'team' && (
          <TeamTab
            key={`${session.mode}-${state.teamCode}`}
            state={state}
            sessionMode={isShowcaseMode ? 'active' : session.mode}
            authUser={authUser}
            supabaseConfigured={isSupabaseConfigured}
            pendingMeta={
              session.mode === 'pending' || session.mode === 'rejected'
                ? {
                    teamCode: session.teamCode,
                    teamName: session.teamName,
                    memberName: session.memberName,
                  }
                : undefined
            }
            prefilledCode={prefilledCode}
            currentDeviceId={deviceId}
            pinUnlocked={pinUnlocked}
            activeSubView={teamSubView}
            onChangeSubView={handleChangeTeamSubView}
            unreadChatCount={isTeamActive ? unreadChatCount : 0}
            unreadDivider={unreadDivider}
            onSignIn={signInWithEmailPassword}
            onSignUp={signUpWithEmailPassword}
            onVerifyOtp={verifyEmailSignupOtp}
            onResendOtp={resendEmailSignupOtp}
            onSignOut={async () => {
              await signOutAuth();
              setAuthUser(null);
              notify('Cloud account signed out');
            }}
            onCreateTeam={handleCreateNewTeam}
            onJoinTeam={handleJoinExistingTeam}
            onAdminLogin={handleAdminPinLogin}
            onRefreshPending={handleRefreshPendingStatus}
            onRefreshTeamRequests={handleRefreshTeamRequests}
            onCancelPendingOrLeaveTeam={handleLeaveOrResetSession}
            onRequestUnlockPin={() => {
              pendingPinActionRef.current = null;
              setShowPinModal(true);
            }}
            onLockPinNow={() => {
              setPinUnlocked(false);
              notify('Admin PIN locked');
            }}
            onSetOwnerPin={async (pin) => {
              if (!isShowcaseMode && state.teamCode) {
                const res = await setAdminPinInSupabase(state.teamCode, pin);
                if (!res.ok) {
                  notify(res.error || 'Could not update Admin PIN');
                  return;
                }
              }
              const nextHash = pin ? await hashAdminPin(pin) : undefined;
              updateState((prev) => ({
                ...prev,
                hasAdminPin: Boolean(pin),
                ownerPinHash: nextHash,
              }));
              setPinUnlocked(Boolean(pin));
              notify(pin ? '4-Digit Admin PIN set!' : 'PIN removed');
            }}
            onToggleJoinLocked={(locked) => {
              updateState((prev) => ({ ...prev, joinLocked: locked }));
              notify(locked ? 'New join requests locked' : 'Join requests open');
            }}
            onToggleAutoSquad={(enabled) => {
              updateState((prev) => ({ ...prev, autoAddApprovedToSquad: enabled }));
              notify(
                enabled
                  ? 'Auto-add to Squad enabled'
                  : 'Auto-add to Squad turned off'
              );
            }}
            onToggleRequireExpenseApproval={(enabled) => {
              updateState((prev) => ({ ...prev, requireExpenseApproval: enabled }));
              notify(
                enabled
                  ? 'Kharcha approval workflow ON'
                  : 'Kharcha approval workflow OFF'
              );
            }}
            onApproveMember={handleApproveMember}
            onApproveAllPending={handleApproveAllPending}
            onRejectMember={handleRejectMember}
            onChangeMemberRole={(memberId, role) =>
              requireOwnerPin(() => {
                const target = state.teamMembers.find((m) => m.id === memberId);
                const nextPerms: MemberPermissions =
                  role === 'cashier'
                    ? target?.permissions ?? {
                        collectFees: true,
                        addExpenses: true,
                        managePlayers: true,
                      }
                    : { collectFees: false, addExpenses: false, managePlayers: false };
                updateState((prev) => ({
                  ...prev,
                  teamMembers: prev.teamMembers.map((m) =>
                    m.id === memberId ? { ...m, role, permissions: nextPerms } : m
                  ),
                }));
                if (target) {
                  void syncMemberDecisionToTable({
                    teamCode: state.teamCode,
                    userId: target.userId,
                    role,
                    permissions: nextPerms,
                    status: 'approved',
                    linkedPlayerId: target.linkedPlayerId,
                  });
                }
                notify(
                  `Updated to ${role === 'cashier' ? 'Free Hand' : 'View Only'}`
                );
              })
            }
            onUpdateMemberPermissions={(memberId, perms) => {
              const target = state.teamMembers.find((m) => m.id === memberId);
              if (!target) return;
              updateState((prev) => ({
                ...prev,
                teamMembers: prev.teamMembers.map((m) =>
                  m.id === memberId ? { ...m, permissions: perms } : m
                ),
              }));
              void syncMemberDecisionToTable({
                teamCode: state.teamCode,
                userId: target.userId,
                role: target.role,
                permissions: perms,
                status: 'approved',
                linkedPlayerId: target.linkedPlayerId,
              });
              notify(`${target.name} permissions updated`);
            }}
            onRemoveMember={(memberId) =>
              requireOwnerPin(() => {
                const target = state.teamMembers.find((m) => m.id === memberId);
                updateState((prev) => ({
                  ...prev,
                  teamMembers: prev.teamMembers.filter(
                    (m) => m.id !== memberId || m.role === 'admin'
                  ),
                }));
                if (target) {
                  void syncMemberDecisionToTable({
                    teamCode: state.teamCode,
                    userId: target.userId,
                    role: 'viewer',
                    status: 'removed',
                  });
                }
                notify('Teammate removed');
              })
            }
            onApprovePendingExpense={handleApprovePendingExpense}
            onRejectPendingExpense={handleRejectPendingExpense}
            onAddMemberToSquad={(member) => {
              updateState((prev) => {
                const res = ensureMemberInPlayers(prev.players, member);
                return {
                  ...prev,
                  players: res.nextPlayers,
                  teamMembers: prev.teamMembers.map((m) =>
                    m.id === member.id
                      ? { ...m, linkedPlayerId: res.linkedPlayerId }
                      : m
                  ),
                };
              });
              notify(`${member.name} added to Squad`);
            }}
            onSendChatMessage={(text) => {
              const cleanText = text.trim();
              if (!cleanText) return;
              const meMember = state.teamMembers.find(
                (m) =>
                  (authUser?.id && m.userId === authUser.id) ||
                  m.deviceId === deviceId
              );
              const newMsg: TeamChatMessage = {
                id: `msg-${deviceId.slice(-6)}-${Date.now().toString(36)}-${Math.random()
                  .toString(36)
                  .slice(2, 6)}`,
                senderUserId: authUser?.id,
                senderDeviceId: deviceId,
                senderName: meMember?.name || state.activeUserName || 'Player',
                senderRole: state.activeUserRole,
                avatarColor: meMember?.avatarColor || AVATAR_COLORS[0],
                text: cleanText,
                createdAt: new Date().toISOString(),
              };
              const nextChat = mergeUniqueChatMessages(state.chatMessages ?? [], [
                newMsg,
              ]);
              inFlightChatIdsRef.current.add(newMsg.id);
              setState((prev) => ({
                ...prev,
                chatMessages: mergeUniqueChatMessages(prev.chatMessages ?? [], [
                  newMsg,
                ]),
              }));
              commitChatSeen(nextChat, false);
              if (!isShowcaseMode && state.teamCode) {
                void sendTeamChatMessageInSupabase(state.teamCode, newMsg).then((res) => {
                  inFlightChatIdsRef.current.delete(newMsg.id);
                  if (!res.ok) {
                    setState((prev) => ({
                      ...prev,
                      chatMessages: mergeUniqueChatMessages(
                        prev.chatMessages ?? [],
                        [],
                        newMsg.id
                      ),
                    }));
                    notify(res.error || 'Message save nahi ho saka.');
                  }
                });
              } else {
                inFlightChatIdsRef.current.delete(newMsg.id);
              }
            }}
            onEditChatMessage={(messageId, nextText) => {
              const clean = nextText.trim();
              if (!clean) return;
              const existing = (state.chatMessages ?? []).find((m) => m.id === messageId);
              if (!existing) return;
              const canEditThis =
                isChatMessageFromUser(existing, authUser?.id, deviceId) || isAdminUser;
              if (!canEditThis) {
                notify('Sirf apna message ya Admin koi bhi message edit kar sakta hai.');
                return;
              }
              const updatedMsg: TeamChatMessage = {
                ...existing,
                text: clean,
                editedAt: new Date().toISOString(),
              };
              inFlightChatIdsRef.current.add(messageId);
              setState((prev) => ({
                ...prev,
                chatMessages: (prev.chatMessages ?? []).map((m) =>
                  m.id === messageId ? updatedMsg : m
                ),
              }));
              if (!isShowcaseMode && state.teamCode) {
                void editTeamChatMessageInSupabase(state.teamCode, updatedMsg).then((res) => {
                  inFlightChatIdsRef.current.delete(messageId);
                  if (!res.ok) {
                    setState((prev) => ({
                      ...prev,
                      chatMessages: (prev.chatMessages ?? []).map((m) =>
                        m.id === messageId ? existing : m
                      ),
                    }));
                    notify(res.error || 'Message edit nahi ho saka.');
                  }
                });
              } else {
                inFlightChatIdsRef.current.delete(messageId);
              }
            }}
            onReportChatMessage={(messageId) => {
              const existing = (state.chatMessages ?? []).find((m) => m.id === messageId);
              if (!existing) return;
              const reporterId = authUser?.id || deviceId;
              const prevReports = existing.reportedBy ?? [];
              if (prevReports.includes(reporterId)) return;
              const updatedMsg: TeamChatMessage = {
                ...existing,
                reportedBy: [...prevReports, reporterId],
              };
              inFlightChatIdsRef.current.add(messageId);
              setState((prev) => ({
                ...prev,
                chatMessages: (prev.chatMessages ?? []).map((m) =>
                  m.id === messageId ? updatedMsg : m
                ),
              }));
              if (!isShowcaseMode && state.teamCode) {
                void reportTeamChatMessageInSupabase(state.teamCode, messageId).then((res) => {
                  inFlightChatIdsRef.current.delete(messageId);
                  if (!res.ok) {
                    setState((prev) => ({
                      ...prev,
                      chatMessages: (prev.chatMessages ?? []).map((m) =>
                        m.id === messageId ? existing : m
                      ),
                    }));
                    notify(res.error || 'Message report nahi ho saka.');
                    return;
                  }
                  if (res.reportedBy) {
                    setState((prev) => ({
                      ...prev,
                      chatMessages: (prev.chatMessages ?? []).map((m) =>
                        m.id === messageId
                          ? { ...m, reportedBy: res.reportedBy }
                          : m
                      ),
                    }));
                  }
                  notify('Message Admin ko report kar diya gaya');
                });
              } else {
                inFlightChatIdsRef.current.delete(messageId);
                notify('Message Admin ko report kar diya gaya');
              }
            }}
            onDeleteChatMessage={(messageId) => {
              const deletedMsg = (state.chatMessages ?? []).find((m) => m.id === messageId);
              if (!deletedMsg) return;
              const canDeleteThis =
                isChatMessageFromUser(deletedMsg, authUser?.id, deviceId) || isAdminUser;
              if (!canDeleteThis) {
                notify('Sirf apna message ya Admin koi bhi message delete kar sakta hai.');
                return;
              }
              inFlightChatIdsRef.current.add(messageId);
              setState((prev) => ({
                ...prev,
                chatMessages: mergeUniqueChatMessages(
                  prev.chatMessages ?? [],
                  [],
                  messageId
                ),
              }));
              if (!isShowcaseMode && state.teamCode) {
                void deleteTeamChatMessageInSupabase(state.teamCode, messageId).then((res) => {
                  inFlightChatIdsRef.current.delete(messageId);
                  if (!res.ok && deletedMsg) {
                    setState((prev) => ({
                      ...prev,
                      chatMessages: mergeUniqueChatMessages(prev.chatMessages ?? [], [
                        deletedMsg,
                      ]),
                    }));
                    notify(res.error || 'Message delete nahi ho saka.');
                  }
                });
              } else {
                inFlightChatIdsRef.current.delete(messageId);
              }
            }}
            onUpdateTeamMeta={(teamName, defaultMatchFee) =>
              requireOwnerPin(() => {
                updateState((prev) => ({ ...prev, teamName, defaultMatchFee }));
                const updatedSess: TeamSession = {
                  ...session,
                  teamName,
                };
                saveTeamSession(updatedSess);
                setSession(updatedSess);
                notify('Team settings saved');
              })
            }
            onStartFresh={() =>
              setConfirmState({
                title: 'Reset All Team Data?',
                message: 'Tamam matches, wallets, players aur kharcha clear ho jayenge.',
                confirmLabel: 'Reset All',
                action: () =>
                  requireOwnerPin(() => {
                    updateState(
                      (prev) => ({
                        ...prev,
                        holders: [],
                        players: [],
                        matches: [],
                        expenses: [],
                        transfers: [],
                        deposits: [],
                        chatMessages: [],
                      }),
                      {
                        action: 'Team Records Reset',
                        detail: state.teamName,
                        accent: 'coral',
                      }
                    );
                    setSelectedMatchId(null);
                    setTab('home');
                    notify('Team records reset');
                  }),
              })
            }
            onNotify={notify}
          />
        )}
        </Suspense>
      </main>

      {/* Bottom Tab Bar (Mobile-App Style on All Devices) */}
      <nav className="bottom-nav" aria-label="Main navigation">
        <div className="bottom-nav-inner">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                className={`nav-btn ${tab === item.key ? 'active' : ''}`}
                style={{ position: 'relative' }}
                onClick={() => handleSelectTab(item.key)}
              >
                <Icon size={20} />
                <span className="nav-label">{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className="tabular-nums"
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: '16%',
                      minWidth: 18,
                      height: 18,
                      padding: '0 5px',
                      borderRadius: 999,
                      backgroundColor: '#f43f5e',
                      color: '#ffffff',
                      fontSize: 10.5,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      {showNewMatchModal && (
        <Suspense fallback={null}>
          <NewMatchModal
            state={state}
            onClose={() => setShowNewMatchModal(false)}
            onCreateMatch={handleCreateMatch}
          />
        </Suspense>
      )}

      {showNewExpenseModal && (
        <NewExpenseModal
          state={state}
          onClose={() => setShowNewExpenseModal(false)}
          onAddExpense={handleAddExpense}
        />
      )}

      {showTransferModal && (
        <TransferModal
          state={state}
          onClose={() => setShowTransferModal(false)}
          onTransfer={handleTransfer}
        />
      )}

      {addMoneyHolderId && (
        <AddMoneyModal
          state={state}
          initialHolderId={addMoneyHolderId}
          onClose={() => setAddMoneyHolderId(null)}
          onAddMoney={handleAddMoney}
        />
      )}

      {showPinModal && hasAdminPin && (
        <PinUnlockModal
          onVerifyPin={async (enteredPin) => {
            if (!isShowcaseMode && state.teamCode && authUser) {
              const res = await verifyAdminPinInSupabase({
                teamCode: state.teamCode,
                pin: enteredPin,
                deviceId,
                adminName: state.activeUserName,
                authUser,
              });
              if (res.ok) return { ok: true };
              // Fall back to local hash only if server RPC is unavailable/unmigrated
              const msg = (res.error || '').toLowerCase();
              const serverUnavailable =
                msg.includes('migration') || msg.includes('failed to fetch') || msg.includes('network');
              if (!serverUnavailable || !state.ownerPinHash) {
                return { ok: false, error: res.error };
              }
            }
            if (state.ownerPinHash) {
              return verifyLocalPinWithRateLimit(enteredPin, state.ownerPinHash);
            }
            return { ok: false, error: 'PIN verify nahi ho saka.' };
          }}
          onClose={() => {
            pendingPinActionRef.current = null;
            setShowPinModal(false);
          }}
          onUnlocked={() => {
            setPinUnlocked(true);
            setShowPinModal(false);
            notify('Admin PIN unlocked');
            const pending = pendingPinActionRef.current;
            pendingPinActionRef.current = null;
            if (pending) pending();
          }}
        />
      )}

      {settlePlayerId && (
        <SettlePlayerModal
          state={state}
          playerId={settlePlayerId}
          onClose={() => setSettlePlayerId(null)}
          onSettle={handleSettlePlayer}
        />
      )}

      {showSearchModal && (
        <GlobalSearchModal
          state={state}
          onClose={() => setShowSearchModal(false)}
          onJumpToTab={(targetTab, matchId) => {
            if (matchId) setSelectedMatchId(matchId);
            setTab(targetTab);
          }}
        />
      )}

      {showNotificationsModal && (
        <NotificationsModal
          notifications={visibleNotifications}
          pushEnabled={pushEnabled}
          onEnablePush={async () => {
            if (!('Notification' in window)) {
              notify('Push notifications unsupported on this browser');
              return;
            }
            const perm = await window.Notification.requestPermission();
            const granted = perm === 'granted';
            setPushEnabled(granted);
            notify(granted ? 'Push notifications enabled!' : 'Permission denied');
          }}
          onMarkAllRead={() => {
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            if (latestUnreadChat) {
              setChatNotifState({
                latestId: latestUnreadChat.id,
                count: unreadChatMessages.length,
                mode: 'read',
              });
            }
          }}
          onClearAll={() => {
            setNotifications([]);
            if (latestUnreadChat) {
              setChatNotifState({
                latestId: latestUnreadChat.id,
                count: unreadChatMessages.length,
                mode: 'cleared',
              });
            }
          }}
          onJumpToTab={(targetTab, targetSubView) => {
            if (targetTab === 'team' && targetSubView) {
              if (targetSubView === 'chat') {
                commitChatSeen(state.chatMessages ?? [], true);
              } else if (teamSubView === 'chat') {
                commitChatSeen(state.chatMessages ?? [], false);
                setUnreadDivider(null);
              }
              setTeamSubView(targetSubView);
              setTab('team');
              return;
            }
            handleSelectTab(targetTab);
          }}
          onClose={() => setShowNotificationsModal(false)}
        />
      )}

      {showLogsModal && (
        <ActivityLogsModal
          state={state}
          onClose={() => setShowLogsModal(false)}
        />
      )}

      {showExportModal && (
        <ExportReportsModal
          state={state}
          canRestore={isAdminUser}
          onRestoreBackup={(imported) => {
            requireOwnerPin(() => {
              updateState(
                (prev) => ({
                  ...prev,
                  teamName: imported.teamName || prev.teamName,
                  defaultMatchFee: imported.defaultMatchFee || prev.defaultMatchFee,
                  players: imported.players || [],
                  holders: imported.holders || [],
                  matches: imported.matches || [],
                  expenses: imported.expenses || [],
                  transfers: imported.transfers || [],
                  deposits: imported.deposits || [],
                }),
                {
                  action: 'Backup Restored',
                  detail: imported.teamName || state.teamName,
                  accent: 'sky',
                }
              );
              notify('Backup JSON successfully restored!');
            });
          }}
          onNotify={(msg) => notify(msg)}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          onCancel={() => setConfirmState(null)}
          onConfirm={() => {
            const act = confirmState.action;
            setConfirmState(null);
            act();
          }}
        />
      )}

      {/* Global Toast + Undo Action */}
      {toast && (
        <div className="toast-banner" role="status">
          <CheckCircle2 size={16} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
          <span>{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ minHeight: 28, padding: '0 10px', marginLeft: 4, fontSize: 12 }}
              onClick={() => {
                const fn = toast.onUndo;
                setToast(null);
                if (fn) fn();
              }}
            >
              <RotateCcw size={12} /> Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
