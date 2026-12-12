import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  Clock,
  Edit3,
  Eye,
  Lock,
  Receipt,
  RefreshCw,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  FriendInviteRole,
  MemberPermissions,
  TeamMember,
  TeamState,
} from '../types/ledger';
import { formatCurrency, formatShortDate } from '../utils/calculations';
import { WaveDecor } from './WaveDecor';

interface AdminRequestsPageProps {
  state: TeamState;
  onBack: () => void;
  onRefreshRequests: () => Promise<void>;
  onToggleJoinLocked: (locked: boolean) => void;
  onApproveMember: (memberId: string, grantRole: FriendInviteRole) => void;
  onApproveAllPending: () => void;
  onRejectMember: (memberId: string) => void;
  onChangeMemberRole: (memberId: string, role: FriendInviteRole) => void;
  onUpdateMemberPermissions: (
    memberId: string,
    perms: MemberPermissions
  ) => void;
  onRemoveMember: (memberId: string) => void;
  onApprovePendingExpense: (reqId: string) => void;
  onRejectPendingExpense: (reqId: string) => void;
}

export const AdminRequestsPage: React.FC<AdminRequestsPageProps> = ({
  state,
  onBack,
  onRefreshRequests,
  onToggleJoinLocked,
  onApproveMember,
  onApproveAllPending,
  onRejectMember,
  onChangeMemberRole,
  onUpdateMemberPermissions,
  onRemoveMember,
  onApprovePendingExpense,
  onRejectPendingExpense,
}) => {
  const [filter, setFilter] = useState<'pending' | 'expenses' | 'approved' | 'rejected'>(
    'pending'
  );
  const [refreshing, setRefreshing] = useState(false);

  // Auto-sync fresh requests when opening this dedicated page + gentle 4s live poll
  useEffect(() => {
    void onRefreshRequests();
    const interval = setInterval(() => {
      void onRefreshRequests();
    }, 4000);
    return () => clearInterval(interval);
  }, [onRefreshRequests]);

  const pendingList = state.teamMembers.filter((m) => m.status === 'pending');
  const pendingExpenses = state.pendingExpenses ?? [];
  const approvedPlayers = state.teamMembers.filter(
    (m) => (m.status === 'approved' || m.status === 'joined') && m.role !== 'admin'
  );
  const rejectedList = state.teamMembers.filter((m) => m.status === 'rejected');

  const activeList: TeamMember[] =
    filter === 'pending'
      ? pendingList
      : filter === 'approved'
      ? approvedPlayers
      : rejectedList;

  const holderMap = new Map(state.holders.map((h) => [h.id, h.name]));

  return (
    <div className="stack-lg anim-card">
      {/* Dedicated Wave Page Header */}
      <section className="wave-auth-card anim-card" style={{ padding: '18px 18px' }}>
        <WaveDecor />
        <div className="wave-body stack-md">
          <div className="row-between" style={{ gap: 10 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ minHeight: 34 }}
              onClick={onBack}
            >
              <ArrowLeft size={16} /> Back to Team
            </button>

          <div className="row-wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className={`chip ${state.joinLocked ? '' : 'active'}`}
              onClick={() => onToggleJoinLocked(!state.joinLocked)}
              title="Open or lock new incoming join requests"
            >
              {state.joinLocked ? <Lock size={13} /> : <Unlock size={13} />}
              {state.joinLocked ? 'Locked' : 'Open'}
            </button>

            <button
              type="button"
              className="btn btn-icon"
              title="Refresh requests"
              aria-label="Refresh requests"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefreshRequests();
                } finally {
                  setRefreshing(false);
                }
              }}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bell size={20} style={{ color: 'var(--accent-amber)' }} />
              Join Requests
            </h1>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              {state.teamName} · Code: <strong className="tabular-nums">{state.teamCode}</strong>
            </p>
          </div>

          {filter === 'pending' && pendingList.length > 1 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onApproveAllPending}
            >
              <CheckCheck size={15} /> Approve All (View)
            </button>
          )}
        </div>

        {/* Dedicated Page Tabs: Pending | Kharcha | Approved | Rejected */}
        <div
          className="chip-bar"
          style={{ paddingBottom: 2 }}
        >
          <button
            type="button"
            className={`chip ${filter === 'pending' ? 'active' : ''}`}
            onClick={() => setFilter('pending')}
          >
            Join ({pendingList.length})
          </button>

          <button
            type="button"
            className={`chip ${filter === 'expenses' ? 'active' : ''}`}
            onClick={() => setFilter('expenses')}
          >
            <Receipt size={13} /> Kharcha ({pendingExpenses.length})
          </button>

          <button
            type="button"
            className={`chip ${filter === 'approved' ? 'active' : ''}`}
            onClick={() => setFilter('approved')}
          >
            Approved ({approvedPlayers.length})
          </button>

          <button
            type="button"
            className={`chip ${filter === 'rejected' ? 'active' : ''}`}
            onClick={() => setFilter('rejected')}
          >
            Rejected ({rejectedList.length})
          </button>
        </div>
        </div>
      </section>

      {/* Dedicated Full-Page List */}
      {filter === 'expenses' ? (
        <section className="card stack-md">
          {pendingExpenses.length === 0 ? (
            <div className="card-nested" style={{ textAlign: 'center', padding: '32px 16px' }}>
              <Receipt
                size={28}
                style={{ color: 'var(--text-muted)', margin: '0 auto 10px', display: 'block' }}
              />
              <p style={{ fontSize: 15, fontWeight: 800 }}>No Pending Kharcha Approvals</p>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                Jab Admin Settings mein Kharcha Approval ON ho to members ki expenses yahan approve hone aayengi.
              </p>
            </div>
          ) : (
            <div className="list-surface">
              {pendingExpenses.map((req) => (
                <div key={req.id} className="list-row-col">
                  <div className="row-between">
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontSize: 15, fontWeight: 800 }}>{req.title}</p>
                      <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        By {req.requestedBy} · {holderMap.get(req.paidFromHolderId) || 'Wallet'} ·{' '}
                        {formatShortDate(req.date)}
                      </p>
                    </div>
                    <span className="badge badge-coral tabular-nums">
                      -{formatCurrency(req.amount, state.currency)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => onApprovePendingExpense(req.id)}
                    >
                      <Check size={14} /> Approve &amp; Deduct
                    </button>
                    <button
                      type="button"
                      className="btn btn-coral btn-sm"
                      onClick={() => onRejectPendingExpense(req.id)}
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
      <section className="card stack-md">
        {activeList.length === 0 ? (
          <div className="card-nested" style={{ textAlign: 'center', padding: '32px 16px' }}>
            <Clock
              size={28}
              style={{ color: 'var(--text-muted)', margin: '0 auto 10px', display: 'block' }}
            />
            <p style={{ fontSize: 15, fontWeight: 800 }}>
              {filter === 'pending'
                ? 'No Pending Join Requests'
                : filter === 'approved'
                ? 'No Approved Players Yet'
                : 'No Rejected Requests'}
            </p>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
              {filter === 'pending'
                ? `Jab koi player Team Code (${state.teamCode}) aur apna Name enter kar ke request bhejega to woh foran is page par aayega.`
                : filter === 'approved'
                ? 'Approve kiye gaye players yahan show honge.'
                : 'Reject ki gayi requests yahan show hongi.'}
            </p>
          </div>
        ) : (
          <div className="stack-sm">
            {activeList.map((member) => {
              const isPending = member.status === 'pending';
              const isRejected = member.status === 'rejected';

              return (
                <div key={member.id} className="card-nested stack-sm">
                  <div className="row-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span className="avatar" style={{ backgroundColor: member.avatarColor }}>
                        {member.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <p
                          style={{
                            fontSize: 15.5,
                            fontWeight: 800,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {member.name}
                        </p>
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {isPending
                            ? `Requested · ${member.joinedAt}`
                            : isRejected
                            ? `Rejected · ${member.joinedAt}`
                            : member.role === 'cashier'
                            ? 'Approved · Free Hand (Can Update)'
                            : 'Approved · View Only'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`badge ${
                        isPending
                          ? 'badge-amber'
                          : isRejected
                          ? 'badge-coral'
                          : 'badge-green'
                      }`}
                    >
                      {isPending ? 'Pending' : isRejected ? 'Rejected' : 'Approved'}
                    </span>
                  </div>

                  {isPending && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, minWidth: 120 }}
                        onClick={() => onApproveMember(member.id, 'viewer')}
                      >
                        <Eye size={14} /> Approve (View)
                      </button>

                      <button
                        type="button"
                        className="btn btn-sky btn-sm"
                        style={{ flex: 1, minWidth: 120 }}
                        onClick={() => onApproveMember(member.id, 'cashier')}
                      >
                        <Edit3 size={14} /> Free Hand
                      </button>

                      <button
                        type="button"
                        className="btn btn-coral btn-sm"
                        onClick={() => onRejectMember(member.id)}
                      >
                        <X size={15} /> Reject
                      </button>
                    </div>
                  )}

                  {isRejected && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => onApproveMember(member.id, 'viewer')}
                      >
                        <UserCheck size={14} /> Approve (View)
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--accent-coral)' }}
                        onClick={() => onRemoveMember(member.id)}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  )}

                  {!isPending && !isRejected && (
                    <div className="stack-sm" style={{ paddingTop: 4 }}>
                      <div className="row-between">
                        <button
                          type="button"
                          className={`chip ${member.role === 'cashier' ? 'active' : ''}`}
                          onClick={() =>
                            onChangeMemberRole(
                              member.id,
                              member.role === 'cashier' ? 'viewer' : 'cashier'
                            )
                          }
                        >
                          {member.role === 'cashier' ? (
                            <>
                              <Edit3 size={13} /> Free Hand (Switch to View)
                            </>
                          ) : (
                            <>
                              <Eye size={13} /> View Only (Give Free Hand)
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-coral)' }}
                          onClick={() => onRemoveMember(member.id)}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      </div>

                      {member.role === 'cashier' && (
                        <div className="row-wrap" style={{ gap: 6 }}>
                          {(
                            [
                              ['collectFees', 'Collect Fees'],
                              ['addExpenses', 'Add Kharcha'],
                              ['managePlayers', 'Manage Squad'],
                            ] as const
                          ).map(([permKey, label]) => {
                            const currentPerms = member.permissions ?? {
                              collectFees: true,
                              addExpenses: true,
                              managePlayers: true,
                            };
                            const enabled = currentPerms[permKey];
                            return (
                              <button
                                key={permKey}
                                type="button"
                                className={`chip ${enabled ? 'active' : ''}`}
                                style={{ minHeight: 30, fontSize: 11.5, padding: '3px 10px' }}
                                onClick={() =>
                                  onUpdateMemberPermissions(member.id, {
                                    ...currentPerms,
                                    [permKey]: !enabled,
                                  })
                                }
                              >
                                {enabled ? '✓ ' : '+ '}
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}
    </div>
  );
};
