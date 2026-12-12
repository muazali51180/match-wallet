import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { TeamState } from '../types/ledger';

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://cnfeaigdpncdmoyytlkb.supabase.co';

const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'sb_publishable_rHYgPobI2RA2ehpOjKuMyw_ENj5SUkx';

export const OWNER_EMAIL =
  (import.meta.env.VITE_OWNER_EMAIL as string | undefined)?.trim() ||
  'alimuaz952@gmail.com';

const SUPABASE_TABLE = 'match_wallet_teams';

let supabaseSingleton: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return supabaseSingleton;
}

export async function pushTeamToSupabase(
  state: TeamState
): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = getSupabase();
    const canonicalPayload: TeamState = {
      ...state,
      activeUserRole: 'admin',
    };
    const { error } = await client.from(SUPABASE_TABLE).upsert(
      {
        team_code: state.teamCode,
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
    const { data, error } = await client
      .from(SUPABASE_TABLE)
      .select('payload, updated_at')
      .eq('team_code', teamCode.trim().toUpperCase())
      .maybeSingle();

    if (error) return { state: null, error: error.message };
    if (!data?.payload) return { state: null };
    return { state: data.payload as TeamState };
  } catch (err) {
    return {
      state: null,
      error: err instanceof Error ? err.message : 'Fetch failed',
    };
  }
}

export function subscribeToTeamRealtime(
  teamCode: string,
  onRemoteState: (remote: TeamState) => void
): () => void {
  const client = getSupabase();
  const normalized = teamCode.trim().toUpperCase();
  const channel: RealtimeChannel = client
    .channel(`match-wallet-${normalized}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: SUPABASE_TABLE,
        filter: `team_code=eq.${normalized}`,
      },
      (payload) => {
        const nextRow = payload.new as { payload?: TeamState } | undefined;
        if (nextRow?.payload) {
          onRemoteState(nextRow.payload);
        }
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
