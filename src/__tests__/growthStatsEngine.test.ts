import { describe, expect, it } from 'vitest';
import { calculateGroupGrowthStats } from '../services/stats/growthStatsEngine';
import type { DiagnosticDomain, DiagnosticScore, LearnerProfile, WeeklyMemo } from '../types/growthLog';

function makeLearner(index: number, domain: DiagnosticDomain): LearnerProfile {
  const letter = String.fromCharCode(65 + index);
  return {
    id: `l-${index}`,
    code: `학습자 ${letter}`,
    realName: `학생${letter}`,
    gradeClass: '3학년 1반',
    primaryDomain: domain,
    targetGoal: `${domain} 기초학력 도달`,
    cutoffScore: 70,
    createdAt: '2026-03-01T00:00:00.000Z',
  };
}

describe('growthStatsEngine', () => {
  it('8명 중 미도달 8명 → 사후 도달 6명 전환 시 도달 전환율 75.0%, 평균 향상도 및 출석률을 100% 정확히 산출한다', () => {
    const domains: DiagnosticDomain[] = ['읽기', '읽기', '쓰기', '쓰기', '셈하기', '셈하기', '수학', '영어'];
    const learners = domains.map((d, idx) => makeLearner(idx, d));

    // 사전 점수 모두 70점 미만 (미도달 8명)
    const preScores = [40, 50, 45, 55, 50, 60, 48, 52]; // 합 400, 평균 50.0
    // 사후 점수 6명 >= 70 (도달 전환 6명), 2명 < 70
    const postScores = [75, 80, 70, 65, 85, 90, 78, 67]; // 합 610, 평균 76.25 -> 76.3
    // 각 향상도: +35, +30, +25, +10, +35, +30, +30, +15 => 합 210 / 8 = 26.25 -> 26.3

    const scores: DiagnosticScore[] = [];
    const memos: WeeklyMemo[] = [];

    learners.forEach((learner, idx) => {
      scores.push(
        {
          id: `pre-${idx}`,
          learnerId: learner.id,
          phase: '사전',
          domain: learner.primaryDomain,
          score: preScores[idx],
          cutoffScore: 70,
          assessedDate: '2026-03-10',
        },
        {
          id: `post-${idx}`,
          learnerId: learner.id,
          phase: '사후',
          domain: learner.primaryDomain,
          score: postScores[idx],
          cutoffScore: 70,
          assessedDate: '2026-07-03',
        },
      );

      // 각 학습자 10회차 기록: 앞 6명은 10/10 출석, 뒤 2명은 8출석 + 1지각 + 1결석
      for (let w = 1; w <= 10; w += 1) {
        const attendance =
          idx >= 6 && w === 10 ? '결석' : idx >= 6 && w === 9 ? '지각' : '출석';
        memos.push({
          id: `m-${idx}-${w}`,
          learnerId: learner.id,
          weekNumber: w,
          sessionDate: `2026-04-${String(w).padStart(2, '0')}`,
          attendance,
          durationMinutes: attendance === '결석' ? 0 : 60,
          domain: learner.primaryDomain,
          learningContent: '기초 학습',
          achievementPoint: '성실히 참여',
          bottleneck: '없음',
          emotionAttitude: '긍정적',
          createdAt: '2026-04-01T00:00:00.000Z',
        });
      }
    });

    const stats = calculateGroupGrowthStats(learners, scores, memos);

    expect(stats.totalLearners).toBe(8);
    expect(stats.preUnreachedCount).toBe(8);
    expect(stats.postReachedFromUnreachedCount).toBe(6);
    expect(stats.reachConversionRate).toBe(75.0);
    expect(stats.preAverageScore).toBe(50.0);
    expect(stats.postAverageScore).toBe(76.3);
    expect(stats.averageDelta).toBe(26.3);
    // 총 80회차 중 결석 2회 → 참여 78회 → 78 / 80 = 97.5%
    expect(stats.totalSessions).toBe(80);
    expect(stats.averageAttendanceRate).toBe(97.5);
    expect(stats.totalHours).toBe(78.0);
    expect(stats.domainSummaries.length).toBe(5);
  });

  it('진단 점수나 메모가 없는 빈 상태에서도 NaN 없이 안전하게 0/null을 반환한다', () => {
    const stats = calculateGroupGrowthStats([], [], []);
    expect(stats.totalLearners).toBe(0);
    expect(stats.reachConversionRate).toBe(0);
    expect(stats.averageAttendanceRate).toBe(0);
    expect(stats.averageDelta).toBeNull();
  });

  it('한 학생이 복수 영역(읽기 + 셈하기)을 지원받을 때 각 영역별 통계가 모두 정확히 집계된다', () => {
    const learner: LearnerProfile = {
      ...makeLearner(0, '읽기'),
      supportDomains: ['읽기', '셈하기'],
    };
    const scores: DiagnosticScore[] = [
      { id: 's1', learnerId: learner.id, phase: '사전', domain: '읽기', score: 50, cutoffScore: 70, assessedDate: '2026-03-10' },
      { id: 's2', learnerId: learner.id, phase: '사후', domain: '읽기', score: 80, cutoffScore: 70, assessedDate: '2026-07-03' },
      { id: 's3', learnerId: learner.id, phase: '사전', domain: '셈하기', score: 55, cutoffScore: 70, assessedDate: '2026-03-10' },
      { id: 's4', learnerId: learner.id, phase: '사후', domain: '셈하기', score: 75, cutoffScore: 70, assessedDate: '2026-07-03' },
    ];
    const stats = calculateGroupGrowthStats([learner], scores, []);
    expect(stats.learnerStats[0].domainTracks).toHaveLength(2);
    expect(stats.domainSummaries.map((d) => d.domain)).toEqual(['읽기', '셈하기']);
    expect(stats.domainSummaries[0].averageDelta).toBe(30);
    expect(stats.domainSummaries[1].averageDelta).toBe(20);
  });
});
