import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Search } from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { useLanguage } from '../i18n/LanguageContext';
import { ChandoCommand } from '../types/chando';
import { calculateAcceptanceRate, getTotalProfileExp, normalizeUsername } from '../utils/gamification';
import { Avatar } from '../components/Avatar';
import { OfficialBadge, RankBadge } from '../components/RankBadge';
import { CommandCard } from '../components/CommandCard';
import { ShareCardModal } from '../components/ShareCardModal';

type DiscoverFeedTab = 'for_you' | 'following';

export function DiscoverPage() {
  const {
    profiles,
    commands,
    currentProfile,
    likedCommandIds,
    followingIds,
    blockedIds,
    followingFeedLoading,
    openAuthModal,
    refreshFollowingFeed,
    toggleLikeCommand,
  } = useChando();

  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [timelineTab, setTimelineTab] = useState<DiscoverFeedTab>('for_you');
  const [shareCommand, setShareCommand] = useState<ChandoCommand | null>(null);

  const visibleProfiles = useMemo(
    () => profiles.filter((p) => !p.banned && !blockedIds.has(p.uid)),
    [profiles, blockedIds]
  );

  const featuredProfiles = useMemo(() => {
    const pinned = visibleProfiles
      .filter((p) => p.featured)
      .sort((a, b) => {
        const orderDiff = (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return getTotalProfileExp(b) - getTotalProfileExp(a);
      });
    if (pinned.length > 0) return pinned;
    return [...visibleProfiles]
      .sort((a, b) => getTotalProfileExp(b) - getTotalProfileExp(a))
      .slice(0, 4);
  }, [visibleProfiles]);

  const bannedUids = useMemo(
    () => new Set(profiles.filter((p) => p.banned).map((p) => p.uid)),
    [profiles]
  );

  const completedFeed = useMemo(
    () =>
      commands
        .filter(
          (c) =>
            c.status === 'completed' &&
            Boolean(c.proofImageUrl) &&
            !blockedIds.has(c.ownerUid) &&
            !blockedIds.has(c.commanderUid) &&
            !bannedUids.has(c.ownerUid)
        )
        .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt)),
    [commands, blockedIds, bannedUids]
  );

  const followingFeed = useMemo(
    () => completedFeed.filter((c) => followingIds.has(c.ownerUid)),
    [completedFeed, followingIds]
  );

  const shareOwner = useMemo(() => {
    if (!shareCommand) return null;
    return profiles.find((p) => p.uid === shareCommand.ownerUid) ?? null;
  }, [shareCommand, profiles]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeUsername(searchTerm);
    if (!cleaned) return;
    setSearchTerm('');
    navigate(`/${cleaned}`);
  };

  const handleSwitchTab = (tab: DiscoverFeedTab) => {
    setTimelineTab(tab);
    if (tab === 'following' && currentProfile && followingIds.size > 0) {
      refreshFollowingFeed();
    }
  };

  const activeFeed = timelineTab === 'for_you' ? completedFeed : followingFeed;

  return (
    <div>
      {/* Editorial Intro Header */}
      <section className="px-4 py-6 border-b border-[#2F3336] space-y-4">
        <div className="space-y-2">
          <h1
            className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-[#E7E9EA] leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {t.heroTitle}
          </h1>
          <p className="text-sm text-[#71767B] leading-relaxed max-w-[52ch]">
            {t.heroSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {currentProfile ? (
            <Link
              to={`/${currentProfile.username}`}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm inline-flex items-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              {t.openProfilePrefix}
              {currentProfile.username}
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('signup')}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm inline-flex items-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              {t.claimHandle}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Mobile/Tablet Quick @handle Jump */}
        <form onSubmit={handleSearch} className="xl:hidden pt-1">
          <div className="relative">
            <Search className="w-4 h-4 text-[#71767B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t.searchProfilePlaceholder}
              aria-label={t.searchProfilePlaceholder}
              className="w-full rounded-full bg-[#0D0F12] border border-[#2F3336] pl-10 pr-4 py-2.5 text-base sm:text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
            />
          </div>
        </form>
      </section>

      {/* Featured Profiles Strip */}
      {featuredProfiles.length > 0 && (
        <section className="px-4 py-4 border-b border-[#2F3336] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#71767B] tracking-wide">
              {t.featuredDoers}
            </h2>
            <span className="text-xs text-[#71767B] font-mono tabular-nums">
              {visibleProfiles.length} {t.activeCountSuffix}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featuredProfiles.map((p) => {
              const rate = calculateAcceptanceRate(p.acceptedCount, p.declinedCount);
              return (
                <Link
                  key={p.uid}
                  to={`/${p.username}`}
                  className="p-3.5 rounded-2xl border border-[#2F3336] bg-[#0D0F12] hover:border-[#71767B] transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={p.avatarUrl} name={p.displayName} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#E7E9EA] truncate flex items-center gap-1">
                        <span className="truncate">{p.displayName}</span>
                        <OfficialBadge username={p.username} size="sm" />
                      </p>
                      <p className="text-xs text-[#71767B] font-mono truncate">
                        @{p.username}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[#E7E9EA]/85 line-clamp-2 leading-relaxed">
                    {p.bio || t.readyForCommands}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#2F3336]/70">
                    <RankBadge exp={getTotalProfileExp(p)} />
                    <span className="text-[11px] text-[#71767B] font-mono tabular-nums">
                      {p.completedCount} {t.doneLabel}{rate !== null ? ` · ${rate}%` : ''}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Discovery Timeline Tabs: For You & Following */}
      <div
        role="tablist"
        aria-label="Discovery timeline tabs"
        className="grid grid-cols-2 border-b border-[#2F3336] sticky top-[52px] lg:top-0 z-20 bg-black/95 backdrop-blur-md"
      >
        {(
          [
            { id: 'for_you', label: t.discoverForYou },
            { id: 'following', label: t.discoverFollowing },
          ] as const
        ).map((tab) => {
          const active = timelineTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSwitchTab(tab.id)}
              className={`relative min-h-[48px] px-3 flex items-center justify-center text-sm transition-colors whitespace-nowrap ${
                active
                  ? 'font-bold text-[#E7E9EA]'
                  : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
              }`}
            >
              <span>{tab.label}</span>
              {active && (
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 h-[3px] rounded-full bg-[#D4FF2A]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Photo Proofs Timeline */}
      <section>
        <div className="px-4 py-3 border-b border-[#2F3336] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#71767B] tracking-wide">
            {timelineTab === 'for_you' ? t.latestPhotoProofs : t.discoverFollowing}
          </h2>
          <span className="text-xs text-[#71767B]">
            {timelineTab === 'for_you' ? t.tapHandleHint : t.followingTimelineHint}
          </span>
        </div>

        {timelineTab === 'following' && !currentProfile ? (
          <div className="px-6 py-14 text-center space-y-4">
            <p className="text-sm text-[#71767B] max-w-xs mx-auto">
              {t.followingEmptySignIn}
            </p>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm"
            >
              {t.signIn}
            </button>
          </div>
        ) : timelineTab === 'following' && followingIds.size === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-[#71767B]">
            {t.followingEmptyNoFollows}
          </div>
        ) : timelineTab === 'following' && followingFeedLoading && activeFeed.length === 0 ? (
          <div className="px-6 py-14 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-[#D4FF2A]" />
          </div>
        ) : activeFeed.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#71767B]">
            {timelineTab === 'for_you' ? t.noCompletedProofsYet : t.followingEmptyNoProofs}
          </div>
        ) : (
          activeFeed.map((cmd) => (
            <CommandCard
              key={cmd.id}
              command={cmd}
              isOwner={currentProfile?.uid === cmd.ownerUid}
              isLiked={likedCommandIds.has(cmd.id)}
              showOwnerHeader
              onToggleLike={toggleLikeCommand}
              onOpenShareCard={setShareCommand}
            />
          ))
        )}
      </section>

      {shareCommand && (
        <ShareCardModal
          command={shareCommand}
          ownerDisplayName={shareOwner?.displayName || `@${shareCommand.ownerUsername}`}
          profileExp={shareOwner ? getTotalProfileExp(shareOwner) : 0}
          onClose={() => setShareCommand(null)}
        />
      )}
    </div>
  );
}
