import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  HeartPulse,
  PlusCircle,
  Sparkles,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { BiomarkerTrendSeries, Encounter, LabDocument } from '../types';
import { BiomarkerTrends } from './BiomarkerTrends';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

const DEMO_SCENARIOS = [
  {
    label: 'Acute Chest Pain',
    complaint: 'Chest tightness radiating to left arm',
    detail: 'Sudden onset pressure-like chest pain with mild shortness of breath and diaphoresis.',
    hr: '128',
    sbp: '182',
    dbp: '104',
    temp: '37.2',
    spo2: '90',
    days: '1',
  },
  {
    label: 'Diabetes Follow-Up',
    complaint: 'Increased thirst & fatigue',
    detail: 'Feeling tired in the afternoons over the last two weeks with mild polyuria.',
    hr: '86',
    sbp: '134',
    dbp: '84',
    temp: '36.9',
    spo2: '98',
    days: '14',
  },
  {
    label: 'High Fever & Cough',
    complaint: 'Persistent fever and productive cough',
    detail: 'Three days of chills, body ache, and worsening dry-to-productive cough.',
    hr: '108',
    sbp: '116',
    dbp: '74',
    temp: '39.4',
    spo2: '95',
    days: '3',
  },
];

export function PatientDashboard({ token }: { token: string }) {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [labs, setLabs] = useState<LabDocument[]>([]);
  const [trends, setTrends] = useState<BiomarkerTrendSeries[]>([]);

  const [chiefComplaint, setChiefComplaint] = useState('');
  const [symptomsDetail, setSymptomsDetail] = useState('');
  const [durationDays, setDurationDays] = useState('3');
  const [heartRate, setHeartRate] = useState('82');
  const [systolicBp, setSystolicBp] = useState('122');
  const [diastolicBp, setDiastolicBp] = useState('78');
  const [temperatureC, setTemperatureC] = useState('37.0');
  const [spo2, setSpo2] = useState('98');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    const [e, l, t] = await Promise.all([
      api.listEncounters(token),
      api.listLabs(token),
      api.getLabTrends(token).catch(() => []),
    ]);
    setEncounters(e);
    setLabs(l);
    setTrends(t);
    return l;
  };

  useEffect(() => {
    loadAll();
  }, [token]);

  // Live deterministic risk preview while typing vitals
  const liveWarnings: string[] = [];
  if (Number(spo2) > 0 && Number(spo2) < 92) liveWarnings.push('Critical low SpO2 (<92%)');
  if (Number(systolicBp) >= 180) liveWarnings.push('Severe hypertension (SBP ≥180)');
  if (Number(heartRate) >= 125) liveWarnings.push('Tachycardia (HR ≥125 bpm)');
  if (Number(temperatureC) >= 39.2) liveWarnings.push('High fever (≥39.2°C)');

  const applyScenario = (s: (typeof DEMO_SCENARIOS)[number]) => {
    setChiefComplaint(s.complaint);
    setSymptomsDetail(s.detail);
    setHeartRate(s.hr);
    setSystolicBp(s.sbp);
    setDiastolicBp(s.dbp);
    setTemperatureC(s.temp);
    setSpo2(s.spo2);
    setDurationDays(s.days);
  };

  const submitIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    setError('');
    try {
      await api.createEncounter(token, {
        chiefComplaint,
        symptomsDetail,
        durationDays: durationDays ? Number(durationDays) : undefined,
        heartRate: heartRate ? Number(heartRate) : undefined,
        systolicBp: systolicBp ? Number(systolicBp) : undefined,
        diastolicBp: diastolicBp ? Number(diastolicBp) : undefined,
        temperatureC: temperatureC ? Number(temperatureC) : undefined,
        spo2: spo2 ? Number(spo2) : undefined,
      });
      setChiefComplaint('');
      setSymptomsDetail('');
      setMessage('Intake submitted — triage, safety alerts & SOAP summary generated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit intake');
    } finally {
      setSubmitting(false);
    }
  };

  // Smart polling until async lab extraction completes
  const pollUntilComplete = (attemptsLeft = 8) => {
    if (attemptsLeft <= 0) return;
    setTimeout(async () => {
      const latest = await loadAll();
      if (latest.some((d) => d.status === 'PROCESSING' || d.status === 'UPLOADED')) {
        pollUntilComplete(attemptsLeft - 1);
      }
    }, 1000);
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setMessage('');
    setError('');
    try {
      await api.uploadLab(token, file);
      setMessage(`Uploaded ${file.name} — extracting biomarkers & indexing into RRF RAG...`);
      await loadAll();
      pollUntilComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload lab report');
    } finally {
      setUploading(false);
    }
  };

  const uploadSampleLab = async (variant: 'baseline' | 'followup') => {
    const sample =
      variant === 'baseline'
        ? `Comprehensive Lab Panel (Baseline)\nHbA1c: 7.4 %\nFasting Glucose: 152 mg/dL\nHemoglobin: 11.2 g/dL\nWBC: 11.8 x10^3/uL\nLDL Cholesterol: 158 mg/dL\nTSH: 5.6 mIU/L\nVitamin D: 18 ng/mL\n`
        : `Comprehensive Lab Panel (Follow-Up)\nHbA1c: 6.5 %\nFasting Glucose: 124 mg/dL\nHemoglobin: 12.6 g/dL\nWBC: 8.4 x10^3/uL\nLDL Cholesterol: 132 mg/dL\nTSH: 3.9 mIU/L\nVitamin D: 29 ng/mL\n`;
    const file = new File(
      [sample],
      variant === 'baseline' ? 'Lab_Panel_Baseline.txt' : 'Lab_Panel_FollowUp.txt',
      { type: 'text/plain' }
    );
    await handleFileUpload(file);
  };

  return (
    <div className="space-y-6">
      <BiomarkerTrends trends={trends} />

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={submitIntake}
            className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <HeartPulse className="w-4 h-4 text-teal-600" />
                Symptom &amp; Vitals Intake
              </div>
              <span className="text-[11px] font-medium text-slate-400">Live Triage</span>
            </div>

            {/* 1-click realistic demo scenarios */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-teal-600" /> Quick Scenarios
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_SCENARIOS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => applyScenario(s)}
                    className="px-2.5 py-1 rounded-full bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-200 text-[11px] font-medium text-slate-700 transition cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {liveWarnings.length > 0 && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Live Risk Preview</div>
                  <div className="text-[11px]">{liveWarnings.join(' · ')}</div>
                </div>
              </div>
            )}

            {message && (
              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {message}
              </div>
            )}
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <input
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder="Chief complaint (e.g. Chest tightness)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                required
              />
              <textarea
                rows={3}
                value={symptomsDetail}
                onChange={(e) => setSymptomsDetail(e.target.value)}
                placeholder="Describe symptoms, triggers, and progression..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                required
              />
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'HR (bpm)', val: heartRate, set: setHeartRate },
                  { label: 'Sys BP', val: systolicBp, set: setSystolicBp },
                  { label: 'Dia BP', val: diastolicBp, set: setDiastolicBp },
                  { label: 'Temp (°C)', val: temperatureC, set: setTemperatureC },
                  { label: 'SpO2 (%)', val: spo2, set: setSpo2 },
                  { label: 'Days', val: durationDays, set: setDurationDays },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {submitting ? 'Generating Triage & SOAP...' : 'Submit Clinical Intake'}
            </button>
          </form>

          {/* Lab Upload Card */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Upload className="w-4 h-4 text-teal-600" />
              Upload Lab Report (PDF / TXT)
            </div>
            <p className="text-xs text-slate-500">
              Automatically extracts biomarkers, flags abnormal values, plots longitudinal trends, and indexes into RAG.
            </p>
            <input
              type="file"
              accept=".pdf,.txt"
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              disabled={uploading}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer"
            />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => uploadSampleLab('baseline')}
                disabled={uploading}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 text-[11px] font-semibold text-slate-700 cursor-pointer transition"
              >
                Sample Lab #1 (Baseline)
              </button>
              <button
                type="button"
                onClick={() => uploadSampleLab('followup')}
                disabled={uploading}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 text-[11px] font-semibold text-slate-700 cursor-pointer transition"
              >
                Sample Lab #2 (Follow-Up)
              </button>
            </div>
          </div>
        </div>

        {/* History Column */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-600" />
              My Clinical Encounters ({encounters.length})
            </h2>
            {encounters.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                Submit your first intake or pick a Quick Scenario to see AI triage &amp; SOAP generation.
              </div>
            ) : (
              <div className="space-y-3">
                {encounters.map((enc) => (
                  <div
                    key={enc.id}
                    className="rounded-2xl border border-slate-200/70 bg-slate-50/50 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900">{enc.chiefComplaint}</span>
                      <TriageBadge level={enc.triageLevel} />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {enc.patientFriendlySummary || enc.soapAssessment}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Uploaded Lab Reports ({labs.length})</h2>
            {labs.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                Try uploading Sample Lab #1 and Sample Lab #2 to see longitudinal trend sparklines!
              </div>
            ) : (
              <div className="space-y-3">
                {labs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-2xl border border-slate-200/70 bg-slate-50/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">{doc.fileName}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          doc.status === 'COMPLETED'
                            ? 'bg-teal-50 border-teal-200 text-teal-700'
                            : 'bg-amber-50 border-amber-200 text-amber-700'
                        }`}
                      >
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
