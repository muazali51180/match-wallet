import type { TeamChatMessage, TeamRole, TeamState } from '../types/ledger';

const STORAGE_KEY = 'paisatrack_team_state_v2';
const DEVICE_ID_KEY = 'match_wallet_device_id_v1';
const SESSION_KEY = 'match_wallet_session_v2';
const CHAT_SEEN_PREFIX = 'match_wallet_chat_seen_v1';
const MAX_SEEN_IDS = 200;

export interface ChatSeenState {
  lastSeenAt: string;
  seenIds: string[];
}

function getChatSeenStorageKey(teamCode: string, userKey: string): string {
  const cleanTeam = (teamCode || '').trim().toUpperCase();
  const cleanUser = (userKey || 'local').trim();
  return `${CHAT_SEEN_PREFIX}_${cleanTeam}_${cleanUser}`;
}

export function loadChatSeen(teamCode: string, userKey: string): ChatSeenState {
  if (!teamCode) return { lastSeenAt: '', seenIds: [] };
  try {
    const raw = window.localStorage.getItem(getChatSeenStorageKey(teamCode, userKey));
    if (!raw) return { lastSeenAt: '', seenIds: [] };
    const parsed = JSON.parse(raw) as Partial<ChatSeenState>;
    return {
      lastSeenAt: typeof parsed.lastSeenAt === 'string' ? parsed.lastSeenAt : '',
      seenIds: Array.isArray(parsed.seenIds)
        ? parsed.seenIds.filter((id): id is string => typeof id === 'string').slice(-MAX_SEEN_IDS)
        : [],
    };
  } catch {
    return { lastSeenAt: '', seenIds: [] };
  }
}

