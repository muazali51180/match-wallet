import React, { useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  MapPin,
  Plus,
  Search,
  Share2,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { MatchRecord, Player, TeamState } from '../types/ledger';
import {
  computeMatchStats,
  formatCurrency,
  formatShortDate,
} from '../utils/calculations';
import { EmptyIllustration } from './ModernIllustrations';
import { WaveDecor } from './WaveDecor';

interface MatchesTabProps {
  state: TeamState;
  canEdit: boolean;
  selectedMatchId: string | null;
  onSelectMatch: (matchId: string | null) => void;
  onOpenNewMatch: () => void;
  onTogglePlayerPayment: (
    matchId: string,
    playerId: string,
    holderId: string,
    paidAmount: number,
    customFeeAmount?: number
  ) => void;
  onRemovePlayerFromMatch: (matchId: string, playerId: string) => void;
  onAddPlayerToMatch: (matchId: string, playerId: string, feeAmount: number) => void;
  onQuickCreateGuestInMatch: (matchId: string, name: string, feeAmount: number) => void;
  onDeleteMatch: (matchId: string) => void;
  onShareWhatsApp: (match: MatchRecord) => void;
}

export const MatchesTab: React.FC<MatchesTabProps> = ({
  state,
  canEdit,
  selectedMatchId,
  onSelectMatch,
  onOpenNewMatch,
  onTogglePlayerPayment,
  onRemovePlayerFromMatch,
  onAddPlayerToMatch,
  onQuickCreateGuestInMatch,
  onDeleteMatch,
  onShareWhatsApp,
}) => {
  const [selectedHolderId, setSelectedHolderId] = useState<string>(
    state.holders[0]?.id || ''
  );
  const [matchQuery, setMatchQuery] = useState('');
  const [matchSort, setMatchSort] = useState<'newest' | 'unpaid' | 'collected'>('newest');
  const [guestName, setGuestName] = useState('');
  const [showAddExistingForMatch, setShowAddExistingForMatch] = useState<string | null>(
    null
  );
  const [paymentModalTarget, setPaymentModalTarget] = useState<{
    matchId: string;
    playerId: string;
  } | null>(null);

  const activeHolderId = state.holders.some((h) => h.id === selectedHolderId)
    ? selectedHolderId
    : state.holders[0]?.id || '';

  const sortedMatches = [...state.matches]
    .filter((m) => {
      const q = matchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.ground.toLowerCase().includes(q) ||
        (m.opponent || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (matchSort === 'unpaid') {
        return computeMatchStats(b).pendingAmount - computeMatchStats(a).pendingAmount;
      }
      if (matchSort === 'collected') {
        return computeMatchStats(b).collected - computeMatchStats(a).collected;
      }
      return b.date.localeCompare(a.date);
    });
  const playerMap = new Map<string, Player>(state.players.map((p) => [p.id, p]));
  const holderMap = new Map(state.holders.map((h) => [h.id, h]));

  return (
    <div className="stack-lg view-enter">
      {/* Hero Matches Wave Banner */}
      <section className="hero-vault-card stack-xs anim-card stagger-1">
        <WaveDecor variant="hero" />
        <div className="row-between">
          <div>
            <span className="badge badge-green">Sunday Ledger</span>
            <h1 className="page-title" style={{ fontSize: 22, marginTop: 4 }}>
              Matches ({state.matches.length})
            </h1>
          </div>
          {canEdit && (
            <button
              type="button"
              className="wave-cta-pill"
              style={{ minHeight: 38, minWidth: 118, padding: '0 14px', fontSize: 13 }}
              onClick={onOpenNewMatch}
            >
              <Plus size={15} /> New Match
            </button>
          )}
        </div>
      </section>

      {/* Search & Filter Surface */}
      <div className="card-compact stack-sm anim-card stagger-2">
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 13,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: 38 }}
            placeholder="Search match or ground..."
            value={matchQuery}
            onChange={(e) => setMatchQuery(e.target.value)}
          />
        </div>

        <div className="chip-bar">
          <button
            type="button"
            className={`chip ${matchSort === 'newest' ? 'active' : ''}`}
            onClick={() => setMatchSort('newest')}
          >
            Newest
          </button>
          <button
            type="button"
            className={`chip ${matchSort === 'unpaid' ? 'active' : ''}`}
            onClick={() => setMatchSort('unpaid')}
          >
            Due First
          </button>
          <button
            type="button"
            className={`chip ${matchSort === 'collected' ? 'active' : ''}`}
            onClick={() => setMatchSort('collected')}
          >
            Top Collected
          </button>
        </div>

        {canEdit && state.holders.length > 0 && (
          <div className="chip-bar">
            {state.holders.map((h) => (
              <button
                key={h.id}
                type="button"
                className={`chip ${activeHolderId === h.id ? 'active' : ''}`}
                onClick={() => setSelectedHolderId(h.id)}
              >
                <Wallet size={13} /> {h.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Matches List */}
      {sortedMatches.length === 0 ? (
        <div className="list-surface empty-state anim-card stagger-2">
          <EmptyIllustration kind="match" />
          <p style={{ fontSize: 16, fontWeight: 800, marginTop: 8 }}>
            {matchQuery.trim() ? 'No matching games' : 'No Matches Yet'}
          </p>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
            {matchQuery.trim()
              ? 'Search clear kar ke tamam matches dekhein.'
              : 'Naya Sunday match banayein aur players ki fee collection track karein.'}
          </p>
          {canEdit && !matchQuery.trim() && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ marginTop: 12 }}
              onClick={onOpenNewMatch}
            >
              <Plus size={16} /> Create First Match
            </button>
          )}
        </div>
      ) : (
        <div className="stack-md">
          {sortedMatches.map((match, idx) => {
            const stats = computeMatchStats(match);
            const isOpen = selectedMatchId === match.id;
            const notInMatch = state.players.filter(
              (p) => !match.entries.some((e) => e.playerId === p.id)
            );

            return (
              <div
                key={match.id}
                className={`card anim-card stagger-${Math.min(idx + 2, 5)}`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectMatch(isOpen ? null : match.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      onSelectMatch(isOpen ? null : match.id);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="row-between" style={{ marginBottom: 8 }}>
                    <div className="row-wrap">
                      <span className="badge badge-sky">
                        <Calendar size={12} /> {formatShortDate(match.date)}
                      </span>
                      <span className="badge badge-neutral">
                        <Users size={12} /> {stats.playerCount}
                      </span>
                    </div>
                    <span
                      className={`badge ${
                        stats.pendingCount === 0 ? 'badge-green' : 'badge-amber'
                      }`}
                    >
                      {stats.paidCount}/{stats.playerCount} Paid
                    </span>
                  </div>

                  <div className="row-between">
                    <div style={{ minWidth: 0 }}>
                      <h2 style={{ fontSize: 17, fontWeight: 800 }}>{match.title}</h2>
                      <p
                        style={{
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                          marginTop: 2,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <MapPin size={12} /> {match.ground}
                      </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ textAlign: 'right' }}>
                        <p
                          className="tabular-nums"
                          style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-green)' }}
                        >
                          {formatCurrency(stats.collected, state.currency)}
                        </p>
                        <p style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          / {formatCurrency(stats.expected, state.currency)}
                        </p>
                      </div>
                      {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                  </div>

                  <div style={{ marginTop: 10 }}>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          transform: `scaleX(${stats.progress / 100})`,
                          backgroundColor:
                            stats.progress === 100
                              ? 'var(--fill-green)'
                              : 'var(--fill-amber)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: '1px solid var(--border-card)',
                    }}
                    className="stack-md"
                  >
                    <div className="row-between">
                      <span style={{ fontSize: 13, fontWeight: 700 }}>
                        Players ({stats.playerCount})
                      </span>
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onShareWhatsApp(match)}
                        >
                          <Share2 size={14} /> WhatsApp
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--accent-coral)' }}
                            onClick={() => onDeleteMatch(match.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid-cards-2">
                      {match.entries.map((entry) => {
                        const player = playerMap.get(entry.playerId);
                        const isPaid = entry.paidAmount >= entry.feeAmount;
                        const isPartial =
                          entry.paidAmount > 0 && entry.paidAmount < entry.feeAmount;
                        const holder = entry.paidToHolderId
                          ? holderMap.get(entry.paidToHolderId)
                          : undefined;

                        return (
                          <div
                            key={entry.playerId}
                            className="card-nested row-between"
                            style={{
                              borderColor: isPaid
                                ? 'var(--accent-green-border)'
                                : isPartial
                                ? 'var(--accent-sky-border)'
                                : 'var(--accent-amber-border)',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 9,
                                minWidth: 0,
                              }}
                            >
                              <span
                                className="avatar"
                                style={{
                                  width: 34,
                                  height: 34,
                                  fontSize: 12,
                                  backgroundColor: player?.avatarColor || '#38BDF8',
                                }}
                              >
                                {(player?.name || entry.playerName || 'PL')
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <p
                                  style={{
                                    fontSize: 13.5,
                                    fontWeight: 700,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {player?.name || entry.playerName || 'Player'}
                                </p>
                                <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                  {isPaid
                                    ? `${formatCurrency(entry.paidAmount, state.currency)} · ${
                                        holder?.name || 'Paid'
                                      }`
                                    : isPartial
                                    ? `Paid ${formatCurrency(
                                        entry.paidAmount,
                                        state.currency
                                      )} · Due ${formatCurrency(
                                        entry.feeAmount - entry.paidAmount,
                                        state.currency
                                      )}`
                                    : `Due ${formatCurrency(
                                        entry.feeAmount,
                                        state.currency
                                      )}`}
                                </p>
                              </div>
                            </div>

                            {canEdit ? (
                              <button
                                type="button"
                                className={`btn btn-sm ${
                                  isPaid
                                    ? 'btn-primary'
                                    : isPartial
                                    ? 'btn-sky'
                                    : 'btn-amber'
                                }`}
                                onClick={() =>
                                  setPaymentModalTarget({
                                    matchId: match.id,
                                    playerId: entry.playerId,
                                  })
                                }
                              >
                                {isPaid ? (
                                  <>
                                    <Check size={14} /> Paid
                                  </>
                                ) : isPartial ? (
                                  `${entry.paidAmount}/${entry.feeAmount}`
                                ) : (
                                  'Pay'
                                )}
                              </button>
                            ) : (
                              <span
                                className={`badge ${
                                  isPaid
                                    ? 'badge-green'
                                    : isPartial
                                    ? 'badge-sky'
                                    : 'badge-amber'
                                }`}
                              >
                                {isPaid
                                  ? 'Paid'
                                  : isPartial
                                  ? `${entry.paidAmount}/${entry.feeAmount}`
                                  : 'Pending'}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {canEdit && (
                      <div className="card-nested stack-sm">
                        {notInMatch.length > 0 && (
                          <div className="row-between">
                            <span style={{ fontSize: 12, fontWeight: 700 }}>Add Player</span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                setShowAddExistingForMatch(
                                  showAddExistingForMatch === match.id ? null : match.id
                                )
                              }
                            >
                              <UserPlus size={14} /> Squad ({notInMatch.length})
                            </button>
                          </div>
                        )}

                        {showAddExistingForMatch === match.id && notInMatch.length > 0 && (
                          <div className="row-wrap">
                            {notInMatch.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                className="chip"
                                onClick={() =>
                                  onAddPlayerToMatch(match.id, p.id, match.defaultFee)
                                }
                              >
                                <Plus size={13} /> {p.name}
                              </button>
                            ))}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!guestName.trim()) return;
                            onQuickCreateGuestInMatch(
                              match.id,
                              guestName.trim(),
                              match.defaultFee
                            );
                            setGuestName('');
                          }}
                          style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                        >
                          <input
                            className="input"
                            style={{ flex: 1, minWidth: 160 }}
                            placeholder="Guest player name..."
                            value={guestName}
                            onChange={(e) => setGuestName(e.target.value)}
                          />
                          <button type="submit" className="btn btn-sky btn-sm" style={{ minHeight: 44 }}>
                            <Plus size={15} /> Guest
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {paymentModalTarget && (() => {
        const targetMatch = state.matches.find(
          (m) => m.id === paymentModalTarget.matchId
        );
        const targetEntry = targetMatch?.entries.find(
          (e) => e.playerId === paymentModalTarget.playerId
        );
        const targetPlayer = playerMap.get(paymentModalTarget.playerId);
        if (!targetMatch || !targetEntry) return null;
        return (
          <MatchPaymentModal
            currency={state.currency}
            playerName={targetPlayer?.name || targetEntry.playerName || 'Player'}
            feeAmount={targetEntry.feeAmount}
            currentPaid={targetEntry.paidAmount}
            holders={state.holders}
            defaultHolderId={
              targetEntry.paidToHolderId || activeHolderId || state.holders[0]?.id || ''
            }
            onClose={() => setPaymentModalTarget(null)}
            onRemoveFromMatch={() => {
              onRemovePlayerFromMatch(targetMatch.id, targetEntry.playerId);
              setPaymentModalTarget(null);
            }}
            onSave={(amount, holderId, nextFee) => {
              onTogglePlayerPayment(
                targetMatch.id,
                targetEntry.playerId,
                holderId,
                amount,
                nextFee
              );
              setPaymentModalTarget(null);
            }}
          />
        );
      })()}
    </div>
  );
};

interface MatchPaymentModalProps {
  currency: string;
  playerName: string;
  feeAmount: number;
  currentPaid: number;
  holders: TeamState['holders'];
  defaultHolderId: string;
  onClose: () => void;
  onRemoveFromMatch: () => void;
  onSave: (amount: number, holderId: string, nextFee: number) => void;
}

const MatchPaymentModal: React.FC<MatchPaymentModalProps> = ({
  currency,
  playerName,
  feeAmount,
  currentPaid,
  holders,
  defaultHolderId,
  onClose,
  onRemoveFromMatch,
  onSave,
}) => {
  const [feeInput, setFeeInput] = useState(String(feeAmount));
  const [amountInput, setAmountInput] = useState(
    String(currentPaid > 0 ? currentPaid : feeAmount)
  );
  const [holderId, setHolderId] = useState(defaultHolderId);

  const parsedFee = Math.max(0, Math.round(Number(feeInput) || 0));
  const halfFee = Math.round(parsedFee / 2);
  const parsedAmount = Math.max(0, Math.round(Number(amountInput) || 0));
  const remaining = Math.max(0, parsedFee - parsedAmount);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>{playerName}</h2>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Fee: {formatCurrency(parsedFee, currency)} · Pending:{' '}
              <strong
                style={{
                  color:
                    remaining > 0 ? 'var(--accent-amber)' : 'var(--accent-green)',
                }}
              >
                {formatCurrency(remaining, currency)}
              </strong>
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(parsedAmount, holderId || holders[0]?.id || '', parsedFee);
          }}
        >
          <div className="chip-bar">
            <button
              type="button"
              className={`chip ${parsedAmount === parsedFee ? 'active' : ''}`}
              onClick={() => setAmountInput(String(parsedFee))}
            >
              Full ({formatCurrency(parsedFee, currency)})
            </button>
            {halfFee > 0 && halfFee !== parsedFee && (
              <button
                type="button"
                className={`chip ${parsedAmount === halfFee ? 'active' : ''}`}
                onClick={() => setAmountInput(String(halfFee))}
              >
                Half ({formatCurrency(halfFee, currency)})
              </button>
            )}
            <button
              type="button"
              className={`chip ${parsedAmount === 0 ? 'active' : ''}`}
              onClick={() => setAmountInput('0')}
            >
              Unpaid ({formatCurrency(0, currency)})
            </button>
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Player Fee ({currency})</label>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                value={feeInput}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const nextStr = e.target.value;
                  if (currentPaid === 0 && amountInput === feeInput) {
                    setAmountInput(nextStr);
                  }
                  setFeeInput(nextStr);
                }}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label">Paid Amount ({currency})</label>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                value={amountInput}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setAmountInput(e.target.value)}
                required
              />
            </div>
          </div>

          {holders.length > 0 && parsedAmount > 0 && (
            <div className="field-group">
              <label className="field-label">Wallet</label>
              <div className="chip-bar">
                {holders.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className={`chip ${holderId === h.id ? 'active' : ''}`}
                    onClick={() => setHolderId(h.id)}
                  >
                    <Wallet size={13} /> {h.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {holders.length === 0 && parsedAmount > 0 && (
            <div
              className="card-nested"
              style={{
                borderColor: 'var(--accent-amber-border)',
                backgroundColor: 'var(--accent-amber-bg)',
              }}
            >
              <p style={{ fontSize: 12.5, color: 'var(--accent-amber)', fontWeight: 700 }}>
                Pehle Paisa tab mein ja kar apna Wallet banayein.
              </p>
            </div>
          )}

          <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
            {currentPaid === 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: 'var(--accent-coral)' }}
                onClick={onRemoveFromMatch}
              >
                <Trash2 size={14} /> Remove from Match
              </button>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              style={{
                flex: 1,
                opacity: holders.length === 0 && parsedAmount > 0 ? 0.55 : 1,
              }}
              disabled={holders.length === 0 && parsedAmount > 0}
            >
              <Check size={17} /> Save ({formatCurrency(parsedAmount, currency)})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface NewMatchModalProps {
  state: TeamState;
  onClose: () => void;
  onCreateMatch: (payload: {
    title: string;
    date: string;
    ground: string;
    opponent: string;
    defaultFee: number;
    selectedPlayerIds: string[];
    notes: string;
  }) => void;
}

export const NewMatchModal: React.FC<NewMatchModalProps> = ({
  state,
  onClose,
  onCreateMatch,
}) => {
  const regularIds = state.players
    .filter((p) => p.type === 'regular')
    .map((p) => p.id);

  const [title, setTitle] = useState(`Match #${state.matches.length + 1}`);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ground, setGround] = useState('Sunday Ground');
  const [defaultFee, setDefaultFee] = useState(String(state.defaultMatchFee));
  const [selectedIds, setSelectedIds] = useState<string[]>(regularIds);

  const togglePlayer = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const feeNum = Math.max(0, Number(defaultFee) || 0);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>New Match</h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {selectedIds.length} × {formatCurrency(feeNum, state.currency)} ={' '}
              {formatCurrency(selectedIds.length * feeNum, state.currency)}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            onCreateMatch({
              title: title.trim() || 'Sunday Match',
              date,
              ground: ground.trim() || 'Ground',
              opponent: '',
              defaultFee: feeNum,
              selectedPlayerIds: selectedIds,
              notes: '',
            });
          }}
        >
          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Title</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">Fee / Player ({state.currency})</label>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                value={defaultFee}
                onChange={(e) => setDefaultFee(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Date</label>
              <input
                className="input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">Ground</label>
              <input
                className="input"
                value={ground}
                onChange={(e) => setGround(e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <div className="row-between">
              <label className="field-label">Players ({selectedIds.length})</label>
              {state.players.length > 0 && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSelectedIds(regularIds)}
                  >
                    Regular
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSelectedIds([])}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {state.players.length > 0 && (
              <div className="row-wrap" style={{ maxHeight: 150, overflowY: 'auto' }}>
                {state.players.map((p) => {
                  const active = selectedIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`chip ${active ? 'active' : ''}`}
                      onClick={() => togglePlayer(p.id)}
                    >
                      {active && <Check size={13} />}
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
            <Plus size={18} /> Create Match
          </button>
        </form>
      </div>
    </div>
  );
};
