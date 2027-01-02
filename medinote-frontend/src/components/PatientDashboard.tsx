import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  HeartPulse,
  HelpCircle,
  Pill,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { BiomarkerTrendSeries, Encounter, LabDocument } from '../types';
import { BiomarkerTrends } from './BiomarkerTrends';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

const CHIEF_COMPLAINT_OPTIONS = [
  'Persistent fever and productive cough',
  'Chest tightness radiating to left arm',
  'Increased thirst & fatigue',
  'Sore throat, runny nose & body ache',
  'Stomach pain, acidity & nausea',
  'Headache, dizziness & blurred vision',
  'Shortness of breath & wheezing',
  'Joint / lower back pain',
  'Skin rash / itching / allergic reaction',
  'Other (specify below)',
];

const DURATION_OPTIONS = [
  { label: 'Less than 24 hours', days: '1' },
  { label: '1 – 3 days', days: '3' },
  { label: '4 – 7 days', days: '5' },
  { label: '1 – 2 weeks', days: '10' },
  { label: 'More than 2 weeks', days: '21' },
];

const SYMPTOM_CHIPS = [
  'Fever > 38.5°C',
  'Productive Cough',
  'Dry Cough',
  'Chills',
  'Body Ache',
  'Fatigue',
  'Shortness of Breath',
  'Chest Tightness',
  'Sore Throat',
  'Nausea / Vomiting',
  'Dizziness',
  'Increased Thirst',
];

const ALLERGY_OPTIONS = [
  'Penicillin / Amoxicillin',
  'NSAIDs (Ibuprofen / Aspirin)',
  'Sulfa Drugs',
  'Cephalosporins',
  'Macrolides (Azithromycin)',
  'Lactose Intolerance',
  'Codeine / Opioids',
];

const CONDITION_OPTIONS = [
  'Type 2 Diabetes',
  'Hypertension',
  'Asthma / COPD',
  'Gastritis / Peptic Ulcer',
  'Kidney Disease (CKD)',
];

const VITALS_PRESETS = [
  { label: 'Normal Vitals (HR 78, BP 118/76, 36.8°C, SpO2 99%)', hr: '78', sbp: '118', dbp: '76', temp: '36.8', spo2: '99' },
  { label: 'Mild Fever (HR 96, BP 120/78, 38.3°C, SpO2 97%)', hr: '96', sbp: '120', dbp: '78', temp: '38.3', spo2: '97' },
  { label: 'High Fever (HR 108, BP 116/74, 39.4°C, SpO2 95%)', hr: '108', sbp: '116', dbp: '74', temp: '39.4', spo2: '95' },
  { label: 'Elevated BP (HR 88, BP 154/96, 37.0°C, SpO2 98%)', hr: '88', sbp: '154', dbp: '96', temp: '37.0', spo2: '98' },
  { label: 'Critical / Low SpO2 (HR 128, BP 182/104, 37.2°C, SpO2 90%)', hr: '128', sbp: '182', dbp: '104', temp: '37.2', spo2: '90' },
];

const DEMO_SCENARIOS = [
  {
    label: 'High Fever + Penicillin Allergy',
    complaint: 'Persistent fever and productive cough',
    tags: ['Fever > 38.5°C', 'Productive Cough', 'Chills', 'Body Ache'],
    allergies: ['Penicillin / Amoxicillin'],
    conditions: [] as string[],
    hr: '108', sbp: '116', dbp: '74', temp: '39.4', spo2: '95', days: '5',
  },
  {
    label: 'Vague Fatigue (Triggers Follow-Up)',
    complaint: 'Increased thirst & fatigue',
    tags: ['Fatigue'],
    allergies: ['NSAIDs (Ibuprofen / Aspirin)'],
    conditions: ['Gastritis / Peptic Ulcer'],
    hr: '86', sbp: '134', dbp: '84', temp: '36.9', spo2: '98', days: '10',
  },
  {
    label: 'Acute Chest Pain (ER Red Flag)',
    complaint: 'Chest tightness radiating to left arm',
    tags: ['Chest Tightness', 'Shortness of Breath', 'Dizziness'],
    allergies: [] as string[],
    conditions: ['Hypertension'],
    hr: '128', sbp: '182', dbp: '104', temp: '37.2', spo2: '90', days: '1',
  },
];

