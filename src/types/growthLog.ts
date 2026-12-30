export type DiagnosticDomain = '읽기' | '쓰기' | '셈하기' | '국어' | '수학' | '영어';

export type DiagnosticPhase = '사전' | '중간' | '사후';

export type AttendanceStatus = '출석' | '지각' | '결석';

export type ReportPresetType =
  | 'dodream_result'
  | 'tutor_activity'
  | 'multidisciplinary_minutes';

export type ParentLetterTone = 'warm_elementary' | 'calm_upper' | 'formal_notice';

export type BilingualLanguageCode = 'vi' | 'zh-CN' | 'en' | 'ja' | 'ru' | 'mn' | 'tl';

export interface BilingualLetterTranslation {
  languageCode: BilingualLanguageCode;
  languageLabel: string;
  greeting: string;
  openingMessage: string;
  observedMoments: string[];
  semesterProgressSummary: string;
  homeEncouragementTip: string;
  closingMessage: string;
  translatedByModel: string;
}

export type EarlyWarningKind =
  | 'consecutive_absence'
  | 'low_attendance'
  | 'score_plateau'
  | 'near_cutoff_opportunity'
  | 'stale_record';

export interface EarlyWarningSignal {
  learnerId: string;
  learnerCode: string;
  kind: EarlyWarningKind;
  severity: 'alert' | 'watch' | 'opportunity';
  title: string;
  detail: string;
}

export interface HwpxLogbookExportOptions {
  monthFilter: string; // 'ALL' 또는 'YYYY-MM'
  includeRealNames: boolean;
  includeSignatureBox: boolean;
}

export interface NeisReferenceDraft {
  learnerCode: string;
  primaryDomain: DiagnosticDomain;
  sentence: string;
}

export interface WorkspaceMergePreview {
  incomingSemesterLabel: string;
  matchedLearnerCount: number;
  newLearnerCount: number;
  newMemoCount: number;
  duplicateMemoSkippedCount: number;
  newScoreCount: number;
  updatedScoreCount: number;
}

export interface ProgramConfig {
  programName: string;
  schoolName: string;
  semester: string;
  instructorName: string;
  targetSessionsPerLearner: number;
}

export interface LearnerProfile {
  id: string;
  code: string; // 예: "학습자 A" ~ "학습자 H" (API 통신용 익명 코드)
  realName: string; // 로컬 전용 (절대 API 미전송)
  gradeClass: string; // 로컬 전용 (예: "3학년 2반")
  primaryDomain: DiagnosticDomain;
  supportDomains?: DiagnosticDomain[]; // 복수 지원 영역 (선택)
  targetGoal: string;
  cutoffScore: number; // 도달 기준선 (기본 70점)
  previousSemesterNote?: string; // 전 학기 이관 참고 메모 (예: 2026-1학기 사후 68점 연계)
  createdAt: string;
}

export interface DiagnosticScore {
  id: string;
  learnerId: string;
  phase: DiagnosticPhase;
  domain: DiagnosticDomain;
  score: number; // 0 ~ 100
  cutoffScore: number;
  assessedDate: string; // YYYY-MM-DD
  note?: string;
}

export interface WeeklyMemo {
  id: string;
  learnerId: string;
  weekNumber: number;
  sessionDate: string; // YYYY-MM-DD
  attendance: AttendanceStatus;
  durationMinutes: number;
  domain: DiagnosticDomain;
  learningContent: string; // 학습 내용
  achievementPoint: string; // 성취 포인트
  bottleneck: string; // 막힌 부분
  emotionAttitude: string; // 정서/태도 관찰
  createdAt: string;
}

export interface LearnerDomainScoreTrack {
  domain: DiagnosticDomain;
  cutoffScore: number;
  preScore: number | null;
  midScore: number | null;
  postScore: number | null;
  deltaPreToPost: number | null;
  preReached: boolean | null;
  postReached: boolean | null;
  convertedToReached: boolean;
}

export interface LearnerGrowthStats {
  learnerId: string;
  learnerCode: string;
  primaryDomain: DiagnosticDomain;
  supportDomains: DiagnosticDomain[];
  domainTracks: LearnerDomainScoreTrack[];
  cutoffScore: number;
  preScore: number | null;
  midScore: number | null;
  postScore: number | null;
  deltaPreToMid: number | null;
  deltaPreToPost: number | null;
  preReached: boolean | null;
  postReached: boolean | null;
  convertedToReached: boolean;
  totalSessions: number;
  attendedSessions: number;
  lateSessions: number;
  absentSessions: number;
  attendanceRate: number;
  totalHours: number;
  memoCount: number;
}

