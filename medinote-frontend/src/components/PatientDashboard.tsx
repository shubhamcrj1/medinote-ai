import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  FlaskConical,
  HeartPulse,
  HelpCircle,
  Layers,
  Pill,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { BiomarkerTrendSeries, Encounter, LabDocument } from '../types';
import { BiomarkerTrends } from './BiomarkerTrends';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

const COMPLAINT_SUGGESTIONS = [
  'Persistent fever & productive cough',
  'Chest tightness & shortness of breath',
  'Increased thirst & fatigue',
  'Sore throat & body ache',
  'Stomach pain & nausea',
  'Headache & dizziness',
];

const DURATION_OPTIONS = [
  { label: '< 24 hrs', days: '1' },
  { label: '1–3 days', days: '3' },
  { label: '4–7 days', days: '5' },
  { label: '1–2 wks', days: '10' },
  { label: '2+ wks', days: '21' },
];

const SYMPTOM_CHIPS = [
  'Fever > 38.5°C',
  'Productive Cough',
  'Dry Cough',
  'Fatigue',
  'Shortness of Breath',
  'Chest Tightness',
  'Sore Throat',
  'Nausea / Vomiting',
  'Dizziness',
  'Body Ache',
];

const ALLERGY_CHIPS = [
  'Penicillin / Amoxicillin',
  'NSAIDs (Ibuprofen / Aspirin)',
  'Sulfa Drugs',
  'Cephalosporins',
  'Lactose Intolerance',
];

const CONDITION_CHIPS = [
  'Type 2 Diabetes',
  'Hypertension',
  'Asthma / COPD',
  'Gastritis',
  'Kidney Disease (CKD)',
];

const VITALS_PRESETS = [
  { label: 'Normal', hr: '78', sbp: '118', dbp: '76', temp: '36.8', spo2: '99' },
  { label: 'Mild Fever', hr: '96', sbp: '120', dbp: '78', temp: '38.3', spo2: '97' },
  { label: 'High Fever', hr: '108', sbp: '116', dbp: '74', temp: '39.4', spo2: '95' },
  { label: 'High BP', hr: '88', sbp: '154', dbp: '96', temp: '37.0', spo2: '98' },
  { label: 'Critical SpO2', hr: '128', sbp: '182', dbp: '104', temp: '37.2', spo2: '90' },
];

const DEMO_SCENARIOS = [
  {
    label: 'High Fever + Penicillin Allergy',
    complaint: 'Persistent fever & productive cough',
    tags: ['Fever > 38.5°C', 'Productive Cough', 'Body Ache'],
    allergies: ['Penicillin / Amoxicillin'],
    conditions: [] as string[],
    hr: '108', sbp: '116', dbp: '74', temp: '39.4', spo2: '95', days: '5',
  },
  {
    label: 'Fatigue (Follow-Up Q&A)',
    complaint: 'Increased thirst & fatigue',
    tags: ['Fatigue'],
    allergies: ['NSAIDs (Ibuprofen / Aspirin)'],
    conditions: ['Gastritis'],
    hr: '86', sbp: '134', dbp: '84', temp: '36.9', spo2: '98', days: '10',
  },
  {
    label: 'Chest Pain (ER Red Flag)',
    complaint: 'Chest tightness & shortness of breath',
    tags: ['Chest Tightness', 'Shortness of Breath', 'Dizziness'],
    allergies: [] as string[],
    conditions: ['Hypertension'],
    hr: '128', sbp: '182', dbp: '104', temp: '37.2', spo2: '90', days: '1',
  },
];

type PatientTab = 'checkin' | 'assessments' | 'labs';

