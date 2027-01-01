import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileText,
  Github,
  HeartPulse,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { api } from '../api';
import careIllustration from '../assets/medinote-care.jpg';
import type { AuthUser, Role } from '../types';

interface Props {
  onLogin: (user: AuthUser) => void;
  activeProvider: string;
}

interface ClinicalScenario {
  id: string;
  label: string;
  patient: string;
  complaint: string;
  priority: 'URGENT CARE' | 'PRIORITY REVIEW' | 'ROUTINE';
  vitals: { hr: number; bp: string; spo2: number; temp: string };
  safetyNote: string;
  biomarker: {
    name: string;
    latest: string;
    delta: string;
    direction: 'up' | 'down';
    points: number[];
    refRange: string;
  };
  guidelineMatch: {
    source: string;
    summary: string;
    confidence: string;
  };
}

const SCENARIOS: ClinicalScenario[] = [
  {
    id: 'chest-pain',
    label: 'Chest Pain',
    patient: 'Aarav Sharma · 54M',
    complaint: 'Chest pressure radiating to left arm with sweating (2 hours)',
    priority: 'URGENT CARE',
    vitals: { hr: 118, bp: '184/106', spo2: 91, temp: '37.1°C' },
    safetyNote: 'Immediate attention flagged: High blood pressure, low oxygen (91%), and chest symptoms.',
    biomarker: {
      name: 'Troponin I',
      latest: '0.42 ng/mL',
      delta: '+210%',
      direction: 'up',
      points: [18, 22, 20, 35, 68, 92],
      refRange: 'Normal < 0.04',
    },
    guidelineMatch: {
      source: 'ACC/AHA Chest Pain Care Guideline',
      summary: 'Prioritize immediate ECG and serial troponin monitoring.',
      confidence: '96% match',
    },
  },
  {
    id: 'diabetes',
    label: 'Diabetes Check',
    patient: 'Meera Nair · 47F',
    complaint: 'Quarterly blood sugar follow-up, mild tingling in feet at night',
    priority: 'ROUTINE',
    vitals: { hr: 76, bp: '126/80', spo2: 98, temp: '36.7°C' },
    safetyNote: 'All vital signs are within healthy reference ranges.',
    biomarker: {
      name: 'HbA1c',
      latest: '6.8%',
      delta: '-12.8%',
      direction: 'down',
      points: [85, 78, 70, 62, 54, 46],
      refRange: 'Target < 7.0%',
    },
    guidelineMatch: {
      source: 'ADA Diabetes Standards of Care',
      summary: 'Steady downward trend; continue current care and foot screening.',
      confidence: '94% match',
    },
  },
  {
    id: 'fever-cough',
    label: 'Fever & Cough',
    patient: 'Rohan Verma · 33M',
    complaint: 'Persistent cough for 4 days with chills and chest discomfort',
    priority: 'PRIORITY REVIEW',
    vitals: { hr: 106, bp: '118/74', spo2: 94, temp: '39.4°C' },
    safetyNote: 'Priority review flagged: High fever (39.4°C) and elevated heart rate.',
    biomarker: {
      name: 'CRP Inflammation',
      latest: '64 mg/L',
      delta: '+88%',
      direction: 'up',
      points: [16, 20, 28, 44, 58, 76],
      refRange: 'Normal < 5.0',
    },
    guidelineMatch: {
      source: 'IDSA Respiratory Infection Protocol',
      summary: 'Recommend chest evaluation and hydration follow-up.',
      confidence: '93% match',
    },
  },
];

function useRevealObserver() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const elements = root.querySelectorAll('.reveal-section');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return containerRef;
}

