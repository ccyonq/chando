import { useEffect, useState } from 'react';
import { Download, Loader2, Share2, X } from 'lucide-react';
import { ChandoCommand } from '../types/chando';
import { useLanguage } from '../i18n/LanguageContext';
import { generateShareCardDataUrl } from '../utils/shareCardGenerator';

interface ShareCardModalProps {
  command: ChandoCommand;
  ownerDisplayName: string;
  profileExp: number;
  onClose: () => void;
}

export function ShareCardModal({
  command,
  ownerDisplayName,
  profileExp,
  onClose,
}: ShareCardModalProps) {
  const { t } = useLanguage();
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError(null);

    generateShareCardDataUrl({ command, ownerDisplayName, profileExp })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
          setBusy(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to generate share card.');
          setBusy(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [command, ownerDisplayName, profileExp]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `chando-${command.ownerUsername}-${command.id.slice(-6)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleNativeShare = async () => {
    if (!dataUrl || !navigator.share) {
      handleDownload();
      return;
    }
    try {
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      const file = new File([blob], `chando-${command.ownerUsername}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Command me on Chando • @${command.ownerUsername}`,
        });
      } else {
        handleDownload();
      }
    } catch {
      // User dismissed native share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-[#0D0F12] border border-[#2F3336] rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2F3336]">
          <div>
            <h2 className="text-base font-display font-bold text-[#E7E9EA]">
              {t.storyShareCard}
            </h2>
            <p className="text-xs text-[#71767B] font-mono tabular-nums">
              1080 × 1920 · 9:16 PNG
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share card modal"
            className="w-10 h-10 rounded-full hover:bg-[#16181C] text-[#71767B] hover:text-[#E7E9EA] flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center">
          <div className="w-full max-w-[260px] aspect-[9/16] rounded-2xl overflow-hidden border border-[#2F3336] bg-black flex items-center justify-center">
            {busy ? (
              <div className="flex flex-col items-center gap-2 text-[#71767B]">
                <Loader2 className="w-6 h-6 animate-spin text-[#D4FF2A]" />
                <span className="text-xs">{t.renderingCard}</span>
              </div>
            ) : error ? (
              <p className="text-xs text-[#F4212E] p-4 text-center">{error}</p>
            ) : dataUrl ? (
              <img
                src={dataUrl}
                alt={`Chando share card for @${command.ownerUsername}`}
                className="w-full h-full object-contain"
              />
            ) : null}
          </div>

          <div className="w-full flex items-center gap-2.5 mt-5">
            <button
              type="button"
              disabled={!dataUrl || busy}
              onClick={handleDownload}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full bg-[#D4FF2A] text-black font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              {t.downloadPng}
            </button>
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                disabled={!dataUrl || busy}
                onClick={handleNativeShare}
                aria-label="Share card"
                className="min-h-[44px] min-w-[44px] px-4 py-2.5 rounded-full border border-[#2F3336] bg-[#16181C] text-[#E7E9EA] hover:bg-[#2F3336] flex items-center justify-center transition-colors"
              >
                <Share2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
