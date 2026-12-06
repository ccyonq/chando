import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase/config';
import {
  acceptCommandWillDo,
  approveProofReview,
  checkIsBlockedByTarget,
  checkUsernameAvailable,
  claimProfileAtomic,
  createWelcomeCommandFromChando,
  declineCommandWontDo,
  denyProofReview,
  fetchBlockedIds,
  fetchCommandById,
  fetchCommandsByCommander,
  fetchDirectoryProfiles,
  fetchFeaturedProfiles,
  fetchFollowingCompletedCommands,
  fetchFollowingIds,
  fetchOwnerProofReviews,
  fetchPendingProofReviews,
  fetchProfileByUid,
  fetchProfileByUsername,
  fetchProfileCommands,
  fetchRecentCompletedCommands,
  fetchUserLikedCommandIds,
  fetchUserNotifications,
  markNotificationRead,
  reorderFeaturedProfilesAdmin,
  setProfileBanStatus,
  setProfileFeaturedAdmin,
  setProfileLevelAdmin,
  silentTrashCommand,
  submitProofForReview,
  submitVisitorCommand,
  toggleBlockProfileAtomic,
  toggleFollowProfileAtomic,
  toggleLikeCommandAtomic,
  updateOwnerProfile,
  uploadCompressedImageToStorage,
} from '../firebase/service';
import {
  BoundaryTag,
  ChandoCommand,
  ChandoNotification,
  ChandoProfile,
  ProofReviewItem,
} from '../types/chando';
import {
  calculateLevelProgress,
  EXP_PER_LIKE_COMMANDER,
  EXP_PER_LIKE_OWNER,
  normalizeUsername,
  sanitizeBoundaryTags,
} from '../utils/gamification';
import { CompressedImageResult } from '../utils/imageCompressor';
import { useLanguage } from '../i18n/LanguageContext';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'default' | 'success' | 'error';
}

interface ChandoContextValue {
  firebaseReady: boolean;
  authReady: boolean;
  firebaseUser: User | null;
  needsUsernameSetup: boolean;
  needsEmailVerification: boolean;
  currentProfile: ChandoProfile | null;
  profiles: ChandoProfile[];
  commands: ChandoCommand[];
  notifications: ChandoNotification[];
  likedCommandIds: Set<string>;
  followingIds: Set<string>;
  blockedIds: Set<string>;
  isAdmin: boolean;
  pendingProofReviews: ProofReviewItem[];
  ownerProofReviews: Record<string, ProofReviewItem>;
  followingFeedLoading: boolean;
  unreadNotificationsCount: number;
  authModalOpen: boolean;
  authModalDefaultMode: 'signin' | 'signup';
  toast: ToastMessage | null;

  openAuthModal: (defaultMode?: 'signin' | 'signup') => void;
  closeAuthModal: () => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;

  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  signOut: () => Promise<void>;

  claimUsername: (input: {
    username: string;
    displayName: string;
    bio: string;
    boundaryTags?: BoundaryTag[];
  }) => Promise<ChandoProfile>;

  loadProfileByUsername: (username: string) => Promise<{
    profile: ChandoProfile | null;
    commands: ChandoCommand[];
    isBlockedByTarget: boolean;
  }>;

  refreshFollowingFeed: () => Promise<void>;
  refreshAdminData: () => Promise<void>;

  saveProfileEdits: (updates: {
    displayName: string;
    bio: string;
    avatarFile?: CompressedImageResult | null;
    avatarUrl: string;
    hallOfFame: string[];
    boundaryTags: BoundaryTag[];
  }) => Promise<void>;

  pinProofToHallOfFame: (proofImageUrl: string) => Promise<void>;
  unpinProofFromHallOfFame: (proofImageUrl: string) => Promise<void>;

  toggleFollowProfile: (target: ChandoProfile) => Promise<void>;
  toggleBlockProfile: (target: ChandoProfile) => Promise<void>;
  postCommand: (owner: ChandoProfile, text: string) => Promise<ChandoCommand>;
  acceptCommand: (command: ChandoCommand) => Promise<void>;
  declineCommand: (command: ChandoCommand) => Promise<void>;
  trashCommandSilently: (command: ChandoCommand) => Promise<void>;
  uploadCommandProof: (command: ChandoCommand, compressed: CompressedImageResult) => Promise<void>;
  approvePendingProof: (review: ProofReviewItem) => Promise<void>;
  denyPendingProof: (review: ProofReviewItem, reason: string) => Promise<void>;
  banOrUnbanProfile: (target: ChandoProfile, banned: boolean, reason: string) => Promise<void>;
  setUserLevelAdmin: (target: ChandoProfile, level: number) => Promise<void>;
  toggleFeaturedDoerAdmin: (target: ChandoProfile, featured: boolean) => Promise<void>;
  moveFeaturedDoerAdmin: (targetUid: string, direction: 'up' | 'down') => Promise<void>;
  toggleLikeCommand: (command: ChandoCommand) => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  resolveNotificationTarget: (notification: ChandoNotification) => Promise<string>;
}

const ChandoContext = createContext<ChandoContextValue | null>(null);

