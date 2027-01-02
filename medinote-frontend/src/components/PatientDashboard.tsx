import { useEffect, useRef, useState } from 'react';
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
  X,
} from 'lucide-react';
import { api } from '../api';
import type { BiomarkerResult, BiomarkerTrendSeries, Encounter, LabDocument } from '../types';
import { BiomarkerTrends } from './BiomarkerTrends';
import { ProcessingModal, type ProcessStep } from './ProcessingModal';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

const LAB_PARSE_STEPS: ProcessStep[] = [
  { label: 'Uploading & reading image / PDF', thresholdPct: 25 },
  { label: 'Extracting biomarkers & lab reference ranges', thresholdPct: 55 },
  { label: 'Summarizing findings & indexing clinical RAG', thresholdPct: 85 },
  { label: 'Finalizing unified biomarker panel', thresholdPct: 100 },
];

const LAB_FLAVOR_TEXTS = [
  'Reading every line and lab margin like a hawk-eyed resident...',
  'Checking report-specific reference intervals — because every lab calibrates differently...',
  'Spotting both numeric values and qualitative markers (HLA-B27, ANA, ASO)...',
  'Indexing your findings into our clinical memory for faster doctor review...',
];

const ASSESSMENT_STEPS: ProcessStep[] = [
  { label: 'Scoring vitals & NEWS2 clinical acuity', thresholdPct: 28 },
  { label: 'Correlating lab biomarkers & allergies', thresholdPct: 58 },
  { label: 'Running safety & contraindication guardrails', thresholdPct: 84 },
  { label: 'Finalizing differential & safe medication draft', thresholdPct: 100 },
];

