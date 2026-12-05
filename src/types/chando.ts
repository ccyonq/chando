export const PRESET_BOUNDARY_TAGS = [
  '#Drawing',
  '#Cooking',
  '#Fitness',
  '#Silly',
  '#Pets',
  '#PG13Only',
  '#Music',
  '#Photography',
  '#Coffee',
  '#Craft',
  '#Outdoors',
  '#NoFace',
] as const;

export type BoundaryTag = (typeof PRESET_BOUNDARY_TAGS)[number];

export type CommandStatus = 'pending' | 'in_progress' | 'completed' | 'declined';

export type NotificationType =
  | 'new_command'
  | 'command_accepted'
  | 'command_declined'
  | 'proof_uploaded'
  | 'level_up';

export interface ChandoProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  boundaryTags: BoundaryTag[];
  hallOfFame: string[];
  ownerExp: number;
  commanderExp: number;
  completedCount: number;
  acceptedCount: number;
  declinedCount: number;
  createdAt: number;
  updatedAt: number;
  isDemo?: boolean;
}

export interface ChandoCommand {
  id: string;
  ownerUid: string;
  ownerUsername: string;
  commanderUid: string;
  commanderUsername: string;
  commanderDisplayName: string;
  commanderAvatarUrl: string;
  commanderExpSnapshot: number;
  text: string;
  status: CommandStatus;
  proofImageUrl: string;
  likesCount: number;
  acceptedAt: number | null;
  deadlineAt: number | null;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
  isDemo?: boolean;
}

export interface ChandoNotification {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorUsername: string;
  type: NotificationType;
  commandId: string;
  commandText: string;
  message: string;
  read: boolean;
  createdAt: number;
}

export interface RankTier {
  name: string;
  minLevel: number;
  accentHex: string;
}

export interface LevelProgress {
  level: number;
  rank: RankTier;
  currentLevelExp: number;
  expRequiredForNext: number;
  progressPercent: number;
  nextRank: RankTier | null;
}
