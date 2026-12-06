import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Check,
  Clock,
  Heart,
  ImagePlus,
  Loader2,
  Pin,
  Share2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ChandoCommand, ProofReviewItem } from '../types/chando';
import { useLanguage } from '../i18n/LanguageContext';
import { formatRelativeTime } from '../utils/gamification';
import {
  compressImage,
  CompressedImageResult,
  formatBytes,
} from '../utils/imageCompressor';
import { Avatar } from './Avatar';
import { OfficialBadge, TopCommanderBadge } from './RankBadge';
import { CountdownTimer } from './CountdownTimer';
import { PhotoLightbox } from './PhotoLightbox';

interface CommandCardProps {
  command: ChandoCommand;
  isOwner: boolean;
  isLiked: boolean;
  isPinnedInHallOfFame?: boolean;
  showOwnerHeader?: boolean;
  highlighted?: boolean;
  ownerProofReview?: ProofReviewItem;
  onAccept?: (command: ChandoCommand) => Promise<void>;
  onDecline?: (command: ChandoCommand) => Promise<void>;
  onSilentTrash?: (command: ChandoCommand) => Promise<void>;
  onUploadProof?: (command: ChandoCommand, compressed: CompressedImageResult) => Promise<void>;
  onToggleLike?: (command: ChandoCommand) => Promise<void>;
  onPinToHallOfFame?: (proofImageUrl: string) => Promise<void>;
  onOpenShareCard?: (command: ChandoCommand) => void;
}

