import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  Check,
  Clock,
  HeartHandshake,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { scanFieldsForPii } from '../../services/privacy/piiRedactor';
import type {
  AttendanceStatus,
  DiagnosticDomain,
  EarlyWarningSignal,
  GroupGrowthStats,
  LearnerGrowthStats,
  LearnerProfile,
  WeeklyMemo,
} from '../../types/growthLog';

const SERIES_COLORS = [
  '#0F766E',
  '#D97706',
  '#2563EB',
  '#7C3AED',
  '#DC2626',
  '#059669',
  '#0891B2',
  '#BE185D',
];

interface GrowthChartTabProps {
  groupStats: GroupGrowthStats;
  learners: LearnerProfile[];
  warningSignals: EarlyWarningSignal[];
  customBlockedTerms?: string[];
  selectedLearner: LearnerProfile | null;
  selectedLearnerMemos: WeeklyMemo[];
  showRealNames: boolean;
  onUpdateMemo: (
    memoId: string,
    patch: Partial<
      Pick<
        WeeklyMemo,
        'attendance' | 'durationMinutes' | 'learningContent' | 'achievementPoint' | 'bottleneck' | 'emotionAttitude'
      >
    >,
  ) => void;
  onDeleteMemo: (memoId: string) => void;
}

export function GrowthChartTab({
  groupStats,
  learners,
  warningSignals,
  customBlockedTerms = [],
  selectedLearner,
  selectedLearnerMemos,
  showRealNames,
  onUpdateMemo,
  onDeleteMemo,
}: GrowthChartTabProps) {
  const [chartMode, setChartMode] = useState<'single' | 'all'>('single');
  const [selectedChartDomain, setSelectedChartDomain] = useState<DiagnosticDomain | 'ALL'>('ALL');
  const [memoOrder, setMemoOrder] = useState<'desc' | 'asc'>('desc');
  const [memoSearch, setMemoSearch] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState<AttendanceStatus | 'ALL'>('ALL');

  // 인라인 메모 수정 상태
  const [editingMemoId, setEditingMemoId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    attendance: AttendanceStatus;
    durationMinutes: number;
    learningContent: string;
    achievementPoint: string;
    bottleneck: string;
    emotionAttitude: string;
  } | null>(null);

  const learnerById = useMemo(
    () => new Map(learners.map((l) => [l.id, l])),
    [learners],
  );

  const selectedStat: LearnerGrowthStats | null = useMemo(() => {
    if (!selectedLearner) return null;
    return groupStats.learnerStats.find((s) => s.learnerId === selectedLearner.id) ?? null;
  }, [groupStats.learnerStats, selectedLearner]);

  const selectedSignals = useMemo(() => {
    if (!selectedLearner) return [];
    return warningSignals.filter((s) => s.learnerId === selectedLearner.id);
  }, [selectedLearner, warningSignals]);

  const filteredMemos = useMemo(() => {
    const q = memoSearch.trim().toLowerCase();
    return [...selectedLearnerMemos]
      .filter((m) => {
        if (attendanceFilter !== 'ALL' && m.attendance !== attendanceFilter) return false;
        if (!q) return true;
        return (
          m.learningContent.toLowerCase().includes(q) ||
          m.achievementPoint.toLowerCase().includes(q) ||
          m.bottleneck.toLowerCase().includes(q) ||
          m.emotionAttitude.toLowerCase().includes(q) ||
          m.domain.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        memoOrder === 'desc'
          ? b.weekNumber - a.weekNumber || b.sessionDate.localeCompare(a.sessionDate)
          : a.weekNumber - b.weekNumber || a.sessionDate.localeCompare(b.sessionDate),
      );
  }, [attendanceFilter, memoOrder, memoSearch, selectedLearnerMemos]);

  // 주차별 출석·성취 히트맵 데이터 (최소 12주차 또는 최대 주차까지)
  const heatmapCells = useMemo(() => {
    const maxWeek = Math.max(12, ...selectedLearnerMemos.map((m) => m.weekNumber));
    const memoByWeek = new Map<number, WeeklyMemo>();
    for (const m of selectedLearnerMemos) {
      memoByWeek.set(m.weekNumber, m);
    }
    return Array.from({ length: maxWeek }, (_, idx) => {
      const week = idx + 1;
      return { week, memo: memoByWeek.get(week) ?? null };
    });
  }, [selectedLearnerMemos]);

  // SVG Chart Geometry
  const chartWidth = 640;
  const chartHeight = 250;
  const pad = { top: 24, right: 36, bottom: 38, left: 48 };
  const plotW = chartWidth - pad.left - pad.right;
  const plotH = chartHeight - pad.top - pad.bottom;

  const xForPhase = (idx: number) => pad.left + (idx / 2) * plotW;
  const yForScore = (score: number) =>
    pad.top + ((100 - Math.max(0, Math.min(100, score))) / 100) * plotH;

  const cutoffValue = selectedLearner?.cutoffScore ?? 70;
  const cutoffY = yForScore(cutoffValue);

  const chartSeries = useMemo(() => {
    if (chartMode === 'single' && selectedStat) {
      const tracks =
        selectedChartDomain === 'ALL'
          ? selectedStat.domainTracks
          : selectedStat.domainTracks.filter((t) => t.domain === selectedChartDomain);

      const effectiveTracks = tracks.length > 0 ? tracks : selectedStat.domainTracks;
      return effectiveTracks.map((track, idx) => {
        const points: Array<{ phaseIdx: number; phaseLabel: string; score: number }> = [];
        if (track.preScore !== null)
          points.push({ phaseIdx: 0, phaseLabel: '사전', score: track.preScore });
        if (track.midScore !== null)
          points.push({ phaseIdx: 1, phaseLabel: '중간', score: track.midScore });
        if (track.postScore !== null)
          points.push({ phaseIdx: 2, phaseLabel: '사후', score: track.postScore });

        const baseName =
          showRealNames && selectedLearner
            ? `${selectedLearner.realName} (${selectedStat.learnerCode})`
            : selectedStat.learnerCode;
        return {
          id: `${selectedStat.learnerId}-${track.domain}`,
          label: `${baseName} · ${track.domain}`,
          color: SERIES_COLORS[idx % SERIES_COLORS.length],
          points,
          delta: track.deltaPreToPost,
        };
      });
    }

    return groupStats.learnerStats.map((stat, idx) => {
      const learner = learnerById.get(stat.learnerId);
      const label =
        showRealNames && learner ? `${learner.realName} (${stat.learnerCode})` : stat.learnerCode;
      const points: Array<{ phaseIdx: number; phaseLabel: string; score: number }> = [];
      if (stat.preScore !== null)
        points.push({ phaseIdx: 0, phaseLabel: '사전', score: stat.preScore });
      if (stat.midScore !== null)
        points.push({ phaseIdx: 1, phaseLabel: '중간', score: stat.midScore });
      if (stat.postScore !== null)
        points.push({ phaseIdx: 2, phaseLabel: '사후', score: stat.postScore });
      return {
        id: stat.learnerId,
        label,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        points,
        delta: stat.deltaPreToPost,
      };
    });
  }, [
    chartMode,
    groupStats.learnerStats,
    learnerById,
    selectedChartDomain,
    selectedLearner,
    selectedStat,
    showRealNames,
  ]);

  const startEditMemo = (memo: WeeklyMemo) => {
    setEditingMemoId(memo.id);
    setEditDraft({
      attendance: memo.attendance,
      durationMinutes: memo.durationMinutes,
      learningContent: memo.learningContent,
      achievementPoint: memo.achievementPoint,
      bottleneck: memo.bottleneck,
      emotionAttitude: memo.emotionAttitude,
    });
  };

  const editPiiScan = useMemo(() => {
    if (!editDraft) return null;
    return scanFieldsForPii(
      {
        learningContent: editDraft.learningContent,
        achievementPoint: editDraft.achievementPoint,
        bottleneck: editDraft.bottleneck,
        emotionAttitude: editDraft.emotionAttitude,
      },
      {
        studentNames: learners.map((l) => ({ realName: l.realName, code: l.code })),
        customBlockedTerms,
      },
    );
  }, [customBlockedTerms, editDraft, learners]);

  const saveEditMemo = () => {
    if (!editingMemoId || !editDraft) return;
    const safeFields = editPiiScan?.sanitizedFields ?? {
      learningContent: editDraft.learningContent,
      achievementPoint: editDraft.achievementPoint,
      bottleneck: editDraft.bottleneck,
      emotionAttitude: editDraft.emotionAttitude,
    };
    onUpdateMemo(editingMemoId, {
      attendance: editDraft.attendance,
      durationMinutes: editDraft.attendance === '결석' ? 0 : editDraft.durationMinutes,
      learningContent: safeFields.learningContent.trim(),
      achievementPoint: safeFields.achievementPoint.trim(),
      bottleneck: safeFields.bottleneck.trim(),
      emotionAttitude: safeFields.emotionAttitude.trim(),
    });
    setEditingMemoId(null);
    setEditDraft(null);
  };

  return (
    <div className="space-y-5">
      {/* KPI 요약 스트립 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCE5E0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-[#4A5A53]">
            <span>참여 학습자</span>
            <Users className="h-4 w-4 text-[#0F766E]" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#17211D]">
            {groupStats.totalLearners}명
          </div>
          <p className="mt-0.5 text-[11px] text-[#4A5A53]">
            총 {groupStats.totalSessions}회 · {groupStats.totalHours}시간 지도
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE5E0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-[#4A5A53]">
            <span>평균 출석률</span>
            <Clock className="h-4 w-4 text-[#0F766E]" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#17211D]">
            {groupStats.averageAttendanceRate}%
          </div>
          <p className="mt-0.5 text-[11px] text-[#4A5A53]">출석·지각 참여 기준</p>
        </div>

        <div className="rounded-2xl border border-[#DCE5E0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-[#4A5A53]">
            <span>평균 점수 향상(Δ)</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-emerald-700">
            {groupStats.averageDelta !== null
              ? `${groupStats.averageDelta >= 0 ? '+' : ''}${groupStats.averageDelta}점`
              : '-'}
          </div>
          <p className="tabular-nums mt-0.5 text-[11px] text-[#4A5A53]">
            사전 {groupStats.preAverageScore ?? '-'}점 → 사후 {groupStats.postAverageScore ?? '-'}점
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>도달 전환율</span>
            <Award className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-emerald-900">
            {groupStats.reachConversionRate}%
          </div>
          <p className="tabular-nums mt-0.5 text-[11px] text-emerald-800">
            사전 미도달 {groupStats.preUnreachedCount}명 중 {groupStats.postReachedFromUnreachedCount}명 도달
          </p>
        </div>
      </div>

      {/* 선택 학습자 조기 관심 신호 배너 */}
      {selectedSignals.length > 0 && (
        <div className="space-y-2">
          {selectedSignals.map((sig, idx) => (
            <div
              key={`${sig.kind}-${idx}`}
              className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                sig.severity === 'alert'
                  ? 'border-rose-200 bg-rose-50 text-rose-950'
                  : sig.severity === 'opportunity'
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-950'
                    : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              {sig.severity === 'opportunity' ? (
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              <div>
                <strong className="font-bold">조기 관심 알림 · {sig.title}:</strong> {sig.detail}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 사전·중간·사후 꺾은선 성장 차트 (복수 영역 지원) */}
      <section className="rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#17211D]">
              사전·중간·사후 진단 성장 꺾은선 차트
            </h3>
            <p className="text-xs text-[#4A5A53]">
              도달 기준선({cutoffValue}점) 이상은 연두색 도달 구간으로 표시됩니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {chartMode === 'single' && selectedStat && selectedStat.domainTracks.length > 1 && (
              <div className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E0] bg-[#FAFDFB] p-1">
                <button
                  type="button"
                  onClick={() => setSelectedChartDomain('ALL')}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                    selectedChartDomain === 'ALL'
                      ? 'bg-[#0F766E] text-white'
                      : 'text-[#4A5A53] hover:text-[#17211D]'
                  }`}
                >
                  복수 영역 전체
                </button>
                {selectedStat.domainTracks.map((t) => (
                  <button
                    key={t.domain}
                    type="button"
                    onClick={() => setSelectedChartDomain(t.domain)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                      selectedChartDomain === t.domain
                        ? 'bg-[#0F766E] text-white'
                        : 'text-[#4A5A53] hover:text-[#17211D]'
                    }`}
                  >
                    {t.domain}
                  </button>
                ))}
              </div>
            )}

            <div className="inline-flex rounded-lg border border-[#DCE5E0] bg-[#F4F8F6] p-1">
              <button
                type="button"
                onClick={() => setChartMode('single')}
                className={`min-h-8 rounded-md px-3 text-xs font-semibold transition-colors ${
                  chartMode === 'single'
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#4A5A53] hover:text-[#17211D]'
                }`}
              >
                선택 학습자 추이
              </button>
              <button
                type="button"
                onClick={() => setChartMode('all')}
                className={`min-h-8 rounded-md px-3 text-xs font-semibold transition-colors ${
                  chartMode === 'all'
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#4A5A53] hover:text-[#17211D]'
                }`}
              >
                전체 학습자 비교
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <svg
            role="img"
            aria-label="사전 중간 사후 진단 점수 추이 꺾은선 차트"
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="h-auto w-full min-w-[460px]"
          >
            <rect
              x={pad.left}
              y={pad.top}
              width={plotW}
              height={Math.max(0, cutoffY - pad.top)}
              fill="#ECFDF5"
            />
            <rect
              x={pad.left}
              y={cutoffY}
              width={plotW}
              height={Math.max(0, pad.top + plotH - cutoffY)}
              fill="#FAFBFA"
            />

            {[0, 25, 50, 75, 100].map((tick) => {
              const y = yForScore(tick);
              return (
                <g key={tick}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={pad.left + plotW}
                    y2={y}
                    stroke="#E2EAE5"
                    strokeWidth="1"
                  />
                  <text
                    x={pad.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#5A6C64"
                    className="tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            <line
              x1={pad.left}
              y1={cutoffY}
              x2={pad.left + plotW}
              y2={cutoffY}
              stroke="#059669"
              strokeWidth="1.75"
              strokeDasharray="6 4"
            />
            <text
              x={pad.left + plotW - 4}
              y={cutoffY - 6}
              textAnchor="end"
              fontSize="11"
              fontWeight="600"
              fill="#047857"
            >
              도달 기준선 {cutoffValue}점
            </text>

            {['사전 진단', '중간 진단', '사후 진단'].map((label, idx) => {
              const x = xForPhase(idx);
              return (
                <g key={label}>
                  <line
                    x1={x}
                    y1={pad.top}
                    x2={x}
                    y2={pad.top + plotH}
                    stroke="#EDF2EF"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={chartHeight - 12}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill="#354A42"
                  >
                    {label}
                  </text>
                </g>
              );
            })}

            {chartSeries.map((series) => {
              if (series.points.length === 0) return null;
              const polyPoints = series.points
                .map((pt) => `${xForPhase(pt.phaseIdx)},${yForScore(pt.score)}`)
                .join(' ');
              return (
                <g key={series.id}>
                  {series.points.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke={series.color}
                      strokeWidth={chartMode === 'single' ? '3' : '2.2'}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polyPoints}
                    />
                  )}
                  {series.points.map((pt) => {
                    const cx = xForPhase(pt.phaseIdx);
                    const cy = yForScore(pt.score);
                    return (
                      <g key={`${series.id}-${pt.phaseIdx}`}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={chartMode === 'single' ? 6 : 4.5}
                          fill="#FFFFFF"
                          stroke={series.color}
                          strokeWidth="2.5"
                        />
                        {chartMode === 'single' && (
                          <text
                            x={cx}
                            y={cy - 11}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="700"
                            fill="#17211D"
                            className="tabular-nums"
                          >
                            {pt.score}점
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-3 flex flex-wrap gap-3 border-t border-[#EEF3F0] pt-3">
          {chartSeries.map((series) => (
            <div key={series.id} className="inline-flex items-center gap-1.5 text-xs text-[#354A42]">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: series.color }}
              />
              <span className="font-semibold">{series.label}</span>
              {series.delta !== null && (
                <span className="tabular-nums font-bold text-emerald-700">
                  ({series.delta >= 0 ? `+${series.delta}` : series.delta}점)
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 주차별 출석·성취 히트맵 */}
      <section className="rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#17211D]">주차별 출석·누적 기록 히트맵</h3>
            <p className="text-xs text-[#4A5A53]">
              각 주차의 출석 상태와 공백 구간을 한눈에 점검하세요.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#4A5A53]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> 출석
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> 지각
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> 결석
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" /> 미기록
            </span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
          {heatmapCells.map(({ week, memo }) => {
            const cellStyle = !memo
              ? 'bg-slate-100 text-slate-400 border-slate-200'
              : memo.attendance === '출석'
                ? 'bg-emerald-500 text-white border-emerald-600'
                : memo.attendance === '지각'
                  ? 'bg-amber-400 text-amber-950 border-amber-500'
                  : 'bg-rose-500 text-white border-rose-600';
            return (
              <div
                key={week}
                title={
                  memo
                    ? `${week}주차 (${memo.sessionDate}) · ${memo.attendance} · ${memo.achievementPoint}`
                    : `${week}주차: 기록 없음`
                }
                className={`tabular-nums flex h-9 flex-col items-center justify-center rounded-lg border text-[11px] font-bold ${cellStyle}`}
              >
                <span>{week}주</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 영역별 사전·사후 도달률 향상 비교표 */}
      <section className="rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
        <h3 id="domain-summary-caption" className="text-base font-bold text-[#17211D]">
          영역별 사전·사후 진단 도달률 향상 요약
        </h3>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="domain-summary-caption"
          className="growth-table-wrapper mt-3 rounded-xl border border-[#E2EAE5]"
        >
          <table className="text-left text-sm">
            <thead>
              <tr className="bg-[#EEF5F1] text-xs font-bold text-[#0F5132]">
                <th scope="col" className="px-4 py-3">지도 영역</th>
                <th scope="col" className="px-4 py-3 text-right">인원</th>
                <th scope="col" className="px-4 py-3 text-right">사전 평균</th>
                <th scope="col" className="px-4 py-3 text-right">중간 평균</th>
                <th scope="col" className="px-4 py-3 text-right">사후 평균</th>
                <th scope="col" className="px-4 py-3 text-right">향상도(Δ)</th>
                <th scope="col" className="px-4 py-3 text-right">도달 전환율</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F0] bg-white">
              {groupStats.domainSummaries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-xs text-[#4A5A53]">
                    등록된 진단 점수가 없습니다.
                  </td>
                </tr>
              ) : (
                groupStats.domainSummaries.map((row) => (
                  <tr key={row.domain} className="hover:bg-[#F9FCFA]">
                    <th scope="row" className="px-4 py-3 font-semibold text-[#17211D]">
                      {row.domain}
                    </th>
                    <td className="tabular-nums px-4 py-3 text-right text-[#354A42]">
                      {row.learnerCount}명
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#354A42]">
                      {row.preAverage !== null ? `${row.preAverage}점` : '-'}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right text-[#354A42]">
                      {row.midAverage !== null ? `${row.midAverage}점` : '-'}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#17211D]">
                      {row.postAverage !== null ? `${row.postAverage}점` : '-'}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-bold text-emerald-700">
                      {row.averageDelta !== null
                        ? `${row.averageDelta >= 0 ? '+' : ''}${row.averageDelta}점`
                        : '-'}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-[#0F5132]">
                      {row.reachConversionRate}% ({row.postReachedFromUnreachedCount}/
                      {row.preUnreachedCount})
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 선택 학습자 주간 지도 메모 타임라인 (검색·필터·인라인 수정 지원) */}
      <section className="rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-base font-bold text-[#17211D]">
              누적 주간 지도 메모 타임라인 ({filteredMemos.length}/{selectedLearnerMemos.length}건)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#5A6C64]" />
              <input
                type="search"
                aria-label="주간 메모 키워드 검색"
                placeholder="내용·성취 검색"
                value={memoSearch}
                onChange={(e) => setMemoSearch(e.target.value)}
                className="min-h-9 w-40 rounded-lg border border-[#DCE5E0] bg-[#FAFDFB] pl-8 pr-2.5 text-xs"
              />
            </div>
            <select
              aria-label="출결 필터"
              value={attendanceFilter}
              onChange={(e) => setAttendanceFilter(e.target.value as AttendanceStatus | 'ALL')}
              className="min-h-9 rounded-lg border border-[#DCE5E0] bg-white px-2.5 text-xs font-semibold text-[#354A42]"
            >
              <option value="ALL">전체 출결</option>
              <option value="출석">출석만</option>
              <option value="지각">지각만</option>
              <option value="결석">결석만</option>
            </select>
            <button
              type="button"
              onClick={() => setMemoOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
              className="min-h-9 rounded-lg border border-[#DCE5E0] bg-[#F7FAF8] px-3 text-xs font-semibold text-[#354A42] hover:bg-emerald-50"
            >
              {memoOrder === 'desc' ? '최신 주차순' : '1주차부터 순서대로'}
            </button>
          </div>
        </div>

        {filteredMemos.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#C6D4CD] bg-[#FAFBF9] py-8 text-center text-sm text-[#4A5A53]">
            {selectedLearnerMemos.length === 0
              ? '아직 누적된 주간 지도 메모가 없습니다. 위 입력 카드에서 첫 지도 기록을 남겨보세요.'
              : '검색 조건에 해당하는 주간 메모가 없습니다.'}
          </div>
        ) : (
          <ol className="mt-4 space-y-3">
            {filteredMemos.map((memo) => {
              const isEditing = editingMemoId === memo.id && editDraft !== null;
              return (
                <li
                  key={memo.id}
                  className="rounded-xl border border-[#E2EAE5] bg-[#FCFDFC] p-4 transition-colors hover:border-[#BDD0C6]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums rounded-md bg-[#0F766E] px-2 py-0.5 text-xs font-bold text-white">
                        {memo.weekNumber}주차
                      </span>
                      <span className="tabular-nums text-xs font-medium text-[#4A5A53]">
                        {memo.sessionDate}
                      </span>
                      <span className="rounded-md bg-[#EFF4F1] px-2 py-0.5 text-xs font-semibold text-[#2A3F37]">
                        {memo.domain}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          memo.attendance === '출석'
                            ? 'bg-emerald-100 text-emerald-900'
                            : memo.attendance === '지각'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        {memo.attendance}{' '}
                        {memo.durationMinutes > 0 ? `· ${memo.durationMinutes}분` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {!isEditing && (
                        <button
                          type="button"
                          aria-label={`${memo.weekNumber}주차 메모 수정`}
                          onClick={() => startEditMemo(memo)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-[#0F766E]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`${memo.weekNumber}주차 메모 삭제`}
                        onClick={() => onDeleteMemo(memo.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-200 bg-white p-3.5">
                      {editPiiScan?.hasBlockingPii && (
                        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
                          민감정보 패턴이 감지되어 저장 시 자동으로 비식별 치환됩니다.
                        </p>
                      )}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="text-[11px] font-bold text-[#4A5A53]">출결</label>
                          <select
                            value={editDraft.attendance}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                attendance: e.target.value as AttendanceStatus,
                              })
                            }
                            className="mt-0.5 min-h-9 w-full rounded-lg border border-[#C6D4CD] px-2 text-xs"
                          >
                            <option value="출석">출석</option>
                            <option value="지각">지각</option>
                            <option value="결석">결석</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#4A5A53]">지도 시간(분)</label>
                          <input
                            type="number"
                            min={0}
                            max={180}
                            value={editDraft.attendance === '결석' ? 0 : editDraft.durationMinutes}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                durationMinutes: Number(e.target.value),
                              })
                            }
                            className="tabular-nums mt-0.5 min-h-9 w-full rounded-lg border border-[#C6D4CD] px-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#4A5A53]">학습 내용</label>
                          <input
                            type="text"
                            value={editDraft.learningContent}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, learningContent: e.target.value })
                            }
                            className="mt-0.5 min-h-9 w-full rounded-lg border border-[#C6D4CD] px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#0F766E]">성취 포인트</label>
                          <input
                            type="text"
                            value={editDraft.achievementPoint}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, achievementPoint: e.target.value })
                            }
                            className="mt-0.5 min-h-9 w-full rounded-lg border border-emerald-300 px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#4A5A53]">막힌 부분</label>
                          <input
                            type="text"
                            value={editDraft.bottleneck}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, bottleneck: e.target.value })
                            }
                            className="mt-0.5 min-h-9 w-full rounded-lg border border-[#C6D4CD] px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#4A5A53]">정서·태도</label>
                          <input
                            type="text"
                            value={editDraft.emotionAttitude}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, emotionAttitude: e.target.value })
                            }
                            className="mt-0.5 min-h-9 w-full rounded-lg border border-[#C6D4CD] px-2.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemoId(null);
                            setEditDraft(null);
                          }}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#C6D4CD] px-3 text-xs font-semibold text-[#4A5A53]"
                        >
                          <X className="h-3.5 w-3.5" />
                          취소
                        </button>
                        <button
                          type="button"
                          onClick={saveEditMemo}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#0F766E] px-3 text-xs font-bold text-white hover:bg-[#0D625B]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          메모 수정 저장
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 gap-2.5 text-sm md:grid-cols-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#5A6C64]">
                          학습 내용
                        </span>
                        <p className="mt-0.5 text-[#17211D]">{memo.learningContent}</p>
                      </div>
                      <div className="rounded-lg bg-emerald-50/70 px-3 py-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                          <Sparkles className="h-3 w-3" />
                          성취 포인트
                        </span>
                        <p className="mt-0.5 font-medium text-emerald-950">
                          {memo.achievementPoint}
                        </p>
                      </div>
                      {memo.bottleneck && (
                        <div>
                          <span className="text-[11px] font-bold text-[#5A6C64]">
                            막힌 부분 · 보완점
                          </span>
                          <p className="mt-0.5 text-xs text-[#354A42]">{memo.bottleneck}</p>
                        </div>
                      )}
                      {memo.emotionAttitude && (
                        <div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                            <HeartHandshake className="h-3 w-3" />
                            정서·태도 관찰
                          </span>
                          <p className="mt-0.5 text-xs text-[#354A42]">{memo.emotionAttitude}</p>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
