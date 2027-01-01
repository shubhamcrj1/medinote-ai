import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileText,
  Github,
  HeartPulse,
  Lock,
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
  triage: 'CRITICAL' | 'URGENT' | 'ROUTINE';
  vitals: { hr: number; bp: string; spo2: number; temp: string };
  guardrail: string;
  biomarker: {
    name: string;
    latest: string;
    delta: string;
    direction: 'up' | 'down';
    points: number[];
    refRange: string;
  };
  ragCitation: {
    source: string;
    vectorScore: string;
    keywordScore: string;
    rrfScore: string;
  };
}

const SCENARIOS: ClinicalScenario[] = [
  {
    id: 'chest-pain',
    label: 'Acute Chest Pain',
    patient: 'Aarav Sharma · 54M',
    complaint: 'Substernal chest pressure radiating to left arm, diaphoresis (2h)',
    triage: 'CRITICAL',
    vitals: { hr: 118, bp: '184/106', spo2: 91, temp: '37.1°C' },
    guardrail: 'ClinicalSafetyService: Hypertensive Crisis + Hypoxia (SpO2 < 92%) + Cardiopulmonary Red Flag',
    biomarker: {
      name: 'Troponin I (hs)',
      latest: '0.42 ng/mL',
      delta: '+210%',
      direction: 'up',
      points: [18, 22, 20, 35, 68, 92],
      refRange: '< 0.04 ng/mL',
    },
    ragCitation: {
      source: 'ACC/AHA Chest Pain Guideline §4.2',
      vectorScore: '0.94',
      keywordScore: '0.88',
      rrfScore: '0.0328',
    },
  },
  {
    id: 'diabetes',
    label: 'Diabetes Follow-Up',
    patient: 'Meera Nair · 47F',
    complaint: 'Quarterly glycemic review, mild nocturnal tingling in feet',
    triage: 'ROUTINE',
    vitals: { hr: 76, bp: '126/80', spo2: 98, temp: '36.7°C' },
    guardrail: 'ClinicalSafetyService: Vitals within stable reference thresholds',
    biomarker: {
      name: 'HbA1c',
      latest: '6.8%',
      delta: '-12.8%',
      direction: 'down',
      points: [85, 78, 70, 62, 54, 46],
      refRange: '4.0 – 5.6%',
    },
    ragCitation: {
      source: 'ADA Standards of Care · Glycemic Targets',
      vectorScore: '0.91',
      keywordScore: '0.84',
      rrfScore: '0.0315',
    },
  },
  {
    id: 'fever-cough',
    label: 'High Fever & Cough',
    patient: 'Rohan Verma · 33M',
    complaint: 'Productive cough for 4 days, persistent rigors, pleuritic discomfort',
    triage: 'URGENT',
    vitals: { hr: 106, bp: '118/74', spo2: 94, temp: '39.4°C' },
    guardrail: 'ClinicalSafetyService: High Fever (> 39.0°C) + Sinus Tachycardia (HR > 100)',
    biomarker: {
      name: 'CRP (Quantitative)',
      latest: '64 mg/L',
      delta: '+88%',
      direction: 'up',
      points: [16, 20, 28, 44, 58, 76],
      refRange: '< 5.0 mg/L',
    },
    ragCitation: {
      source: 'IDSA Community-Acquired Pneumonia Protocol',
      vectorScore: '0.89',
      keywordScore: '0.90',
      rrfScore: '0.0321',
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
  const [pipelineTab, setPipelineTab] = useState<'safety' | 'rag'>('safety');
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
      `${providerName} OAuth is ready for enterprise configuration. Use Google OAuth or an instant demo workspace below to sign in immediately.`
    );
  };

  const renderAuthCard = (inModal = false) => (
    <div className={inModal ? 'space-y-4' : 'bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4'}>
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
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
            placeholder="name@hospital.org"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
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
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-xs transition disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In to MediNote' : 'Create Clinical Account'}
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
          onClick={() => handleSecondaryOAuth('GitHub / Hospital SSO')}
          className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs sm:text-sm shadow-2xs transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <Github className="w-4 h-4 text-slate-800 shrink-0" />
          GitHub / SSO
        </button>
      </div>

      <p className="text-[11px] text-center text-slate-400">
        Free-tier backend may take ~30s to wake on the first request.
      </p>
    </div>
  );

  return (
    <div ref={pageRef} className="min-h-screen bg-[#F7F9FB] text-slate-900 overflow-x-hidden">
      {/* Auth Modal */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center">
                  <Activity className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">MediNote AI</div>
                  <div className="text-[11px] text-slate-500">Clinical Workspace Access</div>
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
            <div>
              <span className="font-bold text-slate-900 tracking-tight text-base">MediNote AI</span>
              <span className="hidden sm:inline-flex ml-2 items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-teal-700 text-[11px] font-medium">
                <Sparkles className="w-3 h-3" />
                {activeProvider || 'clinical-engine'}
              </span>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-teal-700 transition">Capabilities</a>
            <a href="#pipeline" className="hover:text-teal-700 transition">Safety &amp; RAG</a>
            <a href="#auth" className="hover:text-teal-700 transition">Demo Workspaces</a>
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
              Capabilities
            </a>
            <a href="#pipeline" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-700">
              Safety &amp; RAG
            </a>
            <a href="#auth" onClick={() => setMobileMenuOpen(false)} className="block text-sm font-medium text-slate-700">
              Demo Workspaces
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
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
              <ShieldCheck className="w-4 h-4" />
              Java 21 · Spring Boot 3.4 · Hybrid RRF RAG
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 leading-[1.08]">
              Deterministic Clinical Safety Meets Hybrid RAG Intelligence.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              MediNote AI unifies structured symptom intake, asynchronous PDF biomarker extraction, deterministic triage guardrails, and citation-backed clinical Q&amp;A across patient, physician, and admin workflows.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#auth"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-sm transition"
              >
                Launch Clinical Workspace
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-sm shadow-2xs transition cursor-pointer"
              >
                Sign Up Free
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200/80 max-w-lg">
              <div>
                <div className="text-lg font-bold text-slate-900 font-mono-num">RRF</div>
                <div className="text-xs text-slate-500">Vector + BM25 Fusion</div>
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900 font-mono-num">100%</div>
                <div className="text-xs text-slate-500">Deterministic Guardrails</div>
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900 font-mono-num">RBAC</div>
                <div className="text-xs text-slate-500">Immutable Audit Trail</div>
              </div>
            </div>
          </div>

          {/* Interactive Live Clinical Triage & Biomarker Simulator */}
          <div className="lg:col-span-6 animate-fade-up" style={{ animationDelay: '120ms' }}>
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-lg space-y-5 animate-float-slow">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Interactive Triage Preview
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
                    scenario.triage === 'CRITICAL'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : scenario.triage === 'URGENT'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-teal-50 text-teal-700 border border-teal-200'
                  }`}
                >
                  {scenario.triage}
                </span>
              </div>

              {/* Vitals Strip */}
              <div className="grid grid-cols-4 gap-2.5">
                {[
                  { label: 'HR', val: `${scenario.vitals.hr} bpm` },
                  { label: 'BP', val: scenario.vitals.bp },
                  { label: 'SpO2', val: `${scenario.vitals.spo2}%` },
                  { label: 'Temp', val: scenario.vitals.temp },
                ].map((v) => (
                  <div key={v.label} className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                    <div className="text-[10px] font-semibold text-slate-400 uppercase">{v.label}</div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 font-mono-num mt-0.5">{v.val}</div>
                  </div>
                ))}
              </div>

              {/* Guardrail Banner */}
              <div
                className={`rounded-xl p-3 border text-xs font-medium flex items-start gap-2.5 transition-colors ${
                  scenario.triage === 'CRITICAL'
                    ? 'bg-rose-50/80 border-rose-200 text-rose-800'
                    : scenario.triage === 'URGENT'
                    ? 'bg-amber-50/80 border-amber-200 text-amber-800'
                    : 'bg-teal-50/80 border-teal-200 text-teal-800'
                }`}
              >
                {scenario.triage === 'ROUTINE' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{scenario.guardrail}</span>
              </div>

              {/* Biomarker Sparkline + RAG Citation */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl border border-slate-200/80 p-3.5 bg-slate-50/60">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-slate-700">{scenario.biomarker.name}</span>
                    <span
                      className={`text-[11px] font-bold font-mono-num px-1.5 py-0.5 rounded ${
                        scenario.biomarker.direction === 'up' && scenario.triage !== 'ROUTINE'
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
                    critical={scenario.triage !== 'ROUTINE'}
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                    <span className="font-mono-num font-semibold text-slate-800">{scenario.biomarker.latest}</span>
                    <span>Ref: {scenario.biomarker.refRange}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 p-3.5 bg-slate-50/60 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 mb-1">
                      RRF Hybrid Citation
                    </div>
                    <div className="text-xs font-semibold text-slate-900 leading-snug">
                      {scenario.ragCitation.source}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-3">
                    <div className="bg-white rounded-lg p-1.5 border border-slate-200/70 text-center">
                      <div className="text-[10px] text-slate-400">Vector</div>
                      <div className="text-xs font-bold font-mono-num text-slate-800">
                        {scenario.ragCitation.vectorScore}
                      </div>
                    </div>
                    <div className="bg-white rounded-lg p-1.5 border border-slate-200/70 text-center">
                      <div className="text-[10px] text-slate-400">BM25</div>
                      <div className="text-xs font-bold font-mono-num text-slate-800">
                        {scenario.ragCitation.keywordScore}
                      </div>
                    </div>
                    <div className="bg-teal-600 rounded-lg p-1.5 text-center text-white">
                      <div className="text-[10px] text-teal-100">RRF</div>
                      <div className="text-xs font-bold font-mono-num">{scenario.ragCitation.rrfScore}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Section */}
      <section id="capabilities" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-slate-200/80">
        <div className="reveal-section max-w-2xl mb-10">
          <div className="text-xs font-semibold uppercase tracking-wider text-teal-700 mb-2">Core Platform</div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Engineered for explainable retrieval and clinical reliability
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-2.5">
            Every layer pairs deterministic medical rule engines with extensible AI orchestration so clinicians never fly blind.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: ShieldAlert,
              title: 'Deterministic Safety Guardrails',
              desc: 'ClinicalSafetyService flags hypoxia, hypertensive crisis, tachycardia, and critical lab biomarkers independently of LLM output.',
              accent: 'text-rose-600 bg-rose-50',
            },
            {
              icon: TrendingUp,
              title: 'Longitudinal Biomarker Trends',
              desc: 'Async PDFBox extraction aggregates lab uploads into chronological sparklines with % delta badges and reference ranges.',
              accent: 'text-teal-600 bg-teal-50',
            },
            {
              icon: Database,
              title: 'RRF Hybrid RAG Copilot',
              desc: 'Combines dense vector cosine similarity and BM25 lexical relevance via Reciprocal Rank Fusion with per-patient cache eviction.',
              accent: 'text-sky-600 bg-sky-50',
            },
            {
              icon: FileText,
              title: 'RBAC & Immutable Audit Trail',
              desc: 'Role-isolated dashboards for Patient, Doctor, and Admin with RAG latency telemetry, triage distribution, and CSV export.',
              accent: 'text-amber-600 bg-amber-50',
            },
          ].map((cap, idx) => (
            <div
              key={cap.title}
              className="reveal-section bg-white border border-slate-200/90 rounded-2xl p-6 shadow-2xs hover:shadow-md hover:-translate-y-1 transition-all duration-300"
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

      {/* Interactive Pipeline Section */}
      <section id="pipeline" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="reveal-section bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-10 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-slate-100">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-700 mb-1">
                Under the Hood
              </div>
              <h2 className="text-2xl font-bold text-slate-900">How MediNote AI processes every encounter</h2>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 w-fit">
              <button
                type="button"
                onClick={() => setPipelineTab('safety')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  pipelineTab === 'safety' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Safety Guardrails
              </button>
              <button
                type="button"
                onClick={() => setPipelineTab('rag')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  pipelineTab === 'rag' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                RRF Hybrid RAG
              </button>
            </div>
          </div>

          {pipelineTab === 'safety' ? (
            <div className="grid md:grid-cols-3 gap-6 pt-8">
              {[
                {
                  step: '01 · Live Intake Capture',
                  title: 'Real-time vital sign validation',
                  body: 'Patients enter chief complaints and vitals with instant threshold feedback before submission.',
                  icon: HeartPulse,
                },
                {
                  step: '02 · TriageRuleEngine',
                  title: 'Deterministic red-flag scoring',
                  body: 'Evaluates SpO2, BP, heart rate, temperature, and cardiopulmonary symptoms in pure Java—never delegated to LLM guesswork.',
                  icon: ShieldAlert,
                },
                {
                  step: '03 · SOAP & Sign-off',
                  title: 'Physician priority queue',
                  body: 'Critical cases surface at the top of DoctorDashboard with structured SOAP notes ready for review and sign-off.',
                  icon: Stethoscope,
                },
              ].map((item) => (
                <div key={item.step} className="rounded-2xl bg-slate-50 border border-slate-200/70 p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold font-mono-num text-teal-700">{item.step}</span>
                    <item.icon className="w-4 h-4 text-teal-600" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid md:grid-cols-3 gap-6 pt-8">
              {[
                {
                  step: '01 · Dual Retrieval',
                  title: 'pgvector + BM25 Lexical Search',
                  body: 'Queries clinical notes and extracted PDF lab reports simultaneously across semantic embeddings and exact medical terms.',
                  icon: Database,
                },
                {
                  step: '02 · Reciprocal Rank Fusion',
                  title: 'Verifiable citation scoring',
                  body: 'Merges rankings with RRF and exposes vectorScore, keywordScore, and rrfScore on every cited clinical snippet.',
                  icon: Sparkles,
                },
                {
                  step: '03 · Scoped Cache & SPI',
                  title: 'Gemini, OpenAI, or Mock Engine',
                  body: 'AiProviderRouter routes seamlessly across providers with per-patient scoped cache eviction on new lab uploads.',
                  icon: Lock,
                },
              ].map((item) => (
                <div key={item.step} className="rounded-2xl bg-slate-50 border border-slate-200/70 p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold font-mono-num text-teal-700">{item.step}</span>
                    <item.icon className="w-4 h-4 text-teal-600" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Auth & Demo Workspaces Section */}
      <section id="auth" className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="reveal-section grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-sm">
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Instant Demo Workspaces
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Explore role-based clinical workflows in one click
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Jump straight into a pre-seeded Doctor, Patient, or Admin environment—or sign in with Google OAuth or your own credentials.
              </p>
            </div>

            <div className="space-y-3 pt-6">
              <button
                type="button"
                onClick={() => quickLogin('doctor@medinote.ai')}
                disabled={loading}
                className="w-full flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 text-left transition cursor-pointer disabled:opacity-60"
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
                className="w-full flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 hover:bg-sky-50/70 border border-slate-200 hover:border-sky-300 text-left transition cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 text-sky-600" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Aarav Sharma</div>
                    <div className="text-xs text-slate-500">Patient · Symptom intake &amp; lab report upload</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => quickLogin('admin@medinote.ai')}
                disabled={loading}
                className="w-full flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 hover:bg-amber-50/70 border border-slate-200 hover:border-amber-300 text-left transition cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Vikram Rao</div>
                    <div className="text-xs text-slate-500">Admin · Immutable RBAC audit logs &amp; telemetry</div>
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
            <span>· Java 21 · Spring Boot 3.4 · React 18 · pgvector</span>
          </div>
          <div>For clinical decision support demonstration. Not a substitute for emergency medical care.</div>
        </div>
      </footer>
    </div>
  );
}