export interface DomainGrowthSummary {
  domain: DiagnosticDomain;
  learnerCount: number;
  preAverage: number | null;
  midAverage: number | null;
  postAverage: number | null;
  averageDelta: number | null;
  preUnreachedCount: number;
  postReachedFromUnreachedCount: number;
  reachConversionRate: number;
  postReachedTotalCount: number;
  postReachRate: number;
}

export interface GroupGrowthStats {
  totalLearners: number;
  totalSessions: number;
  totalHours: number;
  averageAttendanceRate: number;
  preUnreachedCount: number;
  postReachedFromUnreachedCount: number;
  reachConversionRate: number;
  preAverageScore: number | null;
  midAverageScore: number | null;
  postAverageScore: number | null;
  averageDelta: number | null;
  domainSummaries: DomainGrowthSummary[];
  learnerStats: LearnerGrowthStats[];
}

export interface LearnerGrowthNarrative {
  learnerCode: string;
  primaryDomain: string;
  earlyPhaseSummary: string;
  midPhaseSummary: string;
  latePhaseSummary: string;
  keyStrengths: string[];
  observedMilestones: string[];
  nextSemesterSupport: string;
}

export interface Stage1CodeExecutionLog {
  code: string;
  output: string;
}

export interface Stage1AnalysisResult {
  verificationSummary: string;
  verifiedAverageDelta: number;
  verifiedReachConversionRate: number;
  verifiedAttendanceRate: number;
  learnerNarratives: LearnerGrowthNarrative[];
  codeExecutionUsed: boolean;
  codeExecutionLogs?: Stage1CodeExecutionLog[];
}

export interface OfficialReportCase {
  learnerCode: string;
  domain: string;
  scoreChangeLabel: string;
  summary: string;
}

export interface OfficialReportDraft {
  presetType?: ReportPresetType;
  documentTitle: string;
  programOverview: string;
  domainAnalysis: string;
  keyOutcomes: string[];
  exemplaryCases: OfficialReportCase[];
  nextTermImprovements: string[];
}

export interface ParentLetterDraft {
  learnerCode: string;
  tone?: ParentLetterTone;
  greeting: string;
  openingMessage: string;
  observedMoments: string[];
  semesterProgressSummary: string;
  homeEncouragementTip: string;
  closingMessage: string;
  bilingualTranslation?: BilingualLetterTranslation;
}

export interface EasyReadHandoffItem {
  learnerCode: string;
  primaryDomain: DiagnosticDomain;
  recommendedLevel: '기초 다지기' | '핵심 정착' | '도약 심화';
  recurringBottlenecks: string[];
  suggestedWorksheetTopic: string;
  easyReadPrompt: string;
}

export interface HwpxReportExportOptions {
  includeChart: boolean;
  includeApprovalBox: boolean;
  includePageNumbers: boolean;
}

export interface HwpxLetterExportOptions {
  includeChart: boolean;
  includeParentReplyBox: boolean;
}

export interface GrowthReportPackage {
  generatedAt: string;
  modelUsed: string;
  presetType?: ReportPresetType;
  verifiedStats: GroupGrowthStats;
  stage1: Stage1AnalysisResult;
  officialReport: OfficialReportDraft;
  parentLetters: ParentLetterDraft[];
}

export interface SemesterWorkspaceRecord {
  semesterId: string;
  label: string;
  updatedAt: string;
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  memos: WeeklyMemo[];
  reportPackage: GrowthReportPackage | null;
}

export interface WorkspaceSnapshotRecord {
  snapshotId: string;
  semesterId: string;
  semesterLabel: string;
  reason: string;
  createdAt: string;
  data: SemesterWorkspaceRecord;
}

export interface PrivacySettings {
  customBlockedTerms: string[];
  requireAuditBeforeApiSend: boolean;
}

export interface GrowthWorkspaceData {
  version: 1 | 2;
  exportedAt: string;
  semesterId?: string;
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  memos: WeeklyMemo[];
  reportPackage: GrowthReportPackage | null;
  privacySettings?: PrivacySettings;
}

export interface EncryptedBackupEnvelope {
  format: 'growth-log-encrypted-v1';
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
  createdAt: string;
}

export type PiiCategory =
  | 'student_name'
  | 'phone'
  | 'rrn'
  | 'email'
  | 'guardian_name'
  | 'sensitive_family'
  | 'address'
  | 'institution'
  | 'custom_term';

export interface PiiFinding {
  category: PiiCategory;
  matchedText: string;
  label: string;
  severity: 'block' | 'warn';
}

export interface PiiRedactionResult {
  sanitizedText: string;
  findings: PiiFinding[];
  hasPii: boolean;
  hasBlockingPii: boolean;
}

export interface OutboundPayloadAuditReport {
  serializedPayload: string;
  estimatedTokens: number;
  realNameLeakCount: number;
  gradeClassLeakCount: number;
  piiFindingCount: number;
  leakedItems: string[];
  isClean: boolean;
}
