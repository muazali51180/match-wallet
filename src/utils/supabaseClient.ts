import {
  createClient,
  type RealtimeChannel,
  type SupabaseClient,
  type User,
} from '@supabase/supabase-js';
import { AVATAR_COLORS, createFreshTeamState } from '../data/seedData';
import type {
  MemberPermissions,
  MemberStatus,
  TeamChatMessage,
  TeamMember,
  TeamRole,
  TeamState,
} from '../types/ledger';
import { hashAdminPin } from './pinCrypto';
import { isEmptyTeamLedger, normalizeTeamCodeInput } from './teamCode';

export { isEmptyTeamLedger, normalizeTeamCodeInput };

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://cnfeaigdpncdmoyytlkb.supabase.co';

const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'sb_publishable_rHYgPobI2RA2ehpOjKuMyw_ENj5SUkx';

export const OWNER_EMAIL =
  (import.meta.env.VITE_OWNER_EMAIL as string | undefined)?.trim() ||
  'alimuaz952@gmail.com';

const TEAMS_TABLE = 'match_wallet_teams';
const MEMBERS_TABLE = 'match_wallet_members';
const MESSAGES_TABLE = 'match_wallet_messages';
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_CHAT_HISTORY = 150;

let supabaseSingleton: SupabaseClient | null = null;
let v2SchemaSupported: boolean | null = null;
const activeRoomChannels = new Map<string, RealtimeChannel>();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

function isSchemaMissingError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42883' || code === '42P01') {
    return true;
  }
  const msg = (err.message || '').toLowerCase();
  return (
    msg.includes('could not find the function') ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function noteSchemaError(err: { code?: string; message?: string } | null | undefined): void {
  if (isSchemaMissingError(err)) {
    v2SchemaSupported = false;
  }
}

function getSupabase(): SupabaseClient {
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return supabaseSingleton;
}

/* ============================================================================
 * SUPABASE AUTHENTICATION (Replaces weak client-only Device ID auth)
 * ========================================================================== */

export interface AuthSessionUser {
  id: string;
  email: string;
  name?: string;
}

function mapUserToAuthSession(user: User): AuthSessionUser {
  const fullName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim()
      : undefined;
  return {
    id: user.id,
    email: user.email || '',
    name: fullName || undefined,
  };
}

export async function getCurrentAuthUser(): Promise<AuthSessionUser | null> {
  try {
    const client = getSupabase();
    const { data } = await client.auth.getUser();
    if (!data?.user) return null;
    return mapUserToAuthSession(data.user);
  } catch {
    return null;
  }
}

export function subscribeAuthChanges(
  onChange: (user: AuthSessionUser | null) => void
): () => void {
  const client = getSupabase();
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    const u: User | undefined = session?.user;
    onChange(u ? mapUserToAuthSession(u) : null);
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

function formatAuthErrorMessage(raw: string | undefined, fallback: string): string {
  const msg = (raw || '').trim();
  if (!msg) return fallback;
  const lower = msg.toLowerCase();
  if (lower.includes('password should contain') || lower.includes('weak_password')) {
    return 'Password mein 6+ characters, 1 Capital (A-Z), 1 Small (a-z) aur 1 Number (0-9) zaroor daalein — e.g. Match123';
  }
  if (
    lower.includes('error sending confirmation email') ||
    lower.includes('email rate limit') ||
    lower.includes('over_email_send_rate_limit')
  ) {
    return 'Supabase ka default email limit/SMTP fail ho gaya hai — Supabase Dashboard > Authentication > SMTP Settings configure karein (ya Email Provider mein Confirm Email OFF karein).';
  }
  if (lower.includes('user already registered')) {
    return 'Yeh E-mail pehle se registered hai — Login screen se sign in karein.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ya Password ghalat hai — check karke dobara try karein.';
  }
  return msg;
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  user?: AuthSessionUser;
  needsEmailConfirm?: boolean;
  error?: string;
}> {
  try {
    const client = getSupabase();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.user) {
      const msg = error?.message || 'Sign in failed.';
      const unconfirmed = msg.toLowerCase().includes('email not confirmed');
      return {
        ok: false,
        needsEmailConfirm: unconfirmed,
        error: unconfirmed
          ? 'Email abhi OTP se verify nahi hui — OTP page par code enter karein.'
          : formatAuthErrorMessage(msg, 'Sign in failed.'),
      };
    }
    return {
      ok: true,
      user: mapUserToAuthSession(data.user),
    };
  } catch (err) {
    return {
      ok: false,
      error: formatAuthErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Sign in failed.'
      ),
    };
  }
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  fullName?: string,
  phone?: string
): Promise<{
  ok: boolean;
  user?: AuthSessionUser;
  needsEmailConfirm?: boolean;
  error?: string;
}> {
  try {
    const client = getSupabase();
    const cleanName = fullName?.trim();
    const cleanPhone = phone?.trim();
    const meta: Record<string, string> = {};
    if (cleanName) meta.full_name = cleanName;
    if (cleanPhone) meta.phone = cleanPhone;
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: Object.keys(meta).length > 0 ? { data: meta } : undefined,
    });
    if (error) {
      return {
        ok: false,
        error: formatAuthErrorMessage(error.message, 'Account create nahi ho saka.'),
      };
    }
    if (!data.session && data.user) {
      return {
        ok: true,
        needsEmailConfirm: true,
        user: mapUserToAuthSession(data.user),
      };
    }
    if (data.user) {
      return {
        ok: true,
        user: mapUserToAuthSession(data.user),
      };
    }
    return { ok: false, error: 'Signup failed.' };
  } catch (err) {
    return {
      ok: false,
      error: formatAuthErrorMessage(
        err instanceof Error ? err.message : undefined,
        'Signup failed.'
      ),
    };
  }
}

