import { useEffect, useState } from 'react';
import { FileText, HeartPulse, PlusCircle, Upload } from 'lucide-react';
import { api } from '../api';
import type { Encounter, LabDocument } from '../types';
import { BiomarkerBadge, TriageBadge } from './TriageBadge';

export function PatientDashboard({ token }: { token: string }) {
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [labs, setLabs] = useState<LabDocument[]>([]);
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

  const loadAll = async () => {
    const [e, l] = await Promise.all([api.listEncounters(token), api.listLabs(token)]);
    setEncounters(e);
    setLabs(l);
  };

  useEffect(() => {
    loadAll();
  }, [token]);

  const submitIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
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
      setMessage('Intake submitted! AI triage & SOAP summary generated.');
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setMessage('');
    try {
      await api.uploadLab(token, file);
      setMessage(`Uploaded ${file.name}. Extracting biomarkers & indexing for RAG...`);
      setTimeout(loadAll, 1200);
    } finally {
      setUploading(false);
    }
  };

  const uploadSampleLab = async () => {
    const sample = `Comprehensive Lab Report\nHbA1c: 6.8 %\nFasting Glucose: 132 mg/dL\nHemoglobin: 11.4 g/dL\nWBC: 12.6 x10^3/uL\nLDL Cholesterol: 145 mg/dL\nTSH: 5.2 mIU/L\nVitamin D: 21 ng/mL\n`;
    const file = new File([sample], 'Sample_CBC_Metabolic_Panel.txt', { type: 'text/plain' });
    await handleFileUpload(file);
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-6">
        <form onSubmit={submitIntake} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-white">
            <HeartPulse className="w-4 h-4 text-teal-400" />
            New Symptom &amp; Vitals Intake
          </div>

          {message && (
            <div className="p-3 rounded-lg bg-teal-500/10 border border-teal-500/30 text-teal-300 text-xs">
              {message}
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1">Chief Complaint</label>
            <input
              required
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="e.g., Persistent cough and mild fever"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Detailed Symptoms</label>
            <textarea
              required
              rows={3}
              value={symptomsDetail}
              onChange={(e) => setSymptomsDetail(e.target.value)}
              placeholder="Describe onset, triggers, severity, and medications tried..."
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Duration (days)</label>
              <input
                type="number"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">HR (bpm)</label>
              <input
                type="number"
                value={heartRate}
                onChange={(e) => setHeartRate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">SpO2 (%)</label>
              <input
                type="number"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Sys BP</label>
              <input
                type="number"
                value={systolicBp}
                onChange={(e) => setSystolicBp(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Dia BP</label>
              <input
                type="number"
                value={diastolicBp}
                onChange={(e) => setDiastolicBp(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Temp (°C)</label>
              <input
                type="number"
                step="0.1"
                value={temperatureC}
                onChange={(e) => setTemperatureC(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-sm transition disabled:opacity-50"
          >
            <PlusCircle className="w-4 h-4" />
            {submitting ? 'Submitting & Triaging...' : 'Submit Clinical Intake'}
          </button>
        </form>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Upload className="w-4 h-4 text-sky-400" />
              Upload Lab Report (PDF / TXT)
            </div>
            <button
              type="button"
              onClick={uploadSampleLab}
              disabled={uploading}
              className="text-xs px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-300"
            >
              + Sample Lab
            </button>
          </div>
          <label className="block border-2 border-dashed border-slate-700 hover:border-teal-500/60 rounded-xl p-5 text-center cursor-pointer transition">
            <input
              type="file"
              accept=".pdf,.txt,.md,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f);
              }}
            />
            <p className="text-xs text-slate-300">
              {uploading ? 'Uploading...' : 'Click to choose a PDF or text lab report'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Async biomarker extraction + RAG vector indexing
            </p>
          </label>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-white">My Clinical Encounters</h2>
          {encounters.length === 0 ? (
            <p className="text-sm text-slate-400">No encounters submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {encounters.map((enc) => (
                <div key={enc.id} className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-white text-sm">{enc.chiefComplaint}</div>
                      <div className="text-xs text-slate-400">
                        {new Date(enc.createdAt).toLocaleString()} • Status: {enc.status}
                      </div>
                    </div>
                    <TriageBadge level={enc.triageLevel} />
                  </div>
                  <p className="text-xs text-slate-300 bg-slate-900/80 p-3 rounded-lg border border-slate-800/80">
                    {enc.patientFriendlySummary}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-white">
            <FileText className="w-4 h-4 text-sky-400" />
            My Lab Reports &amp; Biomarkers
          </div>
          {labs.map((lab) => (
            <div key={lab.id} className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-white">{lab.fileName}</div>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {lab.status}
                </span>
              </div>
              {lab.aiSummary && <p className="text-xs text-slate-300">{lab.aiSummary}</p>}
              {lab.biomarkers.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-2">
                  {lab.biomarkers.map((b, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs"
                    >
                      <div>
                        <div className="font-medium text-slate-200">{b.name}</div>
                        <div className="text-[11px] text-slate-500">Ref: {b.referenceRange}</div>
                      </div>
                      <div className="text-right space-y-1">
                        <div className="font-semibold text-white">
                          {b.value} {b.unit}
                        </div>
                        <BiomarkerBadge status={b.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
