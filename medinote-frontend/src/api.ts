import type {
  AdminMetrics,
  AuthUser,
  AuditLog,
  BiomarkerTrendSeries,
  Encounter,
  LabDocument,
  RagQueryResponse,
  Role,
} from './types';

const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const API_BASE = `${API_ORIGIN}/api/v1`;

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    localStorage.removeItem('medinote_user');
    window.dispatchEvent(new Event('medinote:unauthorized'));
    throw new Error('Session expired — please sign in again.');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || err.message || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  health: () => request<{ status: string; activeAiProvider: string }>('/system/health'),

  me: (token: string) => request<AuthUser>('/auth/me', {}, token),

  login: (email: string, password: string) =>
    request<AuthUser>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: Role;
    specialty?: string;
  }) =>
    request<AuthUser>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listEncounters: (token: string) => request<Encounter[]>('/encounters', {}, token),

  createEncounter: (
    token: string,
    payload: {
      chiefComplaint: string;
      symptomsDetail: string;
      durationDays?: number;
      heartRate?: number;
      systolicBp?: number;
      diastolicBp?: number;
      temperatureC?: number;
      spo2?: number;
      symptomTags?: string[];
      allergies?: string[];
      existingConditions?: string[];
    }
  ) =>
    request<Encounter>(
      '/encounters',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  submitFollowUp: (token: string, id: number, answers: Record<string, string>) =>
    request<Encounter>(
      `/encounters/${id}/followup`,
      { method: 'POST', body: JSON.stringify({ answers }) },
      token
    ),

  updateSoap: (
    token: string,
    id: number,
    payload: {
      soapSubjective: string;
      soapObjective: string;
      soapAssessment: string;
      soapPlan: string;
      doctorNotes?: string;
      status?: 'READY' | 'REVIEWED';
    }
  ) =>
    request<Encounter>(
      `/encounters/${id}/soap`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  approveAssessment: (
    token: string,
    id: number,
    payload: {
      soapSubjective?: string;
      soapObjective?: string;
      soapAssessment?: string;
      soapPlan?: string;
      doctorNotes?: string;
      approvedMeds?: import('./types').RecommendedMedication[];
      modified?: boolean;
    }
  ) =>
    request<Encounter>(
      `/encounters/${id}/approve`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  listLabs: (token: string, patientId?: number) =>
    request<LabDocument[]>(
      patientId ? `/labs?patientId=${patientId}` : '/labs',
      {},
      token
    ),

  getLabTrends: (token: string, patientId?: number) =>
    request<BiomarkerTrendSeries[]>(
      patientId ? `/labs/trends?patientId=${patientId}` : '/labs/trends',
      {},
      token
    ),

  uploadLab: (token: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<LabDocument>(
      '/labs/upload',
      { method: 'POST', body: formData },
      token
    );
  },

  uploadLabsBatch: (token: string, files: File[]) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    return request<LabDocument[]>(
      '/labs/upload-batch',
      { method: 'POST', body: formData },
      token
    );
  },

  queryRag: (token: string, patientId: number, question: string) =>
    request<RagQueryResponse>(
      '/rag/query',
      { method: 'POST', body: JSON.stringify({ patientId, question }) },
      token
    ),

  getAuditLogs: (token: string) =>
    request<AuditLog[]>('/admin/audit-logs', {}, token),

  getAdminMetrics: (token: string) =>
    request<AdminMetrics>('/admin/metrics', {}, token),
};