function mergeCommandLists(existing: ChandoCommand[], incoming: ChandoCommand[]): ChandoCommand[] {
  const map = new Map<string, ChandoCommand>();
  for (const c of existing) map.set(c.id, c);
  for (const c of incoming) map.set(c.id, c);
  return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export function ChandoProvider({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [liveProfile, setLiveProfile] = useState<ChandoProfile | null>(null);
  const [resolvedProfileUid, setResolvedProfileUid] = useState<string | null>(null);
  const latestAuthUidRef = useRef<string | null>(null);
  const [liveProfiles, setLiveProfiles] = useState<ChandoProfile[]>([]);
  const [liveCommands, setLiveCommands] = useState<ChandoCommand[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<ChandoNotification[]>([]);
  const [liveLikedIds, setLiveLikedIds] = useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [pendingProofReviews, setPendingProofReviews] = useState<ProofReviewItem[]>([]);
  const [ownerProofReviews, setOwnerProofReviews] = useState<Record<string, ProofReviewItem>>({});
  const [followingFeedLoading, setFollowingFeedLoading] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalDefaultMode, setAuthModalDefaultMode] = useState<'signin' | 'signup'>('signin');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  // Load initial public directory & recent completed commands from Firestore
  const refreshPublicLiveFeed = useCallback(async () => {
    if (!isFirebaseConfigured) return;
    try {
      const [dirProfiles, featuredProfiles, recentCompleted] = await Promise.all([
        fetchDirectoryProfiles(20),
        fetchFeaturedProfiles(20).catch(() => []),
        fetchRecentCompletedCommands(25),
      ]);
      const mergedMap = new Map<string, ChandoProfile>();
      for (const p of dirProfiles) mergedMap.set(p.uid, p);
      for (const p of featuredProfiles) mergedMap.set(p.uid, p);
      setLiveProfiles(Array.from(mergedMap.values()));
      setLiveCommands((prev) => mergeCommandLists(prev, recentCompleted));
    } catch {
      // Directory read errors are non-fatal on cold boot
    }
  }, []);

  useEffect(() => {
    refreshPublicLiveFeed();
  }, [refreshPublicLiveFeed]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const targetUid = user?.uid ?? null;
      latestAuthUidRef.current = targetUid;
      setFirebaseUser(user);

      if (user) {
        setResolvedProfileUid((prev) => (prev === user.uid ? prev : null));
        try {
          const prof = await fetchProfileByUid(user.uid);
          if (latestAuthUidRef.current !== user.uid) return;
          setLiveProfile(prof);
          setResolvedProfileUid(user.uid);
          if (prof) {
            setLiveProfiles((prev) => {
              const exists = prev.some((p) => p.uid === prof.uid);
              return exists ? prev.map((p) => (p.uid === prof.uid ? prof : p)) : [prof, ...prev];
            });
            const [notifs, fIds, bIds, ownerRevs] = await Promise.all([
              fetchUserNotifications(user.uid),
              fetchFollowingIds(user.uid),
              fetchBlockedIds(user.uid).catch(() => []),
              fetchOwnerProofReviews(user.uid).catch(() => []),
            ]);
            if (latestAuthUidRef.current !== user.uid) return;
            setLiveNotifications(notifs);
            setFollowingIds(new Set(fIds));
            setBlockedIds(new Set(bIds));
            const revMap: Record<string, ProofReviewItem> = {};
            for (const rev of ownerRevs) revMap[rev.commandId] = rev;
            setOwnerProofReviews(revMap);
          } else {
            setLiveNotifications([]);
            setFollowingIds(new Set());
            setBlockedIds(new Set());
            setOwnerProofReviews({});
          }
        } catch {
          if (latestAuthUidRef.current !== user.uid) return;
          setLiveProfile(null);
          setFollowingIds(new Set());
          setBlockedIds(new Set());
          setOwnerProofReviews({});
        }
      } else {
        setLiveProfile(null);
        setResolvedProfileUid(null);
        setLiveNotifications([]);
        setLiveLikedIds(new Set());
        setFollowingIds(new Set());
        setBlockedIds(new Set());
        setPendingProofReviews([]);
        setOwnerProofReviews({});
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const refreshFollowingFeed = useCallback(async () => {
    if (!isFirebaseConfigured || !liveProfile) return;
    const ids = Array.from(followingIds);
    if (ids.length === 0) return;

    setFollowingFeedLoading(true);
    try {
      const followedProofs = await fetchFollowingCompletedCommands(ids);
      setLiveCommands((prev) => mergeCommandLists(prev, followedProofs));
    } catch {
      // Non-fatal
    } finally {
      setFollowingFeedLoading(false);
    }
  }, [liveProfile, followingIds]);

  useEffect(() => {
    if (liveProfile && followingIds.size > 0) {
      refreshFollowingFeed();
    }
  }, [liveProfile, followingIds, refreshFollowingFeed]);

  const currentProfile = liveProfile;

  const isAdmin = Boolean(
    authReady &&
      firebaseUser?.emailVerified &&
      (currentProfile?.username === 'chando' || firebaseUser.email === 'cc.yonq@gmail.com')
  );

  const refreshAdminData = useCallback(async () => {
    if (!isFirebaseConfigured || !isAdmin) return;
    try {
      const [reviews, allProfiles, featuredProfiles] = await Promise.all([
        fetchPendingProofReviews(),
        fetchDirectoryProfiles(50),
        fetchFeaturedProfiles(20).catch(() => []),
      ]);
      setPendingProofReviews(reviews);
      setLiveProfiles((prev) => {
        const map = new Map<string, ChandoProfile>();
        for (const p of prev) map.set(p.uid, p);
        for (const p of allProfiles) map.set(p.uid, p);
        for (const p of featuredProfiles) map.set(p.uid, p);
        return Array.from(map.values());
      });
    } catch {
      // Non-fatal
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      refreshAdminData();
    } else {
      setPendingProofReviews([]);
    }
  }, [isAdmin, refreshAdminData]);

  const profiles = useMemo(() => {
    const map = new Map<string, ChandoProfile>();
    for (const p of liveProfiles) map.set(p.username, p);
    if (liveProfile) map.set(liveProfile.username, liveProfile);
    return Array.from(map.values());
  }, [liveProfiles, liveProfile]);

  const commands = useMemo(
    () => [...liveCommands].sort((a, b) => b.createdAt - a.createdAt),
    [liveCommands]
  );

  const notifications = liveNotifications;

  const checkedLikedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    checkedLikedIdsRef.current.clear();
  }, [firebaseUser?.uid]);

  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseUser?.uid) return;
    const uncheckedCompletedIds = liveCommands
      .filter((c) => c.status === 'completed' && !checkedLikedIdsRef.current.has(c.id))
      .map((c) => c.id);

    if (uncheckedCompletedIds.length === 0) return;
    uncheckedCompletedIds.forEach((id) => checkedLikedIdsRef.current.add(id));

    fetchUserLikedCommandIds(uncheckedCompletedIds, firebaseUser.uid)
      .then((found) => {
        if (found.size > 0) {
          setLiveLikedIds((prev) => new Set([...prev, ...found]));
        }
      })
      .catch(() => {
        // Non-fatal
      });
  }, [firebaseUser?.uid, liveCommands]);

  const likedCommandIds = liveLikedIds;

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const needsUsernameSetup = Boolean(
    authReady &&
      firebaseUser &&
      firebaseUser.emailVerified &&
      resolvedProfileUid === firebaseUser.uid &&
      !liveProfile
  );
  const needsEmailVerification = Boolean(
    authReady && firebaseUser && !firebaseUser.emailVerified
  );

  const signInWithGoogle = useCallback(async () => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    const result = await signInWithPopup(auth, googleProvider);
    const existing = await fetchProfileByUid(result.user.uid);
    setLiveProfile(existing);
    setResolvedProfileUid(result.user.uid);
    if (existing) {
      setAuthModalOpen(false);
      showToast(`Signed in as @${existing.username}`, 'success');
    }
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!auth) throw new Error('Firebase Auth is not configured.');
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (result.user.emailVerified) {
        const existing = await fetchProfileByUid(result.user.uid);
        setLiveProfile(existing);
        setResolvedProfileUid(result.user.uid);
        if (existing) {
          setAuthModalOpen(false);
          showToast(`Signed in as @${existing.username}`, 'success');
        }
      }
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!auth) throw new Error('Firebase Auth is not configured.');
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await sendEmailVerification(result.user);
      showToast('Verification email sent. Check your inbox, then click Refresh Status.', 'success');
    },
    [showToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth?.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast('Verification email re-sent.', 'success');
  }, [showToast]);

  const refreshAuthUser = useCallback(async () => {
    if (!auth?.currentUser) return;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    setFirebaseUser(updated ? ({ ...updated } as User) : null);
    if (updated?.emailVerified) {
      try {
        const existing = await fetchProfileByUid(updated.uid);
        setLiveProfile(existing);
        setResolvedProfileUid(updated.uid);
        if (existing) {
          setAuthModalOpen(false);
          showToast(`Signed in as @${existing.username}`, 'success');
          return;
        }
      } catch {
        // Non-fatal
      }
      showToast('Email verified! Claim your @username to finish.', 'success');
    } else {
      showToast('Still waiting for email verification.', 'error');
    }
  }, [showToast]);

  const signOut = useCallback(async () => {
    if (auth) {
      await firebaseSignOut(auth);
      setLiveProfile(null);
      setResolvedProfileUid(null);
      setLiveNotifications([]);
      setLiveLikedIds(new Set());
      setFollowingIds(new Set());
      showToast('Signed out.');
    }
  }, [showToast]);

  const claimUsername = useCallback(
    async (input: {
      username: string;
      displayName: string;
      bio: string;
      boundaryTags?: BoundaryTag[];
    }) => {
      const normalized = normalizeUsername(input.username);
      if (!firebaseUser) throw new Error('Please sign in first.');
      if (!firebaseUser.emailVerified) {
        throw new Error('Please verify your email address before claiming a handle.');
      }

      const available = await checkUsernameAvailable(normalized);
      if (!available) {
        throw new Error(`@${normalized} is already taken. Try another handle.`);
      }

      const created = await claimProfileAtomic({
        uid: firebaseUser.uid,
        email: firebaseUser.email ?? `${normalized}@chando.app`,
        username: normalized,
        displayName: input.displayName,
        bio: input.bio,
        avatarUrl: firebaseUser.photoURL ?? '',
        boundaryTags: sanitizeBoundaryTags(input.boundaryTags ?? []),
      });

      setLiveProfile(created);
      setLiveProfiles((prev) => [created, ...prev.filter((p) => p.uid !== created.uid)]);
      setAuthModalOpen(false);

      try {
        const welcome = await createWelcomeCommandFromChando({
          targetProfile: created,
          dareText: t.welcomeDareText,
          notifMessage: t.welcomeDareNotifMessage,
        });
        if (welcome) {
          setLiveCommands((prev) => mergeCommandLists(prev, [welcome.command]));
          setLiveNotifications((prev) => [welcome.notification, ...prev]);
        }
      } catch {
        // Welcome dare creation is non-fatal so registration always succeeds
      }

      showToast(`Claimed @${created.username}!`, 'success');
      return created;
    },
    [firebaseUser, showToast, t.welcomeDareNotifMessage, t.welcomeDareText]
  );

  const loadProfileByUsername = useCallback(
    async (rawUsername: string) => {
      const username = normalizeUsername(rawUsername);
      if (!isFirebaseConfigured) {
        return { profile: null, commands: [], isBlockedByTarget: false };
      }

      const prof = await fetchProfileByUsername(username);
      if (!prof) return { profile: null, commands: [], isBlockedByTarget: false };

      setLiveProfiles((prev) => {
        const exists = prev.some((p) => p.uid === prof.uid);
        return exists ? prev.map((p) => (p.uid === prof.uid ? prof : p)) : [...prev, prof];
      });

      const isBlockedByTarget = firebaseUser
        ? await checkIsBlockedByTarget(prof.uid, firebaseUser.uid)
        : false;

      if (isBlockedByTarget) {
        return { profile: prof, commands: [], isBlockedByTarget: true };
      }

      const [receivedCmds, sentCmds] = await Promise.all([
        fetchProfileCommands(prof.uid),
        fetchCommandsByCommander(prof.uid).catch(() => []),
      ]);

      const combined = mergeCommandLists(receivedCmds, sentCmds);
      setLiveCommands((prev) => mergeCommandLists(prev, combined));

      if (firebaseUser) {
        const completedIds = combined.filter((c) => c.status === 'completed').map((c) => c.id);
        const likedSet = await fetchUserLikedCommandIds(completedIds, firebaseUser.uid);
        setLiveLikedIds((prev) => new Set([...prev, ...likedSet]));
      }

      return { profile: prof, commands: combined, isBlockedByTarget: false };
    },
    [firebaseUser]
  );

  const saveProfileEdits = useCallback(
    async (updates: {
      displayName: string;
      bio: string;
      avatarFile?: CompressedImageResult | null;
      avatarUrl: string;
      hallOfFame: string[];
      boundaryTags: BoundaryTag[];
    }) => {
      if (!currentProfile) throw new Error('Sign in to edit your profile.');

      let finalAvatarUrl = updates.avatarUrl;
      if (updates.avatarFile) {
        finalAvatarUrl = await uploadCompressedImageToStorage(
          { kind: 'avatar' },
          updates.avatarFile
        );
      }

      const cleanTags = sanitizeBoundaryTags(updates.boundaryTags);

      await updateOwnerProfile(currentProfile.uid, {
        displayName: updates.displayName,
        bio: updates.bio,
        avatarUrl: finalAvatarUrl,
        hallOfFame: updates.hallOfFame,
        boundaryTags: cleanTags,
      });

      const refreshed: ChandoProfile = {
        ...currentProfile,
        displayName: updates.displayName.trim().slice(0, 50),
        bio: updates.bio.trim().slice(0, 160),
        avatarUrl: finalAvatarUrl,
        hallOfFame: updates.hallOfFame.slice(0, 3),
        boundaryTags: cleanTags,
        updatedAt: Date.now(),
      };
      setLiveProfile(refreshed);
      setLiveProfiles((prev) => prev.map((p) => (p.uid === refreshed.uid ? refreshed : p)));
      showToast('Profile saved.', 'success');
    },
    [currentProfile, showToast]
  );

  const pinProofToHallOfFame = useCallback(
    async (proofImageUrl: string) => {
      if (!currentProfile) return;
      const validProofUrls = new Set(
        liveCommands
          .filter(
            (c) =>
              c.ownerUid === currentProfile.uid &&
              c.status === 'completed' &&
              Boolean(c.proofImageUrl)
          )
          .map((c) => c.proofImageUrl)
      );

      if (!validProofUrls.has(proofImageUrl)) {
        showToast('Only completed command proofs can be pinned to Hall of Fame.', 'error');
        return;
      }

      const cleanExisting = currentProfile.hallOfFame.filter((url) =>
        validProofUrls.has(url)
      );

      if (cleanExisting.includes(proofImageUrl)) {
        const nextHof = cleanExisting.filter((url) => url !== proofImageUrl);
        await saveProfileEdits({
          displayName: currentProfile.displayName,
          bio: currentProfile.bio,
          avatarUrl: currentProfile.avatarUrl,
          hallOfFame: nextHof,
          boundaryTags: currentProfile.boundaryTags,
        });
        showToast('Unpinned from Hall of Fame.');
        return;
      }

      const nextHof = [proofImageUrl, ...cleanExisting].slice(0, 3);
      await saveProfileEdits({
        displayName: currentProfile.displayName,
        bio: currentProfile.bio,
        avatarUrl: currentProfile.avatarUrl,
        hallOfFame: nextHof,
        boundaryTags: currentProfile.boundaryTags,
      });
      showToast('Pinned proof to Hall of Fame!', 'success');
    },
    [currentProfile, liveCommands, saveProfileEdits, showToast]
  );

  const unpinProofFromHallOfFame = useCallback(
    async (proofImageUrl: string) => {
      if (!currentProfile) return;
      const nextHof = currentProfile.hallOfFame.filter((url) => url !== proofImageUrl);
      await saveProfileEdits({
        displayName: currentProfile.displayName,
        bio: currentProfile.bio,
        avatarUrl: currentProfile.avatarUrl,
        hallOfFame: nextHof,
        boundaryTags: currentProfile.boundaryTags,
      });
      showToast('Unpinned from Hall of Fame.');
    },
    [currentProfile, saveProfileEdits, showToast]
  );

  const toggleFollowProfile = useCallback(
    async (target: ChandoProfile) => {
      if (!currentProfile) {
        setAuthModalOpen(true);
        showToast(t.signInToFollow);
        return;
      }
      if (currentProfile.uid === target.uid) {
        showToast(t.cantFollowSelf, 'error');
        return;
      }

      try {
        const result = await toggleFollowProfileAtomic({
          follower: currentProfile,
          target,
        });

        setFollowingIds((prev) => {
          const next = new Set(prev);
          if (result.following) next.add(target.uid);
          else next.delete(target.uid);
          return next;
        });

        setLiveProfile((prev) =>
          prev ? { ...prev, followingCount: result.followerFollowingCount } : prev
        );

        setLiveProfiles((prev) =>
          prev.map((p) => {
            if (p.uid === currentProfile.uid) {
              return { ...p, followingCount: result.followerFollowingCount };
            }
            if (p.uid === target.uid) {
              return { ...p, followersCount: result.targetFollowersCount };
            }
            return p;
          })
        );

        showToast(
          `${result.following ? t.followedToastPrefix : t.unfollowedToastPrefix}${target.username}`,
          result.following ? 'success' : 'default'
        );
      } catch (err) {
        let message = 'Could not update follow status.';
        if (err instanceof Error) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            message = parsed.error || err.message;
          } catch {
            message = err.message;
          }
        }
        showToast(message, 'error');
      }
    },
    [currentProfile, showToast, t]
  );

  const toggleBlockProfile = useCallback(
    async (target: ChandoProfile) => {
      if (!currentProfile) {
        setAuthModalOpen(true);
        return;
      }
      if (currentProfile.uid === target.uid) return;
      try {
        const result = await toggleBlockProfileAtomic({
          blocker: currentProfile,
          target,
        });
        setBlockedIds((prev) => {
          const next = new Set(prev);
          if (result.blocked) next.add(target.uid);
          else next.delete(target.uid);
          return next;
        });
        showToast(
          `${result.blocked ? t.blockedToastPrefix : t.unblockedToastPrefix}${target.username}`,
          result.blocked ? 'default' : 'success'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update block status.', 'error');
      }
    },
    [currentProfile, showToast, t]
  );
  const postCommand = useCallback(
    async (owner: ChandoProfile, text: string) => {
      if (!currentProfile) {
        setAuthModalOpen(true);
        throw new Error(t.signInToPost);
      }
      if (currentProfile.uid === owner.uid) {
        throw new Error('Profile owners cannot post text commands to their own feed.');
      }

      const trimmed = text.trim().slice(0, 200);
      if (!trimmed) throw new Error('Enter a command first.');

      const created = await submitVisitorCommand({
        owner,
        commander: currentProfile,
        text: trimmed,
      });
      setLiveCommands((prev) => [created, ...prev]);
      showToast(`Command sent to @${owner.username}!`, 'success');
      return created;
    },
    [currentProfile, showToast, t]
  );

  const acceptCommand = useCallback(
    async (command: ChandoCommand) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      const { deadlineAt } = await acceptCommandWillDo(command, currentProfile);
      setLiveCommands((prev) =>
        prev.map((c) =>
          c.id === command.id
            ? { ...c, status: 'in_progress', acceptedAt: Date.now(), deadlineAt, updatedAt: Date.now() }
            : c
        )
      );
      const updatedOwner = { ...currentProfile, acceptedCount: currentProfile.acceptedCount + 1 };
      setLiveProfile(updatedOwner);
      setLiveProfiles((prev) => prev.map((p) => (p.uid === updatedOwner.uid ? updatedOwner : p)));
      showToast('Moved to In Progress — 48h timer started!', 'success');
    },
    [currentProfile, showToast]
  );

  const declineCommand = useCallback(
    async (command: ChandoCommand) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      await declineCommandWontDo(command, currentProfile);
      setLiveCommands((prev) =>
        prev.map((c) => (c.id === command.id ? { ...c, status: 'declined', updatedAt: Date.now() } : c))
      );
      const updatedOwner = { ...currentProfile, declinedCount: currentProfile.declinedCount + 1 };
      setLiveProfile(updatedOwner);
      setLiveProfiles((prev) => prev.map((p) => (p.uid === updatedOwner.uid ? updatedOwner : p)));
      showToast('Marked as "Won\'t Do".');
    },
    [currentProfile, showToast]
  );

  const trashCommandSilently = useCallback(
    async (command: ChandoCommand) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      await silentTrashCommand(command.id);
      setLiveCommands((prev) => prev.filter((c) => c.id !== command.id));
      showToast('Command silently trashed (no alert sent).');
    },
    [currentProfile, showToast]
  );

  const uploadCommandProof = useCallback(
    async (command: ChandoCommand, compressed: CompressedImageResult) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      const proofImageUrl = await uploadCompressedImageToStorage(
        { kind: 'proof', commandId: command.id },
        compressed
      );

      const createdReview = await submitProofForReview({
        command,
        ownerProfile: currentProfile,
        proofImageUrl,
      });

      setLiveCommands((prev) =>
        prev.map((c) =>
          c.id === command.id
            ? {
                ...c,
                reviewStatus: 'pending_review',
                updatedAt: Date.now(),
              }
            : c
        )
      );
      setOwnerProofReviews((prev) => ({
        ...prev,
        [command.id]: createdReview,
      }));
      if (isAdmin) {
        setPendingProofReviews((prev) => [
          ...prev.filter((r) => r.commandId !== createdReview.commandId),
          createdReview,
        ]);
      }
      showToast(t.proofSubmittedToast, 'success');
    },
    [currentProfile, isAdmin, showToast, t.proofSubmittedToast]
  );

  const approvePendingProof = useCallback(
    async (review: ProofReviewItem) => {
      if (!isAdmin || !firebaseUser) return;
      await approveProofReview({
        review,
        adminUid: firebaseUser.uid,
        ownerNotifMessage: t.proofApprovedNotif,
        commanderNotifMessage: `@${review.ownerUsername}${t.commanderProofApprovedNotifSuffix}`,
      });
      setPendingProofReviews((prev) => prev.filter((r) => r.commandId !== review.commandId));
      setOwnerProofReviews((prev) => {
        if (!prev[review.commandId]) return prev;
        return {
          ...prev,
          [review.commandId]: { ...prev[review.commandId], status: 'approved' },
        };
      });
      setLiveCommands((prev) =>
        prev.map((c) =>
          c.id === review.commandId
            ? {
                ...c,
                status: 'completed',
                proofImageUrl: review.proofImageUrl,
                reviewStatus: 'approved',
                completedAt: Date.now(),
                updatedAt: Date.now(),
              }
            : c
        )
      );
      setLiveProfiles((prev) =>
        prev.map((p) =>
          p.uid === review.ownerUid ? { ...p, completedCount: p.completedCount + 1 } : p
        )
      );
      setLiveProfile((prev) =>
        prev && prev.uid === review.ownerUid
          ? { ...prev, completedCount: prev.completedCount + 1 }
          : prev
      );
      showToast(t.adminProofApprovedToast, 'success');
    },
    [
      isAdmin,
      firebaseUser,
      showToast,
      t.adminProofApprovedToast,
      t.commanderProofApprovedNotifSuffix,
      t.proofApprovedNotif,
    ]
  );

  const denyPendingProof = useCallback(
    async (review: ProofReviewItem, reason: string) => {
      if (!isAdmin || !firebaseUser) return;
      await denyProofReview({
        review,
        adminUid: firebaseUser.uid,
        reason,
        rejectedNotifMessage: t.proofRejectedNotif,
      });
      setPendingProofReviews((prev) => prev.filter((r) => r.commandId !== review.commandId));
      setOwnerProofReviews((prev) => {
        if (!prev[review.commandId]) return prev;
        return {
          ...prev,
          [review.commandId]: {
            ...prev[review.commandId],
            status: 'rejected',
            reviewNote: reason.trim(),
          },
        };
      });
      setLiveCommands((prev) =>
        prev.map((c) =>
          c.id === review.commandId
            ? { ...c, reviewStatus: 'rejected', updatedAt: Date.now() }
            : c
        )
      );
      showToast(t.adminProofDeniedToast);
    },
    [isAdmin, firebaseUser, showToast, t.adminProofDeniedToast, t.proofRejectedNotif]
  );

  const banOrUnbanProfile = useCallback(
    async (target: ChandoProfile, banned: boolean, reason: string) => {
      if (!isAdmin) return;
      await setProfileBanStatus({
        targetUid: target.uid,
        banned,
        reason,
      });
      setLiveProfiles((prev) =>
        prev.map((p) =>
          p.uid === target.uid
            ? {
                ...p,
                banned,
                banReason: banned ? reason.trim() : '',
                bannedAt: banned ? Date.now() : null,
              }
            : p
        )
      );
      showToast(
        `${banned ? t.adminUserBannedToast : t.adminUserUnbannedToast}${target.username}`,
        banned ? 'default' : 'success'
      );
    },
    [isAdmin, showToast, t.adminUserBannedToast, t.adminUserUnbannedToast]
  );

  const setUserLevelAdmin = useCallback(
    async (target: ChandoProfile, level: number) => {
      if (!isAdmin) return;
      const safeLevel = Math.max(1, Math.min(999, Math.floor(level)));
      const { ownerExp, commanderExp } = await setProfileLevelAdmin({
        targetUid: target.uid,
        level: safeLevel,
        currentCommanderExp: target.commanderExp,
      });

      const patchProfile = (p: ChandoProfile): ChandoProfile =>
        p.uid === target.uid
          ? { ...p, ownerExp, commanderExp, updatedAt: Date.now() }
          : p;

      setLiveProfiles((prev) => {
        const exists = prev.some((p) => p.uid === target.uid);
        return exists
          ? prev.map(patchProfile)
          : [{ ...target, ownerExp, commanderExp, updatedAt: Date.now() }, ...prev];
      });
      setLiveProfile((prev) => (prev ? patchProfile(prev) : prev));

      const rankName = calculateLevelProgress(ownerExp + commanderExp).rank.name;
      showToast(`@${target.username} → Lv.${safeLevel} (${rankName})`, 'success');
    },
    [isAdmin, showToast]
  );

  const toggleFeaturedDoerAdmin = useCallback(
    async (target: ChandoProfile, featured: boolean) => {
      if (!isAdmin) return;
      const currentFeatured = liveProfiles
        .filter((p) => p.featured)
        .sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));
      const nextOrder = featured
        ? currentFeatured.length > 0
          ? Math.max(...currentFeatured.map((p) => p.featuredOrder ?? 0)) + 1
          : 0
        : 0;

      await setProfileFeaturedAdmin({
        targetUid: target.uid,
        featured,
        featuredOrder: nextOrder,
      });

      const patchProfile = (p: ChandoProfile): ChandoProfile =>
        p.uid === target.uid
          ? { ...p, featured, featuredOrder: nextOrder, updatedAt: Date.now() }
          : p;

      setLiveProfiles((prev) => {
        const exists = prev.some((p) => p.uid === target.uid);
        return exists
          ? prev.map(patchProfile)
          : [{ ...target, featured, featuredOrder: nextOrder, updatedAt: Date.now() }, ...prev];
      });
      setLiveProfile((prev) => (prev ? patchProfile(prev) : prev));

      showToast(
        featured
          ? `${t.adminFeaturedAddedToast}${target.username}`
          : `${t.adminFeaturedRemovedToast}${target.username}`,
        featured ? 'success' : 'default'
      );
    },
    [isAdmin, liveProfiles, showToast, t.adminFeaturedAddedToast, t.adminFeaturedRemovedToast]
  );

  const moveFeaturedDoerAdmin = useCallback(
    async (targetUid: string, direction: 'up' | 'down') => {
      if (!isAdmin) return;
      const ordered = liveProfiles
        .filter((p) => p.featured && !p.banned)
        .sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));

      const idx = ordered.findIndex((p) => p.uid === targetUid);
      if (idx === -1) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= ordered.length) return;

      const reordered = [...ordered];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);

      const orderedUids = reordered.map((p) => p.uid);
      await reorderFeaturedProfilesAdmin(orderedUids);

      const orderMap = new Map<string, number>();
      orderedUids.forEach((uid, order) => orderMap.set(uid, order));

      setLiveProfiles((prev) =>
        prev.map((p) =>
          orderMap.has(p.uid)
            ? { ...p, featured: true, featuredOrder: orderMap.get(p.uid)! }
            : p
        )
      );
      setLiveProfile((prev) =>
        prev && orderMap.has(prev.uid)
          ? { ...prev, featured: true, featuredOrder: orderMap.get(prev.uid)! }
          : prev
      );
      showToast(t.adminFeaturedReorderedToast, 'success');
    },
    [isAdmin, liveProfiles, showToast, t.adminFeaturedReorderedToast]
  );

  const toggleLikeCommand = useCallback(
    async (command: ChandoCommand) => {
      if (!currentProfile) {
        setAuthModalOpen(true);
        showToast(t.signInToLike);
        return;
      }
      if (currentProfile.uid === command.ownerUid) {
        showToast(t.ownerCantLike, 'error');
        return;
      }

      let result: { liked: boolean; likesCount: number; ownerLeveledUpTo?: number };
      try {
        result = await toggleLikeCommandAtomic({
          command,
          liker: currentProfile,
        });
      } catch (err) {
        let message = 'Could not update like.';
        if (err instanceof Error) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            message = parsed.error || err.message;
          } catch {
            message = err.message;
          }
        }
        showToast(message, 'error');
        return;
      }

      setLiveLikedIds((prev) => {
        const next = new Set(prev);
        if (result.liked) next.add(command.id);
        else next.delete(command.id);
        return next;
      });

      setLiveCommands((prev) =>
        prev.map((c) =>
          c.id === command.id ? { ...c, likesCount: result.likesCount } : c
        )
      );

      setLiveProfiles((prev) =>
        prev.map((p) => {
          if (p.uid === command.ownerUid) {
            return {
              ...p,
              ownerExp: Math.max(0, p.ownerExp + (result.liked ? EXP_PER_LIKE_OWNER : -EXP_PER_LIKE_OWNER)),
            };
          }
          if (p.uid === command.commanderUid) {
            return {
              ...p,
              commanderExp: Math.max(
                0,
                p.commanderExp + (result.liked ? EXP_PER_LIKE_COMMANDER : -EXP_PER_LIKE_COMMANDER)
              ),
            };
          }
          return p;
        })
      );

      setLiveProfile((prev) => {
        if (!prev) return prev;
        if (prev.uid === command.commanderUid && prev.uid !== command.ownerUid) {
          return {
            ...prev,
            commanderExp: Math.max(
              0,
              prev.commanderExp + (result.liked ? EXP_PER_LIKE_COMMANDER : -EXP_PER_LIKE_COMMANDER)
            ),
          };
        }
        return prev;
      });

      showToast(result.liked ? t.likedToast : t.unlikedToast, result.liked ? 'success' : 'default');
    },
    [currentProfile, showToast, t]
  );

  const markNotificationAsRead = useCallback(async (id: string) => {
    await markNotificationRead(id);
    setLiveNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    const unread = liveNotifications.filter((n) => !n.read);
    await Promise.all(unread.map((n) => markNotificationRead(n.id)));
    setLiveNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [liveNotifications]);

  const resolveNotificationTarget = useCallback(
    async (notification: ChandoNotification): Promise<string> => {
      if (notification.type === 'new_follower') {
        return `/${notification.actorUsername}`;
      }

      const mapStatusToTab = (status: ChandoCommand['status']): string => {
        if (status === 'completed') return 'completed';
        if (status === 'in_progress') return 'in_progress';
        return 'pending';
      };

      const cmdId = notification.commandId;
      let targetCommand: ChandoCommand | null =
        cmdId && !cmdId.startsWith('follow_')
          ? liveCommands.find((c) => c.id === cmdId) ?? null
          : null;

      if (!targetCommand && cmdId && !cmdId.startsWith('follow_') && isFirebaseConfigured) {
        try {
          targetCommand = await fetchCommandById(cmdId);
          if (targetCommand) {
            setLiveCommands((prev) => mergeCommandLists(prev, [targetCommand!]));
          }
        } catch {
          targetCommand = null;
        }
      }

      if (targetCommand) {
        const statusTab = mapStatusToTab(targetCommand.status);
        const queryCmd = encodeURIComponent(targetCommand.id);

        if (notification.type === 'level_up' && currentProfile) {
          if (targetCommand.ownerUid === currentProfile.uid) {
            return `/${currentProfile.username}?tab=${statusTab}&cmd=${queryCmd}`;
          }
          if (targetCommand.commanderUid === currentProfile.uid) {
            return `/${currentProfile.username}?tab=commanded&cmd=${queryCmd}`;
          }
        }

        return `/${targetCommand.ownerUsername}?tab=${statusTab}&cmd=${queryCmd}`;
      }

      const selfUsername = currentProfile?.username ?? notification.actorUsername;
      switch (notification.type) {
        case 'new_command':
          return `/${selfUsername}?tab=pending`;
        case 'proof_approved':
          return `/${selfUsername}?tab=completed`;
        case 'proof_rejected':
          return `/${selfUsername}?tab=in_progress`;
        case 'proof_liked':
          return `/${selfUsername}?tab=completed`;
        case 'level_up':
          return `/${selfUsername}`;
        case 'command_accepted':
          return `/${notification.actorUsername}?tab=in_progress`;
        case 'command_declined':
          return `/${notification.actorUsername}?tab=pending`;
        case 'proof_uploaded':
          return `/${notification.actorUsername}?tab=completed`;
        default:
          return `/${notification.actorUsername}`;
      }
    },
    [currentProfile, liveCommands]
  );

  const value: ChandoContextValue = {
    firebaseReady: isFirebaseConfigured,
    authReady,
    firebaseUser,
    needsUsernameSetup,
    needsEmailVerification,
    currentProfile,
    profiles,
    commands,
    notifications,
    likedCommandIds,
    followingIds,
    blockedIds,
    isAdmin,
    pendingProofReviews,
    ownerProofReviews,
    followingFeedLoading,
    unreadNotificationsCount,
    authModalOpen,
    authModalDefaultMode,
    toast,
    openAuthModal: (defaultMode: 'signin' | 'signup' = 'signin') => {
      setAuthModalDefaultMode(defaultMode);
      setAuthModalOpen(true);
    },
    closeAuthModal: () => setAuthModalOpen(false),
    showToast,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    signOut,
    claimUsername,
    loadProfileByUsername,
    refreshFollowingFeed,
    refreshAdminData,
    saveProfileEdits,
    pinProofToHallOfFame,
    unpinProofFromHallOfFame,
    toggleFollowProfile,
    toggleBlockProfile,
    postCommand,
    acceptCommand,
    declineCommand,
    trashCommandSilently,
    uploadCommandProof,
    approvePendingProof,
    denyPendingProof,
    banOrUnbanProfile,
    setUserLevelAdmin,
    toggleFeaturedDoerAdmin,
    moveFeaturedDoerAdmin,
    toggleLikeCommand,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    resolveNotificationTarget,
  };

  return <ChandoContext.Provider value={value}>{children}</ChandoContext.Provider>;
}

export function useChando(): ChandoContextValue {
  const ctx = useContext(ChandoContext);
  if (!ctx) {
    throw new Error('useChando must be used inside ChandoProvider.');
  }
  return ctx;
}
