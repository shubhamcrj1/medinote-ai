export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';
export type TriageLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
export type EncounterStatus = 'SUBMITTED' | 'PROCESSING' | 'READY' | 'REVIEWED';
export type DocumentStatus = 'UPLOADED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface AuthUser {
  token: string;
  userId: number;
  email: string;
  fullName: string;
  role: Role;
  specialty?: string;
}

export interface Encounter {
  id: number;
  patientId: number;
  patientName: string;
  patientEmail: string;
  assignedDoctorId?: number;
  assignedDoctorName?: string;
  chiefComplaint: string;
  symptomsDetail: string;
  durationDays?: number;
  heartRate?: number;
  systolicBp?: number;
  diastolicBp?: number;
  temperatureC?: number;
  spo2?: number;
  triageLevel: TriageLevel;
  triageReasons: string[];
  status: EncounterStatus;
  soapSubjective: string;
  soapObjective: string;
  soapAssessment: string;
  soapPlan: string;
  patientFriendlySummary: string;
  doctorNotes?: string;
  aiProviderUsed?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface BiomarkerResult {
  name: string;
  value: number;
  unit: string;
  referenceRange: string;
  status: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
}

export interface LabDocument {
  id: number;
  patientId: number;
  patientName: string;
  encounterId?: number;
  fileName: string;
  contentType: string;
  status: DocumentStatus;
  biomarkers: BiomarkerResult[];
  abnormalCount: number;
  criticalFlag: boolean;
  aiSummary?: string;
  errorMessage?: string;
  createdAt: string;
  processedAt?: string;
}

export interface Citation {
  sourceType: string;
  sourceId: number;
  sourceTitle: string;
  snippet: string;
  score: number;
}

export interface RagQueryResponse {
  answer: string;
  providerUsed: string;
  citations: Citation[];
}

export interface AuditLog {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: string;
  createdAt: string;
}