export async function verifyEmailSignupOtp(
  email: string,
  token: string
): Promise<{ ok: boolean; user?: AuthSessionUser; error?: string }> {
  try {
    const client = getSupabase();
    const cleanEmail = email.trim();
    const cleanToken = token.trim();
    if (!cleanEmail || cleanToken.length < 6) {
      return { ok: false, error: 'Email par aaya hua 6-digit OTP code enter karein.' };
    }
    const { data, error } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'signup',
    });
    if (error || !data.user) {
      return {
        ok: false,
        error: formatAuthErrorMessage(
          error?.message,
          'OTP invalid ya expire ho gaya hai.'
        ),
      };
    }
    return {
      ok: true,
      user: mapUserToAuthSession(data.user),
    };
  } catch (err) {
    return {
      ok: false,
      error: formatAuthErrorMessage(
        err instanceof Error ? err.message : undefined,
        'OTP verify nahi ho saka.'
      ),
    };
  }
}

export async function resendEmailSignupOtp(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = getSupabase();
    const { error } = await client.auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    if (error) {
      return {
        ok: false,
        error: formatAuthErrorMessage(error.message, 'OTP resend nahi ho saka.'),
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatAuthErrorMessage(
        err instanceof Error ? err.message : undefined,
        'OTP resend nahi ho saka.'
      ),
    };
  }
}

export async function signOutAuth(): Promise<void> {
  try {
    const client = getSupabase();
    await client.auth.signOut();
  } catch {
    // Ignore sign-out error
  }
}

/* ============================================================================
 * HELPERS: SANITIZED CLOUD PAYLOAD (ZERO forced admin role, ZERO plaintext PIN)
 * ========================================================================== */

function stripSensitiveClientFields(state: TeamState): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...state };
  // Never force activeUserRole, expose PIN secrets, or bloat shared ledger JSON with chat history
  delete clone.activeUserRole;
  delete clone.ownerPin;
  delete clone.ownerPinHash;
  delete clone.chatMessages;
  return clone;
}

interface MessageRow {
  id: string;
  sender_user_id?: string | null;
  sender_name: string;
  sender_role?: string | null;
  avatar_color?: string | null;
  body: string;
  edited_at?: string | null;
  reported_by?: unknown;
  created_at: string;
}

function mapMessageRowToChatMessage(row: MessageRow): TeamChatMessage {
  const reportedBy = Array.isArray(row.reported_by)
    ? row.reported_by.filter((id): id is string => typeof id === 'string')
    : undefined;
  return {
    id: row.id,
    senderUserId: row.sender_user_id || undefined,
    senderDeviceId: row.sender_user_id || '',
    senderName: row.sender_name || 'Player',
    senderRole: mapAccessRoleToTeamRole(row.sender_role || undefined),
    avatarColor: row.avatar_color || AVATAR_COLORS[0],
    text: row.body,
    editedAt: row.edited_at || undefined,
    reportedBy,
    createdAt: row.created_at,
  };
}

export async function fetchTeamChatMessages(
  teamCode: string
): Promise<{ messages: TeamChatMessage[] | null; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(teamCode);
    const { data, error } = await client
      .from(MESSAGES_TABLE)
      .select('id, sender_user_id, sender_name, sender_role, avatar_color, body, edited_at, reported_by, created_at')
      .eq('team_code', cleanCode)
      .order('created_at', { ascending: false })
      .limit(MAX_CHAT_HISTORY);

    if (error) return { messages: null, error: error.message };
    const rows = Array.isArray(data) ? (data as MessageRow[]) : [];
    return { messages: rows.reverse().map(mapMessageRowToChatMessage) };
  } catch (err) {
    return {
      messages: null,
      error: err instanceof Error ? err.message : 'Chat fetch failed',
    };
  }
}

