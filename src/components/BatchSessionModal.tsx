import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarCheck, ClipboardPaste, ShieldAlert, Table2, Users, X } from 'lucide-react';
import { redactPiiText } from '../services/privacy/piiRedactor';
import type {
  AttendanceStatus,
  DiagnosticDomain,
  DiagnosticPhase,
  DiagnosticScore,
  LearnerProfile,
  WeeklyMemo,
} from '../types/growthLog';

const ATTENDANCE_OPTIONS: AttendanceStatus[] = ['출석', '지각', '결석'];

interface BatchSessionModalProps {
  open: boolean;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  defaultWeekNumber: number;
  showRealNames: boolean;
  onClose: () => void;
  onBatchAddMemos: (memos: Array<Omit<WeeklyMemo, 'id' | 'createdAt'>>) => void;
  onBatchUpsertScores: (
    entries: Array<{
      learnerId: string;
      phase: DiagnosticPhase;
      domain: DiagnosticDomain;
      score: number;
      cutoffScore: number;
      assessedDate: string;
    }>,
  ) => void;
}

interface BatchMemoRow {
  learnerId: string;
  included: boolean;
  attendance: AttendanceStatus;
  achievementPoint: string;
  emotionAttitude: string;
}

interface MatrixScoreRow {
  learnerId: string;
  domain: DiagnosticDomain;
  pre: string;
  mid: string;
  post: string;
}

