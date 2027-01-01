import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { TeamChatMessage, TeamState } from '../src/types/ledger.ts';
import {
  computeClubTotals,
  computeHolderSummaries,
  computeMatchStats,
  computePlayerSummaries,
  formatCurrency,
  formatShortDate,
  reconcilePaymentChunks,
} from '../src/utils/calculations.ts';
import { escapeCsv } from '../src/utils/exportReports.ts';
import { hashAdminPin, verifyLocalPinWithRateLimit } from '../src/utils/pinCrypto.ts';
import {
  advanceChatSeen,
  getUnreadChatMessages,
  isChatMessageFromUser,
  isChatMessageUnread,
} from '../src/utils/sync.ts';
import { isEmptyTeamLedger, normalizeTeamCodeInput } from '../src/utils/teamCode.ts';

function makeBaseState(): TeamState {
  return {
    teamName: 'Test XI',
    teamCode: 'MW-TEST',
    seasonLabel: '2026',
    currency: 'Rs.',
    defaultMatchFee: 100,
    themeMode: 'balanced',
    liteMotion: false,
    activeUserName: 'Admin',
    activeUserRole: 'admin',
    updatedAt: '2026-12-01T10:00:00.000Z',
    players: [
      {
        id: 'p1',
        name: 'Ali',
        type: 'regular',
        role: 'All-Rounder',
        avatarColor: '#C2F542',
        isFriend: true,
        joinedAt: '2026-12-01',
      },
      {
        id: 'p2',
        name: 'Bilal',
        type: 'regular',
        role: 'Bowler',
        avatarColor: '#5DD6F5',
        isFriend: true,
        joinedAt: '2026-12-01',
      },
    ],
    holders: [
      { id: 'h1', name: 'Cash', holderType: 'cash', ownerName: 'Ali', color: '#C2F542' },
      { id: 'h2', name: 'Easypaisa', holderType: 'easypaisa', ownerName: 'Bilal', color: '#4DE0B8' },
    ],
    deposits: [
      { id: 'd1', holderId: 'h1', amount: 1000, note: 'Opening', date: '2026-12-01', createdAt: '2026-12-01T09:00:00Z' },
    ],
    matches: [
      {
        id: 'm1',
        title: 'Match #1',
        date: '2026-12-02',
        ground: 'Turf',
        defaultFee: 100,
        createdAt: '2026-12-02T09:00:00Z',
        entries: [
          {
            playerId: 'p1',
            feeAmount: 100,
            paidAmount: 100,
            status: 'paid',
            paidToHolderId: 'h2',
            payments: [
              { amount: 40, holderId: 'h1', date: '2026-12-02' },
              { amount: 60, holderId: 'h2', date: '2026-12-02' },
            ],
          },
          {
            playerId: 'p2',
            feeAmount: 100,
            paidAmount: 50,
            status: 'partial',
            paidToHolderId: 'h1',
            payments: [{ amount: 50, holderId: 'h1', date: '2026-12-02' }],
          },
        ],
      },
    ],
    expenses: [
      {
        id: 'e1',
        title: 'Hardball',
        category: 'hardball',
        amount: 450,
        paidTo: 'Shop',
        paidFromHolderId: 'h1',
        date: '2026-12-02',
        createdAt: '2026-12-02T10:00:00Z',
      },
    ],
    transfers: [
      {
        id: 't1',
        fromHolderId: 'h1',
        toHolderId: 'h2',
        amount: 200,
        note: 'Handover',
        date: '2026-12-02',
        createdAt: '2026-12-02T11:00:00Z',
      },
    ],
    teamMembers: [],
  };
}

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockWindow = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
  (globalThis as unknown as { window: typeof mockWindow }).window = mockWindow;
  return store;
}

