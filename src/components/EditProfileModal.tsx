import React, { useEffect, useRef, useState } from 'react';
import { Camera, Crop, Loader2, X } from 'lucide-react';
import { BoundaryTag, ChandoProfile } from '../types/chando';
import { useLanguage } from '../i18n/LanguageContext';
import { ALLOWED_BOUNDARY_TAGS } from '../utils/gamification';
import { CompressedImageResult } from '../utils/imageCompressor';
import { Avatar } from './Avatar';
import { AvatarCropModal } from './AvatarCropModal';

interface EditProfileModalProps {
  profile: ChandoProfile;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    bio: string;
    avatarFile?: CompressedImageResult | null;
    avatarUrl: string;
    hallOfFame: string[];
    boundaryTags: BoundaryTag[];
  }) => Promise<void>;
}

export function EditProfileModal({ profile, onClose, onSave }: EditProfileModalProps) {
  const { t } = useLanguage();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [boundaryTags, setBoundaryTags] = useState<BoundaryTag[]>(profile.boundaryTags ?? []);
  const [avatarFile, setAvatarFile] = useState<CompressedImageResult | null>(null);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const urlToCleanup = avatarFile?.previewUrl;
    return () => {
      if (urlToCleanup && urlToCleanup.startsWith('blob:')) {
        URL.revokeObjectURL(urlToCleanup);
      }
    };
  }, [avatarFile]);

  const toggleBoundaryTag = (tag: BoundaryTag) => {
    setBoundaryTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const getTagLabel = (tag: BoundaryTag) => {
    if (tag === 'noface') return t.tag_noface;
    if (tag === 'nonudity') return t.tag_nonudity;
    return t.tag_noviolence;
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file (JPEG, PNG, or WebP).');
      return;
    }
    setError(null);
    setPendingCropFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave({
        displayName: displayName.trim() || profile.displayName,
        bio: bio.trim().slice(0, 160),
        avatarFile,
        avatarUrl: profile.avatarUrl,
        hallOfFame: profile.hallOfFame,
        boundaryTags,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#0D0F12] border border-[#2F3336] rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2F3336]">
          <h2 className="text-base font-display font-bold text-[#E7E9EA]">{t.editProfile}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit profile"
            className="w-10 h-10 rounded-full hover:bg-[#16181C] text-[#71767B] hover:text-[#E7E9EA] flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Avatar Upload */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar
                src={avatarFile?.previewUrl || profile.avatarUrl}
                name={displayName || profile.username}
                size="lg"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Change avatar photo"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#D4FF2A] text-black flex items-center justify-center shadow hover:opacity-90 transition-opacity"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleAvatarChange}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#E7E9EA] truncate">
                @{profile.username}
              </p>
              <p className="text-xs text-[#71767B]">
                {t.autoCompressedHint}
              </p>
              {rawAvatarFile && (
                <button
                  type="button"
                  onClick={() => setPendingCropFile(rawAvatarFile)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#D4FF2A] hover:underline"
                >
                  <Crop className="w-3 h-3" />
                  {t.cropAvatarTitle}
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="edit-display-name" className="block text-xs font-medium text-[#71767B] mb-1.5">
              {t.displayNameLabel}
            </label>
            <input
              id="edit-display-name"
              type="text"
              required
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-base sm:text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="edit-bio" className="text-xs font-medium text-[#71767B]">
                {t.bioLabel}
              </label>
              <span className="text-xs text-[#71767B] font-mono tabular-nums">
                {bio.length}/160
              </span>
            </div>
            <textarea
              id="edit-bio"
              rows={3}
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-base sm:text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none resize-none"
            />
          </div>

          {/* Allowlisted Boundary Tags (#noface, #nonudity, #noviolence) */}
          <div className="space-y-2">
            <div>
              <span className="block text-xs font-medium text-[#71767B]">
                {t.boundariesLabel}
              </span>
              <p className="text-[11px] text-[#71767B]/80 mt-0.5">
                {t.boundariesHint}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {ALLOWED_BOUNDARY_TAGS.map((tag) => {
                const active = boundaryTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleBoundaryTag(tag)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-colors ${
                      active
                        ? 'border-[#D4FF2A] bg-[#D4FF2A]/15 text-[#D4FF2A] font-semibold'
                        : 'border-[#2F3336] bg-black text-[#71767B] hover:text-[#E7E9EA]'
                    }`}
                  >
                    {getTagLabel(tag)}
                  </button>
                );
              })}
            </div>
          </div>

          {error && <p className="text-xs text-[#F4212E]">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-full border border-[#2F3336] text-sm font-medium text-[#E7E9EA] hover:bg-[#16181C] transition-colors"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#D4FF2A] text-black font-semibold text-sm inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {t.saveChanges}
            </button>
          </div>
        </form>
      </div>

      {pendingCropFile && (
        <AvatarCropModal
          file={pendingCropFile}
          onCancel={() => setPendingCropFile(null)}
          onCropped={(result) => {
            setAvatarFile(result);
            setRawAvatarFile(pendingCropFile);
            setPendingCropFile(null);
          }}
        />
      )}
    </div>
  );
}
