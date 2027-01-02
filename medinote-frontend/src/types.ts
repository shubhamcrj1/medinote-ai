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

export interface SafetyAlert {
  severity: 'CRITICAL' | 'HIGH' | string;
  category: string;
  title: string;
  recommendation: string;
}

export interface PossibleCause {
  condition: string;
  confidencePct: number;
  reasoning: string;
  unverified: boolean;
}

export interface FollowUpQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface RecommendedMedication {
  drugName: string;
  drugClass: string;
  dosage: string;
  frequency: string;
  duration: string;
  indication: string;
  allergySafe: boolean;
  allergyConflictNote: string;
  approvedByDoctor: boolean;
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
  safetyAlerts?: SafetyAlert[];
  status: EncounterStatus;
  soapSubjective: string;
  soapObjective: string;
  soapAssessment: string;
  soapPlan: string;
  patientFriendlySummary: string;
  doctorNotes?: string;
  aiProviderUsed?: string;
  symptomTags?: string[];
  allergies?: string[];
  existingConditions?: string[];
  confidenceScore?: number;
  doctorApprovalStatus?: 'NEEDS_MORE_INFO' | 'PENDING_DOCTOR_APPROVAL' | 'APPROVED' | 'MODIFIED_BY_DOCTOR' | string;
  reviewSlaDeadline?: string;
  doctorApprovedAt?: string;
  preliminaryCauses?: PossibleCause[];
  followUpQuestions?: FollowUpQuestion[];
  followUpAnswers?: Record<string, string>;
  recommendedMeds?: RecommendedMedication[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface BiomarkerResult {
  name: string;
  value: number;
  displayValue?: string;
  unit: string;
  referenceRange: string;
  rangeSource?: 'REPORT' | 'STANDARD' | string;
  status: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
}

export interface BiomarkerTrendPoint {
  documentId: number;
  fileName: string;
  value: number;
  status: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
  recordedAt: string;
}

export interface BiomarkerTrendSeries {
  name: string;
  unit: string;
  referenceRange: string;
  latestValue: number;
  latestStatus: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
  deltaPct: number | null;
  direction: 'RISING' | 'FALLING' | 'STABLE';
  points: BiomarkerTrendPoint[];
}

export interface LabDocument {
  id: number;
  patientId: number;
  patientName: string;
  encounterId?: number;
  fileName: string;
  contentType: string;
  status: DocumentStatus;
  processingStage?: string;
  progressPct?: number;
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
  vectorScore?: number;
  keywordScore?: number;
}

export interface RagQueryResponse {
  answer: string;
  providerUsed: string;
  citations: Citation[];
  retrievalStrategy?: string;
  latencyMs?: number;
  cacheHit?: boolean;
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

export interface AdminMetrics {
  activeAiProvider: string;
  totalEncounters: number;
  triageDistribution: Record<string, number>;
  totalLabDocuments: number;
  criticalLabDocuments: number;
  totalPatients: number;
  rag: {
    totalQueries: number;
    cacheHits: number;
    cacheHitRatePct: number;
    avgLatencyMs: number;
    cachedPatients: number;
  };
}
