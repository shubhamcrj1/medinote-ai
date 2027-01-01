import { ArrowDownRight, ArrowRight, ArrowUpRight, TrendingUp } from 'lucide-react';
import type { BiomarkerTrendSeries } from '../types';

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) {
    return (
      <div className="h-8 flex items-center text-[10px] text-slate-400">
        Upload another lab to plot trend
      </div>
    );
  }
  const w = 140;
  const h = 34;
  const pad = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lastPt = coords[coords.length - 1].split(',');
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
      <circle cx={lastPt[0]} cy={lastPt[1]} r="3.2" fill={color} />
    </svg>
  );
}

export function BiomarkerTrends({ trends }: { trends: BiomarkerTrendSeries[] }) {
  if (!trends || trends.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <TrendingUp className="w-4 h-4 text-teal-600" />
          Longitudinal Biomarker Trends
        </div>
        <span className="text-[11px] font-medium text-slate-400">
          {trends.length} tracked markers
        </span>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {trends.slice(0, 6).map((t) => {
          const stroke =
            t.latestStatus === 'CRITICAL'
              ? '#e11d48'
              : t.latestStatus === 'HIGH' || t.latestStatus === 'LOW'
              ? '#d97706'
              : '#0d9488';

          return (
            <div
              key={t.name}
              className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{t.name}</div>
                  <div className="text-[10px] text-slate-400">Ref: {t.referenceRange}</div>
                </div>
                {t.deltaPct != null && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      t.direction === 'RISING'
                        ? 'bg-rose-50 text-rose-700'
                        : t.direction === 'FALLING'
                        ? 'bg-teal-50 text-teal-700'
                        : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {t.direction === 'RISING' && <ArrowUpRight className="w-2.5 h-2.5" />}
                    {t.direction === 'FALLING' && <ArrowDownRight className="w-2.5 h-2.5" />}
                    {t.direction === 'STABLE' && <ArrowRight className="w-2.5 h-2.5" />}
                    {t.deltaPct > 0 ? `+${t.deltaPct}%` : `${t.deltaPct}%`}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-slate-900">{t.latestValue}</span>
                <span className="text-[11px] text-slate-500">{t.unit}</span>
              </div>

              <Sparkline values={t.points.map((p) => p.value)} color={stroke} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
