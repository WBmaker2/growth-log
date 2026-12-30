import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import {
  auditOutboundGeminiPayload,
  buildAnonymizedLearnerPayloads,
} from '../services/privacy/learnerAnonymizer';
import { redactPiiText } from '../services/privacy/piiRedactor';
import { calculateGroupGrowthStats } from '../services/stats/growthStatsEngine';

describe('piiRedactor & Strict Zero-PII anonymizer', () => {
  it('주간 메모 내 학생 실명, 전화번호, 주민번호, 보호자 실명, 민감 가정사 키워드를 모두 탐지하고 치환한다', () => {
    const raw =
      '김서준 학생이 오늘 받아올림을 잘 풀었음. 어머니 김미영 연락처 010-1234-5678로 안내 필요. 기초생활수급 및 ADHD 약물복용 상담 메모 (120314-3123456).';

    const result = redactPiiText(raw, {
      studentNames: [{ realName: '김서준', code: '학습자 A' }],
    });

    expect(result.hasPii).toBe(true);
    expect(result.hasBlockingPii).toBe(true);
    expect(result.sanitizedText).not.toContain('김서준');
    expect(result.sanitizedText).toContain('학습자 A');
    expect(result.sanitizedText).not.toContain('010-1234-5678');
    expect(result.sanitizedText).not.toContain('김미영');
    expect(result.sanitizedText).not.toContain('기초생활수급');
    expect(result.sanitizedText).not.toContain('ADHD');
    expect(result.sanitizedText).not.toContain('120314-3123456');
  });

  it('익명 API 페이로드 구성 시 학생 실명과 학년반이 절대로 포함되지 않는다', () => {
    const sample = buildSampleWorkspace();
    // 의도적으로 메모 하나에 학생 실명 주입
    sample.memos[0].achievementPoint = `${sample.learners[0].realName} 학생이 스스로 문제를 해결함`;

    const payloads = buildAnonymizedLearnerPayloads(
      sample.learners,
      sample.scores,
      sample.memos,
    );
    const serialized = JSON.stringify(payloads);

    for (const learner of sample.learners) {
      expect(serialized).not.toContain(learner.realName);
      expect(serialized).not.toContain(learner.gradeClass);
      expect(serialized).toContain(learner.code);
    }
  });

  it('커스텀 비식별 단어장, 도로명·아파트 주소, 민감 기관명을 차단하고 전송 전 감사 리포트가 0건 유출을 검증한다', () => {
    const raw =
      '짝꿍 민수와 함께 활동함. 푸른아파트 102동 504호 및 한빛로 123-4 인근 아동발달센터 상담 후 드림스타트 연계.';
    const result = redactPiiText(raw, {
      customBlockedTerms: ['민수'],
    });

    expect(result.hasBlockingPii).toBe(true);
    expect(result.sanitizedText).not.toContain('민수');
    expect(result.sanitizedText).not.toContain('푸른아파트 102동 504호');
    expect(result.sanitizedText).not.toContain('한빛로 123-4');
    expect(result.sanitizedText).not.toContain('아동발달센터');
    expect(result.sanitizedText).not.toContain('드림스타트');

    const sample = buildSampleWorkspace();
    sample.memos[0].emotionAttitude = '김서준이 짝꿍 민수와 밝게 웃음 (한빛로 123)';
    const stats = calculateGroupGrowthStats(sample.learners, sample.scores, sample.memos);
    const audit = auditOutboundGeminiPayload({
      programConfig: sample.programConfig,
      verifiedStats: stats,
      learners: sample.learners,
      scores: sample.scores,
      memos: sample.memos,
      customBlockedTerms: ['민수'],
    });

    expect(audit.isClean).toBe(true);
    expect(audit.realNameLeakCount).toBe(0);
    expect(audit.gradeClassLeakCount).toBe(0);
    expect(audit.piiFindingCount).toBe(0);
    expect(audit.serializedPayload).not.toContain('민수');
    expect(audit.serializedPayload).not.toContain('김서준');
    expect(audit.estimatedTokens).toBeGreaterThan(100);
  });
});
