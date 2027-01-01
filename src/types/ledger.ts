export type PlayerType = 'regular' | 'guest';
export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Keeper';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type HolderType = 'cash' | 'easypaisa' | 'jazzcash' | 'bank';
export type ExpenseCategory =
  | 'hardball'
  | 'ground'
  | 'umpire'
  | 'water'
  | 'kit'
  | 'food'
  | 'other';
export type TeamRole = 'admin' | 'cashier' | 'viewer';
export type FriendInviteRole = 'cashier' | 'viewer';
export type MemberStatus = 'joined' | 'approved' | 'pending' | 'rejected';
export type ThemeMode = 'balanced' | 'daylight';

export interface Player {
  id: string;
  name: string;
  nickname?: string;
  type: PlayerType;
  role: PlayerRole;
  avatarColor: string;
  phone?: string;
  isFriend: boolean;
  joinedAt: string;
}

export interface Holder {
  id: string;
  name: string;
  holderType: HolderType;
  ownerName: string;
  color: string;
  note?: string;
}

export interface PaymentChunk {
  amount: number;
  holderId: string;
  date: string;
}

export interface MatchPlayerEntry {
  playerId: string;
  playerName?: string;
  feeAmount: number;
  paidAmount: number;
  status: PaymentStatus;
  paidToHolderId?: string;
  paidAt?: string;
  payments?: PaymentChunk[];
}

export interface MatchRecord {
  id: string;
  title: string;
  date: string;
  ground: string;
  opponent?: string;
  defaultFee: number;
  entries: MatchPlayerEntry[];
  notes?: string;
  updatedBy?: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paidTo: string;
  paidFromHolderId: string;
  matchId?: string;
  date: string;
  note?: string;
  updatedBy?: string;
  createdAt: string;
}

export interface TransferRecord {
  id: string;
  fromHolderId: string;
  toHolderId: string;
  amount: number;
  note: string;
  date: string;
  updatedBy?: string;
  createdAt: string;
}

export interface DepositRecord {
  id: string;
  holderId: string;
  amount: number;
  note: string;
  date: string;
  updatedBy?: string;
  createdAt: string;
}

export interface MemberPermissions {
  collectFees: boolean;
  addExpenses: boolean;
  managePlayers: boolean;
}

export interface PendingExpenseRequest {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paidTo: string;
  paidFromHolderId: string;
  matchId?: string;
  date: string;
  requestedBy: string;
  requestedUserId?: string;
  createdAt: string;
}

export interface TeamMember {
  id: string;
  userId?: string;
  deviceId?: string;
  name: string;
  tag: string;
  role: TeamRole;
  permissions?: MemberPermissions;
  status: MemberStatus;
  linkedPlayerId?: string;
  avatarColor: string;
  joinedAt: string;
  requestedAt?: string;
}

export interface TeamChatMessage {
  id: string;
  senderUserId?: string;
  senderDeviceId: string;
  senderName: string;
  senderRole: TeamRole;
  avatarColor: string;
  text: string;
  editedAt?: string;
  reportedBy?: string[];
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  action: string;
  detail: string;
  actorName: string;
  amount?: number;
  accent?: 'green' | 'coral' | 'sky' | 'amber';
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  accent: 'green' | 'amber' | 'coral' | 'sky';
  read: boolean;
  tab?: 'home' | 'matches' | 'players' | 'finance' | 'team';
  teamSubView?: 'manage' | 'requests' | 'chat';
  kind?: 'chat' | 'request' | 'system';
  createdAt: string;
}

export interface TeamState {
  teamName: string;
  teamCode: string;
  seasonLabel: string;
  currency: string;
  defaultMatchFee: number;
  themeMode: ThemeMode;
  liteMotion: boolean;
  activeUserName: string;
  activeUserRole: TeamRole;
  adminName?: string;
  adminUserId?: string;
  adminDeviceId?: string;
  joinLocked?: boolean;
  autoAddApprovedToSquad?: boolean;
  requireExpenseApproval?: boolean;
  hasAdminPin?: boolean;
  players: Player[];
  holders: Holder[];
  matches: MatchRecord[];
  expenses: ExpenseRecord[];
  pendingExpenses?: PendingExpenseRequest[];
  transfers: TransferRecord[];
  deposits?: DepositRecord[];
  chatMessages?: TeamChatMessage[];
  activityLogs?: ActivityLogEntry[];
  ownerPinHash?: string;
  teamMembers: TeamMember[];
  updatedAt: string;
}
