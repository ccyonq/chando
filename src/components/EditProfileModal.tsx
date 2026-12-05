import React, { useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { BoundaryTag, ChandoProfile, PRESET_BOUNDARY_TAGS } from '../types/chando';
import { compressImageUnder300KB, CompressedImageResult } from '../utils/imageCompressor';
import { Avatar } from './Avatar';

interface EditProfileModalProps {
  profile: ChandoProfile;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    bio: string;
    avatarFile?: CompressedImageResult | null;
    avatarUrl: string;
    boundaryTags: BoundaryTag[];
    hallOfFame: string[];
  }) => Promise<void>;
}

export function EditProfileModal({ profile, onClose, onSave }: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [boundaryTags, setBoundaryTags] = useState<BoundaryTag[]>(profile.boundaryTags);
  const [avatarFile, setAvatarFile] = useState<CompressedImageResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggleTag = (tag: BoundaryTag) => {
    setBoundaryTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 5) return prev;
      return [...prev, tag];
    });
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageUnder300KB(file, 512);
      setAvatarFile(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not optimize avatar image.');
    }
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
        boundaryTags,
        hallOfFame: profile.hallOfFame,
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
          <h2 className="text-base font-display font-bold text-[#E7E9EA]">Edit Profile</h2>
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
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#E7E9EA] truncate">
                @{profile.username}
              </p>
              <p className="text-xs text-[#71767B]">
                Auto-compressed under 300KB on upload
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="edit-display-name" className="block text-xs font-medium text-[#71767B] mb-1.5">
              Display Name
            </label>
            <input
              id="edit-display-name"
              type="text"
              required
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="edit-bio" className="text-xs font-medium text-[#71767B]">
                Bio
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
              className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none resize-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#71767B]">
                Boundary Tags (max 5)
              </span>
              <span className="text-xs text-[#71767B] font-mono tabular-nums">
                {boundaryTags.length}/5
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_BOUNDARY_TAGS.map((tag) => {
                const active = boundaryTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#D4FF2A] text-black border-[#D4FF2A]'
                        : 'bg-black text-[#E7E9EA] border-[#2F3336] hover:border-[#71767B]'
                    }`}
                  >
                    {tag}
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#D4FF2A] text-black font-semibold text-sm inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
