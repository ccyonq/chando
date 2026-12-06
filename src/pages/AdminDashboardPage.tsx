import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Check,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { useLanguage } from '../i18n/LanguageContext';
import { fetchProfileByUsername } from '../firebase/service';
import { ChandoProfile, ProofReviewItem } from '../types/chando';
import { formatRelativeTime, getTotalProfileExp, normalizeUsername } from '../utils/gamification';
import { Avatar } from '../components/Avatar';
import { OfficialBadge, RankBadge } from '../components/RankBadge';

type AdminTab = 'proofs' | 'users';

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
    showToast,
  } = useChando();

  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<AdminTab>('proofs');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [denyNotes, setDenyNotes] = useState<Record<string, string>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [banReasonInput, setBanReasonInput] = useState('');
  const [lookupResult, setLookupResult] = useState<ChandoProfile | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  const combinedUsers = useMemo(() => {
    const map = new Map<string, ChandoProfile>();
    for (const p of profiles) map.set(p.uid, p);
    if (lookupResult) map.set(lookupResult.uid, lookupResult);
    const list = Array.from(map.values()).filter(
      (p) => p.username !== 'chando' && p.uid !== currentProfile?.uid
    );
    const q = userSearch.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return list;
    return list.filter(
      (p) => p.username.includes(q) || p.displayName.toLowerCase().includes(q)
    );
  }, [profiles, lookupResult, currentProfile?.uid, userSearch]);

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

  const handleBanFromReview = async (review: ProofReviewItem) => {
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

    setBusyId(`ban_${review.ownerUid}`);
    try {
      await banOrUnbanProfile(
        existingProfile,
        true,
        denyNotes[review.commandId]?.trim() || t.adminBanReasonDefault
      );
      await denyPendingProof(review, denyNotes[review.commandId] ?? '');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not ban account.', 'error');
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
      setLookupResult(found);
      if (!found) {
        showToast(`@${cleaned} ${t.notFoundSuffix}`, 'error');
      }
    } finally {
      setLookupBusy(false);
    }
  };

  const handleToggleBan = async (target: ChandoProfile) => {
    setBusyId(`user_${target.uid}`);
    try {
      const nextBanned = !target.banned;
      await banOrUnbanProfile(
        target,
        nextBanned,
        nextBanned ? banReasonInput.trim() || t.adminBanReasonDefault : ''
      );
      if (lookupResult?.uid === target.uid) {
        setLookupResult({
          ...lookupResult,
          banned: nextBanned,
          banReason: nextBanned ? banReasonInput.trim() || t.adminBanReasonDefault : '',
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update ban status.', 'error');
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
        className="grid grid-cols-2 border-b border-[#2F3336] bg-black"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'proofs'}
          onClick={() => setActiveTab('proofs')}
          className={`relative min-h-[48px] px-3 flex items-center justify-center gap-2 text-xs sm:text-sm transition-colors ${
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
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 h-[3px] rounded-full bg-[#D4FF2A]" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
          className={`relative min-h-[48px] px-3 flex items-center justify-center gap-2 text-xs sm:text-sm transition-colors ${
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
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 h-[3px] rounded-full bg-[#D4FF2A]" />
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
                busyId === review.commandId || busyId === `ban_${review.ownerUid}`;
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
                      onClick={() => handleBanFromReview(review)}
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

      {/* Tab 2: Accounts & Bans */}
      {activeTab === 'users' && (
        <div>
          <div className="p-4 border-b border-[#2F3336] space-y-3 bg-[#0D0F12]/40">
            <form onSubmit={handleExactLookup} className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#71767B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder={t.adminSearchUsersPlaceholder}
                  className="w-full rounded-full bg-black border border-[#2F3336] pl-10 pr-4 py-2.5 text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={lookupBusy || !userSearch.trim()}
                className="min-h-[40px] px-4 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C] disabled:opacity-40 shrink-0"
              >
                {lookupBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lookup'}
              </button>
            </form>

            <div>
              <label htmlFor="admin-ban-reason" className="block text-[11px] text-[#71767B] mb-1">
                {t.adminBanModalHint}
              </label>
              <input
                id="admin-ban-reason"
                type="text"
                maxLength={160}
                value={banReasonInput}
                onChange={(e) => setBanReasonInput(e.target.value)}
                placeholder={t.adminBanReasonDefault}
                className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2 text-xs text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
              />
            </div>
          </div>

          {combinedUsers.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-[#71767B]">
              No matching accounts found.
            </div>
          ) : (
            combinedUsers.map((user) => {
              const rowBusy = busyId === `user_${user.uid}`;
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
                        {user.banned && (
                          <span className="px-2 py-0.5 rounded bg-[#F4212E]/15 border border-[#F4212E]/40 text-[#F4212E] text-[10px] font-bold">
                            {t.adminBannedBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#71767B] font-mono truncate">
                        @{user.username} · {user.completedCount} {t.doneLabel}
                      </p>
                    </div>
                  </Link>

                  <button
                    type="button"
                    disabled={rowBusy}
                    onClick={() => handleToggleBan(user)}
                    className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50 ${
                      user.banned
                        ? 'border border-[#2F3336] bg-[#0D0F12] text-[#E7E9EA] hover:border-[#00BA7C] hover:text-[#00BA7C]'
                        : 'border border-[#F4212E]/60 text-[#F4212E] hover:bg-[#F4212E]/10'
                    }`}
                  >
                    {rowBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : user.banned ? (
                      <UserCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Ban className="w-3.5 h-3.5" />
                    )}
                    {user.banned ? t.adminUnbanBtn : t.adminBanBtn}
                  </button>
                </div>
              );
            })
          )}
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
