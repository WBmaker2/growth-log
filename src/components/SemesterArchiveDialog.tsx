import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRightCircle,
  CalendarRange,
  CheckCircle2,
  History,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GroupGrowthStats,
  LearnerProfile,
  SemesterWorkspaceRecord,
  WorkspaceSnapshotRecord,
} from '../types/growthLog';

interface SemesterArchiveDialogProps {
  open: boolean;
  activeSemesterId: string;
  semesters: SemesterWorkspaceRecord[];
  snapshots: WorkspaceSnapshotRecord[];
  currentLearners: LearnerProfile[];
  currentStats: GroupGrowthStats;
  showRealNames: boolean;
  onClose: () => void;
  onSwitchSemester: (semesterId: string) => void;
  onCreateNewSemester: (label: string) => void;
  onDeleteSemester: (semesterId: string) => void;
  onCarryOverToNextSemester: (targetLabel: string, learnerIds: string[]) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
}

function suggestNextSemesterLabel(currentLabel: string): string {
  const match = currentLabel.match(/(\d{4})학년도\s*([12])학기/);
  if (!match) return '2026학년도 2학기';
  const year = Number(match[1]);
  const term = Number(match[2]);
  return term === 1 ? `${year}학년도 2학기` : `${year + 1}학년도 1학기`;
}

