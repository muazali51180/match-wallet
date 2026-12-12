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

export interface TeamMember {
  id: string;
  deviceId?: string;
  name: string;
  tag: string;
  role: TeamRole;
  status: MemberStatus;
  linkedPlayerId?: string;
  avatarColor: string;
  joinedAt: string;
  requestedAt?: string;
}

export interface TeamChatMessage {
  id: string;
  senderDeviceId: string;
  senderName: string;
  senderRole: TeamRole;
  avatarColor: string;
  text: string;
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
  adminDeviceId?: string;
  joinLocked?: boolean;
  autoAddApprovedToSquad?: boolean;
  players: Player[];
  holders: Holder[];
  matches: MatchRecord[];
  expenses: ExpenseRecord[];
  transfers: TransferRecord[];
  deposits?: DepositRecord[];
  chatMessages?: TeamChatMessage[];
  ownerPin?: string;
  teamMembers: TeamMember[];
  updatedAt: string;
}
