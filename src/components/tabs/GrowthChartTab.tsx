import { useMemo, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  Clock,
  HeartHandshake,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  GroupGrowthStats,
  LearnerGrowthStats,
  LearnerProfile,
  WeeklyMemo,
} from '../../types/growthLog';

const SERIES_COLORS = ['#0F766E', '#D97706', '#2563EB', '#7C3AED', '#DC2626', '#059669', '#0891B2', '#BE185D'];

interface GrowthChartTabProps {
  groupStats: GroupGrowthStats;
  learners: LearnerProfile[];
  selectedLearner: LearnerProfile | null;
  selectedLearnerMemos: WeeklyMemo[];
  showRealNames: boolean;
  onDeleteMemo: (memoId: string) => void;
}

export function GrowthChartTab({
  groupStats,
  learners,
  selectedLearner,
  selectedLearnerMemos,
  showRealNames,
  onDeleteMemo,
}: GrowthChartTabProps) {
  const [chartMode, setChartMode] = useState<'single' | 'all'>('single');
  const [memoOrder, setMemoOrder] = useState<'desc' | 'asc'>('desc');

  const learnerById = useMemo(
    () => new Map(learners.map((l) => [l.id, l])),
    [learners],
  );

  const selectedStat: LearnerGrowthStats | null = useMemo(() => {
    if (!selectedLearner) return null;
    return groupStats.learnerStats.find((s) => s.learnerId === selectedLearner.id) ?? null;
  }, [groupStats.learnerStats, selectedLearner]);

  const sortedMemos = useMemo(() => {
    return [...selectedLearnerMemos].sort((a, b) =>
      memoOrder === 'desc'
        ? b.weekNumber - a.weekNumber || b.sessionDate.localeCompare(a.sessionDate)
        : a.weekNumber - b.weekNumber || a.sessionDate.localeCompare(b.sessionDate),
    );
  }, [memoOrder, selectedLearnerMemos]);

  // SVG Chart Geometry
  const chartWidth = 640;
  const chartHeight = 250;
  const pad = { top: 24, right: 36, bottom: 38, left: 48 };
  const plotW = chartWidth - pad.left - pad.right;
  const plotH = chartHeight - pad.top - pad.bottom;

  const xForPhase = (idx: number) => pad.left + (idx / 2) * plotW;
  const yForScore = (score: number) => pad.top + ((100 - Math.max(0, Math.min(100, score))) / 100) * plotH;

  const cutoffValue = selectedLearner?.cutoffScore ?? 70;
  const cutoffY = yForScore(cutoffValue);

  const chartSeries = useMemo(() => {
    const targetStats =
      chartMode === 'single' && selectedStat ? [selectedStat] : groupStats.learnerStats;

    return targetStats.map((stat, idx) => {
      const learner = learnerById.get(stat.learnerId);
      const label =
        showRealNames && learner ? `${learner.realName} (${stat.learnerCode})` : stat.learnerCode;
      const points: Array<{ phaseIdx: number; phaseLabel: string; score: number }> = [];
      if (stat.preScore !== null) points.push({ phaseIdx: 0, phaseLabel: '사전', score: stat.preScore });
      if (stat.midScore !== null) points.push({ phaseIdx: 1, phaseLabel: '중간', score: stat.midScore });
      if (stat.postScore !== null) points.push({ phaseIdx: 2, phaseLabel: '사후', score: stat.postScore });
      return {
        id: stat.learnerId,
        label,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        points,
        delta: stat.deltaPreToPost,
      };
    });
  }, [chartMode, groupStats.learnerStats, learnerById, selectedStat, showRealNames]);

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

      {/* 사전·중간·사후 꺾은선 성장 차트 */}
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

        <div className="mt-4 overflow-x-auto">
          <svg
            role="img"
            aria-label="사전 중간 사후 진단 점수 추이 꺾은선 차트"
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="h-auto w-full min-w-[460px]"
          >
            {/* 도달 구간 음영 */}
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

            {/* 가로 눈금선 */}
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

            {/* 도달 기준선 */}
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

            {/* X축 진단 단계 레이블 */}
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

            {/* 학습자 꺾은선 */}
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

        {/* 범례 */}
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

      {/* 선택 학습자 주간 지도 메모 타임라인 */}
      <section className="rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-base font-bold text-[#17211D]">
              누적 주간 지도 메모 타임라인 ({sortedMemos.length}건)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setMemoOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
            className="min-h-9 rounded-lg border border-[#DCE5E0] bg-[#F7FAF8] px-3 text-xs font-semibold text-[#354A42] hover:bg-emerald-50"
          >
            {memoOrder === 'desc' ? '최신 주차순' : '1주차부터 순서대로'}
          </button>
        </div>

        {sortedMemos.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#C6D4CD] bg-[#FAFBF9] py-8 text-center text-sm text-[#4A5A53]">
            아직 누적된 주간 지도 메모가 없습니다. 위 입력 카드에서 첫 지도 기록을 남겨보세요.
          </div>
        ) : (
          <ol className="mt-4 space-y-3">
            {sortedMemos.map((memo) => (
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
                      {memo.attendance} {memo.durationMinutes > 0 ? `· ${memo.durationMinutes}분` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`${memo.weekNumber}주차 메모 삭제`}
                    onClick={() => onDeleteMemo(memo.id)}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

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
                    <p className="mt-0.5 font-medium text-emerald-950">{memo.achievementPoint}</p>
                  </div>
                  {memo.bottleneck && (
                    <div>
                      <span className="text-[11px] font-bold text-[#5A6C64]">막힌 부분 · 보완점</span>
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
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
