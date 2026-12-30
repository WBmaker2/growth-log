import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import { mergeWorkspaces } from '../services/privacy/workspaceMerger';
import type { GrowthWorkspaceData, SemesterWorkspaceRecord } from '../types/growthLog';

describe('workspaceMerger (튜터↔주무교사 암호화 파일 스마트 병합)', () => {
  it('기존 학기 데이터를 덮어쓰지 않고 학습자 매칭, 신규 익명 코드 재부여, 중복 메모 제거를 정확히 수행한다', () => {
    const sample = buildSampleWorkspace();
    const current: SemesterWorkspaceRecord = {
      semesterId: 'sem-1',
      label: '2026학년도 1학기',
      updatedAt: '2026-06-01T00:00:00.000Z',
      programConfig: sample.programConfig,
      learners: sample.learners.slice(0, 2), // 김서준(A), 이하윤(B)
      scores: sample.scores.filter((s) => s.learnerId === 'learner-a' || s.learnerId === 'learner-b'),
      memos: sample.memos.filter((m) => m.learnerId === 'learner-a' || m.learnerId === 'learner-b'),
      reportPackage: null,
    };

    // 튜터 B의 파일: 기존 학생 김서준(중복 메모 1건 + 신규 13주차 1건) + 신규 학생 한지민(학습자 A 코드 충돌 상태!)
    const incoming: GrowthWorkspaceData = {
      version: 2,
      exportedAt: '2026-06-15T00:00:00.000Z',
      programConfig: sample.programConfig,
      learners: [
        { ...sample.learners[0], id: 'tutor-l1', code: '학습자 A' }, // 기존 김서준과 매칭되어야 함
        {
          id: 'tutor-l2',
          code: '학습자 B', // 기존 이하윤과 코드 충돌 → 학습자 C로 자동 재부여되어야 함
          realName: '한지민',
          gradeClass: '4학년 2반',
          primaryDomain: '수학',
          targetGoal: '분수 기초 이해',
          cutoffScore: 70,
          createdAt: '2026-04-01T00:00:00.000Z',
        },
      ],
      scores: [
        {
          id: 'inc-s1',
          learnerId: 'tutor-l2',
          phase: '사전',
          domain: '수학',
          score: 54,
          cutoffScore: 70,
          assessedDate: '2026-04-05',
        },
      ],
      memos: [
        { ...sample.memos[0], id: 'dup-m1', learnerId: 'tutor-l1' }, // 중복 메모 -> 스킵
        {
          id: 'new-m1',
          learnerId: 'tutor-l1',
          weekNumber: 13,
          sessionDate: '2026-06-15',
          attendance: '출석',
          durationMinutes: 40,
          domain: '읽기',
          learningContent: '긴 글 중심 문장 찾기',
          achievementPoint: '스스로 핵심 문장에 밑줄을 그어 발표함',
          bottleneck: '',
          emotionAttitude: '자신감 넘침',
          createdAt: '2026-06-15T00:00:00.000Z',
        },
        {
          id: 'new-m2',
          learnerId: 'tutor-l2',
          weekNumber: 1,
          sessionDate: '2026-04-08',
          attendance: '출석',
          durationMinutes: 40,
          domain: '수학',
          learningContent: '분수 막대 조작 활동',
          achievementPoint: '단위분수 크기를 정확히 비교함',
          bottleneck: '',
          emotionAttitude: '즐겁게 참여',
          createdAt: '2026-04-08T00:00:00.000Z',
        },
      ],
      reportPackage: null,
    };

    const { merged, preview } = mergeWorkspaces(current, incoming);

    expect(preview.matchedLearnerCount).toBe(1);
    expect(preview.newLearnerCount).toBe(1);
    expect(preview.duplicateMemoSkippedCount).toBe(1);
    expect(preview.newMemoCount).toBe(2);
    expect(preview.newScoreCount).toBe(1);

    expect(merged.learners).toHaveLength(3);
    const addedLearner = merged.learners.find((l) => l.realName === '한지민');
    expect(addedLearner?.code).toBe('학습자 C'); // 코드 충돌 방지!
    expect(merged.memos).toHaveLength(current.memos.length + 2);
  });
});
