import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import { calculateGroupGrowthStats } from '../services/stats/growthStatsEngine';
import {
  buildCarriedOverSemester,
  clearWorkspaceDb,
  listAutoSnapshots,
  listSemesterWorkspaces,
  loadWorkspaceFromDb,
  saveAutoSnapshot,
  saveSemesterWorkspace,
  saveWorkspaceToDb,
} from '../services/storage/growthDb';
import type { SemesterWorkspaceRecord } from '../types/growthLog';

describe('growthDb v2 (IndexedDB 다학기 아카이브 · 차기 학기 이관 · 자동 스냅샷)', () => {
  it('1학기 누적 학습자·진단 점수·주간 메모를 IndexedDB에 저장하고 복원하며 초기화할 수 있다', async () => {
    await clearWorkspaceDb();
    const sample = buildSampleWorkspace();

    await saveWorkspaceToDb({
      programConfig: sample.programConfig,
      learners: sample.learners,
      scores: sample.scores,
      memos: sample.memos,
      reportPackage: null,
    });

    const loaded = await loadWorkspaceFromDb();
    expect(loaded).not.toBeNull();
    expect(loaded?.learners).toHaveLength(5);
    expect(loaded?.memos).toHaveLength(60); // 5명 × 12주
    expect(loaded?.scores).toHaveLength(15); // 5명 × (사전·중간·사후)

    await clearWorkspaceDb();
    const afterClear = await loadWorkspaceFromDb();
    expect(afterClear).toBeNull();
  });

  it('다학기 아카이브 저장, 미도달 학습자 차기 학기 이관, 최근 5개 자동 스냅샷 유지를 정확히 수행한다', async () => {
    await clearWorkspaceDb();
    const sample = buildSampleWorkspace();
    const sem1: SemesterWorkspaceRecord = {
      semesterId: 'sem-2026-1',
      label: '2026학년도 1학기',
      updatedAt: '2026-07-10T09:00:00.000Z',
      programConfig: sample.programConfig,
      learners: sample.learners,
      scores: sample.scores,
      memos: sample.memos,
      reportPackage: null,
    };
    await saveSemesterWorkspace(sem1);

    const stats1 = calculateGroupGrowthStats(sem1.learners, sem1.scores, sem1.memos);
    // 사후 미도달(68점) 학생인 learner-e만 이관
    const unreachedIds = stats1.learnerStats
      .filter((s) => s.postReached !== true)
      .map((s) => s.learnerId);
    expect(unreachedIds).toEqual(['learner-e']);

    const sem2 = buildCarriedOverSemester({
      source: sem1,
      sourceStats: stats1,
      targetSemesterLabel: '2026학년도 2학기',
      selectedLearnerIds: unreachedIds,
    });
    await saveSemesterWorkspace(sem2);

    const allSemesters = await listSemesterWorkspaces();
    expect(allSemesters).toHaveLength(2);
    expect(sem2.learners).toHaveLength(1);
    expect(sem2.learners[0].code).toBe('학습자 A');
    expect(sem2.learners[0].realName).toBe('정우진');
    expect(sem2.learners[0].previousSemesterNote).toContain('68점');
    expect(sem2.memos).toHaveLength(0);
    expect(sem2.scores).toHaveLength(0);

    // 자동 스냅샷 6회 저장 시 최신 5개만 유지
    for (let i = 1; i <= 6; i += 1) {
      await saveAutoSnapshot(sem1, `테스트 스냅샷 #${i}`);
    }
    const snapshots = await listAutoSnapshots();
    expect(snapshots).toHaveLength(5);
  });
});
