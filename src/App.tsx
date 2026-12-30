import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  FileText,
  KeyRound,
  Lock,
  Mail,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sprout,
  Users,
} from 'lucide-react';
import { BatchSessionModal } from './components/BatchSessionModal';
import { LearnerSidebar } from './components/LearnerSidebar';
import { AddLearnerDialog, BackupDialog, SettingsDialog } from './components/Modals';
import { PrivacyAuditDialog } from './components/PrivacyAuditDialog';
import { SemesterArchiveDialog } from './components/SemesterArchiveDialog';
import { GrowthChartTab } from './components/tabs/GrowthChartTab';
import { OfficialReportTab } from './components/tabs/OfficialReportTab';
import { ParentLetterTab } from './components/tabs/ParentLetterTab';
import { WeeklyMemoInputCard } from './components/WeeklyMemoInputCard';
import { useGrowthTracker } from './hooks/useGrowthTracker';
import { generateLearnerCode } from './services/privacy/learnerAnonymizer';
import type { LearnerProfile, ReportPresetType } from './types/growthLog';

type ActiveTab = 'chart' | 'report' | 'letter';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TABS: Array<{ id: ActiveTab; label: string; icon: typeof BarChart3 }> = [
  { id: 'chart', label: '성장 차트 & 주간 기록', icon: BarChart3 },
  { id: 'report', label: '두드림 결과보고서 (.hwpx)', icon: FileText },
  { id: 'letter', label: '학부모 성장 편지 (.hwpx/ZIP)', icon: Mail },
];