export function mergeUniqueChatMessages(
  existing: TeamChatMessage[] = [],
  incoming: TeamChatMessage[] = [],
  deletedId?: string
): TeamChatMessage[] {
  const byId = new Map<string, TeamChatMessage>();
  for (const m of existing) {
    if (m && m.id && m.id !== deletedId && m.text) {
      byId.set(m.id, m);
    }
  }
  for (const m of incoming) {
    if (m && m.id && m.id !== deletedId && m.text) {
      byId.set(m.id, m);
    }
  }
  const sorted = Array.from(byId.values()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
  return sorted.length > MAX_CHAT_HISTORY
    ? sorted.slice(sorted.length - MAX_CHAT_HISTORY)
    : sorted;
}

function mapAccessRoleToTeamRole(accessRole: string | undefined): TeamRole {
  if (accessRole === 'admin') return 'admin';
  if (accessRole === 'editor' || accessRole === 'cashier') return 'cashier';
  return 'viewer';
}

function mapTeamRoleToAccessRole(role: TeamRole): 'admin' | 'editor' | 'viewer' {
  if (role === 'admin') return 'admin';
  if (role === 'cashier') return 'editor';
  return 'viewer';
}

function normalizeMemberStatus(
  status: MemberStatus | string | undefined
): 'approved' | 'pending' | 'rejected' {
  if (status === 'pending') return 'pending';
  if (status === 'rejected') return 'rejected';
  return 'approved';
}

async function generateSupabaseVerifiedTeamCode(client: SupabaseClient): Promise<string> {
  if (v2SchemaSupported !== false) {
    const rpcRes = await client.rpc('generate_unique_team_code');
    if (!rpcRes.error && typeof rpcRes.data === 'string' && rpcRes.data.trim()) {
      v2SchemaSupported = true;
      return rpcRes.data.trim().toUpperCase();
    }
    if (rpcRes.error) {
      noteSchemaError(rpcRes.error);
    }
  }

  for (let attempt = 0; attempt < 15; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    const candidate = `MW-${suffix}`;
    const { data, error } = await client
      .from(TEAMS_TABLE)
      .select('team_code')
      .eq('team_code', candidate)
      .maybeSingle();

    if (!error && !data) {
      return candidate;
    }
  }
  return `MW-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

/* ============================================================================
 * TEAM CREATION, AUTHENTICATED JOIN REQUESTS & HASHED PIN VERIFICATION
 * ========================================================================== */

export async function createTeamInSupabase(params: {
  teamName: string;
  adminName: string;
  defaultMatchFee: number;
  adminPin: string;
  deviceId: string;
  authUser?: AuthSessionUser | null;
}): Promise<{ ok: boolean; state?: TeamState; error?: string }> {
  try {
    const client = getSupabase();
    const effectiveUser = params.authUser ?? (await getCurrentAuthUser());
    if (!effectiveUser) {
      return {
        ok: false,
        error: 'Pehle Cloud Account (Email & Password) se Sign In karein!',
      };
    }

    const cleanTeamName = params.teamName.trim() || 'My Cricket Team';
    const cleanAdminName = params.adminName.trim() || 'Admin';
    const cleanPin = params.adminPin.trim();
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const pinHash = cleanPin ? await hashAdminPin(cleanPin) : undefined;

    const adminPlayerId = `p-admin-${Date.now().toString(36)}`;
    const baseState: TeamState = {
      ...createFreshTeamState(cleanTeamName),
      teamName: cleanTeamName,
      defaultMatchFee: Math.max(0, params.defaultMatchFee || 100),
      activeUserName: cleanAdminName,
      activeUserRole: 'admin',
      adminName: cleanAdminName,
      adminUserId: effectiveUser.id,
      adminDeviceId: params.deviceId,
      hasAdminPin: Boolean(cleanPin),
      ownerPinHash: pinHash,
      joinLocked: false,
      autoAddApprovedToSquad: true,
      requireExpenseApproval: false,
      updatedAt: nowIso,
      players: [
        {
          id: adminPlayerId,
          name: cleanAdminName,
          type: 'regular',
          role: 'All-Rounder',
          avatarColor: AVATAR_COLORS[0],
          isFriend: true,
          joinedAt: today,
        },
      ],
      teamMembers: [
        {
          id: `tm-admin-${Date.now().toString(36)}`,
          userId: effectiveUser.id,
          deviceId: params.deviceId,
          name: cleanAdminName,
          tag: 'Admin',
          role: 'admin',
          permissions: {
            collectFees: true,
            addExpenses: true,
            managePlayers: true,
          },
          status: 'approved',
          linkedPlayerId: adminPlayerId,
          avatarColor: AVATAR_COLORS[0],
          joinedAt: today,
        },
      ],
    };

    const sanitizedPayload = stripSensitiveClientFields(baseState);

    if (v2SchemaSupported !== false) {
      const rpc = await client.rpc('create_match_wallet_team', {
        p_team_name: cleanTeamName,
        p_admin_name: cleanAdminName,
        p_admin_pin: cleanPin,
        p_payload: sanitizedPayload,
      });

      if (!rpc.error && rpc.data && typeof rpc.data === 'object') {
        v2SchemaSupported = true;
        const rpcObj = rpc.data as { ok?: boolean; team_code?: string; error?: string };
        if (rpcObj.ok && rpcObj.team_code) {
          return {
            ok: true,
            state: {
              ...baseState,
              teamCode: rpcObj.team_code.trim().toUpperCase(),
            },
          };
        }
        if (rpcObj.error) return { ok: false, error: rpcObj.error };
      } else if (rpc.error) {
        if (!isSchemaMissingError(rpc.error)) {
          return { ok: false, error: rpc.error.message };
        }
        v2SchemaSupported = false;
      }
    }

    const uniqueCode = await generateSupabaseVerifiedTeamCode(client);
    const finalState: TeamState = {
      ...baseState,
      teamCode: uniqueCode,
    };

    const { error } = await client.from(TEAMS_TABLE).insert({
      team_code: uniqueCode,
      admin_user_id: effectiveUser.id,
      owner_email: effectiveUser.email || OWNER_EMAIL,
      team_name: cleanTeamName,
      admin_name: cleanAdminName,
      payload: stripSensitiveClientFields(finalState),
      updated_at: nowIso,
    });

    if (error) {
      if (error.message.toLowerCase().includes('permission denied')) {
        return {
          ok: false,
          error: 'Cloud Account Sign In ya Supabase schema permissions check karein.',
        };
      }
      return { ok: false, error: error.message };
    }

    return { ok: true, state: finalState };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not create team',
    };
  }
}

export interface JoinRequestResult {
  ok: boolean;
  teamCode?: string;
  teamName?: string;
  status?: 'pending' | 'approved' | 'rejected';
  role?: TeamRole;
  error?: string;
}

export async function submitJoinRequestInSupabase(params: {
  teamCode: string;
  memberName: string;
  deviceId: string;
  authUser?: AuthSessionUser | null;
}): Promise<JoinRequestResult> {
  try {
    const client = getSupabase();
    const effectiveUser = params.authUser ?? (await getCurrentAuthUser());
    if (!effectiveUser) {
      return {
        ok: false,
        error: 'Pehle Cloud Account (Email & Password) se Sign In karein!',
      };
    }

    const cleanCode = normalizeTeamCodeInput(params.teamCode);
    const cleanName = params.memberName.trim();

    if (!cleanCode || !cleanName) {
      return { ok: false, error: 'Team Code aur Name dono enter karein.' };
    }

    if (v2SchemaSupported !== false) {
      const rpcJoin = await client.rpc('submit_team_join_request', {
        p_team_code: cleanCode,
        p_member_name: cleanName,
      });
      if (!rpcJoin.error && rpcJoin.data && typeof rpcJoin.data === 'object') {
        v2SchemaSupported = true;
        const r = rpcJoin.data as {
          ok?: boolean;
          team_code?: string;
          team_name?: string;
          status?: 'pending' | 'approved' | 'rejected';
          access_role?: string;
          error?: string;
        };
        if (!r.ok) return { ok: false, error: r.error || 'Join failed.' };
        return {
          ok: true,
          teamCode: r.team_code,
          teamName: r.team_name,
          status: r.status || 'pending',
          role: mapAccessRoleToTeamRole(r.access_role),
        };
      }
      if (rpcJoin.error) {
        if (!isSchemaMissingError(rpcJoin.error)) {
          return { ok: false, error: rpcJoin.error.message };
        }
        v2SchemaSupported = false;
      }
    }

    // Legacy fallback when v3 SQL hasn't been executed yet
    const { data: teamRow, error: teamErr } = await client
      .from(TEAMS_TABLE)
      .select('team_code, team_name, payload, updated_at')
      .eq('team_code', cleanCode)
      .maybeSingle();

    if (teamErr) return { ok: false, error: teamErr.message };
    if (!teamRow || !teamRow.payload) {
      return { ok: false, error: 'Invalid Team Code — yeh team mojood nahi.' };
    }

    const remotePayload = teamRow.payload as TeamState;
    const members = Array.isArray(remotePayload.teamMembers)
      ? [...remotePayload.teamMembers]
      : [];

    const existingIdx = members.findIndex(
      (m) => m.userId === effectiveUser.id || m.deviceId === params.deviceId
    );

    if (existingIdx >= 0 && normalizeMemberStatus(members[existingIdx].status) === 'approved') {
      return {
        ok: true,
        teamCode: cleanCode,
        teamName: remotePayload.teamName || teamRow.team_name,
        status: 'approved',
        role: members[existingIdx].role,
      };
    }

    if (remotePayload.joinLocked) {
      return { ok: false, error: 'Admin ne nayi join requests filhal lock ki hui hain.' };
    }

    const nowIso = new Date().toISOString();
    const color = AVATAR_COLORS[members.length % AVATAR_COLORS.length];

    const pendingMember: TeamMember =
      existingIdx >= 0
        ? {
            ...members[existingIdx],
            userId: effectiveUser.id,
            name: cleanName,
            role: 'viewer',
            permissions: { collectFees: false, addExpenses: false, managePlayers: false },
            status: 'pending',
            requestedAt: nowIso,
          }
        : {
            id: `tm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            userId: effectiveUser.id,
            deviceId: params.deviceId,
            name: cleanName,
            tag: 'Player',
            role: 'viewer',
            permissions: { collectFees: false, addExpenses: false, managePlayers: false },
            status: 'pending',
            avatarColor: color,
            joinedAt: nowIso.slice(0, 10),
            requestedAt: nowIso,
          };

    if (existingIdx >= 0) {
      members[existingIdx] = pendingMember;
    } else {
      members.push(pendingMember);
    }

    const updatedPayload: TeamState = {
      ...remotePayload,
      teamMembers: members,
      updatedAt: nowIso,
    };

    const { error: updErr } = await client
      .from(TEAMS_TABLE)
      .update({
        payload: stripSensitiveClientFields(updatedPayload),
        updated_at: nowIso,
      })
      .eq('team_code', cleanCode);

    if (updErr) return { ok: false, error: updErr.message };

    return {
      ok: true,
      teamCode: cleanCode,
      teamName: remotePayload.teamName || teamRow.team_name,
      status: 'pending',
      role: 'viewer',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Join request failed',
    };
  }
}

