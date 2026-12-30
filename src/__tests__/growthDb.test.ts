import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import {
  clearWorkspaceDb,
  loadWorkspaceFromDb,
  saveWorkspaceToDb,
} from '../services/storage/growthDb';

describe('growthDb (IndexedDB 로컬 영구 저장소)', () => {
  it('1학기 누적 학습자·진단 점수·주간 메모를 IndexedDB에 저장하고 복원하며 초기화할 수 있다', async () => {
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
});
