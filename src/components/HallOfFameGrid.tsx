import { useMemo, useState } from 'react';
import { Pin, Trash2 } from 'lucide-react';
import { ChandoCommand } from '../types/chando';
import { useLanguage } from '../i18n/LanguageContext';
import { PhotoLightbox } from './PhotoLightbox';

interface HallOfFameGridProps {
  pinnedUrls: string[];
  completedCommands: ChandoCommand[];
  isOwner: boolean;
  onUnpinProof: (proofImageUrl: string) => Promise<void>;
  onEmptySlotClick?: () => void;
}

export function HallOfFameGrid({
  pinnedUrls,
  completedCommands,
  isOwner,
  onUnpinProof,
  onEmptySlotClick,
}: HallOfFameGridProps) {
  const { t } = useLanguage();
  const [unpinningUrl, setUnpinningUrl] = useState<string | null>(null);
  const [selectedCommand, setSelectedCommand] = useState<ChandoCommand | null>(null);

  const pinnedCommands = useMemo(() => {
    const seen = new Set<string>();
    const matched: ChandoCommand[] = [];

    for (const url of pinnedUrls) {
      if (!url || seen.has(url)) continue;
      const cmd = completedCommands.find((c) => c.proofImageUrl === url);
      if (cmd) {
        seen.add(url);
        matched.push(cmd);
      }
      if (matched.length >= 3) break;
    }

    return matched;
  }, [pinnedUrls, completedCommands]);

  const slots = [0, 1, 2];

  const handleUnpin = async (url: string) => {
    setUnpinningUrl(url);
    try {
      await onUnpinProof(url);
    } finally {
      setUnpinningUrl(null);
    }
  };

  if (!isOwner && pinnedCommands.length === 0) {
    return null;
  }

  return (
    <section className="px-4 py-4 border-b border-[#2F3336]">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-semibold text-[#71767B] tracking-wide">
          {t.hallOfFame}
        </h2>
        <span className="text-xs text-[#71767B] font-mono tabular-nums">
          {pinnedCommands.length}/3 {t.pinnedSuffix}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {slots.map((slotIdx) => {
          const cmd = pinnedCommands[slotIdx];

          if (cmd) {
            const isBusy = unpinningUrl === cmd.proofImageUrl;
            return (
              <div
                key={cmd.id}
                className="relative aspect-square rounded-xl overflow-hidden bg-[#0D0F12] border border-[#2F3336] group"
              >
                <button
                  type="button"
                  onClick={() => setSelectedCommand(cmd)}
                  className="w-full h-full block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF2A]"
                  aria-label={`View Hall of Fame proof for "${cmd.text}"`}
                >
                  <img
                    src={cmd.proofImageUrl}
                    alt={`Hall of Fame proof for "${cmd.text}"`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </button>

                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleUnpin(cmd.proofImageUrl)}
                    disabled={isBusy}
                    aria-label={`Unpin proof ${slotIdx + 1}`}
                    title="Unpin from Hall of Fame"
                    className="absolute top-1.5 right-1.5 w-8 h-8 rounded-full bg-black/80 border border-[#2F3336] text-[#E7E9EA] hover:text-[#F4212E] flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          }

          if (!isOwner) {
            return (
              <div
                key={`empty-${slotIdx}`}
                className="aspect-square rounded-xl border border-dashed border-[#2F3336] bg-[#0D0F12]/50"
              />
            );
          }

          return (
            <button
              key={`empty-${slotIdx}`}
              type="button"
              onClick={onEmptySlotClick}
              className="aspect-square rounded-xl border border-dashed border-[#2F3336] bg-[#0D0F12] hover:border-[#D4FF2A]/60 hover:bg-[#16181C] flex flex-col items-center justify-center gap-1.5 text-[#71767B] hover:text-[#E7E9EA] px-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF2A]"
            >
              <Pin className="w-4 h-4" />
              <span className="text-[11px] font-medium leading-tight">{t.pinCompletedSlot}</span>
            </button>
          );
        })}
      </div>

      {selectedCommand && (
        <PhotoLightbox
          command={selectedCommand}
          onClose={() => setSelectedCommand(null)}
        />
      )}
    </section>
  );
}
