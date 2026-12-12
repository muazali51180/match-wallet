import React from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  CalendarDays,
  Check,
  Clock,
  FileSpreadsheet,
  FileText,
  Home,
  Lock,
  MessageCircle,
  Plus,
  Receipt,
  Shield,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import type { AuthSessionUser } from '../utils/supabaseClient';
import type { TeamSession } from '../utils/sync';
import { EmptyIllustration } from './ModernIllustrations';
import { WaveDecor } from './WaveDecor';

type PreviewTabKey = 'home' | 'matches' | 'players' | 'finance';

interface TabVisualSpec {
  badge: string;
  title: string;
  ctaLabel: string;
  activeStep: number;
  illustration: 'wallet' | 'match' | 'player' | 'activity';
}

const TAB_VISUALS: Record<PreviewTabKey, TabVisualSpec> = {
  home: {
    badge: 'Home',
    title: 'Team Fund View',
    ctaLabel: 'Start Account / Team',
    activeStep: 4,
    illustration: 'activity',
  },
  matches: {
    badge: 'Matches',
    title: 'Sunday Match Fees',
    ctaLabel: 'Start Account / Team',
    activeStep: 2,
    illustration: 'match',
  },
  players: {
    badge: 'Squad',
    title: 'Players & My Khata',
    ctaLabel: 'Start Account / Team',
    activeStep: 1,
    illustration: 'player',
  },
  finance: {
    badge: 'Paisa',
    title: 'Wallets & Kharcha',
    ctaLabel: 'Start Account / Team',
    activeStep: 3,
    illustration: 'wallet',
  },
};

const FLOW_STEPS = [
  { n: '1', label: 'Squad', icon: Users },
  { n: '2', label: 'Match', icon: CalendarDays },
  { n: '3', label: 'Paisa', icon: Wallet },
  { n: '4', label: 'Home', icon: Home },
];