export async function setAdminPinInSupabase(
  teamCode: string,
  newPin: string | undefined
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabase();
  if (v2SchemaSupported === false) return { ok: true };
  try {
    const rpc = await client.rpc('set_team_admin_pin', {
      p_team_code: normalizeTeamCodeInput(teamCode),
      p_new_pin: newPin || '',
    });
    if (rpc.error) {
      if (isSchemaMissingError(rpc.error)) {
        v2SchemaSupported = false;
        return { ok: true };
      }
      return { ok: false, error: rpc.error.message };
    }
    v2SchemaSupported = true;
    const res = rpc.data as { ok?: boolean; error?: string } | null;
    if (res && res.ok === false) {
      return { ok: false, error: res.error || 'Could not update PIN' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not update PIN',
    };
  }
}

export async function verifyAdminPinInSupabase(params: {
  teamCode: string;
  pin: string;
  deviceId: string;
  adminName?: string;
  authUser?: AuthSessionUser | null;
}): Promise<{
  ok: boolean;
  teamCode?: string;
  teamName?: string;
  adminName?: string;
  error?: string;
}> {
  try {
    const client = getSupabase();
    const effectiveUser = params.authUser ?? (await getCurrentAuthUser());
    if (!effectiveUser) {
      return {
        ok: false,
        error: 'Pehle Cloud Account (Email & Password) se Sign In karein!',
      };
    }
    const cleanCode = normalizeTeamCodeInput(params.teamCode);
    const cleanPin = params.pin.trim();

    if (v2SchemaSupported !== false) {
      const rpcPin = await client.rpc('verify_team_admin_pin', {
        p_team_code: cleanCode,
        p_pin: cleanPin,
        p_admin_name: params.adminName?.trim() || 'Admin',
      });
      if (!rpcPin.error && rpcPin.data && typeof rpcPin.data === 'object') {
        v2SchemaSupported = true;
        const r = rpcPin.data as {
          ok?: boolean;
          team_code?: string;
          team_name?: string;
          admin_name?: string;
          error?: string;
        };
        if (!r.ok) return { ok: false, error: r.error || 'Invalid Admin PIN.' };
        return {
          ok: true,
          teamCode: r.team_code || cleanCode,
          teamName: r.team_name,
          adminName: r.admin_name || params.adminName || 'Admin',
        };
      }
      if (rpcPin.error) {
        if (!isSchemaMissingError(rpcPin.error)) {
          return { ok: false, error: rpcPin.error.message };
        }
        v2SchemaSupported = false;
      }
    }

    return {
      ok: false,
      error: 'Server-side Admin PIN verification ke liye Supabase SQL migration + Sign In zaroori hai.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Verification failed',
    };
  }
}

export async function checkMyMembershipStatus(
  teamCode: string,
  deviceId: string,
  authUserId?: string
): Promise<{
  status: 'approved' | 'pending' | 'rejected' | 'removed';
  role: TeamRole;
  memberName?: string;
  teamName?: string;
}> {
  const client = getSupabase();
  const cleanCode = normalizeTeamCodeInput(teamCode);

  if (authUserId && v2SchemaSupported !== false) {
    const { data: memRow, error: memErr } = await client
      .from(MEMBERS_TABLE)
      .select('member_name, access_role, status')
      .eq('team_code', cleanCode)
      .eq('user_id', authUserId)
      .maybeSingle();

    if (!memErr && memRow) {
      v2SchemaSupported = true;
      const r = memRow as { member_name: string; access_role: string; status: string };
      return {
        status: normalizeMemberStatus(r.status),
        role: mapAccessRoleToTeamRole(r.access_role),
        memberName: r.member_name,
      };
    }
    if (memErr) noteSchemaError(memErr);
  }

  const { data } = await client
    .from(TEAMS_TABLE)
    .select('team_name, payload')
    .eq('team_code', cleanCode)
    .maybeSingle();

  if (!data?.payload) {
    return { status: 'removed', role: 'viewer' };
  }

  const remote = data.payload as TeamState;
  if (
    (authUserId && remote.adminUserId === authUserId) ||
    (remote.adminDeviceId && remote.adminDeviceId === deviceId)
  ) {
    return {
      status: 'approved',
      role: 'admin',
      memberName: remote.adminName || 'Admin',
      teamName: remote.teamName || data.team_name,
    };
  }

  const found = (remote.teamMembers || []).find(
    (m) => (authUserId && m.userId === authUserId) || m.deviceId === deviceId
  );
  if (!found) {
    return {
      status: 'removed',
      role: 'viewer',
      teamName: remote.teamName || data.team_name,
    };
  }

  return {
    status: normalizeMemberStatus(found.status),
    role: found.role,
    memberName: found.name,
    teamName: remote.teamName || data.team_name,
  };
}

export async function syncMemberDecisionToTable(params: {
  teamCode: string;
  userId?: string;
  role: TeamRole;
  permissions?: MemberPermissions;
  status: 'approved' | 'pending' | 'rejected' | 'removed';
  linkedPlayerId?: string;
}): Promise<void> {
  if (!params.userId || v2SchemaSupported === false) return;
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(params.teamCode);
    if (params.status === 'removed') {
      await client
        .from(MEMBERS_TABLE)
        .delete()
        .eq('team_code', cleanCode)
        .eq('user_id', params.userId);
      return;
    }
    await client
      .from(MEMBERS_TABLE)
      .update({
        access_role: mapTeamRoleToAccessRole(params.role),
        permissions: params.permissions,
        status: params.status,
        linked_player_id: params.linkedPlayerId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('team_code', cleanCode)
      .eq('user_id', params.userId);
  } catch {
    // Optional secondary sync
  }
}

export async function pushTeamToSupabase(
  state: TeamState,
  opts?: { expectedUpdatedAt?: string; allowEmpty?: boolean }
): Promise<{
  ok: boolean;
  conflict?: boolean;
  remoteState?: TeamState;
  remoteUpdatedAt?: string;
  error?: string;
}> {
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(state.teamCode);
    if (!cleanCode) return { ok: false, error: 'Missing team code' };

    const checkEmptyGuard = !opts?.allowEmpty && isEmptyTeamLedger(state);
    let exactExpectedDbStamp: string | undefined;

    if (checkEmptyGuard || opts?.expectedUpdatedAt) {
      const { data: remoteRow, error: checkErr } = await client
        .from(TEAMS_TABLE)
        .select('payload, updated_at')
        .eq('team_code', cleanCode)
        .maybeSingle();

      if (checkErr) return { ok: false, error: checkErr.message };

      if (remoteRow?.payload) {
        const remotePayload = remoteRow.payload as TeamState;
        const rowDbStamp =
          typeof remoteRow.updated_at === 'string' ? remoteRow.updated_at : undefined;
        exactExpectedDbStamp = rowDbStamp;

        if (checkEmptyGuard && !isEmptyTeamLedger(remotePayload)) {
          const fresh = await pullTeamFromSupabase(cleanCode);
          return {
            ok: false,
            conflict: true,
            remoteState: fresh.state || remotePayload,
            remoteUpdatedAt: fresh.remoteUpdatedAt,
            error: 'Refused empty overwrite of existing team data.',
          };
        }

        if (opts?.expectedUpdatedAt && rowDbStamp) {
          const remoteMs = Date.parse(rowDbStamp);
          const expectedMs = Date.parse(opts.expectedUpdatedAt);
          if (
            Number.isFinite(remoteMs) &&
            Number.isFinite(expectedMs) &&
            remoteMs > expectedMs + 5
          ) {
            const fresh = await pullTeamFromSupabase(cleanCode);
            return {
              ok: false,
              conflict: true,
              remoteState: fresh.state || remotePayload,
              remoteUpdatedAt: fresh.remoteUpdatedAt,
              error: 'Another teammate updated this team just now.',
            };
          }
        }
      }
    }

    // CRITICAL FIX: Never force activeUserRole: 'admin' or expose PIN hashes/chat in shared state!
    const sanitized = stripSensitiveClientFields({
      ...state,
      teamCode: cleanCode,
    });

    // Atomic optimistic concurrency update: only succeeds if updated_at still matches
    let updQuery = client
      .from(TEAMS_TABLE)
      .update({
        team_name: state.teamName,
        join_locked: Boolean(state.joinLocked),
        payload: sanitized,
        updated_at: state.updatedAt,
      })
      .eq('team_code', cleanCode);

    if (opts?.expectedUpdatedAt && exactExpectedDbStamp) {
      updQuery = updQuery.eq('updated_at', exactExpectedDbStamp);
    }

    const { data: updatedRow, error } = await updQuery
      .select('updated_at')
      .maybeSingle();

    if (error) return { ok: false, error: error.message };

    if (!updatedRow && opts?.expectedUpdatedAt && exactExpectedDbStamp) {
      const fresh = await pullTeamFromSupabase(cleanCode);
      if (fresh.state) {
        return {
          ok: false,
          conflict: true,
          remoteState: fresh.state,
          remoteUpdatedAt: fresh.remoteUpdatedAt,
          error: 'Another teammate updated this team just now.',
        };
      }
    }

    return {
      ok: true,
      remoteUpdatedAt:
        typeof updatedRow?.updated_at === 'string'
          ? updatedRow.updated_at
          : state.updatedAt,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Sync failed',
    };
  }
}

export async function pullTeamFromSupabase(
  teamCode: string
): Promise<{ state: TeamState | null; remoteUpdatedAt?: string; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(teamCode);
    const [teamRes, messagesRes] = await Promise.all([
      client
        .from(TEAMS_TABLE)
        .select('payload, admin_user_id, join_locked, updated_at')
        .eq('team_code', cleanCode)
        .maybeSingle(),
      fetchTeamChatMessages(cleanCode),
    ]);

    const { data, error } = teamRes;
    if (error) return { state: null, error: error.message };
    if (!data?.payload) return { state: null };

    const payload = data.payload as TeamState;
    if (data.admin_user_id) {
      payload.adminUserId = data.admin_user_id as string;
    }
    if (typeof data.join_locked === 'boolean') {
      payload.joinLocked = data.join_locked;
    }
    if (messagesRes.messages !== null) {
      payload.chatMessages = messagesRes.messages;
    }

    if (v2SchemaSupported !== false) {
      try {
        const { data: memberRows, error: memErr } = await client
          .from(MEMBERS_TABLE)
          .select('id, user_id, member_name, access_role, permissions, status, linked_player_id, created_at')
          .eq('team_code', cleanCode);

        if (memErr) {
          noteSchemaError(memErr);
        } else if (Array.isArray(memberRows) && memberRows.length > 0) {
          v2SchemaSupported = true;
          const merged = [...(payload.teamMembers || [])];
          for (const row of memberRows) {
            const r = row as {
              id: string;
              user_id: string;
              member_name: string;
              access_role: string;
              permissions?: MemberPermissions;
              status: MemberStatus;
              linked_player_id?: string | null;
              created_at: string;
            };
            const idx = merged.findIndex((m) => m.userId === r.user_id);
            if (idx >= 0) {
              merged[idx] = {
                ...merged[idx],
                role: mapAccessRoleToTeamRole(r.access_role),
                permissions: r.permissions || merged[idx].permissions,
                status: r.status,
              };
            } else {
              merged.push({
                id: `tm-${r.id.slice(0, 8)}`,
                userId: r.user_id,
                name: r.member_name,
                tag: r.access_role === 'admin' ? 'Admin' : 'Player',
                role: mapAccessRoleToTeamRole(r.access_role),
                permissions: r.permissions,
                status: r.status,
                linkedPlayerId: r.linked_player_id || undefined,
                avatarColor: AVATAR_COLORS[merged.length % AVATAR_COLORS.length],
                joinedAt: (r.created_at || '').slice(0, 10),
                requestedAt: r.created_at,
              });
            }
          }
          payload.teamMembers = merged;
        }
      } catch {
        // Ignore transient member table read error
      }
    }

    return {
      state: payload,
      remoteUpdatedAt:
        typeof data.updated_at === 'string' ? data.updated_at : payload.updatedAt,
    };
  } catch (err) {
    return {
      state: null,
      error: err instanceof Error ? err.message : 'Fetch failed',
    };
  }
}

