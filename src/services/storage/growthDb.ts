import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  DiagnosticScore,
  GroupGrowthStats,
  GrowthReportPackage,
  GrowthWorkspaceData,
  LearnerProfile,
  PrivacySettings,
  ProgramConfig,
  SemesterWorkspaceRecord,
  WeeklyMemo,
  WorkspaceSnapshotRecord,
} from '../../types/growthLog';
import { generateLearnerCode } from '../privacy/learnerAnonymizer';

const DB_NAME = 'growth-log-local-db';
const DB_VERSION = 2;
const LEGACY_WORKSPACE_KEY = 'active-workspace';
const META_ACTIVE_SEMESTER_KEY = 'active-semester-id';
const META_PRIVACY_SETTINGS_KEY = 'privacy-settings';
const MAX_SNAPSHOTS = 5;

interface GrowthLogDBSchema extends DBSchema {
  workspace: {
    key: string;
    value: GrowthWorkspaceData;
  };
  semesters: {
    key: string;
    value: SemesterWorkspaceRecord;
  };
  snapshots: {
    key: string;
    value: WorkspaceSnapshotRecord;
  };
  meta: {
    key: string;
    value: string | PrivacySettings;
  };
}

export const DEFAULT_PROGRAM_CONFIG: ProgramConfig = {
  programName: '2026학년도 1학기 두드림학교 기초학력 보충지도',
  schoolName: '한빛초등학교',
  semester: '2026학년도 1학기',
  instructorName: '기초학력 전담교사',
  targetSessionsPerLearner: 16,
};

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  customBlockedTerms: [],
  requireAuditBeforeApiSend: true,
};

let dbPromise: Promise<IDBPDatabase<GrowthLogDBSchema>> | null = null;

function createSemesterId(label: string): string {
  const slug = label
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^가-힣a-zA-Z0-9_-]/g, '')
    .slice(0, 32);
  return `sem-${slug || 'term'}-${Date.now().toString(36)}`;
}

