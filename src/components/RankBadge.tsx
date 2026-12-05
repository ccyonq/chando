import { Award, Crown, Flame, ShieldCheck, Star, Zap } from 'lucide-react';
import { calculateLevelProgress, isTopCommander } from '../utils/gamification';

export function RankBadge({ ownerExp }: { ownerExp: number }) {
  const { level, rank } = calculateLevelProgress(ownerExp);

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
      title={`Level ${level} · ${rank.name} (${ownerExp} Owner EXP)`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="font-mono tabular-nums">Lv.{level}</span>
      <span>{rank.name}</span>
    </span>
  );
}

export function TopCommanderBadge({ commanderExp }: { commanderExp: number }) {
  if (!isTopCommander(commanderExp)) return null;

  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold text-[#D4FF2A] whitespace-nowrap shrink-0"
      title={`Top Commander (${commanderExp} Commander EXP)`}
    >
      <Award className="w-3.5 h-3.5 shrink-0" />
      <span>Top Commander</span>
    </span>
  );
}
