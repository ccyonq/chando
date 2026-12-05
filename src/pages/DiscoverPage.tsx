import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Play, Search } from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { ChandoCommand } from '../types/chando';
import { calculateAcceptanceRate, getTotalProfileExp, normalizeUsername } from '../utils/gamification';
import { Avatar } from '../components/Avatar';
import { OfficialBadge, RankBadge } from '../components/RankBadge';
import { CommandCard } from '../components/CommandCard';
import { ShareCardModal } from '../components/ShareCardModal';

export function DiscoverPage() {
  const {
    profiles,
    commands,
    currentProfile,
    likedCommandIds,
    openAuthModal,
    enterDemoMode,
    toggleLikeCommand,
  } = useChando();

  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [shareCommand, setShareCommand] = useState<ChandoCommand | null>(null);

  const completedFeed = useMemo(
    () =>
      commands
        .filter((c) => c.status === 'completed' && Boolean(c.proofImageUrl))
        .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt)),
    [commands]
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

  return (
    <div>
      {/* Editorial Intro Header */}
      <section className="px-4 py-6 border-b border-[#2F3336] space-y-4">
        <div className="space-y-2">
          <h1
            className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-[#E7E9EA] leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Visitors write the dares. You answer with photo proof only.
          </h1>
          <p className="text-sm text-[#71767B] leading-relaxed max-w-[52ch]">
            Chando (ฉัน + Do) flips social feeds upside down: profile owners cannot post text updates—only prove they did what followers commanded.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {currentProfile ? (
            <Link
              to={`/${currentProfile.username}`}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm inline-flex items-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Open @{currentProfile.username}
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={openAuthModal}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm inline-flex items-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                Claim Your @handle
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => enterDemoMode('demo_pleng')}
                className="min-h-[44px] px-4 py-2.5 rounded-full border border-[#2F3336] bg-[#0D0F12] text-[#E7E9EA] font-medium text-sm inline-flex items-center gap-2 hover:border-[#71767B] transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 text-[#D4FF2A]" />
                Try Sandbox
              </button>
            </>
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
              placeholder="Open any profile by @username…"
              aria-label="Open profile by username"
              className="w-full rounded-full bg-[#0D0F12] border border-[#2F3336] pl-10 pr-4 py-2.5 text-base sm:text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
            />
          </div>
        </form>
      </section>

      {/* Featured Profiles Strip */}
      <section className="px-4 py-4 border-b border-[#2F3336] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#71767B] tracking-wide">
            Featured Doers
          </h2>
          <span className="text-xs text-[#71767B] font-mono tabular-nums">
            {profiles.length} active
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {profiles.slice(0, 4).map((p) => {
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
                  {p.bio || 'Ready for visitor commands.'}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#2F3336]/70">
                  <RankBadge exp={getTotalProfileExp(p)} />
                  <span className="text-[11px] text-[#71767B] font-mono tabular-nums">
                    {p.completedCount} done{rate !== null ? ` · ${rate}%` : ''}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Live Completed Proofs Feed */}
      <section>
        <div className="px-4 py-3 border-b border-[#2F3336] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#71767B] tracking-wide">
            Latest Photo Proofs
          </h2>
          <span className="text-xs text-[#71767B]">Tap a handle to send a dare</span>
        </div>

        {completedFeed.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#71767B]">
            No completed proofs yet. Claim your handle and share your profile link!
          </div>
        ) : (
          completedFeed.map((cmd) => (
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
