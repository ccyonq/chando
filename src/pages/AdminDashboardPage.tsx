import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { useLanguage } from '../i18n/LanguageContext';
import { fetchProfileByUsername } from '../firebase/service';
import { ChandoProfile, ProofReviewItem } from '../types/chando';
import {
  calculateLevelProgress,
  formatRelativeTime,
  getTotalProfileExp,
  normalizeUsername,
} from '../utils/gamification';
import { Avatar } from '../components/Avatar';
import { OfficialBadge, RankBadge } from '../components/RankBadge';

type AdminTab = 'proofs' | 'users' | 'featured';

interface BanModalTarget {
  profile: ChandoProfile;
  reviewToDeny?: ProofReviewItem;
}

function matchesUserQuery(profile: ChandoProfile, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase().replace(/^@+/, '');
  if (!q) return true;
  return (
    profile.username.toLowerCase().includes(q) ||
    profile.displayName.toLowerCase().includes(q)
  );
}

export function AdminDashboardPage() {
  const {
    isAdmin,
    currentProfile,
    profiles,
    pendingProofReviews,
    refreshAdminData,
    approvePendingProof,
    denyPendingProof,
    banOrUnbanProfile,
    setUserLevelAdmin,
    toggleFeaturedDoerAdmin,
    moveFeaturedDoerAdmin,
    showToast,
  } = useChando();

  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<AdminTab>('proofs');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [denyNotes, setDenyNotes] = useState<Record<string, string>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [lookupResult, setLookupResult] = useState<ChandoProfile | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [levelDrafts, setLevelDrafts] = useState<Record<string, string>>({});

  const [banModalTarget, setBanModalTarget] = useState<BanModalTarget | null>(null);
  const [banReasonDraft, setBanReasonDraft] = useState('');

  const [featuredSearch, setFeaturedSearch] = useState('');
  const [featuredLookupResult, setFeaturedLookupResult] = useState<ChandoProfile | null>(null);
  const [featuredLookupBusy, setFeaturedLookupBusy] = useState(false);

  const combinedUsers = useMemo(() => {
    const map = new Map<string, ChandoProfile>();
    for (const p of profiles) map.set(p.uid, p);
    if (lookupResult) map.set(lookupResult.uid, lookupResult);
    const list = Array.from(map.values()).sort(
      (a, b) => getTotalProfileExp(b) - getTotalProfileExp(a)
    );
    return list.filter((p) => matchesUserQuery(p, userSearch));
  }, [profiles, lookupResult, userSearch]);

  const featuredList = useMemo(() => {
    return profiles
      .filter((p) => p.featured && !p.banned)
      .sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));
  }, [profiles]);

  const availableToFeature = useMemo(() => {
    const map = new Map<string, ChandoProfile>();
    for (const p of profiles) map.set(p.uid, p);
    if (featuredLookupResult) map.set(featuredLookupResult.uid, featuredLookupResult);
    const list = Array.from(map.values())
      .filter((p) => !p.featured && !p.banned)
      .sort((a, b) => getTotalProfileExp(b) - getTotalProfileExp(a));
    return list.filter((p) => matchesUserQuery(p, featuredSearch));
  }, [profiles, featuredLookupResult, featuredSearch]);

  if (!isAdmin) {
    return (
      <div className="px-6 py-20 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl border border-[#2F3336] bg-[#0D0F12] flex items-center justify-center mx-auto text-[#71767B]">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-display font-bold text-[#E7E9EA]">
          {t.adminAccessRestricted}
        </h1>
        <p className="text-sm text-[#71767B] max-w-xs mx-auto">
          {t.adminAccessRestrictedDesc}
        </p>
        <Link
          to="/"
          className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm inline-flex items-center"
        >
          {t.backToDiscover}
        </Link>
      </div>
    );
  }

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshAdminData();
    } finally {
      setRefreshing(false);
    }
  };

  const handleApprove = async (review: ProofReviewItem) => {
    setBusyId(review.commandId);
    try {
      await approvePendingProof(review);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Approval failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeny = async (review: ProofReviewItem) => {
    setBusyId(review.commandId);
    try {
      await denyPendingProof(review, denyNotes[review.commandId] ?? '');
      setDenyNotes((prev) => {
        const next = { ...prev };
        delete next[review.commandId];
        return next;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Denial failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openBanModalFromReview = (review: ProofReviewItem) => {
    const existingProfile = profiles.find((p) => p.uid === review.ownerUid) ?? {
      uid: review.ownerUid,
      username: review.ownerUsername,
      displayName: review.ownerDisplayName,
      bio: '',
      avatarUrl: '',
      hallOfFame: [],
      boundaryTags: [],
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
    setBanReasonDraft(denyNotes[review.commandId]?.trim() || '');
    setBanModalTarget({ profile: existingProfile, reviewToDeny: review });
  };

  const openBanModalFromUser = (user: ChandoProfile) => {
    setBanReasonDraft('');
    setBanModalTarget({ profile: user });
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banModalTarget) return;
    const { profile, reviewToDeny } = banModalTarget;
    const reason = banReasonDraft.trim() || t.adminBanReasonDefault;

    setBusyId(`user_${profile.uid}`);
    try {
      await banOrUnbanProfile(profile, true, reason);
      if (reviewToDeny) {
        await denyPendingProof(reviewToDeny, reason);
        setDenyNotes((prev) => {
          const next = { ...prev };
          delete next[reviewToDeny.commandId];
          return next;
        });
      }
      if (lookupResult?.uid === profile.uid) {
        setLookupResult({
          ...lookupResult,
          banned: true,
          banReason: reason,
        });
      }
      setBanModalTarget(null);
      setBanReasonDraft('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not ban account.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnbanUser = async (target: ChandoProfile) => {
    setBusyId(`user_${target.uid}`);
    try {
      await banOrUnbanProfile(target, false, '');
      if (lookupResult?.uid === target.uid) {
        setLookupResult({
          ...lookupResult,
          banned: false,
          banReason: '',
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not unban account.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleExactLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeUsername(userSearch);
    if (!cleaned) return;
    setLookupBusy(true);
    try {
      const found = await fetchProfileByUsername(cleaned);
      if (found) {
        setLookupResult(found);
      } else {
        const hasLocalMatch = profiles.some((p) => matchesUserQuery(p, userSearch));
        if (!hasLocalMatch) {
          showToast(`@${cleaned} ${t.notFoundSuffix}`, 'error');
        }
      }
    } finally {
      setLookupBusy(false);
    }
  };

  const handleFeaturedLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeUsername(featuredSearch);
    if (!cleaned) return;
    setFeaturedLookupBusy(true);
    try {
      const found = await fetchProfileByUsername(cleaned);
      if (found) {
        setFeaturedLookupResult(found);
      } else {
        const hasLocalMatch = profiles.some(
          (p) => !p.featured && !p.banned && matchesUserQuery(p, featuredSearch)
        );
        if (!hasLocalMatch) {
          showToast(`@${cleaned} ${t.notFoundSuffix}`, 'error');
        }
      }
    } finally {
      setFeaturedLookupBusy(false);
    }
  };

  const handleSetLevel = async (target: ChandoProfile) => {
    const currentLevel = calculateLevelProgress(getTotalProfileExp(target)).level;
    const rawDraft = levelDrafts[target.uid] ?? String(currentLevel);
    const parsed = Number.parseInt(rawDraft, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 999) {
      showToast('Enter a valid level between 1 and 999.', 'error');
      return;
    }

    setBusyId(`lvl_${target.uid}`);
    try {
      await setUserLevelAdmin(target, parsed);
      setLevelDrafts((prev) => {
        const next = { ...prev };
        delete next[target.uid];
        return next;
      });
      if (lookupResult?.uid === target.uid) {
        const refreshed = await fetchProfileByUsername(target.username);
        if (refreshed) setLookupResult(refreshed);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update level.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFeatured = async (target: ChandoProfile, nextFeatured: boolean) => {
    setBusyId(`feat_${target.uid}`);
    try {
      await toggleFeaturedDoerAdmin(target, nextFeatured);
      if (lookupResult?.uid === target.uid) {
        setLookupResult({ ...lookupResult, featured: nextFeatured });
      }
      if (featuredLookupResult?.uid === target.uid) {
        setFeaturedLookupResult({ ...featuredLookupResult, featured: nextFeatured });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update Featured Doers.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveFeatured = async (targetUid: string, direction: 'up' | 'down') => {
    setBusyId(`move_${targetUid}`);
    try {
      await moveFeaturedDoerAdmin(targetUid, direction);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reorder Featured Doers.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      {/* Header */}
      <header className="sticky top-[52px] lg:top-0 z-20 bg-black/95 backdrop-blur-md border-b border-[#2F3336] px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#D4FF2A] shrink-0" />
            <h1 className="text-lg font-display font-bold text-[#E7E9EA] truncate">
              {t.adminDashboardTitle}
            </h1>
          </div>
          <p className="text-xs text-[#71767B] mt-0.5 truncate">
            {t.adminDashboardSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="min-h-[38px] px-3 py-1.5 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C] inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{t.adminRefreshQueue}</span>
        </button>
      </header>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Moderation tabs"
        className="flex overflow-x-auto no-scrollbar border-b border-[#2F3336] bg-black"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'proofs'}
          onClick={() => setActiveTab('proofs')}
          className={`relative flex-1 min-w-fit min-h-[48px] px-3 flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap ${
            activeTab === 'proofs'
              ? 'font-bold text-[#E7E9EA]'
              : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
          }`}
        >
          <span>{t.adminTabProofs}</span>
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D4FF2A] text-black font-mono text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
            {pendingProofReviews.length}
          </span>
          {activeTab === 'proofs' && (
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-[3px] rounded-full bg-[#D4FF2A]" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
          className={`relative flex-1 min-w-fit min-h-[48px] px-3 flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap ${
            activeTab === 'users'
              ? 'font-bold text-[#E7E9EA]'
              : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
          }`}
        >
          <span>{t.adminTabUsers}</span>
          <span className="text-xs font-mono tabular-nums text-[#71767B]">
            {combinedUsers.length}
          </span>
          {activeTab === 'users' && (
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-[3px] rounded-full bg-[#D4FF2A]" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'featured'}
          onClick={() => setActiveTab('featured')}
          className={`relative flex-1 min-w-fit min-h-[48px] px-3 flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap ${
            activeTab === 'featured'
              ? 'font-bold text-[#E7E9EA]'
              : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
          }`}
        >
          <span>{t.adminTabFeatured}</span>
          <span className="text-xs font-mono tabular-nums text-[#71767B]">
            {featuredList.length}
          </span>
          {activeTab === 'featured' && (
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-[3px] rounded-full bg-[#D4FF2A]" />
          )}
        </button>
      </div>

      {/* Tab 1: Pending Proof Moderation Queue */}
      {activeTab === 'proofs' && (
        <div>
          {pendingProofReviews.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-[#00BA7C] mx-auto" />
              <p className="text-sm text-[#71767B]">{t.adminNoPendingProofs}</p>
            </div>
          ) : (
            pendingProofReviews.map((review) => {
              const isBusy =
                busyId === review.commandId || busyId === `user_${review.ownerUid}`;
              return (
                <article
                  key={review.commandId}
                  className="px-4 py-4 border-b border-[#2F3336] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-sm flex-wrap">
                        <Link
                          to={`/${review.ownerUsername}`}
                          className="font-bold text-[#E7E9EA] hover:underline"
                        >
                          {review.ownerDisplayName}
                        </Link>
                        <span className="text-xs font-mono text-[#71767B]">
                          @{review.ownerUsername}
                        </span>
                        <span className="text-xs text-[#71767B]">·</span>
                        <span className="text-xs font-mono text-[#71767B] tabular-nums">
                          {formatRelativeTime(review.submittedAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#71767B]">
                        {t.commandedPrefix}{' '}
                        <Link
                          to={`/${review.commanderUsername}`}
                          className="text-[#E7E9EA] hover:text-[#D4FF2A] font-mono"
                        >
                          @{review.commanderUsername}
                        </Link>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openBanModalFromReview(review)}
                      className="min-h-[34px] px-3 py-1 rounded-full border border-[#F4212E]/50 text-[#F4212E] hover:bg-[#F4212E]/10 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50"
                    >
                      <Ban className="w-3 h-3" />
                      {t.adminBanBtn}
                    </button>
                  </div>

                  <p className="text-sm text-[#E7E9EA] leading-relaxed bg-[#0D0F12] border border-[#2F3336] rounded-xl px-3.5 py-2.5">
                    {review.commandText}
                  </p>

                  <button
                    type="button"
                    onClick={() => setPreviewUrl(review.proofImageUrl)}
                    className="w-full block rounded-2xl overflow-hidden border border-[#2F3336] bg-[#0D0F12] cursor-zoom-in"
                  >
                    <img
                      src={review.proofImageUrl}
                      alt={`Pending proof by @${review.ownerUsername}`}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[420px] object-cover block"
                    />
                  </button>

                  <input
                    type="text"
                    maxLength={140}
                    value={denyNotes[review.commandId] ?? ''}
                    onChange={(e) =>
                      setDenyNotes((prev) => ({
                        ...prev,
                        [review.commandId]: e.target.value,
                      }))
                    }
                    placeholder={t.adminDenyReasonPlaceholder}
                    className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApprove(review)}
                      className="flex-1 min-w-[160px] min-h-[44px] px-4 py-2 rounded-full bg-[#00BA7C] text-black font-bold text-xs inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      {busyId === review.commandId ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      {t.adminApprovePublish}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeny(review)}
                      className="flex-1 min-w-[160px] min-h-[44px] px-4 py-2 rounded-full border border-[#F4212E]/70 text-[#F4212E] hover:bg-[#F4212E]/10 font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                    >
                      <X className="w-4 h-4" />
                      {t.adminDenyGuideline}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: Users, Levels & Bans */}
      {activeTab === 'users' && (
        <div>
          <div className="p-4 border-b border-[#2F3336] bg-[#0D0F12]/40">
            <form onSubmit={handleExactLookup} className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#71767B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder={t.adminSearchUsersPlaceholder}
                  className="w-full rounded-full bg-black border border-[#2F3336] pl-10 pr-9 py-2.5 text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
                />
                {userSearch && (
                  <button
                    type="button"
                    onClick={() => setUserSearch('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71767B] hover:text-[#E7E9EA]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={lookupBusy || !userSearch.trim()}
                className="min-h-[40px] px-4 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C] disabled:opacity-40 shrink-0"
              >
                {lookupBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lookup'}
              </button>
            </form>
          </div>

          {combinedUsers.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-[#71767B]">
              No matching accounts found.
            </div>
          ) : (
            combinedUsers.map((user) => {
              const totalExp = getTotalProfileExp(user);
              const currentLevel = calculateLevelProgress(totalExp).level;
              const levelDraft = levelDrafts[user.uid] ?? String(currentLevel);
              const levelBusy = busyId === `lvl_${user.uid}`;
              const featBusy = busyId === `feat_${user.uid}`;
              const banBusy = busyId === `user_${user.uid}`;
              const canBan = user.username !== 'chando' && user.uid !== currentProfile?.uid;

              return (
                <div
                  key={user.uid}
                  className="px-4 py-3.5 border-b border-[#2F3336] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/${user.username}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={user.avatarUrl} name={user.displayName} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-[#E7E9EA] truncate">
                            {user.displayName}
                          </span>
                          <OfficialBadge username={user.username} size="sm" />
                          <RankBadge exp={totalExp} />
                          {user.featured && (
                            <span className="px-2 py-0.5 rounded bg-[#D4FF2A]/15 border border-[#D4FF2A]/40 text-[#D4FF2A] text-[10px] font-bold">
                              {t.adminFeaturedBadge}
                            </span>
                          )}
                          {user.banned && (
                            <span className="px-2 py-0.5 rounded bg-[#F4212E]/15 border border-[#F4212E]/40 text-[#F4212E] text-[10px] font-bold">
                              {t.adminBannedBadge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#71767B] font-mono tabular-nums truncate">
                          @{user.username} · {totalExp} EXP · {user.completedCount} {t.doneLabel}
                        </p>
                        {user.banned && user.banReason && (
                          <p className="text-[11px] text-[#F4212E]/90 mt-0.5 line-clamp-1">
                            {t.adminBanReasonPrefix} {user.banReason}
                          </p>
                        )}
                      </div>
                    </Link>
                  </div>

                  {/* Admin Controls Row: Set Level + Feature + Ban */}
                  <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-[52px]">
                    <div className="inline-flex items-center rounded-full border border-[#2F3336] bg-[#0D0F12] overflow-hidden">
                      <label
                        htmlFor={`lvl-input-${user.uid}`}
                        className="pl-3 pr-1.5 text-[11px] font-mono text-[#71767B]"
                      >
                        Lv.
                      </label>
                      <input
                        id={`lvl-input-${user.uid}`}
                        type="number"
                        min={1}
                        max={999}
                        value={levelDraft}
                        onChange={(e) =>
                          setLevelDrafts((prev) => ({
                            ...prev,
                            [user.uid]: e.target.value,
                          }))
                        }
                        className="w-14 bg-transparent py-1.5 text-xs font-mono text-[#E7E9EA] focus:outline-none tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={levelBusy}
                        onClick={() => handleSetLevel(user)}
                        className="min-h-[34px] px-3 bg-[#16181C] border-l border-[#2F3336] text-xs font-semibold text-[#D4FF2A] hover:bg-[#1E2228] inline-flex items-center gap-1 disabled:opacity-50 transition-colors"
                      >
                        {levelBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {t.adminSetLevelBtn}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={featBusy}
                      onClick={() => handleToggleFeatured(user, !user.featured)}
                      className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                        user.featured
                          ? 'bg-[#D4FF2A] text-black font-bold hover:opacity-90'
                          : 'border border-[#2F3336] text-[#E7E9EA] hover:border-[#D4FF2A] hover:text-[#D4FF2A]'
                      }`}
                    >
                      {featBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Star className={`w-3.5 h-3.5 ${user.featured ? 'fill-black' : ''}`} />
                      )}
                      {user.featured ? t.adminFeaturedBadge : t.adminFeatureBtn}
                    </button>

                    {canBan && (
                      <button
                        type="button"
                        disabled={banBusy}
                        onClick={() =>
                          user.banned ? handleUnbanUser(user) : openBanModalFromUser(user)
                        }
                        className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                          user.banned
                            ? 'border border-[#2F3336] bg-[#0D0F12] text-[#E7E9EA] hover:border-[#00BA7C] hover:text-[#00BA7C]'
                            : 'border border-[#F4212E]/60 text-[#F4212E] hover:bg-[#F4212E]/10'
                        }`}
                      >
                        {banBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : user.banned ? (
                          <UserCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Ban className="w-3.5 h-3.5" />
                        )}
                        {user.banned ? t.adminUnbanBtn : t.adminBanBtn}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 3: Curated Featured Doers */}
      {activeTab === 'featured' && (
        <div>
          <div className="p-4 border-b border-[#2F3336] bg-[#0D0F12]/40 space-y-1.5">
            <h2 className="text-sm font-display font-bold text-[#E7E9EA] flex items-center gap-2">
              <Star className="w-4 h-4 text-[#D4FF2A]" />
              <span>{t.adminFeaturedTitle}</span>
            </h2>
            <p className="text-xs text-[#71767B] leading-relaxed">{t.adminFeaturedHint}</p>
          </div>

          {featuredList.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#71767B] border-b border-[#2F3336]">
              {t.adminFeaturedEmpty}
            </div>
          ) : (
            <div className="border-b border-[#2F3336]">
              {featuredList.map((user, index) => {
                const isMoving = busyId === `move_${user.uid}` || busyId === `feat_${user.uid}`;
                return (
                  <div
                    key={user.uid}
                    className="px-4 py-3.5 border-b border-[#2F3336] last:border-b-0 flex items-center justify-between gap-3 bg-[#0D0F12]/30"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-center font-mono text-xs font-bold text-[#D4FF2A] tabular-nums shrink-0">
                        #{index + 1}
                      </span>
                      <Avatar src={user.avatarUrl} name={user.displayName} size="md" />
                      <div className="min-w-0">
                        <Link
                          to={`/${user.username}`}
                          className="text-sm font-bold text-[#E7E9EA] hover:underline flex items-center gap-1 truncate"
                        >
                          <span className="truncate">{user.displayName}</span>
                          <OfficialBadge username={user.username} size="sm" />
                        </Link>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-[#71767B] font-mono">
                            @{user.username}
                          </span>
                          <RankBadge exp={getTotalProfileExp(user)} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isMoving || index === 0}
                        onClick={() => handleMoveFeatured(user.uid, 'up')}
                        aria-label={`Move @${user.username} up`}
                        className="w-9 h-9 rounded-full border border-[#2F3336] text-[#E7E9EA] hover:border-[#D4FF2A] hover:text-[#D4FF2A] disabled:opacity-30 inline-flex items-center justify-center transition-colors"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isMoving || index === featuredList.length - 1}
                        onClick={() => handleMoveFeatured(user.uid, 'down')}
                        aria-label={`Move @${user.username} down`}
                        className="w-9 h-9 rounded-full border border-[#2F3336] text-[#E7E9EA] hover:border-[#D4FF2A] hover:text-[#D4FF2A] disabled:opacity-30 inline-flex items-center justify-center transition-colors"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isMoving}
                        onClick={() => handleToggleFeatured(user, false)}
                        className="min-h-[36px] px-3 rounded-full border border-[#F4212E]/60 text-[#F4212E] hover:bg-[#F4212E]/10 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t.adminRemoveFeaturedBtn}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Creator to Featured Doers */}
          <div className="p-4 border-b border-[#2F3336] space-y-3 bg-[#0D0F12]/40">
            <h3 className="text-xs font-semibold text-[#71767B] uppercase tracking-wider">
              {t.adminFeaturedAddSection}
            </h3>
            <form onSubmit={handleFeaturedLookup} className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#71767B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={featuredSearch}
                  onChange={(e) => setFeaturedSearch(e.target.value)}
                  placeholder={t.adminSearchUsersPlaceholder}
                  className="w-full rounded-full bg-black border border-[#2F3336] pl-10 pr-9 py-2.5 text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
                />
                {featuredSearch && (
                  <button
                    type="button"
                    onClick={() => setFeaturedSearch('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71767B] hover:text-[#E7E9EA]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={featuredLookupBusy || !featuredSearch.trim()}
                className="min-h-[40px] px-4 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C] disabled:opacity-40 shrink-0"
              >
                {featuredLookupBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lookup'}
              </button>
            </form>
          </div>

          {availableToFeature.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#71767B]">
              No matching creators available to add.
            </div>
          ) : (
            availableToFeature.map((user) => {
              const featBusy = busyId === `feat_${user.uid}`;
              return (
                <div
                  key={user.uid}
                  className="px-4 py-3.5 border-b border-[#2F3336] flex items-center justify-between gap-3"
                >
                  <Link to={`/${user.username}`} className="flex items-center gap-3 min-w-0">
                    <Avatar src={user.avatarUrl} name={user.displayName} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-[#E7E9EA] truncate">
                          {user.displayName}
                        </span>
                        <OfficialBadge username={user.username} size="sm" />
                        <RankBadge exp={getTotalProfileExp(user)} />
                      </div>
                      <p className="text-xs text-[#71767B] font-mono truncate">
                        @{user.username} · {user.completedCount} {t.doneLabel}
                      </p>
                    </div>
                  </Link>

                  <button
                    type="button"
                    disabled={featBusy}
                    onClick={() => handleToggleFeatured(user, true)}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#D4FF2A] text-black font-bold text-xs inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 shrink-0 transition-opacity"
                  >
                    {featBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    {t.adminFeatureBtn}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Ban Confirmation Modal */}
      {banModalTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => busyId !== `user_${banModalTarget.profile.uid}` && setBanModalTarget(null)}
        >
          <form
            onSubmit={handleConfirmBan}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#2F3336] bg-[#0D0F12] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[#F4212E]">
                <Ban className="w-5 h-5" />
                <h2 className="text-base font-display font-bold text-[#E7E9EA]">
                  {t.adminBanModalTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBanModalTarget(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-full border border-[#2F3336] text-[#71767B] hover:text-[#E7E9EA] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-xl border border-[#2F3336] bg-black">
              <Avatar
                src={banModalTarget.profile.avatarUrl}
                name={banModalTarget.profile.displayName}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#E7E9EA] truncate">
                  {banModalTarget.profile.displayName}
                </p>
                <p className="text-xs text-[#71767B] font-mono truncate">
                  @{banModalTarget.profile.username}
                </p>
              </div>
            </div>

            {banModalTarget.reviewToDeny && (
              <p className="text-xs text-[#F4212E] bg-[#F4212E]/10 border border-[#F4212E]/30 rounded-xl px-3 py-2">
                {t.adminBanProofNote}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="modal-ban-reason" className="block text-xs text-[#71767B]">
                {t.adminBanModalHint}
              </label>
              <input
                id="modal-ban-reason"
                type="text"
                maxLength={160}
                autoFocus
                value={banReasonDraft}
                onChange={(e) => setBanReasonDraft(e.target.value)}
                placeholder={t.adminBanReasonDefault}
                className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#F4212E] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyId === `user_${banModalTarget.profile.uid}`}
                onClick={() => setBanModalTarget(null)}
                className="min-h-[40px] px-4 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={busyId === `user_${banModalTarget.profile.uid}`}
                className="min-h-[40px] px-5 rounded-full bg-[#F4212E] text-white font-bold text-xs inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
              >
                {busyId === `user_${banModalTarget.profile.uid}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Ban className="w-3.5 h-3.5" />
                )}
                {t.adminBanConfirmBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Image Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewUrl(null)}
            aria-label="Close preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-[#16181C] border border-[#2F3336] text-[#E7E9EA] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewUrl}
            alt="Full size proof preview"
            className="max-w-full max-h-[85vh] rounded-2xl border border-[#2F3336] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
