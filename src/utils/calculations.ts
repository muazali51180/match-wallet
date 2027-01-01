import type {
  ExpenseCategory,
  Holder,
  MatchRecord,
  Player,
  TeamState,
} from '../types/ledger';

export interface HolderSummary {
  holder: Holder;
  collected: number;
  deposited: number;
  transfersIn: number;
  transfersOut: number;
  spent: number;
  balance: number;
}

export interface PlayerSummary {
  player: Player;
  matchesPlayed: number;
  totalBilled: number;
  totalPaid: number;
  pendingAmount: number;
  unpaidMatchesCount: number;
  lastPlayedDate?: string;
}

export interface ActivityItem {
  id: string;
  kind: 'collection' | 'expense' | 'transfer' | 'deposit';
  title: string;
  subtitle: string;
  amount: number;
  date: string;
  sortKey: string;
  accent: 'green' | 'coral' | 'sky';
}

export const EXPENSE_CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; urduHint: string; color: string }
> = {
  hardball: { label: 'Hardball', urduHint: 'Gend / Ball', color: '#FB7185' },
  ground: { label: 'Ground Fee', urduHint: 'Pitch / Ground', color: '#F59E0B' },
  umpire: { label: 'Umpire', urduHint: 'Umpire / Scorer', color: '#A78BFA' },
  water: { label: 'Water & Ice', urduHint: 'Paani / Baraf', color: '#38BDF8' },
  kit: { label: 'Team Kit', urduHint: 'Bat / Stumps / Tape', color: '#22C55E' },
  food: { label: 'Refreshment', urduHint: 'Chai / Cold Drink', color: '#FB923C' },
  other: { label: 'Other', urduHint: 'Baaki Kharcha', color: '#94A3B8' },
};

export function formatCurrency(amount: number, currency = 'Rs.'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const prefix = safe < 0 ? '-' : '';
  return `${prefix}${currency} ${Math.abs(safe).toLocaleString('en-PK')}`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const mName = months[month] || '';
  return `${day} ${mName} ${String(year).slice(-2)}`;
}

export function computeHolderSummaries(state: TeamState): HolderSummary[] {
  const map = new Map<string, HolderSummary>();
  for (const h of state.holders) {
    map.set(h.id, {
      holder: h,
      collected: 0,
      deposited: 0,
      transfersIn: 0,
      transfersOut: 0,
      spent: 0,
      balance: 0,
    });
  }

  for (const match of state.matches) {
    for (const entry of match.entries) {
      if (entry.payments && entry.payments.length > 0) {
        for (const chunk of entry.payments) {
          if (chunk.amount > 0 && chunk.holderId) {
            const target = map.get(chunk.holderId);
            if (target) {
              target.collected += chunk.amount;
            }
          }
        }
      } else if (entry.paidAmount > 0 && entry.paidToHolderId) {
        const target = map.get(entry.paidToHolderId);
        if (target) {
          target.collected += entry.paidAmount;
        }
      }
    }
  }

  for (const exp of state.expenses) {
    const target = map.get(exp.paidFromHolderId);
    if (target) {
      target.spent += exp.amount;
    }
  }

  for (const tr of state.transfers) {
    const fromTarget = map.get(tr.fromHolderId);
    const toTarget = map.get(tr.toHolderId);
    if (fromTarget) fromTarget.transfersOut += tr.amount;
    if (toTarget) toTarget.transfersIn += tr.amount;
  }

  for (const dep of state.deposits ?? []) {
    const target = map.get(dep.holderId);
    if (target) target.deposited += dep.amount;
  }

  const results: HolderSummary[] = [];
  for (const item of map.values()) {
    item.balance =
      item.collected +
      item.deposited +
      item.transfersIn -
      item.transfersOut -
      item.spent;
    results.push(item);
  }
  return results;
}

