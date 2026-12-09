export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  phone?: string;
  isDemo?: boolean;
  createdAt?: string;
}

export interface ItemLocation {
  address: string;
  lat: number;
  lng: number;
}

export interface ImageAnalysisResult {
  mode: 'gemini' | 'fallback';
  analysisMode?: 'gemini' | 'demo-fallback';
  hasImage?: boolean;
  category: string;
  itemType: string;
  colors: string[];
  brand: string;
  distinctiveFeatures: string[];
  visibleDamage?: string[];
  visualDescription: string;
  fallbackReason?: string;
}

export interface DescriptionAnalysisResult {
  mode: 'gemini' | 'fallback';
  analysisMode?: 'gemini' | 'demo-fallback';
  itemType: string;
  category: string;
  colors: string[];
  brand: string;
  locationReferences?: string[];
  keywords: string[];
  distinctiveFeatures: string[];
  damageOrScratches?: string[];
  synonyms: string[];
}

export interface ItemReport {
  id: string;
  type: 'lost' | 'found';
  userId: string;
  reporterName: string;
  title: string;
  category: string;
  description: string;
  imageUrl: string;
  dateTime: string;
  location: ItemLocation;
  distinctiveFeatures: string[];
  color: string;
  brand: string;
  contactPreference: string;
  verificationQuestions?: { question: string }[];
  aiImageAnalysis?: ImageAnalysisResult | null;
  aiDescriptionAnalysis?: DescriptionAnalysisResult | null;
  status: 'open' | 'matched' | 'verification_pending' | 'recovered' | 'closed' | 'flagged';
  flaggedReason?: string;
  createdAt: string;
}

export interface VerificationQuestionResult {
  question: string;
  matched: boolean;
}

export interface VerificationRecord {
  id: string;
  matchId: string;
  claimantUserId: string;
  claimantName?: string;
  ownerUserId: string;
  questions: string[];
  submittedAt: string;
  status:
    | 'pending'
    | 'passed_review_required'
    | 'needs_manual_review'
    | 'failed'
    | 'approved'
    | 'rejected';
  attemptCount?: number;
  scorePercent?: number;
  similarityRatio: number;
  matchedCount: number;
  totalQuestions: number;
  questionResults?: VerificationQuestionResult[];
  claimantNote?: string;
  reviewNote: string;
  lostTitle?: string;
  foundTitle?: string;
  matchScore?: number;
  matchStatus?: string;
}

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostUserId: string;
  foundUserId: string;
  totalScore: number;
  tier: 'Strong potential match' | 'Possible match' | 'Weak match';
  breakdown: {
    imageScore: number;
    descriptionScore: number;
    locationScore: number;
    timeScore: number;
  };
  explanation: string[];
  distanceMeters?: number | null;
  distanceKm: number | null;
  timeDiffHours: number | null;
  locationSimilarity100?: number | null;
  timeSimilarity100?: number | null;
  locationStatus?: string;
  timeStatus?: string;
  status:
    | 'Match Found'
    | 'Verification Pending'
    | 'Verification Approved'
    | 'Handover Scheduled'
    | 'Successfully Recovered'
    | 'Closed'
    | 'Rejected';
  verificationId: string | null;
  recovery: {
    meetingLocation: string;
    meetingTime: string;
    notes: string;
    ownerConfirmed: boolean;
    finderConfirmed: boolean;
  };
  lostItem?: ItemReport | null;
  foundItem?: ItemReport | null;
  verification?: VerificationRecord | null;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  matchId: string | null;
  read: boolean;
  createdAt: string;
}

export interface AgentSummary {
  agentName: string;
  status: 'idle' | 'running' | 'success' | 'fallback' | 'error';
  mode: 'gemini' | 'fallback' | 'deterministic';
  lastExecution: string | null;
  taskPerformed: string;
  executionResult: string;
  error: string | null;
}

export interface AgentLog {
  id: string;
  agentName: string;
  status: string;
  mode: string;
  taskPerformed: string;
  executionResult: string;
  durationMs: number;
  error: string | null;
  createdAt: string;
}

export interface OrchestrationStep {
  agent: string;
  status: string;
  reason: string;
}

export interface OrchestrationSummary {
  pipelineStatus: string;
  durationMs: number;
  agents: OrchestrationStep[];
  matchingCompleted: boolean;
  matchesFound: number;
  notificationsGenerated: number;
}

export interface PublicStats {
  totalReports: number;
  lostCount: number;
  foundCount: number;
  matchesCount: number;
  recoveredCount: number;
}
