import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  DiagnosticDomain,
  EarlyWarningSignal,
  LearnerGrowthStats,
  LearnerProfile,
} from '../types/growthLog';

interface LearnerSidebarProps {
  learners: LearnerProfile[];
  learnerStats: LearnerGrowthStats[];
  warningSignals: EarlyWarningSignal[];
  selectedLearnerId: string | null;
  showRealNames: boolean;
  onToggleRealNames: () => void;
  onSelectLearner: (id: string) => void;
  onOpenAddLearner: () => void;
  onEditLearner: (learner: LearnerProfile) => void;
  onDeleteLearner: (id: string) => void;
}

export function LearnerSidebar({
  learners,
  learnerStats,
  warningSignals,
  selectedLearnerId,
  showRealNames,
  onToggleRealNames,
  onSelectLearner,
  onOpenAddLearner,
  onEditLearner,
  onDeleteLearner,
}: LearnerSidebarProps) {
  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<DiagnosticDomain | 'ALL'>('ALL');

  const statById = useMemo(
    () => new Map(learnerStats.map((s) => [s.learnerId, s])),
    [learnerStats],
  );

  const signalsByLearnerId = useMemo(() => {
    const map = new Map<string, EarlyWarningSignal[]>();
    for (const sig of warningSignals) {
      const list = map.get(sig.learnerId) ?? [];
      list.push(sig);
      map.set(sig.learnerId, list);
    }
    return map;
  }, [warningSignals]);

  const activeDomains = useMemo(() => {
    const set = new Set<DiagnosticDomain>();
    for (const l of learners) {
      set.add(l.primaryDomain);
      for (const d of l.supportDomains ?? []) set.add(d);
    }
    return Array.from(set);
  }, [learners]);

  const filteredLearners = useMemo(() => {
    const q = query.trim().toLowerCase();
    return learners.filter((l) => {
      if (
        domainFilter !== 'ALL' &&
        l.primaryDomain !== domainFilter &&
        !(l.supportDomains ?? []).includes(domainFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        l.code.toLowerCase().includes(q) ||
        l.primaryDomain.toLowerCase().includes(q) ||
        (showRealNames && l.realName.toLowerCase().includes(q))
      );
    });
  }, [domainFilter, learners, query, showRealNames]);

  return (
    <aside
      aria-label="로컬 학습자 명단"
      className="no-print flex flex-col rounded-2xl border border-[#DCE5E0] bg-white p-4 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
          <h2 className="text-sm font-bold text-[#17211D]">학습자 명단 ({learners.length})</h2>
        </div>
        <button
          type="button"
          onClick={onToggleRealNames}
          aria-pressed={showRealNames}
          className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
            showRealNames
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-[#DCE5E0] bg-[#F6F8F6] text-[#354A42] hover:bg-[#EAF1ED]'
          }`}
        >
          {showRealNames ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {showRealNames ? '실명 표시 중' : '익명 코드'}
        </button>
      </div>

      <p className="mt-2 rounded-lg bg-[#F4F8F6] px-2.5 py-1.5 text-[11px] leading-snug text-[#4A5A53]">
        실명은 로컬 브라우저에만 저장됩니다. API 전송은 항상 <strong>학습자 A~H</strong> 익명 코드로만 수행됩니다.
      </p>

      {/* 학습자 검색 & 영역 필터 */}
      {learners.length > 0 && (
        <search className="mt-3 space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#5A6C64]" />
            <input
              type="search"
              aria-label="학습자 검색"
              placeholder={showRealNames ? '이름·코드·영역 검색' : '코드·영역 검색'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-9 w-full rounded-lg border border-[#DCE5E0] bg-[#FAFDFB] pl-8 pr-2.5 text-xs"
            />
          </div>
          {activeDomains.length > 1 && (
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setDomainFilter('ALL')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  domainFilter === 'ALL'
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-[#F0F5F2] text-[#4A5A53] hover:bg-emerald-50'
                }`}
              >
                전체
              </button>
              {activeDomains.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDomainFilter(d)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    domainFilter === d
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-[#F0F5F2] text-[#4A5A53] hover:bg-emerald-50'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}
        </search>
      )}

      <div className="mt-3 flex-1 space-y-2">
        {learners.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#C6D4CD] bg-[#FAFBF9] px-3 py-6 text-center text-xs text-[#4A5A53]">
            등록된 학습자가 없습니다.
            <br />
            아래 버튼으로 학습자를 추가하거나 샘플 데이터를 불러오세요.
          </div>
        ) : filteredLearners.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#C6D4CD] bg-[#FAFBF9] px-3 py-5 text-center text-xs text-[#4A5A53]">
            조건에 맞는 학습자가 없습니다.
          </div>
        ) : (
          filteredLearners.map((learner) => {
            const stat = statById.get(learner.id);
            const signals = signalsByLearnerId.get(learner.id) ?? [];
            const topSignal = signals[0] ?? null;
            const isSelected = learner.id === selectedLearnerId;
            const delta = stat?.deltaPreToPost ?? null;

            let badgeLabel = '진단 대기';
            let badgeClass = 'bg-slate-100 text-slate-700';
            if (stat?.convertedToReached) {
              badgeLabel = '도달 전환';
              badgeClass = 'bg-emerald-100 text-emerald-900';
            } else if (stat?.postReached === true) {
              badgeLabel = '도달 유지';
              badgeClass = 'bg-teal-100 text-teal-900';
            } else if (stat?.postScore !== null && stat?.postScore !== undefined) {
              badgeLabel = '지속 성장';
              badgeClass = 'bg-amber-100 text-amber-900';
            } else if (stat?.preScore !== null && stat?.preScore !== undefined) {
              badgeLabel = '지도 진행';
              badgeClass = 'bg-sky-100 text-sky-900';
            }

            return (
              <div
                key={learner.id}
                className={`group relative rounded-xl border transition-all ${
                  isSelected
                    ? 'border-[#0F766E] bg-[#EFF7F4] shadow-xs'
                    : 'border-[#E3EBE6] bg-white hover:border-[#B6CBC1] hover:bg-[#FAFDFB]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLearner(learner.id)}
                  className="w-full p-3 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                          isSelected
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-[#E9F1ED] text-[#0F5132]'
                        }`}
                      >
                        {learner.code.replace('학습자 ', '')}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#17211D]">
                          {showRealNames ? learner.realName : learner.code}
                        </div>
                        <div className="truncate text-[11px] text-[#4A5A53]">
                          {showRealNames
                            ? `${learner.code}${learner.gradeClass ? ` · ${learner.gradeClass}` : ''}`
                            : `${(stat?.supportDomains ?? [learner.primaryDomain]).join('·')} 중점`}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>

                  {/* 조기 관심 알림 배지 */}
                  {topSignal && (
                    <div
                      className={`mt-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        topSignal.severity === 'alert'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : topSignal.severity === 'opportunity'
                            ? 'bg-indigo-50 text-indigo-900 border border-indigo-200'
                            : 'bg-amber-50 text-amber-900 border border-amber-200'
                      }`}
                    >
                      {topSignal.severity === 'opportunity' ? (
                        <Sparkles className="h-3 w-3" />
                      ) : (
                        <AlertCircle className="h-3 w-3" />
                      )}
                      {topSignal.title}
                    </div>
                  )}

                  <div className="mt-2.5 flex items-center justify-between text-xs text-[#4A5A53]">
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#DCE5E0] bg-white/80 px-1.5 py-0.5 font-medium text-[#2A3F37]">
                      {learner.primaryDomain}
                    </span>
                    <div className="tabular-nums flex items-center gap-2 pr-12">
                      {delta !== null && (
                        <span
                          className={`font-bold ${
                            delta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {delta >= 0 ? `+${delta}점` : `${delta}점`}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-0.5 text-[11px]">
                        <UserCheck className="h-3 w-3 text-[#0F766E]" />
                        {stat?.memoCount ?? 0}회
                      </span>
                    </div>
                  </div>
                </button>

                {/* 수정·삭제 액션 버튼 */}
                <div className="absolute bottom-2 right-2 flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`${learner.code} 프로필 수정`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditLearner(learner);
                    }}
                    className="rounded-md p-1 text-slate-400 hover:bg-emerald-50 hover:text-[#0F766E]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${learner.code} 삭제`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteLearner(learner.id);
                    }}
                    className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <button
        type="button"
        onClick={onOpenAddLearner}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#0F766E] bg-[#F4FAF7] px-3 py-2 text-sm font-semibold text-[#0F766E] hover:bg-emerald-50"
      >
        <Plus className="h-4 w-4" />
        학습자 추가
      </button>
    </aside>
  );
}