export const PreTeamGuide: React.FC<{
  tab: PreviewTabKey;
  session: TeamSession;
  authUser: AuthSessionUser | null;
  onOpenTeam: () => void;
}> = ({ tab, session, authUser, onOpenTeam }) => {
  const spec = TAB_VISUALS[tab];
  const isPending = session.mode === 'pending';

  return (
    <div className="stack-lg view-enter">
      {/* 1. Compact Visual Wave Banner (Zero Paragraphs!) */}
      <section className="wave-auth-card anim-card stagger-1">
        <WaveDecor />
        <div className="wave-body stack-md">
          <div className="row-between" style={{ alignItems: 'center' }}>
            <div className="stack-xs">
              <span className="badge badge-green" style={{ width: 'fit-content' }}>
                {isPending ? (
                  <>
                    <Clock size={11} /> Waiting Admin
                  </>
                ) : (
                  spec.badge
                )}
              </span>
              <h1 className="page-title" style={{ fontSize: 22, marginTop: 4 }}>
                {isPending ? session.teamName || 'Pending' : spec.title}
              </h1>
            </div>
            <div className="visual-float" style={{ flexShrink: 0 }}>
              <EmptyIllustration kind={spec.illustration} />
            </div>
          </div>

          <button
            type="button"
            className="wave-cta-pill"
            style={{ width: '100%' }}
            onClick={onOpenTeam}
          >
            <Shield size={16} />
            {isPending
              ? 'Check Approval'
              : authUser
              ? 'Create / Join Team'
              : spec.ctaLabel}
            <span className="pulse-nudge">
              <ArrowRight size={16} />
            </span>
          </button>
        </div>
      </section>

      {/* 2. Animated Visual Demo Cards (Icons + Numbers Only, No Paragraphs!) */}
      {tab === 'home' && (
        <div className="stack-md">
          <section className="card stack-sm anim-card stagger-2">
            <div className="row-between">
              <span className="badge badge-green">Live Meter</span>
              <span className="tabular-nums" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-green)' }}>
                Rs. 1,800
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ transform: 'scaleX(0.82)' }} />
            </div>
            <div className="grid-2" style={{ gap: 8 }}>
              <div className="card-nested row-between" style={{ padding: '9px 11px' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-green)' }}>✔ Paid</span>
                <strong className="tabular-nums" style={{ fontSize: 13 }}>Rs. 1,000</strong>
              </div>
              <div className="card-nested row-between" style={{ padding: '9px 11px' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-amber)' }}>⏳ Due</span>
                <strong className="tabular-nums" style={{ fontSize: 13 }}>Rs. 100</strong>
              </div>
            </div>
          </section>

          <section className="card row-between anim-card stagger-3" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                className="icon-squircle"
                style={{ backgroundColor: 'var(--accent-green-bg)', color: 'var(--accent-green)' }}
              >
                <MessageCircle size={19} />
              </span>
              <div>
                <p style={{ fontSize: 14, fontWeight: 800 }}>1-Tap Share</p>
                <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>WhatsApp · PDF · Excel</p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <span className="badge badge-coral">
                <FileText size={11} /> PDF
              </span>
              <span className="badge badge-green">
                <FileSpreadsheet size={11} /> Excel
              </span>
            </div>
          </section>
        </div>
      )}

      {tab === 'matches' && (
        <div className="stack-md">
          <section className="card stack-sm anim-card stagger-2">
            <div className="row-between">
              <span className="badge badge-green">Match #1</span>
              <span className="badge badge-neutral">11 Players</span>
            </div>
            <div className="grid-cards-3" style={{ gap: 8, gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <div className="card-nested" style={{ textAlign: 'center', padding: '10px 6px' }}>
                <p style={{ fontSize: 11, color: 'var(--accent-green)', fontWeight: 800 }}>FULL</p>
                <p className="tabular-nums" style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>
                  Rs 100 ✔
                </p>
              </div>
              <div className="card-nested" style={{ textAlign: 'center', padding: '10px 6px' }}>
                <p style={{ fontSize: 11, color: 'var(--accent-amber)', fontWeight: 800 }}>HALF</p>
                <p className="tabular-nums" style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>
                  Rs 50 ◐
                </p>
              </div>
              <div className="card-nested" style={{ textAlign: 'center', padding: '10px 6px' }}>
                <p style={{ fontSize: 11, color: 'var(--accent-coral)', fontWeight: 800 }}>DUE</p>
                <p className="tabular-nums" style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>
                  Rs 0 ⏳
                </p>
              </div>
            </div>
          </section>

          <section className="card row-between anim-card stagger-3">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                className="icon-squircle"
                style={{ backgroundColor: 'var(--accent-sky-bg)', color: 'var(--accent-sky)' }}
              >
                <UserPlus size={19} />
              </span>
              <div>
                <p style={{ fontSize: 14, fontWeight: 800 }}>Guest Player</p>
                <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>1-Tap Add · Custom Fee</p>
              </div>
            </div>
            <span className="badge badge-sky">
              <Plus size={11} /> Guest
            </span>
          </section>
        </div>
      )}

      {tab === 'players' && (
        <div className="stack-md">
          <section className="card stack-sm anim-card stagger-2">
            <div className="row-between">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="avatar" style={{ backgroundColor: '#C2F542' }}>AM</span>
                <div>
                  <span className="badge badge-green">My Khata</span>
                  <p style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>Player Card</p>
                </div>
              </div>
              <span className="badge badge-neutral">4 Matches</span>
            </div>
            <div className="grid-2" style={{ gap: 8 }}>
              <div className="card-nested row-between" style={{ padding: '9px 11px' }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Paid</span>
                <strong className="tabular-nums" style={{ fontSize: 14, color: 'var(--accent-green)' }}>
                  Rs 400
                </strong>
              </div>
              <div className="card-nested row-between" style={{ padding: '9px 11px' }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Due</span>
                <strong className="tabular-nums" style={{ fontSize: 14, color: 'var(--accent-green)' }}>
                  Clear ✔
                </strong>
              </div>
            </div>
          </section>

          <section className="card row-between anim-card stagger-3">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                className="icon-squircle"
                style={{ backgroundColor: 'var(--accent-amber-bg)', color: 'var(--accent-amber)' }}
              >
                <UserCheck size={19} />
              </span>
              <div>
                <p style={{ fontSize: 14, fontWeight: 800 }}>Udhaar Settle</p>
                <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Regular · Guest</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="badge badge-coral">Due</span>
              <span className="pulse-nudge">
                <ArrowRight size={14} style={{ color: 'var(--accent-green)' }} />
              </span>
              <span className="badge badge-green">
                <Check size={11} /> Clear
              </span>
            </div>
          </section>
        </div>
      )}

      {tab === 'finance' && (
        <div className="stack-md">
          <section className="card stack-sm anim-card stagger-2">
            <div className="row-between">
              <span className="badge badge-green">Wallets</span>
              <span className="badge badge-amber">
                <Lock size={11} /> Rs 0 Guard
              </span>
            </div>
            <div className="grid-2" style={{ gap: 8 }}>
              <div className="card-nested row-between" style={{ padding: '10px 12px' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>💵 Cash</span>
                <strong className="tabular-nums" style={{ fontSize: 13.5, color: 'var(--accent-green)' }}>
                  Rs 1,200
                </strong>
              </div>
              <div className="card-nested row-between" style={{ padding: '10px 12px' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>📱 Online</span>
                <strong className="tabular-nums" style={{ fontSize: 13.5, color: 'var(--accent-sky)' }}>
                  Rs 600
                </strong>
              </div>
            </div>
          </section>

          <section className="card row-between anim-card stagger-3" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                className="icon-squircle"
                style={{ backgroundColor: 'var(--accent-coral-bg)', color: 'var(--accent-coral)' }}
              >
                <Receipt size={19} />
              </span>
              <div>
                <p style={{ fontSize: 14, fontWeight: 800 }}>Kharcha &amp; Transfer</p>
                <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Ball · Ground · Water</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="badge badge-green">Cash</span>
              <span className="pulse-nudge">
                <ArrowRightLeft size={14} style={{ color: 'var(--accent-sky)' }} />
              </span>
              <span className="badge badge-sky">Easypaisa</span>
            </div>
          </section>
        </div>
      )}

      {/* 3. Visual Step-by-Step Sequence Pills */}
      <div className="card-compact anim-card stagger-4" style={{ padding: '10px 12px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 6,
          }}
        >
          {FLOW_STEPS.map((st, idx) => {
            const Icon = st.icon;
            const isActive = idx + 1 === spec.activeStep;
            return (
              <div
                key={st.n}
                style={{
                  borderRadius: 12,
                  padding: '8px 4px',
                  textAlign: 'center',
                  backgroundColor: isActive ? 'var(--accent-green-bg)' : 'var(--bg-surface-2)',
                  border: isActive
                    ? '1px solid var(--accent-green-border)'
                    : '1px solid var(--border-subtle)',
                  color: isActive ? 'var(--accent-green)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={15} style={{ margin: '0 auto 3px', display: 'block' }} />
                <p style={{ fontSize: 11, fontWeight: 800 }}>
                  {st.n}. {st.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
