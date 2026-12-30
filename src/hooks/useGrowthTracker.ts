import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import {
  buildLocalDeterministicDraft,
  runGrowthReportPipeline,
  type PipelineProgress,
} from '../services/gemini/growthReportPipeline';
import { loadStoredApiKey, saveStoredApiKey } from '../services/gemini/geminiClient';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackupEnvelope,
} from '../services/privacy/encryptedBackup';
import { generateLearnerCode } from '../services/privacy/learnerAnonymizer';
import { calculateGroupGrowthStats } from '../services/stats/growthStatsEngine';
import {
  clearWorkspaceDb,
  DEFAULT_PROGRAM_CONFIG,
  loadWorkspaceFromDb,
  saveWorkspaceToDb,
} from '../services/storage/growthDb';
import type {
  DiagnosticDomain,
  DiagnosticPhase,
  DiagnosticScore,
  GrowthReportPackage,
  GrowthWorkspaceData,
  LearnerProfile,
  OfficialReportDraft,
  ParentLetterDraft,
  ProgramConfig,
  WeeklyMemo,
} from '../types/growthLog';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useGrowthTracker() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [programConfig, setProgramConfig] = useState<ProgramConfig>(DEFAULT_PROGRAM_CONFIG);
  const [learners, setLearners] = useState<LearnerProfile[]>([]);
  const [scores, setScores] = useState<DiagnosticScore[]>([]);
  const [memos, setMemos] = useState<WeeklyMemo[]>([]);
  const [reportPackage, setReportPackage] = useState<GrowthReportPackage | null>(null);

  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null);
  const [showRealNames, setShowRealNames] = useState<boolean>(false);

  const [apiKey, setApiKeyState] = useState<string>('');
  const [persistApiKey, setPersistApiKey] = useState<boolean>(false);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [pipelineProgress, setPipelineProgress] = useState<PipelineProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 초기 IndexedDB 로드 및 저장된 API 키 로드
  useEffect(() => {
    let cancelled = false;
    const storedKey = loadStoredApiKey();
    setApiKeyState(storedKey.apiKey);
    setPersistApiKey(storedKey.persistInLocal);

    loadWorkspaceFromDb()
      .then((saved) => {
        if (cancelled) return;
        if (saved) {
          setProgramConfig(saved.programConfig ?? DEFAULT_PROGRAM_CONFIG);
          setLearners(saved.learners ?? []);
          setScores(saved.scores ?? []);
          setMemos(saved.memos ?? []);
          setReportPackage(saved.reportPackage ?? null);
          setSelectedLearnerId(saved.learners?.[0]?.id ?? null);
        }
        setIsLoaded(true);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('IndexedDB 로드 실패:', err);
        setIsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // 변경 사항 IndexedDB 자동 영구 저장
  useEffect(() => {
    if (!isLoaded) return;
    saveWorkspaceToDb({
      programConfig,
      learners,
      scores,
      memos,
      reportPackage,
    }).catch((err) => {
      console.error('IndexedDB 저장 실패:', err);
    });
  }, [isLoaded, programConfig, learners, scores, memos, reportPackage]);

  const groupStats = useMemo(
    () => calculateGroupGrowthStats(learners, scores, memos),
    [learners, scores, memos],
  );

  const selectedLearner = useMemo(
    () => learners.find((l) => l.id === selectedLearnerId) ?? learners[0] ?? null,
    [learners, selectedLearnerId],
  );

  const notify = useCallback((msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
  }, []);

  const setApiKey = useCallback((nextKey: string, persist: boolean) => {
    setApiKeyState(nextKey);
    setPersistApiKey(persist);
    saveStoredApiKey(nextKey, persist);
  }, []);

  const addLearner = useCallback(
    (input: {
      realName: string;
      gradeClass: string;
      primaryDomain: DiagnosticDomain;
      targetGoal: string;
      cutoffScore: number;
    }) => {
      const nextCode = generateLearnerCode(learners.length);
      const created: LearnerProfile = {
        id: createId('learner'),
        code: nextCode,
        realName: input.realName.trim(),
        gradeClass: input.gradeClass.trim(),
        primaryDomain: input.primaryDomain,
        targetGoal: input.targetGoal.trim() || `${input.primaryDomain} 기초학력 도달 목표 달성`,
        cutoffScore: Math.max(0, Math.min(100, input.cutoffScore)),
        createdAt: new Date().toISOString(),
      };
      setLearners((prev) => [...prev, created]);
      setSelectedLearnerId(created.id);
      notify(`${created.code}가 로컬 명단에 안전하게 등록되었습니다.`);
      return created;
    },
    [learners.length, notify],
  );

  const updateLearner = useCallback(
    (learnerId: string, patch: Partial<Omit<LearnerProfile, 'id' | 'code' | 'createdAt'>>) => {
      setLearners((prev) =>
        prev.map((l) => (l.id === learnerId ? { ...l, ...patch } : l)),
      );
      notify('학습자 정보가 업데이트되었습니다.');
    },
    [notify],
  );

  const deleteLearner = useCallback(
    (learnerId: string) => {
      setLearners((prev) => {
        const remaining = prev.filter((l) => l.id !== learnerId);
        if (selectedLearnerId === learnerId) {
          setSelectedLearnerId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      setScores((prev) => prev.filter((s) => s.learnerId !== learnerId));
      setMemos((prev) => prev.filter((m) => m.learnerId !== learnerId));
      notify('학습자 및 관련 기록이 삭제되었습니다.');
    },
    [notify, selectedLearnerId],
  );

  const upsertDiagnosticScore = useCallback(
    (input: {
      learnerId: string;
      phase: DiagnosticPhase;
      domain: DiagnosticDomain;
      score: number;
      cutoffScore: number;
      assessedDate: string;
      note?: string;
    }) => {
      const clampedScore = Math.max(0, Math.min(100, input.score));
      setScores((prev) => {
        const idx = prev.findIndex(
          (s) =>
            s.learnerId === input.learnerId &&
            s.phase === input.phase &&
            s.domain === input.domain,
        );
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            score: clampedScore,
            cutoffScore: input.cutoffScore,
            assessedDate: input.assessedDate,
            note: input.note,
          };
          return updated;
        }
        return [
          ...prev,
          {
            id: createId('score'),
            ...input,
            score: clampedScore,
          },
        ];
      });
      notify(`${input.phase} 진단 점수(${clampedScore}점)가 저장되었습니다.`);
    },
    [notify],
  );

  const addWeeklyMemo = useCallback(
    (input: Omit<WeeklyMemo, 'id' | 'createdAt'>) => {
      const created: WeeklyMemo = {
        ...input,
        id: createId('memo'),
        createdAt: new Date().toISOString(),
      };
      setMemos((prev) => [...prev, created]);
      notify(`${input.weekNumber}주차 지도 메모가 로컬 저장소에 누적되었습니다.`);
      return created;
    },
    [notify],
  );

  const deleteWeeklyMemo = useCallback(
    (memoId: string) => {
      setMemos((prev) => prev.filter((m) => m.id !== memoId));
      notify('지도 메모를 삭제했습니다.');
    },
    [notify],
  );

  const updateOfficialReport = useCallback((next: OfficialReportDraft) => {
    setReportPackage((prev) => (prev ? { ...prev, officialReport: next } : prev));
  }, []);

  const updateParentLetter = useCallback((learnerCode: string, next: ParentLetterDraft) => {
    setReportPackage((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        parentLetters: prev.parentLetters.map((item) =>
          item.learnerCode === learnerCode ? next : item,
        ),
      };
    });
  }, []);

  const generateWithGemini = useCallback(async () => {
    if (learners.length === 0) {
      setErrorMessage('먼저 학습자와 주간 지도 기록을 1명 이상 등록해 주세요.');
      return null;
    }
    if (!apiKey.trim()) {
      setErrorMessage(
        'Google AI Studio API 키가 설정되지 않았습니다. 상단 [API 설정]에서 키를 입력하거나 [오프라인 초안 생성]을 이용해 보세요.',
      );
      return null;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    try {
      const pkg = await runGrowthReportPipeline({
        apiKey,
        programConfig,
        learners,
        scores,
        memos,
        onProgress: setPipelineProgress,
      });
      setReportPackage(pkg);
      notify(
        'Gemini 3.5 Flash-Lite 2단계 파이프라인으로 두드림 보고서와 학부모 성장 편지가 생성되었습니다.',
      );
      return pkg;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : '리포트 생성 중 알 수 없는 오류가 발생했습니다.';
      setErrorMessage(`AI 리포트 생성 오류: ${msg}`);
      return null;
    } finally {
      setIsGenerating(false);
      setPipelineProgress(null);
    }
  }, [apiKey, learners, memos, notify, programConfig, scores]);

  const generateOfflineDraft = useCallback(() => {
    if (learners.length === 0) {
      setErrorMessage('먼저 학습자와 주간 지도 기록을 1명 이상 등록해 주세요.');
      return null;
    }
    try {
      const pkg = buildLocalDeterministicDraft({
        programConfig,
        learners,
        scores,
        memos,
      });
      setReportPackage(pkg);
      notify(
        '누적 메모와 결정론적 통계로 두드림 보고서·학부모 성장 편지 초안을 즉시 완성했습니다.',
      );
      return pkg;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '초안 생성에 실패했습니다.');
      return null;
    }
  }, [learners, memos, notify, programConfig, scores]);

  const loadSampleData = useCallback(() => {
    const sample = buildSampleWorkspace();
    setProgramConfig(sample.programConfig);
    setLearners(sample.learners);
    setScores(sample.scores);
    setMemos(sample.memos);
    setReportPackage(null);
    setSelectedLearnerId(sample.learners[0]?.id ?? null);
    notify('가상 학습자 5명 × 12주 누적 기록 및 사전·중간·사후 진단 샘플 데이터를 불러왔습니다.');
  }, [notify]);

  const resetWorkspace = useCallback(async () => {
    await clearWorkspaceDb();
    setProgramConfig({ ...DEFAULT_PROGRAM_CONFIG });
    setLearners([]);
    setScores([]);
    setMemos([]);
    setReportPackage(null);
    setSelectedLearnerId(null);
    notify('로컬 저장소를 초기화했습니다.');
  }, [notify]);

  const buildCurrentWorkspaceSnapshot = useCallback((): GrowthWorkspaceData => {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      programConfig,
      learners,
      scores,
      memos,
      reportPackage,
    };
  }, [learners, memos, programConfig, reportPackage, scores]);

  const exportBackupJson = useCallback(
    async (password: string, useEncryption: boolean): Promise<{ fileName: string; content: string }> => {
      const snapshot = buildCurrentWorkspaceSnapshot();
      const dateStr = new Date().toISOString().slice(0, 10);
      if (useEncryption) {
        const encrypted = await encryptBackupPayload(snapshot, password);
        return {
          fileName: `growth-log-backup-encrypted-${dateStr}.json`,
          content: JSON.stringify(encrypted, null, 2),
        };
      }
      return {
        fileName: `growth-log-backup-plain-${dateStr}.json`,
        content: JSON.stringify(snapshot, null, 2),
      };
    },
    [buildCurrentWorkspaceSnapshot],
  );

  const importBackupJson = useCallback(
    async (rawJsonText: string, password?: string) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJsonText);
      } catch {
        throw new Error('올바른 JSON 백업 파일이 아닙니다.');
      }

      let restored: GrowthWorkspaceData;
      if (isEncryptedBackupEnvelope(parsed)) {
        restored = await decryptBackupPayload(parsed, password ?? '');
      } else {
        const candidate = parsed as GrowthWorkspaceData;
        if (!candidate || candidate.version !== 1 || !Array.isArray(candidate.learners)) {
          throw new Error('지원하지 않는 백업 파일 구조입니다.');
        }
        restored = candidate;
      }

      setProgramConfig(restored.programConfig ?? DEFAULT_PROGRAM_CONFIG);
      setLearners(restored.learners ?? []);
      setScores(restored.scores ?? []);
      setMemos(restored.memos ?? []);
      setReportPackage(restored.reportPackage ?? null);
      setSelectedLearnerId(restored.learners?.[0]?.id ?? null);
      notify(`백업 파일에서 학습자 ${restored.learners.length}명과 지도 기록 ${restored.memos.length}건을 복원했습니다.`);
    },
    [notify],
  );

  return {
    isLoaded,
    programConfig,
    setProgramConfig,
    learners,
    scores,
    memos,
    reportPackage,
    groupStats,
    selectedLearner,
    selectedLearnerId: selectedLearner?.id ?? null,
    setSelectedLearnerId,
    showRealNames,
    setShowRealNames,
    apiKey,
    persistApiKey,
    setApiKey,
    isGenerating,
    pipelineProgress,
    statusMessage,
    setStatusMessage,
    errorMessage,
    setErrorMessage,
    addLearner,
    updateLearner,
    deleteLearner,
    upsertDiagnosticScore,
    addWeeklyMemo,
    deleteWeeklyMemo,
    updateOfficialReport,
    updateParentLetter,
    generateWithGemini,
    generateOfflineDraft,
    loadSampleData,
    resetWorkspace,
    exportBackupJson,
    importBackupJson,
  };
}
