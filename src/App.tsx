import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Cloud,
  Edit3,
  Eye,
  Home,
  Lock,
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
import { FinanceTab } from './components/FinanceTab';
import { MatchesTab, NewMatchModal } from './components/MatchesTab';
import { OverviewTab } from './components/OverviewTab';
import { PlayersTab } from './components/PlayersTab';
import { TeamOnboardingScreen } from './components/TeamOnboardingScreen';
import { TeamTab } from './components/TeamTab';
import {
  AVATAR_COLORS,
  createFreshTeamState,
  createShowcaseTeamState,
} from './data/seedData';
import type {
  ExpenseCategory,
  FriendInviteRole,
  HolderType,
  MatchRecord,
  Player,
  PlayerRole,
  PlayerType,
  TeamChatMessage,
  TeamMember,
  TeamState,
} from './types/ledger';
import {
  computeClubTotals,
  computeHolderSummaries,
  formatCurrency,
  generateWhatsAppSummary,
} from './utils/calculations';
import {
  checkMyMembershipStatus,
  createTeamInSupabase,
  deleteTeamChatMessageInSupabase,
  mergeUniqueChatMessages,
  pullTeamFromSupabase,
  pushTeamToSupabase,
  sendTeamChatMessageInSupabase,
  submitJoinRequestInSupabase,
  subscribeToTeamRealtime,
  syncMemberDecisionToTable,
  verifyAdminPinInSupabase,
} from './utils/supabaseClient';
import {
  clearTeamSession,
  copyToClipboardSafe,
  getOrCreateDeviceId,
  loadSavedState,
  loadTeamSession,
  persistState,
  readPrefilledCodeFromHash,
  saveTeamSession,
  type TeamSession,
} from './utils/sync';

