import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import { findStigmaTerms } from '../schemas/growthSchemas';
import {
  buildEasyReadHandoff,
  buildLocalDeterministicDraft,
  regenerateSingleParentLetter,
} from '../services/gemini/growthReportPipeline';
import { STUDENT_NAME_PLACEHOLDER } from '../services/privacy/learnerAnonymizer';
import { calculateGroupGrowthStats } from '../services/stats/growthStatsEngine';

describe('growthReportPipeline v2 (3종 프리셋 · 개별 편지 재생성 · easy-read 연계)', () => {
  it('3종 공문서 프리셋(두드림·학습지원튜터·다중지원팀 협의록)과 검산 로그를 정상 생성한다', () => {
    const sample = buildSampleWorkspace();
    const presets = ['dodream_result', 'tutor_activity', 'multidisciplinary_minutes'] as const;

    for (const presetType of presets) {
      const pkg = buildLocalDeterministicDraft({
        programConfig: sample.programConfig,
        learners: sample.learners,
        scores: sample.scores,
        memos: sample.memos,
        presetType,
      });

      expect(pkg.presetType).toBe(presetType);
      expect(pkg.officialReport.presetType).toBe(presetType);
      expect(pkg.stage1.codeExecutionLogs?.length).toBeGreaterThan(0);
      expect(pkg.parentLetters).toHaveLength(sample.learners.length);
    }
  });

  it('개별 학생 편지만 선택한 어조로 부분 재생성할 때 {{STUDENT_NAME}} 유지 및 낙인 표현 0건을 보장한다', async () => {
    const sample = buildSampleWorkspace();
    const letter = await regenerateSingleParentLetter({
      programConfig: sample.programConfig,
      learner: sample.learners[0],
      allLearners: sample.learners,
      scores: sample.scores,
      memos: sample.memos,
      tone: 'calm_upper',
      extraRequest: '스스로 읽기 자신감이 오른 점 강조',
    });

    expect(letter.learnerCode).toBe('학습자 A');
    expect(letter.tone).toBe('calm_upper');
    expect(letter.greeting).toContain(STUDENT_NAME_PLACEHOLDER);
    const fullText = [
      letter.greeting,
      letter.openingMessage,
      ...letter.observedMoments,
      letter.semesterProgressSummary,
      letter.homeEncouragementTip,
      letter.closingMessage,
    ].join(' ');
    expect(findStigmaTerms(fullText)).toHaveLength(0);
  });

  it('주간 메모의 막힌 부분을 분석해 easy-read 맞춤형 보충 학습지 브리지 항목을 생성한다', () => {
    const sample = buildSampleWorkspace();
    const stats = calculateGroupGrowthStats(sample.learners, sample.scores, sample.memos);
    const handoffs = buildEasyReadHandoff(sample.learners, sample.memos, stats);

    expect(handoffs).toHaveLength(sample.learners.length);
    for (const item of handoffs) {
      expect(item.easyReadPrompt).toContain(item.learnerCode);
      expect(item.recurringBottlenecks.length).toBeGreaterThan(0);
      // Zero-PII: 학생 실명이 브리지 프롬프트에 포함되지 않아야 함
      for (const learner of sample.learners) {
        expect(item.easyReadPrompt).not.toContain(learner.realName);
      }
    }
  });
});
