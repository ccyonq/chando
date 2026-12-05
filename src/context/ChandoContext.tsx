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
  checkUsernameAvailable,
  claimProfileAtomic,
  completeCommandWithProof,
  declineCommandWontDo,
  fetchDirectoryProfiles,
  fetchProfileByUid,
  fetchProfileByUsername,
  fetchProfileCommands,
  fetchRecentCompletedCommands,
  fetchUserLikedCommandIds,
  fetchUserNotifications,
  markNotificationRead,
  silentTrashCommand,
  submitVisitorCommand,
  toggleLikeCommandAtomic,
  updateOwnerProfile,
  uploadCompressedImageToStorage,
} from '../firebase/service';
import { DEMO_COMMANDS, DEMO_NOTIFICATIONS, DEMO_PROFILES } from '../data/demoData';
import { ChandoCommand, ChandoNotification, ChandoProfile } from '../types/chando';
import {
  calculateLevelProgress,
  COMMAND_DEADLINE_MS,
  EXP_PER_LIKE_COMMANDER,
  EXP_PER_LIKE_OWNER,
  getTotalProfileExp,
  normalizeUsername,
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
  isDemoMode: boolean;
  firebaseUser: User | null;
  needsUsernameSetup: boolean;
  needsEmailVerification: boolean;
  currentProfile: ChandoProfile | null;
  profiles: ChandoProfile[];
  commands: ChandoCommand[];
  notifications: ChandoNotification[];
  likedCommandIds: Set<string>;
  unreadNotificationsCount: number;
  authModalOpen: boolean;
  toast: ToastMessage | null;

  openAuthModal: () => void;
  closeAuthModal: () => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  enterDemoMode: (personaUid?: string) => void;
  switchDemoPersona: (personaUid: string) => void;
  exitDemoMode: () => void;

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
  }) => Promise<ChandoProfile>;

  loadProfileByUsername: (username: string) => Promise<{
    profile: ChandoProfile | null;
    commands: ChandoCommand[];
  }>;

  saveProfileEdits: (updates: {
    displayName: string;
    bio: string;
    avatarFile?: CompressedImageResult | null;
    avatarUrl: string;
    hallOfFame: string[];
  }) => Promise<void>;

  pinProofToHallOfFame: (proofImageUrl: string) => Promise<void>;
  unpinProofFromHallOfFame: (proofImageUrl: string) => Promise<void>;

  postCommand: (owner: ChandoProfile, text: string) => Promise<ChandoCommand>;
  acceptCommand: (command: ChandoCommand) => Promise<void>;
  declineCommand: (command: ChandoCommand) => Promise<void>;
  trashCommandSilently: (command: ChandoCommand) => Promise<void>;
  uploadCommandProof: (command: ChandoCommand, compressed: CompressedImageResult) => Promise<void>;
  toggleLikeCommand: (command: ChandoCommand) => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
}

const ChandoContext = createContext<ChandoContextValue | null>(null);

