import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Compass,
  Globe,
  LogOut,
  Search,
  User as UserIcon,
} from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { useLanguage } from '../i18n/LanguageContext';
import { getTotalProfileExp, normalizeUsername } from '../utils/gamification';
import { Avatar } from './Avatar';
import { OfficialBadge, RankBadge } from './RankBadge';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    currentProfile,
    profiles,
    unreadNotificationsCount,
    isDemoMode,
    firebaseReady,
    openAuthModal,
    switchDemoPersona,
    exitDemoMode,
    signOut,
    toast,
  } = useChando();

  const { lang, toggleLang, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [jumpHandle, setJumpHandle] = useState('');

  const myProfilePath = currentProfile ? `/${currentProfile.username}` : '/';
  const isDiscoverActive = location.pathname === '/' || location.pathname === '/discover';
  const isNotificationsActive = location.pathname === '/notifications';
  const isMyProfileActive =
    Boolean(currentProfile) && location.pathname === `/${currentProfile?.username}`;

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeUsername(jumpHandle);
    if (!cleaned) return;
    setJumpHandle('');
    navigate(`/${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-black text-[#E7E9EA]">
      {/* Mobile Compact Top Header (52px height) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] bg-black/90 backdrop-blur-md border-b border-[#2F3336] px-4 flex items-center justify-between gap-3">
        <Link
          to="/"
          className="font-display font-extrabold text-xl tracking-tight text-[#D4FF2A] whitespace-nowrap shrink-0"
        >
          CHANDO
        </Link>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={lang === 'th' ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย'}
            className="min-h-[34px] px-2.5 py-1 rounded-full border border-[#2F3336] bg-[#0D0F12] text-[11px] font-semibold text-[#E7E9EA] hover:border-[#D4FF2A]/70 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <Globe className="w-3 h-3 text-[#D4FF2A]" />
            <span>{t.langToggleLabel}</span>
          </button>

          {currentProfile ? (
            <Link
              to={`/${currentProfile.username}`}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-2 rounded-full hover:bg-[#16181C] transition-colors"
            >
              <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="xs" />
              <span className="text-xs font-mono text-[#E7E9EA] truncate max-w-[100px]">
                @{currentProfile.username}
              </span>
              <OfficialBadge username={currentProfile.username} size="sm" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#D4FF2A] text-black font-semibold text-xs whitespace-nowrap shrink-0"
            >
              {t.signIn}
            </button>
          )}
        </div>
      </header>

      {/* Desktop 3-Column X.com Inspired Shell (Centered 600px Main Feed Rail) */}
      <div className="max-w-[1200px] mx-auto flex justify-center">
        {/* LEFT SIDEBAR (Desktop) */}
        <aside className="hidden lg:flex flex-col justify-between w-[240px] shrink-0 sticky top-0 h-screen px-4 py-5">
          <div className="space-y-6">
            <div className="flex items-center justify-between px-3">
              <Link
                to="/"
                className="font-display font-extrabold text-2xl tracking-tight text-[#D4FF2A] whitespace-nowrap"
              >
                CHANDO
              </Link>
              <button
                type="button"
                onClick={toggleLang}
                aria-label={lang === 'th' ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย'}
                className="px-2.5 py-1 rounded-full border border-[#2F3336] bg-[#0D0F12] text-[11px] font-semibold text-[#E7E9EA] hover:border-[#D4FF2A]/70 inline-flex items-center gap-1 transition-colors"
              >
                <Globe className="w-3 h-3 text-[#D4FF2A]" />
                <span>{t.langToggleLabel}</span>
              </button>
            </div>

            <nav className="space-y-1" aria-label="Primary navigation">
              <Link
                to="/"
                className={`flex items-center gap-3.5 px-3 py-3 rounded-full text-[15px] transition-colors whitespace-nowrap ${
                  isDiscoverActive
                    ? 'font-bold text-[#E7E9EA] bg-[#16181C]'
                    : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
                }`}
              >
                <Compass className="w-5 h-5 shrink-0" />
                <span>{t.navDiscover}</span>
              </Link>

              <button
                type="button"
                onClick={() => (currentProfile ? navigate(myProfilePath) : openAuthModal())}
                className={`w-full flex items-center gap-3.5 px-3 py-3 rounded-full text-[15px] transition-colors whitespace-nowrap text-left ${
                  isMyProfileActive
                    ? 'font-bold text-[#E7E9EA] bg-[#16181C]'
                    : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
                }`}
              >
                <UserIcon className="w-5 h-5 shrink-0" />
                <span>{t.navMyProfile}</span>
              </button>

              <Link
                to="/notifications"
                className={`flex items-center justify-between px-3 py-3 rounded-full text-[15px] transition-colors whitespace-nowrap ${
                  isNotificationsActive
                    ? 'font-bold text-[#E7E9EA] bg-[#16181C]'
                    : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
                }`}
              >
                <span className="flex items-center gap-3.5">
                  <Bell className="w-5 h-5 shrink-0" />
                  <span>{t.navAlerts}</span>
                </span>
                {unreadNotificationsCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D4FF2A] text-black font-mono text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </Link>
            </nav>

            {!currentProfile && (
              <button
                type="button"
                onClick={openAuthModal}
                className="w-full min-h-[46px] rounded-full bg-[#D4FF2A] text-black font-bold text-sm hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                {t.claimHandle}
              </button>
            )}
          </div>

          {/* Account Footer */}
          {currentProfile && (
            <div className="pt-4 border-t border-[#2F3336] space-y-3">
              {isDemoMode && (
                <div className="rounded-2xl border border-[#2F3336] bg-[#0D0F12] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#D4FF2A]">
                      {t.sandboxSwitcher}
                    </span>
                    {firebaseReady && (
                      <button
                        type="button"
                        onClick={exitDemoMode}
                        className="text-[11px] text-[#71767B] hover:text-[#E7E9EA] underline"
                      >
                        {t.liveLabel}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => switchDemoPersona('demo_pleng')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-mono truncate transition-colors ${
                        currentProfile.uid === 'demo_pleng'
                          ? 'bg-[#D4FF2A] text-black font-semibold'
                          : 'bg-black text-[#71767B] hover:text-[#E7E9EA] border border-[#2F3336]'
                      }`}
                    >
                      @pleng_draws
                    </button>
                    <button
                      type="button"
                      onClick={() => switchDemoPersona('demo_kenji')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-mono truncate transition-colors ${
                        currentProfile.uid === 'demo_kenji'
                          ? 'bg-[#D4FF2A] text-black font-semibold'
                          : 'bg-black text-[#71767B] hover:text-[#E7E9EA] border border-[#2F3336]'
                      }`}
                    >
                      @kenji_cooks
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 px-1">
                <Link to={`/${currentProfile.username}`} className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    src={currentProfile.avatarUrl}
                    name={currentProfile.displayName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#E7E9EA] truncate flex items-center gap-1">
                      <span className="truncate">{currentProfile.displayName}</span>
                      <OfficialBadge username={currentProfile.username} size="sm" />
                    </p>
                    <p className="text-xs text-[#71767B] font-mono truncate">
                      @{currentProfile.username}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  aria-label={t.signOut}
                  title={t.signOut}
                  className="w-9 h-9 rounded-full hover:bg-[#16181C] text-[#71767B] hover:text-[#E7E9EA] flex items-center justify-center shrink-0 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* CENTER SINGLE-COLUMN FEED (Max-Width 600px, X.com Signature Rail) */}
        <main className="w-full max-w-[600px] min-h-screen sm:border-x border-[#2F3336] pb-20 lg:pb-10">
          {/* Mobile Sandbox Persona Switcher Bar */}
          {isDemoMode && currentProfile && (
            <div className="lg:hidden px-4 py-2 border-b border-[#2F3336] bg-[#0D0F12] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#71767B] whitespace-nowrap">{t.sandboxShort}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => switchDemoPersona('demo_pleng')}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] ${
                    currentProfile.uid === 'demo_pleng'
                      ? 'bg-[#D4FF2A] text-black font-semibold'
                      : 'bg-black text-[#E7E9EA] border border-[#2F3336]'
                  }`}
                >
                  @pleng_draws
                </button>
                <button
                  type="button"
                  onClick={() => switchDemoPersona('demo_kenji')}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] ${
                    currentProfile.uid === 'demo_kenji'
                      ? 'bg-[#D4FF2A] text-black font-semibold'
                      : 'bg-black text-[#E7E9EA] border border-[#2F3336]'
                  }`}
                >
                  @kenji_cooks
                </button>
              </div>
            </div>
          )}
          {children}
        </main>

        {/* RIGHT UTILITY RAIL (Desktop XL) */}
        <aside className="hidden xl:block w-[290px] shrink-0 sticky top-0 h-screen px-5 py-5 space-y-6 overflow-y-auto">
          <form onSubmit={handleJumpSubmit} className="relative">
            <Search className="w-4 h-4 text-[#71767B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={jumpHandle}
              onChange={(e) => setJumpHandle(e.target.value)}
              placeholder={t.jumpPlaceholder}
              aria-label={t.jumpPlaceholder}
              className="w-full rounded-full bg-[#16181C] border border-[#2F3336] pl-10 pr-4 py-2.5 text-base sm:text-sm text-[#E7E9EA] placeholder:text-[#71767B] focus:border-[#D4FF2A] focus:outline-none"
            />
          </form>

          {/* How CHANDO Works */}
          <div className="rounded-2xl border border-[#2F3336] bg-[#0D0F12] p-4 space-y-2.5">
            <h2 className="font-display font-bold text-sm text-[#E7E9EA]">
              {t.rulebookTitle}
            </h2>
            <ul className="space-y-2 text-xs text-[#71767B] leading-relaxed">
              <li>
                <strong className="text-[#E7E9EA]">{t.rule1Title}</strong> {t.rule1Body}
              </li>
              <li>
                <strong className="text-[#E7E9EA]">{t.rule2Title}</strong> {t.rule2Body}
              </li>
              <li>
                <strong className="text-[#E7E9EA]">{t.rule3Title}</strong> {t.rule3Body}
              </li>
            </ul>
          </div>

          {/* Active Doers */}
          <div className="rounded-2xl border border-[#2F3336] bg-[#0D0F12] p-4 space-y-3">
            <h2 className="font-display font-bold text-sm text-[#E7E9EA]">
              {t.activeDoers}
            </h2>
            <div className="space-y-3">
              {profiles.slice(0, 5).map((p) => (
                <Link
                  key={p.uid}
                  to={`/${p.username}`}
                  className="flex items-center gap-2.5 group"
                >
                  <Avatar src={p.avatarUrl} name={p.displayName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#E7E9EA] group-hover:text-[#D4FF2A] truncate transition-colors flex items-center gap-1">
                      <span className="truncate">{p.displayName}</span>
                      <OfficialBadge username={p.username} size="sm" />
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-[#71767B]">
                      <span className="font-mono truncate">@{p.username}</span>
                    </div>
                  </div>
                  <RankBadge exp={getTotalProfileExp(p)} />
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (3 tabs: Discover, Profile, Alerts) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-black/95 backdrop-blur-md border-t border-[#2F3336] pb-safe"
      >
        <div className="grid grid-cols-3 h-[56px] max-w-[600px] mx-auto">
          <Link
            to="/"
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
              isDiscoverActive ? 'text-[#D4FF2A]' : 'text-[#71767B]'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span className="text-[10px] font-medium">{t.navDiscover}</span>
          </Link>

          <button
            type="button"
            onClick={() => (currentProfile ? navigate(myProfilePath) : openAuthModal())}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
              isMyProfileActive ? 'text-[#D4FF2A]' : 'text-[#71767B]'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            <span className="text-[10px] font-medium">{t.navProfile}</span>
          </button>

          <Link
            to="/notifications"
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
              isNotificationsActive ? 'text-[#D4FF2A]' : 'text-[#71767B]'
            }`}
          >
            <div className="relative">
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#D4FF2A] text-black font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium">{t.navAlerts}</span>
          </Link>
        </div>
      </nav>

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full border text-xs font-semibold shadow-xl whitespace-nowrap max-w-[92vw] truncate"
          style={{
            backgroundColor:
              toast.tone === 'error'
                ? '#2B0D10'
                : toast.tone === 'success'
                ? '#0D1E17'
                : '#16181C',
            borderColor:
              toast.tone === 'error'
                ? '#F4212E'
                : toast.tone === 'success'
                ? '#00BA7C'
                : '#2F3336',
            color: '#E7E9EA',
          }}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
