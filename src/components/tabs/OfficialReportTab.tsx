import { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  buildAttendanceLogbookHwpx,
  buildGrowthStatsCsv,
  buildOfficialReportHwpx,
  triggerBinaryDownload,
  triggerTextDownload,
} from '../../services/export/growthHwpxBuilder';
import { HWPX_MIMETYPE } from '../../services/export/templates/containerXml';
import { sanitizeFileName } from '../../services/export/templates/xmlUtils';
import { REPORT_PRESET_META } from '../../services/gemini/growthReportPipeline';
import type {
  EasyReadHandoffItem,
  GrowthReportPackage,
  HwpxLogbookExportOptions,
  HwpxReportExportOptions,
  LearnerProfile,
  NeisReferenceDraft,
  OfficialReportDraft,
  ProgramConfig,
  ReportPresetType,
  WeeklyMemo,
} from '../../types/growthLog';

const PRESET_LIST: ReportPresetType[] = [
  'dodream_result',
  'tutor_activity',
  'multidisciplinary_minutes',
];

interface OfficialReportTabProps {
  reportPackage: GrowthReportPackage | null;
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  memos: WeeklyMemo[];
  easyReadHandoff: EasyReadHandoffItem[];
  neisReferenceDrafts: NeisReferenceDraft[];
  showRealNames: boolean;
  reportPreset: ReportPresetType;
  isGenerating: boolean;
  onSelectPreset: (preset: ReportPresetType) => void;
  onUpdateReport: (next: OfficialReportDraft) => void;
  onGenerateWithGemini: (preset?: ReportPresetType) => void;
  onGenerateOfflineDraft: (preset?: ReportPresetType) => void;
}