export function subscribeToTeamRealtime(
  teamCode: string,
  onRemoteState: (remote: TeamState) => void,
  onBroadcastChat?: (msg: TeamChatMessage) => void,
  onBroadcastChatEdit?: (msg: TeamChatMessage) => void,
  onBroadcastChatDelete?: (messageId: string) => void,
  onMembershipChange?: () => void
): () => void {
  const client = getSupabase();
  const normalized = normalizeTeamCodeInput(teamCode);
  const prevChan = activeRoomChannels.get(normalized);
  if (prevChan) {
    activeRoomChannels.delete(normalized);
    void client.removeChannel(prevChan);
  }

  let disposed = false;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleMergedPull = (fallbackPayload?: TeamState) => {
    if (disposed) return;
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (disposed) return;
      void pullTeamFromSupabase(normalized).then((res) => {
        if (disposed) return;
        if (res.state) {
          onRemoteState(res.state);
        } else if (fallbackPayload) {
          onRemoteState(fallbackPayload);
        }
      });
    }, 100);
  };

  const channel: RealtimeChannel = client
    .channel(`match-wallet-room-${normalized}`, {
      config: { broadcast: { self: false } },
    })
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TEAMS_TABLE,
        filter: `team_code=eq.${normalized}`,
      },
      (payload) => {
        const nextRow = payload.new as { payload?: TeamState } | undefined;
        scheduleMergedPull(nextRow?.payload);
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: MEMBERS_TABLE,
        filter: `team_code=eq.${normalized}`,
      },
      () => {
        onMembershipChange?.();
        scheduleMergedPull();
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: MESSAGES_TABLE,
        filter: `team_code=eq.${normalized}`,
      },
      (payload) => {
        const row = payload.new as MessageRow | undefined;
        if (row && row.id && row.body && onBroadcastChat) {
          onBroadcastChat(mapMessageRowToChatMessage(row));
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: MESSAGES_TABLE,
        filter: `team_code=eq.${normalized}`,
      },
      (payload) => {
        const row = payload.new as MessageRow | undefined;
        if (row && row.id && row.body && onBroadcastChatEdit) {
          onBroadcastChatEdit(mapMessageRowToChatMessage(row));
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: MESSAGES_TABLE,
        filter: `team_code=eq.${normalized}`,
      },
      (payload) => {
        const oldRow = payload.old as { id?: string } | undefined;
        if (oldRow?.id && onBroadcastChatDelete) {
          onBroadcastChatDelete(oldRow.id);
        }
      }
    )
    .on('broadcast', { event: 'chat_message' }, (eventPayload) => {
      const msg = eventPayload.payload as TeamChatMessage | undefined;
      if (msg && msg.id && msg.text && onBroadcastChat) {
        onBroadcastChat(msg);
      }
    })
    .on('broadcast', { event: 'chat_edit' }, (eventPayload) => {
      const msg = eventPayload.payload as TeamChatMessage | undefined;
      if (msg && msg.id && onBroadcastChatEdit) {
        onBroadcastChatEdit(msg);
      }
    })
    .on('broadcast', { event: 'chat_delete' }, (eventPayload) => {
      const data = eventPayload.payload as { id?: string } | undefined;
      if (data?.id && onBroadcastChatDelete) {
        onBroadcastChatDelete(data.id);
      }
    })
    .subscribe();

  activeRoomChannels.set(normalized, channel);

  return () => {
    disposed = true;
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    if (activeRoomChannels.get(normalized) === channel) {
      activeRoomChannels.delete(normalized);
    }
    void client.removeChannel(channel);
  };
}

