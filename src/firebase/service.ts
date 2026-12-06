import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import {
  BoundaryTag,
  ChandoCommand,
  ChandoNotification,
  ChandoProfile,
  ProofReviewItem,
} from '../types/chando';
import {
  calculateLevelProgress,
  COMMAND_DEADLINE_MS,
  EXP_PER_LEVEL,
  EXP_PER_LIKE_COMMANDER,
  EXP_PER_LIKE_OWNER,
  getTotalProfileExp,
  normalizeUsername,
  sanitizeBoundaryTags,
} from '../utils/gamification';
import { CompressedImageResult } from '../utils/imageCompressor';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    const ts = val as { seconds: number };
    return ts.seconds * 1000;
  }
  return Date.now();
}

function mapProfile(data: Record<string, unknown>, id: string): ChandoProfile {
  const rawHof = Array.isArray(data.hallOfFame) ? data.hallOfFame : [];
  const validHof = rawHof.filter((u): u is string => typeof u === 'string').slice(0, 3);

  return {
    uid: typeof data.uid === 'string' ? data.uid : id,
    username: typeof data.username === 'string' ? data.username : 'user',
    displayName: typeof data.displayName === 'string' ? data.displayName : 'Chando User',
    bio: typeof data.bio === 'string' ? data.bio : '',
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
    hallOfFame: validHof,
    boundaryTags: sanitizeBoundaryTags(data.boundaryTags),
    ownerExp: typeof data.ownerExp === 'number' ? data.ownerExp : 0,
    commanderExp: typeof data.commanderExp === 'number' ? data.commanderExp : 0,
    completedCount: typeof data.completedCount === 'number' ? data.completedCount : 0,
    acceptedCount: typeof data.acceptedCount === 'number' ? data.acceptedCount : 0,
    declinedCount: typeof data.declinedCount === 'number' ? data.declinedCount : 0,
    followersCount: typeof data.followersCount === 'number' ? data.followersCount : 0,
    followingCount: typeof data.followingCount === 'number' ? data.followingCount : 0,
    featured: Boolean(data.featured),
    featuredOrder: typeof data.featuredOrder === 'number' ? data.featuredOrder : 0,
    banned: Boolean(data.banned),
    banReason: typeof data.banReason === 'string' ? data.banReason : '',
    bannedAt: data.bannedAt ? toMillis(data.bannedAt) : null,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

function mapCommand(data: Record<string, unknown>, id: string): ChandoCommand {
  return {
    id,
    ownerUid: String(data.ownerUid ?? ''),
    ownerUsername: String(data.ownerUsername ?? ''),
    commanderUid: String(data.commanderUid ?? ''),
    commanderUsername: String(data.commanderUsername ?? ''),
    commanderDisplayName: String(data.commanderDisplayName ?? ''),
    commanderAvatarUrl: String(data.commanderAvatarUrl ?? ''),
    commanderExpSnapshot: typeof data.commanderExpSnapshot === 'number' ? data.commanderExpSnapshot : 0,
    text: String(data.text ?? ''),
    status: (data.status as ChandoCommand['status']) ?? 'pending',
    proofImageUrl: String(data.proofImageUrl ?? ''),
    reviewStatus: (data.reviewStatus as ChandoCommand['reviewStatus']) ?? 'none',
    likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
    acceptedAt: data.acceptedAt ? toMillis(data.acceptedAt) : null,
    deadlineAt: data.deadlineAt ? toMillis(data.deadlineAt) : null,
    completedAt: data.completedAt ? toMillis(data.completedAt) : null,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

function mapProofReview(data: Record<string, unknown>, id: string): ProofReviewItem {
  return {
    commandId: typeof data.commandId === 'string' ? data.commandId : id,
    ownerUid: String(data.ownerUid ?? ''),
    ownerUsername: String(data.ownerUsername ?? ''),
    ownerDisplayName: String(data.ownerDisplayName ?? ''),
    commanderUid: String(data.commanderUid ?? ''),
    commanderUsername: String(data.commanderUsername ?? ''),
    commandText: String(data.commandText ?? ''),
    proofImageUrl: String(data.proofImageUrl ?? ''),
    status: (data.status as ProofReviewItem['status']) ?? 'pending_review',
    reviewNote: typeof data.reviewNote === 'string' ? data.reviewNote : '',
    submittedAt: toMillis(data.submittedAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

function mapNotification(data: Record<string, unknown>, id: string): ChandoNotification {
  return {
    id,
    recipientUid: String(data.recipientUid ?? ''),
    actorUid: String(data.actorUid ?? ''),
    actorUsername: String(data.actorUsername ?? ''),
    type: (data.type as ChandoNotification['type']) ?? 'new_command',
    commandId: String(data.commandId ?? ''),
    commandText: String(data.commandText ?? ''),
    message: String(data.message ?? ''),
    read: Boolean(data.read),
    createdAt: toMillis(data.createdAt),
  };
}

function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

export async function checkUsernameAvailable(rawUsername: string): Promise<boolean> {
  if (!db) return true;
  const username = normalizeUsername(rawUsername);
  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function claimProfileAtomic(params: {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  boundaryTags?: BoundaryTag[];
}): Promise<ChandoProfile> {
  if (!db) throw new Error('Firestore is not configured.');
  const username = normalizeUsername(params.username);
  const displayName = params.displayName.trim().slice(0, 50) || username;
  const bio = params.bio.trim().slice(0, 160);
  const avatarUrl = params.avatarUrl.trim().slice(0, 500);
  const boundaryTags = sanitizeBoundaryTags(params.boundaryTags ?? []);

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.set(doc(db, 'usernames', username), {
      uid: params.uid,
      username,
      createdAt: now,
    });

    batch.set(doc(db, 'profiles', params.uid), {
      uid: params.uid,
      username,
      displayName,
      bio,
      avatarUrl,
      hallOfFame: [],
      boundaryTags,
      ownerExp: 0,
      commanderExp: 0,
      completedCount: 0,
      acceptedCount: 0,
      declinedCount: 0,
      followersCount: 0,
      followingCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users_private', params.uid), {
      uid: params.uid,
      email: params.email.trim().slice(0, 254),
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `profiles/${params.uid}`);
  }

  return {
    uid: params.uid,
    username,
    displayName,
    bio,
    avatarUrl,
    hallOfFame: [],
    boundaryTags,
    ownerExp: 0,
    commanderExp: 0,
    completedCount: 0,
    acceptedCount: 0,
    declinedCount: 0,
    followersCount: 0,
    followingCount: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function fetchProfileByUid(uid: string): Promise<ChandoProfile | null> {
  if (!db) return null;
  const path = `profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (!snap.exists()) return null;
    return mapProfile(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchProfileByUsername(rawUsername: string): Promise<ChandoProfile | null> {
  if (!db) return null;
  const username = normalizeUsername(rawUsername);
  const path = `usernames/${username}`;
  try {
    const claimSnap = await getDoc(doc(db, 'usernames', username));
    if (!claimSnap.exists()) return null;
    const uid = String(claimSnap.data().uid ?? '');
    if (!uid) return null;
    return await fetchProfileByUid(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchDirectoryProfiles(maxResults: number = 20): Promise<ChandoProfile[]> {
  if (!db) return [];
  const path = 'profiles';
  try {
    const q = query(
      collection(db, path),
      where('ownerExp', '>=', 0),
      orderBy('ownerExp', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapProfile(d.data(), d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFeaturedProfiles(maxResults: number = 20): Promise<ChandoProfile[]> {
  if (!db) return [];
  const path = 'profiles';
  try {
    const q = query(
      collection(db, path),
      where('featured', '==', true),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapProfile(d.data(), d.id))
      .sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOwnerProfile(
  uid: string,
  updates: {
    displayName: string;
    bio: string;
    avatarUrl: string;
    hallOfFame: string[];
    boundaryTags: BoundaryTag[];
  }
): Promise<void> {
  if (!db) return;
  const path = `profiles/${uid}`;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      displayName: updates.displayName.trim().slice(0, 50),
      bio: updates.bio.trim().slice(0, 160),
      avatarUrl: updates.avatarUrl.trim().slice(0, 500),
      hallOfFame: updates.hallOfFame.slice(0, 3),
      boundaryTags: sanitizeBoundaryTags(updates.boundaryTags),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCommandById(commandId: string): Promise<ChandoCommand | null> {
  if (!db || !commandId) return null;
  const path = `commands/${commandId}`;
  try {
    const snap = await getDoc(doc(db, 'commands', commandId));
    if (!snap.exists()) return null;
    return mapCommand(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchProfileCommands(ownerUid: string): Promise<ChandoCommand[]> {
  if (!db) return [];
  const path = 'commands';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', ownerUid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCommand(d.data(), d.id))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCommandsByCommander(commanderUid: string): Promise<ChandoCommand[]> {
  if (!db) return [];
  const path = 'commands';
  try {
    const q = query(
      collection(db, path),
      where('commanderUid', '==', commanderUid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCommand(d.data(), d.id))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRecentCompletedCommands(maxResults: number = 25): Promise<ChandoCommand[]> {
  if (!db) return [];
  const path = 'commands';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'completed'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCommand(d.data(), d.id))
      .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFollowingIds(uid: string): Promise<string[]> {
  if (!db || !uid) return [];
  const path = `profiles/${uid}/following`;
  try {
    const q = query(
      collection(db, 'profiles', uid, 'following'),
      where('followerUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => String(d.data().followingUid ?? d.id))
      .filter(Boolean);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFollowingCompletedCommands(
  followingUids: string[]
): Promise<ChandoCommand[]> {
  if (!db || followingUids.length === 0) return [];
  const uniqueUids = Array.from(new Set(followingUids)).slice(0, 15);
  const perCreator = await Promise.all(
    uniqueUids.map(async (uid) => {
      try {
        return await fetchProfileCommands(uid);
      } catch {
        return [];
      }
    })
  );

  const merged = new Map<string, ChandoCommand>();
  for (const list of perCreator) {
    for (const cmd of list) {
      if (cmd.status === 'completed' && cmd.proofImageUrl) {
        merged.set(cmd.id, cmd);
      }
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt)
  );
}

export async function toggleFollowProfileAtomic(params: {
  follower: ChandoProfile;
  target: ChandoProfile;
}): Promise<{
  following: boolean;
  followerFollowingCount: number;
  targetFollowersCount: number;
}> {
  if (!db) throw new Error('Firestore is not configured.');
  const { follower, target } = params;
  if (follower.uid === target.uid) {
    throw new Error('You cannot follow yourself.');
  }

  const followDocRef = doc(db, 'profiles', follower.uid, 'following', target.uid);
  const followerRef = doc(db, 'profiles', follower.uid);
  const targetRef = doc(db, 'profiles', target.uid);

  try {
    const [followSnap, followerProfile, targetProfile, isBlocked] = await Promise.all([
      getDoc(followDocRef),
      fetchProfileByUid(follower.uid),
      fetchProfileByUid(target.uid),
      checkIsBlockedByTarget(target.uid, follower.uid),
    ]);

    if (!followerProfile || !targetProfile) {
      throw new Error('Could not resolve profile.');
    }
    if (followerProfile.banned) {
      throw new Error('Your account is suspended from following users.');
    }

    const serverFollowing = followSnap.exists();
    if (!serverFollowing && isBlocked) {
      throw new Error(`You cannot follow @${targetProfile.username}.`);
    }

    const now = serverTimestamp();

    const nextFollowerFollowingCount = serverFollowing
      ? Math.max(0, followerProfile.followingCount - 1)
      : followerProfile.followingCount + 1;

    const nextTargetFollowersCount = serverFollowing
      ? Math.max(0, targetProfile.followersCount - 1)
      : targetProfile.followersCount + 1;

    const batch = writeBatch(db);

    if (serverFollowing) {
      batch.delete(followDocRef);
    } else {
      batch.set(followDocRef, {
        followerUid: follower.uid,
        followingUid: target.uid,
        createdAt: now,
      });
    }

    batch.update(followerRef, {
      followingCount: nextFollowerFollowingCount,
      lastFollowUid: target.uid,
      updatedAt: now,
    });

    batch.update(targetRef, {
      followersCount: nextTargetFollowersCount,
      lastFollowUid: follower.uid,
      updatedAt: now,
    });

    if (!serverFollowing) {
      const notifId = generateId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        recipientUid: target.uid,
        actorUid: follower.uid,
        actorUsername: followerProfile.username,
        type: 'new_follower',
        commandId: `follow_${follower.uid}`.slice(0, 128),
        commandText: 'Started following you',
        message: `@${followerProfile.username} started following you.`,
        read: false,
        createdAt: now,
      });
    }

    await batch.commit();
    return {
      following: !serverFollowing,
      followerFollowingCount: nextFollowerFollowingCount,
      targetFollowersCount: nextTargetFollowersCount,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('Could not resolve') ||
        error.message.startsWith('Your account is suspended') ||
        error.message.startsWith('You cannot follow'))
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `profiles/${follower.uid}/following/${target.uid}`
    );
  }
}

export async function submitVisitorCommand(params: {
  owner: ChandoProfile;
  commander: ChandoProfile;
  text: string;
}): Promise<ChandoCommand> {
  if (!db) throw new Error('Firestore is not configured.');
  if (params.owner.uid === params.commander.uid) {
    throw new Error('Profile owners cannot post commands to their own feed.');
  }
  if (params.commander.banned) {
    throw new Error('Your account is suspended from sending commands.');
  }
  if (params.owner.banned) {
    throw new Error('This account has been suspended.');
  }

  const trimmed = params.text.trim().slice(0, 200);
  if (!trimmed) throw new Error('Command cannot be empty.');

  const pairId = `${params.commander.uid}__${params.owner.uid}`;
  const [blockedSnap, existingCommands] = await Promise.all([
    getDoc(doc(db, 'profiles', params.owner.uid, 'blocked', params.commander.uid)),
    fetchProfileCommands(params.owner.uid),
  ]);

  if (blockedSnap.exists()) {
    throw new Error(`You have been blocked by @${params.owner.username}.`);
  }

  const nowMs = Date.now();
  const activeExisting = existingCommands.find(
    (cmd) =>
      cmd.commanderUid === params.commander.uid &&
      (cmd.status === 'pending' ||
        (cmd.status === 'in_progress' && (!cmd.deadlineAt || cmd.deadlineAt > nowMs)))
  );
  if (activeExisting) {
    throw new Error(
      `You already have an active dare waiting on @${params.owner.username} until it finishes or the 48-hour timer expires.`
    );
  }

  const commandId = generateId('cmd');
  const notifId = generateId('ntf');
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'commands', commandId), {
      ownerUid: params.owner.uid,
      ownerUsername: params.owner.username,
      commanderUid: params.commander.uid,
      commanderUsername: params.commander.username,
      commanderDisplayName: params.commander.displayName.slice(0, 50),
      commanderAvatarUrl: params.commander.avatarUrl.slice(0, 500),
      commanderExpSnapshot: params.commander.commanderExp,
      text: trimmed,
      status: 'pending',
      proofImageUrl: '',
      reviewStatus: 'none',
      likesCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'command_locks', pairId), {
      commanderUid: params.commander.uid,
      ownerUid: params.owner.uid,
      activeCommandId: commandId,
      updatedAt: now,
    });

    batch.set(doc(db, 'notifications', notifId), {
      recipientUid: params.owner.uid,
      actorUid: params.commander.uid,
      actorUsername: params.commander.username,
      type: 'new_command',
      commandId,
      commandText: trimmed,
      message: `@${params.commander.username} sent you a new command.`,
      read: false,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `commands/${commandId}`);
  }

  return {
    id: commandId,
    ownerUid: params.owner.uid,
    ownerUsername: params.owner.username,
    commanderUid: params.commander.uid,
    commanderUsername: params.commander.username,
    commanderDisplayName: params.commander.displayName,
    commanderAvatarUrl: params.commander.avatarUrl,
    commanderExpSnapshot: params.commander.commanderExp,
    text: trimmed,
    status: 'pending',
    proofImageUrl: '',
    reviewStatus: 'none',
    likesCount: 0,
    acceptedAt: null,
    deadlineAt: null,
    completedAt: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function createWelcomeCommandFromChando(params: {
  targetProfile: ChandoProfile;
  dareText: string;
  notifMessage: string;
}): Promise<{ command: ChandoCommand; notification: ChandoNotification } | null> {
  if (!db) return null;
  const chandoProfile = await fetchProfileByUsername('chando');
  if (!chandoProfile || chandoProfile.uid === params.targetProfile.uid) {
    return null;
  }

  const commandId = `welcome_${params.targetProfile.uid}`.slice(0, 128);
  const notifId = `ntf_welcome_${params.targetProfile.uid}`.slice(0, 128);
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'commands', commandId), {
    ownerUid: params.targetProfile.uid,
    ownerUsername: params.targetProfile.username,
    commanderUid: chandoProfile.uid,
    commanderUsername: 'chando',
    commanderDisplayName: chandoProfile.displayName.slice(0, 50),
    commanderAvatarUrl: chandoProfile.avatarUrl.slice(0, 500),
    commanderExpSnapshot: chandoProfile.commanderExp,
    text: params.dareText,
    status: 'pending',
    proofImageUrl: '',
    likesCount: 0,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'notifications', notifId), {
    recipientUid: params.targetProfile.uid,
    actorUid: chandoProfile.uid,
    actorUsername: 'chando',
    type: 'new_command',
    commandId,
    commandText: params.dareText,
    message: params.notifMessage.slice(0, 200),
    read: false,
    createdAt: now,
  });

  await batch.commit();
  const createdMs = Date.now();

  return {
    command: {
      id: commandId,
      ownerUid: params.targetProfile.uid,
      ownerUsername: params.targetProfile.username,
      commanderUid: chandoProfile.uid,
      commanderUsername: 'chando',
      commanderDisplayName: chandoProfile.displayName,
      commanderAvatarUrl: chandoProfile.avatarUrl,
      commanderExpSnapshot: chandoProfile.commanderExp,
      text: params.dareText,
      status: 'pending',
      proofImageUrl: '',
      likesCount: 0,
      acceptedAt: null,
      deadlineAt: null,
      completedAt: null,
      createdAt: createdMs,
      updatedAt: createdMs,
    },
    notification: {
      id: notifId,
      recipientUid: params.targetProfile.uid,
      actorUid: chandoProfile.uid,
      actorUsername: 'chando',
      type: 'new_command',
      commandId,
      commandText: params.dareText,
      message: params.notifMessage.slice(0, 200),
      read: false,
      createdAt: createdMs,
    },
  };
}

export async function acceptCommandWillDo(
  command: ChandoCommand,
  ownerProfile: ChandoProfile
): Promise<{ deadlineAt: number }> {
  if (!db) throw new Error('Firestore is not configured.');
  const deadlineMs = Date.now() + COMMAND_DEADLINE_MS;
  const notifId = generateId('ntf');
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'commands', command.id), {
      status: 'in_progress',
      acceptedAt: now,
      deadlineAt: Timestamp.fromMillis(deadlineMs),
      updatedAt: now,
    });

    batch.update(doc(db, 'profiles', ownerProfile.uid), {
      acceptedCount: ownerProfile.acceptedCount + 1,
      lastExpCommandId: command.id,
      updatedAt: now,
    });

    batch.set(doc(db, 'notifications', notifId), {
      recipientUid: command.commanderUid,
      actorUid: ownerProfile.uid,
      actorUsername: ownerProfile.username,
      type: 'command_accepted',
      commandId: command.id,
      commandText: command.text,
      message: `@${ownerProfile.username} accepted your command! 48h countdown started.`,
      read: false,
      createdAt: now,
    });

    await batch.commit();
    return { deadlineAt: deadlineMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `commands/${command.id}`);
  }
}

export async function declineCommandWontDo(
  command: ChandoCommand,
  ownerProfile: ChandoProfile
): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const notifId = generateId('ntf');
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'commands', command.id), {
      status: 'declined',
      updatedAt: now,
    });

    batch.update(doc(db, 'profiles', ownerProfile.uid), {
      declinedCount: ownerProfile.declinedCount + 1,
      lastExpCommandId: command.id,
      updatedAt: now,
    });

    batch.set(doc(db, 'notifications', notifId), {
      recipientUid: command.commanderUid,
      actorUid: ownerProfile.uid,
      actorUsername: ownerProfile.username,
      type: 'command_declined',
      commandId: command.id,
      commandText: command.text,
      message: `@${ownerProfile.username} said "Won't Do" to your dare.`,
      read: false,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `commands/${command.id}`);
  }
}

export async function silentTrashCommand(commandId: string): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const path = `commands/${commandId}`;
  try {
    await deleteDoc(doc(db, 'commands', commandId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type ImageUploadTarget =
  | { kind: 'avatar' }
  | { kind: 'hall_of_fame' }
  | { kind: 'proof'; commandId: string };

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function uploadCompressedImageToStorage(
  target: ImageUploadTarget,
  compressed: CompressedImageResult
): Promise<string> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in before uploading photos.');
  }

  const idToken = await currentUser.getIdToken();
  const dataBase64 = await blobToBase64(compressed.blob);

  let response: Response;
  try {
    response = await fetch('/api/upload-image', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        kind: target.kind,
        ...(target.kind === 'proof' ? { commandId: target.commandId } : {}),
        mimeType: compressed.mimeType,
        dataBase64,
      }),
    });
  } catch {
    throw new Error('Network error while uploading image. Check your connection and try again.');
  }

  const rawText = await response.text();
  let parsed: { url?: string; error?: string } = {};
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as { url?: string; error?: string };
    } catch {
      // Non-JSON response (e.g. HTML 404 page on static-only hosts)
    }
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        'Upload endpoint (/api/upload-image) was not found. Make sure you are running on Vercel or the Node server.'
      );
    }
    throw new Error(parsed.error || `Photo upload failed (HTTP ${response.status}).`);
  }

  if (typeof parsed.url !== 'string' || !parsed.url.startsWith('https://')) {
    throw new Error('Upload server returned an invalid image URL.');
  }

  return parsed.url;
}

export async function submitProofForReview(params: {
  command: ChandoCommand;
  ownerProfile: ChandoProfile;
  proofImageUrl: string;
}): Promise<ProofReviewItem> {
  if (!db) throw new Error('Firestore is not configured.');
  const now = serverTimestamp();
  const cleanUrl = params.proofImageUrl.slice(0, 500);
  const reviewRef = doc(db, 'proof_reviews', params.command.id);
  const cmdRef = doc(db, 'commands', params.command.id);

  let reviewExists = false;
  try {
    const existingReview = await getDoc(reviewRef);
    reviewExists = existingReview.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `proof_reviews/${params.command.id}`);
  }

  try {
    const batch = writeBatch(db);

    if (reviewExists) {
      batch.update(reviewRef, {
        proofImageUrl: cleanUrl,
        status: 'pending_review',
        reviewNote: '',
        submittedAt: now,
        updatedAt: now,
      });
    } else {
      batch.set(reviewRef, {
        commandId: params.command.id,
        ownerUid: params.ownerProfile.uid,
        ownerUsername: params.ownerProfile.username,
        ownerDisplayName: params.ownerProfile.displayName.slice(0, 50),
        commanderUid: params.command.commanderUid,
        commanderUsername: params.command.commanderUsername,
        commandText: params.command.text.slice(0, 200),
        proofImageUrl: cleanUrl,
        status: 'pending_review',
        reviewNote: '',
        submittedAt: now,
        updatedAt: now,
      });
    }

    batch.update(cmdRef, {
      reviewStatus: 'pending_review',
      updatedAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `proof_reviews/${params.command.id}`);
  }

  const ts = Date.now();
  return {
    commandId: params.command.id,
    ownerUid: params.ownerProfile.uid,
    ownerUsername: params.ownerProfile.username,
    ownerDisplayName: params.ownerProfile.displayName,
    commanderUid: params.command.commanderUid,
    commanderUsername: params.command.commanderUsername,
    commandText: params.command.text,
    proofImageUrl: cleanUrl,
    status: 'pending_review',
    reviewNote: '',
    submittedAt: ts,
    updatedAt: ts,
  };
}

export async function fetchPendingProofReviews(): Promise<ProofReviewItem[]> {
  if (!db) return [];
  const path = 'proof_reviews';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'pending_review'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapProofReview(d.data(), d.id))
      .sort((a, b) => a.submittedAt - b.submittedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOwnerProofReviews(ownerUid: string): Promise<ProofReviewItem[]> {
  if (!db || !ownerUid) return [];
  const path = 'proof_reviews';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', ownerUid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapProofReview(d.data(), d.id))
      .sort((a, b) => b.submittedAt - a.submittedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveProofReview(params: {
  review: ProofReviewItem;
  adminUid: string;
  ownerNotifMessage: string;
  commanderNotifMessage: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const { review, adminUid, ownerNotifMessage, commanderNotifMessage } = params;
  const reviewRef = doc(db, 'proof_reviews', review.commandId);
  const cmdRef = doc(db, 'commands', review.commandId);
  const ownerRef = doc(db, 'profiles', review.ownerUid);

  try {
    const ownerProfile = await fetchProfileByUid(review.ownerUid);
    if (!ownerProfile) throw new Error('Owner profile not found.');

    const now = serverTimestamp();
    const baseNotifId = generateId('ntf');
    const batch = writeBatch(db);

    batch.update(reviewRef, {
      status: 'approved',
      reviewNote: '',
      updatedAt: now,
    });

    batch.update(cmdRef, {
      status: 'completed',
      proofImageUrl: review.proofImageUrl.slice(0, 500),
      reviewStatus: 'approved',
      completedAt: now,
      updatedAt: now,
    });

    batch.update(ownerRef, {
      completedCount: ownerProfile.completedCount + 1,
      lastExpCommandId: review.commandId,
      updatedAt: now,
    });

    batch.set(doc(db, 'notifications', `${baseNotifId}_cmd`), {
      recipientUid: review.commanderUid,
      actorUid: review.ownerUid,
      actorUsername: review.ownerUsername,
      type: 'proof_uploaded',
      commandId: review.commandId,
      commandText: review.commandText,
      message: commanderNotifMessage.slice(0, 200),
      read: false,
      createdAt: now,
    });

    batch.set(doc(db, 'notifications', `${baseNotifId}_own`), {
      recipientUid: review.ownerUid,
      actorUid: adminUid,
      actorUsername: 'chando',
      type: 'proof_approved',
      commandId: review.commandId,
      commandText: review.commandText,
      message: ownerNotifMessage.slice(0, 200),
      read: false,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `proof_reviews/${review.commandId}`);
  }
}

export async function denyProofReview(params: {
  review: ProofReviewItem;
  adminUid: string;
  reason: string;
  rejectedNotifMessage: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const { review, adminUid, reason, rejectedNotifMessage } = params;
  const cleanReason = reason.trim().slice(0, 200);
  const reviewRef = doc(db, 'proof_reviews', review.commandId);
  const cmdRef = doc(db, 'commands', review.commandId);
  const notifId = generateId('ntf');
  const now = serverTimestamp();

  const fullMessage = cleanReason
    ? `${rejectedNotifMessage} (${cleanReason})`.slice(0, 200)
    : rejectedNotifMessage.slice(0, 200);

  try {
    const batch = writeBatch(db);
    batch.update(reviewRef, {
      status: 'rejected',
      reviewNote: cleanReason,
      updatedAt: now,
    });

    batch.update(cmdRef, {
      reviewStatus: 'rejected',
      updatedAt: now,
    });

    batch.set(doc(db, 'notifications', notifId), {
      recipientUid: review.ownerUid,
      actorUid: adminUid,
      actorUsername: 'chando',
      type: 'proof_rejected',
      commandId: review.commandId,
      commandText: review.commandText,
      message: fullMessage,
      read: false,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `proof_reviews/${review.commandId}`);
  }
}

export async function setProfileBanStatus(params: {
  targetUid: string;
  banned: boolean;
  reason: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const path = `profiles/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'profiles', params.targetUid), {
      banned: params.banned,
      banReason: params.banned ? params.reason.trim().slice(0, 200) : '',
      bannedAt: params.banned ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setProfileLevelAdmin(params: {
  targetUid: string;
  level: number;
  currentCommanderExp: number;
}): Promise<{ ownerExp: number; commanderExp: number }> {
  if (!db) throw new Error('Firestore is not configured.');
  const safeLevel = Math.max(1, Math.min(999, Math.floor(params.level)));
  const targetTotalExp = (safeLevel - 1) * EXP_PER_LEVEL;
  const safeCommanderExp = Math.max(0, Math.floor(params.currentCommanderExp || 0));
  const nextOwnerExp =
    targetTotalExp >= safeCommanderExp ? targetTotalExp - safeCommanderExp : 0;
  const nextCommanderExp =
    targetTotalExp >= safeCommanderExp ? safeCommanderExp : targetTotalExp;

  const path = `profiles/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'profiles', params.targetUid), {
      ownerExp: nextOwnerExp,
      commanderExp: nextCommanderExp,
      updatedAt: serverTimestamp(),
    });
    return { ownerExp: nextOwnerExp, commanderExp: nextCommanderExp };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setProfileFeaturedAdmin(params: {
  targetUid: string;
  featured: boolean;
  featuredOrder: number;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not configured.');
  const safeOrder = Math.max(0, Math.min(1000, Math.floor(params.featuredOrder)));
  const path = `profiles/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'profiles', params.targetUid), {
      featured: params.featured,
      featuredOrder: params.featured ? safeOrder : 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderFeaturedProfilesAdmin(orderedUids: string[]): Promise<void> {
  if (!db || orderedUids.length === 0) return;
  const path = 'profiles';
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const capped = orderedUids.slice(0, 20);
    for (let index = 0; index < capped.length; index++) {
      batch.update(doc(db, 'profiles', capped[index]), {
        featured: true,
        featuredOrder: index,
        updatedAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchBlockedIds(uid: string): Promise<string[]> {
  if (!db || !uid) return [];
  const path = `profiles/${uid}/blocked`;
  try {
    const q = query(
      collection(db, 'profiles', uid, 'blocked'),
      where('blockerUid', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => String(d.data().blockedUid ?? d.id))
      .filter(Boolean);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkIsBlockedByTarget(
  targetUid: string,
  visitorUid: string
): Promise<boolean> {
  if (!db || !targetUid || !visitorUid || targetUid === visitorUid) return false;
  try {
    const snap = await getDoc(doc(db, 'profiles', targetUid, 'blocked', visitorUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleBlockProfileAtomic(params: {
  blocker: ChandoProfile;
  target: ChandoProfile;
}): Promise<{ blocked: boolean }> {
  if (!db) throw new Error('Firestore is not configured.');
  if (params.blocker.uid === params.target.uid) {
    throw new Error('You cannot block yourself.');
  }
  const blockRef = doc(db, 'profiles', params.blocker.uid, 'blocked', params.target.uid);
  try {
    const snap = await getDoc(blockRef);
    if (snap.exists()) {
      await deleteDoc(blockRef);
      return { blocked: false };
    }
    await writeBatch(db)
      .set(blockRef, {
        blockerUid: params.blocker.uid,
        blockedUid: params.target.uid,
        blockerUsername: params.blocker.username,
        blockedUsername: params.target.username,
        createdAt: serverTimestamp(),
      })
      .commit();
    return { blocked: true };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `profiles/${params.blocker.uid}/blocked/${params.target.uid}`
    );
  }
}

export async function fetchUserLikedCommandIds(
  commandIds: string[],
  likerUid: string
): Promise<Set<string>> {
  const liked = new Set<string>();
  if (!db || !likerUid || commandIds.length === 0) return liked;

  const uniqueIds = Array.from(new Set(commandIds));
  for (let i = 0; i < uniqueIds.length; i += 30) {
    const chunk = uniqueIds.slice(i, i + 30);
    await Promise.all(
      chunk.map(async (cmdId) => {
        try {
          const snap = await getDoc(doc(db!, 'commands', cmdId, 'likes', likerUid));
          if (snap.exists()) liked.add(cmdId);
        } catch {
          // Ignore individual read skips
        }
      })
    );
  }
  return liked;
}

export async function toggleLikeCommandAtomic(params: {
  command: ChandoCommand;
  liker: ChandoProfile;
}): Promise<{ liked: boolean; likesCount: number; ownerLeveledUpTo?: number }> {
  if (!db) throw new Error('Firestore is not configured.');
  const { command, liker } = params;
  if (liker.uid === command.ownerUid) {
    throw new Error('Owners cannot like their own proof to prevent EXP farming.');
  }

  const likeDocRef = doc(db, 'commands', command.id, 'likes', liker.uid);
  const cmdDocRef = doc(db, 'commands', command.id);
  const ownerRef = doc(db, 'profiles', command.ownerUid);
  const commanderRef = doc(db, 'profiles', command.commanderUid);

  try {
    const [cmdSnap, likeSnap, ownerProfile, commanderProfile] = await Promise.all([
      getDoc(cmdDocRef),
      getDoc(likeDocRef),
      fetchProfileByUid(command.ownerUid),
      fetchProfileByUid(command.commanderUid),
    ]);

    if (!cmdSnap.exists()) {
      throw new Error('Command proof could not be found.');
    }
    if (!ownerProfile) {
      throw new Error('Could not resolve creator profile.');
    }

    const cmdData = cmdSnap.data();
    const serverLiked = likeSnap.exists();
    const serverLikesCount =
      typeof cmdData.likesCount === 'number' ? cmdData.likesCount : command.likesCount;

    const now = serverTimestamp();

    const prevOwnerTotalExp = getTotalProfileExp(ownerProfile);
    const canDecrementOwner = ownerProfile.ownerExp >= EXP_PER_LIKE_OWNER;
    const nextOwnerExp = serverLiked
      ? canDecrementOwner
        ? ownerProfile.ownerExp - EXP_PER_LIKE_OWNER
        : ownerProfile.ownerExp
      : ownerProfile.ownerExp + EXP_PER_LIKE_OWNER;
    const nextOwnerTotalExp = nextOwnerExp + ownerProfile.commanderExp;
    const prevOwnerLevel = calculateLevelProgress(prevOwnerTotalExp).level;
    const nextOwnerLevel = calculateLevelProgress(nextOwnerTotalExp).level;

    const nextLikesCount = serverLiked
      ? Math.max(0, serverLikesCount - 1)
      : serverLikesCount + 1;

    const batch = writeBatch(db);

    if (serverLiked) {
      batch.delete(likeDocRef);
      batch.update(cmdDocRef, {
        likesCount: nextLikesCount,
        updatedAt: now,
      });
    } else {
      batch.set(likeDocRef, {
        likerUid: liker.uid,
        commandId: command.id,
        createdAt: now,
      });
      batch.update(cmdDocRef, {
        likesCount: nextLikesCount,
        updatedAt: now,
      });
    }

    if (!serverLiked || canDecrementOwner) {
      batch.update(ownerRef, {
        ownerExp: nextOwnerExp,
        lastExpCommandId: command.id,
        updatedAt: now,
      });
    }

    if (commanderProfile && commanderProfile.uid !== ownerProfile.uid) {
      const prevCommanderTotalExp = getTotalProfileExp(commanderProfile);
      const canDecrementCommander =
        commanderProfile.commanderExp >= EXP_PER_LIKE_COMMANDER;
      const nextCommanderExp = serverLiked
        ? canDecrementCommander
          ? commanderProfile.commanderExp - EXP_PER_LIKE_COMMANDER
          : commanderProfile.commanderExp
        : commanderProfile.commanderExp + EXP_PER_LIKE_COMMANDER;
      const nextCommanderTotalExp = commanderProfile.ownerExp + nextCommanderExp;
      const prevCommanderLevel = calculateLevelProgress(prevCommanderTotalExp).level;
      const nextCommanderLevel = calculateLevelProgress(nextCommanderTotalExp).level;

      if (!serverLiked || canDecrementCommander) {
        batch.update(commanderRef, {
          commanderExp: nextCommanderExp,
          lastExpCommandId: command.id,
          updatedAt: now,
        });
      }

      if (!serverLiked && nextCommanderLevel > prevCommanderLevel) {
        const cmdLevelNotifId = generateId('ntf');
        const cmdRankName = calculateLevelProgress(nextCommanderTotalExp).rank.name;
        batch.set(doc(db, 'notifications', cmdLevelNotifId), {
          recipientUid: commanderProfile.uid,
          actorUid: liker.uid,
          actorUsername: liker.username,
          type: 'level_up',
          commandId: command.id,
          commandText: command.text,
          message: `Level Up! You reached Lv.${nextCommanderLevel} (${cmdRankName}) from Commander EXP.`,
          read: false,
          createdAt: now,
        });
      }
    }

    if (!serverLiked) {
      const safeCommandText = (command.text.trim() || 'Completed proof').slice(0, 200);
      const ownerLikeNotifId = generateId('ntf');
      batch.set(doc(db, 'notifications', ownerLikeNotifId), {
        recipientUid: ownerProfile.uid,
        actorUid: liker.uid,
        actorUsername: liker.username,
        type: 'proof_liked',
        commandId: command.id,
        commandText: safeCommandText,
        message: `@${liker.username} liked your photo proof (+${EXP_PER_LIKE_OWNER} EXP).`.slice(0, 200),
        read: false,
        createdAt: now,
      });

      if (
        commanderProfile &&
        commanderProfile.uid !== ownerProfile.uid &&
        commanderProfile.uid !== liker.uid
      ) {
        const cmdLikeNotifId = generateId('ntf');
        batch.set(doc(db, 'notifications', cmdLikeNotifId), {
          recipientUid: commanderProfile.uid,
          actorUid: liker.uid,
          actorUsername: liker.username,
          type: 'proof_liked',
          commandId: command.id,
          commandText: safeCommandText,
          message: `@${liker.username} liked the proof for your dare (+${EXP_PER_LIKE_COMMANDER} EXP).`.slice(0, 200),
          read: false,
          createdAt: now,
        });
      }
    }

    if (!serverLiked && nextOwnerLevel > prevOwnerLevel) {
      const levelNotifId = generateId('ntf');
      const rankName = calculateLevelProgress(nextOwnerTotalExp).rank.name;
      batch.set(doc(db, 'notifications', levelNotifId), {
        recipientUid: ownerProfile.uid,
        actorUid: liker.uid,
        actorUsername: liker.username,
        type: 'level_up',
        commandId: command.id,
        commandText: (command.text.trim() || 'Completed proof').slice(0, 200),
        message: `Level Up! You reached Lv.${nextOwnerLevel} (${rankName}) from proof likes.`,
        read: false,
        createdAt: now,
      });
    }

    await batch.commit();
    return {
      liked: !serverLiked,
      likesCount: nextLikesCount,
      ownerLeveledUpTo: !serverLiked && nextOwnerLevel > prevOwnerLevel ? nextOwnerLevel : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `commands/${command.id}/likes/${liker.uid}`);
  }
}

export async function fetchUserNotifications(recipientUid: string): Promise<ChandoNotification[]> {
  if (!db) return [];
  const path = 'notifications';
  try {
    const q = query(
      collection(db, path),
      where('recipientUid', '==', recipientUid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapNotification(d.data(), d.id))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  if (!db) return;
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
