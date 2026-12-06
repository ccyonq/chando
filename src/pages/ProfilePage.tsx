import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Edit3,
  Link2,
  Loader2,
  Lock,
  MoreHorizontal,
  Send,
  Shield,
  ShieldAlert,
  ShieldBan,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { useLanguage } from '../i18n/LanguageContext';
import { BoundaryTag, ChandoCommand, ChandoProfile } from '../types/chando';
import {
  calculateAcceptanceRate,
  calculateLevelProgress,
  getTotalProfileExp,
  isTopCommander,
  normalizeUsername,
} from '../utils/gamification';
import { Avatar } from '../components/Avatar';
import { OfficialBadge, RankBadge, TopCommanderBadge } from '../components/RankBadge';
import { HallOfFameGrid } from '../components/HallOfFameGrid';
import { CommandCard } from '../components/CommandCard';
import { ShareCardModal } from '../components/ShareCardModal';
import { EditProfileModal } from '../components/EditProfileModal';

type FeedTab = 'completed' | 'in_progress' | 'pending' | 'commanded';

const VALID_FEED_TABS = new Set<FeedTab>(['completed', 'in_progress', 'pending', 'commanded']);

function parseFeedTab(raw: string | null): FeedTab | null {
  if (raw && VALID_FEED_TABS.has(raw as FeedTab)) {
    return raw as FeedTab;
  }
  return null;
}

