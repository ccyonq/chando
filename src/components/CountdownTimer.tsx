import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatCountdown } from '../utils/gamification';

export function CountdownTimer({ deadlineAt }: { deadlineAt: number | null }) {
  const { t } = useLanguage();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { label, expired, urgent } = formatCountdown(deadlineAt, now);

  return (
    <div
      className={`inline-flex items-center gap-1.5 text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
        expired
          ? 'text-[#F4212E]'
          : urgent
          ? 'text-amber-400'
          : 'text-[#D4FF2A]'
      }`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{expired ? t.windowExpired : `${label} ${t.timeLeftSuffix}`}</span>
    </div>
  );
}