export function OfficialReportTab({
  reportPackage,
  programConfig,
  learners,
  memos,
  easyReadHandoff,
  neisReferenceDrafts,
  showRealNames,
  reportPreset,
  isGenerating,
  onSelectPreset,
  onUpdateReport,
  onGenerateWithGemini,
  onGenerateOfflineDraft,
}: OfficialReportTabProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingLogbook, setDownloadingLogbook] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [hwpxOpts, setHwpxOpts] = useState<HwpxReportExportOptions>({
    includeChart: true,
    includeApprovalBox: true,
    includePageNumbers: true,
  });

  const [logbookOpts, setLogbookOpts] = useState<HwpxLogbookExportOptions>({
    monthFilter: 'ALL',
    includeRealNames: false,
    includeSignatureBox: true,
  });

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const m of memos) {
      if (m.sessionDate && m.sessionDate.length >= 7) {
        months.add(m.sessionDate.slice(0, 7));
      }
    }
    return Array.from(months).sort();
  }, [memos]);

  const learnerByCode = useMemo(
    () => new Map(learners.map((l) => [l.code, l])),
    [learners],
  );

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // clipboard fallback ignored
    }
  };

  const handleDownloadLogbook = async () => {
    setDownloadingLogbook(true);
    try {
      const bytes = await buildAttendanceLogbookHwpx({
        programConfig,
        learners,
        memos,
        options: logbookOpts,
      });
      const periodTag = logbookOpts.monthFilter === 'ALL' ? '전체학기' : logbookOpts.monthFilter;
      const fileName = `${sanitizeFileName(programConfig.programName)}_출석부_지도일지_${periodTag}.hwpx`;
      triggerBinaryDownload(bytes, fileName, HWPX_MIMETYPE);
    } finally {
      setDownloadingLogbook(false);
    }
  };

  const logbookPanel = (
    <section className="no-print mx-auto max-w-4xl rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-base font-bold text-[#17211D]">
              교육청 예산·수당 정산용 「출석부 · 누적 지도일지 .hwpx」
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[#4A5A53]">
            월별 또는 전체 학기 출석부 매트릭스, 회차별 지도일지, 지도교사·확인자 서명란을 한 번에 출력합니다.
          </p>
        </div>
        <button
          type="button"
          disabled={downloadingLogbook || learners.length === 0}
          onClick={() => void handleDownloadLogbook()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#0D625B] disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          {downloadingLogbook ? '출석부 생성 중...' : '출석부·지도일지 정산용 .hwpx'}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[#EEF3F0] pt-3 text-xs text-[#354A42]">
        <div className="flex items-center gap-2">
          <label htmlFor="logbook-month" className="font-bold text-[#0F5132]">
            정산 기간:
          </label>
          <select
            id="logbook-month"
            value={logbookOpts.monthFilter}
            onChange={(e) =>
              setLogbookOpts((o) => ({ ...o, monthFilter: e.target.value }))
            }
            className="min-h-9 rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-xs font-semibold"
          >
            <option value="ALL">전체 학기 ({memos.length}건)</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {ym}월 정산분 ({memos.filter((m) => m.sessionDate.startsWith(ym)).length}건)
              </option>
            ))}
          </select>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={logbookOpts.includeRealNames}
            onChange={(e) =>
              setLogbookOpts((o) => ({ ...o, includeRealNames: e.target.checked }))
            }
            className="h-4 w-4 accent-[#0F766E]"
          />
          내부 정산 확인용 실명 표기 (미체크 시 익명 코드)
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={logbookOpts.includeSignatureBox}
            onChange={(e) =>
              setLogbookOpts((o) => ({ ...o, includeSignatureBox: e.target.checked }))
            }
            className="h-4 w-4 accent-[#0F766E]"
          />
          지도교사·확인자 서명란 포함
        </label>
      </div>
    </section>
  );

  if (!reportPackage) {
    return (
      <div className="space-y-4">
        <section className="rounded-2xl border border-dashed border-[#B7C9C0] bg-white px-6 py-12 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#0F766E]">
            <FileText className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[#17211D]">
            공식 보고서 양식을 선택하고 한 학기 성과 보고서를 생성하세요
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#4A5A53]">
            누적된 주간 지도 메모와 사전·중간·사후 진단 점수를 바탕으로 1M 컨텍스트 종합 및{' '}
            <code>Code Execution</code> 검산을 거쳐 행정 보고서와 학부모 성장 편지를 한 번에 완성합니다.
          </p>

          <div className="mx-auto mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
            {PRESET_LIST.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`min-h-10 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  reportPreset === preset
                    ? 'border-[#0F766E] bg-[#0F766E] text-white shadow-xs'
                    : 'border-[#DCE5E0] bg-[#F7FAF8] text-[#354A42] hover:bg-emerald-50'
                }`}
              >
                {REPORT_PRESET_META[preset].label}
              </button>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onGenerateWithGemini(reportPreset)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#0D625B] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Gemini 3.5 Flash-Lite로 생성
            </button>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onGenerateOfflineDraft(reportPreset)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0F766E] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F766E] hover:bg-emerald-50 disabled:opacity-50"
            >
              오프라인 초안 즉시 완성
            </button>
          </div>
        </section>

        {logbookPanel}
      </div>
    );
  }

  const { officialReport, verifiedStats, stage1 } = reportPackage;

  const handleDownloadHwpx = async () => {
    setDownloading(true);
    try {
      const bytes = await buildOfficialReportHwpx(reportPackage, programConfig, hwpxOpts);
      const fileName = `${sanitizeFileName(officialReport.documentTitle)}.hwpx`;
      triggerBinaryDownload(bytes, fileName, HWPX_MIMETYPE);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadCsv = (includeRealNames: boolean) => {
    const csv = buildGrowthStatsCsv(verifiedStats, learners, includeRealNames);
    const suffix = includeRealNames ? '로컬실명포함' : '익명제출용';
    triggerTextDownload(
      csv,
      `두드림학교_성장통계_${suffix}_${reportPackage.generatedAt.slice(0, 10)}.csv`,
      'text/csv;charset=utf-8',
    );
  };

  return (
    <div className="space-y-4">
      {/* 공문 프리셋 전환 & HWPX 출력 옵션 바 */}
      <div className="no-print space-y-3 rounded-2xl border border-[#DCE5E0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_LIST.map((preset) => {
              const active = (reportPackage.presetType ?? reportPreset) === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    onSelectPreset(preset);
                    onGenerateOfflineDraft(preset);
                  }}
                  className={`min-h-9 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#0F766E] bg-[#EFF7F4] text-[#0F5132]'
                      : 'border-[#E2EAE5] bg-white text-[#4A5A53] hover:bg-slate-50'
                  }`}
                >
                  {REPORT_PRESET_META[preset].label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              {isEditing ? '편집 완료 (미리보기)' : '문구 직접 편집'}
            </button>
            <button
              type="button"
              onClick={() => handleDownloadCsv(false)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              통계 CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              A4 인쇄
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadHwpx}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#0D625B] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? 'HWPX 생성 중...' : '두드림 결과보고서 .hwpx'}
            </button>
          </div>
        </div>

        {/* HWPX 출력 세부 옵션 체크박스 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF3F0] pt-3 text-xs text-[#354A42]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-bold text-[#0F5132]">.hwpx 출력 옵션:</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={hwpxOpts.includeChart}
                onChange={(e) => setHwpxOpts((o) => ({ ...o, includeChart: e.target.checked }))}
                className="h-4 w-4 accent-[#0F766E]"
              />
              영역별 성장 차트 이미지(PNG) 삽입
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={hwpxOpts.includeApprovalBox}
                onChange={(e) =>
                  setHwpxOpts((o) => ({ ...o, includeApprovalBox: e.target.checked }))
                }
                className="h-4 w-4 accent-[#0F766E]"
              />
              상단 결재란 표 포함
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={hwpxOpts.includePageNumbers}
                onChange={(e) =>
                  setHwpxOpts((o) => ({ ...o, includePageNumbers: e.target.checked }))
                }
                className="h-4 w-4 accent-[#0F766E]"
              />
              하단 쪽번호 표시
            </label>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
            <Cpu className="h-3 w-3" />
            {stage1.codeExecutionUsed ? 'Code Execution Python 검산 완료' : '결정론적 통계 엔진 검산 완료'}
          </span>
        </div>
      </div>

      {/* Stage 1 이중 검산 투명성 뷰어 */}
      <details className="no-print rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-950">
        <summary className="flex cursor-pointer items-center gap-2 font-bold">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>Stage 1 이중 검산 요약 확인 (클릭하여 Python 검산 로그 보기)</span>
        </summary>
        <p className="mt-2 leading-relaxed">{stage1.verificationSummary}</p>
        {stage1.codeExecutionLogs && stage1.codeExecutionLogs.length > 0 && (
          <div className="mt-3 space-y-2">
            {stage1.codeExecutionLogs.map((log, idx) => (
              <div key={idx} className="rounded-lg border border-emerald-200 bg-white p-3 font-mono text-[11px]">
                <div className="font-sans font-bold text-[#0F5132]">검산 스크립트 #{idx + 1}</div>
                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-slate-700">{log.code}</pre>
                <div className="mt-2 border-t border-slate-100 pt-1.5 text-emerald-800">
                  출력: {log.output}
                </div>
              </div>
            ))}
          </div>
        )}
      </details>

      {/* A4 공문서 시트 미리보기 & 편집 */}
      <article className="a4-sheet mx-auto max-w-4xl rounded-2xl border border-[#DCE5E0] bg-white p-8 shadow-sm sm:p-10">
        {hwpxOpts.includeApprovalBox && (
          <div className="mb-5 flex justify-end">
            <table className="border-collapse text-center text-[11px] text-[#354A42]">
              <tbody>
                <tr>
                  <th rowSpan={2} className="border border-[#B7C7BF] bg-[#EAF4F0] px-2.5 py-1 font-bold">
                    결<br />재
                  </th>
                  <th className="w-16 border border-[#B7C7BF] bg-[#EAF4F0] py-1 font-semibold">담당</th>
                  <th className="w-16 border border-[#B7C7BF] bg-[#EAF4F0] py-1 font-semibold">부장</th>
                  <th className="w-16 border border-[#B7C7BF] bg-[#EAF4F0] py-1 font-semibold">교감</th>
                  <th className="w-16 border border-[#B7C7BF] bg-[#EAF4F0] py-1 font-semibold">교장</th>
                </tr>
                <tr className="h-10">
                  <td className="border border-[#B7C7BF]" />
                  <td className="border border-[#B7C7BF]" />
                  <td className="border border-[#B7C7BF]" />
                  <td className="border border-[#B7C7BF]" />
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <header className="border-b-2 border-[#0F766E] pb-4 text-center">
          {isEditing ? (
            <input
              type="text"
              aria-label="보고서 제목"
              value={officialReport.documentTitle}
              onChange={(e) =>
                onUpdateReport({ ...officialReport, documentTitle: e.target.value })
              }
              className="w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-center text-xl font-bold text-[#0F5132]"
            />
          ) : (
            <h2 className="text-xl font-bold tracking-tight text-[#0F5132] sm:text-2xl">
              {officialReport.documentTitle}
            </h2>
          )}
          <p className="mt-2 text-xs text-[#4A5A53]">
            {programConfig.schoolName} · {programConfig.semester} · 작성: {programConfig.instructorName}
          </p>
        </header>

        <section className="mt-6">
          <h3 className="text-base font-bold text-[#0F766E]">1. 운영 추진 개요</h3>
          {isEditing ? (
            <textarea
              rows={4}
              aria-label="운영 추진 개요"
              value={officialReport.programOverview}
              onChange={(e) =>
                onUpdateReport({ ...officialReport, programOverview: e.target.value })
              }
              className="mt-2 w-full rounded-lg border border-[#C6D4CD] p-3 text-sm leading-relaxed"
            />
          ) : (
            <p className="mt-2 text-sm leading-7 text-[#17211D]">{officialReport.programOverview}</p>
          )}

          <div
            tabIndex={0}
            role="region"
            aria-label="핵심 운영 실적 요약표"
            className="growth-table-wrapper mt-4 rounded-xl border border-[#DCE5E0]"
          >
            <table className="text-center text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#EAF4F0] font-bold text-[#0F5132]">
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">참여 인원</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">총 지도 회차</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">누적 시수</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">평균 출석률</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">평균 향상도(Δ)</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">도달 전환율</th>
                </tr>
              </thead>
              <tbody>
                <tr className="tabular-nums bg-white font-semibold text-[#17211D]">
                  <td className="px-3 py-3">{verifiedStats.totalLearners}명</td>
                  <td className="px-3 py-3">{verifiedStats.totalSessions}회</td>
                  <td className="px-3 py-3">{verifiedStats.totalHours}시간</td>
                  <td className="px-3 py-3">{verifiedStats.averageAttendanceRate}%</td>
                  <td className="px-3 py-3 text-emerald-700">
                    {verifiedStats.averageDelta !== null
                      ? `${verifiedStats.averageDelta >= 0 ? '+' : ''}${verifiedStats.averageDelta}점`
                      : '-'}
                  </td>
                  <td className="px-3 py-3 text-[#0F5132]">
                    {verifiedStats.reachConversionRate}% ({verifiedStats.postReachedFromUnreachedCount}/
                    {verifiedStats.preUnreachedCount}명)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-7">
          <h3 className="text-base font-bold text-[#0F766E]">
            2. 영역별 사전·사후 진단 도달률 향상 분석
          </h3>
          {isEditing ? (
            <textarea
              rows={3}
              aria-label="영역별 분석"
              value={officialReport.domainAnalysis}
              onChange={(e) =>
                onUpdateReport({ ...officialReport, domainAnalysis: e.target.value })
              }
              className="mt-2 w-full rounded-lg border border-[#C6D4CD] p-3 text-sm leading-relaxed"
            />
          ) : (
            <p className="mt-2 text-sm leading-7 text-[#17211D]">{officialReport.domainAnalysis}</p>
          )}

          <div
            tabIndex={0}
            role="region"
            aria-label="영역별 사전 사후 비교표"
            className="growth-table-wrapper mt-4 rounded-xl border border-[#DCE5E0]"
          >
            <table className="text-center text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#EAF4F0] font-bold text-[#0F5132]">
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">지도 영역</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">인원</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">사전 평균</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">중간 평균</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">사후 평균</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">향상도(Δ)</th>
                  <th className="border-b border-[#C6D9CF] px-3 py-2.5">도달 전환율</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F0] tabular-nums">
                {verifiedStats.domainSummaries.map((d) => (
                  <tr key={d.domain}>
                    <th scope="row" className="bg-[#F8FBF9] px-3 py-2.5 font-bold text-[#17211D]">
                      {d.domain}
                    </th>
                    <td className="px-3 py-2.5">{d.learnerCount}명</td>
                    <td className="px-3 py-2.5">{d.preAverage !== null ? `${d.preAverage}점` : '-'}</td>
                    <td className="px-3 py-2.5">{d.midAverage !== null ? `${d.midAverage}점` : '-'}</td>
                    <td className="px-3 py-2.5 font-semibold">
                      {d.postAverage !== null ? `${d.postAverage}점` : '-'}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-emerald-700">
                      {d.averageDelta !== null
                        ? `${d.averageDelta >= 0 ? '+' : ''}${d.averageDelta}점`
                        : '-'}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-[#0F5132]">
                      {d.reachConversionRate}% ({d.postReachedFromUnreachedCount}/
                      {d.preUnreachedCount})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-7">
          <h3 className="text-base font-bold text-[#0F766E]">3. 주요 운영 성과</h3>
          {isEditing ? (
            <textarea
              rows={4}
              aria-label="주요 운영 성과 (줄바꿈으로 구분)"
              value={officialReport.keyOutcomes.join('\n')}
              onChange={(e) =>
                onUpdateReport({
                  ...officialReport,
                  keyOutcomes: e.target.value.split('\n').filter((line) => line.trim()),
                })
              }
              className="mt-2 w-full rounded-lg border border-[#C6D4CD] p-3 text-sm leading-relaxed"
            />
          ) : (
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-7 text-[#17211D]">
              {officialReport.keyOutcomes.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ol>
          )}
        </section>

        <section className="mt-7">
          <h3 className="text-base font-bold text-[#0F766E]">
            4. 익명 우수 지도 사례 (개인정보 비식별)
          </h3>
          <div className="mt-3 space-y-2.5">
            {officialReport.exemplaryCases.map((c, idx) => (
              <div
                key={`${c.learnerCode}-${idx}`}
                className="rounded-xl border border-[#E2EAE5] bg-[#FAFDFB] p-4"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="rounded-md bg-[#0F766E] px-2 py-0.5 text-white">
                    {c.learnerCode}
                  </span>
                  <span className="rounded-md border border-[#DCE5E0] bg-white px-2 py-0.5 text-[#0F5132]">
                    {c.domain}
                  </span>
                  <span className="tabular-nums text-emerald-700">{c.scoreChangeLabel}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#17211D]">{c.summary}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-7">
          <h3 className="text-base font-bold text-[#0F766E]">
            5. 차기 학기 연계 및 운영 개선 계획
          </h3>
          {isEditing ? (
            <textarea
              rows={4}
              aria-label="차기 운영 개선 계획 (줄바꿈으로 구분)"
              value={officialReport.nextTermImprovements.join('\n')}
              onChange={(e) =>
                onUpdateReport({
                  ...officialReport,
                  nextTermImprovements: e.target.value.split('\n').filter((line) => line.trim()),
                })
              }
              className="mt-2 w-full rounded-lg border border-[#C6D4CD] p-3 text-sm leading-relaxed"
            />
          ) : (
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-7 text-[#17211D]">
              {officialReport.nextTermImprovements.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ol>
          )}
        </section>

        <footer className="mt-8 border-t border-[#E2EAE5] pt-4 text-right text-xs text-[#4A5A53]">
          작성일: {reportPackage.generatedAt.slice(0, 10)} · {programConfig.schoolName}{' '}
          {programConfig.instructorName}
        </footer>
      </article>

      {/* 정산용 출석부·지도일지 .hwpx 패널 */}
      {logbookPanel}

      {/* 담임교사 전달용 NEIS 기초학력 성장 참고 문구 카드 */}
      {neisReferenceDrafts.length > 0 && (
        <section className="no-print mx-auto max-w-4xl rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-base font-bold text-[#17211D]">
              담임교사 전달용 NEIS 행동특성·교과세특 기초학력 연계 참고 문구
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#4A5A53]">
            실명·낙인 표현 없이 누적 관찰 사실만으로 구성된 강점 중심 1~2문장 초안입니다.
          </p>
          <div className="mt-3 space-y-2">
            {neisReferenceDrafts.map((item) => {
              const learner = learnerByCode.get(item.learnerCode);
              const label =
                showRealNames && learner
                  ? `${learner.realName} (${item.learnerCode})`
                  : item.learnerCode;
              const copyId = `neis-${item.learnerCode}`;
              return (
                <div
                  key={item.learnerCode}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#E2EAE5] bg-[#FAFDFB] p-3.5"
                >
                  <div className="flex-1 min-w-[240px]">
                    <div className="text-xs font-bold text-[#0F5132]">
                      {label} · {item.primaryDomain}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#17211D]">{item.sentence}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(copyId, item.sentence)}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-xs font-semibold text-[#354A42] hover:bg-emerald-50"
                  >
                    {copiedKey === copyId ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        복사됨
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        문구 복사
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* easy-read 학습지 변환기 연계 카드 */}
      {easyReadHandoff.length > 0 && (
        <section className="no-print mx-auto max-w-4xl rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-base font-bold text-[#17211D]">
              다음 차시 맞춤 보충 학습지 연계 (`easy-read` 브리지)
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#4A5A53]">
            주간 메모의 막힌 부분(보완점)을 자동 집계하여 익명 기준 보충 학습지 생성 프롬프트를 준비했습니다.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {easyReadHandoff.map((item) => {
              const copyId = `easy-${item.learnerCode}`;
              return (
                <div
                  key={item.learnerCode}
                  className="flex flex-col justify-between rounded-xl border border-[#E2EAE5] bg-[#FAFDFB] p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F5132]">
                        {item.learnerCode} · {item.primaryDomain}
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                        {item.recommendedLevel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#17211D]">
                      {item.suggestedWorksheetTopic}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(copyId, item.easyReadPrompt)}
                    className="mt-3 inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 text-xs font-semibold text-[#354A42] hover:bg-emerald-50"
                  >
                    {copiedKey === copyId ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        easy-read 프롬프트 복사 완료
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        맞춤 학습지 프롬프트 복사
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