function Sparkline({ points, critical }: { points: number[]; critical: boolean }) {
  const width = 220;
  const height = 54;
  const step = width / Math.max(points.length - 1, 1);
  const path = points
    .map((val, idx) => {
      const x = idx * step;
      const y = height - (val / 100) * (height - 12) - 6;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const strokeColor = critical ? '#E11D48' : '#0D9488';

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-14 overflow-visible" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-draw-line"
      />
      {points.map((val, idx) => {
        const x = idx * step;
        const y = height - (val / 100) * (height - 12) - 6;
        const isLast = idx === points.length - 1;
        return (
          <circle
            key={idx}
            cx={x}
            cy={y}
            r={isLast ? 4 : 2.5}
            fill={isLast ? strokeColor : '#ffffff'}
            stroke={strokeColor}
            strokeWidth="2"
          />
        );
      })}
    </svg>
  );
}

export function LandingPage({ onLogin, activeProvider }: Props) {
  const pageRef = useRevealObserver();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [workflowTab, setWorkflowTab] = useState<'patient' | 'doctor'>('patient');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Auth state
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Role>('PATIENT');
  const [error, setError] = useState('');
  const [oauthNotice, setOauthNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const scenario = SCENARIOS[scenarioIdx];
  const apiOrigin = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOauthNotice('');
    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ email, password, fullName, role });
      onLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail: string) => {
    setError('');
    setOauthNotice('');
    setLoading(true);
    try {
      const user = await api.login(demoEmail, 'password123');
      onLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  const openAuth = (targetMode: 'login' | 'register') => {
    setMode(targetMode);
    setError('');
    setOauthNotice('');
    setAuthModalOpen(true);
  };

  const handleSecondaryOAuth = (providerName: string) => {
    setOauthNotice(
      `${providerName} sign-in can be enabled in clinic settings. Use Google Sign-In or an instant demo workspace below to explore right away.`
    );
  };

  const renderAuthCard = (inModal = false) => (
    <div
      className={
        inModal
          ? 'space-y-4'
          : 'bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.08)] space-y-4'
      }
    >
      <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl">
        <button
          type="button"
          id={inModal ? 'modal-tab-login' : 'tab-login'}
          onClick={() => {
            setMode('login');
            setError('');
            setOauthNotice('');
          }}
          className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition cursor-pointer ${
            mode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          id={inModal ? 'modal-tab-register' : 'tab-register'}
          onClick={() => {
            setMode('register');
            setError('');
            setOauthNotice('');
          }}
          className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition cursor-pointer ${
            mode === 'register' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          Create Account
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {error}
        </div>
      )}

      {oauthNotice && (
        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-medium">
          {oauthNotice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'register' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Ananya Sen"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">I am a</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition"
              >
                <option value="PATIENT">Patient</option>
                <option value="DOCTOR">Doctor</option>
              </select>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@clinic.org"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-xs transition disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Signing in...' : mode === 'login' ? 'Sign In to MediNote' : 'Create Free Account'}
        </button>
      </form>

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-slate-200" />
        <span className="shrink mx-3 text-[11px] font-medium text-slate-400">OR CONTINUE WITH</span>
        <div className="flex-grow border-t border-slate-200" />
      </div>

      <div className="grid sm:grid-cols-2 gap-2.5">
        <a
          href={`${apiOrigin}/oauth2/authorization/google`}
          className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs sm:text-sm shadow-2xs transition flex items-center justify-center gap-2"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
          </svg>
          Google
        </a>
        <button
          type="button"
          onClick={() => handleSecondaryOAuth('GitHub / Clinic SSO')}
          className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs sm:text-sm shadow-2xs transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <Github className="w-4 h-4 text-slate-800 shrink-0" />
          GitHub / SSO
        </button>
      </div>

      <p className="text-[11px] text-center text-slate-400">
        First request may take ~30s while the cloud server wakes up.
      </p>
    </div>
  );

  return (
    <div
      ref={pageRef}
      className="min-h-screen bg-gradient-to-b from-[#F5F8FA] via-[#F7F9FB] to-[#EEF3F6] text-slate-900 overflow-x-hidden"
    >
      {/* Auth Modal */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 shadow-2xl animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-teal-600 flex items-center justify-center">
                  <Activity className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">MediNote AI</div>
                  <div className="text-[11px] text-slate-500">Clinical Care &amp; Lab Insights</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderAuthCard(true)}
          </div>
        </div>
      )}

      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-teal-600 flex items-center justify-center shadow-xs">
              <Activity className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-slate-900 tracking-tight text-base">MediNote AI</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-teal-700 text-[11px] font-medium">
              <Sparkles className="w-3 h-3" />
              {activeProvider === 'mock-clinical-engine' ? 'Care Engine Ready' : activeProvider || 'Care Engine Ready'}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-teal-700 transition">Features</a>
            <a href="#care-flow" className="hover:text-teal-700 transition">For Patients &amp; Doctors</a>
            <a href="#auth" className="hover:text-teal-700 transition">Try Live Demo</a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <button
              type="button"
              id="nav-signin-btn"
              onClick={() => openAuth('login')}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              id="nav-signup-btn"
              onClick={() => openAuth('register')}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              Get Started
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl border border-slate-200 text-slate-700 cursor-pointer"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-slate-200 px-4 py-4 space-y-3">
            <a href="#capabilities" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-700">
              Features
            </a>
            <a href="#care-flow" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-700">
              For Patients &amp; Doctors
            </a>
            <a href="#auth" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-700">
              Try Live Demo
            </a>
            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuth('login');
                }}
                className="flex-1 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuth('register');
                }}
                className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
              <ShieldCheck className="w-4 h-4" />
              Smarter Clinical Intake &amp; Lab Insights
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 leading-[1.08]">
              Clearer Health Insights for Patients. Faster Triage for Doctors.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              MediNote AI turns symptom check-ins and uploaded lab reports into clear biomarker trends, automatic safety alerts, and source-backed answers for your care team.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#auth"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-sm transition"
              >
                Open Care Workspace
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-sm shadow-2xs transition cursor-pointer"
              >
                Create Free Account
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-5 border-t border-slate-200/80 max-w-lg">
              <div>
                <div className="text-sm font-bold text-slate-900">Safety Alerts</div>
                <div className="text-xs text-slate-500 mt-0.5">Flags urgent vitals fast</div>
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Lab History</div>
                <div className="text-xs text-slate-500 mt-0.5">Visual trends over time</div>
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Verified Notes</div>
                <div className="text-xs text-slate-500 mt-0.5">Every answer cited</div>
              </div>
            </div>
          </div>

          {/* Interactive Live Care & Lab Preview */}
          <div className="lg:col-span-6 animate-fade-up" style={{ animationDelay: '120ms' }}>
            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.12)] space-y-5 animate-float-slow">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Live Care Preview
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{scenario.patient}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  {SCENARIOS.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setScenarioIdx(idx)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        idx === scenarioIdx
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-start justify-between gap-3">
                <p className="text-xs text-slate-600 leading-relaxed">{scenario.complaint}</p>
                <span
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide ${
                    scenario.priority === 'URGENT CARE'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : scenario.priority === 'PRIORITY REVIEW'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-teal-50 text-teal-700 border border-teal-200'
                  }`}
                >
                  {scenario.priority}
                </span>
              </div>

              {/* Vitals Strip */}
              <div className="grid grid-cols-4 gap-2.5">
                {[
                  { label: 'Heart Rate', val: `${scenario.vitals.hr} bpm` },
                  { label: 'Blood Press.', val: scenario.vitals.bp },
                  { label: 'Oxygen', val: `${scenario.vitals.spo2}%` },
                  { label: 'Temp', val: scenario.vitals.temp },
                ].map((v) => (
                  <div key={v.label} className="rounded-xl bg-[#F7F9FB] border border-slate-200/70 p-2.5">
                    <div className="text-[10px] font-semibold text-slate-400">{v.label}</div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 font-mono-num mt-0.5">{v.val}</div>
                  </div>
                ))}
              </div>

              {/* Safety Alert Banner */}
              <div
                className={`rounded-xl p-3 border text-xs font-medium flex items-start gap-2.5 transition-colors ${
                  scenario.priority === 'URGENT CARE'
                    ? 'bg-rose-50/80 border-rose-200 text-rose-800'
                    : scenario.priority === 'PRIORITY REVIEW'
                    ? 'bg-amber-50/80 border-amber-200 text-amber-800'
                    : 'bg-teal-50/80 border-teal-200 text-teal-800'
                }`}
              >
                {scenario.priority === 'ROUTINE' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{scenario.safetyNote}</span>
              </div>

              {/* Lab Trend Sparkline + Trusted Source Card */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl border border-slate-200/80 p-3.5 bg-[#F7F9FB]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-slate-700">{scenario.biomarker.name}</span>
                    <span
                      className={`text-[11px] font-bold font-mono-num px-1.5 py-0.5 rounded ${
                        scenario.biomarker.direction === 'up' && scenario.priority !== 'ROUTINE'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-teal-100 text-teal-700'
                      }`}
                    >
                      {scenario.biomarker.delta}
                    </span>
                  </div>
                  <Sparkline
                    key={scenario.id}
                    points={scenario.biomarker.points}
                    critical={scenario.priority !== 'ROUTINE'}
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                    <span className="font-mono-num font-semibold text-slate-800">{scenario.biomarker.latest}</span>
                    <span>{scenario.biomarker.refRange}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 p-3.5 bg-[#F7F9FB] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                        Verified Source
                      </span>
                      <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                        {scenario.guidelineMatch.confidence}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 leading-snug">
                      {scenario.guidelineMatch.source}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                      {scenario.guidelineMatch.summary}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Section */}
      <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-slate-200/80">
        <div className="reveal-section max-w-2xl mb-10">
          <div className="text-xs font-semibold uppercase tracking-wider text-teal-700 mb-2">
            Built for Peace of Mind
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Thoughtful tools for patients, doctors, and care teams
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-2.5">
            Every check-in and lab report is organized automatically so nothing important slips through the cracks.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: ShieldAlert,
              title: 'Automatic Safety Checks',
              desc: 'Immediately highlights concerning vitals or critical lab results so urgent cases get seen first.',
              accent: 'text-rose-600 bg-rose-50',
            },
            {
              icon: TrendingUp,
              title: 'Visual Lab History',
              desc: 'Upload PDF lab reports and see key health markers charted over time with clear reference ranges.',
              accent: 'text-teal-600 bg-teal-50',
            },
            {
              icon: BookOpenCheck,
              title: 'Source-Backed Q&A',
              desc: 'Ask questions about patient history or lab trends and get clear answers linked directly to medical sources.',
              accent: 'text-sky-600 bg-sky-50',
            },
            {
              icon: FileText,
              title: 'Dedicated Care Views',
              desc: 'Tailored workspaces for patients, physicians reviewing SOAP notes, and clinic admins tracking quality.',
              accent: 'text-amber-600 bg-amber-50',
            },
          ].map((cap, idx) => (
            <div
              key={cap.title}
              className="reveal-section bg-white border border-slate-200/90 rounded-2xl p-6 shadow-2xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
              style={{ transitionDelay: `${idx * 70}ms` }}
            >
              <div className={`w-10 h-10 rounded-xl ${cap.accent} flex items-center justify-center mb-4`}>
                <cap.icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">{cap.title}</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{cap.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Editorial Care Flow Section with Generated Image */}
      <section id="care-flow" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="reveal-section bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-[0_20px_50px_-15px_rgba(15,23,42,0.08)] grid lg:grid-cols-12">
          {/* Left Visual Column */}
          <div className="lg:col-span-5 relative min-h-[280px] lg:min-h-full">
            <img
              src={careIllustration}
              alt="Physician reviewing digital patient care notes in a sunlit clinic"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/15 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-white space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold">
                <HeartPulse className="w-3.5 h-3.5" />
                Human-Centered Care
              </span>
              <h3 className="text-xl font-bold leading-snug">
                Less paperwork. More time for real conversations.
              </h3>
            </div>
          </div>

          {/* Right Interactive Workflow */}
          <div className="lg:col-span-7 p-6 sm:p-9 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-teal-700 mb-1">
                  How It Helps You
                </div>
                <h2 className="text-2xl font-bold text-slate-900">Built for every step of care</h2>
              </div>
              <div className="inline-flex p-1 rounded-xl bg-slate-100 w-fit">
                <button
                  type="button"
                  onClick={() => setWorkflowTab('patient')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    workflowTab === 'patient' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  For Patients
                </button>
                <button
                  type="button"
                  onClick={() => setWorkflowTab('doctor')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    workflowTab === 'doctor' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  For Doctors
                </button>
              </div>
            </div>

            {workflowTab === 'patient' ? (
              <div className="space-y-3.5">
                {[
                  {
                    step: '1',
                    title: 'Share symptoms in plain language',
                    body: 'Enter how you feel and your vitals with instant guidance if anything looks urgent.',
                  },
                  {
                    step: '2',
                    title: 'Upload PDF lab reports anytime',
                    body: 'Your test results are automatically read and charted so you can track progress across visits.',
                  },
                  {
                    step: '3',
                    title: 'Stay connected with your doctor',
                    body: 'Your care team sees organized notes right away—no repeating your story at every appointment.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#F7F9FB] border border-slate-200/80"
                  >
                    <div className="w-7 h-7 rounded-lg bg-teal-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{item.title}</div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3.5">
                {[
                  {
                    step: '1',
                    title: 'Priority-sorted patient queue',
                    body: 'Urgent vitals and flagged lab values surface at the top so critical cases are never missed.',
                  },
                  {
                    step: '2',
                    title: 'Structured SOAP drafts ready to review',
                    body: 'Review Subjective, Objective, Assessment, and Plan summaries and sign off in seconds.',
                  },
                  {
                    step: '3',
                    title: 'Ask questions with verifiable citations',
                    body: 'Query longitudinal patient labs and clinical guidelines with clear source references.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#F7F9FB] border border-slate-200/80"
                  >
                    <div className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{item.title}</div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Auth & Demo Workspaces Section */}
      <section id="auth" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="reveal-section grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 flex flex-col justify-between shadow-sm">
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Try It Right Now
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Explore a live care workspace in one click
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Jump straight into a sample Doctor, Patient, or Admin workspace—or sign in with Google or your own account.
              </p>
            </div>

            <div className="space-y-3 pt-6">
              <button
                type="button"
                onClick={() => quickLogin('doctor@medinote.ai')}
                disabled={loading}
                className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#F7F9FB] hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 text-left transition cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <Stethoscope className="w-4 h-4 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Dr. Priya Kulkarni</div>
                    <div className="text-xs text-slate-500">Doctor · Priority triage queue &amp; SOAP sign-off</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => quickLogin('patient@medinote.ai')}
                disabled={loading}
                className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#F7F9FB] hover:bg-sky-50/70 border border-slate-200 hover:border-sky-300 text-left transition cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 text-sky-600" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Aarav Sharma</div>
                    <div className="text-xs text-slate-500">Patient · Symptom check-in &amp; lab report upload</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => quickLogin('admin@medinote.ai')}
                disabled={loading}
                className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#F7F9FB] hover:bg-amber-50/70 border border-slate-200 hover:border-amber-300 text-left transition cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Vikram Rao</div>
                    <div className="text-xs text-slate-500">Admin · Clinic quality metrics &amp; audit logs</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">{renderAuthCard(false)}</div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-600" />
            <span className="font-semibold text-slate-800">MediNote AI</span>
            <span>· Clinical Intake &amp; Lab Insights</span>
          </div>
          <div>For clinical decision support demonstration. Not a substitute for emergency medical care.</div>
        </div>
      </footer>
    </div>
  );
}
