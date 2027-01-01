import { useState } from 'react';
import { Activity, ShieldCheck, Stethoscope, User } from 'lucide-react';
import { api } from '../api';
import type { AuthUser, Role } from '../types';

interface Props {
  onLogin: (user: AuthUser) => void;
  activeProvider: string;
}

export function LoginView({ onLogin, activeProvider }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Role>('PATIENT');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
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

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full grid md:grid-cols-2 gap-6 bg-slate-900/80 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex flex-col justify-between space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 border border-teal-500/30 text-teal-300 text-xs font-medium mb-4">
              <Activity className="w-3.5 h-3.5" />
              AI Engine: {activeProvider || 'loading...'}
            </div>
            <h1 className="text-3xl font-bold text-white tracking-tight">MediNote AI</h1>
            <p className="text-slate-400 mt-2 text-sm leading-relaxed">
              Clinical Intake, Automated Lab Biomarker Triage &amp; Hybrid RAG Copilot.
              Role-based workspace for patients, physicians, and clinical administrators.
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              1-Click Demo Access
            </p>
            <button
              type="button"
              onClick={() => quickLogin('doctor@medinote.ai')}
              disabled={loading}
              className="w-full flex items-center gap-3 p-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-left transition"
            >
              <Stethoscope className="w-5 h-5 text-teal-400 shrink-0" />
              <div>
                <div className="text-sm font-medium text-white">Dr. Priya Kulkarni (Doctor)</div>
                <div className="text-xs text-slate-400">Triage queue, SOAP sign-off, RAG copilot</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => quickLogin('patient@medinote.ai')}
              disabled={loading}
              className="w-full flex items-center gap-3 p-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-left transition"
            >
              <User className="w-5 h-5 text-sky-400 shrink-0" />
              <div>
                <div className="text-sm font-medium text-white">Aarav Sharma (Patient)</div>
                <div className="text-xs text-slate-400">Symptom intake, PDF lab upload, visit summary</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => quickLogin('admin@medinote.ai')}
              disabled={loading}
              className="w-full flex items-center gap-3 p-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-left transition"
            >
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <div className="text-sm font-medium text-white">Vikram Rao (Admin)</div>
                <div className="text-xs text-slate-400">Immutable RBAC audit logs &amp; system health</div>
              </div>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-slate-950/60 border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex gap-2 bg-slate-900 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition ${
                mode === 'login' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition ${
                mode === 'register' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-teal-500"
                  placeholder="Dr. Ananya Verma"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="PATIENT">Patient</option>
                  <option value="DOCTOR">Doctor</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-teal-500"
              placeholder="name@medinote.ai"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-teal-500"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-sm transition disabled:opacity-50"
          >
            {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="shrink mx-3 text-[11px] text-slate-500 uppercase">or</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          <a
            href="/oauth2/authorization/google"
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 font-medium text-sm transition"
          >
            Continue with Google
          </a>
        </form>
      </div>
    </div>
  );
}
