import type {
  DiagnosticScore,
  GroupGrowthStats,
  LearnerProfile,
  OutboundPayloadAuditReport,
  ProgramConfig,
  WeeklyMemo,
} from '../../types/growthLog';
import { redactPiiText } from './piiRedactor';

export const STUDENT_NAME_PLACEHOLDER = '{{STUDENT_NAME}}';

export interface LocalLearnerMap {
  byCode: Record<string, { id: string; realName: string; gradeClass: string }>;
  byId: Record<string, { code: string; realName: string; gradeClass: string }>;
}

export interface AnonymizedMemoPayload {
  weekNumber: number;
  sessionDate: string;
  attendance: string;
  durationMinutes: number;
  domain: string;
  learningContent: string;
  achievementPoint: string;
  bottleneck: string;
  emotionAttitude: string;
}

export interface AnonymizedLearnerPayload {
  learnerCode: string;
  primaryDomain: string;
  supportDomains?: string[];
  targetGoal: string;
  cutoffScore: number;
  previousSemesterNote?: string;
  scores: Array<{
    phase: string;
    domain: string;
    score: number;
    cutoffScore: number;
    assessedDate: string;
    note?: string;
  }>;
  weeklyMemos: AnonymizedMemoPayload[];
}

export function generateLearnerCode(index: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (index < letters.length) {
    return `학습자 ${letters[index]}`;
  }
  return `학습자 ${index + 1}`;
}

export function buildLocalLearnerMap(learners: LearnerProfile[]): LocalLearnerMap {
  const byCode: LocalLearnerMap['byCode'] = {};
  const byId: LocalLearnerMap['byId'] = {};

  for (const learner of learners) {
    byCode[learner.code] = {
      id: learner.id,
      realName: learner.realName,
      gradeClass: learner.gradeClass,
    };
    byId[learner.id] = {
      code: learner.code,
      realName: learner.realName,
      gradeClass: learner.gradeClass,
    };
  }

  return { byCode, byId };
}

/**
 * Gemini API로 전송할 100% 익명화된 학습자 데이터 구성
 * - realName, gradeClass 절대 미포함
 * - 모든 텍스트 필드에 piiRedactor(커스텀 단어장 포함) 이중 적용
 */
export function buildAnonymizedLearnerPayloads(
  learners: LearnerProfile[],
  scores: DiagnosticScore[],
  memos: WeeklyMemo[],
  customBlockedTerms: string[] = [],
): AnonymizedLearnerPayload[] {
  const redactionContext = {
    studentNames: learners.map((l) => ({ realName: l.realName, code: l.code })),
    customBlockedTerms,
  };

  return learners.map((learner) => {
    const learnerScores = scores
      .filter((s) => s.learnerId === learner.id)
      .map((s) => ({
        phase: s.phase,
        domain: s.domain,
        score: s.score,
        cutoffScore: s.cutoffScore,
        assessedDate: s.assessedDate,
        ...(s.note ? { note: redactPiiText(s.note, redactionContext).sanitizedText } : {}),
      }));

    const learnerMemos = memos
      .filter((m) => m.learnerId === learner.id)
      .sort((a, b) => a.weekNumber - b.weekNumber || a.sessionDate.localeCompare(b.sessionDate))
      .map((m) => ({
        weekNumber: m.weekNumber,
        sessionDate: m.sessionDate,
        attendance: m.attendance,
        durationMinutes: m.durationMinutes,
        domain: m.domain,
        learningContent: redactPiiText(m.learningContent, redactionContext).sanitizedText,
        achievementPoint: redactPiiText(m.achievementPoint, redactionContext).sanitizedText,
        bottleneck: redactPiiText(m.bottleneck, redactionContext).sanitizedText,
        emotionAttitude: redactPiiText(m.emotionAttitude, redactionContext).sanitizedText,
      }));

    return {
      learnerCode: learner.code,
      primaryDomain: learner.primaryDomain,
      ...(learner.supportDomains?.length ? { supportDomains: learner.supportDomains } : {}),
      targetGoal: redactPiiText(learner.targetGoal, redactionContext).sanitizedText,
      cutoffScore: learner.cutoffScore,
      ...(learner.previousSemesterNote
        ? {
            previousSemesterNote: redactPiiText(learner.previousSemesterNote, redactionContext)
              .sanitizedText,
          }
        : {}),
      scores: learnerScores,
      weeklyMemos: learnerMemos,
    };
  });
}