export function BatchSessionModal({
  open,
  learners,
  scores,
  defaultWeekNumber,
  showRealNames,
  onClose,
  onBatchAddMemos,
  onBatchUpsertScores,
}: BatchSessionModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const todayStr = new Date().toISOString().slice(0, 10);

  const [mode, setMode] = useState<'session' | 'scores'>('session');
  const [weekNumber, setWeekNumber] = useState(defaultWeekNumber);
  const [sessionDate, setSessionDate] = useState(todayStr);
  const [durationMinutes, setDurationMinutes] = useState(40);
  const [commonContent, setCommonContent] = useState('');
  const [rows, setRows] = useState<BatchMemoRow[]>([]);

  const [matrixRows, setMatrixRows] = useState<MatrixScoreRow[]>([]);
  const [matrixDate, setMatrixDate] = useState(todayStr);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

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
    setWeekNumber(defaultWeekNumber);
    setPasteNotice(null);
    setRows(
      learners.map((l) => ({
        learnerId: l.id,
        included: true,
        attendance: '출석',
        achievementPoint: '',
        emotionAttitude: '',
      })),
    );
    setMatrixRows(
      learners.map((l) => {
        const findVal = (phase: DiagnosticPhase) => {
          const hit = scores.find(
            (s) => s.learnerId === l.id && s.domain === l.primaryDomain && s.phase === phase,
          );
          return hit ? String(hit.score) : '';
        };
        return {
          learnerId: l.id,
          domain: l.primaryDomain,
          pre: findVal('사전'),
          mid: findVal('중간'),
          post: findVal('사후'),
        };
      }),
    );
  }, [open, learners, scores, defaultWeekNumber]);

  const redactionCtx = useMemo(
    () => ({
      studentNames: learners.map((l) => ({ realName: l.realName, code: l.code })),
    }),
    [learners],
  );

  const batchPiiDetected = useMemo(() => {
    const chunks = [
      commonContent,
      ...rows.filter((r) => r.included).flatMap((r) => [r.achievementPoint, r.emotionAttitude]),
    ];
    return chunks.some((text) => redactPiiText(text, redactionCtx).hasBlockingPii);
  }, [commonContent, redactionCtx, rows]);

  const learnerById = useMemo(
    () => new Map(learners.map((l) => [l.id, l])),
    [learners],
  );

  const handleSaveBatchMemos = (e: React.FormEvent) => {
    e.preventDefault();
    const targetRows = rows.filter((r) => r.included);
    if (targetRows.length === 0) return;

    const prepared: Array<Omit<WeeklyMemo, 'id' | 'createdAt'>> = targetRows.map((row) => {
      const learner = learnerById.get(row.learnerId);
      const safeContent = redactPiiText(
        commonContent.trim() || `${weekNumber}주차 기초학력 보충지도 활동`,
        redactionCtx,
      ).sanitizedText;
      const safeAchievement = redactPiiText(
        row.attendance === '결석'
          ? '결석 — 다음 차시 보충 활동 안내 예정'
          : row.achievementPoint.trim() || '기초 학습 과제에 끝까지 성실히 참여함',
        redactionCtx,
      ).sanitizedText;
      const safeEmotion = redactPiiText(
        row.emotionAttitude.trim() || (row.attendance === '결석' ? '다음 차시 등교 예정' : '긍정적으로 참여함'),
        redactionCtx,
      ).sanitizedText;

      return {
        learnerId: row.learnerId,
        weekNumber,
        sessionDate,
        attendance: row.attendance,
        durationMinutes: row.attendance === '결석' ? 0 : durationMinutes,
        domain: learner?.primaryDomain ?? '읽기',
        learningContent: safeContent,
        achievementPoint: safeAchievement,
        bottleneck: '',
        emotionAttitude: safeEmotion,
      };
    });

    onBatchAddMemos(prepared);
    setCommonContent('');
    onClose();
  };

  /**
   * 엑셀/구글시트에서 복사한 사전/중간/사후 점수(탭·쉼표 구분) 일괄 붙여넣기 파싱
   */
  const handleMatrixPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted.trim()) return;
    e.preventDefault();
    const lines = pasted
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split(/\t|,/).map((cell) => cell.trim()));

    let appliedCount = 0;
    setMatrixRows((prev) =>
      prev.map((row, idx) => {
        const cols = lines[idx];
        if (!cols) return row;
        // 숫자 셀만 순서대로(사전, 중간, 사후) 매핑 (앞 열에 이름/코드가 있어도 자동 스킵)
        const numericCells = cols.filter((c) => c === '' || /^\d{1,3}(\.\d+)?$/.test(c));
        if (numericCells.length === 0) return row;
        appliedCount += 1;
        return {
          ...row,
          pre: numericCells[0] ?? row.pre,
          mid: numericCells[1] ?? row.mid,
          post: numericCells[2] ?? row.post,
        };
      }),
    );
    setPasteNotice(
      appliedCount > 0
        ? `엑셀/표 데이터 ${appliedCount}명분의 점수를 매트릭스에 자동 채웠습니다.`
        : '인식 가능한 점수 열을 찾지 못했습니다. (예: 48[Tab]66[Tab]82 형식)',
    );
  };

  const handleSaveMatrixScores = (e: React.FormEvent) => {
    e.preventDefault();
    const entries: Array<{
      learnerId: string;
      phase: DiagnosticPhase;
      domain: DiagnosticDomain;
      score: number;
      cutoffScore: number;
      assessedDate: string;
    }> = [];

    for (const row of matrixRows) {
      const learner = learnerById.get(row.learnerId);
      if (!learner) continue;
      const pairs: Array<[DiagnosticPhase, string]> = [
        ['사전', row.pre],
        ['중간', row.mid],
        ['사후', row.post],
      ];
      for (const [phase, rawVal] of pairs) {
        if (rawVal.trim() === '') continue;
        const num = Number(rawVal);
        if (!Number.isNaN(num)) {
          entries.push({
            learnerId: row.learnerId,
            phase,
            domain: row.domain,
            score: Math.max(0, Math.min(100, num)),
            cutoffScore: learner.cutoffScore,
            assessedDate: matrixDate,
          });
        }
      }
    }

    if (entries.length > 0) {
      onBatchUpsertScores(entries);
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="w-[min(860px,95vw)] max-h-[88dvh] overflow-y-auto rounded-2xl border border-[#DCE5E0] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 id={titleId} className="text-lg font-bold text-[#17211D]">
              소집단 일괄 출석·메모 & 진단 점수 매트릭스
            </h1>
            <p className="mt-0.5 text-xs text-[#4A5A53]">
              방과후 소집단 지도 직후 여러 학생의 기록을 10초 만에 일괄 저장하거나 엑셀 점수를 붙여넣으세요.
            </p>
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

        {/* 모드 전환 바 */}
        <div className="mt-4 inline-flex rounded-xl border border-[#DCE5E0] bg-[#F4F8F6] p-1">
          <button
            type="button"
            onClick={() => setMode('session')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors ${
              mode === 'session'
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-[#4A5A53] hover:text-[#17211D]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            회차별 일괄 출석·1줄 메모
          </button>
          <button
            type="button"
            onClick={() => setMode('scores')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors ${
              mode === 'scores'
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-[#4A5A53] hover:text-[#17211D]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            사전·중간·사후 점수 일괄 매트릭스
          </button>
        </div>

        {mode === 'session' ? (
          <form onSubmit={handleSaveBatchMemos} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2EAE5] bg-[#F8FAF8] p-3.5 sm:grid-cols-4">
              <div>
                <label htmlFor="batch-week" className="block text-xs font-semibold text-[#354A42]">
                  주차
                </label>
                <input
                  id="batch-week"
                  type="number"
                  min={1}
                  max={40}
                  value={weekNumber}
                  onChange={(e) => setWeekNumber(Number(e.target.value))}
                  className="tabular-nums mt-1 min-h-10 w-full rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="batch-date" className="block text-xs font-semibold text-[#354A42]">
                  지도 일자
                </label>
                <input
                  id="batch-date"
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="mt-1 min-h-10 w-full rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="batch-duration" className="block text-xs font-semibold text-[#354A42]">
                  지도 시간(분)
                </label>
                <input
                  id="batch-duration"
                  type="number"
                  min={10}
                  max={180}
                  step={5}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="tabular-nums mt-1 min-h-10 w-full rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="batch-content" className="block text-xs font-semibold text-[#354A42]">
                  공통 학습 내용 (선택 · 모든 참여 학생에 반영)
                </label>
                <input
                  id="batch-content"
                  type="text"
                  placeholder="예: 13주차 기초 연산 검산 활동 및 짝 읽기 연습"
                  value={commonContent}
                  onChange={(e) => setCommonContent(e.target.value)}
                  className="mt-1 min-h-10 w-full rounded-lg border border-[#C6D4CD] bg-white px-3 text-sm"
                />
              </div>
            </div>

            {batchPiiDetected && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
              >
                <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
                입력 내용에 실명 또는 민감정보 패턴이 감지되어 저장 시 자동으로 비식별 치환(Zero-PII)됩니다.
              </div>
            )}

            <div className="space-y-2">
              {rows.map((row, idx) => {
                const learner = learnerById.get(row.learnerId);
                if (!learner) return null;
                return (
                  <div
                    key={row.learnerId}
                    className={`grid grid-cols-1 items-center gap-2.5 rounded-xl border p-3 md:grid-cols-[150px_175px_1fr] ${
                      row.included ? 'border-[#DCE5E0] bg-white' : 'border-slate-200 bg-slate-50 opacity-60'
                    }`}
                  >
                    <label className="flex items-center gap-2 text-xs font-bold text-[#17211D]">
                      <input
                        type="checkbox"
                        checked={row.included}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, included: e.target.checked } : item,
                            ),
                          )
                        }
                        className="h-4 w-4 accent-[#0F766E]"
                      />
                      <span>
                        {showRealNames ? `${learner.realName} (${learner.code})` : learner.code}
                      </span>
                    </label>

                    <div className="flex gap-1">
                      {ATTENDANCE_OPTIONS.map((att) => (
                        <button
                          key={att}
                          type="button"
                          disabled={!row.included}
                          onClick={() =>
                            setRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, attendance: att } : item,
                              ),
                            )
                          }
                          className={`min-h-8 flex-1 rounded-md border text-[11px] font-semibold ${
                            row.attendance === att
                              ? att === '결석'
                                ? 'border-rose-600 bg-rose-600 text-white'
                                : 'border-[#0F766E] bg-[#0F766E] text-white'
                              : 'border-[#C6D4CD] bg-white text-[#354A42]'
                          }`}
                        >
                          {att}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      disabled={!row.included || row.attendance === '결석'}
                      aria-label={`${learner.code} 오늘의 1줄 성취 포인트`}
                      placeholder={`${learner.primaryDomain} 1줄 성취 포인트 (비우면 기본 성실 참여 문구 저장)`}
                      value={row.achievementPoint}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, achievementPoint: e.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-9 w-full rounded-lg border border-[#C6D4CD] px-3 text-xs disabled:bg-slate-100"
                    />
                  </div>
                );
              })}
            </div>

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
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-5 text-xs font-bold text-white hover:bg-[#0D625B]"
              >
                <CalendarCheck className="h-4 w-4" />
                선택 학습자 {rows.filter((r) => r.included).length}명 일괄 저장
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSaveMatrixScores} className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2EAE5] bg-[#F8FAF8] p-3.5">
              <div className="flex items-center gap-2">
                <ClipboardPaste className="h-4 w-4 text-[#0F766E]" />
                <span className="text-xs font-semibold text-[#17211D]">
                  엑셀 점수 빠른 붙여넣기 (사전 / 중간 / 사후 3열)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="matrix-date" className="text-xs font-medium text-[#4A5A53]">
                  진단 기준일
                </label>
                <input
                  id="matrix-date"
                  type="date"
                  value={matrixDate}
                  onChange={(e) => setMatrixDate(e.target.value)}
                  className="min-h-9 rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-xs"
                />
              </div>
              <textarea
                rows={2}
                aria-label="엑셀 점수 붙여넣기 영역"
                placeholder="엑셀에서 사전·중간·사후 3열을 복사해 여기에 Ctrl+V(Cmd+V) 하면 아래 표에 자동 입력됩니다."
                onPaste={handleMatrixPaste}
                className="w-full rounded-lg border border-dashed border-[#9DB8AC] bg-white px-3 py-2 text-xs text-[#354A42]"
              />
              {pasteNotice && (
                <p role="status" className="text-xs font-semibold text-emerald-800">
                  {pasteNotice}
                </p>
              )}
            </div>

            <div className="growth-table-wrapper rounded-xl border border-[#DCE5E0]">
              <table className="text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#EEF5F1] text-xs font-bold text-[#0F5132]">
                    <th className="px-3 py-2.5">학습자</th>
                    <th className="px-3 py-2.5">영역</th>
                    <th className="px-3 py-2.5 text-center">사전 진단</th>
                    <th className="px-3 py-2.5 text-center">중간 진단</th>
                    <th className="px-3 py-2.5 text-center">사후 진단</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F0]">
                  {matrixRows.map((row, idx) => {
                    const learner = learnerById.get(row.learnerId);
                    if (!learner) return null;
                    return (
                      <tr key={row.learnerId}>
                        <th scope="row" className="px-3 py-2 font-semibold text-[#17211D]">
                          {showRealNames ? `${learner.realName} (${learner.code})` : learner.code}
                        </th>
                        <td className="px-3 py-2 text-xs text-[#4A5A53]">{row.domain}</td>
                        {(['pre', 'mid', 'post'] as const).map((field) => (
                          <td key={field} className="px-2 py-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              aria-label={`${learner.code} ${field} 점수`}
                              value={row[field]}
                              onChange={(e) =>
                                setMatrixRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, [field]: e.target.value } : item,
                                  ),
                                )
                              }
                              className="tabular-nums min-h-9 w-20 rounded-lg border border-[#C6D4CD] px-2 text-center text-sm"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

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
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-5 text-xs font-bold text-white hover:bg-[#0D625B]"
              >
                진단 점수 일괄 저장
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