export function PatientDashboard({ token }: { token: string }) {
  const [tab, setTab] = useState<PatientTab>('checkin');
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [labs, setLabs] = useState<LabDocument[]>([]);
  const [trends, setTrends] = useState<BiomarkerTrendSeries[]>([]);

  // Simultaneous 1-tap + typed input states
  const [complaint, setComplaint] = useState('Persistent fever & productive cough');
  const [symptomTags, setSymptomTags] = useState<string[]>(['Fever > 38.5°C', 'Body Ache']);
  const [customSymptom, setCustomSymptom] = useState('');
  const [allergies, setAllergies] = useState<string[]>([]);
  const [customAllergy, setCustomAllergy] = useState('');
  const [existingConditions, setExistingConditions] = useState<string[]>([]);
  const [customCondition, setCustomCondition] = useState('');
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
  if (Number(spo2) > 0 && Number(spo2) < 92) liveWarnings.push('Low SpO2 (<92%)');
  if (Number(systolicBp) >= 180) liveWarnings.push('Severe BP (≥180)');
  if (Number(heartRate) >= 125) liveWarnings.push('High HR (≥125 bpm)');
  if (Number(temperatureC) >= 39.2) liveWarnings.push('High Fever (≥39.2°C)');

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const addCustomTag = (
    raw: string,
    setRaw: (v: string) => void,
    list: string[],
    setList: (v: string[]) => void
  ) => {
    const val = raw.trim();
    if (!val) return;
    if (!list.includes(val)) setList([...list, val]);
    setRaw('');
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
    setComplaint(s.complaint);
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
    if (!complaint.trim()) return;
    setSubmitting(true);
    setMessage('');
    setError('');
    try {
      const autoDetail = [
        symptomTags.length > 0 ? `Symptoms: ${symptomTags.join(', ')}.` : '',
        allergies.length > 0 ? `Allergies: ${allergies.join(', ')}.` : 'No known allergies.',
        existingConditions.length > 0 ? `Conditions: ${existingConditions.join(', ')}.` : '',
        extraNotes.trim(),
      ]
        .filter(Boolean)
        .join(' ');

      await api.createEncounter(token, {
        chiefComplaint: complaint.trim(),
        symptomsDetail: autoDetail || complaint.trim(),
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
      setMessage('Assessment ready.');
      await loadAll();
      setTab('assessments');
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
      setMessage('Assessment refined & queued for doctor review.');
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

  const handleMultiFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);
    setMessage('');
    setError('');
    try {
      if (files.length === 1) {
        await api.uploadLab(token, files[0]);
      } else {
        await api.uploadLabsBatch(token, files);
      }
      setMessage(`Uploaded ${files.length} report(s). Aggregating biomarkers...`);
      await loadAll();
      pollUntilComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const uploadSamplePair = async () => {
    const f1 = new File(
      [
        `CBC & Metabolic Panel\nHbA1c: 7.4 %\nFasting Glucose: 152 mg/dL\nHemoglobin: 11.2 g/dL\nWBC: 11.8 x10^3/uL\n`,
      ],
      'CBC_Metabolic_Baseline.txt',
      { type: 'text/plain' }
    );
    const f2 = new File(
      [
        `Lipid & Thyroid Panel\nLDL Cholesterol: 158 mg/dL\nHDL Cholesterol: 38 mg/dL\nTSH: 5.6 mIU/L\nVitamin D: 18 ng/mL\n`,
      ],
      'Lipid_Thyroid_Panel.txt',
      { type: 'text/plain' }
    );
    setUploading(true);
    try {
      await api.uploadLabsBatch(token, [f1, f2]);
      setMessage('Uploaded 2 sample reports — aggregated into unified panel.');
      await loadAll();
      pollUntilComplete();
    } finally {
      setUploading(false);
    }
  };

  const latestEncounter = encounters[0];

  return (
    <div className="space-y-5">
      {/* Clean Top Workspace Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl p-2 shadow-2xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'checkin' as const, label: 'New Check-In', icon: HeartPulse },
            {
              id: 'assessments' as const,
              label: `My Assessments (${encounters.length})`,
              icon: FileText,
            },
            {
              id: 'labs' as const,
              label: `Labs & Trends (${labs.length})`,
              icon: FlaskConical,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 px-2 text-[11px] text-slate-500">
          {trends.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 font-semibold">
              <Layers className="w-3 h-3" /> {trends.length} Aggregated Biomarkers
            </span>
          )}
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {error}
        </div>
      )}

      {/* TAB 1: NEW CHECK-IN (Clear Input Left | Output/Next-Step Preview Right) */}
      {tab === 'checkin' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* INPUT PANEL */}
          <form
            onSubmit={submitIntake}
            className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-teal-600 text-white text-[10px] font-bold uppercase tracking-wider">
                    Input
                  </span>
                  <h2 className="font-bold text-slate-900 text-base">Symptom &amp; Allergy Intake</h2>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">Tap suggestions or type your own</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_SCENARIOS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => applyScenario(s)}
                    className="px-2.5 py-1 rounded-full bg-slate-50 hover:bg-teal-50 border border-slate-200 text-[11px] font-medium text-slate-700 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 inline mr-1 text-teal-600" />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {liveWarnings.length > 0 && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Red-Flag Vitals:</strong> {liveWarnings.join(' · ')}
                </span>
              </div>
            )}

            {/* 1. Primary Concern: Simultaneous Typed Input + 1-Tap Chips */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">1. Primary Concern</label>
              <input
                required
                value={complaint}
                onChange={(e) => setComplaint(e.target.value)}
                placeholder="Type your main symptom or pick below..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
              <div className="flex flex-wrap gap-1.5">
                {COMPLAINT_SUGGESTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setComplaint(opt)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                      complaint === opt
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Associated Symptoms: 1-Tap Chips + Custom Typed Input */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">2. Associated Symptoms</label>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...SYMPTOM_CHIPS, ...symptomTags])).map((sym) => {
                  const active = symptomTags.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => toggleItem(symptomTags, setSymptomTags, sym)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                        active
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  value={customSymptom}
                  onChange={(e) => setCustomSymptom(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomTag(customSymptom, setCustomSymptom, symptomTags, setSymptomTags);
                    }
                  }}
                  placeholder="Type another symptom & press Add..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    addCustomTag(customSymptom, setCustomSymptom, symptomTags, setSymptomTags)
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {/* 3. Allergies & Conditions: 1-Tap + Custom Typed Input */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-2xl bg-rose-50/50 border border-rose-200/70 space-y-2">
                <label className="block text-xs font-bold text-rose-900">3. Medicine Allergies</label>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...ALLERGY_CHIPS, ...allergies])).map((a) => {
                    const active = allergies.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleItem(allergies, setAllergies, a)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer ${
                          active
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-white border-rose-200 text-rose-900'
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={customAllergy}
                    onChange={(e) => setCustomAllergy(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomTag(customAllergy, setCustomAllergy, allergies, setAllergies);
                      }
                    }}
                    placeholder="Other allergy..."
                    className="flex-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addCustomTag(customAllergy, setCustomAllergy, allergies, setAllergies)
                    }
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <label className="block text-xs font-bold text-slate-800">4. Existing Conditions</label>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...CONDITION_CHIPS, ...existingConditions])).map((c) => {
                    const active = existingConditions.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleItem(existingConditions, setExistingConditions, c)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={customCondition}
                    onChange={(e) => setCustomCondition(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomTag(
                          customCondition,
                          setCustomCondition,
                          existingConditions,
                          setExistingConditions
                        );
                      }
                    }}
                    placeholder="Other condition..."
                    className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addCustomTag(
                        customCondition,
                        setCustomCondition,
                        existingConditions,
                        setExistingConditions
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* 5. Duration & Vitals */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">5. Duration &amp; Vitals</label>
                <div className="flex flex-wrap gap-1">
                  {VITALS_PRESETS.map((v, idx) => (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() => applyVitalsPreset(String(idx))}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                        vitalsPresetIdx === String(idx)
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Duration</label>
                  <select
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {DURATION_OPTIONS.map((d) => (
                      <option key={d.days} value={d.days}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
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
            </div>

            <input
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Optional extra note for your doctor..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Analyzing & Checking Allergies...' : 'Submit & Get Preliminary Assessment'}
            </button>
          </form>

          {/* RIGHT SIDE: CLEAR OUTPUT ZONE PREVIEW + QUICK MULTI-LAB DROP */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-400">
                  Output Zone · Latest Result
                </span>
                {latestEncounter && <TriageBadge level={latestEncounter.triageLevel} />}
              </div>

              {!latestEncounter ? (
                <div className="py-6 text-xs text-slate-400 space-y-2">
                  <p className="text-slate-200 font-semibold text-sm">Your AI assessment appears here</p>
                  <p>1. Preliminary causes with confidence %</p>
                  <p>2. Allergy-safe medicine draft</p>
                  <p>3. 24h licensed doctor verification</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="font-bold text-base">{latestEncounter.chiefComplaint}</div>
                  {latestEncounter.preliminaryCauses?.[0] && (
                    <div className="p-3 rounded-2xl bg-slate-800/90 border border-slate-700 text-xs space-y-1">
                      <div className="flex justify-between font-bold">
                        <span>{latestEncounter.preliminaryCauses[0].condition}</span>
                        <span className="text-teal-400">
                          {latestEncounter.preliminaryCauses[0].confidencePct}%
                        </span>
                      </div>
                      <p className="text-slate-300 text-[11px]">
                        {latestEncounter.preliminaryCauses[0].reasoning}
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab('assessments')}
                    className="w-full py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-semibold cursor-pointer"
                  >
                    Open Full Assessment &amp; Prescriptions →
                  </button>
                </div>
              )}
            </div>

            {/* Quick Multi-Report Upload Card */}
            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                  <Upload className="w-4 h-4 text-teal-600" />
                  Upload Lab Reports (Multi-File)
                </div>
                <button
                  type="button"
                  onClick={uploadSamplePair}
                  disabled={uploading}
                  className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  + 2 Sample Panels
                </button>
              </div>
              <input
                type="file"
                multiple
                accept=".pdf,.txt"
                onChange={(e) => handleMultiFileUpload(e.target.files)}
                disabled={uploading}
                className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer"
              />
              <p className="text-[11px] text-slate-500">
                Select 1 or more PDF/TXT reports — biomarkers are automatically aggregated into one unified panel.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DEDICATED ASSESSMENTS & PRESCRIPTIONS OUTPUT */}
      {tab === 'assessments' && (
        <div className="space-y-4">
          {encounters.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-xs text-slate-500">
              No check-ins yet. Start a New Check-In to see your assessment.
            </div>
          ) : (
            encounters.map((enc) => {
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
                  className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <div className="font-bold text-base text-slate-900">{enc.chiefComplaint}</div>
                      <div className="text-[11px] text-slate-500">
                        {enc.allergies?.length ? `Allergies: ${enc.allergies.join(', ')}` : 'No allergies'}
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

                  {isApproved ? (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        <strong>Doctor Approved</strong>
                        {enc.assignedDoctorName ? ` by ${enc.assignedDoctorName}` : ''}
                      </span>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        <strong>Pending Doctor Review (24h SLA)</strong> — Preliminary AI output.
                      </span>
                    </div>
                  )}

                  {needsMoreInfo && enc.followUpQuestions && (
                    <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                        <HelpCircle className="w-4 h-4 text-indigo-600" />
                        Quick Follow-Up (Improves Confidence)
                      </div>
                      {enc.followUpQuestions.map((q) => (
                        <div key={q.id} className="space-y-1.5">
                          <div className="text-xs font-medium text-slate-800">{q.question}</div>
                          <div className="flex flex-wrap gap-1.5">
                            {q.options.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setFollowUpSelections((prev) => ({
                                    ...prev,
                                    [enc.id]: { ...(prev[enc.id] || {}), [q.id]: opt },
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                                  currentAnswers[q.id] === opt
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : 'bg-white border-indigo-200 text-slate-700'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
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
                        {submittingFollowUpId === enc.id ? 'Refining...' : 'Refine Assessment'}
                      </button>
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-4">
                    {/* Preliminary Causes */}
                    {enc.preliminaryCauses && enc.preliminaryCauses.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Possible Causes
                        </div>
                        {enc.preliminaryCauses.map((c, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                            <div className="flex justify-between text-xs font-bold text-slate-900">
                              <span>{c.condition}</span>
                              <span className="text-teal-700">{c.confidencePct}%</span>
                            </div>
                            <p className="text-[11px] text-slate-600">{c.reasoning}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Allergy-Safe Medications */}
                    {enc.recommendedMeds && enc.recommendedMeds.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                          <Pill className="w-3.5 h-3.5 text-teal-600" />
                          {isApproved ? 'Approved Prescription' : 'Draft Medications (Unverified)'}
                        </div>
                        {enc.recommendedMeds.map((m, idx) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border text-xs space-y-1 ${
                              m.allergySafe ? 'bg-slate-50 border-slate-200' : 'bg-rose-50 border-rose-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                {m.drugName} ({m.dosage})
                              </span>
                              {m.allergySafe ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                  <ShieldCheck className="w-3 h-3" /> Safe
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full">
                                  <ShieldAlert className="w-3 h-3" /> Conflict
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {m.frequency} · {m.duration}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {enc.doctorNotes && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <strong>Doctor's Note:</strong> {enc.doctorNotes}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: UNIFIED AGGREGATED LABS & TRENDS */}
      {tab === 'labs' && (
        <div className="space-y-5">
          {/* Multi-file upload bar */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div>
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Upload className="w-4 h-4 text-teal-600" />
                Upload Single or Multiple Lab Reports
              </h2>
              <p className="text-[11px] text-slate-500">
                All uploaded reports are merged into your Unified Biomarker Panel below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="file"
                multiple
                accept=".pdf,.txt"
                onChange={(e) => handleMultiFileUpload(e.target.files)}
                disabled={uploading}
                className="text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white cursor-pointer"
              />
              <button
                type="button"
                onClick={uploadSamplePair}
                disabled={uploading}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                + 2 Sample Panels
              </button>
            </div>
          </div>

          {/* Unified Aggregated Biomarker Table */}
          {trends.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600" />
                  Unified Aggregated Biomarker Panel ({trends.length} Markers)
                </h3>
                <span className="text-[11px] text-slate-500">
                  Merged across {labs.length} uploaded report(s)
                </span>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {trends.map((t) => {
                  const latestSource = t.points[t.points.length - 1]?.fileName;
                  return (
                    <div
                      key={t.name}
                      className="p-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 truncate">{t.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {latestSource} · Ref {t.referenceRange}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-xs font-bold text-slate-900">
                          {t.latestValue} {t.unit}
                        </div>
                        <BiomarkerBadge status={t.latestStatus} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <BiomarkerTrends trends={trends} />

          {/* Individual Source Files */}
          {labs.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Source Documents ({labs.length})</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {labs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-2xl border border-slate-200/70 bg-slate-50/50 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 truncate">{doc.fileName}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                        {doc.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {doc.biomarkers.length} biomarkers · {doc.abnormalCount} abnormal
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
