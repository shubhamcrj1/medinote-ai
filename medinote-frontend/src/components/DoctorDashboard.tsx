import { useEffect, useState } from 'react';
import { Bot, CheckCircle2, FileSearch, FlaskConical, Send, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { Encounter, LabDocument, RagQueryResponse } from '../types';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

export function DoctorDashboard({ token }: { token: string }) {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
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

  // RAG Copilot state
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

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Priority Triage Queue */}
      <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-white text-sm">Priority Triage Queue</h2>
          <span className="text-xs text-slate-400">{encounters.length} cases</span>
        </div>
        <div className="space-y-2 max-h-[650px] overflow-y-auto pr-1">
          {encounters.map((enc) => (
            <button
              key={enc.id}
              onClick={() => selectEncounter(enc)}
              className={`w-full text-left p-3.5 rounded-xl border transition ${
                selected?.id === enc.id
                  ? 'bg-teal-500/10 border-teal-500/50'
                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-medium text-sm text-white truncate">{enc.patientName}</span>
                <TriageBadge level={enc.triageLevel} />
              </div>
              <p className="text-xs text-slate-300 line-clamp-2">{enc.chiefComplaint}</p>
              <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
                <span>Status: {enc.status}</span>
                <span>{new Date(enc.createdAt).toLocaleDateString()}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Clinical Detail + SOAP + Labs + RAG Copilot */}
      <div className="lg:col-span-8 space-y-6">
        {!selected ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
            Select a patient encounter from the triage queue.
          </div>
        ) : (
          <>
            {/* Patient Vitals & Triage Reasons */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-white">{selected.patientName}</h3>
                    <TriageBadge level={selected.triageLevel} />
                  </div>
                  <p className="text-sm text-slate-300 mt-1">{selected.chiefComplaint}</p>
                </div>
                <div className="text-xs text-slate-400">
                  AI: <span className="text-teal-400">{selected.aiProviderUsed}</span> • v{selected.version}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-500">Heart Rate</div>
                  <div className="font-semibold text-white">{selected.heartRate ?? '—'} bpm</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-500">Blood Pressure</div>
                  <div className="font-semibold text-white">
                    {selected.systolicBp && selected.diastolicBp
                      ? `${selected.systolicBp}/${selected.diastolicBp}`
                      : '—'}{' '}
                    mmHg
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-500">SpO2</div>
                  <div className="font-semibold text-white">{selected.spo2 ?? '—'}%</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-slate-500">Temperature</div>
                  <div className="font-semibold text-white">{selected.temperatureC ?? '—'} °C</div>
                </div>
              </div>

              {selected.triageReasons.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selected.triageReasons.map((r, i) => (
                    <span
                      key={i}
                      className="text-xs px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 text-slate-300"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Editable AI SOAP Note */}
            <form onSubmit={handleSaveSoap} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Sparkles className="w-4 h-4 text-teal-400" />
                  AI-Drafted SOAP Note
                </div>
                {saveMsg && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {saveMsg}
                  </span>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Subjective</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapSubjective}
                    onChange={(e) => setSoapForm({ ...soapForm, soapSubjective: e.target.value })}
                    className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Objective</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapObjective}
                    onChange={(e) => setSoapForm({ ...soapForm, soapObjective: e.target.value })}
                    className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Assessment</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapAssessment}
                    onChange={(e) => setSoapForm({ ...soapForm, soapAssessment: e.target.value })}
                    className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Plan</label>
                  <textarea
                    rows={3}
                    value={soapForm.soapPlan}
                    onChange={(e) => setSoapForm({ ...soapForm, soapPlan: e.target.value })}
                    className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <input
                  value={soapForm.doctorNotes}
                  onChange={(e) => setSoapForm({ ...soapForm, doctorNotes: e.target.value })}
                  placeholder="Optional clinician sign-off notes..."
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Sign Off SOAP'}
                </button>
              </div>
            </form>

            {/* Patient Lab Biomarkers */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-white text-sm">
                <FlaskConical className="w-4 h-4 text-sky-400" />
                Patient Lab Biomarkers ({labs.length} document{labs.length === 1 ? '' : 's'})
              </div>
              {labs.length === 0 ? (
                <p className="text-xs text-slate-400">No lab reports uploaded for this patient.</p>
              ) : (
                labs.map((lab) => (
                  <div key={lab.id} className="space-y-2 p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">{lab.fileName}</span>
                      <span className="text-slate-400">{lab.abnormalCount} abnormal</span>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-2">
                      {lab.biomarkers.map((b, idx) => (
                        <div key={idx} className="p-2 rounded bg-slate-900 border border-slate-800 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-300 font-medium">{b.name}</span>
                            <BiomarkerBadge status={b.status} />
                          </div>
                          <div className="text-white font-semibold mt-1">
                            {b.value} {b.unit}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Hybrid RAG Clinical Copilot */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 font-semibold text-white text-sm">
                <Bot className="w-4 h-4 text-teal-400" />
                Clinical History RAG Copilot (Hybrid Vector + Keyword Search)
              </div>

              <form onSubmit={handleRagSubmit} className="flex gap-2">
                <input
                  value={ragQuestion}
                  onChange={(e) => setRagQuestion(e.target.value)}
                  placeholder="Ask across encounters & lab PDFs (e.g., 'What is the patient's HbA1c and lipid status?')"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-teal-500"
                />
                <button
                  type="submit"
                  disabled={ragLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {ragLoading ? 'Searching...' : 'Ask'}
                </button>
              </form>

              {ragResponse && (
                <div className="space-y-3 p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                    {ragResponse.answer}
                  </div>
                  {ragResponse.citations.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800">
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                        <FileSearch className="w-3.5 h-3.5" />
                        Grounded Citations
                      </div>
                      {ragResponse.citations.map((c, i) => (
                        <div key={i} className="p-2 rounded bg-slate-900 border border-slate-800 text-[11px]">
                          <div className="flex items-center justify-between text-teal-300 font-medium">
                            <span>{c.sourceTitle}</span>
                            <span>Score: {c.score}</span>
                          </div>
                          <p className="text-slate-400 mt-0.5">{c.snippet}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