function getDb(): Promise<IDBPDatabase<GrowthLogDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<GrowthLogDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('workspace')) {
          db.createObjectStore('workspace');
        }
        if (!db.objectStoreNames.contains('semesters')) {
          db.createObjectStore('semesters');
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

export function createEmptySemesterRecord(
  label = DEFAULT_PROGRAM_CONFIG.semester,
  schoolName = DEFAULT_PROGRAM_CONFIG.schoolName,
  instructorName = DEFAULT_PROGRAM_CONFIG.instructorName,
): SemesterWorkspaceRecord {
  return {
    semesterId: createSemesterId(label),
    label,
    updatedAt: new Date().toISOString(),
    programConfig: {
      ...DEFAULT_PROGRAM_CONFIG,
      schoolName,
      instructorName,
      semester: label,
      programName: `${label} 두드림학교 기초학력 보충지도`,
    },
    learners: [],
    scores: [],
    memos: [],
    reportPackage: null,
  };
}

/**
 * v1 단일 workspace 저장소 → v2 다학기(semesters) 저장소 자동 마이그레이션
 */
async function ensureMigratedV1ToV2(db: IDBPDatabase<GrowthLogDBSchema>): Promise<void> {
  const existingSemesters = await db.getAll('semesters');
  if (existingSemesters.length > 0) return;

  const legacy = await db.get('workspace', LEGACY_WORKSPACE_KEY);
  if (!legacy) return;

  const label = legacy.programConfig?.semester || DEFAULT_PROGRAM_CONFIG.semester;
  const migrated: SemesterWorkspaceRecord = {
    semesterId: legacy.semesterId || 'sem-default-v1',
    label,
    updatedAt: legacy.exportedAt || new Date().toISOString(),
    programConfig: legacy.programConfig ?? { ...DEFAULT_PROGRAM_CONFIG },
    learners: legacy.learners ?? [],
    scores: legacy.scores ?? [],
    memos: legacy.memos ?? [],
    reportPackage: legacy.reportPackage ?? null,
  };

  await db.put('semesters', migrated, migrated.semesterId);
  await db.put('meta', migrated.semesterId, META_ACTIVE_SEMESTER_KEY);
  if (legacy.privacySettings) {
    await db.put('meta', legacy.privacySettings, META_PRIVACY_SETTINGS_KEY);
  }
}

export async function listSemesterWorkspaces(): Promise<SemesterWorkspaceRecord[]> {
  const db = await getDb();
  await ensureMigratedV1ToV2(db);
  const all = await db.getAll('semesters');
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getActiveSemesterId(): Promise<string | null> {
  const db = await getDb();
  await ensureMigratedV1ToV2(db);
  const raw = await db.get('meta', META_ACTIVE_SEMESTER_KEY);
  return typeof raw === 'string' ? raw : null;
}

export async function setActiveSemesterId(semesterId: string): Promise<void> {
  const db = await getDb();
  await db.put('meta', semesterId, META_ACTIVE_SEMESTER_KEY);
}

export async function loadSemesterWorkspace(
  semesterId: string,
): Promise<SemesterWorkspaceRecord | null> {
  const db = await getDb();
  await ensureMigratedV1ToV2(db);
  const found = await db.get('semesters', semesterId);
  return found ?? null;
}

export async function saveSemesterWorkspace(record: SemesterWorkspaceRecord): Promise<void> {
  const db = await getDb();
  const stamped: SemesterWorkspaceRecord = {
    ...record,
    label: record.programConfig.semester || record.label,
    updatedAt: new Date().toISOString(),
  };
  await db.put('semesters', stamped, stamped.semesterId);
  await db.put('meta', stamped.semesterId, META_ACTIVE_SEMESTER_KEY);
}

export async function deleteSemesterWorkspace(semesterId: string): Promise<void> {
  const db = await getDb();
  await db.delete('semesters', semesterId);
}

export async function loadPrivacySettings(): Promise<PrivacySettings> {
  const db = await getDb();
  const raw = await db.get('meta', META_PRIVACY_SETTINGS_KEY);
  if (raw && typeof raw === 'object' && Array.isArray(raw.customBlockedTerms)) {
    return raw;
  }
  return { ...DEFAULT_PRIVACY_SETTINGS };
}

export async function savePrivacySettings(settings: PrivacySettings): Promise<void> {
  const db = await getDb();
  await db.put('meta', settings, META_PRIVACY_SETTINGS_KEY);
}

/**
 * 파괴적 작업(초기화·복원·이관) 직전 자동 스냅샷 보관 (최근 5개 유지)
 */
export async function saveAutoSnapshot(
  record: SemesterWorkspaceRecord,
  reason: string,
): Promise<WorkspaceSnapshotRecord> {
  const db = await getDb();
  const snapshot: WorkspaceSnapshotRecord = {
    snapshotId: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    semesterId: record.semesterId,
    semesterLabel: record.label,
    reason,
    createdAt: new Date().toISOString(),
    data: structuredClone(record),
  };
  await db.put('snapshots', snapshot, snapshot.snapshotId);

  const all = (await db.getAll('snapshots')).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  for (const stale of all.slice(MAX_SNAPSHOTS)) {
    await db.delete('snapshots', stale.snapshotId);
  }
  return snapshot;
}

export async function listAutoSnapshots(): Promise<WorkspaceSnapshotRecord[]> {
  const db = await getDb();
  const all = await db.getAll('snapshots');
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * 차기 학기 학습자 이관 빌더
 * - 선택한 학습자만 새 학기로 복사하고, 이전 학기 사후 점수를 previousSemesterNote에 기록
 * - 주간 메모 및 새 학기 진단 점수는 깔끔하게 비운 상태로 시작
 */
export function buildCarriedOverSemester(params: {
  source: SemesterWorkspaceRecord;
  sourceStats: GroupGrowthStats;
  targetSemesterLabel: string;
  selectedLearnerIds: string[];
}): SemesterWorkspaceRecord {
  const { source, sourceStats, targetSemesterLabel, selectedLearnerIds } = params;
  const selectedSet = new Set(selectedLearnerIds);
  const statById = new Map(sourceStats.learnerStats.map((s) => [s.learnerId, s]));

  const carriedLearners: LearnerProfile[] = source.learners
    .filter((l) => selectedSet.has(l.id))
    .map((learner, index) => {
      const stat = statById.get(learner.id);
      const scoreSummary =
        stat && stat.postScore !== null
          ? `${source.label} 사후 ${stat.postScore}점(${stat.postReached ? '도달 유지' : '지속 지원 필요'})`
          : `${source.label} 누적 ${stat?.memoCount ?? 0}회차 연계`;
      return {
        ...learner,
        id: `learner-${Date.now().toString(36)}-${index}`,
        code: generateLearnerCode(index),
        previousSemesterNote: scoreSummary,
        createdAt: new Date().toISOString(),
      };
    });

  return {
    semesterId: createSemesterId(targetSemesterLabel),
    label: targetSemesterLabel,
    updatedAt: new Date().toISOString(),
    programConfig: {
      ...source.programConfig,
      semester: targetSemesterLabel,
      programName: `${targetSemesterLabel} 두드림학교 기초학력 지원 프로그램`,
    },
    learners: carriedLearners,
    scores: [],
    memos: [],
    reportPackage: null,
  };
}

// --- v1 하위 호환 헬퍼 (기존 테스트 및 단순 호출 유지) ---

export function createEmptyWorkspace(): GrowthWorkspaceData {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    programConfig: { ...DEFAULT_PROGRAM_CONFIG },
    learners: [],
    scores: [],
    memos: [],
    reportPackage: null,
  };
}

export async function loadWorkspaceFromDb(): Promise<GrowthWorkspaceData | null> {
  const db = await getDb();
  await ensureMigratedV1ToV2(db);
  const activeId = await getActiveSemesterId();
  if (activeId) {
    const active = await db.get('semesters', activeId);
    if (active) {
      return {
        version: 2,
        exportedAt: active.updatedAt,
        semesterId: active.semesterId,
        programConfig: active.programConfig,
        learners: active.learners,
        scores: active.scores,
        memos: active.memos,
        reportPackage: active.reportPackage,
      };
    }
  }
  const all = await listSemesterWorkspaces();
  if (all.length > 0) {
    const first = all[0];
    return {
      version: 2,
      exportedAt: first.updatedAt,
      semesterId: first.semesterId,
      programConfig: first.programConfig,
      learners: first.learners,
      scores: first.scores,
      memos: first.memos,
      reportPackage: first.reportPackage,
    };
  }
  return null;
}

export async function saveWorkspaceToDb(data: {
  semesterId?: string;
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  memos: WeeklyMemo[];
  reportPackage: GrowthReportPackage | null;
}): Promise<void> {
  const activeId = data.semesterId ?? (await getActiveSemesterId()) ?? 'sem-active';
  await saveSemesterWorkspace({
    semesterId: activeId,
    label: data.programConfig.semester,
    updatedAt: new Date().toISOString(),
    programConfig: data.programConfig,
    learners: data.learners,
    scores: data.scores,
    memos: data.memos,
    reportPackage: data.reportPackage,
  });
}

export async function clearWorkspaceDb(): Promise<void> {
  const db = await getDb();
  await db.clear('workspace');
  await db.clear('semesters');
  await db.clear('meta');
}
