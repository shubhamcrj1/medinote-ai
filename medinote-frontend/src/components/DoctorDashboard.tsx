import { useEffect, useState } from 'react';
import { Bot, CheckCircle2, FileSearch, FlaskConical, Send, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { Encounter, LabDocument, RagQueryResponse, TriageLevel } from '../types';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

export function DoctorDashboard({ token }: { token: string }) {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [triageFilter, setTriageFilter] = useState<'ALL' | TriageLevel>('ALL');
  const [selected, setSelected] = useState<Encounter | null>(null);
  const [labs, setLabs] = useState<LabDocument[]>([]);
  const [soapForm, setSoapForm] = useState({
    soapSubjective: '',
    soapObjective: '',
    soapAssessment: '',
    soapPlan: '',
    doctorNotes: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  const [ragQuestion, setRagQuestion] = useState('');
  const [ragLoading, setRagLoading] = useState(false);
  const [ragResponse, setRagResponse] = useState<RagQueryResponse | null>(null);

  const loadQueue = async () => {
    const list = await api.listEncounters(token);
    setEncounters(list);
    if (list.length > 0 && !selected) {
      selectEncounter(list[0]);
    }
  };

  const selectEncounter = async (enc: Encounter) => {
    setSelected(enc);
    setSaveMsg('');
    setRagResponse(null);
    setSoapForm({
      soapSubjective: enc.soapSubjective || '',
      soapObjective: enc.soapObjective || '',
      soapAssessment: enc.soapAssessment || '',
      soapPlan: enc.soapPlan || '',
      doctorNotes: enc.doctorNotes || '',
    });
    const patientLabs = await api.listLabs(token, enc.patientId);
    setLabs(patientLabs);
  };

  useEffect(() => {
    loadQueue();
  }, [token]);

  const handleSaveSoap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setSaveMsg('');
    try {
      const updated = await api.updateSoap(token, selected.id, {
        ...soapForm,
        status: 'REVIEWED',
      });
      setSelected(updated);
      setEncounters((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSaveMsg('SOAP note signed off & saved.');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleRagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !ragQuestion.trim()) return;
    setRagLoading(true);
    try {
      const res = await api.queryRag(token, selected.patientId, ragQuestion);
      setRagResponse(res);
    } finally {
      setRagLoading(false);
    }
  };

  const filteredEncounters =
    triageFilter === 'ALL' ? encounters : encounters.filter((e) => e.triageLevel === triageFilter);

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-2xl p-4 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 text-sm">Priority Triage Queue</h2>
          <span className="text-xs font-medium text-slate-500">{filteredEncounters.length} cases</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'CRITICAL', 'HIGH', 'MODERATE', 'LOW'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setTriageFilter(lvl)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                triageFilter === lvl
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-[650px] overflow-y-auto pr-1">
          {filteredEncounters.map((enc) => (
            <button
              key={enc.id}
              onClick={() => selectEncounter(enc)}
              className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                selected?.id === enc.id
                  ? 'bg-teal-50/70 border-teal-500/60 shadow-2xs'
                  : 'bg-slate-50/60 border-slate-200/80 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-semibold text-sm text-slate-900 truncate">{enc.patientName}</span>
                <TriageBadge level={enc.triageLevel} />
              </div>
              <p className="text-xs text-slate-600 line-clamp-2">{enc.chiefComplaint}</p>
              <div className="flex items-center justify-between mt-2 text-[11px] text-slate-400">
                <span>Status: {enc.status}</span>
                <span>{new Date(enc.createdAt).toLocaleDateString()}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 space-y-6">
        {!selected ? (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-12 text-center text-slate-500 text-sm shadow-2xs">
            Select a patient encounter from the triage queue.
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-bold text-slate-900">{selected.patientName}</h2>
                    <TriageBadge level={selected.triageLevel} />
                  </div>
                  <p className="text-sm text-slate-700 font-medium mt-1">{selected.chiefComplaint}</p>
                  <p className="text-xs text-slate-500 mt-1">{selected.symptomsDetail}</p>
                </div>
                <div className="text-xs text-slate-400 text-right">
                  <div>Encounter #{selected.id}</div>
                  <div>AI: {selected.aiProviderUsed}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">Heart Rate</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{selected.heartRate ?? '—'} bpm</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">Blood Pressure</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {selected.systolicBp ?? '—'}/{selected.diastolicBp ?? '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">Temperature</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{selected.temperatureC ?? '—'} °C</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">SpO2</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{selected.spo2 ?? '—'}%</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] text-slate-500">Duration</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{selected.durationDays ?? '—'} d</div>
                </div>
              </div>

              {selected.triageReasons.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selected.triageReasons.map((r, i) => (
                    <span
                      key={i}
                      className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleSaveSoap} className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
                  <Sparkles className="w-4 h-4 text-teal-600" />
                  AI-Drafted SOAP Note
                </div>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {selected.status}
                </span>
              </div>

              {saveMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                  {saveMsg}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Subjective</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapSubjective}
                    onChange={(e) => setSoapForm({ ...soapForm, soapSubjective: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Objective</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapObjective}
                    onChange={(e) => setSoapForm({ ...soapForm, soapObjective: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Assessment</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapAssessment}
                    onChange={(e) => setSoapForm({ ...soapForm, soapAssessment: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Plan</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapPlan}
                    onChange={(e) => setSoapForm({ ...soapForm, soapPlan: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Physician Sign-off Notes</label>
                <input
                  value={soapForm.doctorNotes}
                  onChange={(e) => setSoapForm({ ...soapForm, doctorNotes: e.target.value })}
                  placeholder="Add clinical instructions or follow-up orders..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Saving...' : 'Approve & Sign Off SOAP Note'}
              </button>
            </form>

            {labs.length > 0 && (
              <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-3 shadow-2xs">
                <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
                  <FlaskConical className="w-4 h-4 text-sky-600" />
                  Patient Lab Biomarkers
                </div>
                {labs.map((lab) => (
                  <div key={lab.id} className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2">
                    <div className="text-xs font-semibold text-slate-900">{lab.fileName}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {lab.biomarkers.map((b, i) => (
                        <div
                          key={i}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs"
                        >
                          <span className="text-slate-600">{b.name}:</span>
                          <span className="text-slate-900 font-semibold">
                            {b.value} {b.unit}
                          </span>
                          <BiomarkerBadge status={b.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
                <Bot className="w-4 h-4 text-teal-600" />
                Hybrid RAG Clinical Copilot
              </div>
              <form onSubmit={handleRagSubmit} className="flex gap-2">
                <input
                  value={ragQuestion}
                  onChange={(e) => setRagQuestion(e.target.value)}
                  placeholder="Ask about HbA1c, fever history, abnormal labs, or medications..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                />
                <button
                  type="submit"
                  disabled={ragLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {ragLoading ? 'Searching...' : 'Ask'}
                </button>
              </form>

              {ragResponse && (
                <div className="space-y-3 pt-1">
                  <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200/80 text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                    {ragResponse.answer}
                  </div>
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <FileSearch className="w-3.5 h-3.5" />
                      Grounded Citations ({ragResponse.providerUsed})
                    </div>
                    {ragResponse.citations.map((c, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                        <div className="flex items-center justify-between text-teal-700 font-semibold mb-1">
                          <span>{c.sourceTitle}</span>
                          <span className="text-slate-400 font-normal">score: {c.score}</span>
                        </div>
                        <p className="text-slate-600">{c.snippet}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
