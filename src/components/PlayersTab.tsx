import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  History,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Player, PlayerRole, PlayerType, TeamState } from '../types/ledger';
import {
  computePlayerSummaries,
  formatCurrency,
  formatShortDate,
} from '../utils/calculations';
import { EmptyIllustration } from './ModernIllustrations';
import { WaveDecor } from './WaveDecor';

interface PlayersTabProps {
  state: TeamState;
  canEdit: boolean;
  activeUserName?: string;
  linkedPlayerId?: string;
  onAddPlayer: (payload: {
    name: string;
    nickname: string;
    type: PlayerType;
    role: PlayerRole;
    isFriend: boolean;
  }) => void;
  onTogglePlayerType: (playerId: string) => void;
  onEditPlayer: (
    playerId: string,
    payload: { name: string; role: PlayerRole; type: PlayerType }
  ) => void;
  onRemovePlayer: (playerId: string) => void;
  onOpenSettlePlayer: (playerId: string) => void;
}

export const PlayersTab: React.FC<PlayersTabProps> = ({
  state,
  canEdit,
  activeUserName,
  linkedPlayerId,
  onAddPlayer,
  onTogglePlayerType,
  onEditPlayer,
  onRemovePlayer,
  onOpenSettlePlayer,
}) => {
  const [filter, setFilter] = useState<'all' | 'regular' | 'guest' | 'pending'>(
    'all'
  );
  const [sortBy, setSortBy] = useState<'due' | 'name' | 'matches'>('due');
  const [query, setQuery] = useState('');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [historyPlayerId, setHistoryPlayerId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);

  const summaries = computePlayerSummaries(state);
  const filtered = summaries
    .filter((item) => {
      if (filter === 'regular' && item.player.type !== 'regular') return false;
      if (filter === 'guest' && item.player.type !== 'guest') return false;
      if (filter === 'pending' && item.pendingAmount <= 0) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return item.player.name.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'name') {
        return a.player.name.localeCompare(b.player.name);
      }
      if (sortBy === 'matches') {
        return b.matchesPlayed - a.matchesPlayed;
      }
      return b.pendingAmount - a.pendingAmount;
    });

  const regularCount = summaries.filter((s) => s.player.type === 'regular').length;
  const guestCount = summaries.filter((s) => s.player.type === 'guest').length;
  const pendingCount = summaries.filter((s) => s.pendingAmount > 0).length;

  const historyTarget = historyPlayerId
    ? summaries.find((s) => s.player.id === historyPlayerId)
    : undefined;

  const lookupName = (activeUserName || state.activeUserName || '').trim().toLowerCase();
  const mySummary =
    (linkedPlayerId ? summaries.find((s) => s.player.id === linkedPlayerId) : undefined) ||
    (lookupName
      ? summaries.find(
          (s) =>
            s.player.name.trim().toLowerCase() === lookupName ||
            (s.player.nickname ?? '').trim().toLowerCase() === lookupName
        ) ||
        (lookupName.length >= 3
          ? summaries.find((s) =>
              s.player.name.trim().toLowerCase().split(/\s+/).includes(lookupName)
            )
          : undefined)
      : undefined);

  return (
    <div className="stack-lg view-enter">
      {/* Personal Financial View (My Khata) in Wavy Pitch Style */}
      {mySummary && (
        <section className="wave-auth-card anim-card" style={{ padding: '18px 18px' }}>
          <WaveDecor />
          <div className="wave-body stack-sm">
            <div className="row-between">
              <div>
                <span className="badge badge-green">My Khata</span>
                <p style={{ fontSize: 16.5, fontWeight: 800, marginTop: 4 }}>
                  {mySummary.player.name}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ minHeight: 34, padding: '0 10px' }}
                onClick={() => setHistoryPlayerId(mySummary.player.id)}
              >
                <History size={14} /> History
              </button>
            </div>
            <div className="grid-2" style={{ gap: 8 }}>
              <div className="card-nested" style={{ padding: '9px 12px', backgroundColor: 'var(--bg-surface-2)' }}>
                <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Paid ({mySummary.matchesPlayed} Matches)</p>
                <p className="tabular-nums" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-green)' }}>
                  {formatCurrency(mySummary.totalPaid, state.currency)}
                </p>
              </div>
              <div className="card-nested" style={{ padding: '9px 12px', backgroundColor: 'var(--bg-surface-2)' }}>
                <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Pending Due</p>
                <p
                  className="tabular-nums"
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    color: mySummary.pendingAmount > 0 ? 'var(--accent-coral)' : 'var(--accent-green)',
                  }}
                >
                  {mySummary.pendingAmount > 0
                    ? formatCurrency(mySummary.pendingAmount, state.currency)
                    : 'All Clear'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
      {/* Hero Squad Wave Banner */}
      <section className="hero-vault-card stack-xs anim-card stagger-1">
        <WaveDecor variant="hero" />
        <div className="row-between">
          <div>
            <span className="badge badge-green">Roster</span>
            <h1 className="page-title" style={{ fontSize: 22, marginTop: 4 }}>
              Squad ({summaries.length})
            </h1>
          </div>
          {canEdit && (
            <button
              type="button"
              className="wave-cta-pill"
              style={{ minHeight: 38, minWidth: 118, padding: '0 14px', fontSize: 13 }}
              onClick={() => setShowAddSheet(true)}
            >
              <UserPlus size={15} /> Add Player
            </button>
          )}
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="card-compact stack-sm anim-card stagger-2">

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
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
              placeholder="Search player..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 108, fontSize: 13 }}
            aria-label="Sort players"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'due' | 'name' | 'matches')}
          >
            <option value="due">Due First</option>
            <option value="name">A → Z</option>
            <option value="matches">Matches</option>
          </select>
        </div>

        <div className="chip-bar">
          <button
            type="button"
            className={`chip ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            <Users size={13} /> All ({summaries.length})
          </button>
          <button
            type="button"
            className={`chip ${filter === 'regular' ? 'active' : ''}`}
            onClick={() => setFilter('regular')}
          >
            Regular ({regularCount})
          </button>
          <button
            type="button"
            className={`chip ${filter === 'guest' ? 'active' : ''}`}
            onClick={() => setFilter('guest')}
          >
            Guest ({guestCount})
          </button>
          <button
            type="button"
            className={`chip ${filter === 'pending' ? 'active' : ''}`}
            onClick={() => setFilter('pending')}
          >
            Due ({pendingCount})
          </button>
        </div>
      </div>

      {/* Player List — Clean Hairline Rows Instead of Heavy Card Stacking */}
      {filtered.length === 0 ? (
        <div className="list-surface empty-state anim-card stagger-2">
          <EmptyIllustration kind="player" />
          <p style={{ fontSize: 16, fontWeight: 800, marginTop: 8 }}>
            {query.trim() ? 'No Player Found' : 'No Players Yet'}
          </p>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
            {query.trim()
              ? 'Spelling check karein ya filter All par set karein.'
              : 'Regular aur guest players add karein ya Team approval se auto-add karein.'}
          </p>
          {canEdit && !query.trim() && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ marginTop: 12 }}
              onClick={() => setShowAddSheet(true)}
            >
              <Plus size={16} /> Add Player
            </button>
          )}
        </div>
      ) : (
        <div className="list-surface anim-card stagger-2">
          {filtered.map((ps) => (
            <div key={ps.player.id} className="list-row-col">
              <div className="row-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    className="avatar"
                    style={{ backgroundColor: ps.player.avatarColor }}
                  >
                    {ps.player.name.slice(0, 2).toUpperCase()}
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
                      {ps.player.name}
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
                      {ps.player.type === 'regular' ? 'Regular' : 'Guest'} · {ps.player.role} ·{' '}
                      <span className="tabular-nums">{ps.matchesPlayed} matches</span>
                    </p>
                  </div>
                </div>

                {ps.pendingAmount > 0 ? (
                  <span className="badge badge-amber tabular-nums">
                    Due {formatCurrency(ps.pendingAmount, state.currency)}
                  </span>
                ) : (
                  <span className="badge badge-green">
                    <CheckCircle2 size={12} /> Clear
                  </span>
                )}
              </div>

              <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Paid:{' '}
                    <strong className="tabular-nums" style={{ color: 'var(--accent-green)' }}>
                      {formatCurrency(ps.totalPaid, state.currency)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setHistoryPlayerId(ps.player.id)}
                  >
                    <History size={13} /> History
                  </button>
                </div>

                <div className="row-wrap">
                  {canEdit && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onTogglePlayerType(ps.player.id)}
                    >
                      <Sparkles size={13} />{' '}
                      {ps.player.type === 'regular' ? 'Guest' : 'Regular'}
                    </button>
                  )}
                  {canEdit && ps.pendingAmount > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onOpenSettlePlayer(ps.player.id)}
                    >
                      Collect
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '0 10px' }}
                      aria-label={`Edit ${ps.player.name}`}
                      onClick={() => setEditingPlayer(ps.player)}
                    >
                      <Pencil size={13} />
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--accent-coral)', padding: '0 10px' }}
                      aria-label={`Remove ${ps.player.name}`}
                      onClick={() => setConfirmRemoveId(ps.player.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmRemoveId && (() => {
        const target = summaries.find((s) => s.player.id === confirmRemoveId);
        if (!target) return null;
        return (
          <div className="sheet-backdrop" onClick={() => setConfirmRemoveId(null)}>
            <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
              <div className="row-between">
                <h2 style={{ fontSize: 18, fontWeight: 800 }}>
                  Remove {target.player.name}?
                </h2>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => setConfirmRemoveId(null)}
                >
                  <X size={18} />
                </button>
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                {target.totalPaid > 0
                  ? `Squad se remove ho jayega (purani paid entries ${formatCurrency(
                      target.totalPaid,
                      state.currency
                    )} wallet mein safe rahengi).`
                  : 'Yeh player Squad aur unpaid matches se remove ho jayega.'}
              </p>
              <div className="grid-cards-2">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirmRemoveId(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-coral"
                  onClick={() => {
                    onRemovePlayer(target.player.id);
                    setConfirmRemoveId(null);
                  }}
                >
                  <Trash2 size={16} /> Remove
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {editingPlayer && (
        <EditPlayerModal
          player={editingPlayer}
          onClose={() => setEditingPlayer(null)}
          onSave={(payload) => {
            onEditPlayer(editingPlayer.id, payload);
            setEditingPlayer(null);
          }}
        />
      )}

      {showAddSheet && (
        <AddPlayerModal
          onClose={() => setShowAddSheet(false)}
          onAdd={(payload) => {
            onAddPlayer(payload);
            setShowAddSheet(false);
          }}
        />
      )}

      {historyTarget && (
        <div className="sheet-backdrop" onClick={() => setHistoryPlayerId(null)}>
          <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <h2 style={{ fontSize: 18, fontWeight: 800 }}>
                {historyTarget.player.name}
              </h2>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setHistoryPlayerId(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="stack-sm">
              {state.matches
                .filter((m) =>
                  m.entries.some((e) => e.playerId === historyTarget.player.id)
                )
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((m) => {
                  const entry = m.entries.find(
                    (e) => e.playerId === historyTarget.player.id
                  )!;
                  const paid = entry.paidAmount >= entry.feeAmount;
                  return (
                    <div key={m.id} className="card-nested row-between">
                      <div>
                        <p style={{ fontSize: 14, fontWeight: 700 }}>{m.title}</p>
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {formatShortDate(m.date)}
                        </p>
                      </div>
                      <span
                        className={`badge tabular-nums ${
                          paid ? 'badge-green' : 'badge-amber'
                        }`}
                      >
                        {paid
                          ? formatCurrency(entry.paidAmount, state.currency)
                          : `Due ${formatCurrency(
                              entry.feeAmount - entry.paidAmount,
                              state.currency
                            )}`}
                      </span>
                    </div>
                  );
                })}
              {historyTarget.matchesPlayed === 0 && (
                <div className="card-nested" style={{ textAlign: 'center', padding: 16 }}>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    No matches played
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const EditPlayerModal: React.FC<{
  player: Player;
  onClose: () => void;
  onSave: (payload: { name: string; role: PlayerRole; type: PlayerType }) => void;
}> = ({ player, onClose, onSave }) => {
  const [name, setName] = useState(player.name);
  const [role, setRole] = useState<PlayerRole>(player.role);
  const [type, setType] = useState<PlayerType>(player.type);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Edit Player</h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onSave({ name: name.trim(), role, type });
          }}
        >
          <div className="field-group">
            <label className="field-label">Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">Role</label>
            <select
              className="select"
              value={role}
              onChange={(e) => setRole(e.target.value as PlayerRole)}
            >
              <option value="All-Rounder">All-Rounder</option>
              <option value="Batter">Batter</option>
              <option value="Bowler">Bowler</option>
              <option value="Keeper">Keeper</option>
            </select>
          </div>

          <div className="grid-cards-2">
            <button
              type="button"
              className={`chip ${type === 'regular' ? 'active' : ''}`}
              style={{ justifyContent: 'center' }}
              onClick={() => setType('regular')}
            >
              Regular
            </button>
            <button
              type="button"
              className={`chip ${type === 'guest' ? 'active' : ''}`}
              style={{ justifyContent: 'center' }}
              onClick={() => setType('guest')}
            >
              Guest
            </button>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
            <Check size={18} /> Save Player
          </button>
        </form>
      </div>
    </div>
  );
};

const AddPlayerModal: React.FC<{
  onClose: () => void;
  onAdd: (payload: {
    name: string;
    nickname: string;
    type: PlayerType;
    role: PlayerRole;
    isFriend: boolean;
  }) => void;
}> = ({ onClose, onAdd }) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<PlayerType>('regular');
  const [role, setRole] = useState<PlayerRole>('All-Rounder');

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Add Player</h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onAdd({
              name: name.trim(),
              nickname: '',
              type,
              role,
              isFriend: true,
            });
          }}
        >
          <div className="field-group">
            <label className="field-label">Name</label>
            <input
              className="input"
              placeholder="Player name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label">Role</label>
            <select
              className="select"
              value={role}
              onChange={(e) => setRole(e.target.value as PlayerRole)}
            >
              <option value="All-Rounder">All-Rounder</option>
              <option value="Batter">Batter</option>
              <option value="Bowler">Bowler</option>
              <option value="Keeper">Keeper</option>
            </select>
          </div>

          <div className="grid-cards-2">
            <button
              type="button"
              className={`chip ${type === 'regular' ? 'active' : ''}`}
              style={{ justifyContent: 'center' }}
              onClick={() => setType('regular')}
            >
              Regular
            </button>
            <button
              type="button"
              className={`chip ${type === 'guest' ? 'active' : ''}`}
              style={{ justifyContent: 'center' }}
              onClick={() => setType('guest')}
            >
              Guest
            </button>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
            <Plus size={18} /> Add Player
          </button>
        </form>
      </div>
    </div>
  );
};
