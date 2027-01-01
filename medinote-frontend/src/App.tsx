import { useEffect, useState } from 'react';
import { Activity, LogOut } from 'lucide-react';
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
    const raw = localStorage.getItem('medinote_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [activeProvider, setActiveProvider] = useState('mock-clinical-engine');

  useEffect(() => {
    api
      .health()
      .then((res) => setActiveProvider(res.activeAiProvider))
      .catch(() => {});
  }, []);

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
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 bg-slate-900/90 backdrop-blur border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-500/20 border border-teal-500/40 flex items-center justify-center">
              <Activity className="w-4 h-4 text-teal-400" />
            </div>
            <div>
              <div className="font-bold text-white text-sm">MediNote AI</div>
              <div className="text-[11px] text-slate-400">
                {user.fullName} • <span className="text-teal-400">{user.role}</span>
              </div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {user.role === 'PATIENT' && <PatientDashboard token={user.token} />}
        {user.role === 'DOCTOR' && <DoctorDashboard token={user.token} />}
        {user.role === 'ADMIN' && <AdminDashboard token={user.token} activeProvider={activeProvider} />}
      </main>
    </div>
  );
}
