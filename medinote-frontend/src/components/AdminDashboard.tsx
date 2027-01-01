import { useEffect, useState } from 'react';
import { Activity, Download, Search, ShieldCheck, Zap } from 'lucide-react';
import { api } from '../api';
import type { AdminMetrics, AuditLog } from '../types';

const TRIAGE_COLORS: Record<string, string> = {
  CRITICAL: 'bg-rose-500',
  HIGH: 'bg-amber-500',
  MODERATE: 'bg-sky-500',
  LOW: 'bg-teal-500',
};

export function AdminDashboard({
  token,
  activeProvider,
}: {
  token: string;
  activeProvider: string;
}) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    Promise.all([
      api.getAuditLogs(token).catch(() => []),
      api.getAdminMetrics(token).catch(() => null),
    ]).then(([l, m]) => {
      setLogs(l);
      setMetrics(m);
    });
  }, [token]);

  const filtered = logs.filter((l) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      l.actorEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      (l.details || '').toLowerCase().includes(q)
    );
  });

  const exportCsv = () => {
    const header = 'Timestamp,Actor,Role,Action,Resource,Details\n';
    const rows = filtered
      .map(
        (l) =>
          `"${l.createdAt}","${l.actorEmail}","${l.actorRole}","${l.action}","${l.resourceType}#${l.resourceId || ''}","${(l.details || '').replace(/"/g, '""')}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'medinote-audit-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalTriage = metrics
    ? Object.values(metrics.triageDistribution).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Observability KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Total Encounters
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {metrics?.totalEncounters ?? '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {metrics?.totalPatients ?? 0} registered patients
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Lab Pipeline
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {metrics?.totalLabDocuments ?? '—'}
          </div>
          <div className="text-[11px] text-rose-600 font-medium mt-1">
            {metrics?.criticalLabDocuments ?? 0} critical flags
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Zap className="w-3 h-3 text-amber-500" /> RAG Cache Hit Rate
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {metrics?.rag.cacheHitRatePct ?? 0}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {metrics?.rag.totalQueries ?? 0} queries · {metrics?.rag.avgLatencyMs ?? 0} ms avg
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Activity className="w-3 h-3 text-teal-600" /> AI Provider
          </div>
          <div className="text-sm font-bold text-teal-700 mt-2 truncate">
            {metrics?.activeAiProvider || activeProvider}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">RRF hybrid retrieval active</div>
        </div>
      </div>

      {/* Triage Distribution */}
      {metrics && totalTriage > 0 && (
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Triage Severity Distribution</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(['CRITICAL', 'HIGH', 'MODERATE', 'LOW'] as const).map((lvl) => {
              const count = metrics.triageDistribution[lvl] || 0;
              const pct = totalTriage > 0 ? Math.round((count / totalTriage) * 100) : 0;
              return (
                <div key={lvl} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-700">{lvl}</span>
                    <span className="text-slate-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${TRIAGE_COLORS[lvl]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filterable Audit Trail + CSV Export */}
      <div className="bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-xs">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            Immutable Audit Trail ({filtered.length})
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter actor or action..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Actor</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-slate-900">{log.action}</td>
                  <td className="px-5 py-3 text-slate-600">{log.actorEmail}</td>
                  <td className="px-5 py-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                      {log.actorRole}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-500 max-w-md truncate">
                    {log.details || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
