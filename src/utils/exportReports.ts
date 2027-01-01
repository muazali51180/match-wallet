import type { TeamState } from '../types/ledger';
import {
  computeClubTotals,
  computeHolderSummaries,
  computeMatchStats,
  computePlayerSummaries,
  EXPENSE_CATEGORY_META,
  formatCurrency,
  formatShortDate,
} from './calculations.ts';

export function escapeCsv(val: string | number): string {
  let s = String(val ?? '');
  // Neutralize spreadsheet formula injection (Excel / Google Sheets)
  if (typeof val === 'string' && /^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/** Export comprehensive UTF-8 BOM CSV readable cleanly in Microsoft Excel & Google Sheets */
export function exportTeamExcelCsv(state: TeamState): void {
  const totals = computeClubTotals(state);
  const holders = computeHolderSummaries(state);
  const players = computePlayerSummaries(state);

  const rows: string[] = [];
  rows.push(['Match Wallet Ledger Report', state.teamName, state.teamCode].map(escapeCsv).join(','));
  rows.push(['Generated On', new Date().toISOString().slice(0, 16).replace('T', ' ')].map(escapeCsv).join(','));
  rows.push('');

  rows.push('TEAM SUMMARY');
  rows.push(['Total Balance', 'Collected Fees', 'Added Deposits', 'Total Kharcha', 'Pending Dues'].map(escapeCsv).join(','));
  rows.push(
    [
      totals.currentVaultBalance,
      totals.totalCollected,
      totals.totalDeposited,
      totals.totalSpent,
      totals.totalPending,
    ]
      .map(escapeCsv)
      .join(',')
  );
  rows.push('');

  rows.push('WALLETS (PAISA KIS KE PAAS HAI)');
  rows.push(['Wallet', 'Holder', 'Type', 'In', 'Out', 'Balance'].map(escapeCsv).join(','));
  for (const h of holders) {
    rows.push(
      [
        h.holder.name,
        h.holder.ownerName,
        h.holder.holderType.toUpperCase(),
        h.collected + h.deposited + h.transfersIn,
        h.spent + h.transfersOut,
        h.balance,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  rows.push('');

  rows.push('SQUAD LEDGER');
  rows.push(['Player', 'Type', 'Role', 'Matches', 'Billed', 'Paid', 'Pending'].map(escapeCsv).join(','));
  for (const ps of players) {
    rows.push(
      [
        ps.player.name,
        ps.player.type,
        ps.player.role,
        ps.matchesPlayed,
        ps.totalBilled,
        ps.totalPaid,
        ps.pendingAmount,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  rows.push('');

  rows.push('MATCHES');
  rows.push(['Title', 'Date', 'Ground', 'Players', 'Collected', 'Expected', 'Pending'].map(escapeCsv).join(','));
  for (const m of state.matches) {
    const st = computeMatchStats(m);
    rows.push(
      [
        m.title,
        m.date,
        m.ground,
        st.playerCount,
        st.collected,
        st.expected,
        st.pendingAmount,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  rows.push('');

  rows.push('KHARCHA (EXPENSES)');
  rows.push(['Date', 'Title', 'Category', 'Paid To', 'Amount'].map(escapeCsv).join(','));
  for (const exp of state.expenses) {
    rows.push(
      [
        exp.date,
        exp.title,
        EXPENSE_CATEGORY_META[exp.category]?.label || exp.category,
        exp.paidTo,
        exp.amount,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + rows.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const slug = state.teamCode.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'match-wallet';
  downloadBlob(blob, `${slug}-ledger.csv`);
}

/** Download full Cloud Backup JSON snapshot */
export function exportTeamJsonBackup(state: TeamState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const slug = state.teamCode.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'match-wallet';
  downloadBlob(blob, `${slug}-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

/** Open crisp formatted Print / Save-as-PDF Ledger Report */
export function exportTeamPdfPrint(state: TeamState): void {
  const totals = computeClubTotals(state);
  const holders = computeHolderSummaries(state);
  const players = computePlayerSummaries(state);

  const win = window.open('', '_blank', 'width=860,height=920');
  if (!win) {
    window.print();
    return;
  }

  const walletRows = holders
    .map(
      (h) =>
        `<tr><td>${escapeHtml(h.holder.name)}</td><td>${escapeHtml(h.holder.ownerName)}</td><td>${escapeHtml(h.holder.holderType.toUpperCase())}</td><td class="num">${escapeHtml(formatCurrency(h.balance, state.currency))}</td></tr>`
    )
    .join('');

  const playerRows = players
    .map(
      (p) =>
        `<tr><td>${escapeHtml(p.player.name)}</td><td>${escapeHtml(p.player.type)}</td><td class="num">${p.matchesPlayed}</td><td class="num">${escapeHtml(formatCurrency(p.totalPaid, state.currency))}</td><td class="num">${escapeHtml(formatCurrency(p.pendingAmount, state.currency))}</td></tr>`
    )
    .join('');

  const expenseRows = state.expenses
    .map(
      (e) =>
        `<tr><td>${escapeHtml(formatShortDate(e.date))}</td><td>${escapeHtml(e.title)}</td><td>${escapeHtml(e.paidTo)}</td><td class="num">${escapeHtml(formatCurrency(e.amount, state.currency))}</td></tr>`
    )
    .join('');

  win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(state.teamName)} — Ledger PDF</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; padding: 28px; color: #101828; max-width: 820px; margin: 0 auto; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .sub { color: #475467; font-size: 13px; margin-bottom: 18px; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 22px; }
  .stat { border: 1px solid #d0d5dd; border-radius: 10px; padding: 10px 12px; }
  .stat-k { font-size: 11px; color: #667085; text-transform: uppercase; font-weight: 700; }
  .stat-v { font-size: 18px; font-weight: 800; margin-top: 2px; }
  h2 { font-size: 15px; margin: 22px 0 8px; border-bottom: 1px solid #e4e7ec; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #eaecf0; }
  th { color: #475467; font-size: 11.5px; text-transform: uppercase; }
  .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <h1>${escapeHtml(state.teamName)} (${escapeHtml(state.teamCode)})</h1>
  <div class="sub">Match Wallet Financial Report · ${escapeHtml(new Date().toLocaleDateString())}</div>
  <div class="stats">
    <div class="stat"><div class="stat-k">Balance</div><div class="stat-v">${escapeHtml(formatCurrency(totals.currentVaultBalance, state.currency))}</div></div>
    <div class="stat"><div class="stat-k">Collected</div><div class="stat-v">${escapeHtml(formatCurrency(totals.totalCollected, state.currency))}</div></div>
    <div class="stat"><div class="stat-k">Kharcha</div><div class="stat-v">${escapeHtml(formatCurrency(totals.totalSpent, state.currency))}</div></div>
    <div class="stat"><div class="stat-k">Pending</div><div class="stat-v">${escapeHtml(formatCurrency(totals.totalPending, state.currency))}</div></div>
  </div>
  <h2>Wallets</h2>
  <table><thead><tr><th>Wallet</th><th>Holder</th><th>Type</th><th class="num">Balance</th></tr></thead><tbody>${walletRows || '<tr><td colspan="4">No wallets</td></tr>'}</tbody></table>
  <h2>Squad Ledger</h2>
  <table><thead><tr><th>Player</th><th>Type</th><th class="num">Matches</th><th class="num">Paid</th><th class="num">Pending</th></tr></thead><tbody>${playerRows || '<tr><td colspan="5">No players</td></tr>'}</tbody></table>
  <h2>Kharcha</h2>
  <table><thead><tr><th>Date</th><th>Item</th><th>Paid To</th><th class="num">Amount</th></tr></thead><tbody>${expenseRows || '<tr><td colspan="4">No expenses</td></tr>'}</tbody></table>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