const ASSESSMENT_FLAVOR_TEXTS = [
  'Cross-checking your allergies so zero risky medications slip through...',
  'Correlating your vitals with any uploaded lab biomarkers...',
  'Running deterministic NEWS2 & red-flag safety checks...',
  'Drafting an evidence-based preliminary assessment for your doctor...',
];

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
  const [activeBatchDocIds, setActiveBatchDocIds] = useState<number[]>([]);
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
  const [labProgressPct, setLabProgressPct] = useState(0);
  const [assessmentProgressPct, setAssessmentProgressPct] = useState(0);
  const [showLabNudge, setShowLabNudge] = useState(false);
  const [skippedLabNudge, setSkippedLabNudge] = useState(false);
  const [highlightLabCard, setHighlightLabCard] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const labUploadRef = useRef<HTMLDivElement>(null);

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

  const executeSubmitIntake = async () => {
    if (!complaint.trim()) return;
    setSubmitting(true);
    setAssessmentProgressPct(14);
    setMessage('');
    setError('');
    const timer = setInterval(() => {
      setAssessmentProgressPct((prev) => (prev < 88 ? Math.min(88, prev + 11) : prev));
    }, 650);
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
      setAssessmentProgressPct(100);
      setExtraNotes('');
      setMessage('Assessment & biomarker correlation complete.');
      await loadAll();
      setTimeout(() => {
        setSubmitting(false);
        setTab('assessments');
      }, 350);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit intake');
      setSubmitting(false);
    } finally {
      clearInterval(timer);
    }
  };

  const submitIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint.trim()) return;
    // If user hasn't uploaded any lab report yet and hasn't skipped, nudge once (non-compulsory)
    if (labs.length === 0 && !skippedLabNudge) {
      setShowLabNudge(true);
      return;
    }
    await executeSubmitIntake();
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

  const waitForLabCompletion = async (batchIds: number[]) => {
    for (let attempt = 0; attempt < 45; attempt++) {
      await new Promise((r) => setTimeout(r, 750));
      const latest = await loadAll();
      const batchDocs = latest.filter((d) => batchIds.includes(d.id));
      const pending = batchDocs.filter((d) => d.status === 'PROCESSING' || d.status === 'UPLOADED');
      if (pending.length === 0) {
        setLabProgressPct(100);
        const failed = batchDocs.filter((d) => d.status === 'FAILED');
        if (failed.length > 0 && failed[0].errorMessage) {
          setError(`${failed[0].fileName}: ${failed[0].errorMessage}`);
        } else {
          setMessage(
            batchDocs.length > 1
              ? `Parsed ${batchDocs.length} lab reports! Cumulative biomarkers & reference ranges are ready.`
              : 'Lab report parsed! Biomarkers & reference ranges are ready.'
          );
        }
        return;
      }
      const avgPct = Math.round(
        pending.reduce((sum, d) => sum + (d.progressPct ?? 25), 0) / pending.length
      );
      setLabProgressPct((prev) => Math.max(prev, Math.min(94, avgPct)));
    }
    setLabProgressPct(100);
  };

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';

    // Clear previous upload results before starting the new upload batch
    setActiveBatchDocIds([]);
    setUploading(true);
    setLabProgressPct(12);
    setMessage('');
    setError('');
    try {
      let batchIds: number[];
      if (files.length === 1) {
        const doc = await api.uploadLab(token, files[0]);
        batchIds = [doc.id];
      } else {
        const docs = await api.uploadLabsBatch(token, files);
        batchIds = docs.map((d) => d.id);
      }
      setActiveBatchDocIds(batchIds);
      setLabProgressPct(25);
      await loadAll();
      await waitForLabCompletion(batchIds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setTimeout(() => setUploading(false), 300);
    }
  };

  const activeBatchLabs = labs.filter((doc) => activeBatchDocIds.includes(doc.id));

  const allParsedBiomarkers: (BiomarkerResult & { sourceFile?: string })[] = (() => {
    const map = new Map<string, BiomarkerResult & { sourceFile?: string }>();
    for (const doc of activeBatchLabs) {
      for (const b of doc.biomarkers || []) {
        if (!map.has(b.name.toLowerCase())) {
          map.set(b.name.toLowerCase(), { ...b, sourceFile: doc.fileName });
        }
      }
    }
    return Array.from(map.values());
  })();

  const latestEncounter = encounters[0];

  return (
    <div className="space-y-5">
      {/* Blocking Percentage-Based Waiting Modals */}
      <ProcessingModal
        open={uploading}
        title="Parsing Lab Reports"
        progressPct={labProgressPct}
        steps={LAB_PARSE_STEPS}
        flavorTexts={LAB_FLAVOR_TEXTS}
      />
      <ProcessingModal
        open={submitting}
        title="Generating Clinical Assessment"
        progressPct={assessmentProgressPct}
        steps={ASSESSMENT_STEPS}
        flavorTexts={ASSESSMENT_FLAVOR_TEXTS}
      />

      {/* Optional Lab Report Redirect Nudge (First Click Without Labs) */}
      {showLabNudge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                  <FlaskConical className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Have a Lab Report Handy?</h3>
                  <p className="text-[11px] text-slate-500">Optional — but makes diagnosis much sharper</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLabNudge(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Uploading a PDF or photo of your recent lab tests helps our engine correlate biomarkers (e.g., Creatinine, HbA1c, TSH, HLA-B27, ANA) and avoid kidney/liver medication conflicts. You can also skip and continue without one.
            </p>
            <div className="flex flex-wrap gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowLabNudge(false);
                  setSkippedLabNudge(true);
                  executeSubmitIntake();
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Skip &amp; Continue Without Report
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLabNudge(false);
                  setHighlightLabCard(true);
                  labUploadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setTimeout(() => setHighlightLabCard(false), 3000);
                }}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Add Lab Report
              </button>
            </div>
          </div>
        </div>
      )}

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
                disabled={uploading || submitting}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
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
          {allParsedBiomarkers.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 font-semibold">
              <Layers className="w-3 h-3" /> {allParsedBiomarkers.length} Parsed Biomarkers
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

      {/* TAB 1: NEW CHECK-IN (Prominent Top Lab Upload + Input Left | Output Preview Right) */}
      {tab === 'checkin' && (
        <div className="space-y-5">
          {/* TOP-PLACED LAB UPLOAD BANNER */}
          <div
            ref={labUploadRef}
            className={`bg-white rounded-3xl p-4 sm:p-5 border transition shadow-xs space-y-3 ${
              highlightLabCard
                ? 'border-teal-500 ring-4 ring-teal-500/20'
                : 'border-slate-200/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
                    Step 1 · Optional
                  </span>
                  <h2 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-teal-600" />
                    Upload Lab Reports (Photos, PDFs, or TXT)
                  </h2>
                </div>
                <p className="text-[11px] text-slate-500">
                  Supports lab photos (JPG/PNG), PDFs &amp; text — prioritizes your lab&apos;s own reference ranges first, then standard limits.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  multiple
                  accept=".pdf,.txt,.jpg,.jpeg,.png,.webp,image/*"
                  onChange={handleMultiFileUpload}
                  disabled={uploading || submitting}
                  className="text-xs text-slate-500 file:mr-2.5 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-teal-600 file:text-white hover:file:bg-teal-700 cursor-pointer"
                />
              </div>
            </div>

            {allParsedBiomarkers.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Parsed Biomarkers ({allParsedBiomarkers.length}) · {activeBatchLabs.length} Report{activeBatchLabs.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveBatchDocIds([])}
                    className="text-[11px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    Clear Results
                  </button>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Biomarker</th>
                        <th className="px-3.5 py-2.5 font-semibold">Result</th>
                        <th className="px-3.5 py-2.5 font-semibold">Unit</th>
                        <th className="px-3.5 py-2.5 font-semibold">Reference Range</th>
                        {activeBatchLabs.length > 1 && <th className="px-3.5 py-2.5 font-semibold">Report</th>}
                        <th className="px-3.5 py-2.5 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {allParsedBiomarkers.map((b, idx) => (
                        <tr
                          key={idx}
                          className={
                            b.status === 'CRITICAL'
                              ? 'bg-rose-50/40'
                              : b.status === 'HIGH' || b.status === 'LOW'
                              ? 'bg-amber-50/30'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900">{b.name}</td>
                          <td className="px-3.5 py-2.5 font-bold text-slate-900">{b.displayValue || b.value}</td>
                          <td className="px-3.5 py-2.5 text-slate-500">
                            {b.unit && b.unit !== 'Qualitative' ? b.unit : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            <span>{b.referenceRange || 'Not specified'}</span>
                            <span className="ml-1.5 text-[10px] text-slate-400">
                              ({b.rangeSource === 'REPORT' ? 'Lab' : 'Std'})
                            </span>
                          </td>
                          {activeBatchLabs.length > 1 && (
                            <td className="px-3.5 py-2.5 text-slate-400 max-w-[140px] truncate">{b.sourceFile}</td>
                          )}
                          <td className="px-3.5 py-2.5 text-right">
                            <BiomarkerBadge status={b.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* INPUT PANEL */}
          <form
            onSubmit={submitIntake}
            className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-5 shadow-xs"
          >
            <div className="space-y-3 pb-4 border-b border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-slate-900 text-lg">Health Check-In</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tap any suggestion below or type in your own words
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 mr-1">Try an example:</span>
                {DEMO_SCENARIOS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => applyScenario(s)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50/70 hover:bg-teal-100/80 border border-teal-200/80 text-xs font-semibold text-teal-800 cursor-pointer transition"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {liveWarnings.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Urgent Vitals Detected:</strong> {liveWarnings.join(' · ')}
                </span>
              </div>
            )}

            {/* 1. Primary Concern: Simultaneous Typed Input + Tactile Suggestion Cards */}
            <div className="space-y-2.5">
              <label className="block text-sm font-bold text-slate-800">
                1. What brings you in today?
              </label>
              <input
                required
                value={complaint}
                onChange={(e) => setComplaint(e.target.value)}
                placeholder="Describe your main concern or pick a common reason below..."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/40 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
              />
              <div className="grid sm:grid-cols-2 gap-2 pt-0.5">
                {COMPLAINT_SUGGESTIONS.map((opt) => {
                  const active = complaint === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setComplaint(opt)}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-left text-xs sm:text-sm font-medium border cursor-pointer transition ${
                        active
                          ? 'bg-teal-600 border-teal-600 text-white shadow-xs'
                          : 'bg-slate-50/80 border-slate-200/90 text-slate-700 hover:bg-teal-50/60 hover:border-teal-300'
                      }`}
                    >
                      <span className="truncate">{opt}</span>
                      {active && <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Associated Symptoms: Larger 1-Tap Chips + Custom Typed Input */}
            <div className="space-y-2.5">
              <label className="block text-sm font-bold text-slate-800">
                2. Any other symptoms?
              </label>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...SYMPTOM_CHIPS, ...symptomTags])).map((sym) => {
                  const active = symptomTags.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => toggleItem(symptomTags, setSymptomTags, sym)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border cursor-pointer transition ${
                        active
                          ? 'bg-teal-600 border-teal-600 text-white shadow-xs'
                          : 'bg-slate-50/80 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {active ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      {sym}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-0.5">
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
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    addCustomTag(customSymptom, setCustomSymptom, symptomTags, setSymptomTags)
                  }
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {/* 3. Allergies & Conditions: Clear Cards + Comfortable Chips */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200/80 space-y-2.5">
                <label className="block text-xs sm:text-sm font-bold text-rose-900">
                  3. Medicine Allergies
                </label>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...ALLERGY_CHIPS, ...allergies])).map((a) => {
                    const active = allergies.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleItem(allergies, setAllergies, a)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition ${
                          active
                            ? 'bg-rose-600 border-rose-600 text-white shadow-2xs'
                            : 'bg-white border-rose-200 text-rose-900 hover:bg-rose-50'
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 pt-0.5">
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
                    className="flex-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addCustomTag(customAllergy, setCustomAllergy, allergies, setAllergies)
                    }
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer transition"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2.5">
                <label className="block text-xs sm:text-sm font-bold text-slate-800">
                  4. Existing Conditions
                </label>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...CONDITION_CHIPS, ...existingConditions])).map((c) => {
                    const active = existingConditions.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleItem(existingConditions, setExistingConditions, c)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 pt-0.5">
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
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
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
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* 5. Duration & Vitals */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-bold text-slate-800">
                  5. Duration &amp; Vital Signs
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {VITALS_PRESETS.map((v, idx) => (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() => applyVitalsPreset(String(idx))}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                        vitalsPresetIdx === String(idx)
                          ? 'bg-slate-900 border-slate-900 text-white shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Duration</label>
                  <select
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
                  >
                    {DURATION_OPTIONS.map((d) => (
                      <option key={d.days} value={d.days}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                {[
                  { label: 'Heart Rate', val: heartRate, set: setHeartRate },
                  { label: 'Top BP', val: systolicBp, set: setSystolicBp },
                  { label: 'Bottom BP', val: diastolicBp, set: setDiastolicBp },
                  { label: 'Temp (°C)', val: temperatureC, set: setTemperatureC },
                  { label: 'Oxygen (%)', val: spo2, set: setSpo2 },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-slate-50/40 focus:bg-white"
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

          {/* RIGHT SIDE: CLEAR OUTPUT ZONE PREVIEW WITH BIOMARKERS */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-400">
                  Output Zone · Latest Result
                </span>
                {latestEncounter && <TriageBadge level={latestEncounter.triageLevel} />}
              </div>

              {!latestEncounter ? (
                <div className="py-5 text-xs text-slate-400 space-y-2">
                  <p className="text-slate-200 font-semibold text-sm">Your AI assessment appears here</p>
                  <p>1. Preliminary causes with confidence %</p>
                  <p>2. Allergy &amp; renal-safe medicine draft</p>
                  <p>3. Correlated lab biomarkers &amp; 24h doctor review</p>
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

                  {allParsedBiomarkers.length > 0 && (
                    <div className="p-3 rounded-2xl bg-slate-800/60 border border-slate-700/80 space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
                        Correlated Lab Biomarkers ({allParsedBiomarkers.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {allParsedBiomarkers.slice(0, 6).map((b, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900/90 border border-slate-700 text-[11px]"
                          >
                            <span className="font-semibold text-white">{b.name}:</span>
                            <span className="text-slate-300">
                              {b.displayValue || b.value}
                              {b.unit && b.unit !== 'Qualitative' ? ` ${b.unit}` : ''}
                            </span>
                            <BiomarkerBadge status={b.status} />
                          </span>
                        ))}
                      </div>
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

                  {allParsedBiomarkers.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
                        Lab Biomarkers Factored Into Assessment ({allParsedBiomarkers.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {allParsedBiomarkers.map((b, i) => (
                          <div
                            key={i}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200/80 text-[11px]"
                          >
                            <span className="font-semibold text-slate-900">{b.name}</span>
                            <span className="text-slate-600">
                              {b.displayValue || b.value}
                              {b.unit && b.unit !== 'Qualitative' ? ` ${b.unit}` : ''}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              ({b.rangeSource === 'REPORT' ? 'Lab Ref' : 'Std Ref'}: {b.referenceRange})
                            </span>
                            <BiomarkerBadge status={b.status} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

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
                Upload Single or Multiple Lab Reports (Photos, PDFs, or TXT)
              </h2>
              <p className="text-[11px] text-slate-500">
                All uploaded reports are merged into your Unified Biomarker Panel below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="file"
                multiple
                accept=".pdf,.txt,.jpg,.jpeg,.png,.webp,image/*"
                onChange={handleMultiFileUpload}
                disabled={uploading || submitting}
                className="text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white cursor-pointer"
              />
            </div>
          </div>

          {/* Unified Aggregated Biomarker Table */}
          {allParsedBiomarkers.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600" />
                  Parsed Biomarker Table ({allParsedBiomarkers.length} Markers)
                </h3>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-slate-500">
                    Current upload: {activeBatchLabs.length} report{activeBatchLabs.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveBatchDocIds([])}
                    className="text-[11px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Biomarker</th>
                      <th className="px-4 py-2.5 font-semibold">Result</th>
                      <th className="px-4 py-2.5 font-semibold">Unit</th>
                      <th className="px-4 py-2.5 font-semibold">Reference Range</th>
                      {activeBatchLabs.length > 1 && <th className="px-4 py-2.5 font-semibold">Source Report</th>}
                      <th className="px-4 py-2.5 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {allParsedBiomarkers.map((b, idx) => (
                      <tr
                        key={idx}
                        className={
                          b.status === 'CRITICAL'
                            ? 'bg-rose-50/40'
                            : b.status === 'HIGH' || b.status === 'LOW'
                            ? 'bg-amber-50/30'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{b.name}</td>
                        <td className="px-4 py-2.5 font-bold text-slate-900">{b.displayValue || b.value}</td>
                        <td className="px-4 py-2.5 text-slate-500">
                          {b.unit && b.unit !== 'Qualitative' ? b.unit : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          <span>{b.referenceRange || 'Not specified'}</span>
                          <span className="ml-1.5 text-[10px] text-slate-400">
                            ({b.rangeSource === 'REPORT' ? 'Lab' : 'Std'})
                          </span>
                        </td>
                        {activeBatchLabs.length > 1 && (
                          <td className="px-4 py-2.5 text-slate-400 max-w-[160px] truncate">{b.sourceFile}</td>
                        )}
                        <td className="px-4 py-2.5 text-right">
                          <BiomarkerBadge status={b.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <BiomarkerTrends trends={trends} />

          {/* Individual Source Files in Current Batch */}
          {activeBatchLabs.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Current Upload Documents ({activeBatchLabs.length})</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {activeBatchLabs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-2xl border border-slate-200/70 bg-slate-50/50 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 truncate">{doc.fileName}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          doc.status === 'COMPLETED'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : doc.status === 'FAILED'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-amber-50 border-amber-200 text-amber-700'
                        }`}
                      >
                        {doc.status}
                        {doc.status === 'PROCESSING' && doc.progressPct != null
                          ? ` ${doc.progressPct}%`
                          : ''}
                      </span>
                    </div>
                    {doc.errorMessage ? (
                      <div className="text-[11px] text-rose-600 font-medium">{doc.errorMessage}</div>
                    ) : (
                      <div className="text-[11px] text-slate-500">
                        {doc.biomarkers.length} biomarkers · {doc.abnormalCount} abnormal
                      </div>
                    )}
                    {doc.biomarkers.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {doc.biomarkers.map((b, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200/80 text-[10px]"
                          >
                            <span className="font-semibold text-slate-800">{b.name}:</span>
                            <span>{b.displayValue || b.value}</span>
                            <BiomarkerBadge status={b.status} />
                          </span>
                        ))}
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
  );
}