export function computePlayerSummaries(state: TeamState): PlayerSummary[] {
  const map = new Map<string, PlayerSummary>();
  for (const p of state.players) {
    map.set(p.id, {
      player: p,
      matchesPlayed: 0,
      totalBilled: 0,
      totalPaid: 0,
      pendingAmount: 0,
      unpaidMatchesCount: 0,
      lastPlayedDate: undefined,
    });
  }

  const sortedMatches = [...state.matches].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  for (const match of sortedMatches) {
    for (const entry of match.entries) {
      const summary = map.get(entry.playerId);
      if (!summary) continue;
      summary.matchesPlayed += 1;
      summary.totalBilled += entry.feeAmount;
      summary.totalPaid += entry.paidAmount;
      if (entry.paidAmount < entry.feeAmount) {
        summary.unpaidMatchesCount += 1;
      }
      summary.lastPlayedDate = match.date;
    }
  }

  const list = Array.from(map.values()).map((item) => ({
    ...item,
    pendingAmount: Math.max(0, item.totalBilled - item.totalPaid),
  }));

  return list.sort((a, b) => {
    if (b.pendingAmount !== a.pendingAmount) {
      return b.pendingAmount - a.pendingAmount;
    }
    return b.matchesPlayed - a.matchesPlayed;
  });
}

