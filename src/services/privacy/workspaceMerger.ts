import type {
  DiagnosticScore,
  GrowthWorkspaceData,
  LearnerProfile,
  SemesterWorkspaceRecord,
  WeeklyMemo,
  WorkspaceMergePreview,
} from '../../types/growthLog';
import { generateLearnerCode } from './learnerAnonymizer';

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '');
}

function matchExistingLearner(
  incoming: LearnerProfile,
  existingLearners: LearnerProfile[],
): LearnerProfile | undefined {
  // 1. 실명 + 학년반 일치 우선
  const incomingName = normalizeKey(incoming.realName);
  const incomingGrade = normalizeKey(incoming.gradeClass);
  if (incomingName) {
    const byNameAndGrade = existingLearners.find(
      (e) =>
        normalizeKey(e.realName) === incomingName &&
        (!incomingGrade || !normalizeKey(e.gradeClass) || normalizeKey(e.gradeClass) === incomingGrade),
    );
    if (byNameAndGrade) return byNameAndGrade;
  }
  // 2. 실명이 없는 익명 파일인 경우 id 일치 매칭
  return existingLearners.find((e) => e.id === incoming.id);
}

function memoDedupKey(learnerId: string, memo: WeeklyMemo): string {
  return `${learnerId}::${memo.weekNumber}::${memo.sessionDate}::${memo.domain}`;
}

function scoreDedupKey(learnerId: string, score: DiagnosticScore): string {
  return `${learnerId}::${score.phase}::${score.domain}`;
}

/**
 * 튜터/지도교사 간 서버 없는 암호화 JSON 스마트 병합 엔진
 * - 기존 학기 데이터를 덮어쓰지 않고 학습자 매칭, 신규 코드 자동 재부여, 중복 메모 자동 제거
 */
export function mergeWorkspaces(
  current: SemesterWorkspaceRecord,
  incoming: GrowthWorkspaceData,
): { merged: SemesterWorkspaceRecord; preview: WorkspaceMergePreview } {
  const mergedLearners: LearnerProfile[] = [...current.learners];
  const learnerIdRemap = new Map<string, string>();

  let matchedLearnerCount = 0;
  let newLearnerCount = 0;

  for (const incLearner of incoming.learners) {
    const existing = matchExistingLearner(incLearner, mergedLearners);
    if (existing) {
      matchedLearnerCount += 1;
      learnerIdRemap.set(incLearner.id, existing.id);
      // 복수 지원 영역 합집합 보강
      const unionDomains = Array.from(
        new Set([
          existing.primaryDomain,
          ...(existing.supportDomains ?? []),
          incLearner.primaryDomain,
          ...(incLearner.supportDomains ?? []),
        ]),
      );
      const idx = mergedLearners.findIndex((l) => l.id === existing.id);
      if (idx >= 0) {
        mergedLearners[idx] = { ...existing, supportDomains: unionDomains };
      }
    } else {
      newLearnerCount += 1;
      const newId = `learner-merged-${Date.now().toString(36)}-${newLearnerCount}`;
      const newCode = generateLearnerCode(mergedLearners.length);
      learnerIdRemap.set(incLearner.id, newId);
      mergedLearners.push({
        ...incLearner,
        id: newId,
        code: newCode,
      });
    }
  }

  // 주간 메모 중복 제거 병합
  const mergedMemos: WeeklyMemo[] = [...current.memos];
  const existingMemoKeys = new Set(mergedMemos.map((m) => memoDedupKey(m.learnerId, m)));
  let newMemoCount = 0;
  let duplicateMemoSkippedCount = 0;

  for (const incMemo of incoming.memos) {
    const targetLearnerId = learnerIdRemap.get(incMemo.learnerId);
    if (!targetLearnerId) continue;
    const key = memoDedupKey(targetLearnerId, incMemo);
    if (existingMemoKeys.has(key)) {
      duplicateMemoSkippedCount += 1;
      continue;
    }
    existingMemoKeys.add(key);
    newMemoCount += 1;
    mergedMemos.push({
      ...incMemo,
      id: `memo-merged-${Date.now().toString(36)}-${newMemoCount}`,
      learnerId: targetLearnerId,
    });
  }

  // 진단 점수 병합 (최신 진단일 우선 갱신)
  const mergedScores: DiagnosticScore[] = [...current.scores];
  const scoreIndexByKey = new Map<string, number>();
  mergedScores.forEach((s, idx) => scoreIndexByKey.set(scoreDedupKey(s.learnerId, s), idx));

  let newScoreCount = 0;
  let updatedScoreCount = 0;

  for (const incScore of incoming.scores) {
    const targetLearnerId = learnerIdRemap.get(incScore.learnerId);
    if (!targetLearnerId) continue;
    const key = scoreDedupKey(targetLearnerId, incScore);
    const existingIdx = scoreIndexByKey.get(key);
    if (existingIdx !== undefined) {
      const existing = mergedScores[existingIdx];
      if (incScore.assessedDate >= existing.assessedDate && incScore.score !== existing.score) {
        mergedScores[existingIdx] = {
          ...existing,
          score: incScore.score,
          assessedDate: incScore.assessedDate,
          note: incScore.note ?? existing.note,
        };
        updatedScoreCount += 1;
      }
    } else {
      newScoreCount += 1;
      const added: DiagnosticScore = {
        ...incScore,
        id: `score-merged-${Date.now().toString(36)}-${newScoreCount}`,
        learnerId: targetLearnerId,
      };
      scoreIndexByKey.set(key, mergedScores.length);
      mergedScores.push(added);
    }
  }

  const preview: WorkspaceMergePreview = {
    incomingSemesterLabel: incoming.programConfig?.semester || '외부 백업',
    matchedLearnerCount,
    newLearnerCount,
    newMemoCount,
    duplicateMemoSkippedCount,
    newScoreCount,
    updatedScoreCount,
  };

  return {
    merged: {
      ...current,
      updatedAt: new Date().toISOString(),
      learners: mergedLearners,
      scores: mergedScores,
      memos: mergedMemos,
      reportPackage: null, // 새 데이터 병합 후 보고서 재산출 유도
    },
    preview,
  };
}