test('computeClubTotals, holder balances, match stats, and player summaries stay consistent', () => {
  const state = makeBaseState();
  const totals = computeClubTotals(state);
  assert.equal(totals.totalExpected, 200);
  assert.equal(totals.totalCollected, 150);
  assert.equal(totals.totalDeposited, 1000);
  assert.equal(totals.totalSpent, 450);
  assert.equal(totals.totalPending, 50);
  assert.equal(totals.currentVaultBalance, 700);

  const holders = computeHolderSummaries(state);
  const h1 = holders.find((h) => h.holder.id === 'h1')!;
  const h2 = holders.find((h) => h.holder.id === 'h2')!;
  assert.equal(h1.balance, 440);
  assert.equal(h2.balance, 260);
  assert.equal(h1.balance + h2.balance, totals.currentVaultBalance);

  const matchStats = computeMatchStats(state.matches[0]);
  assert.equal(matchStats.paidCount, 1);
  assert.equal(matchStats.pendingCount, 1);
  assert.equal(matchStats.progress, 75);

  const players = computePlayerSummaries(state);
  assert.equal(players[0].player.id, 'p2');
  assert.equal(players[0].pendingAmount, 50);
  assert.equal(players[1].pendingAmount, 0);
});

test('formatCurrency and formatShortDate handle negative, zero, NaN, and ISO dates', () => {
  assert.equal(formatCurrency(0), 'Rs. 0');
  assert.equal(formatCurrency(-250), '-Rs. 250');
  assert.equal(formatCurrency(Number.NaN), 'Rs. 0');
  assert.equal(formatShortDate('2026-12-05'), '5 Dec 26');
  assert.equal(formatShortDate(''), '');
});

test('reconcilePaymentChunks preserves earlier wallet splits on increase, decrease, and reset', () => {
  const initial = [
    { amount: 50, holderId: 'h1', date: '2026-12-01' },
    { amount: 50, holderId: 'h2', date: '2026-12-02' },
  ];

  assert.deepEqual(reconcilePaymentChunks(initial, 140, 'h3', '2026-12-03'), [
    { amount: 50, holderId: 'h1', date: '2026-12-01' },
    { amount: 50, holderId: 'h2', date: '2026-12-02' },
    { amount: 40, holderId: 'h3', date: '2026-12-03' },
  ]);

  assert.deepEqual(reconcilePaymentChunks(initial, 80, 'h2', '2026-12-03'), [
    { amount: 50, holderId: 'h1', date: '2026-12-01' },
    { amount: 30, holderId: 'h2', date: '2026-12-02' },
  ]);

  assert.deepEqual(reconcilePaymentChunks(initial, 40, 'h2', '2026-12-03'), [
    { amount: 40, holderId: 'h1', date: '2026-12-01' },
  ]);

  assert.deepEqual(reconcilePaymentChunks(initial, 100, 'h3', '2026-12-03'), initial);
  assert.deepEqual(reconcilePaymentChunks(initial, 0, 'h1', '2026-12-03'), []);
});

test('WhatsApp-style chat seen/unread helpers exclude own, seen, and cap seenIds', () => {
  const m1: TeamChatMessage = {
    id: 'msg-1',
    senderUserId: 'u-other',
    senderDeviceId: 'd-other',
    senderName: 'Bilal',
    senderRole: 'viewer',
    avatarColor: '#5DD6F5',
    text: 'Salam',
    createdAt: '2026-12-01T10:00:00.000Z',
  };
  const m2Mine: TeamChatMessage = {
    id: 'msg-2',
    senderUserId: 'u-me',
    senderDeviceId: 'd-me',
    senderName: 'Ali',
    senderRole: 'admin',
    avatarColor: '#C2F542',
    text: 'W Salam',
    createdAt: '2026-12-01T10:01:00.000Z',
  };
  const m3: TeamChatMessage = {
    id: 'msg-3',
    senderUserId: 'u-other',
    senderDeviceId: 'd-other',
    senderName: 'Bilal',
    senderRole: 'viewer',
    avatarColor: '#5DD6F5',
    text: 'Match 7:30?',
    createdAt: '2026-12-01T10:02:00.000Z',
  };

  assert.equal(isChatMessageFromUser(m2Mine, 'u-me', 'd-other'), true);
  assert.equal(isChatMessageFromUser(m1, 'u-me', 'd-me'), false);

  const emptySeen = { lastSeenAt: '', seenIds: [] };
  assert.equal(getUnreadChatMessages([m1, m2Mine, m3], emptySeen, 'u-me', 'd-me').length, 2);

  const afterSeeingM1 = advanceChatSeen(emptySeen, [m1]);
  assert.equal(isChatMessageUnread(m1, afterSeeingM1, 'u-me', 'd-me'), false);
  assert.equal(isChatMessageUnread(m3, afterSeeingM1, 'u-me', 'd-me'), true);

  const afterSeeingAll = advanceChatSeen(afterSeeingM1, [m1, m2Mine, m3]);
  assert.equal(getUnreadChatMessages([m1, m2Mine, m3], afterSeeingAll, 'u-me', 'd-me').length, 0);

  // Verify seenIds stays bounded at 200 entries
  const manyMsgs: TeamChatMessage[] = Array.from({ length: 260 }, (_, i) => ({
    ...m1,
    id: `bulk-${i}`,
    createdAt: new Date(Date.UTC(2026, 11, 1, 10, 0, i)).toISOString(),
  }));
  const bulkSeen = advanceChatSeen(emptySeen, manyMsgs);
  assert.equal(bulkSeen.seenIds.length, 200);
});

