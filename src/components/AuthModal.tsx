import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, Loader2, Mail, RefreshCw, X } from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { useLanguage } from '../i18n/LanguageContext';
import { BoundaryTag } from '../types/chando';
import {
  ALLOWED_BOUNDARY_TAGS,
  normalizeUsername,
  validateUsername,
} from '../utils/gamification';

export function AuthModal() {
  const {
    authModalOpen,
    authModalDefaultMode,
    closeAuthModal,
    firebaseReady,
    needsUsernameSetup,
    needsEmailVerification,
    firebaseUser,
    profiles,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    claimUsername,
    showToast,
  } = useChando();

  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<'signin' | 'signup'>(authModalDefaultMode);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalDefaultMode);
      setError(null);
    }
  }, [authModalOpen, authModalDefaultMode]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Username claim state
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [boundaryTags, setBoundaryTags] = useState<BoundaryTag[]>([]);

  const isVisible = authModalOpen || needsUsernameSetup || needsEmailVerification;
  if (!isVisible) return null;

  const toggleTag = (tag: BoundaryTag) => {
    setBoundaryTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const getTagLabel = (tag: BoundaryTag) => {
    if (tag === 'noface') return t.tag_noface;
    if (tag === 'nonudity') return t.tag_nonudity;
    return t.tag_noviolence;
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signup') {
        await signUpWithEmail(email, password);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeUsername(username);
    const validationErr = validateUsername(cleaned);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const profile = await claimUsername({
        username: cleaned,
        displayName: displayName.trim() || firebaseUser?.displayName || cleaned,
        bio: bio.trim(),
        boundaryTags,
      });

      const currentPathHandle = normalizeUsername(location.pathname.replace(/^\//, ''));
      const isUtilityRoute =
        location.pathname === '/' ||
        location.pathname === '/discover' ||
        location.pathname === '/notifications';
      const isViewingExistingProfile =
        !isUtilityRoute &&
        Boolean(currentPathHandle) &&
        (currentPathHandle === profile.username ||
          profiles.some((p) => p.username === currentPathHandle));

      if (isViewingExistingProfile) {
        if (currentPathHandle !== profile.username) {
          showToast(t.readyToSendAfterClaim, 'success');
        }
      } else {
        navigate(`/${profile.username}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim username.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        if (!needsUsernameSetup && !needsEmailVerification) closeAuthModal();
      }}
    >
      <div
        className="w-full max-w-md bg-[#0D0F12] border border-[#2F3336] rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2F3336]">
          <span className="font-display font-extrabold text-xl text-[#D4FF2A] tracking-tight">
            CHANDO
          </span>
          {!needsUsernameSetup && !needsEmailVerification && (
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close sign in dialog"
              className="w-10 h-10 rounded-full hover:bg-[#16181C] text-[#71767B] hover:text-[#E7E9EA] flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="p-6">
          {/* STEP A: Email Verification Gate */}
          {needsEmailVerification ? (
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-[#16181C] border border-[#2F3336] flex items-center justify-center text-[#D4FF2A]">
                <Mail className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-display font-bold text-[#E7E9EA]">
                {t.verifyEmailTitle}
              </h2>
              <p className="text-sm text-[#71767B] leading-relaxed">
                {t.verifyEmailDescPrefix}{' '}
                <strong className="text-[#E7E9EA]">{firebaseUser?.email}</strong>.{' '}
                {t.verifyEmailDescSuffix}
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={refreshAuthUser}
                  className="min-h-[44px] w-full rounded-full bg-[#D4FF2A] text-black font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                >
                  <RefreshCw className="w-4 h-4" />
                  {t.iVerifiedContinue}
                </button>
                <button
                  type="button"
                  onClick={resendVerificationEmail}
                  className="min-h-[44px] w-full rounded-full border border-[#2F3336] text-[#E7E9EA] font-medium text-sm hover:bg-[#16181C] transition-colors"
                >
                  {t.resendVerification}
                </button>
              </div>
            </div>
          ) : needsUsernameSetup ? (
            /* STEP B: Claim Unique @username */
            <form onSubmit={handleClaimHandle} className="space-y-4">
              <div>
                <h2 className="text-xl font-display font-bold text-[#E7E9EA]">
                  {t.claimYourHandle}
                </h2>
                <p className="mt-1 text-sm text-[#71767B]">
                  {t.claimHandleDesc}
                </p>
              </div>

              <div>
                <label htmlFor="claim-username" className="block text-xs font-medium text-[#71767B] mb-1.5">
                  {t.uniqueUsername}
                </label>
                <div className="flex items-center rounded-xl border border-[#2F3336] bg-black px-3.5 focus-within:border-[#D4FF2A]">
                  <span className="text-[#71767B] font-mono text-sm">@</span>
                  <input
                    id="claim-username"
                    type="text"
                    required
                    maxLength={20}
                    value={username}
                    onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                    placeholder="your_handle"
                    className="w-full py-3 pl-1 bg-transparent text-base sm:text-sm text-[#E7E9EA] font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="claim-displayname" className="block text-xs font-medium text-[#71767B] mb-1.5">
                  {t.displayNameLabel}
                </label>
                <input
                  id="claim-displayname"
                  type="text"
                  required
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={firebaseUser?.displayName || t.displayNameLabel}
                  className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-3 text-base sm:text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="claim-bio" className="text-xs font-medium text-[#71767B]">
                    {t.shortBioLabel}
                  </label>
                  <span className="text-xs text-[#71767B] font-mono tabular-nums">
                    {bio.length}/160
                  </span>
                </div>
                <textarea
                  id="claim-bio"
                  rows={2}
                  maxLength={160}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={t.bioPlaceholder}
                  className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-base sm:text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none resize-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[#71767B] mb-1.5">
                  {t.boundariesLabel}
                </span>
                <div className="flex flex-wrap gap-2">
                  {ALLOWED_BOUNDARY_TAGS.map((tag) => {
                    const active = boundaryTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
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

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] w-full rounded-full bg-[#D4FF2A] text-black font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {t.launchProfile}
              </button>
            </form>
          ) : (
            /* STEP C: Sign In / Sign Up */
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-display font-bold text-[#E7E9EA]">
                  {mode === 'signin' ? t.signInTitle : t.createAccountTitle}
                </h2>
                <p className="mt-1 text-sm text-[#71767B]">
                  {t.authSubtitle}
                </p>
              </div>

              {firebaseReady && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="min-h-[46px] w-full rounded-full bg-white text-black font-semibold text-sm flex items-center justify-center gap-2.5 hover:bg-[#E7E9EA] disabled:opacity-50 transition-colors"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <span className="font-bold text-base">G</span>
                    )}
                    {t.continueWithGoogle}
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#2F3336]" />
                    <span className="text-xs text-[#71767B]">{t.orWithEmail}</span>
                    <div className="h-px flex-1 bg-[#2F3336]" />
                  </div>

                  <form onSubmit={handleEmailSubmit} className="space-y-3">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t.emailPlaceholder}
                      className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-3 text-base sm:text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.passwordPlaceholder}
                      className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-3 text-base sm:text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
                    />
                    {error && <p className="text-xs text-[#F4212E] leading-relaxed">{error}</p>}
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[46px] w-full rounded-full bg-[#D4FF2A] text-black font-bold text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      {mode === 'signin' ? t.signIn : t.createAccountBtn}
                    </button>
                  </form>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setMode(mode === 'signin' ? 'signup' : 'signin');
                        setError(null);
                      }}
                      className="text-xs text-[#71767B] hover:text-[#E7E9EA] transition-colors"
                    >
                      {mode === 'signin' ? t.noAccountLink : t.haveAccountLink}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
