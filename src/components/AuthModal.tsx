import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Mail, Play, RefreshCw, X } from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { BoundaryTag, PRESET_BOUNDARY_TAGS } from '../types/chando';
import { normalizeUsername, validateUsername } from '../utils/gamification';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    firebaseReady,
    needsUsernameSetup,
    needsEmailVerification,
    firebaseUser,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    claimUsername,
    enterDemoMode,
  } = useChando();

  const navigate = useNavigate();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Username claim state
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [selectedTags, setSelectedTags] = useState<BoundaryTag[]>(['#Silly', '#PG13Only']);

  const isVisible = authModalOpen || needsUsernameSetup || needsEmailVerification;
  if (!isVisible) return null;

  const toggleTag = (tag: BoundaryTag) => {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 5) return prev;
      return [...prev, tag];
    });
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
        boundaryTags: selectedTags,
      });
      navigate(`/${profile.username}`);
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
            Chando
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
          {/* STEP A: Email Verification Gate (for Email/Password Sign-Up) */}
          {needsEmailVerification ? (
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-[#16181C] border border-[#2F3336] flex items-center justify-center text-[#D4FF2A]">
                <Mail className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-display font-bold text-[#E7E9EA]">
                Verify your email
              </h2>
              <p className="text-sm text-[#71767B] leading-relaxed">
                We sent a verification link to <strong className="text-[#E7E9EA]">{firebaseUser?.email}</strong>.
                Chando requires verified accounts to prevent spam commands and EXP manipulation.
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={refreshAuthUser}
                  className="min-h-[44px] w-full rounded-full bg-[#D4FF2A] text-black font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                >
                  <RefreshCw className="w-4 h-4" />
                  I verified — Continue
                </button>
                <button
                  type="button"
                  onClick={resendVerificationEmail}
                  className="min-h-[44px] w-full rounded-full border border-[#2F3336] text-[#E7E9EA] font-medium text-sm hover:bg-[#16181C] transition-colors"
                >
                  Resend verification email
                </button>
              </div>
            </div>
          ) : needsUsernameSetup ? (
            /* STEP B: Claim Unique @username */
            <form onSubmit={handleClaimHandle} className="space-y-4">
              <div>
                <h2 className="text-xl font-display font-bold text-[#E7E9EA]">
                  Claim your @handle
                </h2>
                <p className="mt-1 text-sm text-[#71767B]">
                  Your profile link will be shareable everywhere. Visitors command you; you reply with proof photos only.
                </p>
              </div>

              <div>
                <label htmlFor="claim-username" className="block text-xs font-medium text-[#71767B] mb-1.5">
                  Unique Username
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
                    className="w-full py-3 pl-1 bg-transparent text-sm text-[#E7E9EA] font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="claim-displayname" className="block text-xs font-medium text-[#71767B] mb-1.5">
                  Display Name
                </label>
                <input
                  id="claim-displayname"
                  type="text"
                  required
                  maxLength={50}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={firebaseUser?.displayName || 'Your Name'}
                  className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-3 text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="claim-bio" className="text-xs font-medium text-[#71767B]">
                    Short Bio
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
                  placeholder="Tell visitors what kind of dares you love doing..."
                  className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-2.5 text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#71767B]">
                    Boundary Tags (pick up to 5)
                  </span>
                  <span className="text-xs text-[#71767B] font-mono tabular-nums">
                    {selectedTags.length}/5
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_BOUNDARY_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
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

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] w-full rounded-full bg-[#D4FF2A] text-black font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Launch My Profile
              </button>
            </form>
          ) : (
            /* STEP C: Sign In / Sign Up / Instant Sandbox Mode */
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-display font-bold text-[#E7E9EA]">
                  {mode === 'signin' ? 'Sign in to Chando' : 'Create your Chando account'}
                </h2>
                <p className="mt-1 text-sm text-[#71767B]">
                  Claim your unique @handle or command other creators.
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
                    Continue with Google
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#2F3336]" />
                    <span className="text-xs text-[#71767B]">or with email</span>
                    <div className="h-px flex-1 bg-[#2F3336]" />
                  </div>

                  <form onSubmit={handleEmailSubmit} className="space-y-3">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-3 text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password (min 6 characters)"
                      className="w-full rounded-xl border border-[#2F3336] bg-black px-3.5 py-3 text-sm text-[#E7E9EA] focus:border-[#D4FF2A] focus:outline-none"
                    />
                    {error && <p className="text-xs text-[#F4212E] leading-relaxed">{error}</p>}
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[46px] w-full rounded-full bg-[#D4FF2A] text-black font-bold text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      {mode === 'signin' ? 'Sign In' : 'Create Account'}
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
                      {mode === 'signin'
                        ? "Don't have an account? Create one"
                        : 'Already have an account? Sign in'}
                    </button>
                  </div>
                </>
              )}

              <div className="pt-4 border-t border-[#2F3336]">
                <button
                  type="button"
                  onClick={() => enterDemoMode('demo_pleng')}
                  className="min-h-[44px] w-full rounded-full border border-[#2F3336] bg-[#16181C] hover:border-[#D4FF2A]/70 text-[#E7E9EA] font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 text-[#D4FF2A]" />
                  Try Interactive Sandbox Mode
                </button>
                <p className="mt-2 text-[11px] text-[#71767B] text-center">
                  Test both owner & visitor workflows instantly with switchable demo accounts.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
