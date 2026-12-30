import { Eye, EyeOff, Plus, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import type { LearnerGrowthStats, LearnerProfile } from '../types/growthLog';

interface LearnerSidebarProps {
  learners: LearnerProfile[];
  learnerStats: LearnerGrowthStats[];
  selectedLearnerId: string | null;
  showRealNames: boolean;
  onToggleRealNames: () => void;
  onSelectLearner: (id: string) => void;
  onOpenAddLearner: () => void;
  onDeleteLearner: (id: string) => void;
}

export function LearnerSidebar({
  learners,
  learnerStats,
  selectedLearnerId,
  showRealNames,
  onToggleRealNames,
  onSelectLearner,
  onOpenAddLearner,
  onDeleteLearner,
}: LearnerSidebarProps) {
  const statById = new Map(learnerStats.map((s) => [s.learnerId, s]));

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

      <div className="mt-3 flex-1 space-y-2">
        {learners.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#C6D4CD] bg-[#FAFBF9] px-3 py-6 text-center text-xs text-[#4A5A53]">
            등록된 학습자가 없습니다.
            <br />
            아래 버튼으로 학습자를 추가하거나 샘플 데이터를 불러오세요.
          </div>
        ) : (
          learners.map((learner) => {
            const stat = statById.get(learner.id);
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
                    <div className="flex items-center gap-2 min-w-0">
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
                            : `${learner.primaryDomain} 중점`}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-xs text-[#4A5A53]">
                    <span className="inline-flex items-center gap-1 rounded-md bg-white/80 px-1.5 py-0.5 font-medium text-[#2A3F37] border border-[#DCE5E0]">
                      {learner.primaryDomain}
                    </span>
                    <div className="tabular-nums flex items-center gap-2">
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
                <button
                  type="button"
                  aria-label={`${learner.code} 삭제`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteLearner(learner.id);
                  }}
                  className="absolute right-2 bottom-2 hidden rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 group-hover:inline-flex"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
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
