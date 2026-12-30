import type { DiagnosticScore, LearnerProfile, WeeklyMemo } from '../../types/growthLog';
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
  targetGoal: string;
  cutoffScore: number;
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
 * - 모든 텍스트 필드에 piiRedactor 이중 적용
 */
export function buildAnonymizedLearnerPayloads(
  learners: LearnerProfile[],
  scores: DiagnosticScore[],
  memos: WeeklyMemo[],
): AnonymizedLearnerPayload[] {
  const redactionContext = {
    studentNames: learners.map((l) => ({ realName: l.realName, code: l.code })),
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
      targetGoal: redactPiiText(learner.targetGoal, redactionContext).sanitizedText,
      cutoffScore: learner.cutoffScore,
      scores: learnerScores,
      weeklyMemos: learnerMemos,
    };
  });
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
