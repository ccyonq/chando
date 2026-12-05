import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Heart, X } from 'lucide-react';
import { ChandoCommand } from '../types/chando';
import { useLanguage } from '../i18n/LanguageContext';
import { OfficialBadge } from './RankBadge';

interface PhotoLightboxProps {
  command: ChandoCommand;
  onClose: () => void;
}

export function PhotoLightbox({ command, onClose }: PhotoLightboxProps) {
  const { t } = useLanguage();
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Proof photo viewer"
      className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close photo viewer"
        className="absolute top-4 right-4 z-10 w-11 h-11 rounded-full bg-[#16181C] border border-[#2F3336] text-[#E7E9EA] flex items-center justify-center hover:bg-[#2F3336] transition-colors"
      >
        <X className="w-5 h-5" />
      </button>

      <div
        className="w-full max-w-2xl flex flex-col items-center gap-3 max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-center overflow-hidden rounded-2xl border border-[#2F3336] bg-[#0D0F12]">
          <img
            src={command.proofImageUrl}
            alt={`Photo proof by @${command.ownerUsername} for "${command.text}"`}
            referrerPolicy="no-referrer"
            className="max-h-[68vh] w-auto max-w-full object-contain block"
          />
        </div>

        <div className="w-full rounded-2xl border border-[#2F3336] bg-[#0D0F12] px-4 py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-3 text-xs text-[#71767B]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to={`/${command.commanderUsername}`}
                onClick={onClose}
                className="font-semibold text-[#E7E9EA] hover:text-[#D4FF2A] truncate inline-flex items-center gap-1 transition-colors"
              >
                <span className="truncate">{command.commanderDisplayName}</span>
                <OfficialBadge username={command.commanderUsername} size="sm" />
              </Link>
              <span className="font-mono truncate">@{command.commanderUsername}</span>
              <span className="shrink-0">{t.commandedVerb}</span>
            </div>

            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E7E9EA] shrink-0">
              <Heart className="w-3.5 h-3.5 text-[#F4212E]" />
              {command.likesCount}
            </span>
          </div>

          <p className="text-sm sm:text-[15px] leading-relaxed text-[#E7E9EA] break-words">
            “{command.text}”
          </p>
        </div>
      </div>
    </div>
  );
}
