import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Camera,
  Check,
  CheckCheck,
  ChevronRight,
  Heart,
  Loader2,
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
import { ChandoNotification, NotificationType } from '../types/chando';
import { OfficialBadge } from '../components/RankBadge';

type NotificationFilterTab = 'all' | 'commands' | 'likes' | 'followers';

const COMMAND_NOTIFICATION_TYPES = new Set<NotificationType>([
  'new_command',
  'command_accepted',
  'command_declined',
  'proof_uploaded',
  'proof_approved',
  'proof_rejected',
]);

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
    case 'proof_liked':
      return <Heart className="w-4 h-4 text-[#F91880]" />;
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
    resolveNotificationTarget,
  } = useChando();

  const { t } = useLanguage();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<NotificationFilterTab>('all');
  const [openingId, setOpeningId] = useState<string | null>(null);

  const handleOpenNotification = async (ntf: ChandoNotification) => {
    if (openingId) return;
    setOpeningId(ntf.id);
    if (!ntf.read) {
      markNotificationAsRead(ntf.id).catch(() => {
        // Non-fatal: still navigate to target
      });
    }
    try {
      const targetUrl = await resolveNotificationTarget(ntf);
      navigate(targetUrl);
    } finally {
      setOpeningId(null);
    }
  };

  const counts = useMemo(() => {
    let commands = 0;
    let likes = 0;
    let followers = 0;
    for (const n of notifications) {
      if (COMMAND_NOTIFICATION_TYPES.has(n.type)) commands += 1;
      else if (n.type === 'proof_liked') likes += 1;
      else if (n.type === 'new_follower') followers += 1;
    }
    return {
      all: notifications.length,
      commands,
      likes,
      followers,
    };
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    switch (activeTab) {
      case 'commands':
        return notifications.filter((n) => COMMAND_NOTIFICATION_TYPES.has(n.type));
      case 'likes':
        return notifications.filter((n) => n.type === 'proof_liked');
      case 'followers':
        return notifications.filter((n) => n.type === 'new_follower');
      case 'all':
      default:
        return notifications;
    }
  }, [notifications, activeTab]);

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

  const emptyMessage =
    activeTab === 'commands'
      ? t.notifEmptyCommands
      : activeTab === 'likes'
      ? t.notifEmptyLikes
      : activeTab === 'followers'
      ? t.notifEmptyFollowers
      : t.noAlertsYet;

  return (
    <div>
      <div className="sticky top-[52px] lg:top-0 z-20 bg-black/95 backdrop-blur-md">
        <header className="border-b border-[#2F3336] px-4 py-3.5 flex items-center justify-between gap-4">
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

        <div
          role="tablist"
          aria-label="Notification category filter"
          className="flex overflow-x-auto no-scrollbar border-b border-[#2F3336]"
        >
          {(
            [
              { id: 'all', label: t.notifTabAll, count: counts.all },
              { id: 'commands', label: t.notifTabCommands, count: counts.commands },
              { id: 'likes', label: t.notifTabLikes, count: counts.likes },
              { id: 'followers', label: t.notifTabFollowers, count: counts.followers },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex-1 min-w-fit min-h-[46px] px-3 flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors whitespace-nowrap ${
                  active
                    ? 'font-bold text-[#E7E9EA]'
                    : 'font-medium text-[#71767B] hover:text-[#E7E9EA] hover:bg-[#0D0F12]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-xs font-mono tabular-nums text-[#71767B]">
                  {tab.count}
                </span>
                {active && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[3px] rounded-full bg-[#D4FF2A]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {filteredNotifications.length === 0 ? (
        <div className="px-6 py-16 text-center text-sm text-[#71767B] max-w-sm mx-auto">
          {emptyMessage}
        </div>
      ) : (
        <div>
          {filteredNotifications.map((ntf) => {
            const isOpening = openingId === ntf.id;
            return (
              <div
                key={ntf.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenNotification(ntf)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenNotification(ntf);
                  }
                }}
                className={`px-4 py-4 border-b border-[#2F3336] flex items-start gap-3.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4FF2A] ${
                  ntf.read ? 'bg-black hover:bg-[#0D0F12]/60' : 'bg-[#0D0F12] hover:bg-[#16181C]/70'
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

                <div className="self-center shrink-0 text-[#71767B]">
                  {isOpening ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#D4FF2A]" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
