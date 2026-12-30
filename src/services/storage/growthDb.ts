import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  DiagnosticScore,
  GrowthReportPackage,
  GrowthWorkspaceData,
  LearnerProfile,
  ProgramConfig,
  WeeklyMemo,
} from '../../types/growthLog';

const DB_NAME = 'growth-log-local-db';
const DB_VERSION = 1;
const WORKSPACE_KEY = 'active-workspace';

interface GrowthLogDBSchema extends DBSchema {
  workspace: {
    key: string;
    value: GrowthWorkspaceData;
  };
}

export const DEFAULT_PROGRAM_CONFIG: ProgramConfig = {
  programName: '2026학년도 1학기 두드림학교 기초학력 보충지도',
  schoolName: '한빛초등학교',
  semester: '2026학년도 1학기',
  instructorName: '기초학력 전담교사',
  targetSessionsPerLearner: 16,
};

let dbPromise: Promise<IDBPDatabase<GrowthLogDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<GrowthLogDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<GrowthLogDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('workspace')) {
          db.createObjectStore('workspace');
        }
      },
    });
  }
  return dbPromise;
}

export function createEmptyWorkspace(): GrowthWorkspaceData {
  return {
    version: 1,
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
  const saved = await db.get('workspace', WORKSPACE_KEY);
  return saved ?? null;
}

export async function saveWorkspaceToDb(data: {
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  memos: WeeklyMemo[];
  reportPackage: GrowthReportPackage | null;
}): Promise<void> {
  const db = await getDb();
  const record: GrowthWorkspaceData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    programConfig: data.programConfig,
    learners: data.learners,
    scores: data.scores,
    memos: data.memos,
    reportPackage: data.reportPackage,
  };
  await db.put('workspace', record, WORKSPACE_KEY);
}

export async function clearWorkspaceDb(): Promise<void> {
  const db = await getDb();
  await db.delete('workspace', WORKSPACE_KEY);
}