test('pinCrypto hashes with salt and enforces 5-attempt lockout', async () => {
  installMockLocalStorage();
  const hash1 = await hashAdminPin('1234');
  const hash2 = await hashAdminPin('1234');
  assert.notEqual(hash1, hash2);

  for (let i = 0; i < 4; i++) {
    const bad = await verifyLocalPinWithRateLimit('9999', hash1);
    assert.equal(bad.ok, false);
  }
  const locked = await verifyLocalPinWithRateLimit('9999', hash1);
  assert.equal(locked.ok, false);
  assert.equal(locked.lockedMinutesLeft, 15);

  // Even the right PIN is blocked while locked out
  const blocked = await verifyLocalPinWithRateLimit('1234', hash1);
  assert.equal(blocked.ok, false);
});

test('escapeCsv neutralizes spreadsheet formulas while preserving numbers and quoting commas', () => {
  assert.equal(escapeCsv('=cmd|"/C calc"!A0'), '"\'=cmd|""/C calc""!A0"');
  assert.equal(escapeCsv('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(escapeCsv('-100'), "'-100");
  assert.equal(escapeCsv('@risky'), "'@risky");
  assert.equal(escapeCsv(-100), '-100');
  assert.equal(escapeCsv('Ali, Maaz'), '"Ali, Maaz"');
});

test('normalizeTeamCodeInput and isEmptyTeamLedger handle invite text and empty ledgers safely', () => {
  assert.equal(normalizeTeamCodeInput('https://example.com/#code=mw-7k4p'), 'MW-7K4P');
  assert.equal(normalizeTeamCodeInput('Join code: *mw-9z2x*'), 'MW-9Z2X');
  assert.equal(normalizeTeamCodeInput('  bagiwa-26  '), 'BAGIWA-26');

  assert.equal(
    isEmptyTeamLedger({
      players: [],
      matches: [],
      expenses: [],
      transfers: [],
      holders: [],
      deposits: [],
    }),
    true
  );
  assert.equal(isEmptyTeamLedger(makeBaseState()), false);
});

test('security regressions: schema.sql RLS and AndroidManifest/MainActivity stay hardened', () => {
  const root = process.cwd();
  const schema = fs.readFileSync(path.join(root, 'supabase', 'schema.sql'), 'utf8');
  const schemaWithoutComments = schema.replace(/--.*$/gm, '');
  assert.equal(
    /using\s*\(\s*true\s*\)/i.test(schemaWithoutComments),
    false,
    'No permissive USING (true) policy'
  );
  assert.match(schema, /match_wallet_pin_attempts/);
  assert.match(schema, /for update;/i);
  assert.match(schema, /mw_guard_message_updates/);
  assert.match(schema, /report_team_chat_message/);
  assert.match(schema, /mark_team_chat_seen/);
  assert.match(schema, /Sender or admin edits chat message/);

  const manifest = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
    'utf8'
  );
  assert.match(manifest, /android:minSdkVersion="21"/);

  const mainActivity = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'matchwallet', 'app', 'MainActivity.java'),
    'utf8'
  );
  assert.equal(mainActivity.includes('setAllowUniversalAccessFromFileURLs(true)'), false);
  assert.equal(mainActivity.includes('setAllowFileAccessFromFileURLs(true)'), false);
  assert.match(mainActivity, /setAllowContentAccess\(false\)/);
  assert.match(mainActivity, /path\.contains\("\.\."\)/);
});
