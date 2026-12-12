import type { FriendInviteRole, TeamState } from '../types/ledger';

const STORAGE_KEY = 'paisatrack_team_state_v2';

export function loadSavedState(): TeamState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TeamState;
    if (!parsed || !Array.isArray(parsed.players) || !Array.isArray(parsed.holders)) {
      return null;
    }
    const defaultIds = new Set(['h-me-cash', 'h-me-online']);
    const usedIds = new Set<string>();
    for (const m of parsed.matches || []) {
      for (const e of m.entries || []) {
        if (e.paidToHolderId) usedIds.add(e.paidToHolderId);
        for (const p of e.payments || []) {
          if (p.holderId) usedIds.add(p.holderId);
        }
      }
    }
    for (const exp of parsed.expenses || []) {
      if (exp.paidFromHolderId) usedIds.add(exp.paidFromHolderId);
    }
    for (const tr of parsed.transfers || []) {
      if (tr.fromHolderId) usedIds.add(tr.fromHolderId);
      if (tr.toHolderId) usedIds.add(tr.toHolderId);
    }
    const filteredHolders = parsed.holders.filter(
      (h) => !defaultIds.has(h.id) || usedIds.has(h.id)
    );
    return filteredHolders.length === parsed.holders.length
      ? parsed
      : { ...parsed, holders: filteredHolders };
  } catch {
    return null;
  }
}

export function persistState(state: TeamState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors on very old browsers
  }
}

export interface ParsedInvite {
  teamCode: string;
  role: FriendInviteRole;
}

export function buildInviteLink(
  teamCode: string,
  role: FriendInviteRole = 'viewer'
): string {
  const cleanCode = teamCode.trim().toUpperCase();
  const isApkShell =
    window.location.protocol === 'file:' ||
    window.location.hostname === 'appassets.matchwallet.local';
  if (isApkShell) {
    return `https://muazali51180.github.io/match-wallet/#invite=${encodeURIComponent(`${cleanCode}:${role}`)}`;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#invite=${encodeURIComponent(`${cleanCode}:${role}`)}`;
}

export async function copyToClipboardSafe(text: string): Promise<boolean> {
  const win = window as Window & {
    AndroidBridge?: { copyText?: (val: string) => boolean };
  };
  if (win.AndroidBridge && typeof win.AndroidBridge.copyText === 'function') {
    try {
      if (win.AndroidBridge.copyText(text)) return true;
    } catch {
      // Fall through to standard clipboard
    }
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function parseInviteInput(rawInput: string): ParsedInvite | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let token = trimmed;
  if (token.includes('#invite=')) {
    token = decodeURIComponent(token.slice(token.indexOf('#invite=') + 8));
  }

  if (token.includes(':')) {
    const [codePart, rolePart] = token.split(':');
    const cleanCode = (codePart || '').trim().toUpperCase();
    if (!cleanCode) return null;
    const role: FriendInviteRole =
      rolePart?.trim().toLowerCase() === 'cashier' ? 'cashier' : 'viewer';
    return { teamCode: cleanCode, role };
  }

  // Plain team code typed directly (e.g. BAGIWA-26) defaults to viewer
  if (/^[A-Za-z0-9-]{3,24}$/.test(token)) {
    return { teamCode: token.toUpperCase(), role: 'viewer' };
  }

  return null;
}

export function readInviteFromHash(): ParsedInvite | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.includes('invite=')) return null;
    return parseInviteInput(hash);
  } catch {
    return null;
  }
}