export async function fetchMyChatLastSeen(
  teamCode: string,
  authUserId?: string
): Promise<string | null> {
  if (!teamCode || !authUserId) return null;
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(teamCode);
    const { data, error } = await client
      .from(MEMBERS_TABLE)
      .select('chat_last_seen_at')
      .eq('team_code', cleanCode)
      .eq('user_id', authUserId)
      .maybeSingle();
    if (error || !data) return null;
    const raw = (data as { chat_last_seen_at?: string | null }).chat_last_seen_at;
    return typeof raw === 'string' && raw.trim() ? raw : null;
  } catch {
    return null;
  }
}

export async function markTeamChatSeenInSupabase(
  teamCode: string,
  seenAtIso: string
): Promise<void> {
  if (!teamCode || !seenAtIso) return;
  try {
    const client = getSupabase();
    await client.rpc('mark_team_chat_seen', {
      p_team_code: normalizeTeamCodeInput(teamCode),
      p_seen_at: seenAtIso,
    });
  } catch {
    // Optional best-effort sync; localStorage always remains immediate source
  }
}

export async function sendTeamChatMessageInSupabase(
  teamCode: string,
  msg: TeamChatMessage
): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(teamCode);
    if (!cleanCode || !msg.id || !msg.text.trim()) {
      return { ok: false, error: 'Empty message' };
    }

    const senderUid = msg.senderUserId || (await getCurrentAuthUser())?.id;
    if (!senderUid) {
      return { ok: false, error: 'Please sign in to send messages.' };
    }

    const { error } = await client.from(MESSAGES_TABLE).upsert(
      {
        id: msg.id,
        team_code: cleanCode,
        sender_user_id: senderUid,
        sender_name: msg.senderName,
        sender_role: mapTeamRoleToAccessRole(msg.senderRole),
        avatar_color: msg.avatarColor,
        body: msg.text,
        created_at: msg.createdAt,
      },
      { onConflict: 'id' }
    );

    if (error) {
      return { ok: false, error: error.message };
    }

    const activeChan = activeRoomChannels.get(cleanCode);
    if (activeChan) {
      void activeChan.send({
        type: 'broadcast',
        event: 'chat_message',
        payload: { ...msg, senderUserId: senderUid },
      });
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Chat send failed',
    };
  }
}

