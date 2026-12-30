import type {
  DiagnosticDomain,
  DiagnosticPhase,
  DiagnosticScore,
  DomainGrowthSummary,
  GroupGrowthStats,
  LearnerGrowthStats,
  LearnerProfile,
  WeeklyMemo,
} from '../../types/growthLog';

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function averageOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return round1(sum / values.length);
}

function pickPhaseScore(
  learnerScores: DiagnosticScore[],
  primaryDomain: DiagnosticDomain,
  phase: DiagnosticPhase,
): DiagnosticScore | null {
  const phaseMatches = learnerScores.filter((s) => s.phase === phase);
  if (phaseMatches.length === 0) return null;

  const primaryMatches = phaseMatches.filter((s) => s.domain === primaryDomain);
  const pool = primaryMatches.length > 0 ? primaryMatches : phaseMatches;

  return [...pool].sort((a, b) => b.assessedDate.localeCompare(a.assessedDate))[0] ?? null;
}

export function calculateLearnerGrowthStats(
  learner: LearnerProfile,
  scores: DiagnosticScore[],
  memos: WeeklyMemo[],
): LearnerGrowthStats {
  const learnerScores = scores.filter((s) => s.learnerId === learner.id);
  const learnerMemos = memos.filter((m) => m.learnerId === learner.id);

  const pre = pickPhaseScore(learnerScores, learner.primaryDomain, '사전');
  const mid = pickPhaseScore(learnerScores, learner.primaryDomain, '중간');
  const post = pickPhaseScore(learnerScores, learner.primaryDomain, '사후');

  const preScore = pre ? pre.score : null;
  const midScore = mid ? mid.score : null;
  const postScore = post ? post.score : null;

  const preCutoff = pre?.cutoffScore ?? learner.cutoffScore;
  const postCutoff = post?.cutoffScore ?? learner.cutoffScore;

  const deltaPreToMid =
    preScore !== null && midScore !== null ? round1(midScore - preScore) : null;
  const deltaPreToPost =
    preScore !== null && postScore !== null ? round1(postScore - preScore) : null;

  const preReached = preScore !== null ? preScore >= preCutoff : null;
  const postReached = postScore !== null ? postScore >= postCutoff : null;
  const convertedToReached = preReached === false && postReached === true;

  const totalSessions = learnerMemos.length;
  const attendedSessions = learnerMemos.filter((m) => m.attendance === '출석').length;
  const lateSessions = learnerMemos.filter((m) => m.attendance === '지각').length;
  const absentSessions = learnerMemos.filter((m) => m.attendance === '결석').length;
  const participatedSessions = attendedSessions + lateSessions;

  const attendanceRate =
    totalSessions > 0 ? round1((participatedSessions / totalSessions) * 100) : 0;

  const totalMinutes = learnerMemos
    .filter((m) => m.attendance !== '결석')
    .reduce((acc, m) => acc + Math.max(0, m.durationMinutes), 0);

  return {
    learnerId: learner.id,
    learnerCode: learner.code,
    primaryDomain: learner.primaryDomain,
    cutoffScore: learner.cutoffScore,
    preScore,
    midScore,
    postScore,
    deltaPreToMid,
    deltaPreToPost,
    preReached,
    postReached,
    convertedToReached,
    totalSessions,
    attendedSessions,
    lateSessions,
    absentSessions,
    attendanceRate,
    totalHours: round1(totalMinutes / 60),
    memoCount: learnerMemos.length,
  };
}

/**
 * 결정론적(Deterministic) 기초학력 성장 통계 엔진
 * - 사전·중간·사후 점수 향상도(Δ), 미도달→도달 전환율, 출석률, 영역별 요약 100% 정확 산출
 */
export function calculateGroupGrowthStats(
  learners: LearnerProfile[],
  scores: DiagnosticScore[],
  memos: WeeklyMemo[],
): GroupGrowthStats {
  const learnerStats = learners.map((learner) =>
    calculateLearnerGrowthStats(learner, scores, memos),
  );

  const totalLearners = learners.length;
  const totalSessions = learnerStats.reduce((acc, s) => acc + s.totalSessions, 0);
  const totalParticipated = learnerStats.reduce(
    (acc, s) => acc + s.attendedSessions + s.lateSessions,
    0,
  );
  const totalHours = round1(learnerStats.reduce((acc, s) => acc + s.totalHours, 0));

  const averageAttendanceRate =
    totalSessions > 0 ? round1((totalParticipated / totalSessions) * 100) : 0;

  const preUnreachedLearners = learnerStats.filter((s) => s.preReached === false);
  const preUnreachedCount = preUnreachedLearners.length;
  const postReachedFromUnreachedCount = preUnreachedLearners.filter(
    (s) => s.convertedToReached,
  ).length;

  const reachConversionRate =
    preUnreachedCount > 0
      ? round1((postReachedFromUnreachedCount / preUnreachedCount) * 100)
      : 0;

  const preScores = learnerStats
    .map((s) => s.preScore)
    .filter((v): v is number => v !== null);
  const midScores = learnerStats
    .map((s) => s.midScore)
    .filter((v): v is number => v !== null);
  const postScores = learnerStats
    .map((s) => s.postScore)
    .filter((v): v is number => v !== null);
  const deltas = learnerStats
    .map((s) => s.deltaPreToPost)
    .filter((v): v is number => v !== null);

  // 영역별 통계 그룹화
  const domainMap = new Map<DiagnosticDomain, LearnerGrowthStats[]>();
  for (const stat of learnerStats) {
    const existing = domainMap.get(stat.primaryDomain) ?? [];
    existing.push(stat);
    domainMap.set(stat.primaryDomain, existing);
  }

  const domainSummaries: DomainGrowthSummary[] = Array.from(domainMap.entries()).map(
    ([domain, group]) => {
      const dPre = group.map((g) => g.preScore).filter((v): v is number => v !== null);
      const dMid = group.map((g) => g.midScore).filter((v): v is number => v !== null);
      const dPost = group.map((g) => g.postScore).filter((v): v is number => v !== null);
      const dDeltas = group.map((g) => g.deltaPreToPost).filter((v): v is number => v !== null);
      const dPreUnreached = group.filter((g) => g.preReached === false);
      const dConverted = dPreUnreached.filter((g) => g.convertedToReached).length;
      const dPostReachedTotal = group.filter((g) => g.postReached === true).length;
      const dWithPost = group.filter((g) => g.postScore !== null).length;

      return {
        domain,
        learnerCount: group.length,
        preAverage: averageOrNull(dPre),
        midAverage: averageOrNull(dMid),
        postAverage: averageOrNull(dPost),
        averageDelta: averageOrNull(dDeltas),
        preUnreachedCount: dPreUnreached.length,
        postReachedFromUnreachedCount: dConverted,
        reachConversionRate:
          dPreUnreached.length > 0 ? round1((dConverted / dPreUnreached.length) * 100) : 0,
        postReachedTotalCount: dPostReachedTotal,
        postReachRate: dWithPost > 0 ? round1((dPostReachedTotal / dWithPost) * 100) : 0,
      };
    },
  );

  return {
    totalLearners,
    totalSessions,
    totalHours,
    averageAttendanceRate,
    preUnreachedCount,
    postReachedFromUnreachedCount,
    reachConversionRate,
    preAverageScore: averageOrNull(preScores),
    midAverageScore: averageOrNull(midScores),
    postAverageScore: averageOrNull(postScores),
    averageDelta: averageOrNull(deltas),
    domainSummaries,
    learnerStats,
  };
}