export function computeMatchStats(match: MatchRecord) {
  let expected = 0;
  let collected = 0;
  let paidCount = 0;
  let pendingCount = 0;

  for (const e of match.entries) {
    expected += e.feeAmount;
    collected += e.paidAmount;
    if (e.paidAmount >= e.feeAmount) {
      paidCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  const pendingAmount = Math.max(0, expected - collected);
  const progress = expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : 0;

  return {
    playerCount: match.entries.length,
    expected,
    collected,
    pendingAmount,
    paidCount,
    pendingCount,
    progress,
  };
}

export function computeClubTotals(state: TeamState) {
  let totalExpected = 0;
  let totalCollected = 0;
  for (const m of state.matches) {
    for (const e of m.entries) {
      totalExpected += e.feeAmount;
      totalCollected += e.paidAmount;
    }
  }
  const totalSpent = state.expenses.reduce((acc, exp) => acc + exp.amount, 0);
  const totalDeposited = (state.deposits ?? []).reduce(
    (acc, dep) => acc + dep.amount,
    0
  );
  const totalPending = Math.max(0, totalExpected - totalCollected);
  const currentVaultBalance = totalCollected + totalDeposited - totalSpent;

  return {
    totalExpected,
    totalCollected,
    totalDeposited,
    totalSpent,
    totalPending,
    currentVaultBalance,
    matchCount: state.matches.length,
    playerCount: state.players.length,
  };
}

export function computeRecentActivity(state: TeamState, limit = 15): ActivityItem[] {
  const playerMap = new Map(state.players.map((p) => [p.id, p.name]));
  const holderMap = new Map(state.holders.map((h) => [h.id, h.name]));
  const items: ActivityItem[] = [];

  for (const m of state.matches) {
    const stats = computeMatchStats(m);
    if (stats.collected > 0) {
      items.push({
        id: `match-col-${m.id}`,
        kind: 'collection',
        title: `${m.title} Collection`,
        subtitle: `${stats.paidCount}/${stats.playerCount} players paid · ${m.ground}`,
        amount: stats.collected,
        date: m.date,
        sortKey: m.createdAt || m.date,
        accent: 'green',
      });
    }
  }

  for (const exp of state.expenses) {
    const hName = holderMap.get(exp.paidFromHolderId) || 'Cash';
    items.push({
      id: `exp-${exp.id}`,
      kind: 'expense',
      title: exp.title,
      subtitle: `Diya: ${exp.paidTo} · From: ${hName}`,
      amount: exp.amount,
      date: exp.date,
      sortKey: exp.createdAt || exp.date,
      accent: 'coral',
    });
  }

  for (const tr of state.transfers) {
    const fromName = holderMap.get(tr.fromHolderId) || 'Holder';
    const toName = holderMap.get(tr.toHolderId) || 'Holder';
    items.push({
      id: `tr-${tr.id}`,
      kind: 'transfer',
      title: `${fromName} → ${toName}`,
      subtitle: tr.note || 'Paisa handover / transfer',
      amount: tr.amount,
      date: tr.date,
      sortKey: tr.createdAt || tr.date,
      accent: 'sky',
    });
  }

  for (const dep of state.deposits ?? []) {
    const hName = holderMap.get(dep.holderId) || 'Wallet';
    items.push({
      id: `dep-${dep.id}`,
      kind: 'deposit',
      title: `Added to ${hName}`,
      subtitle: dep.note || 'Money added',
      amount: dep.amount,
      date: dep.date,
      sortKey: dep.createdAt || dep.date,
      accent: 'green',
    });
  }

  // Keep playerMap referenced so unused lint doesn't trigger if extended
  void playerMap;

  return items
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .slice(0, limit);
}

export function generateWhatsAppSummary(state: TeamState, match?: MatchRecord): string {
  const totals = computeClubTotals(state);
  const holderSummaries = computeHolderSummaries(state);
  const playerMap = new Map(state.players.map((p) => [p.id, p]));

  const lines: string[] = [];
  lines.push(`🏏 *${state.teamName}* (${state.teamCode})`);

  if (match) {
    const stats = computeMatchStats(match);
    lines.push(`📅 *${match.title}* — ${formatShortDate(match.date)} (${match.ground})`);
    lines.push(
      `💰 Collected: *${formatCurrency(stats.collected, state.currency)}* / ${formatCurrency(stats.expected, state.currency)} (${stats.paidCount}/${stats.playerCount} Paid)`
    );
    const unpaidPlayers = match.entries
      .filter((e) => e.paidAmount < e.feeAmount)
      .map((e) => {
        const p = playerMap.get(e.playerId);
        const rem = e.feeAmount - e.paidAmount;
        return `• ${p ? p.name : 'Player'}: ${formatCurrency(rem, state.currency)}`;
      });
    if (unpaidPlayers.length > 0) {
      lines.push(`⏳ *Pending:*`);
      lines.push(...unpaidPlayers);
    } else {
      lines.push(`✅ Sab players ne payment kar di!`);
    }
  }

  lines.push('');
  lines.push(`🏦 *Team Fund Balance:* ${formatCurrency(totals.currentVaultBalance, state.currency)}`);
  lines.push(`👛 *Paisa Kis Ke Paas Hai:*`);
  for (const hs of holderSummaries) {
    lines.push(`• ${hs.holder.name}: ${formatCurrency(hs.balance, state.currency)}`);
  }

  return lines.join('\n');
}

/**
 * Reconciles split payment chunks when a player's paidAmount is adjusted.
 * - Increases append a new chunk to `holderId`.
 * - Decreases trim from the most recent chunk(s) so prior wallet balances remain accurate.
 * - Unchanged amounts preserve existing chunks intact.
 */
export function reconcilePaymentChunks(
  prevPayments: { amount: number; holderId: string; date: string }[],
  nextPaidAmount: number,
  holderId: string,
  date: string
): { amount: number; holderId: string; date: string }[] {
  const safeTarget = Math.max(0, Math.round(nextPaidAmount));
  if (safeTarget <= 0) return [];

  const validPrev = prevPayments.filter((c) => c.amount > 0 && c.holderId);
  if (validPrev.length === 0) {
    return [{ amount: safeTarget, holderId, date }];
  }

  const currentTotal = validPrev.reduce((sum, c) => sum + c.amount, 0);
  if (safeTarget === currentTotal) {
    return validPrev;
  }
  if (safeTarget > currentTotal) {
    return [...validPrev, { amount: safeTarget - currentTotal, holderId, date }];
  }

  // Trim excess from the end without collapsing earlier wallet splits
  let toRemove = currentTotal - safeTarget;
  const trimmed = [...validPrev];
  while (toRemove > 0 && trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1];
    if (last.amount <= toRemove) {
      toRemove -= last.amount;
      trimmed.pop();
    } else {
      trimmed[trimmed.length - 1] = { ...last, amount: last.amount - toRemove };
      toRemove = 0;
    }
  }
  return trimmed;
}
