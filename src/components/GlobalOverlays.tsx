import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BellRing,
  Calendar,
  CheckCheck,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Receipt,
  Search,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AppNotification, TeamState } from '../types/ledger';
import { formatCurrency, formatShortDate } from '../utils/calculations';
import {
  exportTeamExcelCsv,
  exportTeamJsonBackup,
  exportTeamPdfPrint,
} from '../utils/exportReports';
import { EmptyIllustration } from './ModernIllustrations';

type NavTab = 'home' | 'matches' | 'players' | 'finance' | 'team';

/* 1. GLOBAL SMART SEARCH MODAL */
export const GlobalSearchModal: React.FC<{
  state: TeamState;
  onClose: () => void;
  onJumpToTab: (tab: NavTab, matchId?: string) => void;
}> = ({ state, onClose, onJumpToTab }) => {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const players = state.players
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q))
      .slice(0, q ? 8 : 3);
    const matches = state.matches
      .filter((m) => !q || m.title.toLowerCase().includes(q) || m.ground.toLowerCase().includes(q))
      .slice(0, q ? 8 : 3);
    const wallets = state.holders
      .filter((h) => !q || h.name.toLowerCase().includes(q) || h.ownerName.toLowerCase().includes(q))
      .slice(0, q ? 6 : 2);
    const expenses = state.expenses
      .filter((e) => !q || e.title.toLowerCase().includes(q) || e.paidTo.toLowerCase().includes(q))
      .slice(0, q ? 8 : 3);

    return { players, matches, wallets, expenses };
  }, [state, query]);

  const totalCount =
    results.players.length +
    results.matches.length +
    results.wallets.length +
    results.expenses.length;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 className="section-title">
            <Search size={18} style={{ color: 'var(--accent-green)' }} /> Smart Search
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close search">
            <X size={18} />
          </button>
        </div>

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
            autoFocus
            className="input"
            style={{ paddingLeft: 38 }}
            placeholder="Player, Match, Wallet, ya Kharcha search karein..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {totalCount === 0 ? (
          <div className="empty-state" style={{ padding: '24px 12px' }}>
            <EmptyIllustration kind="search" />
            <p style={{ fontSize: 14, fontWeight: 800, marginTop: 8 }}>Kuch nahi mila</p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Player ka naam, match title, wallet, ya kharcha keyword try karein.
            </p>
          </div>
        ) : (
          <div className="list-surface" style={{ maxHeight: '54vh', overflowY: 'auto' }}>
            {results.players.map((p) => (
              <div
                key={p.id}
                className="list-row card-interactive"
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  onJumpToTab('players');
                  onClose();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onJumpToTab('players');
                    onClose();
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Users size={16} style={{ color: 'var(--accent-sky)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 700 }}>{p.name}</p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Squad · {p.role} ({p.type})
                    </p>
                  </div>
                </div>
                <span className="badge badge-sky">Squad</span>
              </div>
            ))}

            {results.matches.map((m) => (
              <div
                key={m.id}
                className="list-row card-interactive"
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  onJumpToTab('matches', m.id);
                  onClose();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onJumpToTab('matches', m.id);
                    onClose();
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Calendar size={16} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 700 }}>{m.title}</p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {formatShortDate(m.date)} · {m.ground}
                    </p>
                  </div>
                </div>
                <span className="badge badge-green">Match</span>
              </div>
            ))}

            {results.wallets.map((h) => (
              <div
                key={h.id}
                className="list-row card-interactive"
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  onJumpToTab('finance');
                  onClose();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onJumpToTab('finance');
                    onClose();
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Wallet size={16} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 700 }}>{h.name}</p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Holder: {h.ownerName}
                    </p>
                  </div>
                </div>
                <span className="badge badge-amber">Wallet</span>
              </div>
            ))}

            {results.expenses.map((exp) => (
              <div
                key={exp.id}
                className="list-row card-interactive"
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  onJumpToTab('finance');
                  onClose();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onJumpToTab('finance');
                    onClose();
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Receipt size={16} style={{ color: 'var(--accent-coral)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 700 }}>{exp.title}</p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {formatShortDate(exp.date)} · {exp.paidTo}
                    </p>
                  </div>
                </div>
                <span className="badge badge-coral tabular-nums">
                  -{formatCurrency(exp.amount, state.currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* 2. GLOBAL NOTIFICATIONS CENTER + BROWSER PUSH TOGGLE */
export const NotificationsModal: React.FC<{
  notifications: AppNotification[];
  pushEnabled: boolean;
  onEnablePush: () => Promise<void>;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onJumpToTab: (tab: NavTab, teamSubView?: 'manage' | 'requests' | 'chat') => void;
  onClose: () => void;
}> = ({
  notifications,
  pushEnabled,
  onEnablePush,
  onMarkAllRead,
  onClearAll,
  onJumpToTab,
  onClose,
}) => {
  const pushSupported =
    typeof window !== 'undefined' && 'Notification' in window;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 className="section-title">
            <Bell size={18} style={{ color: 'var(--accent-amber)' }} /> Notifications
          </h2>
          <div className="row-wrap" style={{ gap: 6 }}>
            {notifications.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onMarkAllRead}>
                <CheckCheck size={14} /> Read All
              </button>
            )}
            <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        {pushSupported && (
          <div className="card-nested row-between" style={{ gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: 13.5, fontWeight: 700 }}>Push Alerts</p>
              <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {pushEnabled
                  ? 'Active — naye messages aur requests ke alerts milenge.'
                  : 'On karein taake background mein bhi important alerts milen.'}
              </p>
            </div>
            <button
              type="button"
              className={`chip ${pushEnabled ? 'active' : ''}`}
              onClick={() => void onEnablePush()}
            >
              <BellRing size={13} />
              {pushEnabled ? 'ON' : 'Enable'}
            </button>
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="empty-state" style={{ padding: '26px 12px' }}>
            <EmptyIllustration kind="activity" />
            <p style={{ fontSize: 14, fontWeight: 800, marginTop: 8 }}>All Caught Up</p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              New join requests, approvals, aur important payment alerts yahan aayenge.
            </p>
          </div>
        ) : (
          <>
            <div className="list-surface" style={{ maxHeight: '48vh', overflowY: 'auto' }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="list-row"
                  style={{
                    cursor: n.tab ? 'pointer' : 'default',
                    backgroundColor: !n.read ? 'var(--bg-surface-2)' : undefined,
                  }}
                  onClick={() => {
                    if (n.tab) {
                      onJumpToTab(n.tab, n.teamSubView);
                      onClose();
                    }
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      {!n.read && (
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            backgroundColor: 'var(--fill-green)',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <p style={{ fontSize: 13.5, fontWeight: 800 }}>{n.title}</p>
                    </div>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {n.body}
                    </p>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                    {new Date(n.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ alignSelf: 'flex-end', color: 'var(--accent-coral)' }}
              onClick={onClearAll}
            >
              <Trash2 size={14} /> Clear Notifications
            </button>
          </>
        )}
      </div>
    </div>
  );
};

/* 3. ACTIVITY AUDIT LOGS MODAL */
export const ActivityLogsModal: React.FC<{
  state: TeamState;
  onClose: () => void;
}> = ({ state, onClose }) => {
  const [query, setQuery] = useState('');
  const [actorFilter, setActorFilter] = useState('ALL');

  const actors = useMemo(() => {
    const names = new Set<string>();
    for (const log of state.activityLogs ?? []) {
      if (log.actorName) names.add(log.actorName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [state.activityLogs]);

  const logs = useMemo(() => {
    const all = state.activityLogs ?? [];
    const q = query.trim().toLowerCase();
    return all.filter((l) => {
      if (actorFilter !== 'ALL' && l.actorName !== actorFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q)
      );
    });
  }, [state.activityLogs, query, actorFilter]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 className="section-title">
            <History size={18} style={{ color: 'var(--accent-sky)' }} /> Activity Logs ({logs.length})
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="row-wrap" style={{ gap: 8 }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 160 }}
            placeholder="Filter logs by action or name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {actors.length > 0 && (
            <select
              className="select"
              style={{ width: 'auto', minWidth: 125 }}
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              aria-label="Filter by member"
            >
              <option value="ALL">All Members</option>
              {actors.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>

        {logs.length === 0 ? (
          <div className="empty-state" style={{ padding: '26px 12px' }}>
            <EmptyIllustration kind="activity" />
            <p style={{ fontSize: 14, fontWeight: 800, marginTop: 8 }}>No Activity Logs Yet</p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Har match, payment, kharcha, aur member approval ka record yahan save hoga.
            </p>
          </div>
        ) : (
          <div className="list-surface" style={{ maxHeight: '54vh', overflowY: 'auto' }}>
            {logs.map((log) => (
              <div key={log.id} className="list-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Activity
                    size={15}
                    style={{
                      color:
                        log.accent === 'coral'
                          ? 'var(--accent-coral)'
                          : log.accent === 'amber'
                          ? 'var(--accent-amber)'
                          : log.accent === 'sky'
                          ? 'var(--accent-sky)'
                          : 'var(--accent-green)',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13.5, fontWeight: 700 }}>{log.action}</p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {log.detail} · by <strong>{log.actorName}</strong>
                    </p>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  {log.amount !== undefined && (
                    <p className="tabular-nums" style={{ fontSize: 12.5, fontWeight: 800 }}>
                      {formatCurrency(log.amount, state.currency)}
                    </p>
                  )}
                  <p style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    {new Date(log.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* 4. EXPORT PDF / EXCEL CSV & CLOUD BACKUP MODAL */
export const ExportReportsModal: React.FC<{
  state: TeamState;
  canRestore?: boolean;
  onRestoreBackup?: (imported: TeamState) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({ state, canRestore = false, onRestoreBackup, onNotify, onClose }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onRestoreBackup) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as Partial<TeamState>;
        if (
          !parsed ||
          typeof parsed.teamName !== 'string' ||
          !Array.isArray(parsed.players) ||
          !Array.isArray(parsed.holders) ||
          !Array.isArray(parsed.matches) ||
          !Array.isArray(parsed.expenses)
        ) {
          onNotify('Invalid Match Wallet backup JSON file.');
          return;
        }
        onRestoreBackup(parsed as TeamState);
        onClose();
      } catch {
        onNotify('Backup file parse nahi ho saki.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 className="section-title">
            <Download size={18} style={{ color: 'var(--accent-green)' }} /> Export &amp; Backup
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
          {state.teamName} ({state.teamCode}) ki clean financial report download ya print karein.
        </p>

        <div className="list-surface">
          <button
            type="button"
            className="list-row card-interactive"
            style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--text-primary)' }}
            onClick={() => {
              exportTeamPdfPrint(state);
              onNotify('PDF print view ready');
              onClose();
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <FileText size={19} style={{ color: 'var(--accent-coral)' }} />
              <div>
                <p style={{ fontSize: 14.5, fontWeight: 800 }}>Export / Save PDF</p>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Clean printable ledger sheet (Wallets, Squad &amp; Kharcha)
                </p>
              </div>
            </div>
            <span className="badge badge-coral">PDF</span>
          </button>

          <button
            type="button"
            className="list-row card-interactive"
            style={{ width: '100%', background: 'transparent', border: 'none', borderTop: '1px solid var(--border-subtle)', textAlign: 'left', cursor: 'pointer', color: 'var(--text-primary)' }}
            onClick={() => {
              exportTeamExcelCsv(state);
              onNotify('Excel CSV downloaded!');
              onClose();
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <FileSpreadsheet size={19} style={{ color: 'var(--accent-green)' }} />
              <div>
                <p style={{ fontSize: 14.5, fontWeight: 800 }}>Download Excel (.CSV)</p>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Microsoft Excel &amp; Google Sheets compatible file
                </p>
              </div>
            </div>
            <span className="badge badge-green">Excel</span>
          </button>

          <button
            type="button"
            className="list-row card-interactive"
            style={{ width: '100%', background: 'transparent', border: 'none', borderTop: '1px solid var(--border-subtle)', textAlign: 'left', cursor: 'pointer', color: 'var(--text-primary)' }}
            onClick={() => {
              exportTeamJsonBackup(state);
              onNotify('Cloud backup JSON downloaded!');
              onClose();
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Download size={19} style={{ color: 'var(--accent-sky)' }} />
              <div>
                <p style={{ fontSize: 14.5, fontWeight: 800 }}>Cloud Backup (.JSON)</p>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Full team data snapshot safe rakhne ke liye
                </p>
              </div>
            </div>
            <span className="badge badge-sky">Backup</span>
          </button>

          {canRestore && onRestoreBackup && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <button
                type="button"
                className="list-row card-interactive"
                style={{ width: '100%', background: 'transparent', border: 'none', borderTop: '1px solid var(--border-subtle)', textAlign: 'left', cursor: 'pointer', color: 'var(--text-primary)' }}
                onClick={() => fileInputRef.current?.click()}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Upload size={19} style={{ color: 'var(--accent-amber)' }} />
                  <div>
                    <p style={{ fontSize: 14.5, fontWeight: 800 }}>Restore Backup (.JSON)</p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Purani team backup file se ledger recover karein
                    </p>
                  </div>
                </div>
                <span className="badge badge-amber">Restore</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* 5. GLOBAL CONFIRMATION DIALOG */
export const ConfirmDialog: React.FC<{
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  onConfirm,
  onCancel,
}) => (
  <div className="sheet-backdrop" onClick={onCancel}>
    <div
      className="sheet-panel stack-md"
      role="dialog"
      aria-modal="true"
      style={{ maxWidth: 420 }}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: danger ? 'var(--accent-coral-bg)' : 'var(--accent-amber-bg)',
            color: danger ? 'var(--accent-coral)' : 'var(--accent-amber)',
            flexShrink: 0,
          }}
        >
          <AlertTriangle size={20} />
        </div>
        <div>
          <h2 style={{ fontSize: 17, fontWeight: 800 }}>{title}</h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
            {message}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button
          type="button"
          className="btn btn-ghost"
          style={{ flex: 1 }}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn-coral' : 'btn-primary'}`}
          style={{ flex: 1 }}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
);