export function ChandoProvider({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [liveProfile, setLiveProfile] = useState<ChandoProfile | null>(null);
  const [liveProfiles, setLiveProfiles] = useState<ChandoProfile[]>([]);
  const [liveCommands, setLiveCommands] = useState<ChandoCommand[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<ChandoNotification[]>([]);
  const [liveLikedIds, setLiveLikedIds] = useState<Set<string>>(new Set());

  // Interactive Demo / Fallback Mode state (auto-enabled if Firebase keys are missing)
  const [isDemoMode, setIsDemoMode] = useState(!isFirebaseConfigured);
  const [demoPersonaUid, setDemoPersonaUid] = useState<string>('demo_pleng');
  const [demoProfiles, setDemoProfiles] = useState<ChandoProfile[]>(DEMO_PROFILES);
  const [demoCommands, setDemoCommands] = useState<ChandoCommand[]>(DEMO_COMMANDS);
  const [demoNotifications, setDemoNotifications] = useState<ChandoNotification[]>(DEMO_NOTIFICATIONS);
  const [demoLikedByUser, setDemoLikedByUser] = useState<Record<string, Set<string>>>({
    demo_pleng: new Set(['demo_cmd_6']),
    demo_kenji: new Set(['demo_cmd_1', 'demo_cmd_2']),
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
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
      const [dirProfiles, recentCompleted] = await Promise.all([
        fetchDirectoryProfiles(20),
        fetchRecentCompletedCommands(20),
      ]);
      setLiveProfiles(dirProfiles);
      setLiveCommands((prev) => {
        const merged = new Map<string, ChandoCommand>();
        for (const c of prev) merged.set(c.id, c);
        for (const c of recentCompleted) merged.set(c.id, c);
        return Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt);
      });
    } catch {
      // Directory read errors are non-fatal on cold boot; demo showcase still renders cleanly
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
      setFirebaseUser(user);
      if (user) {
        setIsDemoMode(false);
        try {
          const prof = await fetchProfileByUid(user.uid);
          setLiveProfile(prof);
          if (prof) {
            const notifs = await fetchUserNotifications(user.uid);
            setLiveNotifications(notifs);
          } else {
            setLiveNotifications([]);
          }
        } catch {
          setLiveProfile(null);
        }
      } else {
        setLiveProfile(null);
        setLiveNotifications([]);
        setLiveLikedIds(new Set());
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const currentProfile = useMemo(() => {
    if (isDemoMode) {
      return demoProfiles.find((p) => p.uid === demoPersonaUid) ?? demoProfiles[0] ?? null;
    }
    return liveProfile;
  }, [isDemoMode, demoProfiles, demoPersonaUid, liveProfile]);

  const profiles = useMemo(() => {
    const map = new Map<string, ChandoProfile>();
    for (const p of demoProfiles) map.set(p.username, p);
    for (const p of liveProfiles) map.set(p.username, p);
    if (liveProfile) map.set(liveProfile.username, liveProfile);
    return Array.from(map.values());
  }, [demoProfiles, liveProfiles, liveProfile]);

  const commands = useMemo(() => {
    const map = new Map<string, ChandoCommand>();
    for (const c of demoCommands) map.set(c.id, c);
    for (const c of liveCommands) map.set(c.id, c);
    return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [demoCommands, liveCommands]);

  const notifications = useMemo(() => {
    if (isDemoMode) {
      return demoNotifications
        .filter((n) => n.recipientUid === demoPersonaUid)
        .sort((a, b) => b.createdAt - a.createdAt);
    }
    return liveNotifications;
  }, [isDemoMode, demoNotifications, demoPersonaUid, liveNotifications]);

  const checkedLikedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    checkedLikedIdsRef.current.clear();
  }, [firebaseUser?.uid]);

  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseUser?.uid || isDemoMode) return;
    const uncheckedCompletedIds = liveCommands
      .filter(
        (c) =>
          c.status === 'completed' &&
          !c.isDemo &&
          !checkedLikedIdsRef.current.has(c.id)
      )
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
  }, [firebaseUser?.uid, isDemoMode, liveCommands]);

  const likedCommandIds = useMemo(() => {
    if (isDemoMode) {
      return demoLikedByUser[demoPersonaUid] ?? new Set<string>();
    }
    const demoSet = currentProfile ? demoLikedByUser[currentProfile.uid] : undefined;
    if (!demoSet || demoSet.size === 0) return liveLikedIds;
    return new Set([...liveLikedIds, ...demoSet]);
  }, [isDemoMode, demoLikedByUser, demoPersonaUid, currentProfile, liveLikedIds]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const needsUsernameSetup = Boolean(!isDemoMode && firebaseUser && firebaseUser.emailVerified && !liveProfile);
  const needsEmailVerification = Boolean(!isDemoMode && firebaseUser && !firebaseUser.emailVerified);

  const enterDemoMode = useCallback(
    (personaUid: string = 'demo_pleng') => {
      setIsDemoMode(true);
      setDemoPersonaUid(personaUid);
      setAuthModalOpen(false);
      const found = demoProfiles.find((p) => p.uid === personaUid);
      showToast(`Sandbox Mode active as @${found?.username ?? 'pleng_draws'}`, 'success');
    },
    [demoProfiles, showToast]
  );

  const switchDemoPersona = useCallback(
    (personaUid: string) => {
      setDemoPersonaUid(personaUid);
      const found = demoProfiles.find((p) => p.uid === personaUid);
      showToast(`Switched demo account to @${found?.username ?? personaUid}`);
    },
    [demoProfiles, showToast]
  );

  const exitDemoMode = useCallback(() => {
    if (!isFirebaseConfigured) {
      showToast('Paste your Firebase config keys to exit Demo Mode.', 'error');
      return;
    }
    setIsDemoMode(false);
    showToast('Returned to Live Firebase Mode.');
  }, [showToast]);

  const signInWithGoogle = useCallback(async () => {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    const result = await signInWithPopup(auth, googleProvider);
    const existing = await fetchProfileByUid(result.user.uid);
    setLiveProfile(existing);
    setIsDemoMode(false);
    if (existing) {
      setAuthModalOpen(false);
      showToast(`Signed in as @${existing.username}`, 'success');
    }
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!auth) throw new Error('Firebase Auth is not configured.');
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      setIsDemoMode(false);
      if (result.user.emailVerified) {
        const existing = await fetchProfileByUid(result.user.uid);
        setLiveProfile(existing);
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
      setIsDemoMode(false);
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
      showToast('Email verified! Claim your @username to finish.', 'success');
    } else {
      showToast('Still waiting for email verification.', 'error');
    }
  }, [showToast]);

  const signOut = useCallback(async () => {
    if (isDemoMode) {
      if (isFirebaseConfigured) {
        setIsDemoMode(false);
        showToast('Exited Sandbox Mode.');
      }
      return;
    }
    if (auth) {
      await firebaseSignOut(auth);
      setLiveProfile(null);
      setLiveNotifications([]);
      setLiveLikedIds(new Set());
      showToast('Signed out.');
    }
  }, [isDemoMode, showToast]);

  const claimUsername = useCallback(
    async (input: {
      username: string;
      displayName: string;
      bio: string;
    }) => {
      const normalized = normalizeUsername(input.username);
      if (!firebaseUser) throw new Error('Please sign in first.');
      if (!firebaseUser.emailVerified) {
        throw new Error('Please verify your email address before claiming a handle.');
      }

      const demoTaken = demoProfiles.some((p) => p.username === normalized);
      if (demoTaken) {
        throw new Error(`@${normalized} is reserved for a featured showcase profile.`);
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
      });

      setLiveProfile(created);
      setLiveProfiles((prev) => [created, ...prev.filter((p) => p.uid !== created.uid)]);
      setAuthModalOpen(false);
      showToast(`Claimed @${created.username}! Share your link to start receiving dares.`, 'success');
      return created;
    },
    [firebaseUser, demoProfiles, showToast]
  );

  const loadProfileByUsername = useCallback(
    async (rawUsername: string) => {
      const username = normalizeUsername(rawUsername);
      const demoProf = demoProfiles.find((p) => p.username === username);
      if (demoProf) {
        return {
          profile: demoProf,
          commands: demoCommands
            .filter((c) => c.ownerUid === demoProf.uid)
            .sort((a, b) => b.createdAt - a.createdAt),
        };
      }

      if (!isFirebaseConfigured) {
        return { profile: null, commands: [] };
      }

      const prof = await fetchProfileByUsername(username);
      if (!prof) return { profile: null, commands: [] };

      const cmds = await fetchProfileCommands(prof.uid);
      setLiveProfiles((prev) => {
        const exists = prev.some((p) => p.uid === prof.uid);
        return exists ? prev.map((p) => (p.uid === prof.uid ? prof : p)) : [...prev, prof];
      });
      setLiveCommands((prev) => {
        const filtered = prev.filter((c) => c.ownerUid !== prof.uid);
        return [...cmds, ...filtered].sort((a, b) => b.createdAt - a.createdAt);
      });

      if (firebaseUser) {
        const completedIds = cmds.filter((c) => c.status === 'completed').map((c) => c.id);
        const likedSet = await fetchUserLikedCommandIds(completedIds, firebaseUser.uid);
        setLiveLikedIds((prev) => new Set([...prev, ...likedSet]));
      }

      return { profile: prof, commands: cmds };
    },
    [demoProfiles, demoCommands, firebaseUser]
  );

  const saveProfileEdits = useCallback(
    async (updates: {
      displayName: string;
      bio: string;
      avatarFile?: CompressedImageResult | null;
      avatarUrl: string;
      hallOfFame: string[];
    }) => {
      if (!currentProfile) throw new Error('Sign in to edit your profile.');

      let finalAvatarUrl = updates.avatarUrl;
      if (updates.avatarFile) {
        if (isDemoMode || currentProfile.isDemo) {
          finalAvatarUrl = updates.avatarFile.previewUrl;
        } else {
          const ext = updates.avatarFile.mimeType === 'image/webp' ? 'webp' : 'jpg';
          finalAvatarUrl = await uploadCompressedImageToStorage(
            `avatars/${currentProfile.uid}/avatar_${Date.now()}.${ext}`,
            updates.avatarFile
          );
        }
      }

      if (isDemoMode || currentProfile.isDemo) {
        setDemoProfiles((prev) =>
          prev.map((p) =>
            p.uid === currentProfile.uid
              ? {
                  ...p,
                  displayName: updates.displayName.trim().slice(0, 50) || p.displayName,
                  bio: updates.bio.trim().slice(0, 160),
                  avatarUrl: finalAvatarUrl,
                  hallOfFame: updates.hallOfFame.slice(0, 3),
                  updatedAt: Date.now(),
                }
              : p
          )
        );
        showToast('Profile updated.', 'success');
        return;
      }

      await updateOwnerProfile(currentProfile.uid, {
        displayName: updates.displayName,
        bio: updates.bio,
        avatarUrl: finalAvatarUrl,
        hallOfFame: updates.hallOfFame,
      });

      const refreshed: ChandoProfile = {
        ...currentProfile,
        displayName: updates.displayName.trim().slice(0, 50),
        bio: updates.bio.trim().slice(0, 160),
        avatarUrl: finalAvatarUrl,
        hallOfFame: updates.hallOfFame.slice(0, 3),
        updatedAt: Date.now(),
      };
      setLiveProfile(refreshed);
      setLiveProfiles((prev) => prev.map((p) => (p.uid === refreshed.uid ? refreshed : p)));
      showToast('Profile saved.', 'success');
    },
    [currentProfile, isDemoMode, showToast]
  );

  const pinProofToHallOfFame = useCallback(
    async (proofImageUrl: string) => {
      if (!currentProfile) return;
      const sourceCommands =
        isDemoMode || currentProfile.isDemo ? demoCommands : liveCommands;
      const validProofUrls = new Set(
        sourceCommands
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
      });
      showToast('Pinned proof to Hall of Fame!', 'success');
    },
    [currentProfile, isDemoMode, demoCommands, liveCommands, saveProfileEdits, showToast]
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
      });
      showToast('Unpinned from Hall of Fame.');
    },
    [currentProfile, saveProfileEdits, showToast]
  );

  const postCommand = useCallback(
    async (owner: ChandoProfile, text: string) => {
      if (!currentProfile) {
        setAuthModalOpen(true);
        throw new Error('Sign in or activate Sandbox Mode to post a command.');
      }
      if (currentProfile.uid === owner.uid) {
        throw new Error('Profile owners cannot post text commands to their own feed.');
      }

      const trimmed = text.trim().slice(0, 200);
      if (!trimmed) throw new Error('Enter a command first.');

      if (isDemoMode || owner.isDemo || currentProfile.isDemo) {
        const created: ChandoCommand = {
          id: `demo_cmd_${Date.now()}`,
          ownerUid: owner.uid,
          ownerUsername: owner.username,
          commanderUid: currentProfile.uid,
          commanderUsername: currentProfile.username,
          commanderDisplayName: currentProfile.displayName,
          commanderAvatarUrl: currentProfile.avatarUrl,
          commanderExpSnapshot: currentProfile.commanderExp,
          text: trimmed,
          status: 'pending',
          proofImageUrl: '',
          likesCount: 0,
          acceptedAt: null,
          deadlineAt: null,
          completedAt: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          isDemo: true,
        };
        setDemoCommands((prev) => [created, ...prev]);
        setDemoNotifications((prev) => [
          {
            id: `demo_ntf_${Date.now()}`,
            recipientUid: owner.uid,
            actorUid: currentProfile.uid,
            actorUsername: currentProfile.username,
            type: 'new_command',
            commandId: created.id,
            commandText: trimmed,
            message: `@${currentProfile.username} sent you a new command.`,
            read: false,
            createdAt: Date.now(),
          },
          ...prev,
        ]);
        showToast(`Command sent to @${owner.username}!`, 'success');
        return created;
      }

      const created = await submitVisitorCommand({
        owner,
        commander: currentProfile,
        text: trimmed,
      });
      setLiveCommands((prev) => [created, ...prev]);
      showToast(`Command sent to @${owner.username}!`, 'success');
      return created;
    },
    [currentProfile, isDemoMode, showToast]
  );

  const acceptCommand = useCallback(
    async (command: ChandoCommand) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      if (isDemoMode || command.isDemo) {
        const deadlineAt = Date.now() + COMMAND_DEADLINE_MS;
        setDemoCommands((prev) =>
          prev.map((c) =>
            c.id === command.id
              ? { ...c, status: 'in_progress', acceptedAt: Date.now(), deadlineAt, updatedAt: Date.now() }
              : c
          )
        );
        setDemoProfiles((prev) =>
          prev.map((p) =>
            p.uid === currentProfile.uid ? { ...p, acceptedCount: p.acceptedCount + 1 } : p
          )
        );
        setDemoNotifications((prev) => [
          {
            id: `demo_ntf_${Date.now()}`,
            recipientUid: command.commanderUid,
            actorUid: currentProfile.uid,
            actorUsername: currentProfile.username,
            type: 'command_accepted',
            commandId: command.id,
            commandText: command.text,
            message: `@${currentProfile.username} accepted your command! 48h countdown started.`,
            read: false,
            createdAt: Date.now(),
          },
          ...prev,
        ]);
        showToast('Moved to In Progress — 48h timer started!', 'success');
        return;
      }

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
    [currentProfile, isDemoMode, showToast]
  );

  const declineCommand = useCallback(
    async (command: ChandoCommand) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      if (isDemoMode || command.isDemo) {
        setDemoCommands((prev) =>
          prev.map((c) => (c.id === command.id ? { ...c, status: 'declined', updatedAt: Date.now() } : c))
        );
        setDemoProfiles((prev) =>
          prev.map((p) =>
            p.uid === currentProfile.uid ? { ...p, declinedCount: p.declinedCount + 1 } : p
          )
        );
        setDemoNotifications((prev) => [
          {
            id: `demo_ntf_${Date.now()}`,
            recipientUid: command.commanderUid,
            actorUid: currentProfile.uid,
            actorUsername: currentProfile.username,
            type: 'command_declined',
            commandId: command.id,
            commandText: command.text,
            message: `@${currentProfile.username} said "Won't Do" to your dare.`,
            read: false,
            createdAt: Date.now(),
          },
          ...prev,
        ]);
        showToast('Marked as "Won\'t Do".');
        return;
      }

      await declineCommandWontDo(command, currentProfile);
      setLiveCommands((prev) =>
        prev.map((c) => (c.id === command.id ? { ...c, status: 'declined', updatedAt: Date.now() } : c))
      );
      const updatedOwner = { ...currentProfile, declinedCount: currentProfile.declinedCount + 1 };
      setLiveProfile(updatedOwner);
      setLiveProfiles((prev) => prev.map((p) => (p.uid === updatedOwner.uid ? updatedOwner : p)));
      showToast('Marked as "Won\'t Do".');
    },
    [currentProfile, isDemoMode, showToast]
  );

  const trashCommandSilently = useCallback(
    async (command: ChandoCommand) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      if (isDemoMode || command.isDemo) {
        setDemoCommands((prev) => prev.filter((c) => c.id !== command.id));
        showToast('Command silently trashed (no alert sent).');
        return;
      }

      await silentTrashCommand(command.id);
      setLiveCommands((prev) => prev.filter((c) => c.id !== command.id));
      showToast('Command silently trashed (no alert sent).');
    },
    [currentProfile, isDemoMode, showToast]
  );

  const uploadCommandProof = useCallback(
    async (command: ChandoCommand, compressed: CompressedImageResult) => {
      if (!currentProfile || currentProfile.uid !== command.ownerUid) return;

      if (isDemoMode || command.isDemo) {
        setDemoCommands((prev) =>
          prev.map((c) =>
            c.id === command.id
              ? {
                  ...c,
                  status: 'completed',
                  proofImageUrl: compressed.previewUrl,
                  completedAt: Date.now(),
                  updatedAt: Date.now(),
                }
              : c
          )
        );
        setDemoProfiles((prev) =>
          prev.map((p) =>
            p.uid === currentProfile.uid ? { ...p, completedCount: p.completedCount + 1 } : p
          )
        );
        setDemoNotifications((prev) => [
          {
            id: `demo_ntf_${Date.now()}`,
            recipientUid: command.commanderUid,
            actorUid: currentProfile.uid,
            actorUsername: currentProfile.username,
            type: 'proof_uploaded',
            commandId: command.id,
            commandText: command.text,
            message: `@${currentProfile.username} uploaded photo proof for your command!`,
            read: false,
            createdAt: Date.now(),
          },
          ...prev,
        ]);
        showToast('Photo proof published! Moved to Completed.', 'success');
        return;
      }

      const ext = compressed.mimeType === 'image/webp' ? 'webp' : 'jpg';
      const proofImageUrl = await uploadCompressedImageToStorage(
        `proofs/${currentProfile.uid}/${command.id}/proof_${Date.now()}.${ext}`,
        compressed
      );

      await completeCommandWithProof({
        command,
        ownerProfile: currentProfile,
        proofImageUrl,
      });

      setLiveCommands((prev) =>
        prev.map((c) =>
          c.id === command.id
            ? {
                ...c,
                status: 'completed',
                proofImageUrl,
                completedAt: Date.now(),
                updatedAt: Date.now(),
              }
            : c
        )
      );
      const updatedOwner = { ...currentProfile, completedCount: currentProfile.completedCount + 1 };
      setLiveProfile(updatedOwner);
      setLiveProfiles((prev) => prev.map((p) => (p.uid === updatedOwner.uid ? updatedOwner : p)));
      showToast('Photo proof published! Moved to Completed.', 'success');
    },
    [currentProfile, isDemoMode, showToast]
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

      const currentlyLiked = likedCommandIds.has(command.id);

      if (isDemoMode || command.isDemo) {
        const nextSet = new Set(likedCommandIds);
        if (currentlyLiked) {
          nextSet.delete(command.id);
        } else {
          nextSet.add(command.id);
        }
        setDemoLikedByUser((prev) => ({ ...prev, [currentProfile.uid]: nextSet }));

        setDemoCommands((prev) =>
          prev.map((c) =>
            c.id === command.id
              ? { ...c, likesCount: Math.max(0, c.likesCount + (currentlyLiked ? -1 : 1)) }
              : c
          )
        );

        const ownerBefore = demoProfiles.find((p) => p.uid === command.ownerUid);
        const prevOwnerLevel = ownerBefore
          ? calculateLevelProgress(getTotalProfileExp(ownerBefore)).level
          : 1;
        const commanderBefore = demoProfiles.find((p) => p.uid === command.commanderUid);
        const prevCommanderLevel = commanderBefore
          ? calculateLevelProgress(getTotalProfileExp(commanderBefore)).level
          : 1;

        setDemoProfiles((prev) =>
          prev.map((p) => {
            if (p.uid === command.ownerUid) {
              const nextOwnerExp = Math.max(
                0,
                p.ownerExp + (currentlyLiked ? -EXP_PER_LIKE_OWNER : EXP_PER_LIKE_OWNER)
              );
              const nextTotalExp = nextOwnerExp + p.commanderExp;
              const nextLevel = calculateLevelProgress(nextTotalExp).level;
              if (!currentlyLiked && nextLevel > prevOwnerLevel) {
                const rankName = calculateLevelProgress(nextTotalExp).rank.name;
                setDemoNotifications((notifs) => [
                  {
                    id: `demo_ntf_lvl_own_${Date.now()}`,
                    recipientUid: p.uid,
                    actorUid: currentProfile.uid,
                    actorUsername: currentProfile.username,
                    type: 'level_up',
                    commandId: command.id,
                    commandText: command.text,
                    message: `Level Up! You reached Lv.${nextLevel} (${rankName}) from proof likes.`,
                    read: false,
                    createdAt: Date.now(),
                  },
                  ...notifs,
                ]);
              }
              return { ...p, ownerExp: nextOwnerExp };
            }
            if (p.uid === command.commanderUid) {
              const nextCommanderExp = Math.max(
                0,
                p.commanderExp + (currentlyLiked ? -EXP_PER_LIKE_COMMANDER : EXP_PER_LIKE_COMMANDER)
              );
              const nextTotalExp = p.ownerExp + nextCommanderExp;
              const nextLevel = calculateLevelProgress(nextTotalExp).level;
              if (!currentlyLiked && nextLevel > prevCommanderLevel) {
                const rankName = calculateLevelProgress(nextTotalExp).rank.name;
                setDemoNotifications((notifs) => [
                  {
                    id: `demo_ntf_lvl_cmd_${Date.now()}`,
                    recipientUid: p.uid,
                    actorUid: currentProfile.uid,
                    actorUsername: currentProfile.username,
                    type: 'level_up',
                    commandId: command.id,
                    commandText: command.text,
                    message: `Level Up! You reached Lv.${nextLevel} (${rankName}) from Commander EXP.`,
                    read: false,
                    createdAt: Date.now(),
                  },
                  ...notifs,
                ]);
              }
              return {
                ...p,
                commanderExp: nextCommanderExp,
              };
            }
            return p;
          })
        );

        showToast(currentlyLiked ? t.unlikedToast : t.likedToast, currentlyLiked ? 'default' : 'success');
        return;
      }

      let result: { liked: boolean; likesCount: number; ownerLeveledUpTo?: number };
      try {
        result = await toggleLikeCommandAtomic({
          command,
          liker: currentProfile,
          currentlyLiked,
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
    [currentProfile, likedCommandIds, isDemoMode, demoProfiles, showToast, t]
  );

  const markNotificationAsRead = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        setDemoNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
        return;
      }
      await markNotificationRead(id);
      setLiveNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    },
    [isDemoMode]
  );

  const markAllNotificationsAsRead = useCallback(async () => {
    if (isDemoMode) {
      setDemoNotifications((prev) =>
        prev.map((n) => (n.recipientUid === demoPersonaUid ? { ...n, read: true } : n))
      );
      return;
    }
    const unread = liveNotifications.filter((n) => !n.read);
    await Promise.all(unread.map((n) => markNotificationRead(n.id)));
    setLiveNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [isDemoMode, demoPersonaUid, liveNotifications]);

  const value: ChandoContextValue = {
    firebaseReady: isFirebaseConfigured,
    authReady,
    isDemoMode,
    firebaseUser,
    needsUsernameSetup,
    needsEmailVerification,
    currentProfile,
    profiles,
    commands,
    notifications,
    likedCommandIds,
    unreadNotificationsCount,
    authModalOpen,
    toast,
    openAuthModal: () => setAuthModalOpen(true),
    closeAuthModal: () => setAuthModalOpen(false),
    showToast,
    enterDemoMode,
    switchDemoPersona,
    exitDemoMode,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    signOut,
    claimUsername,
    loadProfileByUsername,
    saveProfileEdits,
    pinProofToHallOfFame,
    unpinProofFromHallOfFame,
    postCommand,
    acceptCommand,
    declineCommand,
    trashCommandSilently,
    uploadCommandProof,
    toggleLikeCommand,
    markNotificationAsRead,
    markAllNotificationsAsRead,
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
