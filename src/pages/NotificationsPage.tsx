import { Link } from 'react-router-dom';
import {
  Bell,
  Camera,
  Check,
  CheckCheck,
  MessageSquarePlus,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { useChando } from '../context/ChandoContext';
import { useLanguage } from '../i18n/LanguageContext';
import { formatRelativeTime } from '../utils/gamification';
import { NotificationType } from '../types/chando';
import { OfficialBadge } from '../components/RankBadge';

function NotificationIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case 'new_command':
      return <MessageSquarePlus className="w-4 h-4 text-[#D4FF2A]" />;
    case 'command_accepted':
      return <Check className="w-4 h-4 text-[#00BA7C]" />;
    case 'command_declined':
      return <X className="w-4 h-4 text-[#F4212E]" />;
    case 'proof_uploaded':
      return <Camera className="w-4 h-4 text-[#D4FF2A]" />;
    case 'proof_approved':
      return <ShieldCheck className="w-4 h-4 text-[#00BA7C]" />;
    case 'proof_rejected':
      return <ShieldAlert className="w-4 h-4 text-[#F4212E]" />;
    case 'level_up':
      return <Trophy className="w-4 h-4 text-amber-400" />;
    case 'new_follower':
      return <UserPlus className="w-4 h-4 text-[#D4FF2A]" />;
  }
}

export function NotificationsPage() {
  const {
    currentProfile,
    notifications,
    unreadNotificationsCount,
    openAuthModal,
    markNotificationAsRead,
    markAllNotificationsAsRead,
  } = useChando();

  const { t } = useLanguage();

  if (!currentProfile) {
    return (
      <div className="px-6 py-20 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl border border-[#2F3336] bg-[#0D0F12] flex items-center justify-center mx-auto text-[#71767B]">
          <Bell className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-display font-bold text-[#E7E9EA]">
          {t.signInAlertsTitle}
        </h1>
        <p className="text-sm text-[#71767B] max-w-xs mx-auto">
          {t.signInAlertsDesc}
        </p>
        <button
          type="button"
          onClick={() => openAuthModal()}
          className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#D4FF2A] text-black font-bold text-sm"
        >
          {t.signIn}
        </button>
      </div>
    );
  }

  return (
    <div>
      <header className="sticky top-[52px] lg:top-0 z-20 bg-black/90 backdrop-blur-md border-b border-[#2F3336] px-4 py-3.5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-display font-bold text-[#E7E9EA]">
            {t.notificationsTitle}
          </h1>
          <p className="text-xs text-[#71767B] font-mono tabular-nums">
            {unreadNotificationsCount} {t.unreadSuffix}
          </p>
        </div>

        {unreadNotificationsCount > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsAsRead}
            className="min-h-[40px] px-3.5 py-1.5 rounded-full border border-[#2F3336] text-xs font-medium text-[#E7E9EA] hover:bg-[#16181C] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <CheckCheck className="w-4 h-4 text-[#D4FF2A]" />
            {t.markAllRead}
          </button>
        )}
      </header>

      {notifications.length === 0 ? (
        <div className="px-6 py-16 text-center text-sm text-[#71767B]">
          {t.noAlertsYet}
        </div>
      ) : (
        <div>
          {notifications.map((ntf) => (
            <div
              key={ntf.id}
              onClick={() => !ntf.read && markNotificationAsRead(ntf.id)}
              className={`px-4 py-4 border-b border-[#2F3336] flex items-start gap-3.5 cursor-pointer transition-colors ${
                ntf.read ? 'bg-black hover:bg-[#0D0F12]/40' : 'bg-[#0D0F12] hover:bg-[#16181C]/60'
              }`}
            >
              <div className="w-9 h-9 rounded-full border border-[#2F3336] bg-black flex items-center justify-center shrink-0 mt-0.5">
                <NotificationIcon type={ntf.type} />
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-[#E7E9EA] font-medium leading-snug">
                    {ntf.type === 'proof_rejected'
                      ? t.proofRejectedNotif
                      : ntf.type === 'proof_approved'
                      ? t.proofApprovedNotif
                      : ntf.message}
                  </p>
                  <span className="text-xs text-[#71767B] font-mono tabular-nums shrink-0">
                    {formatRelativeTime(ntf.createdAt)}
                  </span>
                </div>
                {ntf.type !== 'new_follower' && ntf.commandText && (
                  <p className="text-xs text-[#71767B] line-clamp-2">
                    “{ntf.commandText}”
                  </p>
                )}
                <div className="pt-1 flex items-center gap-3 text-xs">
                  <Link
                    to={`/${ntf.actorUsername}`}
                    className="text-[#D4FF2A] hover:underline font-mono inline-flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span>@{ntf.actorUsername}</span>
                    <OfficialBadge username={ntf.actorUsername} size="sm" />
                  </Link>
                  {!ntf.read && (
                    <span className="text-[#71767B]">{t.unreadClickDismiss}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
