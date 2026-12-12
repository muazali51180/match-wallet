import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Cloud,
  Edit3,
  Eye,
  Home,
  Lock,
  Share2,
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
import { TeamShareTab } from './components/TeamShareTab';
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
  PlayerRole,
  PlayerType,
  TeamState,
} from './types/ledger';
import {
  computeClubTotals,
  computeHolderSummaries,
  formatCurrency,
  generateWhatsAppSummary,
} from './utils/calculations';
import {
  pullTeamFromSupabase,
  pushTeamToSupabase,
  subscribeToTeamRealtime,
} from './utils/supabaseClient';
import {
  copyToClipboardSafe,
  loadSavedState,
  parseInviteInput,
  persistState,
  readInviteFromHash,
} from './utils/sync';

type TabKey = 'home' | 'matches' | 'players' | 'finance' | 'team';
const DEVICE_LOCK_KEY = 'match_wallet_invited_device_v1';

function readInvitedDeviceFlag(): boolean {
  try {
    return window.localStorage.getItem(DEVICE_LOCK_KEY) === '1';
  } catch {
    return false;
  }
}

function writeInvitedDeviceFlag(invited: boolean): void {
  try {
    if (invited) {
      window.localStorage.setItem(DEVICE_LOCK_KEY, '1');
    } else {
      window.localStorage.removeItem(DEVICE_LOCK_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function App() {
  const [isShowcaseMode] = useState(
    () => new URLSearchParams(window.location.search).get('showcase') === '1'
  );
  const [inviteOnBoot] = useState(() => readInviteFromHash());
  const [isOwnerDevice, setIsOwnerDevice] = useState<boolean>(() => {
    if (isShowcaseMode) return true;
    if (inviteOnBoot) {
      writeInvitedDeviceFlag(true);
      return false;
    }
    return !readInvitedDeviceFlag();
  });

  const [cloudStatus, setCloudStatus] = useState<
    'connecting' | 'connected' | 'error'
  >(() => (isShowcaseMode ? 'connected' : 'connecting'));
  const lastRemoteStampRef = useRef<string>('');

  const [state, setState] = useState<TeamState>(() => {
    if (isShowcaseMode) {
      return createShowcaseTeamState();
    }
    const base = loadSavedState() || createFreshTeamState();
    if (inviteOnBoot) {
      return {
        ...base,
        teamCode: inviteOnBoot.teamCode,
        activeUserRole: inviteOnBoot.role,
      };
    }
    return base;
  });

  const [tab, setTab] = useState<TabKey>('home');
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
  const [toast, setToast] = useState<string | null>(() =>
    window.location.hash.includes('invite=') ? 'Team connected!' : null
  );

  const notify = (message: string) => {
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (isShowcaseMode) return;
    persistState(state);
  }, [state, isShowcaseMode]);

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
    if (window.location.hash.includes('invite=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  // Silent Background Supabase Pull + Realtime Subscription
  useEffect(() => {
    if (isShowcaseMode || !state.teamCode) return;
    let cancelled = false;

    void pullTeamFromSupabase(state.teamCode).then((res) => {
      if (cancelled) return;
      if (res.error) {
        setCloudStatus('error');
        return;
      }
      setCloudStatus('connected');
      if (res.state) {
        lastRemoteStampRef.current = res.state.updatedAt;
        setState((prev) => ({
          ...res.state!,
          themeMode: prev.themeMode,
          liteMotion: prev.liteMotion,
          activeUserRole: prev.activeUserRole,
        }));
      }
    });

    const unsubscribe = subscribeToTeamRealtime(state.teamCode, (remote) => {
      if (cancelled) return;
      lastRemoteStampRef.current = remote.updatedAt;
      setCloudStatus('connected');
      setState((prev) => {
        if (remote.updatedAt === prev.updatedAt) return prev;
        return {
          ...remote,
          themeMode: prev.themeMode,
          liteMotion: prev.liteMotion,
          activeUserRole: prev.activeUserRole,
        };
      });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [state.teamCode, isShowcaseMode]);

  // Silent Background Debounced Push to Supabase
  useEffect(() => {
    if (isShowcaseMode) return;
    if (state.activeUserRole === 'viewer') return;
    if (state.updatedAt === lastRemoteStampRef.current) return;

    const timer = setTimeout(() => {
      void pushTeamToSupabase(state).then((res) => {
        setCloudStatus(res.ok ? 'connected' : 'error');
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [state, isShowcaseMode]);

  const canEdit = state.activeUserRole !== 'viewer';
  const totals = computeClubTotals(state);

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

  const handleJoinTeam = async (raw: string): Promise<boolean> => {
    const parsed = parseInviteInput(raw);
    if (!parsed) {
      notify('Invalid team code or link');
      return false;
    }
    const pulled = await pullTeamFromSupabase(parsed.teamCode);
    if (!pulled.state) {
      notify('Team not found');
      return false;
    }
    writeInvitedDeviceFlag(true);
    setIsOwnerDevice(false);
    lastRemoteStampRef.current = pulled.state.updatedAt;
    setState((prev) => ({
      ...pulled.state!,
      themeMode: prev.themeMode,
      liteMotion: prev.liteMotion,
      activeUserRole: parsed.role,
    }));
    setSelectedMatchId(pulled.state.matches[0]?.id || null);
    setCloudStatus('connected');
    notify(`Joined "${pulled.state.teamName}" as ${parsed.role.toUpperCase()}`);
    return true;
  };

  const navItems: { key: TabKey; label: string; icon: typeof Home }[] = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'matches', label: 'Matches', icon: CalendarDays },
    { key: 'players', label: 'Squad', icon: Users },
    { key: 'finance', label: 'Paisa', icon: Wallet },
    { key: 'team', label: 'Friends', icon: Share2 },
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
                <Edit3 size={12} /> Cashier
              </span>
            )}
            {state.activeUserRole === 'viewer' && (
              <span className="badge badge-sky">
                <Eye size={12} /> Viewer
              </span>
            )}
            {state.ownerPin && state.activeUserRole === 'admin' && isOwnerDevice && (
              <button
                type="button"
                className="btn btn-icon"
                title={pinUnlocked ? 'Lock Owner PIN' : 'Unlock Owner PIN'}
                aria-label={pinUnlocked ? 'Lock Owner PIN' : 'Unlock Owner PIN'}
                onClick={() => {
                  if (pinUnlocked) {
                    setPinUnlocked(false);
                    notify('Owner PIN locked');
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
              onClick={() =>
                updateState((prev) => ({
                  ...prev,
                  themeMode: prev.themeMode === 'balanced' ? 'daylight' : 'balanced',
                }))
              }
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
          <TeamShareTab
            state={state}
            isOwnerDevice={isOwnerDevice}
            pinUnlocked={pinUnlocked}
            onRequestUnlockPin={() => {
              pendingPinActionRef.current = null;
              setShowPinModal(true);
            }}
            onLockPinNow={() => {
              setPinUnlocked(false);
              notify('Owner PIN locked');
            }}
            onSetOwnerPin={(pin) => {
              updateState((prev) => ({ ...prev, ownerPin: pin }));
              setPinUnlocked(Boolean(pin));
              notify(pin ? '4-Digit PIN set!' : 'PIN removed');
            }}
            onUpdateTeamMeta={(teamName, defaultMatchFee) =>
              requireOwnerPin(() => {
                updateState((prev) => ({ ...prev, teamName, defaultMatchFee }));
                notify('Saved');
              })
            }
            onAddTeamMember={(name, tag, role: FriendInviteRole) =>
              requireOwnerPin(() => {
                const color =
                  AVATAR_COLORS[state.teamMembers.length % AVATAR_COLORS.length];
                updateState((prev) => ({
                  ...prev,
                  teamMembers: [
                    ...prev.teamMembers,
                    {
                      id: makeId('tm'),
                      name,
                      tag,
                      role,
                      status: 'joined',
                      avatarColor: color,
                      joinedAt: new Date().toISOString().slice(0, 10),
                    },
                  ],
                }));
                notify(`${name} added as ${role}`);
              })
            }
            onChangeMemberRole={(memberId, role: FriendInviteRole) =>
              requireOwnerPin(() => {
                updateState((prev) => ({
                  ...prev,
                  teamMembers: prev.teamMembers.map((m) =>
                    m.id === memberId ? { ...m, role } : m
                  ),
                }));
                notify('Role updated');
              })
            }
            onRemoveMember={(memberId) =>
              requireOwnerPin(() => {
                updateState((prev) => ({
                  ...prev,
                  teamMembers: prev.teamMembers.filter(
                    (m) => m.id !== memberId || m.role === 'admin'
                  ),
                }));
                notify('Removed');
              })
            }
            onJoinTeam={handleJoinTeam}
            onStartFresh={() =>
              requireOwnerPin(() => {
                writeInvitedDeviceFlag(false);
                setIsOwnerDevice(true);
                const fresh = createFreshTeamState(state.teamName);
                setState(fresh);
                setSelectedMatchId(null);
                setTab('home');
                notify('Data reset');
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
                onClick={() => setTab(item.key)}
              >
                <Icon size={20} />
                <span className="nav-label">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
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
            notify('Owner PIN unlocked');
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
