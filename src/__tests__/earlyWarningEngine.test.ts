import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import {
  buildMobileNoticeSummary,
  buildNeisReferenceDrafts,
  computeEarlyWarningSignals,
} from '../services/stats/earlyWarningEngine';
import { calculateGroupGrowthStats } from '../services/stats/growthStatsEngine';

describe('earlyWarningEngine & NEIS / 모바일 알림장 빌더', () => {
  it('연속 결석, 중간 점수 정체, 도달 기준선 5점 이내 돌파 기회, 14일 이상 미기록을 정확히 탐지한다', () => {
    const sample = buildSampleWorkspace();
    // learner-a에 2회 연속 결석 주입 (11, 12주차)
    const aMemos = sample.memos.filter((m) => m.learnerId === 'learner-a');
    aMemos[aMemos.length - 1].attendance = '결석';
    aMemos[aMemos.length - 2].attendance = '결석';

    // learner-b 중간 점수를 사전 점수 이하로 낮춰 정체 시그널 유도
    const bMid = sample.scores.find((s) => s.learnerId === 'learner-b' && s.phase === '중간');
    if (bMid) bMid.score = 50;

    const stats = calculateGroupGrowthStats(sample.learners, sample.scores, sample.memos);
    const signals = computeEarlyWarningSignals({
      learners: sample.learners,
      memos: sample.memos,
      stats,
      referenceDate: '2026-07-01', // 마지막 기록(6월 초) 대비 14일 이상 경과
    });

    expect(
      signals.some((s) => s.learnerId === 'learner-a' && s.kind === 'consecutive_absence'),
    ).toBe(true);
    expect(
      signals.some((s) => s.learnerId === 'learner-b' && s.kind === 'score_plateau'),
    ).toBe(true);
    // learner-e는 사후 68점 (기준선 70점까지 2점 차이 -> 집중 돌파 기회!)
    expect(
      signals.some(
        (s) => s.learnerId === 'learner-e' && s.kind === 'near_cutoff_opportunity',
      ),
    ).toBe(true);
    expect(signals.some((s) => s.kind === 'stale_record')).toBe(true);
  });

  it('NEIS 참고 문구(실명 미포함)와 모바일 알림장 5줄 요약을 생성한다', () => {
    const sample = buildSampleWorkspace();
    const stats = calculateGroupGrowthStats(sample.learners, sample.scores, sample.memos);
    const neis = buildNeisReferenceDrafts(sample.learners, sample.memos, stats);

    expect(neis).toHaveLength(5);
    for (const item of neis) {
      expect(item.sentence.length).toBeGreaterThan(20);
      for (const learner of sample.learners) {
        expect(item.sentence).not.toContain(learner.realName);
      }
    }

    const notice = buildMobileNoticeSummary({
      studentName: '김서준',
      schoolName: '한빛초등학교',
      semester: '2026학년도 1학기',
      domain: '읽기',
      attendanceSummary: '총 12회 참여 (출석률 100%)',
      topMoment: '겹받침 낱말을 스스로 소리 내어 읽음',
      homeTip: '하루 5분 소리 내어 읽기를 칭찬해 주세요.',
    });
    expect(notice.split('\n')).toHaveLength(5);
    expect(notice).toContain('김서준');
  });
});
