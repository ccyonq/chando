export type CommandStatus = 'pending' | 'in_progress' | 'completed' | 'declined';

export type ReviewStatus = 'none' | 'pending_review' | 'approved' | 'rejected';

export type NotificationType =
  | 'new_command'
  | 'command_accepted'
  | 'command_declined'
  | 'proof_uploaded'
  | 'proof_approved'
  | 'proof_rejected'
  | 'proof_liked'
  | 'level_up'
  | 'new_follower';

export type BoundaryTag = 'noface' | 'nonudity' | 'noviolence';

export interface ChandoProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  hallOfFame: string[];
  boundaryTags: BoundaryTag[];
  ownerExp: number;
  commanderExp: number;
  completedCount: number;
  acceptedCount: number;
  declinedCount: number;
  followersCount: number;
  followingCount: number;
  featured?: boolean;
  featuredOrder?: number;
  banned?: boolean;
  banReason?: string;
  bannedAt?: number | null;
  createdAt: number;
  updatedAt: number;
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
  reviewStatus?: ReviewStatus;
  likesCount: number;
  acceptedAt: number | null;
  deadlineAt: number | null;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface ProofReviewItem {
  commandId: string;
  ownerUid: string;
  ownerUsername: string;
  ownerDisplayName: string;
  commanderUid: string;
  commanderUsername: string;
  commandText: string;
  proofImageUrl: string;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewNote: string;
  submittedAt: number;
  updatedAt: number;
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