export function saveChatSeen(teamCode: string, userKey: string, seen: ChatSeenState): void {
  if (!teamCode) return;
  try {
    window.localStorage.setItem(
      getChatSeenStorageKey(teamCode, userKey),
      JSON.stringify({
        lastSeenAt: seen.lastSeenAt,
        seenIds: seen.seenIds.slice(-MAX_SEEN_IDS),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function isChatMessageFromUser(
  msg: TeamChatMessage,
  authUserId?: string,
  deviceId?: string
): boolean {
  if (authUserId && msg.senderUserId === authUserId) return true;
  if (deviceId && msg.senderDeviceId === deviceId) return true;
  return false;
}

export function isChatMessageUnread(
  msg: TeamChatMessage,
  seen: ChatSeenState,
  authUserId?: string,
  deviceId?: string
): boolean {
  if (!msg || !msg.id) return false;
  if (isChatMessageFromUser(msg, authUserId, deviceId)) return false;
  if (seen.seenIds.includes(msg.id)) return false;
  if (seen.lastSeenAt && msg.createdAt && msg.createdAt <= seen.lastSeenAt) return false;
  return true;
}

export function getUnreadChatMessages(
  messages: TeamChatMessage[] = [],
  seen: ChatSeenState,
  authUserId?: string,
  deviceId?: string
): TeamChatMessage[] {
  return messages.filter((msg) => isChatMessageUnread(msg, seen, authUserId, deviceId));
}

export function advanceChatSeen(
  prev: ChatSeenState,
  messages: TeamChatMessage[] = []
): ChatSeenState {
  let lastSeenAt = prev.lastSeenAt;
  const seenSet = new Set(prev.seenIds);
  for (const msg of messages) {
    if (!msg || !msg.id) continue;
    seenSet.add(msg.id);
    if (msg.createdAt && (!lastSeenAt || msg.createdAt > lastSeenAt)) {
      lastSeenAt = msg.createdAt;
    }
  }
  const seenIds = Array.from(seenSet).slice(-MAX_SEEN_IDS);
  const unchanged =
    lastSeenAt === prev.lastSeenAt &&
    seenIds.length === prev.seenIds.length &&
    seenIds.every((id, idx) => id === prev.seenIds[idx]);
  return unchanged ? prev : { lastSeenAt, seenIds };
}

export type SessionMode = 'unset' | 'active' | 'pending' | 'rejected';

export interface TeamSession {
  mode: SessionMode;
  teamCode: string;
  teamName: string;
  memberName: string;
  role: TeamRole;
}

export function rotateDeviceId(): string {
  const nextId = `mw-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
  try {
    window.localStorage.setItem(DEVICE_ID_KEY, nextId);
  } catch {
    // Ignore storage errors
  }
  return nextId;
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const created = `mw-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `mw-mem-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function loadSavedState(expectedTeamCode?: string): TeamState | null {
  try {
    const key = expectedTeamCode
      ? `${STORAGE_KEY}_${expectedTeamCode.trim().toUpperCase()}`
      : STORAGE_KEY;
    const raw =
      window.localStorage.getItem(key) ||
      (!expectedTeamCode ? window.localStorage.getItem(STORAGE_KEY) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TeamState;
    if (!parsed || !Array.isArray(parsed.players) || !Array.isArray(parsed.holders)) {
      return null;
    }
    if (
      expectedTeamCode &&
      parsed.teamCode.trim().toUpperCase() !== expectedTeamCode.trim().toUpperCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function persistState(state: TeamState): void {
  try {
    const code = state.teamCode.trim().toUpperCase();
    const json = JSON.stringify(state);
    window.localStorage.setItem(STORAGE_KEY, json);
    if (code) {
      window.localStorage.setItem(`${STORAGE_KEY}_${code}`, json);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTeamSession(): TeamSession {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TeamSession;
      if (parsed && parsed.mode) {
        return parsed;
      }
    }
    // Seamless migration for existing team owners (e.g. Bagiwal Cricket Team / BAGIWA-26)
    const legacy = loadSavedState();
    if (
      legacy &&
      legacy.teamCode &&
      (legacy.teamName !== 'My Cricket Team' ||
        legacy.players.length > 0 ||
        legacy.holders.length > 0 ||
        legacy.matches.length > 0)
    ) {
      const migrated: TeamSession = {
        mode: 'active',
        teamCode: legacy.teamCode.trim().toUpperCase(),
        teamName: legacy.teamName,
        memberName:
          legacy.adminName ||
          (legacy.activeUserName && legacy.activeUserName !== 'Me'
            ? legacy.activeUserName
            : 'Admin'),
        role: legacy.activeUserRole || 'admin',
      };
      saveTeamSession(migrated);
      return migrated;
    }
  } catch {
    // Ignore storage parse error
  }
  return {
    mode: 'unset',
    teamCode: '',
    teamName: '',
    memberName: '',
    role: 'viewer',
  };
}

export function saveTeamSession(session: TeamSession): void {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function clearTeamSession(): void {
  saveTeamSession({
    mode: 'unset',
    teamCode: '',
    teamName: '',
    memberName: '',
    role: 'viewer',
  });
}

export function readPrefilledCodeFromHash(): string | null {
  try {
    const hash = window.location.hash || '';
    if (hash.includes('code=')) {
      const val = decodeURIComponent(hash.slice(hash.indexOf('code=') + 5))
        .split('&')[0]
        .trim()
        .toUpperCase();
      return val || null;
    }
    if (hash.includes('invite=')) {
      const raw = decodeURIComponent(hash.slice(hash.indexOf('invite=') + 7))
        .split('&')[0]
        .split(':')[0]
        .trim()
        .toUpperCase();
      return raw || null;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildPublicJoinUrl(teamCode: string): string {
  const cleanCode = teamCode.trim().toUpperCase();
  const isApkShell =
    window.location.protocol === 'file:' ||
    window.location.hostname === 'appassets.matchwallet.local';
  const base = isApkShell
    ? 'https://muazali51180.github.io/match-wallet/'
    : `${window.location.origin}${window.location.pathname}`;
  return `${base}#code=${encodeURIComponent(cleanCode)}`;
}

export function buildWhatsAppInviteText(teamName: string, teamCode: string): string {
  const cleanCode = teamCode.trim().toUpperCase();
  const joinUrl = buildPublicJoinUrl(cleanCode);
  return [
    `🏏 *${teamName}* — Match Wallet`,
    `Team Code: *${cleanCode}*`,
    '',
    `Join karne ke liye app khol kar "Join Existing Team" mein yeh Team Code aur apna Name enter karein:`,
    joinUrl,
  ].join('\n');
}

export function openWhatsAppContactPicker(teamName: string, teamCode: string): void {
  const text = buildWhatsAppInviteText(teamName, teamCode);
  const win = window as Window & {
    AndroidBridge?: { openWhatsApp?: (val: string) => boolean };
  };
  if (win.AndroidBridge && typeof win.AndroidBridge.openWhatsApp === 'function') {
    try {
      if (win.AndroidBridge.openWhatsApp(text)) return;
    } catch {
      // Fall through to web wa.me link
    }
  }
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const opened = window.open(waUrl, '_blank', 'noopener,noreferrer');
  if (!opened) {
    window.location.href = waUrl;
  }
}

export async function copyToClipboardSafe(text: string): Promise<boolean> {
  const win = window as Window & {
    AndroidBridge?: { copyText?: (val: string) => boolean };
  };
  if (win.AndroidBridge && typeof win.AndroidBridge.copyText === 'function') {
    try {
      if (win.AndroidBridge.copyText(text)) return true;
    } catch {
      // Fall through
    }
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through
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