export async function editTeamChatMessageInSupabase(
  teamCode: string,
  updatedMsg: TeamChatMessage
): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(teamCode);
    const editedAt = updatedMsg.editedAt || new Date().toISOString();

    const { error } = await client
      .from(MESSAGES_TABLE)
      .update({
        body: updatedMsg.text,
        edited_at: editedAt,
      })
      .eq('team_code', cleanCode)
      .eq('id', updatedMsg.id);

    if (error) {
      return { ok: false, error: error.message };
    }

    const activeChan = activeRoomChannels.get(cleanCode);
    if (activeChan) {
      void activeChan.send({
        type: 'broadcast',
        event: 'chat_edit',
        payload: { ...updatedMsg, editedAt },
      });
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Chat edit failed',
    };
  }
}

export async function reportTeamChatMessageInSupabase(
  teamCode: string,
  messageId: string
): Promise<{ ok: boolean; reportedBy?: string[]; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(teamCode);

    const { data, error } = await client.rpc('report_team_chat_message', {
      p_team_code: cleanCode,
      p_message_id: messageId,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    const res = data as { ok?: boolean; reported_by?: unknown; error?: string } | null;
    if (!res?.ok) {
      return { ok: false, error: res?.error || 'Could not report message.' };
    }

    const reportedBy = Array.isArray(res.reported_by)
      ? res.reported_by.filter((id): id is string => typeof id === 'string')
      : undefined;

    return { ok: true, reportedBy };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not report message.',
    };
  }
}

export async function deleteTeamChatMessageInSupabase(
  teamCode: string,
  messageId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = normalizeTeamCodeInput(teamCode);

    const { error } = await client
      .from(MESSAGES_TABLE)
      .delete()
      .eq('team_code', cleanCode)
      .eq('id', messageId);

    if (error) {
      return { ok: false, error: error.message };
    }

    const activeChan = activeRoomChannels.get(cleanCode);
    if (activeChan) {
      void activeChan.send({
        type: 'broadcast',
        event: 'chat_delete',
        payload: { id: messageId },
      });
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Chat delete failed',
    };
  }
}
