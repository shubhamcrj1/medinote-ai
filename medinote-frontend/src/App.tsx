import { useEffect, useState } from 'react';
import { Activity, LogOut, Sparkles } from 'lucide-react';
import { api } from './api';
import { AdminDashboard } from './components/AdminDashboard';
import { DoctorDashboard } from './components/DoctorDashboard';
import { LoginView } from './components/LoginView';
import { PatientDashboard } from './components/PatientDashboard';
import type { AuthUser } from './types';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthToken = params.get('oauth_token');
    if (oauthToken) {
      const oauthUser: AuthUser = {
        token: oauthToken,
        userId: Number(params.get('uid') || 0),
        email: params.get('email') || '',
        fullName: params.get('name') || '',
        role: (params.get('role') as AuthUser['role']) || 'PATIENT',
      };
      localStorage.setItem('medinote_user', JSON.stringify(oauthUser));
      window.history.replaceState({}, '', window.location.pathname);
      return oauthUser;
    }
    try {
      const raw = localStorage.getItem('medinote_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      localStorage.removeItem('medinote_user');
      return null;
    }
  });
  const [activeProvider, setActiveProvider] = useState('mock-clinical-engine');

  useEffect(() => {
    api
      .health()
      .then((res) => setActiveProvider(res.activeAiProvider))
      .catch(() => {});

    const handleUnauthorized = () => setUser(null);
    window.addEventListener('medinote:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('medinote:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (user?.token) {
      api.me(user.token).catch(() => {});
    }
  }, [user?.token]);

  const handleLogin = (authUser: AuthUser) => {
    localStorage.setItem('medinote_user', JSON.stringify(authUser));
    setUser(authUser);
  };

  const handleLogout = () => {
    localStorage.removeItem('medinote_user');
    setUser(null);
  };

  if (!user) {
    return <LoginView onLogin={handleLogin} activeProvider={activeProvider} />;
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-600 flex items-center justify-center shadow-sm">
              <Activity className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm tracking-tight flex items-center gap-2">
                MediNote AI
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200/80 text-[11px] font-medium">
                  <Sparkles className="w-3 h-3" />
                  {activeProvider}
                </span>
              </div>
              <div className="text-xs text-slate-500">
                {user.fullName} · <span className="font-medium text-teal-700">{user.role}</span>
              </div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 shadow-2xs transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {user.role === 'PATIENT' && <PatientDashboard token={user.token} />}
        {user.role === 'DOCTOR' && <DoctorDashboard token={user.token} />}
        {user.role === 'ADMIN' && <AdminDashboard token={user.token} activeProvider={activeProvider} />}
      </main>
    </div>
  );
}
