import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Edit3,
  Link2,
  Loader2,
  Lock,
  Send,
} from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { ChandoCommand, ChandoProfile } from '../types/chando';
import {
  calculateAcceptanceRate,
  calculateLevelProgress,
  isTopCommander,
  normalizeUsername,
} from '../utils/gamification';
import { Avatar } from '../components/Avatar';
import { RankBadge, TopCommanderBadge } from '../components/RankBadge';
import { HallOfFameGrid } from '../components/HallOfFameGrid';
import { CommandCard } from '../components/CommandCard';
import { ShareCardModal } from '../components/ShareCardModal';
import { EditProfileModal } from '../components/EditProfileModal';

type FeedTab = 'completed' | 'in_progress' | 'pending';

export function ProfilePage() {
  const { username: rawParam } = useParams<{ username: string }>();
  const normalizedTarget = normalizeUsername(rawParam ?? '');

  const {
    profiles,
    commands,
    currentProfile,
    likedCommandIds,
    openAuthModal,
    loadProfileByUsername,
    saveProfileEdits,
    uploadHallOfFamePhoto,
    pinProofToHallOfFame,
    removeHallOfFamePhoto,
    postCommand,
    acceptCommand,
    declineCommand,
    trashCommandSilently,
    uploadCommandProof,
    toggleLikeCommand,
    showToast,
  } = useChando();

  const [loading, setLoading] = useState(true);
  const [fetchedProfile, setFetchedProfile] = useState<ChandoProfile | null>(null);
  const [activeTab, setActiveTab] = useState<FeedTab>('completed');
  const [commandInput, setCommandInput] = useState('');
  const [submittingCommand, setSubmittingCommand] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [shareCommand, setShareCommand] = useState<ChandoCommand | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    loadProfileByUsername(normalizedTarget)
      .then(({ profile }) => {
        if (!cancelled) {
          setFetchedProfile(profile);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedProfile(null);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedTarget, loadProfileByUsername]);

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

  const handleCopyProfileLink = async () => {
    if (!profile) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#/${profile.username}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast(`Copied link: #/${profile.username}`, 'success');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast(shareUrl);
    }
  };

  const handleSubmitCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !commandInput.trim()) return;
    setSubmittingCommand(true);
    try {
      await postCommand(profile, commandInput);
      setCommandInput('');
      setActiveTab('pending');
    } catch (err) {
      if (err instanceof Error) showToast(err.message, 'error');
    } finally {
      setSubmittingCommand(false);
    }
  };

  if (loading && !profile) {
    return (
      <div className="px-6 py-20 flex flex-col items-center justify-center gap-3 text-[#71767B]">
        <Loader2 className="w-6 h-6 animate-spin text-[#D4FF2A]" />
        <p className="text-sm">Loading @{normalizedTarget}…</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold text-[#E7E9EA]">
          @{normalizedTarget || 'unknown'} not found
        </h1>
        <p className="text-sm text-[#71767B] max-w-xs mx-auto">
          Nobody has claimed this Chando handle yet. You can claim it right now.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="min-h-[44px] px-4 py-2.5 rounded-full border border-[#2F3336] text-sm font-medium text-[#E7E9EA] hover:bg-[#16181C] inline-flex items-center"
          >
            Back to Discover
          </Link>
          <button
            type="button"
            onClick={openAuthModal}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm"
          >
            Claim @{normalizedTarget}
          </button>
        </div>
      </div>
    );
  }

  const levelInfo = calculateLevelProgress(profile.ownerExp);
  const acceptanceRate = calculateAcceptanceRate(profile.acceptedCount, profile.declinedCount);

  return (
    <div>
      {/* Sticky Profile Sub-Header (X.com style) */}
      <div className="sticky top-[52px] lg:top-0 z-20 bg-black/90 backdrop-blur-md border-b border-[#2F3336] px-4 py-2.5 flex items-center gap-4">
        <Link
          to="/"
          aria-label="Back to Discover"
          className="w-10 h-10 -ml-2 rounded-full hover:bg-[#16181C] flex items-center justify-center text-[#E7E9EA] transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-base font-display font-bold text-[#E7E9EA] truncate leading-tight">
            {profile.displayName}
          </h1>
          <p className="text-xs text-[#71767B] font-mono tabular-nums">
            {profile.completedCount} completed proofs
          </p>
        </div>
      </div>

      {/* 1. Header & Identity */}
      <section className="px-4 pt-5 pb-4 border-b border-[#2F3336] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <Avatar src={profile.avatarUrl} name={profile.displayName} size="xl" />

          <div className="flex items-center gap-2 pt-1 shrink-0">
            {isOwner && (
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Profile
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyProfileLink}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#D4FF2A] text-black text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              {copiedLink ? 'Link Copied' : 'Share Profile Link'}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-xl font-display font-extrabold text-[#E7E9EA] tracking-tight">
              {profile.displayName}
            </h2>
            <RankBadge ownerExp={profile.ownerExp} />
            {isTopCommander(profile.commanderExp) && (
              <TopCommanderBadge commanderExp={profile.commanderExp} />
            )}
          </div>
          <p className="text-sm text-[#71767B] font-mono">@{profile.username}</p>

          {profile.bio && (
            <p className="pt-1 text-[15px] leading-relaxed text-[#E7E9EA] break-words">
              {profile.bio}
            </p>
          )}
        </div>

        {/* 2. Boundary Tags (Clean Unboxed Editorial Metadata — Zero Pill Clutter) */}
        {profile.boundaryTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="text-[#71767B] font-medium">Accepts:</span>
            {profile.boundaryTags.map((tag, idx) => (
              <React.Fragment key={tag}>
                <span className="text-[#E7E9EA] font-medium">{tag}</span>
                {idx < profile.boundaryTags.length - 1 && (
                  <span className="text-[#2F3336]" aria-hidden="true">
                    ·
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {/* 3. Stats & Visual EXP Progression Bar */}
        <div className="pt-2 space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#71767B]">
            <span>
              <strong className="text-[#E7E9EA] font-mono tabular-nums">
                {profile.completedCount}
              </strong>{' '}
              Completed
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#E7E9EA] font-mono tabular-nums">
                {acceptanceRate !== null ? `${acceptanceRate}%` : '—'}
              </strong>{' '}
              Acceptance Rate
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#E7E9EA] font-mono tabular-nums">
                {profile.commanderExp}
              </strong>{' '}
              Commander EXP
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-[#E7E9EA] font-semibold">
                Level {levelInfo.level} · {levelInfo.rank.name}
              </span>
              <span className="text-[#71767B]">
                {levelInfo.currentLevelExp}/{levelInfo.expRequiredForNext} EXP
                {levelInfo.nextRank ? ` · Next rank Lv.${levelInfo.nextRank.minLevel}` : ' · Max Rank'}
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
      </section>

      {/* 4. 3-Image Hall of Fame Grid */}
      <HallOfFameGrid
        photos={profile.hallOfFame}
        isOwner={isOwner}
        onUploadSlot={uploadHallOfFamePhoto}
        onRemoveSlot={removeHallOfFamePhoto}
      />

      {/* Visitor Command Composer OR Owner Self-Post Prohibition Notice */}
      <section className="px-4 py-4 border-b border-[#2F3336] bg-[#0D0F12]/50">
        {isOwner ? (
          <div className="flex items-start gap-3 text-xs text-[#71767B] leading-relaxed">
            <Lock className="w-4 h-4 text-[#D4FF2A] shrink-0 mt-0.5" />
            <p>
              <strong className="text-[#E7E9EA]">Your feed is visitor-commanded.</strong> Profile owners cannot post text updates here. Share your link so friends can send dares—then answer exclusively with photo proof.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmitCommand} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="visitor-command-input"
                className="text-xs font-semibold text-[#E7E9EA]"
              >
                Command @{profile.username}
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  commandInput.length > 180 ? 'text-amber-400' : 'text-[#71767B]'
                }`}
              >
                {commandInput.length}/200
              </span>
            </div>

            <textarea
              id="visitor-command-input"
              rows={2}
              maxLength={200}
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder={`Dare @${profile.username} to do something creative…`}
              className="w-full rounded-2xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none resize-none"
            />

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#71767B]">
                {currentProfile
                  ? `Posting as @${currentProfile.username} (+5 EXP per like)`
                  : 'Sign in or try Sandbox Mode to post'}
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
                Send Command
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 5. Command Feed Tabs */}
      <div
        role="tablist"
        aria-label="Command feed tabs"
        className="grid grid-cols-3 border-b border-[#2F3336] sticky top-[106px] lg:top-[57px] z-10 bg-black/95 backdrop-blur-md"
      >
        {(
          [
            { id: 'completed', label: 'Completed', count: completedCommands.length },
            { id: 'in_progress', label: 'In Progress', count: inProgressCommands.length },
            { id: 'pending', label: 'Pending', count: pendingCommands.length },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`relative min-h-[48px] px-2 flex items-center justify-center gap-1.5 text-sm transition-colors whitespace-nowrap ${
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
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-[3px] rounded-full bg-[#D4FF2A]" />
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
                No completed proofs yet. Accept a pending dare and upload a photo to get started!
              </div>
            ) : (
              completedCommands.map((cmd) => (
                <CommandCard
                  key={cmd.id}
                  command={cmd}
                  isOwner={isOwner}
                  isLiked={likedCommandIds.has(cmd.id)}
                  isPinnedInHallOfFame={profile.hallOfFame.includes(cmd.proofImageUrl)}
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
                No dares currently on the 48-hour clock.
              </div>
            ) : (
              inProgressCommands.map((cmd) => (
                <CommandCard
                  key={cmd.id}
                  command={cmd}
                  isOwner={isOwner}
                  isLiked={false}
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
                  ? 'Your queue is clear. Share your profile link to collect new dares!'
                  : `No pending commands waiting for @${profile.username}. Be the first to send one above!`}
              </div>
            ) : (
              pendingCommands.map((cmd) => (
                <CommandCard
                  key={cmd.id}
                  command={cmd}
                  isOwner={isOwner}
                  isLiked={false}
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
                    Declined Dares (Won&apos;t Do)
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
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {editModalOpen && isOwner && (
        <EditProfileModal
          profile={profile}
          onClose={() => setEditModalOpen(false)}
          onSave={saveProfileEdits}
        />
      )}

      {shareCommand && (
        <ShareCardModal
          command={shareCommand}
          ownerDisplayName={profile.displayName}
          ownerExp={profile.ownerExp}
          onClose={() => setShareCommand(null)}
        />
      )}
    </div>
  );
}
