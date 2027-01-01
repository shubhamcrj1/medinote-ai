import type { TriageLevel } from '../types';

export function TriageBadge({ level }: { level: TriageLevel }) {
  const styles: Record<TriageLevel, string> = {
    CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',
    HIGH: 'bg-amber-50 text-amber-700 border-amber-200',
    MODERATE: 'bg-sky-50 text-sky-700 border-sky-200',
    LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };

  const dots: Record<TriageLevel, string> = {
    CRITICAL: 'bg-rose-500',
    HIGH: 'bg-amber-500',
    MODERATE: 'bg-sky-500',
    LOW: 'bg-emerald-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${styles[level]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dots[level]}`} />
      {level}
    </span>
  );
}

export function BiomarkerBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',
    HIGH: 'bg-amber-50 text-amber-700 border-amber-200',
    LOW: 'bg-sky-50 text-sky-700 border-sky-200',
    NORMAL: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
        styles[status] || styles.NORMAL
      }`}
    >
      {status}
    </span>
  );
}
