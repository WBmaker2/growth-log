import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import { buildAnonymizedLearnerPayloads } from '../services/privacy/learnerAnonymizer';
import { redactPiiText } from '../services/privacy/piiRedactor';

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
});
