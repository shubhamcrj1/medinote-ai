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
  const [error, setError] = useState('');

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
      setMessage('Intake submitted — AI triage & SOAP summary generated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit intake');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setMessage('');
    setError('');
    try {
      await api.uploadLab(token, file);
      setMessage(`Uploaded ${file.name}. Extracting biomarkers & indexing for RAG...`);
      setTimeout(loadAll, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload lab report');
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
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 space-y-6">
        <form onSubmit={submitIntake} className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
              <HeartPulse className="w-4 h-4 text-teal-600" />
              New Symptom &amp; Vitals Intake
            </div>
            <span className="text-[11px] font-medium text-slate-400">Auto-Triage</span>
          </div>

          {message && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium">
              {message}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Chief Complaint</label>
            <input
              required
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="e.g., Persistent cough and mild fever"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Detailed Symptoms</label>
            <textarea
              required
              rows={3}
              value={symptomsDetail}
              onChange={(e) => setSymptomsDetail(e.target.value)}
              placeholder="Describe onset, triggers, severity, and medications tried..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Duration (days)</label>
              <input
                type="number"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Heart Rate (bpm)</label>
              <input
                type="number"
                value={heartRate}
                onChange={(e) => setHeartRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">SpO2 (%)</label>
              <input
                type="number"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Systolic (mmHg)</label>
              <input
                type="number"
                value={systolicBp}
                onChange={(e) => setSystolicBp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Diastolic (mmHg)</label>
              <input
                type="number"
                value={diastolicBp}
                onChange={(e) => setDiastolicBp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Temp (°C)</label>
              <input
                type="number"
                step="0.1"
                value={temperatureC}
                onChange={(e) => setTemperatureC(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-xs transition disabled:opacity-50 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            {submitting ? 'Running Triage & SOAP AI...' : 'Submit Clinical Intake'}
          </button>
        </form>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
              <Upload className="w-4 h-4 text-sky-600" />
              Upload Lab Report (PDF / TXT)
            </div>
            <button
              type="button"
              onClick={uploadSampleLab}
              disabled={uploading}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
            >
              + Load Sample Lab
            </button>
          </div>
          <label className="block border border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-50/30 rounded-xl p-6 text-center cursor-pointer transition">
            <input
              type="file"
              accept=".pdf,.txt"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
            />
            <FileText className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-xs font-medium text-slate-700">
              {uploading ? 'Uploading & parsing biomarkers...' : 'Click to upload PDF or text lab report'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Automatically extracts biomarkers &amp; indexes for RAG</p>
          </label>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-6">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 text-sm">Your Clinical Encounters</h2>
            <span className="text-xs text-slate-400">{encounters.length} total</span>
          </div>
          {encounters.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No clinical encounters yet. Submit your first intake on the left.</p>
          ) : (
            <div className="space-y-3">
              {encounters.map((enc) => (
                <div key={enc.id} className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">{enc.chiefComplaint}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {new Date(enc.createdAt).toLocaleString()} · Status: <span className="font-medium text-slate-700">{enc.status}</span>
                      </div>
                    </div>
                    <TriageBadge level={enc.triageLevel} />
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed bg-white p-3 rounded-lg border border-slate-200/70">
                    {enc.patientFriendlySummary || enc.symptomsDetail}
                  </p>
                  {enc.doctorNotes && (
                    <div className="p-3 rounded-lg bg-teal-50/80 border border-teal-200 text-xs text-teal-900">
                      <span className="font-semibold">Doctor Note:</span> {enc.doctorNotes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 text-sm">Parsed Lab Reports &amp; Biomarkers</h2>
            <span className="text-xs text-slate-400">{labs.length} reports</span>
          </div>
          {labs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No lab documents uploaded yet.</p>
          ) : (
            <div className="space-y-3">
              {labs.map((lab) => (
                <div key={lab.id} className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 truncate">{lab.fileName}</span>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                      {lab.status} · {lab.abnormalCount} abnormal
                    </span>
                  </div>
                  {lab.aiSummary && <p className="text-xs text-slate-600 leading-relaxed">{lab.aiSummary}</p>}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {lab.biomarkers.map((b, idx) => (
                      <div
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs"
                      >
                        <span className="text-slate-700 font-medium">{b.name}:</span>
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
        </div>
      </div>
    </div>
  );
}
