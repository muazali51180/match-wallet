import type { TeamState } from '../types/ledger';

/**
 * Extracts and normalizes a Team Code from raw input, URL hashes (#code= / #invite=),
 * or pasted WhatsApp invite text (e.g. "*MW-7K4P*" or full share links).
 */
export function normalizeTeamCodeInput(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  const hashMatch = trimmed.match(/[#?&](?:code|invite)=([A-Za-z0-9-]{3,24})/i);
  if (hashMatch?.[1]) {
    return hashMatch[1].trim().toUpperCase();
  }

  const mwMatch = trimmed.match(/\b(MW-[A-Z0-9]{3,12})\b/i);
  if (mwMatch?.[1]) {
    return mwMatch[1].toUpperCase();
  }

  return trimmed
    .replace(/^[\s"'`*_([]+|[\s"'`*_)\]]+$/g, '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

/** Returns true when a ledger holds no players, matches, expenses, wallets, transfers, or deposits. */
export function isEmptyTeamLedger(state: Pick<TeamState, 'players' | 'matches' | 'expenses' | 'transfers' | 'holders' | 'deposits'>): boolean {
  return (
    state.players.length === 0 &&
    state.matches.length === 0 &&
    state.expenses.length === 0 &&
    state.transfers.length === 0 &&
    state.holders.length === 0 &&
    (state.deposits?.length ?? 0) === 0
  );
}