export function ProfilePage() {
  const { username: rawParam } = useParams<{ username: string }>();
  const normalizedTarget = normalizeUsername(rawParam ?? '');
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = parseFeedTab(searchParams.get('tab'));
  const cmdParam = searchParams.get('cmd');

  const {
    profiles,
    commands,
    currentProfile,
    likedCommandIds,
    followingIds,
    blockedIds,
    ownerProofReviews,
    openAuthModal,
    loadProfileByUsername,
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
    toggleLikeCommand,
    showToast,
  } = useChando();

  const { t } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [fetchedProfile, setFetchedProfile] = useState<ChandoProfile | null>(null);
  const [blockedByTarget, setBlockedByTarget] = useState(false);
  const [activeTab, setActiveTab] = useState<FeedTab>(() => tabParam ?? 'completed');
  const [highlightedCommandId, setHighlightedCommandId] = useState<string | null>(null);
  const userPickedTabRef = useRef(Boolean(tabParam));
  const handledCmdScrollRef = useRef<string | null>(null);
  const draftStorageKey = `chando_draft_cmd_${normalizedTarget}`;
  const [commandInput, setCommandInput] = useState(() => {
    try {
      return window.sessionStorage.getItem(`chando_draft_cmd_${normalizedTarget}`) ?? '';
    } catch {
      return '';
    }
  });
  const [submittingCommand, setSubmittingCommand] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);
  const blockMenuRef = useRef<HTMLDivElement>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [shareCommand, setShareCommand] = useState<ChandoCommand | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (blockMenuRef.current && !blockMenuRef.current.contains(event.target as Node)) {
        setBlockMenuOpen(false);
      }
    };
    if (blockMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [blockMenuOpen]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setBlockedByTarget(false);
    setBlockMenuOpen(false);
    setHighlightedCommandId(null);
    handledCmdScrollRef.current = null;
    const initialTab = parseFeedTab(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab'));
    if (initialTab) {
      setActiveTab(initialTab);
      userPickedTabRef.current = true;
    } else {
      setActiveTab('completed');
      userPickedTabRef.current = false;
    }
    try {
      setCommandInput(window.sessionStorage.getItem(draftStorageKey) ?? '');
    } catch {
      setCommandInput('');
    }

    loadProfileByUsername(normalizedTarget)
      .then(({ profile, isBlockedByTarget }) => {
        if (!cancelled) {
          setFetchedProfile(profile);
          setBlockedByTarget(isBlockedByTarget);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedProfile(null);
          setBlockedByTarget(false);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedTarget, loadProfileByUsername, draftStorageKey]);

  const profile = useMemo(() => {
    const liveMatch = profiles.find((p) => p.username === normalizedTarget);
    return liveMatch ?? fetchedProfile;
  }, [profiles, normalizedTarget, fetchedProfile]);

  const profileCommands = useMemo(() => {
    if (!profile) return [];
    return commands
      .filter((c) => c.ownerUid === profile.uid)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [commands, profile]);

  const commandedByUser = useMemo(() => {
    if (!profile) return [];
    return commands
      .filter((c) => c.commanderUid === profile.uid)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [commands, profile]);

  const completedCommands = useMemo(
    () => profileCommands.filter((c) => c.status === 'completed'),
    [profileCommands]
  );
  const inProgressCommands = useMemo(
    () => profileCommands.filter((c) => c.status === 'in_progress'),
    [profileCommands]
  );
  const pendingCommands = useMemo(
    () => profileCommands.filter((c) => c.status === 'pending'),
    [profileCommands]
  );
  const declinedCommands = useMemo(
    () => profileCommands.filter((c) => c.status === 'declined'),
    [profileCommands]
  );

  const isOwner = Boolean(currentProfile && profile && currentProfile.uid === profile.uid);
  const isFollowing = Boolean(profile && followingIds.has(profile.uid));
  const isBlockedByMe = Boolean(profile && !isOwner && blockedIds.has(profile.uid));

  const activeCommandFromMe = useMemo(() => {
    if (!currentProfile) return null;
    const nowMs = Date.now();
    return (
      profileCommands.find(
        (c) =>
          c.commanderUid === currentProfile.uid &&
          (c.status === 'pending' ||
            (c.status === 'in_progress' && (!c.deadlineAt || c.deadlineAt > nowMs)))
      ) ?? null
    );
  }, [profileCommands, currentProfile]);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
      userPickedTabRef.current = true;
    }
  }, [tabParam]);

  useEffect(() => {
    if (!loading && isOwner && !userPickedTabRef.current && !cmdParam && completedCommands.length === 0) {
      if (pendingCommands.length > 0) {
        setActiveTab('pending');
      } else if (inProgressCommands.length > 0) {
        setActiveTab('in_progress');
      }
    }
  }, [loading, isOwner, cmdParam, completedCommands.length, pendingCommands.length, inProgressCommands.length]);

  useEffect(() => {
    if (!cmdParam || loading) return;
    const arrivalKey = `${normalizedTarget}:${cmdParam}:${tabParam ?? ''}`;
    if (handledCmdScrollRef.current === arrivalKey) return;

    let resolvedTab: FeedTab | null = null;
    if (tabParam === 'commanded' && commandedByUser.some((c) => c.id === cmdParam)) {
      resolvedTab = 'commanded';
    } else {
      const matched = profileCommands.find((c) => c.id === cmdParam);
      if (matched) {
        resolvedTab =
          matched.status === 'completed'
            ? 'completed'
            : matched.status === 'in_progress'
            ? 'in_progress'
            : 'pending';
      } else if (commandedByUser.some((c) => c.id === cmdParam)) {
        resolvedTab = 'commanded';
      }
    }

    if (!resolvedTab) return;

    handledCmdScrollRef.current = arrivalKey;
    userPickedTabRef.current = true;
    setActiveTab(resolvedTab);
    setHighlightedCommandId(cmdParam);

    const scrollTimer = window.setTimeout(() => {
      const targetEl = document.getElementById(`cmd-${cmdParam}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 90);

    const clearTimer = window.setTimeout(() => {
      setHighlightedCommandId((prev) => (prev === cmdParam ? null : prev));
    }, 3200);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [normalizedTarget, cmdParam, tabParam, loading, profileCommands, commandedByUser]);

  const getTagLabel = (tag: BoundaryTag) => {
    if (tag === 'noface') return t.tag_noface;
    if (tag === 'nonudity') return t.tag_nonudity;
    return t.tag_noviolence;
  };

  const handleFollowToggle = async () => {
    if (!profile || followBusy) return;
    setFollowBusy(true);
    try {
      await toggleFollowProfile(profile);
    } finally {
      setFollowBusy(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!profile || blockBusy || isOwner) return;
    setBlockBusy(true);
    setBlockMenuOpen(false);
    try {
      await toggleBlockProfile(profile);
    } finally {
      setBlockBusy(false);
    }
  };

  const handleCopyProfileLink = async () => {
    if (!profile) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#/${profile.username}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast(`#/${profile.username}`, 'success');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast(shareUrl);
    }
  };

  const handleCommandInputChange = (val: string) => {
    setCommandInput(val);
    try {
      if (val) {
        window.sessionStorage.setItem(draftStorageKey, val);
      } else {
        window.sessionStorage.removeItem(draftStorageKey);
      }
    } catch {
      // Ignore storage access errors
    }
  };

  const handleSubmitCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !commandInput.trim()) return;

    if (!currentProfile) {
      openAuthModal('signup');
      showToast(t.signInToSendSaved);
      return;
    }

    setSubmittingCommand(true);
    try {
      await postCommand(profile, commandInput);
      setCommandInput('');
      try {
        window.sessionStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore storage access errors
      }
      userPickedTabRef.current = true;
      setActiveTab('pending');
    } catch (err) {
      if (err instanceof Error) showToast(err.message, 'error');
    } finally {
      setSubmittingCommand(false);
    }
  };

  const shareTargetProfile = useMemo(() => {
    if (!shareCommand) return profile;
    return profiles.find((p) => p.uid === shareCommand.ownerUid) ?? profile;
  }, [shareCommand, profiles, profile]);

  if (loading && !profile) {
    return (
      <div className="px-6 py-20 flex flex-col items-center justify-center gap-3 text-[#71767B]">
        <Loader2 className="w-6 h-6 animate-spin text-[#D4FF2A]" />
        <p className="text-sm">{t.loadingProfile}{normalizedTarget}…</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold text-[#E7E9EA]">
          @{normalizedTarget || 'unknown'} {t.notFoundSuffix}
        </h1>
        <p className="text-sm text-[#71767B] max-w-xs mx-auto">
          {t.notFoundDesc}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="min-h-[44px] px-4 py-2.5 rounded-full border border-[#2F3336] text-sm font-medium text-[#E7E9EA] hover:bg-[#16181C] inline-flex items-center"
          >
            {t.backToDiscover}
          </Link>
          <button
            type="button"
            onClick={() => openAuthModal('signup')}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm"
          >
            {t.claimTargetPrefix}{normalizedTarget}
          </button>
        </div>
      </div>
    );
  }

  const totalProfileExp = getTotalProfileExp(profile);
  const levelInfo = calculateLevelProgress(totalProfileExp);
  const acceptanceRate = calculateAcceptanceRate(profile.acceptedCount, profile.declinedCount);

  return (
    <div>
      {/* Sticky Profile Sub-Header (X.com style) */}
      <div className="sticky top-[52px] lg:top-0 z-20 bg-black/90 backdrop-blur-md border-b border-[#2F3336] px-4 py-2.5 flex items-center gap-4">
        <Link
          to="/"
          aria-label={t.backToDiscover}
          className="w-10 h-10 -ml-2 rounded-full hover:bg-[#16181C] flex items-center justify-center text-[#E7E9EA] transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-base font-display font-bold text-[#E7E9EA] truncate leading-tight inline-flex items-center gap-1.5 max-w-full">
            <span className="truncate">{profile.displayName}</span>
            <OfficialBadge username={profile.username} size="sm" />
          </h1>
          <p className="text-xs text-[#71767B] font-mono tabular-nums">
            {blockedByTarget
              ? `@${profile.username}`
              : `${profile.completedCount} ${t.completedProofsCount}`}
          </p>
        </div>
      </div>

      {/* 1. Header & Identity */}
      <section className="px-4 pt-5 pb-4 border-b border-[#2F3336] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <Avatar src={profile.avatarUrl} name={profile.displayName} size="xl" />

          <div className="flex items-center gap-2 pt-1 shrink-0">
            {isOwner ? (
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {t.editProfile}
              </button>
            ) : (
              !blockedByTarget &&
              !isBlockedByMe &&
              !profile.banned && (
                <button
                  type="button"
                  disabled={followBusy}
                  onClick={handleFollowToggle}
                  className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 ${
                    isFollowing
                      ? 'border border-[#2F3336] bg-[#0D0F12] text-[#E7E9EA] hover:border-[#F4212E] hover:text-[#F4212E]'
                      : 'bg-[#E7E9EA] text-black hover:opacity-90'
                  }`}
                >
                  {followBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isFollowing ? (
                    <UserCheck className="w-3.5 h-3.5" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  {isFollowing ? t.followingBtn : t.follow}
                </button>
              )
            )}

            {!blockedByTarget && (
              <button
                type="button"
                onClick={handleCopyProfileLink}
                aria-label={t.share}
                className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#D4FF2A] text-black text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                {copiedLink ? t.copied : t.share}
              </button>
            )}

            {currentProfile && !isOwner && (
              <div className="relative" ref={blockMenuRef}>
                <button
                  type="button"
                  aria-label="Account options"
                  aria-expanded={blockMenuOpen}
                  onClick={() => setBlockMenuOpen((prev) => !prev)}
                  className="w-10 h-10 rounded-full border border-[#2F3336] bg-[#0D0F12] text-[#E7E9EA] hover:bg-[#16181C] flex items-center justify-center transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {blockMenuOpen && (
                  <div className="absolute right-0 mt-2 w-52 rounded-xl border border-[#2F3336] bg-[#0D0F12] shadow-xl py-1 z-30">
                    <button
                      type="button"
                      disabled={blockBusy}
                      onClick={handleBlockToggle}
                      className={`w-full px-3.5 py-2.5 text-left text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 ${
                        isBlockedByMe
                          ? 'text-[#E7E9EA] hover:bg-[#16181C]'
                          : 'text-[#F4212E] hover:bg-[#F4212E]/10'
                      }`}
                    >
                      {blockBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <ShieldBan className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {isBlockedByMe
                          ? `${t.unblockUserPrefix}${profile.username}`
                          : `${t.blockUserPrefix}${profile.username}`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-xl font-display font-extrabold text-[#E7E9EA] tracking-tight inline-flex items-center gap-1.5">
              <span>{profile.displayName}</span>
              <OfficialBadge username={profile.username} size="md" />
            </h2>
            <RankBadge exp={totalProfileExp} />
            {isTopCommander(profile.commanderExp) && (
              <TopCommanderBadge commanderExp={profile.commanderExp} />
            )}
          </div>
          <p className="text-sm text-[#71767B] font-mono">@{profile.username}</p>

          {profile.banned && (
            <div className="pt-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#F4212E]/40 bg-[#F4212E]/10 text-xs font-semibold text-[#F4212E]">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                {t.adminBannedBadge}
              </div>
            </div>
          )}

          {!blockedByTarget && profile.bio && (
            <p className="pt-1 text-[15px] leading-relaxed text-[#E7E9EA] break-words">
              {profile.bio}
            </p>
          )}

          {!blockedByTarget && profile.boundaryTags.length > 0 && (
            <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] text-[#71767B] mr-0.5">
                <Shield className="w-3 h-3 text-[#D4FF2A]" />
                {t.boundariesLabel}:
              </span>
              {profile.boundaryTags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded-md border border-[#2F3336] bg-[#0D0F12] text-[11px] font-mono text-[#E7E9EA]"
                >
                  {getTagLabel(tag)}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 2. Stats & Visual EXP Progression Bar */}
        {!blockedByTarget && (
          <div className="pt-2 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#71767B]">
              <span>
                <strong className="text-[#E7E9EA] font-mono tabular-nums">
                  {profile.followingCount}
                </strong>{' '}
                {t.followingStat}
              </span>
              <span>
                <strong className="text-[#E7E9EA] font-mono tabular-nums">
                  {profile.followersCount}
                </strong>{' '}
                {t.followersStat}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[#E7E9EA] font-mono tabular-nums">
                  {profile.completedCount}
                </strong>{' '}
                {t.completedStat}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[#E7E9EA] font-mono tabular-nums">
                  {acceptanceRate !== null ? `${acceptanceRate}%` : '—'}
                </strong>{' '}
                {t.acceptanceRateStat}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-[#E7E9EA] font-semibold">
                  {t.levelPrefix} {levelInfo.level} · {levelInfo.rank.name}
                </span>
                <span className="text-[#71767B]">
                  {levelInfo.currentLevelExp}/{levelInfo.expRequiredForNext} EXP
                  {levelInfo.nextRank
                    ? ` · ${t.nextRankPrefix}${levelInfo.nextRank.minLevel}`
                    : ` · ${t.maxRank}`}
                </span>
              </div>
              <div
                className="h-2 w-full rounded-full bg-[#16181C] overflow-hidden border border-[#2F3336]"
                role="progressbar"
                aria-valuenow={levelInfo.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Level EXP progress"
              >
                <div
                  className="h-full rounded-full bg-[#D4FF2A] transition-all duration-300"
                  style={{ width: `${Math.max(4, levelInfo.progressPercent)}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {blockedByTarget ? (
        <section className="px-6 py-16 text-center space-y-3 border-b border-[#2F3336]">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#0D0F12] border border-[#2F3336] flex items-center justify-center text-[#71767B]">
            <ShieldBan className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-display font-bold text-[#E7E9EA]">
            {t.blockedByTitlePrefix}
            {profile.username}
          </h2>
          <p className="text-sm text-[#71767B] max-w-sm mx-auto leading-relaxed">
            {t.blockedByDesc}
          </p>
        </section>
      ) : isBlockedByMe ? (
        <section className="px-6 py-16 text-center space-y-4 border-b border-[#2F3336]">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#0D0F12] border border-[#2F3336] flex items-center justify-center text-[#71767B]">
            <ShieldBan className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-display font-bold text-[#E7E9EA]">
              {t.youBlockedTitlePrefix}
              {profile.username}
            </h2>
            <p className="text-sm text-[#71767B] max-w-sm mx-auto leading-relaxed">
              {t.youBlockedDesc}
            </p>
          </div>
          <button
            type="button"
            disabled={blockBusy}
            onClick={handleBlockToggle}
            className="min-h-[40px] px-5 py-2 rounded-full border border-[#2F3336] bg-[#0D0F12] text-xs font-bold text-[#E7E9EA] hover:bg-[#16181C] transition-colors disabled:opacity-50"
          >
            {t.unblockUserPrefix}
            {profile.username}
          </button>
        </section>
      ) : (
        <>
          {/* 4. 3-Image Hall of Fame Grid (Pinned Completed Commands Only) */}
          <HallOfFameGrid
            pinnedUrls={profile.hallOfFame}
            completedCommands={completedCommands}
            isOwner={isOwner}
            onUnpinProof={unpinProofFromHallOfFame}
            onEmptySlotClick={() => {
              setActiveTab('completed');
              showToast(t.pinHelpToast);
            }}
          />

          {/* Visitor Command Composer OR Owner Self-Post Prohibition Notice */}
          <section className="px-4 py-4 border-b border-[#2F3336] bg-[#0D0F12]/50">
            {profile.banned ? (
              <div className="flex items-start gap-3 text-xs text-[#F4212E] leading-relaxed">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{t.profileSuspendedNotice}</p>
              </div>
            ) : isOwner ? (
              <div className="flex items-start gap-3 text-xs text-[#71767B] leading-relaxed">
                <Lock className="w-4 h-4 text-[#D4FF2A] shrink-0 mt-0.5" />
                <p>
                  <strong className="text-[#E7E9EA]">{t.visitorCommandedTitle}</strong>{' '}
                  {t.visitorCommandedBody}
                </p>
              </div>
            ) : currentProfile?.banned ? (
              <div className="flex items-start gap-3 text-xs text-[#F4212E] leading-relaxed">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{t.accountBannedBannerDesc}</p>
              </div>
            ) : activeCommandFromMe ? (
              <div className="flex items-start gap-3 text-xs text-[#71767B] leading-relaxed">
                <Clock className="w-4 h-4 text-[#D4FF2A] shrink-0 mt-0.5" />
                <p>
                  {t.cooldownActivePrefix}
                  <span className="text-[#E7E9EA] font-mono">@{profile.username}</span>
                  {t.cooldownActiveSuffix}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitCommand} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="visitor-command-input"
                    className="text-xs font-semibold text-[#E7E9EA]"
                  >
                    {t.commandTargetPrefix}
                    {profile.username}
                  </label>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      commandInput.length > 180 ? 'text-amber-400' : 'text-[#71767B]'
                    }`}
                  >
                    {commandInput.length}/200
                  </span>
                </div>

                {profile.boundaryTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#71767B]">
                    <span>{t.boundariesLabel}:</span>
                    {profile.boundaryTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded bg-black border border-[#2F3336] font-mono text-[#E7E9EA]"
                      >
                        {getTagLabel(tag)}
                      </span>
                    ))}
                  </div>
                )}

                <textarea
                  id="visitor-command-input"
                  rows={2}
                  maxLength={200}
                  value={commandInput}
                  onChange={(e) => handleCommandInputChange(e.target.value)}
                  placeholder={`${t.commandPlaceholderPrefix}${profile.username}${t.commandPlaceholderSuffix}`}
                  className="w-full rounded-2xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-base sm:text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none resize-none"
                />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-[#71767B]">
                    {currentProfile
                      ? `${t.postingAsPrefix}${currentProfile.username}${t.postingAsSuffix}`
                      : t.signInToPost}
                  </span>
                  <button
                    type="submit"
                    disabled={submittingCommand || !commandInput.trim()}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-[#D4FF2A] text-black font-bold text-xs inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
                  >
                    {submittingCommand ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    {t.sendCommand}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* 5. Command Feed Tabs */}
          <div
            role="tablist"
            aria-label="Command feed tabs"
            className="flex overflow-x-auto no-scrollbar border-b border-[#2F3336] sticky top-[106px] lg:top-[57px] z-10 bg-black/95 backdrop-blur-md"
          >
            {(
              [
                { id: 'completed', label: t.tabCompleted, count: completedCommands.length },
                { id: 'in_progress', label: t.tabInProgress, count: inProgressCommands.length },
                { id: 'pending', label: t.tabPending, count: pendingCommands.length },
                { id: 'commanded', label: t.tabCommanded, count: commandedByUser.length },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    userPickedTabRef.current = true;
                    setActiveTab(tab.id);
                    setHighlightedCommandId(null);
                    if (searchParams.has('tab') || searchParams.has('cmd')) {
                      setSearchParams({}, { replace: true });
                    }
                  }}
                  className={`relative flex-1 min-w-fit min-h-[48px] px-3 flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap ${
                    active
                      ? 'font-bold text-[#E7E9EA]'
                      : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-xs font-mono tabular-nums text-[#71767B]">
                    {tab.count}
                  </span>
                  {active && (
                    <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-12 h-[3px] rounded-full bg-[#D4FF2A]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div>
            {activeTab === 'completed' && (
              <>
                {completedCommands.length === 0 ? (
                  <div className="px-6 py-14 text-center text-sm text-[#71767B]">
                    {t.emptyCompleted}
                  </div>
                ) : (
                  completedCommands.map((cmd) => (
                    <CommandCard
                      key={cmd.id}
                      command={cmd}
                      isOwner={isOwner}
                      isLiked={likedCommandIds.has(cmd.id)}
                      isPinnedInHallOfFame={profile.hallOfFame.includes(cmd.proofImageUrl)}
                      highlighted={highlightedCommandId === cmd.id}
                      onToggleLike={toggleLikeCommand}
                      onPinToHallOfFame={pinProofToHallOfFame}
                      onOpenShareCard={setShareCommand}
                    />
                  ))
                )}
              </>
            )}

            {activeTab === 'in_progress' && (
              <>
                {inProgressCommands.length === 0 ? (
                  <div className="px-6 py-14 text-center text-sm text-[#71767B]">
                    {t.emptyInProgress}
                  </div>
                ) : (
                  inProgressCommands.map((cmd) => (
                    <CommandCard
                      key={cmd.id}
                      command={cmd}
                      isOwner={isOwner}
                      isLiked={false}
                      highlighted={highlightedCommandId === cmd.id}
                      ownerProofReview={isOwner ? ownerProofReviews[cmd.id] : undefined}
                      onUploadProof={uploadCommandProof}
                    />
                  ))
                )}
              </>
            )}

        {activeTab === 'pending' && (
          <>
            {pendingCommands.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-[#71767B]">
                {isOwner
                  ? t.emptyPendingOwner
                  : `${t.emptyPendingVisitorPrefix}${profile.username}${t.emptyPendingVisitorSuffix}`}
              </div>
            ) : (
              pendingCommands.map((cmd) => (
                <CommandCard
                  key={cmd.id}
                  command={cmd}
                  isOwner={isOwner}
                  isLiked={false}
                  highlighted={highlightedCommandId === cmd.id}
                  onAccept={acceptCommand}
                  onDecline={declineCommand}
                  onSilentTrash={trashCommandSilently}
                />
              ))
            )}

            {/* Publicly Declined "Won't Do" Archive */}
            {declinedCommands.length > 0 && (
              <div className="border-t border-[#2F3336]">
                <div className="px-4 py-2.5 bg-[#0D0F12] border-b border-[#2F3336] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#71767B]">
                    {t.declinedHeader}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#71767B]">
                    {declinedCommands.length}
                  </span>
                </div>
                {declinedCommands.map((cmd) => (
                  <CommandCard
                    key={cmd.id}
                    command={cmd}
                    isOwner={isOwner}
                    isLiked={false}
                    highlighted={highlightedCommandId === cmd.id}
                  />
                ))}
              </div>
            )}
          </>
        )}

            {activeTab === 'commanded' && (
              <>
                {commandedByUser.length === 0 ? (
                  <div className="px-6 py-14 text-center text-sm text-[#71767B]">
                    {isOwner
                      ? t.emptyCommandedOwner
                      : `${t.emptyCommandedVisitorPrefix}${profile.username}${t.emptyCommandedVisitorSuffix}`}
                  </div>
                ) : (
                  commandedByUser.map((cmd) => (
                    <CommandCard
                      key={cmd.id}
                      command={cmd}
                      isOwner={false}
                      isLiked={likedCommandIds.has(cmd.id)}
                      showOwnerHeader
                      highlighted={highlightedCommandId === cmd.id}
                      onToggleLike={toggleLikeCommand}
                      onOpenShareCard={setShareCommand}
                    />
                  ))
                )}
              </>
            )}
          </div>
        </>
      )}

      {editModalOpen && isOwner && (
        <EditProfileModal
          profile={profile}
          onClose={() => setEditModalOpen(false)}
          onSave={saveProfileEdits}
        />
      )}

      {shareCommand && shareTargetProfile && (
        <ShareCardModal
          command={shareCommand}
          ownerDisplayName={shareTargetProfile.displayName}
          profileExp={getTotalProfileExp(shareTargetProfile)}
          onClose={() => setShareCommand(null)}
        />
      )}
    </div>
  );
}
