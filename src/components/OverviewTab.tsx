import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Download,
  History,
  Plus,
  Receipt,
  Share2,
  Users,
  Wallet,
} from 'lucide-react';
import type { MatchRecord, TeamState } from '../types/ledger';
import {
  computeClubTotals,
  computeHolderSummaries,
  computeMatchStats,
  computePlayerSummaries,
  computeRecentActivity,
  formatCurrency,
  formatShortDate,
} from '../utils/calculations';
import { EmptyIllustration } from './ModernIllustrations';
import { WaveDecor } from './WaveDecor';

function useCountUp(target: number, disabled: boolean): number {
  const [value, setValue] = useState(0);
  const shown = useRef(0);

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from = shown.current;
    if (disabled || reduce || from === target) {
      shown.current = target;
      const id = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      shown.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, disabled]);

  return value;
}

interface OverviewTabProps {
  state: TeamState;
  canEdit: boolean;
  onNavigate: (tab: 'home' | 'matches' | 'players' | 'finance' | 'team') => void;
  onOpenNewMatch: () => void;
  onOpenNewExpense: () => void;
  onOpenTransfer: () => void;
  onOpenSettlePlayer: (playerId: string) => void;
  onOpenMatchDetail: (matchId: string) => void;
  onOpenExport: () => void;
  onOpenActivityLogs: () => void;
  onShareWhatsApp: (match?: MatchRecord) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  state,
  canEdit,
  onNavigate,
  onOpenNewMatch,
  onOpenNewExpense,
  onOpenTransfer,
  onOpenSettlePlayer,
  onOpenMatchDetail,
  onOpenExport,
  onOpenActivityLogs,
  onShareWhatsApp,
}) => {
  const totals = computeClubTotals(state);
  const holderSummaries = computeHolderSummaries(state);
  const playerSummaries = computePlayerSummaries(state);
  const pendingPlayers = playerSummaries.filter((p) => p.pendingAmount > 0);
  const recentActivity = computeRecentActivity(state, 6);
  const latestMatch = [...state.matches].sort((a, b) =>
    b.date.localeCompare(a.date)
  )[0];
  const latestMatchStats = latestMatch ? computeMatchStats(latestMatch) : null;
  const animatedBalance = useCountUp(totals.currentVaultBalance, state.liteMotion);

  return (
    <div className="stack-lg view-enter">
      {/* Personalized Greeting + Team Summary */}
      <div className="row-between" style={{ padding: '0 2px', gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <p style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
            Salam, {state.activeUserName || 'Player'}
          </p>
          <h1
            className="page-title"
            style={{
              fontSize: 20,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {state.teamName}
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenActivityLogs}
            title="Activity Logs"
          >
            <History size={14} /> Logs
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenExport}
            title="Export PDF / Excel / Backup"
          >
            <Download size={14} /> Export
          </button>
        </div>
      </div>

      {/* Hero Team Vault Card (Single Focal Elevation + Wave Silhouette) */}
      <section className="hero-vault-card anim-card stagger-1">
        <WaveDecor variant="hero" />
        <div className="row-between" style={{ alignItems: 'flex-start', gap: 14 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row-wrap" style={{ marginBottom: 10 }}>
              <span className="badge badge-green">Team Fund</span>
              <span className="badge badge-neutral">{state.teamCode}</span>
            </div>
            <p className="hero-label">Total balance</p>
            <p
              className="tabular-nums font-display"
              style={{
                fontSize: 'clamp(32px, 8vw, 44px)',
                fontWeight: 800,
                lineHeight: 1.1,
                color:
                  totals.currentVaultBalance >= 0
                    ? 'var(--text-primary)'
                    : 'var(--accent-coral)',
              }}
            >
              {formatCurrency(animatedBalance, state.currency)}
            </p>
          </div>
        </div>

        {/* 4 Clean Flat Metric Tiles */}
        <div className="stats-strip" style={{ marginTop: 14 }}>
          <div className="flat-metric">
            <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Collected
            </p>
            <p
              className="tabular-nums"
              style={{ fontSize: 17, fontWeight: 800, color: 'var(--accent-green)', marginTop: 2 }}
            >
              {formatCurrency(totals.totalCollected, state.currency)}
            </p>
          </div>
          <div className="flat-metric">
            <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Kharcha
            </p>
            <p
              className="tabular-nums"
              style={{ fontSize: 17, fontWeight: 800, color: 'var(--accent-coral)', marginTop: 2 }}
            >
              {formatCurrency(totals.totalSpent, state.currency)}
            </p>
          </div>
          <div className="flat-metric">
            <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Pending
            </p>
            <p
              className="tabular-nums"
              style={{ fontSize: 17, fontWeight: 800, color: 'var(--accent-amber)', marginTop: 2 }}
            >
              {formatCurrency(totals.totalPending, state.currency)}
            </p>
          </div>
          <div className="flat-metric">
            <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
              Players
            </p>
            <p
              className="tabular-nums"
              style={{ fontSize: 17, fontWeight: 800, color: 'var(--accent-sky)', marginTop: 2 }}
            >
              {totals.playerCount}
            </p>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="row-wrap" style={{ marginTop: 14 }}>
          {canEdit && (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenNewMatch}>
                <Plus size={16} /> Match
              </button>
              <button type="button" className="btn btn-coral btn-sm" onClick={onOpenNewExpense}>
                <Receipt size={15} /> Kharcha
              </button>
              {state.holders.length >= 2 && totals.currentVaultBalance > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenTransfer}>
                  <ArrowRightLeft size={15} /> Move Paisa
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onShareWhatsApp(latestMatch)}
          >
            <Share2 size={15} /> Share
          </button>
        </div>
      </section>

      {/* Cash Holders — Clean Hairline List Surface */}
      <section className="stack-sm anim-card stagger-2">
        <div className="section-header">
          <h2 className="section-title">Paisa Kis Ke Paas Hai</h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate('finance')}
          >
            All <ArrowUpRight size={14} />
          </button>
        </div>

        {holderSummaries.length === 0 ? (
          <div className="list-surface empty-state">
            <EmptyIllustration kind="wallet" />
            <p style={{ fontSize: 14, fontWeight: 800, marginTop: 6 }}>No wallets yet</p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Cash ya Easypaisa wallet add karein taake match fees jama ho sakein.
            </p>
            {canEdit && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 12 }}
                onClick={() => onNavigate('finance')}
              >
                <Plus size={15} /> Add Wallet
              </button>
            )}
          </div>
        ) : (
          <div className="list-surface">
            {holderSummaries.map((item) => (
              <div
                key={item.holder.id}
                className="list-row card-interactive"
                onClick={() => onNavigate('finance')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onNavigate('finance');
                }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      backgroundColor: item.holder.color,
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 14.5, fontWeight: 700 }}>{item.holder.name}</p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      <Wallet size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      {item.holder.holderType.toUpperCase()} · {item.holder.ownerName}
                    </p>
                  </div>
                </div>
                <p
                  className="tabular-nums"
                  style={{
                    fontSize: 18,
                    fontWeight: 800,
                    color: item.balance >= 0 ? 'var(--accent-green)' : 'var(--accent-coral)',
                  }}
                >
                  {formatCurrency(item.balance, state.currency)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Latest Match & Pending Dues */}
      <div className="grid-cards-2 anim-card stagger-3">
        <section className="stack-sm">
          <div className="section-header">
            <h2 className="section-title">Latest Match</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('matches')}
            >
              All
            </button>
          </div>

          {latestMatch && latestMatchStats ? (
            <div
              className="card card-interactive"
              onClick={() => onOpenMatchDetail(latestMatch.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onOpenMatchDetail(latestMatch.id);
              }}
              style={{ cursor: 'pointer' }}
            >
              <div className="row-between" style={{ marginBottom: 8 }}>
                <span className="badge badge-sky">
                  <Calendar size={12} /> {formatShortDate(latestMatch.date)}
                </span>
                <span
                  className={`badge ${
                    latestMatchStats.pendingCount === 0 ? 'badge-green' : 'badge-amber'
                  }`}
                >
                  {latestMatchStats.paidCount}/{latestMatchStats.playerCount} Paid
                </span>
              </div>
              <p style={{ fontSize: 15.5, fontWeight: 800 }}>{latestMatch.title}</p>
              <div style={{ marginTop: 10 }}>
                <div className="row-between" style={{ fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: 'var(--accent-green)', fontWeight: 700 }}>
                    {formatCurrency(latestMatchStats.collected, state.currency)}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    / {formatCurrency(latestMatchStats.expected, state.currency)}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      transform: `scaleX(${latestMatchStats.progress / 100})`,
                      backgroundColor:
                        latestMatchStats.progress === 100
                          ? 'var(--fill-green)'
                          : 'var(--fill-amber)',
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="list-surface empty-state">
              <EmptyIllustration kind="match" />
              <p style={{ fontSize: 13.5, fontWeight: 800, marginTop: 6 }}>No matches yet</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Sunday match create kar ke players ki fee track karein.
              </p>
              {canEdit && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 10 }}
                  onClick={onOpenNewMatch}
                >
                  <Plus size={15} /> Add Match
                </button>
              )}
            </div>
          )}
        </section>

        <section className="stack-sm">
          <div className="section-header">
            <h2 className="section-title">Pending Dues</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('players')}
            >
              <Users size={14} /> Squad
            </button>
          </div>

          {pendingPlayers.length === 0 ? (
            <div className="list-surface" style={{ padding: 22, textAlign: 'center' }}>
              <CheckCircle2
                size={24}
                style={{ color: 'var(--accent-green)', margin: '0 auto 6px' }}
              />
              <p style={{ fontSize: 14, fontWeight: 800 }}>All Clear</p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Kisi player par koi baqi udhaar nahi hai.
              </p>
            </div>
          ) : (
            <div className="list-surface">
              {pendingPlayers.slice(0, 4).map((ps) => (
                <div key={ps.player.id} className="list-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span
                      className="avatar"
                      style={{
                        width: 32,
                        height: 32,
                        fontSize: 11,
                        backgroundColor: ps.player.avatarColor,
                      }}
                    >
                      {ps.player.name.slice(0, 2).toUpperCase()}
                    </span>
                    <p
                      style={{
                        fontSize: 13.5,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ps.player.name}
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span className="badge badge-amber tabular-nums">
                      {formatCurrency(ps.pendingAmount, state.currency)}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onOpenSettlePlayer(ps.player.id)}
                      >
                        Pay
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Activity — Clean Hairline Timeline */}
      {recentActivity.length > 0 && (
        <section className="stack-sm anim-card stagger-4">
          <div className="section-header">
            <h2 className="section-title">Recent Activity</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onOpenActivityLogs}
            >
              Audit Logs
            </button>
          </div>
          <div className="list-surface">
            {recentActivity.map((act) => (
              <div key={act.id} className="list-row">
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
                    {act.title}
                  </p>
                  <p
                    style={{
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {act.subtitle} · {formatShortDate(act.date)}
                  </p>
                </div>
                <span
                  className={`badge tabular-nums ${
                    act.accent === 'green'
                      ? 'badge-green'
                      : act.accent === 'coral'
                      ? 'badge-coral'
                      : 'badge-sky'
                  }`}
                >
                  {act.kind === 'collection' || act.kind === 'deposit'
                    ? '+'
                    : act.kind === 'expense'
                    ? '-'
                    : ''}
                  {formatCurrency(act.amount, state.currency)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
