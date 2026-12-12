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
  createdAt: string;
}

export interface TransferRecord {
  id: string;
  fromHolderId: string;
  toHolderId: string;
  amount: number;
  note: string;
  date: string;
  createdAt: string;
}

export interface DepositRecord {
  id: string;
  holderId: string;
  amount: number;
  note: string;
  date: string;
  createdAt: string;
}

export interface TeamMember {
  id: string;
  name: string;
  tag: string;
  role: TeamRole;
  status: 'joined' | 'pending';
  avatarColor: string;
  joinedAt: string;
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
  players: Player[];
  holders: Holder[];
  matches: MatchRecord[];
  expenses: ExpenseRecord[];
  transfers: TransferRecord[];
  deposits?: DepositRecord[];
  ownerPin?: string;
  teamMembers: TeamMember[];
  updatedAt: string;
}
