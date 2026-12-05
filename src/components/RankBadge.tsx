import { Award, Check, Crown, Flame, ShieldCheck, Star, Zap } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { calculateLevelProgress, isOfficialProfile, isTopCommander } from '../utils/gamification';

export function OfficialBadge({
  username,
  size = 'md',
}: {
  username?: string | null;
  size?: 'sm' | 'md';
}) {
  if (!isOfficialProfile(username)) return null;
  const dims = size === 'sm' ? 'w-3.5 h-3.5' : 'w-[18px] h-[18px]';
  const iconDims = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  return (
    <span
      className={`inline-flex items-center justify-center ${dims} rounded-full bg-[#D4FF2A] text-black shrink-0 align-middle`}
      title="Official CHANDO Account"
      aria-label="Official CHANDO Account"
    >
      <Check className={`${iconDims} stroke-[3]`} />
    </span>
  );
}

export function RankBadge({ exp }: { exp: number }) {
  const { level, rank } = calculateLevelProgress(exp);

  const Icon =
    level >= 50
      ? Crown
      : level >= 20
      ? ShieldCheck
      : level >= 10
      ? Flame
      : level >= 5
      ? Zap
      : Star;

  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
      style={{ color: rank.accentHex }}
      title={`Level ${level} · ${rank.name} (${exp} EXP)`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="font-mono tabular-nums">Lv.{level}</span>
      <span>{rank.name}</span>
    </span>
  );
}

export function TopCommanderBadge({ commanderExp }: { commanderExp: number }) {
  const { t } = useLanguage();
  if (!isTopCommander(commanderExp)) return null;

  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold text-[#D4FF2A] whitespace-nowrap shrink-0"
      title={`${t.topCommander} (${commanderExp} Commander EXP)`}
    >
      <Award className="w-3.5 h-3.5 shrink-0" />
      <span>{t.topCommander}</span>
    </span>
  );
}