export function PatientDashboard({ token }: { token: string }) {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [labs, setLabs] = useState<LabDocument[]>([]);
  const [trends, setTrends] = useState<BiomarkerTrendSeries[]>([]);

  const [selectedComplaint, setSelectedComplaint] = useState(CHIEF_COMPLAINT_OPTIONS[0]);
  const [customComplaint, setCustomComplaint] = useState('');
  const [symptomTags, setSymptomTags] = useState<string[]>(['Fever > 38.5°C', 'Body Ache']);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [existingConditions, setExistingConditions] = useState<string[]>([]);
  const [extraNotes, setExtraNotes] = useState('');
  const [durationDays, setDurationDays] = useState('3');
  const [vitalsPresetIdx, setVitalsPresetIdx] = useState('0');
  const [heartRate, setHeartRate] = useState('78');
  const [systolicBp, setSystolicBp] = useState('118');
  const [diastolicBp, setDiastolicBp] = useState('76');
  const [temperatureC, setTemperatureC] = useState('36.8');
  const [spo2, setSpo2] = useState('99');

  const [followUpSelections, setFollowUpSelections] = useState<Record<number, Record<string, string>>>({});
  const [submittingFollowUpId, setSubmittingFollowUpId] = useState<number | null>(null);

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

  const liveWarnings: string[] = [];
  if (Number(spo2) > 0 && Number(spo2) < 92) liveWarnings.push('Critical low SpO2 (<92%)');
  if (Number(systolicBp) >= 180) liveWarnings.push('Severe hypertension (SBP ≥180)');
  if (Number(heartRate) >= 125) liveWarnings.push('Tachycardia (HR ≥125 bpm)');
  if (Number(temperatureC) >= 39.2) liveWarnings.push('High fever (≥39.2°C)');

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const applyVitalsPreset = (idxStr: string) => {
    setVitalsPresetIdx(idxStr);
    const p = VITALS_PRESETS[Number(idxStr)];
    if (p) {
      setHeartRate(p.hr);
      setSystolicBp(p.sbp);
      setDiastolicBp(p.dbp);
      setTemperatureC(p.temp);
      setSpo2(p.spo2);
    }
  };

  const applyScenario = (s: (typeof DEMO_SCENARIOS)[number]) => {
    setSelectedComplaint(s.complaint);
    setCustomComplaint('');
    setSymptomTags(s.tags);
    setAllergies(s.allergies);
    setExistingConditions(s.conditions);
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
      const complaint =
        selectedComplaint === 'Other (specify below)' && customComplaint.trim()
          ? customComplaint.trim()
          : selectedComplaint;
      const autoDetail = [
        symptomTags.length > 0 ? `Selected symptoms: ${symptomTags.join(', ')}.` : '',
        allergies.length > 0 ? `Allergies/Intolerances: ${allergies.join(', ')}.` : 'No known allergies.',
        existingConditions.length > 0 ? `Existing conditions: ${existingConditions.join(', ')}.` : '',
        extraNotes.trim(),
      ]
        .filter(Boolean)
        .join(' ');

      await api.createEncounter(token, {
        chiefComplaint: complaint,
        symptomsDetail: autoDetail || complaint,
        durationDays: durationDays ? Number(durationDays) : undefined,
        heartRate: heartRate ? Number(heartRate) : undefined,
        systolicBp: systolicBp ? Number(systolicBp) : undefined,
        diastolicBp: diastolicBp ? Number(diastolicBp) : undefined,
        temperatureC: temperatureC ? Number(temperatureC) : undefined,
        spo2: spo2 ? Number(spo2) : undefined,
        symptomTags,
        allergies,
        existingConditions,
      });
      setExtraNotes('');
      setMessage('Assessment generated — review your preliminary causes & any follow-up questions on the right.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit intake');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAnswerFollowUp = async (encounterId: number) => {
    const answers = followUpSelections[encounterId] || {};
    if (Object.keys(answers).length === 0) return;
    setSubmittingFollowUpId(encounterId);
    setError('');
    try {
      const updated = await api.submitFollowUp(token, encounterId, answers);
      setEncounters((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setMessage('Follow-up answers applied — preliminary cause refined and queued for 24h doctor approval.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit follow-up');
    } finally {
      setSubmittingFollowUpId(null);
    }
  };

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
        {/* Left Column: Zero-Typing Dropdown & Chip Intake */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={submitIntake}
            className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <HeartPulse className="w-4 h-4 text-teal-600" />
                Guided Symptom &amp; Allergy Intake
              </div>
              <span className="text-[11px] font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
                Tap &amp; Select
              </span>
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
                  <div className="font-bold">Emergency Red-Flag Preview — Seek Urgent Care</div>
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

            <div className="space-y-3.5">
              {/* Chief Complaint Dropdown */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Primary Concern (Select)
                </label>
                <select
                  value={selectedComplaint}
                  onChange={(e) => setSelectedComplaint(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                >
                  {CHIEF_COMPLAINT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {selectedComplaint === 'Other (specify below)' && (
                  <input
                    value={customComplaint}
                    onChange={(e) => setCustomComplaint(e.target.value)}
                    placeholder="Specify primary concern..."
                    className="mt-2 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    required
                  />
                )}
              </div>

              {/* Duration Dropdown */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Duration
                  </label>
                  <select
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {DURATION_OPTIONS.map((d) => (
                      <option key={d.days} value={d.days}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Vitals Preset
                  </label>
                  <select
                    value={vitalsPresetIdx}
                    onChange={(e) => applyVitalsPreset(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {VITALS_PRESETS.map((v, idx) => (
                      <option key={v.label} value={String(idx)}>
                        {v.label.split('(')[0].trim()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Associated Symptoms Multi-Select Chips */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Associated Symptoms (Tap to toggle)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SYMPTOM_CHIPS.map((sym) => {
                    const active = symptomTags.includes(sym);
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => toggleItem(symptomTags, setSymptomTags, sym)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                          active
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {sym}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Allergies & Intolerances Dropdown + Chips */}
              <div className="p-3 rounded-2xl bg-rose-50/50 border border-rose-200/70 space-y-2">
                <label className="block text-[11px] font-bold text-rose-900">
                  Prior Medicine Allergies / Intolerances (Checked before AI Rx)
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value && !allergies.includes(e.target.value)) {
                      setAllergies([...allergies, e.target.value]);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-rose-200 text-xs bg-white"
                >
                  <option value="">+ Add an allergy or intolerance...</option>
                  {ALLERGY_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                {allergies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {allergies.map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleItem(allergies, setAllergies, a)}
                        className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {a} ×
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Existing Conditions */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                  Existing Conditions (Optional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CONDITION_OPTIONS.map((c) => {
                    const active = existingConditions.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleItem(existingConditions, setExistingConditions, c)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vitals fine-tuning */}
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { label: 'HR', val: heartRate, set: setHeartRate },
                  { label: 'Sys BP', val: systolicBp, set: setSystolicBp },
                  { label: 'Dia BP', val: diastolicBp, set: setDiastolicBp },
                  { label: 'Temp°C', val: temperatureC, set: setTemperatureC },
                  { label: 'SpO2%', val: spo2, set: setSpo2 },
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
                      className="w-full px-2 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                ))}
              </div>

              <input
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="Optional extra note (no typing required)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {submitting ? 'Analyzing Causes & Checking Allergies...' : 'Get Preliminary Cause & Safety Check'}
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

        {/* Right Column: Upfront Cause, Follow-up Q&A, 24h Doctor Approval & Allergy-Safe Rx */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-600" />
              My Clinical Assessments &amp; Prescriptions ({encounters.length})
            </h2>
            {encounters.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                Select your symptoms &amp; allergies on the left to see upfront AI causes, confidence score, and allergy-safe care.
              </div>
            ) : (
              <div className="space-y-4">
                {encounters.map((enc) => {
                  const isApproved =
                    enc.doctorApprovalStatus === 'APPROVED' ||
                    enc.doctorApprovalStatus === 'MODIFIED_BY_DOCTOR';
                  const needsMoreInfo =
                    enc.doctorApprovalStatus === 'NEEDS_MORE_INFO' &&
                    (enc.followUpQuestions?.length || 0) > 0;
                  const currentAnswers = followUpSelections[enc.id] || {};

                  return (
                    <div
                      key={enc.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5 space-y-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900">{enc.chiefComplaint}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {enc.allergies && enc.allergies.length > 0
                              ? `Allergies: ${enc.allergies.join(', ')}`
                              : 'No drug allergies reported'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {enc.confidenceScore != null && (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900 text-white">
                              {enc.confidenceScore}% Confidence
                            </span>
                          )}
                          <TriageBadge level={enc.triageLevel} />
                        </div>
                      </div>

                      {/* 24h Doctor Approval Status Banner */}
                      {isApproved ? (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            <strong>Doctor Verified &amp; Approved</strong>
                            {enc.assignedDoctorName ? ` by ${enc.assignedDoctorName}` : ''} — prescription &amp; care plan released.
                          </span>
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            <strong>Unverified Preliminary Assessment</strong> — Please wait up to{' '}
                            <strong>24 hours</strong> for a licensed doctor to review and approve your diagnosis &amp; medicines.
                          </span>
                        </div>
                      )}

                      {/* Upfront Preliminary Possible Causes */}
                      {enc.preliminaryCauses && enc.preliminaryCauses.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Possible Causes ({isApproved ? 'Doctor Verified' : 'Preliminary / Unverified'})
                          </div>
                          <div className="space-y-2">
                            {enc.preliminaryCauses.map((c, idx) => (
                              <div key={idx} className="bg-white rounded-xl border border-slate-200/80 p-3 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-bold text-slate-900">{c.condition}</span>
                                  <span className="font-bold text-teal-700">{c.confidencePct}%</span>
                                </div>
                                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-teal-500"
                                    style={{ width: `${Math.min(100, c.confidencePct)}%` }}
                                  />
                                </div>
                                {c.reasoning && <p className="text-[11px] text-slate-600">{c.reasoning}</p>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Interactive Follow-Up Questions when confidence is low */}
                      {needsMoreInfo && enc.followUpQuestions && (
                        <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                            <HelpCircle className="w-4 h-4 text-indigo-600" />
                            Quick Follow-Up Needed to Improve Confidence (Tap to Answer)
                          </div>
                          {enc.followUpQuestions.map((q) => (
                            <div key={q.id} className="space-y-1.5">
                              <div className="text-xs font-medium text-slate-800">{q.question}</div>
                              <div className="flex flex-wrap gap-1.5">
                                {q.options.map((opt) => {
                                  const selected = currentAnswers[q.id] === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        setFollowUpSelections((prev) => ({
                                          ...prev,
                                          [enc.id]: { ...(prev[enc.id] || {}), [q.id]: opt },
                                        }))
                                      }
                                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                                        selected
                                          ? 'bg-indigo-600 border-indigo-600 text-white'
                                          : 'bg-white border-indigo-200 text-slate-700 hover:bg-indigo-100'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                          <button
                            type="button"
                            disabled={
                              submittingFollowUpId === enc.id || Object.keys(currentAnswers).length === 0
                            }
                            onClick={() => handleAnswerFollowUp(enc.id)}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {submittingFollowUpId === enc.id
                              ? 'Refining Assessment...'
                              : 'Submit Answers & Refine Cause'}
                          </button>
                        </div>
                      )}

                      {/* Allergy-Safe Medications */}
                      {enc.recommendedMeds && enc.recommendedMeds.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                            <Pill className="w-3.5 h-3.5 text-teal-600" />
                            {isApproved
                              ? 'Doctor-Approved Prescription (Allergy-Checked)'
                              : 'AI-Drafted Medications (Pending Doctor Approval — Do Not Self-Medicate)'}
                          </div>
                          <div className="space-y-1.5">
                            {enc.recommendedMeds.map((m, idx) => (
                              <div
                                key={idx}
                                className={`rounded-xl border p-2.5 text-xs space-y-1 ${
                                  m.allergySafe
                                    ? 'bg-white border-slate-200/80'
                                    : 'bg-rose-50 border-rose-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900">
                                    {m.drugName} ({m.dosage})
                                  </span>
                                  {m.allergySafe ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                      <ShieldCheck className="w-3 h-3" /> Allergy-Safe
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full">
                                      <ShieldAlert className="w-3 h-3" /> Allergy Conflict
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
                            ))}
                          </div>
                        </div>
                      )}

                      {enc.doctorNotes && (
                        <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-xl p-2.5">
                          <strong>Doctor's Note:</strong> {enc.doctorNotes}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Uploaded Lab Reports */}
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