export default function App() {
  const tracker = useGrowthTracker();
  const [activeTab, setActiveTab] = useState<ActiveTab>('chart');
  const [learnerDialogOpen, setLearnerDialogOpen] = useState(false);
  const [editingLearner, setEditingLearner] = useState<LearnerProfile | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [mobileRosterOpen, setMobileRosterOpen] = useState(false);

  // Zero-PII API 전송 감사 모달 상태
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [pendingGeminiPreset, setPendingGeminiPreset] = useState<ReportPresetType | undefined>(
    undefined,
  );
  const [auditActionLabel, setAuditActionLabel] = useState('2단계 성장 리포트 생성');

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // 교실 빠른 키보드 단축키 (Alt+B: 일괄 입력, Alt+N: 메모 입력 포커스)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key.toLowerCase() === 'b' && tracker.learners.length > 0) {
        e.preventDefault();
        setBatchModalOpen(true);
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActiveTab('chart');
        window.setTimeout(() => {
          document.getElementById('memo-content')?.focus();
        }, 50);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tracker.learners.length]);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const selectedLearnerMemos = useMemo(() => {
    if (!tracker.selectedLearner) return [];
    return tracker.memos.filter((m) => m.learnerId === tracker.selectedLearner?.id);
  }, [tracker.memos, tracker.selectedLearner]);

  const selectedLearnerScores = useMemo(() => {
    if (!tracker.selectedLearner) return [];
    return tracker.scores.filter((s) => s.learnerId === tracker.selectedLearner?.id);
  }, [tracker.scores, tracker.selectedLearner]);

  const latestBottleneck = useMemo(() => {
    const sorted = [...selectedLearnerMemos]
      .filter((m) => m.attendance !== '결석' && m.bottleneck.trim().length > 1)
      .sort((a, b) => b.weekNumber - a.weekNumber || b.sessionDate.localeCompare(a.sessionDate));
    return sorted[0]?.bottleneck ?? null;
  }, [selectedLearnerMemos]);

  const nextWeekNumber = useMemo(() => {
    if (selectedLearnerMemos.length === 0) return 1;
    return Math.max(...selectedLearnerMemos.map((m) => m.weekNumber)) + 1;
  }, [selectedLearnerMemos]);

  const globalNextWeek = useMemo(() => {
    if (tracker.memos.length === 0) return 1;
    return Math.max(...tracker.memos.map((m) => m.weekNumber)) + 1;
  }, [tracker.memos]);

  const liveAuditReport = useMemo(() => {
    if (!auditModalOpen) return null;
    return tracker.buildOutboundAuditReport();
  }, [auditModalOpen, tracker]);

  const executeGeminiGeneration = async (preset?: ReportPresetType) => {
    const result = await tracker.generateWithGemini(preset);
    if (result) {
      setActiveTab('report');
    }
  };

  const requestGeminiGeneration = (preset?: ReportPresetType) => {
    if (tracker.learners.length === 0) {
      tracker.setErrorMessage('먼저 학습자와 주간 지도 기록을 1명 이상 등록해 주세요.');
      return;
    }
    if (tracker.privacySettings.requireAuditBeforeApiSend) {
      setPendingGeminiPreset(preset);
      setAuditActionLabel('Gemini 3.5 Flash-Lite 2단계 리포트 생성');
      setAuditModalOpen(true);
      return;
    }
    void executeGeminiGeneration(preset);
  };

  const handleConfirmAuditAndSend = () => {
    setAuditModalOpen(false);
    void executeGeminiGeneration(pendingGeminiPreset);
  };

  const handleGenerateOffline = (preset?: ReportPresetType) => {
    const result = tracker.generateOfflineDraft(preset);
    if (result) {
      setActiveTab('report');
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = TABS.findIndex((t) => t.id === activeTab);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(TABS[(currentIdx + 1) % TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(TABS[(currentIdx - 1 + TABS.length) % TABS.length].id);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#17211D]">
      {/* 상단 글로벌 헤더 */}
      <header className="no-print sticky top-0 z-30 border-b border-[#DCE5E0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-xs">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-[#17211D]">GrowthLog</h1>
                <button
                  type="button"
                  onClick={() => setSemesterModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#C6D4CD] bg-[#F4F8F6] px-2.5 py-0.5 text-[11px] font-bold text-[#0F5132] hover:bg-emerald-100"
                >
                  <CalendarRange className="h-3 w-3" />
                  {tracker.programConfig.semester} ({tracker.semesters.length}학기 보관)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuditActionLabel('전송 전 익명 페이로드 사전 점검');
                    setAuditModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Strict Zero-PII 감사
                </button>
              </div>
              <p className="text-xs text-[#4A5A53]">
                {tracker.programConfig.schoolName} · {tracker.programConfig.programName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={() => void handleInstallPwa()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100"
              >
                <Download className="h-3.5 w-3.5" />
                오프라인 앱 설치
              </button>
            )}
            {tracker.learners.length > 0 && (
              <button
                type="button"
                title="단축키: Alt+B"
                onClick={() => setBatchModalOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#0F766E] bg-[#F3FAF7] px-3 py-1.5 text-xs font-bold text-[#0F5132] hover:bg-emerald-100"
              >
                <Users className="h-3.5 w-3.5" />
                일괄 출석·점수
              </button>
            )}
            <button
              type="button"
              onClick={tracker.loadSampleData}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-[#F3F8F5]"
            >
              <Database className="h-3.5 w-3.5 text-[#0F766E]" />
              5명×12주 샘플
            </button>
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-[#F3F8F5]"
            >
              <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
              백업·병합
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                tracker.apiKey
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {tracker.apiKey ? 'API 키 연결됨' : 'API 설정'}
            </button>
            <button
              type="button"
              disabled={tracker.isGenerating || tracker.learners.length === 0}
              onClick={() => requestGeminiGeneration()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#0D625B] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" />
              {tracker.isGenerating ? 'AI 분석 중...' : '성장 리포트 & 두드림 보고서 생성'}
            </button>
          </div>
        </div>
      </header>

      {/* 상태/진행/오류 라이브 알림 바 */}
      <div className="no-print mx-auto max-w-[1400px] px-4 pt-3 sm:px-6">
        {tracker.pipelineProgress && (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-950"
          >
            <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
            <span>{tracker.pipelineProgress.message}</span>
          </div>
        )}

        {tracker.errorMessage && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <span>{tracker.errorMessage}</span>
            <button
              type="button"
              onClick={() => tracker.setErrorMessage(null)}
              className="text-xs font-bold underline"
            >
              닫기
            </button>
          </div>
        )}

        {tracker.statusMessage && !tracker.errorMessage && !tracker.pipelineProgress && (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs font-medium text-emerald-950"
          >
            <span>{tracker.statusMessage}</span>
            <button
              type="button"
              onClick={() => tracker.setStatusMessage(null)}
              className="text-xs font-bold text-emerald-800 hover:underline"
            >
              확인
            </button>
          </div>
        )}

        {/* 모바일/태블릿 교실용 학습자 명단 접기/펼치기 바 */}
        {tracker.learners.length > 0 && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-[#DCE5E0] bg-white px-3.5 py-2 lg:hidden">
            <span className="text-xs font-bold text-[#17211D]">
              선택 학습자:{' '}
              {tracker.selectedLearner
                ? tracker.showRealNames
                  ? `${tracker.selectedLearner.realName} (${tracker.selectedLearner.code})`
                  : tracker.selectedLearner.code
                : '-'}
            </span>
            <button
              type="button"
              aria-expanded={mobileRosterOpen}
              onClick={() => setMobileRosterOpen((prev) => !prev)}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#EFF4F1] px-2.5 text-xs font-bold text-[#0F5132]"
            >
              {mobileRosterOpen ? (
                <>
                  명단 접기 <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  명단 펼치기 ({tracker.learners.length}) <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* 메인 2-Column 워크스페이스 */}
      <main className="mx-auto grid max-w-[1400px] grid-cols-1 gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* 좌측 익명 학습자 사이드바 */}
        <div className={`space-y-3 ${mobileRosterOpen ? 'block' : 'hidden lg:block'}`}>
          <LearnerSidebar
            learners={tracker.learners}
            learnerStats={tracker.groupStats.learnerStats}
            warningSignals={tracker.warningSignals}
            selectedLearnerId={tracker.selectedLearnerId}
            showRealNames={tracker.showRealNames}
            onToggleRealNames={() => tracker.setShowRealNames((prev) => !prev)}
            onSelectLearner={(id) => {
              tracker.setSelectedLearnerId(id);
              setMobileRosterOpen(false);
            }}
            onOpenAddLearner={() => {
              setEditingLearner(null);
              setLearnerDialogOpen(true);
            }}
            onEditLearner={(learner) => {
              setEditingLearner(learner);
              setLearnerDialogOpen(true);
            }}
            onDeleteLearner={tracker.deleteLearner}
          />

          {tracker.learners.length > 0 && (
            <div className="no-print space-y-2 rounded-2xl border border-[#DCE5E0] bg-white p-3.5 text-xs text-[#4A5A53]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#17211D]">빠른 작업 & 학기 관리</span>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        '로컬에 저장된 현재 학기 기록을 초기화할까요? (직전 상태는 자동 스냅샷에 보관됩니다)',
                      )
                    ) {
                      void tracker.resetWorkspace();
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  초기화
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleGenerateOffline()}
                className="min-h-9 w-full rounded-lg border border-[#C6D4CD] bg-[#F7FAF8] px-3 py-1.5 text-xs font-semibold text-[#0F5132] hover:bg-emerald-50"
              >
                API 없이 오프라인 초안 즉시 완성
              </button>
              <button
                type="button"
                onClick={() => setSemesterModalOpen(true)}
                className="min-h-9 w-full rounded-lg border border-[#DCE5E0] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50"
              >
                학기 전환 · 차기 학기 이관
              </button>
              <p className="pt-1 text-[10px] text-[#6B7C74]">
                단축키: <code>Alt+B</code> 일괄 출석·점수 · <code>Alt+N</code> 새 메모 포커스
              </p>
            </div>
          )}
        </div>

        {/* 우측 메인 콘텐츠 */}
        <div className="min-w-0 space-y-5">
          {!tracker.isLoaded ? (
            <div className="rounded-2xl border border-[#DCE5E0] bg-white p-12 text-center text-sm text-[#4A5A53]">
              로컬 IndexedDB에서 다학기 누적 기록을 불러오는 중...
            </div>
          ) : tracker.learners.length === 0 ? (
            <section className="rounded-2xl border border-[#DCE5E0] bg-white px-6 py-14 text-center shadow-xs">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#0F766E]">
                <Sprout className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-[#17211D]">
                매주 1분 지도 메모가 학기말 두드림 보고서와 따뜻한 성장 편지로 완성됩니다
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#4A5A53]">
                학생 실명은 이 브라우저에만 안전하게 보관하고, 모든 AI 분석은{' '}
                <strong>학습자 A~H 익명 코드</strong>로만 수행합니다. 지금 학습자를 등록하거나 5명×12주 샘플 데이터로 전체 흐름을 체험해 보세요.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={tracker.loadSampleData}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#0D625B]"
                >
                  <Database className="h-4 w-4" />
                  5명 × 12주 샘플 데이터 불러오기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingLearner(null);
                    setLearnerDialogOpen(true);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0F766E] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F766E] hover:bg-emerald-50"
                >
                  첫 학습자 직접 등록하기
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* 1분 주간 메모 입력 카드 (성장 차트 탭에서 표시) */}
              {activeTab === 'chart' && tracker.selectedLearner && (
                <WeeklyMemoInputCard
                  learner={tracker.selectedLearner}
                  allLearners={tracker.learners}
                  learnerScores={selectedLearnerScores}
                  customBlockedTerms={tracker.privacySettings.customBlockedTerms}
                  latestBottleneck={latestBottleneck}
                  nextWeekNumber={nextWeekNumber}
                  showRealNames={tracker.showRealNames}
                  onAddMemo={tracker.addWeeklyMemo}
                  onSaveScore={tracker.upsertDiagnosticScore}
                />
              )}

              {/* 3-Tab 네비게이션 */}
              <div className="no-print border-b border-[#DCE5E0]">
                <div
                  role="tablist"
                  aria-label="GrowthLog 분석 및 리포트 탭"
                  onKeyDown={handleTabKeyDown}
                  className="flex gap-1 overflow-x-auto"
                >
                  {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isSelected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        tabIndex={isSelected ? 0 : -1}
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex min-h-12 shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-bold transition-colors ${
                          isSelected
                            ? 'text-[#0F766E]'
                            : 'text-[#5A6C64] hover:text-[#17211D]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 탭 패널 */}
              <div role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="min-w-0">
                {activeTab === 'chart' && (
                  <GrowthChartTab
                    groupStats={tracker.groupStats}
                    learners={tracker.learners}
                    warningSignals={tracker.warningSignals}
                    customBlockedTerms={tracker.privacySettings.customBlockedTerms}
                    selectedLearner={tracker.selectedLearner}
                    selectedLearnerMemos={selectedLearnerMemos}
                    showRealNames={tracker.showRealNames}
                    onUpdateMemo={tracker.updateWeeklyMemo}
                    onDeleteMemo={tracker.deleteWeeklyMemo}
                  />
                )}

                {activeTab === 'report' && (
                  <OfficialReportTab
                    reportPackage={tracker.reportPackage}
                    programConfig={tracker.programConfig}
                    learners={tracker.learners}
                    memos={tracker.memos}
                    easyReadHandoff={tracker.easyReadHandoff}
                    neisReferenceDrafts={tracker.neisReferenceDrafts}
                    showRealNames={tracker.showRealNames}
                    reportPreset={tracker.reportPreset}
                    isGenerating={tracker.isGenerating}
                    onSelectPreset={tracker.setReportPreset}
                    onUpdateReport={tracker.updateOfficialReport}
                    onGenerateWithGemini={(preset) => requestGeminiGeneration(preset)}
                    onGenerateOfflineDraft={handleGenerateOffline}
                  />
                )}

                {activeTab === 'letter' && (
                  <ParentLetterTab
                    reportPackage={tracker.reportPackage}
                    programConfig={tracker.programConfig}
                    learners={tracker.learners}
                    showRealNames={tracker.showRealNames}
                    isGenerating={tracker.isGenerating}
                    regeneratingCode={tracker.regeneratingCode}
                    translatingCode={tracker.translatingCode}
                    onUpdateLetter={tracker.updateParentLetter}
                    onRegenerateSingleLetter={(code, tone, req) =>
                      void tracker.regenerateLetterForLearner(code, tone, req)
                    }
                    onTranslateBilingual={(code, lang) =>
                      void tracker.translateLetterBilingual(code, lang)
                    }
                    onGenerateWithGemini={() => requestGeminiGeneration()}
                    onGenerateOfflineDraft={() => handleGenerateOffline()}
                  />
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {/* 네이티브 <dialog> 모달 6종 */}
      <AddLearnerDialog
        open={learnerDialogOpen}
        nextCode={generateLearnerCode(tracker.learners.length)}
        editingLearner={editingLearner}
        onClose={() => {
          setLearnerDialogOpen(false);
          setEditingLearner(null);
        }}
        onSubmit={(data) => {
          if (editingLearner) {
            tracker.updateLearner(editingLearner.id, data);
          } else {
            tracker.addLearner(data);
          }
        }}
      />

      <BatchSessionModal
        open={batchModalOpen}
        learners={tracker.learners}
        scores={tracker.scores}
        defaultWeekNumber={globalNextWeek}
        showRealNames={tracker.showRealNames}
        onClose={() => setBatchModalOpen(false)}
        onBatchAddMemos={tracker.batchAddMemos}
        onBatchUpsertScores={tracker.batchUpsertScores}
      />

      <SemesterArchiveDialog
        open={semesterModalOpen}
        activeSemesterId={tracker.activeSemesterId}
        semesters={tracker.semesters}
        snapshots={tracker.snapshots}
        currentLearners={tracker.learners}
        currentStats={tracker.groupStats}
        showRealNames={tracker.showRealNames}
        onClose={() => setSemesterModalOpen(false)}
        onSwitchSemester={(id) => void tracker.switchSemester(id)}
        onCreateNewSemester={(label) => void tracker.createNewSemester(label)}
        onDeleteSemester={(id) => void tracker.deleteSemester(id)}
        onCarryOverToNextSemester={(label, ids) =>
          void tracker.carryOverToNextSemester(label, ids)
        }
        onRestoreSnapshot={(snapId) => void tracker.restoreSnapshot(snapId)}
      />

      <PrivacyAuditDialog
        open={auditModalOpen}
        actionLabel={auditActionLabel}
        auditReport={liveAuditReport}
        privacySettings={tracker.privacySettings}
        onUpdatePrivacySettings={tracker.updatePrivacySettings}
        onCancel={() => setAuditModalOpen(false)}
        onConfirmSend={handleConfirmAuditAndSend}
      />

      <SettingsDialog
        open={settingsOpen}
        apiKey={tracker.apiKey}
        persistApiKey={tracker.persistApiKey}
        programConfig={tracker.programConfig}
        onClose={() => setSettingsOpen(false)}
        onSaveApiKey={tracker.setApiKey}
        onSaveProgramConfig={tracker.setProgramConfig}
      />

      <BackupDialog
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        onExport={tracker.exportBackupJson}
        onPreviewMerge={tracker.previewMergeBackupJson}
        onImport={tracker.importBackupJson}
      />
    </div>
  );
}