/**
 * Gemini API 전송 직전 익명 페이로드 전수 감사(Zero-PII Audit)
 * - 실제 API로 나갈 JSON 문자열을 조립하고 실명·학년반·PII 패턴 잔존 여부를 100% 검사
 */
export function auditOutboundGeminiPayload(params: {
  programConfig: ProgramConfig;
  verifiedStats: GroupGrowthStats;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  memos: WeeklyMemo[];
  customBlockedTerms?: string[];
}): OutboundPayloadAuditReport {
  const {
    programConfig,
    verifiedStats,
    learners,
    scores,
    memos,
    customBlockedTerms = [],
  } = params;

  const anonymizedLearners = buildAnonymizedLearnerPayloads(
    learners,
    scores,
    memos,
    customBlockedTerms,
  );

  const outboundEnvelope = {
    program: {
      programName: programConfig.programName,
      semester: programConfig.semester,
    },
    verifiedStatsSummary: {
      totalLearners: verifiedStats.totalLearners,
      totalSessions: verifiedStats.totalSessions,
      totalHours: verifiedStats.totalHours,
      averageAttendanceRate: verifiedStats.averageAttendanceRate,
      preUnreachedCount: verifiedStats.preUnreachedCount,
      postReachedFromUnreachedCount: verifiedStats.postReachedFromUnreachedCount,
      reachConversionRate: verifiedStats.reachConversionRate,
      averageDelta: verifiedStats.averageDelta,
      domainSummaries: verifiedStats.domainSummaries,
    },
    anonymizedLearners,
  };

  const serializedPayload = JSON.stringify(outboundEnvelope, null, 2);
  const leakedItems: string[] = [];
  let realNameLeakCount = 0;
  let gradeClassLeakCount = 0;

  for (const learner of learners) {
    const rn = learner.realName.trim();
    if (rn.length >= 2 && serializedPayload.includes(rn)) {
      realNameLeakCount += 1;
      leakedItems.push(`학생 실명('${rn}')`);
    }
    const gc = learner.gradeClass.trim();
    if (gc.length >= 2 && serializedPayload.includes(gc)) {
      gradeClassLeakCount += 1;
      leakedItems.push(`학년반('${gc}')`);
    }
  }

  const piiScan = redactPiiText(serializedPayload, {
    studentNames: learners.map((l) => ({ realName: l.realName, code: l.code })),
    customBlockedTerms,
  });

  for (const f of piiScan.findings) {
    leakedItems.push(f.label);
  }

  // 한국어+JSON 기준 대략 2.2자당 1토큰 추정
  const estimatedTokens = Math.max(1, Math.ceil(serializedPayload.length / 2.2));
  const piiFindingCount = piiScan.findings.length;
  const isClean = realNameLeakCount === 0 && gradeClassLeakCount === 0 && piiFindingCount === 0;

  return {
    serializedPayload,
    estimatedTokens,
    realNameLeakCount,
    gradeClassLeakCount,
    piiFindingCount,
    leakedItems: Array.from(new Set(leakedItems)),
    isClean,
  };
}

/**
 * 로컬 출력(.hwpx / 인쇄 미리보기) 시점에만 {{STUDENT_NAME}}을 학생 실명으로 치환
 */
export function hydrateStudentNameLocally(templateText: string, realName: string): string {
  const safeName = realName.trim() || '학생';
  return templateText.replaceAll(STUDENT_NAME_PLACEHOLDER, safeName);
}

export function countUnreplacedPlaceholders(text: string): number {
  const matches = text.match(/\{\{STUDENT_NAME\}\}/g);
  return matches ? matches.length : 0;
}
