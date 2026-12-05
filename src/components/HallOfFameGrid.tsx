import React, { useRef, useState } from 'react';
import { Camera, Loader2, Plus, Trash2, X } from 'lucide-react';
import { compressImageUnder300KB, CompressedImageResult } from '../utils/imageCompressor';

interface HallOfFameGridProps {
  photos: string[];
  isOwner: boolean;
  onUploadSlot: (slotIndex: number, compressed: CompressedImageResult) => Promise<void>;
  onRemoveSlot: (slotIndex: number) => Promise<void>;
}

export function HallOfFameGrid({
  photos,
  isOwner,
  onUploadSlot,
  onRemoveSlot,
}: HallOfFameGridProps) {
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const activeSlotRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const slots = [0, 1, 2];

  const handlePickSlot = (slotIdx: number) => {
    activeSlotRef.current = slotIdx;
    setErrorMsg(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const slotIdx = activeSlotRef.current;
    setUploadingSlot(slotIdx);
    setErrorMsg(null);
    try {
      const compressed = await compressImageUnder300KB(file, 1080);
      await onUploadSlot(slotIdx, compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload showcase image.');
    } finally {
      setUploadingSlot(null);
    }
  };

  if (!isOwner && photos.length === 0) {
    return null;
  }

  return (
    <section className="px-4 py-4 border-b border-[#2F3336]">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-semibold text-[#71767B] tracking-wide">
          Hall of Fame
        </h2>
        <span className="text-xs text-[#71767B] font-mono tabular-nums">
          {photos.length}/3 pinned
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="grid grid-cols-3 gap-2">
        {slots.map((slotIdx) => {
          const url = photos[slotIdx];
          const isBusy = uploadingSlot === slotIdx;

          if (url) {
            return (
              <div
                key={slotIdx}
                className="relative aspect-square rounded-xl overflow-hidden bg-[#0D0F12] border border-[#2F3336] group"
              >
                <button
                  type="button"
                  onClick={() => setLightboxUrl(url)}
                  className="w-full h-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF2A]"
                  aria-label={`View Hall of Fame photo ${slotIdx + 1}`}
                >
                  <img
                    src={url}
                    alt={`Hall of Fame showcase ${slotIdx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </button>

                {isOwner && (
                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => handlePickSlot(slotIdx)}
                      disabled={isBusy}
                      aria-label={`Replace slot ${slotIdx + 1}`}
                      className="w-8 h-8 rounded-full bg-black/80 border border-[#2F3336] text-[#E7E9EA] hover:text-[#D4FF2A] flex items-center justify-center transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSlot(slotIdx)}
                      disabled={isBusy}
                      aria-label={`Remove slot ${slotIdx + 1}`}
                      className="w-8 h-8 rounded-full bg-black/80 border border-[#2F3336] text-[#E7E9EA] hover:text-[#F4212E] flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          }

          if (!isOwner) {
            return (
              <div
                key={slotIdx}
                className="aspect-square rounded-xl border border-dashed border-[#2F3336] bg-[#0D0F12]/50"
              />
            );
          }

          return (
            <button
              key={slotIdx}
              type="button"
              onClick={() => handlePickSlot(slotIdx)}
              disabled={isBusy}
              className="aspect-square rounded-xl border border-dashed border-[#2F3336] bg-[#0D0F12] hover:border-[#D4FF2A]/70 hover:bg-[#16181C] flex flex-col items-center justify-center gap-1.5 text-[#71767B] hover:text-[#E7E9EA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF2A]"
            >
              {isBusy ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#D4FF2A]" />
              ) : (
                <>
                  <Plus className="w-5 h-5" />
                  <span className="text-[11px] font-medium">Add photo</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <p className="mt-2 text-xs text-[#F4212E]">{errorMsg}</p>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close photo viewer"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-[#16181C] border border-[#2F3336] text-[#E7E9EA] flex items-center justify-center hover:bg-[#2F3336] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Hall of Fame full view"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-2xl border border-[#2F3336] object-contain"
          />
        </div>
      )}
    </section>
  );
}
