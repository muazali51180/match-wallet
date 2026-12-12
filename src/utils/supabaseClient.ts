import {
  createClient,
  type RealtimeChannel,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { AVATAR_COLORS, createFreshTeamState } from '../data/seedData';
import type {
  MemberStatus,
  TeamChatMessage,
  TeamMember,
  TeamRole,
  TeamState,
} from '../types/ledger';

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

function getSupabase(): SupabaseClient {
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return supabaseSingleton;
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

function normalizeMemberStatus(status: MemberStatus | string | undefined): 'approved' | 'pending' | 'rejected' {
  if (status === 'pending') return 'pending';
  if (status === 'rejected') return 'rejected';
  return 'approved';
}

async function generateSupabaseVerifiedTeamCode(client: SupabaseClient): Promise<string> {
  // Try Postgres server-side generator RPC first (if v2 SQL functions are installed)
  if (v2SchemaSupported !== false) {
    const rpcRes = await client.rpc('generate_unique_team_code');
    if (!rpcRes.error && typeof rpcRes.data === 'string' && rpcRes.data.trim()) {
      v2SchemaSupported = true;
      return rpcRes.data.trim().toUpperCase();
    }
    if (rpcRes.error) {
      v2SchemaSupported = false;
    }
  }

  // Fallback: verify uniqueness directly against public.match_wallet_teams on Supabase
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

export async function createTeamInSupabase(params: {
  teamName: string;
  adminName: string;
  defaultMatchFee: number;
  adminPin: string;
  deviceId: string;
}): Promise<{ ok: boolean; state?: TeamState; error?: string }> {
  try {
    const client = getSupabase();
    const cleanTeamName = params.teamName.trim() || 'My Cricket Team';
    const cleanAdminName = params.adminName.trim() || 'Admin';
    const cleanPin = params.adminPin.trim();
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);

    const adminPlayerId = `p-admin-${Date.now().toString(36)}`;
    const baseState: TeamState = {
      ...createFreshTeamState(cleanTeamName),
      teamName: cleanTeamName,
      defaultMatchFee: Math.max(0, params.defaultMatchFee || 100),
      activeUserName: cleanAdminName,
      activeUserRole: 'admin',
      adminName: cleanAdminName,
      adminDeviceId: params.deviceId,
      ownerPin: cleanPin || undefined,
      joinLocked: false,
      autoAddApprovedToSquad: true,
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
          deviceId: params.deviceId,
          name: cleanAdminName,
          tag: 'Admin',
          role: 'admin',
          status: 'approved',
          linkedPlayerId: adminPlayerId,
          avatarColor: AVATAR_COLORS[0],
          joinedAt: today,
        },
      ],
    };

    // 1. Try server-side Postgres RPC create_match_wallet_team first
    if (v2SchemaSupported !== false) {
      const rpc = await client.rpc('create_match_wallet_team', {
        p_team_name: cleanTeamName,
        p_admin_name: cleanAdminName,
        p_admin_device_id: params.deviceId,
        p_admin_pin: cleanPin,
        p_payload: baseState,
      });

      if (!rpc.error && rpc.data && typeof rpc.data === 'object') {
        v2SchemaSupported = true;
        const rpcObj = rpc.data as { ok?: boolean; team_code?: string; error?: string };
        if (rpcObj.ok && rpcObj.team_code) {
          const finalState: TeamState = {
            ...baseState,
            teamCode: rpcObj.team_code.trim().toUpperCase(),
          };
          return { ok: true, state: finalState };
        }
      } else if (rpc.error) {
        v2SchemaSupported = false;
      }
    }

    // 2. Direct Supabase table insert with Supabase-verified unique team_code
    const uniqueCode = await generateSupabaseVerifiedTeamCode(client);
    const finalState: TeamState = {
      ...baseState,
      teamCode: uniqueCode,
    };

    const { error } = await client.from(TEAMS_TABLE).insert({
      team_code: uniqueCode,
      owner_email: OWNER_EMAIL,
      team_name: cleanTeamName,
      payload: finalState,
      updated_at: nowIso,
    });

    if (error) {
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
}): Promise<JoinRequestResult> {
  try {
    const client = getSupabase();
    const cleanCode = params.teamCode.trim().toUpperCase();
    const cleanName = params.memberName.trim();

    if (!cleanCode || !cleanName) {
      return { ok: false, error: 'Team Code aur Name dono enter karein.' };
    }

    // Fetch current team row scoped strictly by team_code
    const { data: teamRow, error: teamErr } = await client
      .from(TEAMS_TABLE)
      .select('team_code, team_name, payload, updated_at')
      .eq('team_code', cleanCode)
      .maybeSingle();

    if (teamErr) {
      return { ok: false, error: teamErr.message };
    }
    if (!teamRow || !teamRow.payload) {
      return { ok: false, error: 'Invalid Team Code — yeh team mojood nahi.' };
    }

    const remotePayload = teamRow.payload as TeamState;
    const members = Array.isArray(remotePayload.teamMembers)
      ? [...remotePayload.teamMembers]
      : [];

    // Check if this device is already registered in this team
    const existingIdx = members.findIndex((m) => m.deviceId === params.deviceId);
    if (existingIdx >= 0) {
      const existing = members[existingIdx];
      const normStatus = normalizeMemberStatus(existing.status);
      if (normStatus === 'approved') {
        if (existing.name !== cleanName) {
          members[existingIdx] = { ...existing, name: cleanName };
          const nextStamp = new Date().toISOString();
          await client
            .from(TEAMS_TABLE)
            .update({
              payload: { ...remotePayload, teamMembers: members, updatedAt: nextStamp },
              updated_at: nextStamp,
            })
            .eq('team_code', cleanCode);
        }
        return {
          ok: true,
          teamCode: cleanCode,
          teamName: remotePayload.teamName || teamRow.team_name,
          status: 'approved',
          role: existing.role,
        };
      }
    }

    if (remotePayload.joinLocked) {
      return {
        ok: false,
        error: 'Admin ne nayi join requests filhal band ki hui hain.',
      };
    }

    // Best-effort RPC sync if match_wallet_members table is active
    if (v2SchemaSupported !== false) {
      const rpcJoin = await client.rpc('submit_team_join_request', {
        p_team_code: cleanCode,
        p_device_id: params.deviceId,
        p_member_name: cleanName,
      });
      if (rpcJoin.error) {
        v2SchemaSupported = false;
      } else {
        v2SchemaSupported = true;
      }
    }

    const nowIso = new Date().toISOString();
    const color = AVATAR_COLORS[members.length % AVATAR_COLORS.length];

    const pendingMember: TeamMember =
      existingIdx >= 0
        ? {
            ...members[existingIdx],
            name: cleanName,
            role: 'viewer',
            status: 'pending',
            requestedAt: nowIso,
          }
        : {
            id: `tm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            deviceId: params.deviceId,
            name: cleanName,
            tag: 'Player',
            role: 'viewer',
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
        payload: updatedPayload,
        updated_at: nowIso,
      })
      .eq('team_code', cleanCode);

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    // Notice: NEVER return remotePayload financial data to a pending user!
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

export async function verifyAdminPinInSupabase(params: {
  teamCode: string;
  pin: string;
  deviceId: string;
  adminName?: string;
}): Promise<{ ok: boolean; teamCode?: string; teamName?: string; adminName?: string; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = params.teamCode.trim().toUpperCase();
    const cleanPin = params.pin.trim();

    const { data, error } = await client
      .from(TEAMS_TABLE)
      .select('team_code, team_name, payload')
      .eq('team_code', cleanCode)
      .maybeSingle();

    if (error) return { ok: false, error: error.message };
    if (!data?.payload) return { ok: false, error: 'Team nahi mili.' };

    const remote = data.payload as TeamState;
    if (!remote.ownerPin || remote.ownerPin !== cleanPin) {
      return { ok: false, error: 'Ghalat 4-Digit Admin PIN.' };
    }

    const resolvedName =
      params.adminName?.trim() || remote.adminName || remote.activeUserName || 'Admin';

    // Best-effort RPC sync if installed
    if (v2SchemaSupported !== false) {
      const rpcPin = await client.rpc('verify_team_admin_pin', {
        p_team_code: cleanCode,
        p_pin: cleanPin,
        p_device_id: params.deviceId,
        p_admin_name: resolvedName,
      });
      if (rpcPin.error) {
        v2SchemaSupported = false;
      } else {
        v2SchemaSupported = true;
      }
    }

    const nowIso = new Date().toISOString();
    const members = [...(remote.teamMembers || [])];
    const idx = members.findIndex((m) => m.deviceId === params.deviceId);
    if (idx >= 0) {
      members[idx] = {
        ...members[idx],
        name: resolvedName,
        role: 'admin',
        status: 'approved',
      };
    } else {
      members.unshift({
        id: `tm-admin-${Date.now().toString(36)}`,
        deviceId: params.deviceId,
        name: resolvedName,
        tag: 'Admin',
        role: 'admin',
        status: 'approved',
        avatarColor: AVATAR_COLORS[0],
        joinedAt: nowIso.slice(0, 10),
      });
    }

    await client
      .from(TEAMS_TABLE)
      .update({
        payload: { ...remote, teamMembers: members, updatedAt: nowIso },
        updated_at: nowIso,
      })
      .eq('team_code', cleanCode);

    return {
      ok: true,
      teamCode: cleanCode,
      teamName: remote.teamName || data.team_name,
      adminName: resolvedName,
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
  deviceId: string
): Promise<{
  status: 'approved' | 'pending' | 'rejected' | 'removed';
  role: TeamRole;
  memberName?: string;
  teamName?: string;
}> {
  const client = getSupabase();
  const cleanCode = teamCode.trim().toUpperCase();

  const { data } = await client
    .from(TEAMS_TABLE)
    .select('team_name, payload')
    .eq('team_code', cleanCode)
    .maybeSingle();

  if (!data?.payload) {
    return { status: 'removed', role: 'viewer' };
  }

  const remote = data.payload as TeamState;
  if (remote.adminDeviceId && remote.adminDeviceId === deviceId) {
    return {
      status: 'approved',
      role: 'admin',
      memberName: remote.adminName || 'Admin',
      teamName: remote.teamName || data.team_name,
    };
  }

  const found = (remote.teamMembers || []).find((m) => m.deviceId === deviceId);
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
  deviceId?: string;
  role: TeamRole;
  status: 'approved' | 'pending' | 'rejected' | 'removed';
  linkedPlayerId?: string;
}): Promise<void> {
  if (!params.deviceId || v2SchemaSupported === false) return;
  try {
    const client = getSupabase();
    const cleanCode = params.teamCode.trim().toUpperCase();
    if (params.status === 'removed') {
      await client
        .from(MEMBERS_TABLE)
        .delete()
        .eq('team_code', cleanCode)
        .eq('device_id', params.deviceId);
      return;
    }
    await client
      .from(MEMBERS_TABLE)
      .update({
        access_role: mapTeamRoleToAccessRole(params.role),
        status: params.status,
        linked_player_id: params.linkedPlayerId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('team_code', cleanCode)
      .eq('device_id', params.deviceId);
  } catch {
    // Optional secondary table sync
  }
}

export async function pushTeamToSupabase(
  state: TeamState
): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = state.teamCode.trim().toUpperCase();
    if (!cleanCode) return { ok: false, error: 'Missing team code' };

    const canonicalPayload: TeamState = {
      ...state,
      teamCode: cleanCode,
      activeUserRole: 'admin',
    };

    const { error } = await client.from(TEAMS_TABLE).upsert(
      {
        team_code: cleanCode,
        owner_email: OWNER_EMAIL,
        team_name: state.teamName,
        payload: canonicalPayload,
        updated_at: state.updatedAt,
      },
      { onConflict: 'team_code' }
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Sync failed',
    };
  }
}

export async function pullTeamFromSupabase(
  teamCode: string
): Promise<{ state: TeamState | null; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = teamCode.trim().toUpperCase();
    const { data, error } = await client
      .from(TEAMS_TABLE)
      .select('payload, updated_at')
      .eq('team_code', cleanCode)
      .maybeSingle();

    if (error) return { state: null, error: error.message };
    if (!data?.payload) return { state: null };

    const payload = data.payload as TeamState;

    // Merge any external pending rows from match_wallet_members if SQL RPC table is installed
    if (v2SchemaSupported !== false) {
      try {
        const { data: memberRows, error: memErr } = await client
          .from(MEMBERS_TABLE)
          .select('id, device_id, member_name, access_role, status, linked_player_id, created_at')
          .eq('team_code', cleanCode);

        if (memErr) {
          v2SchemaSupported = false;
        } else if (Array.isArray(memberRows) && memberRows.length > 0) {
          v2SchemaSupported = true;
          const merged = [...(payload.teamMembers || [])];
          for (const row of memberRows) {
            const r = row as {
              id: string;
              device_id: string;
              member_name: string;
              access_role: string;
              status: MemberStatus;
              linked_player_id?: string | null;
              created_at: string;
            };
            const idx = merged.findIndex((m) => m.deviceId === r.device_id);
            if (idx < 0) {
              merged.push({
                id: `tm-${r.id.slice(0, 8)}`,
                deviceId: r.device_id,
                name: r.member_name,
                tag: r.access_role === 'admin' ? 'Admin' : 'Player',
                role: mapAccessRoleToTeamRole(r.access_role),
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
        v2SchemaSupported = false;
      }
    }

    return { state: payload };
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
  onBroadcastChatDelete?: (messageId: string) => void
): () => void {
  const client = getSupabase();
  const normalized = teamCode.trim().toUpperCase();
  const prevChan = activeRoomChannels.get(normalized);
  if (prevChan) {
    activeRoomChannels.delete(normalized);
    void client.removeChannel(prevChan);
  }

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
        if (nextRow?.payload) {
          onRemoteState(nextRow.payload);
        }
      }
    )
    .on('broadcast', { event: 'chat_message' }, (eventPayload) => {
      const msg = eventPayload.payload as TeamChatMessage | undefined;
      if (msg && msg.id && msg.text && onBroadcastChat) {
        onBroadcastChat(msg);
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
    if (activeRoomChannels.get(normalized) === channel) {
      activeRoomChannels.delete(normalized);
    }
    void client.removeChannel(channel);
  };
}

export async function sendTeamChatMessageInSupabase(
  teamCode: string,
  msg: TeamChatMessage
): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = getSupabase();
    const cleanCode = teamCode.trim().toUpperCase();
    if (!cleanCode || !msg.id || !msg.text.trim()) {
      return { ok: false, error: 'Empty message' };
    }

    // 1. Instant WebSocket Broadcast (<100ms to all online teammates, self: false prevents self-echo)
    const activeChan = activeRoomChannels.get(cleanCode);
    if (activeChan) {
      void activeChan.send({
        type: 'broadcast',
        event: 'chat_message',
        payload: msg,
      });
    }

    // 2. Optional dedicated messages table insert if v2 SQL schema is installed
    if (v2SchemaSupported === true) {
      void client
        .from(MESSAGES_TABLE)
        .upsert(
          {
            id: msg.id,
            team_code: cleanCode,
            sender_device_id: msg.senderDeviceId,
            sender_name: msg.senderName,
            sender_role: msg.senderRole,
            avatar_color: msg.avatarColor,
            body: msg.text,
            created_at: msg.createdAt,
          },
          { onConflict: 'id' }
        )
        .then(
          () => undefined,
          () => undefined
        );
    }

    // 3. Persist deduplicated message list in match_wallet_teams (allows View-Only members to chat without touching financial records!)
    const { data, error } = await client
      .from(TEAMS_TABLE)
      .select('payload')
      .eq('team_code', cleanCode)
      .maybeSingle();

    if (error || !data?.payload) {
      return { ok: false, error: error?.message || 'Team not found' };
    }

    const remote = data.payload as TeamState;
    const mergedChat = mergeUniqueChatMessages(remote.chatMessages || [], [msg]);
    const nextStamp = new Date().toISOString();

    const { error: updErr } = await client
      .from(TEAMS_TABLE)
      .update({
        payload: {
          ...remote,
          chatMessages: mergedChat,
          updatedAt: nextStamp,
        },
        updated_at: nextStamp,
      })
      .eq('team_code', cleanCode);

    if (updErr) return { ok: false, error: updErr.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Chat send failed',
    };
  }
}

export async function deleteTeamChatMessageInSupabase(
  teamCode: string,
  messageId: string
): Promise<void> {
  try {
    const client = getSupabase();
    const cleanCode = teamCode.trim().toUpperCase();

    const activeChan = activeRoomChannels.get(cleanCode);
    if (activeChan) {
      void activeChan.send({
        type: 'broadcast',
        event: 'chat_delete',
        payload: { id: messageId },
      });
    }

    if (v2SchemaSupported === true) {
      void client
        .from(MESSAGES_TABLE)
        .delete()
        .eq('team_code', cleanCode)
        .eq('id', messageId)
        .then(
          () => undefined,
          () => undefined
        );
    }

    const { data } = await client
      .from(TEAMS_TABLE)
      .select('payload')
      .eq('team_code', cleanCode)
      .maybeSingle();

    if (!data?.payload) return;
    const remote = data.payload as TeamState;
    const filtered = mergeUniqueChatMessages(
      remote.chatMessages || [],
      [],
      messageId
    );
    const nextStamp = new Date().toISOString();

    await client
      .from(TEAMS_TABLE)
      .update({
        payload: {
          ...remote,
          chatMessages: filtered,
          updatedAt: nextStamp,
        },
        updated_at: nextStamp,
      })
      .eq('team_code', cleanCode);
  } catch {
    // Ignore transient delete error
  }
}