export function CommandCard({
  command,
  isOwner,
  isLiked,
  isPinnedInHallOfFame = false,
  showOwnerHeader = false,
  highlighted = false,
  ownerProofReview,
  onAccept,
  onDecline,
  onSilentTrash,
  onUploadProof,
  onToggleLike,
  onPinToHallOfFame,
  onOpenShareCard,
}: CommandCardProps) {
  const { t } = useLanguage();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [pendingProof, setPendingProof] = useState<CompressedImageResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imageBroken, setImageBroken] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    setUploadError(null);
    try {
      await fn();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectProofFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyAction('compress');
    setUploadError(null);
    try {
      const compressed = await compressImage(file, 1800);
      setPendingProof(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not compress photo.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitProof = async () => {
    if (!pendingProof || !onUploadProof) return;
    await runAction('proof', async () => {
      await onUploadProof(command, pendingProof);
      setPendingProof(null);
    });
  };

  return (
    <article
      id={`cmd-${command.id}`}
      className={`px-4 py-4 border-b border-[#2F3336] transition-colors duration-500 ${
        highlighted
          ? 'bg-[#D4FF2A]/[0.07] ring-1 ring-inset ring-[#D4FF2A]/70'
          : 'hover:bg-[#0D0F12]/40'
      }`}
    >
      {/* Header Row: Commander Identity + Timestamp + Status Metadata */}
      <div className="flex items-start gap-3">
        <Link to={`/${command.commanderUsername}`} className="shrink-0 mt-0.5">
          <Avatar
            src={command.commanderAvatarUrl}
            name={command.commanderDisplayName}
            size="sm"
          />
        </Link>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 text-sm">
            <Link
              to={`/${command.commanderUsername}`}
              className="font-semibold text-[#E7E9EA] hover:underline truncate inline-flex items-center gap-1 min-w-0"
            >
              <span className="truncate">{command.commanderDisplayName}</span>
              <OfficialBadge username={command.commanderUsername} size="sm" />
            </Link>
            <Link
              to={`/${command.commanderUsername}`}
              className="text-[#71767B] text-xs truncate shrink-0 max-w-[130px]"
            >
              @{command.commanderUsername}
            </Link>
            <span className="text-[#71767B] text-xs shrink-0" aria-hidden="true">
              ·
            </span>
            <span className="text-[#71767B] text-xs font-mono tabular-nums whitespace-nowrap shrink-0">
              {formatRelativeTime(command.completedAt ?? command.createdAt)}
            </span>
          </div>

          {command.commanderExpSnapshot >= 100 && (
            <div className="mt-0.5 flex items-center">
              <TopCommanderBadge commanderExp={command.commanderExpSnapshot} />
            </div>
          )}

          {showOwnerHeader && (
            <div className="mt-0.5 text-xs text-[#71767B] flex items-center gap-1 flex-wrap">
              <span>{t.commandedPrefix}</span>
              <Link
                to={`/${command.ownerUsername}`}
                className="text-[#E7E9EA] hover:text-[#D4FF2A] font-medium transition-colors inline-flex items-center gap-1"
              >
                <span>@{command.ownerUsername}</span>
                <OfficialBadge username={command.ownerUsername} size="sm" />
              </Link>
            </div>
          )}

          {/* Visitor Command Text */}
          <p className="mt-1.5 text-[15px] leading-relaxed text-[#E7E9EA] break-words">
            {command.text}
          </p>

          {/* COMPLETED: Owner's Single Proof Photo (Zero Text Replies Allowed) */}
          {command.status === 'completed' && command.proofImageUrl && (
            <div className="mt-3">
              <div className="relative rounded-2xl overflow-hidden border border-[#2F3336] bg-[#0D0F12]">
                {!imageBroken ? (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label={`View full photo proof for "${command.text}"`}
                    className="w-full block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF2A]"
                  >
                    <img
                      src={command.proofImageUrl}
                      alt={`Photo proof by @${command.ownerUsername} for "${command.text}"`}
                      referrerPolicy="no-referrer"
                      onError={() => setImageBroken(true)}
                      className="w-full max-h-[480px] object-cover block transition-transform duration-200 hover:scale-[1.01]"
                    />
                  </button>
                ) : (
                  <div className="h-56 flex flex-col items-center justify-center gap-2 text-[#71767B]">
                    <Camera className="w-6 h-6" />
                    <span className="text-xs">{t.proofUnavailable}</span>
                  </div>
                )}
              </div>

              {/* Action Bar: Like (+10/+5 EXP), Pin to Hall of Fame (owner), Share Card */}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    disabled={busyAction === 'like'}
                    onClick={() => onToggleLike && runAction('like', () => onToggleLike(command))}
                    aria-label={isLiked ? 'Unlike proof' : 'Like proof'}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isLiked
                        ? 'text-[#F4212E]'
                        : 'text-[#71767B] hover:text-[#F4212E]'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 transition-transform ${
                        isLiked ? 'fill-current scale-105' : ''
                      }`}
                    />
                    <span className="font-mono tabular-nums">{command.likesCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenShareCard?.(command)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[#71767B] hover:text-[#D4FF2A] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>{t.shareCard}</span>
                  </button>

                  {isOwner && onPinToHallOfFame && (
                    <button
                      type="button"
                      disabled={busyAction === 'pin'}
                      onClick={() =>
                        runAction('pin', () => onPinToHallOfFame(command.proofImageUrl))
                      }
                      className={`min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isPinnedInHallOfFame
                          ? 'text-[#D4FF2A]'
                          : 'text-[#71767B] hover:text-[#E7E9EA]'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                      <span>{isPinnedInHallOfFame ? t.pinned : t.pin}</span>
                    </button>
                  )}
                </div>

                <span className="text-[11px] text-[#71767B] font-mono tabular-nums hidden sm:inline">
                  {t.expPerLikeHint}
                </span>
              </div>
            </div>
          )}

          {/* IN PROGRESS: Live 48h Countdown + Owner Proof-Only Upload */}
          {command.status === 'in_progress' && (
            <div className="mt-3 pt-3 border-t border-[#2F3336]/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CountdownTimer deadlineAt={command.deadlineAt} />
                <span className="text-xs text-[#71767B]">
                  {t.acceptedProofOnly}
                </span>
              </div>

              {isOwner && (
                <div className="space-y-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleSelectProofFile}
                  />

                  {command.reviewStatus === 'pending_review' ||
                  ownerProofReview?.status === 'pending_review' ? (
                    <div className="rounded-2xl border border-[#D4FF2A]/35 bg-[#0D0F12] p-3.5 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#D4FF2A]">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>{t.proofPendingModerationTitle}</span>
                      </div>
                      <p className="text-xs text-[#71767B] leading-relaxed">
                        {t.proofPendingModerationDesc}
                      </p>
                      {ownerProofReview?.proofImageUrl && (
                        <div className="rounded-xl overflow-hidden border border-[#2F3336] bg-black">
                          <img
                            src={ownerProofReview.proofImageUrl}
                            alt="Submitted proof awaiting moderation"
                            className="w-full max-h-[240px] object-cover block opacity-85"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {(command.reviewStatus === 'rejected' ||
                        ownerProofReview?.status === 'rejected') && (
                        <div className="rounded-xl border border-[#F4212E]/50 bg-[#2B0D10]/70 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#E7E9EA]">
                          <ShieldAlert className="w-4 h-4 text-[#F4212E] shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <p className="leading-relaxed">{t.proofRejectedBanner}</p>
                            {ownerProofReview?.reviewNote && (
                              <p className="text-[#F4212E] font-mono">
                                {ownerProofReview.reviewNote}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {!pendingProof ? (
                        <button
                          type="button"
                          disabled={busyAction === 'compress'}
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[44px] px-4 py-2 rounded-full bg-[#D4FF2A] text-black font-semibold text-sm inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
                        >
                          {busyAction === 'compress' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ImagePlus className="w-4 h-4" />
                          )}
                          {t.uploadProofPhoto}
                        </button>
                      ) : (
                    <div className="rounded-2xl border border-[#2F3336] bg-[#0D0F12] p-3 space-y-3">
                      <div className="relative rounded-xl overflow-hidden border border-[#2F3336] bg-black">
                        <img
                          src={pendingProof.previewUrl}
                          alt="Compressed proof preview"
                          className="w-full max-h-[300px] object-cover block"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#71767B] font-mono tabular-nums">
                          {t.optimizedLabel} {formatBytes(pendingProof.sizeBytes)} · {pendingProof.width}×{pendingProof.height} · {t.noTextReply}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPendingProof(null)}
                            disabled={busyAction === 'proof'}
                            className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#2F3336] text-xs font-medium text-[#E7E9EA] hover:bg-[#16181C] transition-colors whitespace-nowrap"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={handleSubmitProof}
                            disabled={busyAction === 'proof'}
                            className="min-h-[40px] px-4 py-2 rounded-full bg-[#D4FF2A] text-black text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
                          >
                            {busyAction === 'proof' && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            {t.publishProof}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PENDING: Owner Safety & Decision Controls */}
          {command.status === 'pending' && (
            <div className="mt-3 pt-3 border-t border-[#2F3336]/70">
              {isOwner ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onAccept && runAction('accept', () => onAccept(command))}
                      className="min-h-[44px] px-4 py-2 rounded-full bg-[#00BA7C] text-black font-semibold text-xs inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
                    >
                      {busyAction === 'accept' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      {t.willDo}
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onDecline && runAction('decline', () => onDecline(command))}
                      className="min-h-[44px] px-4 py-2 rounded-full border border-[#F4212E]/60 text-[#F4212E] hover:bg-[#F4212E]/10 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      {busyAction === 'decline' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <X className="w-4 h-4" />
                      )}
                      {t.wontDo}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      onSilentTrash && runAction('trash', () => onSilentTrash(command))
                    }
                    title="Silent Trash"
                    aria-label="Silent Trash command"
                    className="min-h-[44px] min-w-[44px] rounded-full text-[#71767B] hover:text-[#F4212E] hover:bg-[#F4212E]/10 flex items-center justify-center transition-colors"
                  >
                    {busyAction === 'trash' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#71767B]">
                  {t.waitingForPrefix}{command.ownerUsername}{t.waitingForSuffix}
                </p>
              )}
            </div>
          )}

          {/* DECLINED: Publicly Marked "Won't Do" */}
          {command.status === 'declined' && (
            <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#F4212E] font-medium">
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>{t.declinedInlinePrefix}{command.ownerUsername}{t.declinedInlineSuffix}</span>
            </div>
          )}

          {uploadError && (
            <p className="mt-2 text-xs text-[#F4212E] leading-relaxed">{uploadError}</p>
          )}
        </div>
      </div>

      {lightboxOpen && command.proofImageUrl && (
        <PhotoLightbox
          command={command}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </article>
  );
}
