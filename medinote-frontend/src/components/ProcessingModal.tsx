import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react';

export interface ProcessStep {
  label: string;
  thresholdPct: number;
}

interface Props {
  open: boolean;
  title: string;
  progressPct: number;
  steps: ProcessStep[];
  flavorTexts: string[];
}

export function ProcessingModal({ open, title, progressPct, steps, flavorTexts }: Props) {
  const [flavorIdx, setFlavorIdx] = useState(0);

  useEffect(() => {
    if (!open || flavorTexts.length <= 1) return;
    const id = setInterval(() => {
      setFlavorIdx((prev) => (prev + 1) % flavorTexts.length);
    }, 2400);
    return () => clearInterval(id);
  }, [open, flavorTexts]);

  if (!open) return null;

  const clampedPct = Math.max(4, Math.min(100, Math.round(progressPct)));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-busy="true"
    >
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-teal-600 flex items-center justify-center text-white shadow-sm">
              <Sparkles className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              <p className="text-[11px] text-slate-500">Please wait — locking navigation until complete</p>
            </div>
          </div>
          <span className="text-lg font-bold text-teal-700 tabular-nums">{clampedPct}%</span>
        </div>

        {/* Smooth Percentage Bar */}
        <div className="space-y-2">
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-500 ease-out"
              style={{ width: `${clampedPct}%` }}
            />
          </div>
          <p className="text-xs text-teal-800 bg-teal-50/80 border border-teal-200/70 rounded-xl px-3 py-2 font-medium min-h-[36px] flex items-center">
            {flavorTexts[flavorIdx]}
          </p>
        </div>

        {/* Clear Step-by-Step Checklist */}
        <div className="space-y-2 pt-1">
          {steps.map((step, idx) => {
            const done = clampedPct >= step.thresholdPct;
            const active =
              !done && (idx === 0 || clampedPct >= steps[idx - 1].thresholdPct);
            return (
              <div
                key={step.label}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition ${
                  done
                    ? 'bg-emerald-50/70 text-emerald-900 font-semibold'
                    : active
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'bg-slate-50 text-slate-400'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : active ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-400 shrink-0" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
                )}
                <span>{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
