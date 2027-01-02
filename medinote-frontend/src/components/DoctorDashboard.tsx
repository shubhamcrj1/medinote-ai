import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  FileSearch,
  FlaskConical,
  Pill,
  Printer,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type {
  BiomarkerTrendSeries,
  Encounter,
  LabDocument,
  RagQueryResponse,
  RecommendedMedication,
  TriageLevel,
} from '../types';
import { BiomarkerTrends } from './BiomarkerTrends';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

const SUGGESTED_QUESTIONS = [
  'Summarize abnormal labs and trends',
  'What are the top red-flag symptoms?',
  'Compare recent vitals and risk factors',
];

const MED_CATALOG: RecommendedMedication[] = [
  { drugName: 'Paracetamol (Acetaminophen)', drugClass: 'Analgesic / Antipyretic', dosage: '500 mg', frequency: 'Every 6–8 hours', duration: '3–5 days', indication: 'Fever & pain (NSAID-free)', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Azithromycin', drugClass: 'Macrolide Antibiotic', dosage: '500 mg', frequency: 'Once daily', duration: '3–5 days', indication: 'Penicillin-safe respiratory antibiotic', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Amoxicillin-Clavulanate', drugClass: 'Beta-lactam Antibiotic', dosage: '625 mg', frequency: 'Twice daily', duration: '5 days', indication: 'Bacterial respiratory infection', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Doxycycline', drugClass: 'Tetracycline Antibiotic', dosage: '100 mg', frequency: 'Twice daily', duration: '5 days', indication: 'Broad-spectrum atypical coverage', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Ibuprofen', drugClass: 'NSAID', dosage: '400 mg', frequency: 'Every 8 hours after food', duration: '3 days', indication: 'Anti-inflammatory pain relief', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Pantoprazole', drugClass: 'Proton Pump Inhibitor', dosage: '40 mg', frequency: 'Once daily before breakfast', duration: '14 days', indication: 'Acid reflux / gastroprotection', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Cetirizine', drugClass: '2nd-Gen Antihistamine', dosage: '10 mg', frequency: 'Once at bedtime', duration: '5 days', indication: 'Allergy / nasal congestion', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Ondansetron', drugClass: 'Antiemetic', dosage: '4 mg', frequency: 'Every 8 hours if nauseous', duration: '3 days', indication: 'Nausea / vomiting control', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
  { drugName: 'Metformin SR', drugClass: 'Biguanide', dosage: '500 mg', frequency: 'Once daily with dinner', duration: '30 days', indication: 'Glycemic control', allergySafe: true, allergyConflictNote: '', approvedByDoctor: true },
];

export function DoctorDashboard({ token }: { token: string }) {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [triageFilter, setTriageFilter] = useState<'ALL' | TriageLevel>('ALL');
  const [selected, setSelected] = useState<Encounter | null>(null);
  const [labs, setLabs] = useState<LabDocument[]>([]);
  const [trends, setTrends] = useState<BiomarkerTrendSeries[]>([]);
  const [medDrafts, setMedDrafts] = useState<RecommendedMedication[]>([]);
  const [medModified, setMedModified] = useState(false);
  const [approving, setApproving] = useState(false);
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

  const selectEncounter = async (enc: Encounter) => {
    setSelected(enc);
    setSaveMsg('');
    setRagResponse(null);
    setMedDrafts(enc.recommendedMeds || []);
    setMedModified(false);
    setSoapForm({
      soapSubjective: enc.soapSubjective || '',
      soapObjective: enc.soapObjective || '',
      soapAssessment: enc.soapAssessment || '',
      soapPlan: enc.soapPlan || '',
      doctorNotes: enc.doctorNotes || '',
    });
    const [patientLabs, patientTrends] = await Promise.all([
      api.listLabs(token, enc.patientId),
      api.getLabTrends(token, enc.patientId).catch(() => []),
    ]);
    setLabs(patientLabs);
    setTrends(patientTrends);
  };

  useEffect(() => {
    api.listEncounters(token).then((list) => {
      setEncounters(list);
      if (list.length > 0) selectEncounter(list[0]);
    });
  }, [token]);

  const handleApproveAssessment = async () => {
    if (!selected) return;
    setApproving(true);
    setSaveMsg('');
    try {
      const updated = await api.approveAssessment(token, selected.id, {
        ...soapForm,
        approvedMeds: medDrafts,
        modified: medModified,
      });
      setSelected(updated);
      setMedDrafts(updated.recommendedMeds || []);
      setEncounters((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSaveMsg('Assessment & allergy-checked prescription approved and released to patient.');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to approve');
    } finally {
      setApproving(false);
    }
  };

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
      setSaveMsg('SOAP note signed off & archived to audit trail.');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const runRagQuery = async (question: string) => {
    if (!selected || !question.trim()) return;
    setRagQuestion(question);
    setRagLoading(true);
    try {
      const res = await api.queryRag(token, selected.patientId, question);
      setRagResponse(res);
    } finally {
      setRagLoading(false);
    }
  };

  const filteredEncounters =
    triageFilter === 'ALL' ? encounters : encounters.filter((e) => e.triageLevel === triageFilter);

  const criticalCount = encounters.filter((e) => e.triageLevel === 'CRITICAL').length;

  return (
    <div className="space-y-6">
      {/* Doctor Queue Top Banner */}
      {criticalCount > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 flex items-center gap-3 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            <strong>{criticalCount} critical triage case(s)</strong> require immediate physician review.
          </span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Priority Queue */}
        <aside className="lg:col-span-4 bg-white border border-slate-200/80 rounded-3xl p-4 space-y-3 shadow-xs lg:sticky lg:top-24">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-bold text-slate-900 text-sm">Priority Triage Queue</h2>
            <span className="text-[11px] font-semibold text-slate-500">
              {filteredEncounters.length} cases
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'CRITICAL', 'HIGH', 'MODERATE', 'LOW'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setTriageFilter(lvl)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                  triageFilter === lvl
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
            {filteredEncounters.map((enc) => (
              <button
                key={enc.id}
                onClick={() => selectEncounter(enc)}
                className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                  selected?.id === enc.id
                    ? 'bg-teal-50/50 border-teal-300 shadow-2xs'
                    : 'bg-white border-slate-200/70 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-slate-900 truncate">
                    {enc.patientName}
                  </span>
                  <TriageBadge level={enc.triageLevel} />
                </div>
                <div className="text-xs text-slate-700 font-medium line-clamp-1">
                  {enc.chiefComplaint}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>{enc.status}</span>
                  <span>
                    SpO2 {enc.spo2 ?? '--'}% · HR {enc.heartRate ?? '--'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Encounter Workspace */}
        <section className="lg:col-span-8 space-y-6">
          {!selected ? (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-12 text-center text-sm text-slate-400">
              Select a patient encounter from the queue to review vitals, SOAP note, and clinical RAG.
            </div>
          ) : (
            <>
              {/* Header + Vitals */}
              <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h1 className="text-xl font-bold text-slate-900">{selected.patientName}</h1>
                      <TriageBadge level={selected.triageLevel} />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{selected.chiefComplaint}</p>
                  </div>
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-500" />
                    Print Summary
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: 'Heart Rate', value: `${selected.heartRate ?? '--'} bpm` },
                    {
                      label: 'Blood Pressure',
                      value: `${selected.systolicBp ?? '--'}/${selected.diastolicBp ?? '--'}`,
                    },
                    { label: 'Temperature', value: `${selected.temperatureC ?? '--'} °C` },
                    { label: 'SpO2', value: `${selected.spo2 ?? '--'}%` },
                  ].map((v) => (
                    <div
                      key={v.label}
                      className="rounded-2xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {v.label}
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5">{v.value}</div>
                    </div>
                  ))}
                </div>

                {/* Deterministic Safety Guardrails */}
                {selected.safetyAlerts && selected.safetyAlerts.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {selected.safetyAlerts.map((alert, idx) => (
                      <div
                        key={idx}
                        className={`rounded-2xl p-3.5 border flex items-start gap-2.5 text-xs ${
                          alert.severity === 'CRITICAL'
                            ? 'bg-rose-50 border-rose-200 text-rose-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        <ShieldAlert
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            alert.severity === 'CRITICAL' ? 'text-rose-600' : 'text-amber-600'
                          }`}
                        />
                        <div>
                          <div className="font-bold">{alert.title}</div>
                          <div className="opacity-85 mt-0.5">{alert.recommendation}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Longitudinal Biomarker Trends */}
              <BiomarkerTrends trends={trends} />

              {/* Explainable RRF Hybrid RAG Copilot */}
              <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Bot className="w-4 h-4 text-teal-600" />
                    Hybrid RAG Clinical Copilot
                  </h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-700">
                    RRF (Vector + BM25)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => runRagQuery(q)}
                      className="px-2.5 py-1 rounded-full bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-200 text-[11px] font-medium text-slate-600 hover:text-teal-800 transition cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runRagQuery(ragQuestion);
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={ragQuestion}
                    onChange={(e) => setRagQuestion(e.target.value)}
                    placeholder="Ask anything grounded in this patient's encounters & lab PDFs..."
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                  />
                  <button
                    type="submit"
                    disabled={ragLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {ragLoading ? 'Thinking...' : 'Ask'}
                  </button>
                </form>

                {ragResponse && (
                  <div className="space-y-3 pt-2">
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500">
                        <span className="inline-flex items-center gap-1 text-teal-700">
                          <Sparkles className="w-3 h-3" /> {ragResponse.providerUsed}
                        </span>
                        <div className="flex items-center gap-2">
                          {ragResponse.latencyMs != null && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {ragResponse.latencyMs} ms
                            </span>
                          )}
                          {ragResponse.cacheHit && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                              <Zap className="w-2.5 h-2.5" /> Cache Hit
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                        {ragResponse.answer}
                      </p>
                    </div>

                    {ragResponse.citations.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                          <FileSearch className="w-3.5 h-3.5" />
                          Ranked Citations ({ragResponse.citations.length})
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {ragResponse.citations.map((c, idx) => (
                            <div
                              key={idx}
                              className="p-3 rounded-2xl border border-slate-200/80 bg-white text-[11px] space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 font-bold text-slate-900">
                                <span className="truncate">
                                  [{idx + 1}] {c.sourceTitle}
                                </span>
                                <span className="text-teal-700 shrink-0">RRF {c.score}</span>
                              </div>
                              <p className="text-slate-500 line-clamp-2">{c.snippet}</p>
                              {(c.vectorScore != null || c.keywordScore != null) && (
                                <div className="flex items-center gap-3 text-[10px] text-slate-400 pt-1">
                                  <span>Vec: {c.vectorScore ?? 0}</span>
                                  <span>Lex: {c.keywordScore ?? 0}</span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* AI Differential & Allergy-Safe Rx Approval */}
              <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Pill className="w-4 h-4 text-teal-600" />
                    AI Differential &amp; Allergy-Safe Prescription Approval
                  </h3>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      selected.doctorApprovalStatus === 'APPROVED' ||
                      selected.doctorApprovalStatus === 'MODIFIED_BY_DOCTOR'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {selected.doctorApprovalStatus || 'PENDING_DOCTOR_APPROVAL'}
                    {selected.confidenceScore != null ? ` · ${selected.confidenceScore}% AI Conf.` : ''}
                  </span>
                </div>

                {/* Patient Allergies & Conditions Banner */}
                <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-200 text-xs flex flex-wrap items-center gap-3">
                  <span className="font-bold text-rose-900">
                    Allergies / Intolerances:{' '}
                    {selected.allergies && selected.allergies.length > 0
                      ? selected.allergies.join(', ')
                      : 'None Reported'}
                  </span>
                  {selected.existingConditions && selected.existingConditions.length > 0 && (
                    <span className="text-slate-700">
                      <strong>Conditions:</strong> {selected.existingConditions.join(', ')}
                    </span>
                  )}
                </div>

                {/* Preliminary Causes */}
                {selected.preliminaryCauses && selected.preliminaryCauses.length > 0 && (
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {selected.preliminaryCauses.map((c, idx) => (
                      <div key={idx} className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2 font-bold text-slate-900">
                          <span>{c.condition}</span>
                          <span className="text-teal-700">{c.confidencePct}%</span>
                        </div>
                        <p className="text-[11px] text-slate-600">{c.reasoning}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Meds list + Dropdown Add */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Recommended Medications ({medDrafts.length})
                    </span>
                    <select
                      value=""
                      onChange={(e) => {
                        const picked = MED_CATALOG.find((m) => m.drugName === e.target.value);
                        if (picked) {
                          setMedDrafts([...medDrafts, picked]);
                          setMedModified(true);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">+ Add medication from formulary...</option>
                      {MED_CATALOG.map((m) => (
                        <option key={m.drugName} value={m.drugName}>
                          {m.drugName} ({m.dosage})
                        </option>
                      ))}
                    </select>
                  </div>

                  {medDrafts.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl border p-3 text-xs flex items-start justify-between gap-3 ${
                        m.allergySafe ? 'bg-slate-50/60 border-slate-200' : 'bg-rose-50 border-rose-300'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {m.drugName} ({m.dosage})
                          </span>
                          {m.allergySafe ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              <ShieldCheck className="w-3 h-3" /> Allergy-Safe
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full">
                              <ShieldAlert className="w-3 h-3" /> Conflict
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {m.frequency} · {m.duration} — {m.indication}
                        </div>
                        {m.allergyConflictNote && (
                          <div className="text-[10px] text-slate-500">{m.allergyConflictNote}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMedDrafts(medDrafts.filter((_, i) => i !== idx));
                          setMedModified(true);
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                        title="Remove medication"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={approving}
                    onClick={handleApproveAssessment}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {approving ? 'Verifying & Releasing...' : 'Approve Assessment & Release Rx'}
                  </button>
                </div>
              </div>

              {/* SOAP Note Editor */}
              <form
                onSubmit={handleSaveSoap}
                className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Clinical SOAP Sign-Off</h3>
                  <span className="text-[11px] text-slate-400">Optimistic lock v{selected.version}</span>
                </div>

                {saveMsg && (
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {saveMsg}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  {[
                    { key: 'soapSubjective', label: 'Subjective' },
                    { key: 'soapObjective', label: 'Objective' },
                    { key: 'soapAssessment', label: 'Assessment' },
                    { key: 'soapPlan', label: 'Plan' },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        {field.label}
                      </label>
                      <textarea
                        rows={4}
                        value={soapForm[field.key as keyof typeof soapForm]}
                        onChange={(e) =>
                          setSoapForm({ ...soapForm, [field.key]: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {saving ? 'Signing off...' : 'Sign Off SOAP Note'}
                  </button>
                </div>
              </form>

              {/* Recent Lab Documents */}
              {labs.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-teal-600" />
                    Extracted Lab Reports ({labs.length})
                  </h3>
                  <div className="space-y-3">
                    {labs.map((doc) => (
                      <div
                        key={doc.id}
                        className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-900">{doc.fileName}</span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                            {doc.status}
                          </span>
                        </div>
                        {doc.biomarkers.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {doc.biomarkers.map((b, i) => (
                              <div
                                key={i}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200/80 text-[11px]"
                              >
                                <span className="font-semibold text-slate-800">{b.name}</span>
                                <span className="text-slate-500">
                                  {b.value} {b.unit}
                                </span>
                                <BiomarkerBadge status={b.status} />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
