import type { TriageLevel } from '../types';

export function TriageBadge({ level }: { level: TriageLevel }) {
  const styles: Record<TriageLevel, string> = {
    CRITICAL: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    HIGH: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    MODERATE: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    LOW: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[level]}`}
    >
      {level}
    </span>
  );
}

export function BiomarkerBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    CRITICAL: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    HIGH: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    LOW: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    NORMAL: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${
        styles[status] || styles.NORMAL
      }`}
    >
      {status}
    </span>
  );
}