type TabKey = 'home' | 'matches' | 'players' | 'finance' | 'team';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function App() {
  const [isShowcaseMode] = useState(
    () => new URLSearchParams(window.location.search).get('showcase') === '1'
  );
  const [deviceId] = useState(() => getOrCreateDeviceId());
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
  const lastRemoteStampRef = useRef<string>('');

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

  const [tab, setTab] = useState<TabKey>('home');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(
    () => state.matches[0]?.id || null
  );
  const [showNewMatchModal, setShowNewMatchModal] = useState(false);
  const [showNewExpenseModal, setShowNewExpenseModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showSwitchTeamModal, setShowSwitchTeamModal] = useState<boolean>(() =>
    Boolean(
      !isShowcaseMode &&
        prefilledCode &&
        session.mode === 'active' &&
        prefilledCode !== session.teamCode
    )
  );
  const [settlePlayerId, setSettlePlayerId] = useState<string | null>(null);
  const [addMoneyHolderId, setAddMoneyHolderId] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(false);
  const [showPinModal, setShowPinModal] = useState<boolean>(false);
  const pendingPinActionRef = useRef<(() => void) | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (message: string) => {
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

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
        state.themeMode === 'daylight' ? '#FFFFFF' : '#34332F'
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

  // Live Realtime Watcher while Pending Admin Approval (Unlocks 1s after Admin approves!)
  useEffect(() => {
    if (isShowcaseMode) return;
    if (session.mode !== 'pending' || !session.teamCode) return;

    let cancelled = false;

    const applyStatusCheck = async () => {
      const res = await checkMyMembershipStatus(session.teamCode, deviceId);
      if (cancelled) return;
      if (res.status === 'approved') {
        const pulled = await pullTeamFromSupabase(session.teamCode);
        if (cancelled || !pulled.state) return;
        const nextSession: TeamSession = {
          mode: 'active',
          teamCode: session.teamCode,
          teamName: pulled.state.teamName,
          memberName: res.memberName || session.memberName,
          role: res.role,
        };
        saveTeamSession(nextSession);
        setSession(nextSession);
        lastRemoteStampRef.current = pulled.state.updatedAt;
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
        const nextSession: TeamSession = { ...session, mode: 'rejected' };
        saveTeamSession(nextSession);
        setSession(nextSession);
      }
    };

    void applyStatusCheck();

    const unsubscribe = subscribeToTeamRealtime(session.teamCode, (remote) => {
      if (cancelled) return;
      const me = (remote.teamMembers || []).find((m) => m.deviceId === deviceId);
      if (!me) return;
      if (me.status === 'approved' || me.status === 'joined') {
        const nextSession: TeamSession = {
          mode: 'active',
          teamCode: session.teamCode,
          teamName: remote.teamName,
          memberName: me.name,
          role: me.role,
        };
        saveTeamSession(nextSession);
        setSession(nextSession);
        lastRemoteStampRef.current = remote.updatedAt;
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
        const nextSession: TeamSession = { ...session, mode: 'rejected' };
        saveTeamSession(nextSession);
        setSession(nextSession);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isShowcaseMode, session, deviceId]);

  // Active Team Supabase Pull + Realtime Subscription (Multi-Team Scoped by teamCode)
  useEffect(() => {
    if (isShowcaseMode) return;
    if (session.mode !== 'active' || !session.teamCode) return;

    let cancelled = false;
    const activeCode = session.teamCode;

    const applyRemoteToActiveSession = (remote: TeamState) => {
      const me = (remote.teamMembers || []).find((m) => m.deviceId === deviceId);
      const isLegacyAdmin =
        session.role === 'admin' &&
        (!remote.adminDeviceId || remote.adminDeviceId === deviceId);

      // Live revocation / rejection enforcement for non-Admin members
      if (!isLegacyAdmin && session.role !== 'admin') {
        if (!me) {
          clearTeamSession();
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
          const rej: TeamSession = { ...session, mode: 'rejected' };
          saveTeamSession(rej);
          setSession(rej);
          return;
        }
        if (me.status === 'pending') {
          const pend: TeamSession = { ...session, mode: 'pending' };
          saveTeamSession(pend);
          setSession(pend);
          return;
        }
      }

      const resolvedRole = isLegacyAdmin
        ? 'admin'
        : me
        ? me.role
        : session.role;
      const resolvedName = me?.name || session.memberName || remote.activeUserName;

      if (resolvedRole !== session.role || remote.teamName !== session.teamName) {
        const updatedSess: TeamSession = {
          ...session,
          teamName: remote.teamName,
          memberName: resolvedName,
          role: resolvedRole,
        };
        saveTeamSession(updatedSess);
        setSession(updatedSess);
      }

      // Auto-attach deviceId to legacy Admin row once so multi-device checks stay clean
      let normalizedMembers = remote.teamMembers || [];
      let needsAdminDeviceStamp = false;
      if (
        isLegacyAdmin &&
        !normalizedMembers.some((m) => m.deviceId === deviceId)
      ) {
        const adminIdx = normalizedMembers.findIndex((m) => m.role === 'admin');
        if (adminIdx >= 0) {
          normalizedMembers = normalizedMembers.map((m, i) =>
            i === adminIdx ? { ...m, deviceId, status: 'approved' } : m
          );
          needsAdminDeviceStamp = true;
        }
      }

      if (!needsAdminDeviceStamp) {
        lastRemoteStampRef.current = remote.updatedAt;
      }

      setState((prev) => ({
        ...remote,
        teamMembers: normalizedMembers,
        chatMessages: mergeUniqueChatMessages(
          prev.chatMessages ?? [],
          remote.chatMessages ?? []
        ),
        adminDeviceId: remote.adminDeviceId || (isLegacyAdmin ? deviceId : undefined),
        themeMode: prev.themeMode,
        liteMotion: prev.liteMotion,
        activeUserRole: resolvedRole,
        activeUserName: resolvedName,
        updatedAt: needsAdminDeviceStamp ? new Date().toISOString() : remote.updatedAt,
      }));
    };

    void pullTeamFromSupabase(activeCode).then((res) => {
      if (cancelled) return;
      if (res.error) {
        setCloudStatus('error');
        return;
      }
      setCloudStatus('connected');
      if (res.state) {
        applyRemoteToActiveSession(res.state);
      }
    });

    const unsubscribe = subscribeToTeamRealtime(
      activeCode,
      (remote) => {
        if (cancelled) return;
        setCloudStatus('connected');
        applyRemoteToActiveSession(remote);
      },
      (incomingMsg) => {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          chatMessages: mergeUniqueChatMessages(prev.chatMessages ?? [], [
            incomingMsg,
          ]),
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

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [
    isShowcaseMode,
    session.mode,
    session.teamCode,
    session.role,
    session.teamName,
    session.memberName,
    deviceId,
    session,
  ]);

  // Silent Background Debounced Push to Supabase (Admin & Free-Hand Editors Only)
  useEffect(() => {
    if (isShowcaseMode) return;
    if (session.mode !== 'active' || !state.teamCode) return;
    if (state.activeUserRole === 'viewer') return;
    if (state.updatedAt === lastRemoteStampRef.current) return;

    const timer = setTimeout(() => {
      void pushTeamToSupabase(state).then((res) => {
        setCloudStatus(res.ok ? 'connected' : 'error');
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [state, isShowcaseMode, session.mode]);

  const canEdit = state.activeUserRole !== 'viewer';
  const totals = computeClubTotals(state);
  const pendingRequestsCount =
    state.activeUserRole === 'admin'
      ? state.teamMembers.filter((m) => m.status === 'pending').length
      : 0;

  const updateState = (updater: (prev: TeamState) => TeamState) => {
    setState((prev) => ({
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    }));
  };

  const requireOwnerPin = (action: () => void) => {
    if (!state.ownerPin || pinUnlocked) {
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
    saveTeamSession(nextSession);
    setSession(nextSession);
    lastRemoteStampRef.current = created.updatedAt;
    setState((prev) => ({
      ...created,
      themeMode: prev.themeMode,
      liteMotion: prev.liteMotion,
    }));
    setPinUnlocked(Boolean(payload.adminPin));
    setSelectedMatchId(null);
    setShowSwitchTeamModal(false);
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
    });
    if (!res.ok || !res.teamCode) {
      notify(res.error || 'Could not send join request');
      return;
    }

    setShowSwitchTeamModal(false);

    if (res.status === 'approved') {
      const pulled = await pullTeamFromSupabase(res.teamCode);
      const role = res.role || 'viewer';
      const nextSession: TeamSession = {
        mode: 'active',
        teamCode: res.teamCode,
        teamName: res.teamName || pulled.state?.teamName || 'Cricket Team',
        memberName: payload.memberName,
        role,
      };
      saveTeamSession(nextSession);
      setSession(nextSession);
      if (pulled.state) {
        lastRemoteStampRef.current = pulled.state.updatedAt;
        setState((prev) => ({
          ...pulled.state!,
          themeMode: prev.themeMode,
          liteMotion: prev.liteMotion,
          activeUserRole: role,
          activeUserName: payload.memberName,
        }));
        setSelectedMatchId(pulled.state.matches[0]?.id || null);
      }
      setTab('home');
      notify(`Connected to ${nextSession.teamName}`);
      return;
    }

    // Strict Pending Lock: clear local financial state & wait for Admin approval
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
    });
    if (!res.ok || !res.teamCode) {
      notify(res.error || 'Admin login failed');
      return;
    }
    const pulled = await pullTeamFromSupabase(res.teamCode);
    const nextSession: TeamSession = {
      mode: 'active',
      teamCode: res.teamCode,
      teamName: res.teamName || pulled.state?.teamName || 'Cricket Team',
      memberName: res.adminName || payload.adminName,
      role: 'admin',
    };
    saveTeamSession(nextSession);
    setSession(nextSession);
    if (pulled.state) {
      lastRemoteStampRef.current = pulled.state.updatedAt;
      setState((prev) => ({
        ...pulled.state!,
        themeMode: prev.themeMode,
        liteMotion: prev.liteMotion,
        activeUserRole: 'admin',
        activeUserName: nextSession.memberName,
      }));
      setSelectedMatchId(pulled.state.matches[0]?.id || null);
    }
    setPinUnlocked(true);
    setShowSwitchTeamModal(false);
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

    let assignedPid = target.linkedPlayerId;
    updateState((prev) => {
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
                status: 'approved',
                linkedPlayerId: assignedPid,
              }
        ),
      };
    });

    void syncMemberDecisionToTable({
      teamCode: state.teamCode,
      deviceId: target.deviceId,
      role: grantRole,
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

    updateState((prev) => {
      let nextPlayers = prev.players;
      const nextMembers = prev.teamMembers.map((m) => {
        if (m.status !== 'pending') return m;
        let pid = m.linkedPlayerId;
        if (prev.autoAddApprovedToSquad !== false) {
          const res = ensureMemberInPlayers(nextPlayers, m);
          nextPlayers = res.nextPlayers;
          pid = res.linkedPlayerId;
        }
        void syncMemberDecisionToTable({
          teamCode: prev.teamCode,
          deviceId: m.deviceId,
          role: 'viewer',
          status: 'approved',
          linkedPlayerId: pid,
        });
        return {
          ...m,
          role: 'viewer' as const,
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

    notify(`${pendingList.length} teammates approved & added to Squad`);
  };

  const handleRejectMember = (memberId: string) => {
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    updateState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.map((m) =>
        m.id === memberId ? { ...m, status: 'rejected' } : m
      ),
    }));
    void syncMemberDecisionToTable({
      teamCode: state.teamCode,
      deviceId: target.deviceId,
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
    updateState((prev) => ({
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
            let nextPayments: { amount: number; holderId: string; date: string }[] = [];
            if (safeAmount > 0) {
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
              if (safeAmount > entry.paidAmount && prevPayments.length > 0) {
                const delta = safeAmount - entry.paidAmount;
                nextPayments = [
                  ...prevPayments,
                  { amount: delta, holderId, date: today },
                ];
              } else {
                nextPayments = [{ amount: safeAmount, holderId, date: today }];
              }
            }
            return {
              ...entry,
              feeAmount: nextFee,
              paidAmount: safeAmount,
              status: isPaid ? 'paid' : safeAmount > 0 ? 'partial' : 'unpaid',
              paidToHolderId: safeAmount > 0 ? holderId : undefined,
              paidAt: safeAmount > 0 ? today : undefined,
              payments: nextPayments,
            };
          }),
        };
      }),
    }));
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
    updateState((prev) => ({
      ...prev,
      matches: [newMatch, ...prev.matches],
    }));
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
    updateState((prev) => ({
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
    }));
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
    updateState((prev) => ({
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
    }));
    setShowNewExpenseModal(false);
    notify('Expense saved');
  };

  const handleAddMoney = (payload: {
    holderId: string;
    amount: number;
    note: string;
    date: string;
  }) => {
    updateState((prev) => ({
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
    }));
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
    updateState((prev) => ({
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
    }));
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

  // --- Gate: Show Onboarding or Strict Pending Screen When Not Approved/Active ---
  if (!isShowcaseMode && session.mode !== 'active') {
    return (
      <>
        <TeamOnboardingScreen
          themeMode={state.themeMode}
          onToggleTheme={toggleThemeOnly}
          prefilledCode={prefilledCode}
          pendingInfo={
            session.mode === 'pending' || session.mode === 'rejected'
              ? {
                  mode: session.mode,
                  teamCode: session.teamCode,
                  teamName: session.teamName,
                  memberName: session.memberName,
                }
              : null
          }
          onCreateTeam={handleCreateNewTeam}
          onJoinTeam={handleJoinExistingTeam}
          onAdminLogin={handleAdminPinLogin}
          onRefreshPending={async () => {
            const res = await checkMyMembershipStatus(session.teamCode, deviceId);
            if (res.status === 'approved') {
              const pulled = await pullTeamFromSupabase(session.teamCode);
              if (pulled.state) {
                const nextSess: TeamSession = {
                  mode: 'active',
                  teamCode: session.teamCode,
                  teamName: pulled.state.teamName,
                  memberName: res.memberName || session.memberName,
                  role: res.role,
                };
                saveTeamSession(nextSess);
                setSession(nextSess);
                lastRemoteStampRef.current = pulled.state.updatedAt;
                setState((prev) => ({
                  ...pulled.state!,
                  themeMode: prev.themeMode,
                  liteMotion: prev.liteMotion,
                  activeUserRole: res.role,
                  activeUserName: nextSess.memberName,
                }));
                setSelectedMatchId(pulled.state.matches[0]?.id || null);
                notify(`Approved! Welcome to ${pulled.state.teamName}`);
              }
            } else if (res.status === 'rejected') {
              const rej: TeamSession = { ...session, mode: 'rejected' };
              saveTeamSession(rej);
              setSession(rej);
              notify('Request was rejected by Admin');
            } else {
              notify('Still waiting for Admin approval...');
            }
          }}
          onCancelPending={() => {
            clearTeamSession();
            setSession({
              mode: 'unset',
              teamCode: '',
              teamName: '',
              memberName: '',
              role: 'viewer',
            });
          }}
        />
        {toast && (
          <div className="toast-banner" role="status">
            <CheckCircle2 size={16} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
            <span>{toast}</span>
          </div>
        )}
      </>
    );
  }

  const navItems: { key: TabKey; label: string; icon: typeof Home; badge?: number }[] = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'matches', label: 'Matches', icon: CalendarDays },
    { key: 'players', label: 'Squad', icon: Users },
    { key: 'finance', label: 'Paisa', icon: Wallet },
    { key: 'team', label: 'Team', icon: Shield, badge: pendingRequestsCount },
  ];

  return (
    <div className={`app-shell ${state.liteMotion ? 'lite-motion' : ''}`}>
      {/* Minimal Top Bar */}
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand-lockup">
            <PitchBrandIcon size={36} />
            <div className="brand-text">
              <div className="brand-title">{state.teamName}</div>
              <div className="brand-sub">
                <span style={{ color: 'var(--accent-green)', fontWeight: 700 }}>
                  {formatCurrency(totals.currentVaultBalance, state.currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="top-actions">
            {cloudStatus === 'connected' && (
              <span className="badge badge-green" title="Supabase Live Sync Active">
                <Cloud size={12} /> Live
              </span>
            )}
            {state.activeUserRole === 'cashier' && (
              <span className="badge badge-sky">
                <Edit3 size={12} /> Free Hand
              </span>
            )}
            {state.activeUserRole === 'viewer' && (
              <span className="badge badge-sky">
                <Eye size={12} /> View Only
              </span>
            )}
            {state.ownerPin && state.activeUserRole === 'admin' && (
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
        {tab === 'home' && (
          <OverviewTab
            state={state}
            canEdit={canEdit}
            onNavigate={(nextTab) => setTab(nextTab)}
            onOpenNewMatch={() => setShowNewMatchModal(true)}
            onOpenNewExpense={() => setShowNewExpenseModal(true)}
            onOpenTransfer={() => setShowTransferModal(true)}
            onOpenSettlePlayer={(pid) => setSettlePlayerId(pid)}
            onOpenMatchDetail={(mid) => {
              setSelectedMatchId(mid);
              setTab('matches');
            }}
            onShareWhatsApp={handleShareWhatsApp}
          />
        )}

        {tab === 'matches' && (
          <MatchesTab
            state={state}
            canEdit={canEdit}
            selectedMatchId={selectedMatchId}
            onSelectMatch={setSelectedMatchId}
            onOpenNewMatch={() => setShowNewMatchModal(true)}
            onTogglePlayerPayment={handleTogglePlayerPayment}
            onRemovePlayerFromMatch={(mid, pid) => {
              updateState((prev) => ({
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
              }));
              notify('Removed from match');
            }}
            onAddPlayerToMatch={handleAddPlayerToMatch}
            onQuickCreateGuestInMatch={handleQuickCreateGuestInMatch}
            onDeleteMatch={(mid) =>
              requireOwnerPin(() => {
                updateState((prev) => ({
                  ...prev,
                  matches: prev.matches.filter((m) => m.id !== mid),
                }));
                notify('Match deleted');
              })
            }
            onShareWhatsApp={handleShareWhatsApp}
          />
        )}

        {tab === 'players' && (
          <PlayersTab
            state={state}
            canEdit={canEdit}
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
            canEdit={canEdit}
            onOpenNewExpense={() => setShowNewExpenseModal(true)}
            onOpenTransfer={() => setShowTransferModal(true)}
            onOpenAddMoney={(hid) => setAddMoneyHolderId(hid)}
            onAddHolder={handleAddHolder}
            onDeleteHolder={(hid) =>
              requireOwnerPin(() => {
                updateState((prev) => ({
                  ...prev,
                  holders: prev.holders.filter((h) => h.id !== hid),
                }));
                notify('Wallet removed');
              })
            }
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
              updateState((prev) => ({
                ...prev,
                deposits: (prev.deposits ?? []).filter((d) => d.id !== did),
              }));
              notify('Deposit removed');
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
              updateState((prev) => ({
                ...prev,
                transfers: prev.transfers.filter((t) => t.id !== tid),
              }));
              notify('Handover removed');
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
              updateState((prev) => ({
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
              }));
              notify('Kharcha updated');
            }}
            onDeleteExpense={(eid) => {
              updateState((prev) => ({
                ...prev,
                expenses: prev.expenses.filter((e) => e.id !== eid),
              }));
              notify('Expense removed');
            }}
          />
        )}

        {tab === 'team' && (
          <TeamTab
            key={state.teamCode}
            state={state}
            currentDeviceId={deviceId}
            pinUnlocked={pinUnlocked}
            onRequestUnlockPin={() => {
              pendingPinActionRef.current = null;
              setShowPinModal(true);
            }}
            onLockPinNow={() => {
              setPinUnlocked(false);
              notify('Admin PIN locked');
            }}
            onSetOwnerPin={(pin) => {
              updateState((prev) => ({ ...prev, ownerPin: pin }));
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
            onApproveMember={handleApproveMember}
            onApproveAllPending={handleApproveAllPending}
            onRejectMember={handleRejectMember}
            onChangeMemberRole={(memberId, role) =>
              requireOwnerPin(() => {
                const target = state.teamMembers.find((m) => m.id === memberId);
                updateState((prev) => ({
                  ...prev,
                  teamMembers: prev.teamMembers.map((m) =>
                    m.id === memberId ? { ...m, role } : m
                  ),
                }));
                if (target) {
                  void syncMemberDecisionToTable({
                    teamCode: state.teamCode,
                    deviceId: target.deviceId,
                    role,
                    status: 'approved',
                    linkedPlayerId: target.linkedPlayerId,
                  });
                }
                notify(
                  `Updated to ${role === 'cashier' ? 'Free Hand' : 'View Only'}`
                );
              })
            }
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
                    deviceId: target.deviceId,
                    role: 'viewer',
                    status: 'removed',
                  });
                }
                notify('Teammate removed');
              })
            }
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
                (m) => m.deviceId === deviceId
              );
              const newMsg: TeamChatMessage = {
                id: `msg-${deviceId.slice(-6)}-${Date.now().toString(36)}-${Math.random()
                  .toString(36)
                  .slice(2, 6)}`,
                senderDeviceId: deviceId,
                senderName: meMember?.name || state.activeUserName || 'Player',
                senderRole: state.activeUserRole,
                avatarColor: meMember?.avatarColor || AVATAR_COLORS[0],
                text: cleanText,
                createdAt: new Date().toISOString(),
              };
              setState((prev) => ({
                ...prev,
                chatMessages: mergeUniqueChatMessages(prev.chatMessages ?? [], [
                  newMsg,
                ]),
              }));
              if (!isShowcaseMode && state.teamCode) {
                void sendTeamChatMessageInSupabase(state.teamCode, newMsg);
              }
            }}
            onDeleteChatMessage={(messageId) => {
              setState((prev) => ({
                ...prev,
                chatMessages: mergeUniqueChatMessages(
                  prev.chatMessages ?? [],
                  [],
                  messageId
                ),
              }));
              if (!isShowcaseMode && state.teamCode) {
                void deleteTeamChatMessageInSupabase(state.teamCode, messageId);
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
            onOpenSwitchTeamModal={() => setShowSwitchTeamModal(true)}
            onStartFresh={() =>
              requireOwnerPin(() => {
                updateState((prev) => ({
                  ...prev,
                  holders: [],
                  players: [],
                  matches: [],
                  expenses: [],
                  transfers: [],
                  deposits: [],
                  chatMessages: [],
                }));
                setSelectedMatchId(null);
                setTab('home');
                notify('Team records reset');
              })
            }
            onNotify={notify}
          />
        )}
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
                onClick={() => setTab(item.key)}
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
      {showSwitchTeamModal && (
        <TeamOnboardingScreen
          isModal
          onCloseModal={() => setShowSwitchTeamModal(false)}
          themeMode={state.themeMode}
          onToggleTheme={toggleThemeOnly}
          prefilledCode={prefilledCode}
          onCreateTeam={handleCreateNewTeam}
          onJoinTeam={handleJoinExistingTeam}
          onAdminLogin={handleAdminPinLogin}
        />
      )}

      {showNewMatchModal && (
        <NewMatchModal
          state={state}
          onClose={() => setShowNewMatchModal(false)}
          onCreateMatch={handleCreateMatch}
        />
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

      {showPinModal && state.ownerPin && (
        <PinUnlockModal
          expectedPin={state.ownerPin}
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

      {/* Toast */}
      {toast && (
        <div className="toast-banner" role="status">
          <CheckCircle2 size={16} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
