import { BoundaryTag, ChandoProfile, LevelProgress, RankTier } from '../types/chando';

export const ALLOWED_BOUNDARY_TAGS: readonly BoundaryTag[] = [
  'noface',
  'nonudity',
  'noviolence',
] as const;

export function sanitizeBoundaryTags(raw: unknown): BoundaryTag[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(ALLOWED_BOUNDARY_TAGS);
  const result: BoundaryTag[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && allowed.has(item) && !result.includes(item as BoundaryTag)) {
      result.push(item as BoundaryTag);
    }
    if (result.length >= 3) break;
  }
  return result;
}

export const EXP_PER_LIKE_OWNER = 10;
export const EXP_PER_LIKE_COMMANDER = 5;
export const TOP_COMMANDER_EXP_THRESHOLD = 100;
export const COMMAND_DEADLINE_HOURS = 48;
export const COMMAND_DEADLINE_MS = COMMAND_DEADLINE_HOURS * 60 * 60 * 1000;

export const RANK_TIERS: RankTier[] = [
  { name: 'Newbie', minLevel: 1, accentHex: '#94A3B8' },
  { name: 'Doer', minLevel: 5, accentHex: '#38BDF8' },
  { name: 'Crowd Pleaser', minLevel: 10, accentHex: '#00BA7C' },
  { name: 'Verified Legend', minLevel: 20, accentHex: '#F59E0B' },
  { name: 'Chando Icon', minLevel: 50, accentHex: '#D4FF2A' },
];

/**
 * Each level requires 50 EXP per level so active creators & commanders feel steady progression:
 * Lv 1: 0 EXP | Lv 5: 200 EXP | Lv 10: 450 EXP | Lv 20: 950 EXP | Lv 50: 2450 EXP
 */
export const EXP_PER_LEVEL = 50;

export function getTotalProfileExp(
  profile: Pick<ChandoProfile, 'ownerExp' | 'commanderExp'>
): number {
  return Math.max(0, (profile.ownerExp || 0) + (profile.commanderExp || 0));
}

export function calculateLevelProgress(totalExp: number): LevelProgress {
  const safeExp = Math.max(0, Math.floor(totalExp));
  const level = Math.floor(safeExp / EXP_PER_LEVEL) + 1;
  const currentLevelExp = safeExp % EXP_PER_LEVEL;
  const progressPercent = Math.min(100, Math.round((currentLevelExp / EXP_PER_LEVEL) * 100));

  let rank = RANK_TIERS[0];
  let nextRank: RankTier | null = RANK_TIERS[1];

  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (level >= RANK_TIERS[i].minLevel) {
      rank = RANK_TIERS[i];
      nextRank = RANK_TIERS[i + 1] ?? null;
    }
  }

  return {
    level,
    rank,
    currentLevelExp,
    expRequiredForNext: EXP_PER_LEVEL,
    progressPercent,
    nextRank,
  };
}

export function isTopCommander(commanderExp: number): boolean {
  return commanderExp >= TOP_COMMANDER_EXP_THRESHOLD;
}

export function calculateAcceptanceRate(acceptedCount: number, declinedCount: number): number | null {
  const totalDecided = acceptedCount + declinedCount;
  if (totalDecided <= 0) return null;
  return Math.round((acceptedCount / totalDecided) * 100);
}

export function formatCountdown(deadlineAt: number | null, nowMs: number): {
  label: string;
  expired: boolean;
  urgent: boolean;
} {
  if (!deadlineAt) {
    return { label: '48:00:00', expired: false, urgent: false };
  }
  const diff = deadlineAt - nowMs;
  if (diff <= 0) {
    return { label: '00:00:00', expired: true, urgent: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    label: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    expired: false,
    urgent: hours < 6,
  };
}

export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d`;
  return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

export const OFFICIAL_USERNAMES = new Set(['chando']);

export function isOfficialProfile(username?: string | null): boolean {
  if (!username) return false;
  return OFFICIAL_USERNAMES.has(normalizeUsername(username));
}

export function validateUsername(username: string): string | null {
  if (username.length < 3) return 'Username must be at least 3 characters.';
  if (username.length > 20) return 'Username must be 20 characters or fewer.';
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return 'Use only lowercase letters, numbers, and underscores.';
  }
  const reserved = new Set(['notifications', 'guide', 'discover', 'settings', 'login', 'signup', 'admin']);
  if (reserved.has(username)) return 'This handle is reserved.';
  return null;
}