export function SemesterArchiveDialog({
  open,
  activeSemesterId,
  semesters,
  snapshots,
  currentLearners,
  currentStats,
  showRealNames,
  onClose,
  onSwitchSemester,
  onCreateNewSemester,
  onDeleteSemester,
  onCarryOverToNextSemester,
  onRestoreSnapshot,
}: SemesterArchiveDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'semesters' | 'carryover' | 'snapshots'>('semesters');
  const [newSemesterLabel, setNewSemesterLabel] = useState('');
  const [targetCarryLabel, setTargetCarryLabel] = useState('2026학년도 2학기');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const activeSemester = useMemo(
    () => semesters.find((s) => s.semesterId === activeSemesterId) ?? semesters[0] ?? null,
    [activeSemesterId, semesters],
  );

  const statById = useMemo(
    () => new Map(currentStats.learnerStats.map((s) => [s.learnerId, s])),
    [currentStats.learnerStats],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const suggested = suggestNextSemesterLabel(activeSemester?.label ?? '2026학년도 1학기');
    setTargetCarryLabel(suggested);
    setNewSemesterLabel(suggested);

    // 기본 추천: 사후 미도달(지속 지원 필요) 학습자 자동 선택 (없으면 전체 선택)
    const ongoingIds = currentLearners
      .filter((l) => statById.get(l.id)?.postReached !== true)
      .map((l) => l.id);
    setSelectedIds(ongoingIds.length > 0 ? ongoingIds : currentLearners.map((l) => l.id));
  }, [open, activeSemester?.label, currentLearners, statById]);

  const selectUnreachedOnly = () => {
    setSelectedIds(
      currentLearners
        .filter((l) => statById.get(l.id)?.postReached !== true)
        .map((l) => l.id),
    );
  };

  const selectAllLearners = () => {
    setSelectedIds(currentLearners.map((l) => l.id));
  };

  const toggleLearnerSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSemesterLabel.trim()) return;
    onCreateNewSemester(newSemesterLabel.trim());
    onClose();
  };

  const handleCarryOver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCarryLabel.trim() || selectedIds.length === 0) return;
    onCarryOverToNextSemester(targetCarryLabel.trim(), selectedIds);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="w-[min(740px,95vw)] max-h-[88dvh] overflow-y-auto rounded-2xl border border-[#DCE5E0] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
              <CalendarRange className="h-3.5 w-3.5" />
              다학기 아카이브 · 차기 학기 이관 · 자동 복구 스냅샷
            </span>
            <h1 id={titleId} className="mt-2 text-lg font-bold text-[#17211D]">
              학기 아카이브 & 학습자 이관 관리
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-2 text-[#4A5A53] hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 내부 탭 바 */}
        <div className="mt-4 inline-flex flex-wrap gap-1 rounded-xl border border-[#DCE5E0] bg-[#F4F8F6] p-1">
          <button
            type="button"
            onClick={() => setTab('semesters')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
              tab === 'semesters'
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-[#4A5A53] hover:text-[#17211D]'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            보관 학기 ({semesters.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('carryover')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
              tab === 'carryover'
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-[#4A5A53] hover:text-[#17211D]'
            }`}
          >
            <ArrowRightCircle className="h-3.5 w-3.5" />
            차기 학기 학생 이관
          </button>
          <button
            type="button"
            onClick={() => setTab('snapshots')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
              tab === 'snapshots'
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-[#4A5A53] hover:text-[#17211D]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            자동 스냅샷 복구 ({snapshots.length})
          </button>
        </div>

        {tab === 'semesters' && (
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              {semesters.map((sem) => {
                const isActive = sem.semesterId === activeSemesterId;
                return (
                  <div
                    key={sem.semesterId}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                      isActive
                        ? 'border-[#0F766E] bg-[#EFF7F4]'
                        : 'border-[#E2EAE5] bg-white hover:bg-[#FAFDFB]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#17211D]">{sem.label}</span>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E] px-2 py-0.5 text-[10px] font-bold text-white">
                            <CheckCircle2 className="h-3 w-3" />
                            현재 작업 학기
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#4A5A53]">
                        학습자 {sem.learners.length}명 · 주간 메모 {sem.memos.length}건 · 진단 점수{' '}
                        {sem.scores.length}건 · 최종 수정 {sem.updatedAt.slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isActive && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onSwitchSemester(sem.semesterId);
                              onClose();
                            }}
                            className="min-h-9 rounded-lg border border-[#0F766E] bg-white px-3 text-xs font-bold text-[#0F766E] hover:bg-emerald-50"
                          >
                            이 학기로 전환
                          </button>
                          <button
                            type="button"
                            aria-label={`${sem.label} 삭제`}
                            onClick={() => onDeleteSemester(sem.semesterId)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleCreate}
              className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF8] p-4"
            >
              <label htmlFor="new-semester-label" className="block text-xs font-bold text-[#17211D]">
                새 빈 학기 아카이브 추가
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="new-semester-label"
                  type="text"
                  required
                  placeholder="예: 2026학년도 2학기"
                  value={newSemesterLabel}
                  onChange={(e) => setNewSemesterLabel(e.target.value)}
                  className="min-h-10 flex-1 rounded-lg border border-[#C6D4CD] bg-white px-3 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 text-xs font-bold text-white hover:bg-[#0D625B]"
                >
                  <Plus className="h-4 w-4" />
                  새 학기 생성
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'carryover' && (
          <form onSubmit={handleCarryOver} className="mt-4 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs leading-relaxed text-emerald-950">
              현재 학기(<strong>{activeSemester?.label ?? '현재 학기'}</strong>)의 학습자 중 지속 지원이 필요한 학생을 선택해 다음 학기로 이관합니다. 이전 학기 사후 점수는 차기 학기 참고 메모로 자동 연결되며, 현재 학기 기록은 아카이브에 안전하게 보존됩니다.
            </div>

            <div>
              <label htmlFor="carryover-target-label" className="block text-xs font-bold text-[#17211D]">
                이관 대상 새 학기명
              </label>
              <input
                id="carryover-target-label"
                type="text"
                required
                value={targetCarryLabel}
                onChange={(e) => setTargetCarryLabel(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-[#C6D4CD] px-3 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#354A42]">
                이관할 학습자 선택 ({selectedIds.length}/{currentLearners.length}명)
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={selectUnreachedOnly}
                  className="min-h-8 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  미도달·지속지원만 선택
                </button>
                <button
                  type="button"
                  onClick={selectAllLearners}
                  className="min-h-8 rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50"
                >
                  전체 선택
                </button>
              </div>
            </div>

            {currentLearners.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#C6D4CD] py-6 text-center text-xs text-[#4A5A53]">
                현재 학기에 이관할 학습자가 없습니다.
              </p>
            ) : (
              <div className="space-y-1.5">
                {currentLearners.map((learner) => {
                  const stat = statById.get(learner.id);
                  const checked = selectedIds.includes(learner.id);
                  const isUnreached = stat?.postReached !== true;
                  return (
                    <label
                      key={learner.id}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                        checked ? 'border-[#0F766E] bg-[#F3FAF7]' : 'border-[#E2EAE5] bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLearnerSelection(learner.id)}
                          className="h-4 w-4 accent-[#0F766E]"
                        />
                        <span className="font-bold text-[#17211D]">
                          {showRealNames
                            ? `${learner.realName} (${learner.code})`
                            : learner.code}
                        </span>
                        <span className="rounded-md bg-white px-2 py-0.5 font-medium text-[#354A42] border border-[#DCE5E0]">
                          {learner.primaryDomain}
                        </span>
                      </div>
                      <div className="tabular-nums flex items-center gap-2">
                        <span className="text-[#4A5A53]">
                          사후 {stat?.postScore !== null && stat?.postScore !== undefined ? `${stat.postScore}점` : '미입력'}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isUnreached
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {isUnreached ? '지속지원 권장' : '도달 완료'}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-lg border border-[#C6D4CD] px-4 text-xs font-semibold text-[#354A42]"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={selectedIds.length === 0}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-5 text-xs font-bold text-white hover:bg-[#0D625B] disabled:opacity-45"
              >
                <ArrowRightCircle className="h-4 w-4" />
                {selectedIds.length}명 차기 학기로 이관 시작
              </button>
            </div>
          </form>
        )}

        {tab === 'snapshots' && (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-[#4A5A53]">
              초기화, 백업 복원, 학기 이관 직전에 최근 5개 자동 스냅샷이 로컬 IndexedDB에 안전하게 보관됩니다.
            </p>
            {snapshots.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#C6D4CD] py-8 text-center text-xs text-[#4A5A53]">
                아직 저장된 자동 스냅샷이 없습니다.
              </div>
            ) : (
              snapshots.map((snap) => (
                <div
                  key={snap.snapshotId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2EAE5] bg-[#FAFDFB] p-3.5"
                >
                  <div>
                    <div className="text-xs font-bold text-[#17211D]">
                      {snap.semesterLabel} · {snap.reason}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#4A5A53]">
                      저장 시각: {snap.createdAt.replace('T', ' ').slice(0, 19)} · 학습자{' '}
                      {snap.data.learners.length}명 · 메모 {snap.data.memos.length}건
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreSnapshot(snap.snapshotId);
                      onClose();
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-3 text-xs font-bold text-[#0F766E] hover:bg-emerald-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    이 시점으로 복구
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
