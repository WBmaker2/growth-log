import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import {
  buildEasyReadHandoff,
  buildLocalDeterministicDraft,
  regenerateSingleParentLetter,
  REPORT_PRESET_META,
  runGrowthReportPipeline,
  type PipelineProgress,
} from '../services/gemini/growthReportPipeline';
import { translateParentLetterBilingual } from '../services/gemini/bilingualLetterService';
import { loadStoredApiKey, saveStoredApiKey } from '../services/gemini/geminiClient';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackupEnvelope,
} from '../services/privacy/encryptedBackup';
import {
  auditOutboundGeminiPayload,
  generateLearnerCode,
} from '../services/privacy/learnerAnonymizer';
import { mergeWorkspaces } from '../services/privacy/workspaceMerger';
import {
  buildNeisReferenceDrafts,
  computeEarlyWarningSignals,
} from '../services/stats/earlyWarningEngine';
import { calculateGroupGrowthStats } from '../services/stats/growthStatsEngine';
import {
  buildCarriedOverSemester,
  clearWorkspaceDb,
  createEmptySemesterRecord,
  DEFAULT_PRIVACY_SETTINGS,
  DEFAULT_PROGRAM_CONFIG,
  deleteSemesterWorkspace,
  getActiveSemesterId,
  listAutoSnapshots,
  listSemesterWorkspaces,
  loadPrivacySettings,
  saveAutoSnapshot,
  savePrivacySettings,
  saveSemesterWorkspace,
  setActiveSemesterId,
} from '../services/storage/growthDb';
import type {
  BilingualLanguageCode,
  DiagnosticDomain,
  DiagnosticPhase,
  DiagnosticScore,
  GrowthReportPackage,
  GrowthWorkspaceData,
  LearnerProfile,
  OfficialReportDraft,
  OutboundPayloadAuditReport,
  ParentLetterDraft,
  ParentLetterTone,
  PrivacySettings,
  ProgramConfig,
  ReportPresetType,
  SemesterWorkspaceRecord,
  WeeklyMemo,
  WorkspaceMergePreview,
  WorkspaceSnapshotRecord,
} from '../types/growthLog';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useGrowthTracker() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeSemesterId, setActiveSemesterIdState] = useState<string>('sem-default');
  const [semesters, setSemesters] = useState<SemesterWorkspaceRecord[]>([]);
  const [snapshots, setSnapshots] = useState<WorkspaceSnapshotRecord[]>([]);
  const [privacySettings, setPrivacySettingsState] = useState<PrivacySettings>(
    DEFAULT_PRIVACY_SETTINGS,
  );

  const [programConfig, setProgramConfig] = useState<ProgramConfig>(DEFAULT_PROGRAM_CONFIG);
  const [learners, setLearners] = useState<LearnerProfile[]>([]);
  const [scores, setScores] = useState<DiagnosticScore[]>([]);
  const [memos, setMemos] = useState<WeeklyMemo[]>([]);
  const [reportPackage, setReportPackage] = useState<GrowthReportPackage | null>(null);

  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null);
  const [showRealNames, setShowRealNames] = useState<boolean>(false);
  const [reportPreset, setReportPreset] = useState<ReportPresetType>('dodream_result');
  const [letterTone, setLetterTone] = useState<ParentLetterTone>('warm_elementary');

  const [apiKey, setApiKeyState] = useState<string>('');
  const [persistApiKey, setPersistApiKey] = useState<boolean>(false);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [regeneratingCode, setRegeneratingCode] = useState<string | null>(null);
  const [translatingCode, setTranslatingCode] = useState<string | null>(null);
  const [pipelineProgress, setPipelineProgress] = useState<PipelineProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hydrateFromSemesterRecord = useCallback((record: SemesterWorkspaceRecord) => {
    setActiveSemesterIdState(record.semesterId);
    setProgramConfig(record.programConfig ?? DEFAULT_PROGRAM_CONFIG);
    setLearners(record.learners ?? []);
    setScores(record.scores ?? []);
    setMemos(record.memos ?? []);
    setReportPackage(record.reportPackage ?? null);
    if (record.reportPackage?.presetType) {
      setReportPreset(record.reportPackage.presetType);
    }
    setSelectedLearnerId(record.learners?.[0]?.id ?? null);
  }, []);

  const refreshArchiveLists = useCallback(async () => {
    const [allSems, allSnaps] = await Promise.all([
      listSemesterWorkspaces(),
      listAutoSnapshots(),
    ]);
    setSemesters(allSems);
    setSnapshots(allSnaps);
  }, []);

  // 초기 IndexedDB v2 로드 (v1 데이터 자동 마이그레이션 포함)
  useEffect(() => {
    let cancelled = false;
    const storedKey = loadStoredApiKey();
    setApiKeyState(storedKey.apiKey);
    setPersistApiKey(storedKey.persistInLocal);

    Promise.all([
      listSemesterWorkspaces(),
      getActiveSemesterId(),
      listAutoSnapshots(),
      loadPrivacySettings(),
    ])
      .then(async ([allSems, savedActiveId, allSnaps, savedPrivacy]) => {
        if (cancelled) return;
        setPrivacySettingsState(savedPrivacy);
        setSnapshots(allSnaps);

        if (allSems.length === 0) {
          const initial = createEmptySemesterRecord();
          await saveSemesterWorkspace(initial);
          if (cancelled) return;
          setSemesters([initial]);
          hydrateFromSemesterRecord(initial);
        } else {
          setSemesters(allSems);
          const target =
            allSems.find((s) => s.semesterId === savedActiveId) ?? allSems[0];
          hydrateFromSemesterRecord(target);
        }
        setIsLoaded(true);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('IndexedDB v2 로드 실패:', err);
        setIsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [hydrateFromSemesterRecord]);

  // 현재 활성 학기 변경 사항 자동 영구 저장
  useEffect(() => {
    if (!isLoaded) return;
    const currentRecord: SemesterWorkspaceRecord = {
      semesterId: activeSemesterId,
      label: programConfig.semester || '2026학년도 1학기',
      updatedAt: new Date().toISOString(),
      programConfig,
      learners,
      scores,
      memos,
      reportPackage,
    };

    saveSemesterWorkspace(currentRecord)
      .then(() => listSemesterWorkspaces())
      .then((all) => setSemesters(all))
      .catch((err) => {
        console.error('IndexedDB 학기 저장 실패:', err);
      });
  }, [isLoaded, activeSemesterId, programConfig, learners, scores, memos, reportPackage]);

  const groupStats = useMemo(
    () => calculateGroupGrowthStats(learners, scores, memos),
    [learners, scores, memos],
  );

  const easyReadHandoff = useMemo(
    () => buildEasyReadHandoff(learners, memos, groupStats),
    [learners, memos, groupStats],
  );

  const warningSignals = useMemo(
    () => computeEarlyWarningSignals({ learners, memos, stats: groupStats }),
    [learners, memos, groupStats],
  );

  const neisReferenceDrafts = useMemo(
    () => buildNeisReferenceDrafts(learners, memos, groupStats),
    [learners, memos, groupStats],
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

  const updatePrivacySettings = useCallback((next: PrivacySettings) => {
    setPrivacySettingsState(next);
    void savePrivacySettings(next);
  }, []);

  const getCurrentSemesterRecord = useCallback((): SemesterWorkspaceRecord => {
    return {
      semesterId: activeSemesterId,
      label: programConfig.semester || '2026학년도 1학기',
      updatedAt: new Date().toISOString(),
      programConfig,
      learners,
      scores,
      memos,
      reportPackage,
    };
  }, [activeSemesterId, learners, memos, programConfig, reportPackage, scores]);

  const buildOutboundAuditReport = useCallback((): OutboundPayloadAuditReport => {
    return auditOutboundGeminiPayload({
      programConfig,
      verifiedStats: groupStats,
      learners,
      scores,
      memos,
      customBlockedTerms: privacySettings.customBlockedTerms,
    });
  }, [groupStats, learners, memos, privacySettings.customBlockedTerms, programConfig, scores]);

  // --- 다학기 아카이브 · 차기 학기 이관 · 자동 스냅샷 복구 ---

  const switchSemester = useCallback(
    async (semesterId: string) => {
      const target = semesters.find((s) => s.semesterId === semesterId);
      if (!target) return;
      await setActiveSemesterId(semesterId);
      hydrateFromSemesterRecord(target);
      notify(`'${target.label}' 학기 아카이브로 전환했습니다.`);
    },
    [hydrateFromSemesterRecord, notify, semesters],
  );

  const createNewSemester = useCallback(
    async (label: string) => {
      const created = createEmptySemesterRecord(
        label,
        programConfig.schoolName,
        programConfig.instructorName,
      );
      await saveSemesterWorkspace(created);
      await refreshArchiveLists();
      hydrateFromSemesterRecord(created);
      notify(`새 학기 아카이브 '${created.label}'를 생성했습니다.`);
    },
    [hydrateFromSemesterRecord, notify, programConfig.instructorName, programConfig.schoolName, refreshArchiveLists],
  );

  const deleteSemester = useCallback(
    async (semesterId: string) => {
      if (semesterId === activeSemesterId) return;
      await deleteSemesterWorkspace(semesterId);
      await refreshArchiveLists();
      notify('선택한 학기 아카이브를 삭제했습니다.');
    },
    [activeSemesterId, notify, refreshArchiveLists],
  );

  const carryOverToNextSemester = useCallback(
    async (targetSemesterLabel: string, selectedIds: string[]) => {
      const current = getCurrentSemesterRecord();
      await saveAutoSnapshot(current, `'${targetSemesterLabel}' 이관 직전 자동 백업`);
      const nextSemester = buildCarriedOverSemester({
        source: current,
        sourceStats: groupStats,
        targetSemesterLabel,
        selectedLearnerIds: selectedIds,
      });
      await saveSemesterWorkspace(nextSemester);
      await refreshArchiveLists();
      hydrateFromSemesterRecord(nextSemester);
      notify(
        `${nextSemester.learners.length}명의 학습자를 '${nextSemester.label}'로 이관했습니다. (이전 학기 기록은 아카이브에 보관됨)`,
      );
    },
    [getCurrentSemesterRecord, groupStats, hydrateFromSemesterRecord, notify, refreshArchiveLists],
  );

  const restoreSnapshot = useCallback(
    async (snapshotId: string) => {
      const snap = snapshots.find((s) => s.snapshotId === snapshotId);
      if (!snap) return;
      await saveSemesterWorkspace(snap.data);
      await refreshArchiveLists();
      hydrateFromSemesterRecord(snap.data);
      notify(`스냅샷(${snap.semesterLabel} · ${snap.reason}) 시점으로 복구했습니다.`);
    },
    [hydrateFromSemesterRecord, notify, refreshArchiveLists, snapshots],
  );

  // --- 학습자 / 점수 / 주간 메모 CRUD ---

  const addLearner = useCallback(
    (input: {
      realName: string;
      gradeClass: string;
      primaryDomain: DiagnosticDomain;
      supportDomains?: DiagnosticDomain[];
      targetGoal: string;
      cutoffScore: number;
    }) => {
      const nextCode = generateLearnerCode(learners.length);
      const supportDomains = Array.from(
        new Set([input.primaryDomain, ...(input.supportDomains ?? [])]),
      );
      const created: LearnerProfile = {
        id: createId('learner'),
        code: nextCode,
        realName: input.realName.trim(),
        gradeClass: input.gradeClass.trim(),
        primaryDomain: input.primaryDomain,
        supportDomains,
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
      notify(`${input.domain} ${input.phase} 진단 점수(${clampedScore}점)가 저장되었습니다.`);
    },
    [notify],
  );

  const batchUpsertScores = useCallback(
    (
      entries: Array<{
        learnerId: string;
        phase: DiagnosticPhase;
        domain: DiagnosticDomain;
        score: number;
        cutoffScore: number;
        assessedDate: string;
      }>,
    ) => {
      setScores((prev) => {
        const next = [...prev];
        for (const entry of entries) {
          const clampedScore = Math.max(0, Math.min(100, entry.score));
          const idx = next.findIndex(
            (s) =>
              s.learnerId === entry.learnerId &&
              s.phase === entry.phase &&
              s.domain === entry.domain,
          );
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              score: clampedScore,
              cutoffScore: entry.cutoffScore,
              assessedDate: entry.assessedDate,
            };
          } else {
            next.push({
              id: createId('score'),
              ...entry,
              score: clampedScore,
            });
          }
        }
        return next;
      });
      notify(`진단 점수 ${entries.length}건이 일괄 저장되었습니다.`);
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

  const batchAddMemos = useCallback(
    (items: Array<Omit<WeeklyMemo, 'id' | 'createdAt'>>) => {
      const now = new Date().toISOString();
      const created = items.map((item) => ({
        ...item,
        id: createId('memo'),
        createdAt: now,
      }));
      setMemos((prev) => [...prev, ...created]);
      notify(`소집단 일괄 지도 기록 ${created.length}건이 저장되었습니다.`);
    },
    [notify],
  );

  const updateWeeklyMemo = useCallback(
    (
      memoId: string,
      patch: Partial<
        Pick<
          WeeklyMemo,
          | 'attendance'
          | 'durationMinutes'
          | 'learningContent'
          | 'achievementPoint'
          | 'bottleneck'
          | 'emotionAttitude'
        >
      >,
    ) => {
      setMemos((prev) => prev.map((m) => (m.id === memoId ? { ...m, ...patch } : m)));
      notify('주간 지도 메모가 수정되었습니다.');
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

  const generateWithGemini = useCallback(
    async (overridePreset?: ReportPresetType) => {
      const activePreset = overridePreset ?? reportPreset;
      if (overridePreset) setReportPreset(overridePreset);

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
          customBlockedTerms: privacySettings.customBlockedTerms,
          presetType: activePreset,
          letterTone,
          onProgress: setPipelineProgress,
        });
        setReportPackage(pkg);
        notify(
          `Gemini 3.5 Flash-Lite로 '${REPORT_PRESET_META[activePreset].label}'와 학부모 성장 편지가 생성되었습니다.`,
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
    },
    [
      apiKey,
      learners,
      letterTone,
      memos,
      notify,
      privacySettings.customBlockedTerms,
      programConfig,
      reportPreset,
      scores,
    ],
  );

  const generateOfflineDraft = useCallback(
    (overridePreset?: ReportPresetType) => {
      const activePreset = overridePreset ?? reportPreset;
      if (overridePreset) setReportPreset(overridePreset);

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
          presetType: activePreset,
          letterTone,
        });
        setReportPackage(pkg);
        notify(
          `'${REPORT_PRESET_META[activePreset].label}' 및 학부모 성장 편지 초안을 즉시 완성했습니다.`,
        );
        return pkg;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : '초안 생성에 실패했습니다.');
        return null;
      }
    },
    [learners, letterTone, memos, notify, programConfig, reportPreset, scores],
  );

  const regenerateLetterForLearner = useCallback(
    async (learnerCode: string, tone: ParentLetterTone, extraRequest?: string) => {
      const learner = learners.find((l) => l.code === learnerCode);
      if (!learner) return;

      setRegeneratingCode(learnerCode);
      setErrorMessage(null);
      try {
        const updated = await regenerateSingleParentLetter({
          apiKey,
          programConfig,
          learner,
          allLearners: learners,
          scores,
          memos,
          customBlockedTerms: privacySettings.customBlockedTerms,
          tone,
          extraRequest,
        });
        setLetterTone(tone);
        updateParentLetter(learnerCode, updated);
        notify(
          `${learnerCode}의 학부모 성장 편지가 선택한 어조로 재생성되었습니다.${apiKey.trim() ? ' (Gemini AI)' : ' (오프라인 초안)'}`,
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : '개별 편지 재생성에 실패했습니다.',
        );
      } finally {
        setRegeneratingCode(null);
      }
    },
    [
      apiKey,
      learners,
      memos,
      notify,
      privacySettings.customBlockedTerms,
      programConfig,
      scores,
      updateParentLetter,
    ],
  );

  const translateLetterBilingual = useCallback(
    async (learnerCode: string, languageCode: BilingualLanguageCode | 'NONE') => {
      const target = reportPackage?.parentLetters.find((l) => l.learnerCode === learnerCode);
      if (!target) return;
      if (languageCode === 'NONE') {
        updateParentLetter(learnerCode, { ...target, bilingualTranslation: undefined });
        notify(`${learnerCode} 편지의 이중언어 번역을 해제했습니다.`);
        return;
      }

      setTranslatingCode(learnerCode);
      setErrorMessage(null);
      try {
        const translation = await translateParentLetterBilingual({
          apiKey,
          letter: target,
          languageCode,
        });
        updateParentLetter(learnerCode, { ...target, bilingualTranslation: translation });
        notify(
          `${learnerCode} 편지에 ${translation.languageLabel} 이중언어 번역이 추가되었습니다.`,
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : '이중언어 번역 생성에 실패했습니다.',
        );
      } finally {
        setTranslatingCode(null);
      }
    },
    [apiKey, notify, reportPackage?.parentLetters, updateParentLetter],
  );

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
    if (learners.length > 0 || memos.length > 0) {
      await saveAutoSnapshot(getCurrentSemesterRecord(), '초기화 직전 자동 스냅샷');
    }
    await clearWorkspaceDb();
    const fresh = createEmptySemesterRecord();
    await saveSemesterWorkspace(fresh);
    await refreshArchiveLists();
    hydrateFromSemesterRecord(fresh);
    notify('현재 학기를 초기화했습니다. (직전 상태는 학기 아카이브 → 자동 스냅샷에서 복구 가능)');
  }, [getCurrentSemesterRecord, hydrateFromSemesterRecord, learners.length, memos.length, notify, refreshArchiveLists]);

  const buildCurrentWorkspaceSnapshot = useCallback((): GrowthWorkspaceData => {
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      semesterId: activeSemesterId,
      programConfig,
      learners,
      scores,
      memos,
      reportPackage,
      privacySettings,
    };
  }, [activeSemesterId, learners, memos, privacySettings, programConfig, reportPackage, scores]);

  const exportBackupJson = useCallback(
    async (
      password: string,
      useEncryption: boolean,
    ): Promise<{ fileName: string; content: string }> => {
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

  const parseBackupJson = useCallback(
    async (rawJsonText: string, password?: string): Promise<GrowthWorkspaceData> => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJsonText);
      } catch {
        throw new Error('올바른 JSON 백업 파일이 아닙니다.');
      }

      if (isEncryptedBackupEnvelope(parsed)) {
        return decryptBackupPayload(parsed, password ?? '');
      }
      const candidate = parsed as GrowthWorkspaceData;
      if (
        !candidate ||
        (candidate.version !== 1 && candidate.version !== 2) ||
        !Array.isArray(candidate.learners)
      ) {
        throw new Error('지원하지 않는 백업 파일 구조입니다.');
      }
      return candidate;
    },
    [],
  );

  const previewMergeBackupJson = useCallback(
    async (rawJsonText: string, password?: string): Promise<WorkspaceMergePreview> => {
      const incoming = await parseBackupJson(rawJsonText, password);
      const { preview } = mergeWorkspaces(getCurrentSemesterRecord(), incoming);
      return preview;
    },
    [getCurrentSemesterRecord, parseBackupJson],
  );

  const importBackupJson = useCallback(
    async (
      rawJsonText: string,
      password?: string,
      mode: 'replace' | 'merge' = 'replace',
    ) => {
      const restored = await parseBackupJson(rawJsonText, password);

      if (learners.length > 0 || memos.length > 0) {
        await saveAutoSnapshot(
          getCurrentSemesterRecord(),
          mode === 'merge' ? '팀 스마트 병합 직전 자동 스냅샷' : '백업 복원 직전 자동 스냅샷',
        );
      }

      if (mode === 'merge') {
        const { merged, preview } = mergeWorkspaces(getCurrentSemesterRecord(), restored);
        await saveSemesterWorkspace(merged);
        hydrateFromSemesterRecord(merged);
        await refreshArchiveLists();
        notify(
          `스마트 병합 완료: 신규 학습자 +${preview.newLearnerCount}명, 신규 메모 +${preview.newMemoCount}건(중복 ${preview.duplicateMemoSkippedCount}건 제외).`,
        );
        return;
      }

      setProgramConfig(restored.programConfig ?? DEFAULT_PROGRAM_CONFIG);
      setLearners(restored.learners ?? []);
      setScores(restored.scores ?? []);
      setMemos(restored.memos ?? []);
      setReportPackage(restored.reportPackage ?? null);
      if (restored.privacySettings) {
        updatePrivacySettings(restored.privacySettings);
      }
      setSelectedLearnerId(restored.learners?.[0]?.id ?? null);
      await refreshArchiveLists();
      notify(
        `백업 파일에서 학습자 ${restored.learners.length}명과 지도 기록 ${restored.memos.length}건을 복원했습니다.`,
      );
    },
    [
      getCurrentSemesterRecord,
      hydrateFromSemesterRecord,
      learners.length,
      memos.length,
      notify,
      parseBackupJson,
      refreshArchiveLists,
      updatePrivacySettings,
    ],
  );

  return {
    isLoaded,
    activeSemesterId,
    semesters,
    snapshots,
    privacySettings,
    updatePrivacySettings,
    buildOutboundAuditReport,
    switchSemester,
    createNewSemester,
    deleteSemester,
    carryOverToNextSemester,
    restoreSnapshot,
    programConfig,
    setProgramConfig,
    learners,
    scores,
    memos,
    reportPackage,
    groupStats,
    easyReadHandoff,
    warningSignals,
    neisReferenceDrafts,
    selectedLearner,
    selectedLearnerId: selectedLearner?.id ?? null,
    setSelectedLearnerId,
    showRealNames,
    setShowRealNames,
    reportPreset,
    setReportPreset,
    letterTone,
    setLetterTone,
    apiKey,
    persistApiKey,
    setApiKey,
    isGenerating,
    regeneratingCode,
    translatingCode,
    pipelineProgress,
    statusMessage,
    setStatusMessage,
    errorMessage,
    setErrorMessage,
    addLearner,
    updateLearner,
    deleteLearner,
    upsertDiagnosticScore,
    batchUpsertScores,
    addWeeklyMemo,
    batchAddMemos,
    updateWeeklyMemo,
    deleteWeeklyMemo,
    updateOfficialReport,
    updateParentLetter,
    generateWithGemini,
    generateOfflineDraft,
    regenerateLetterForLearner,
    translateLetterBilingual,
    loadSampleData,
    resetWorkspace,
    exportBackupJson,
    previewMergeBackupJson,
    importBackupJson,
  };
}
