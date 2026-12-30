import { useEffect, useId, useRef, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { OutboundPayloadAuditReport, PrivacySettings } from '../types/growthLog';

interface PrivacyAuditDialogProps {
  open: boolean;
  actionLabel: string;
  auditReport: OutboundPayloadAuditReport | null;
  privacySettings: PrivacySettings;
  onUpdatePrivacySettings: (next: PrivacySettings) => void;
  onCancel: () => void;
  onConfirmSend: () => void;
}

export function PrivacyAuditDialog({
  open,
  actionLabel,
  auditReport,
  privacySettings,
  onUpdatePrivacySettings,
  onCancel,
  onConfirmSend,
}: PrivacyAuditDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [newTerm, setNewTerm] = useState('');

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
      onCancel();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onCancel]);

  const handleAddCustomTerm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTerm.trim();
    if (trimmed.length < 2) return;
    if (!privacySettings.customBlockedTerms.includes(trimmed)) {
      onUpdatePrivacySettings({
        ...privacySettings,
        customBlockedTerms: [...privacySettings.customBlockedTerms, trimmed],
      });
    }
    setNewTerm('');
  };

  const handleRemoveCustomTerm = (term: string) => {
    onUpdatePrivacySettings({
      ...privacySettings,
      customBlockedTerms: privacySettings.customBlockedTerms.filter((t) => t !== term),
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="w-[min(780px,95vw)] max-h-[88dvh] overflow-y-auto rounded-2xl border border-[#DCE5E0] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
              <ShieldCheck className="h-3.5 w-3.5" />
              Strict Zero-PII v2 · API 전송 직전 감사
            </span>
            <h1 id={titleId} className="mt-2 text-lg font-bold text-[#17211D]">
              익명 페이로드 전송 전 최종 검증 ({actionLabel})
            </h1>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="닫기"
            className="rounded-lg p-2 text-[#4A5A53] hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {auditReport && (
          <>
            {/* 4대 자동 감사 지표 */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div
                className={`rounded-xl border p-3 text-center ${
                  auditReport.realNameLeakCount === 0
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-rose-300 bg-rose-50'
                }`}
              >
                <div className="text-[11px] font-medium text-[#4A5A53]">학생 실명 검출</div>
                <div className="tabular-nums mt-1 text-lg font-extrabold text-emerald-900">
                  {auditReport.realNameLeakCount}건
                </div>
              </div>
              <div
                className={`rounded-xl border p-3 text-center ${
                  auditReport.gradeClassLeakCount === 0
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-rose-300 bg-rose-50'
                }`}
              >
                <div className="text-[11px] font-medium text-[#4A5A53]">학년·반 검출</div>
                <div className="tabular-nums mt-1 text-lg font-extrabold text-emerald-900">
                  {auditReport.gradeClassLeakCount}건
                </div>
              </div>
              <div
                className={`rounded-xl border p-3 text-center ${
                  auditReport.piiFindingCount === 0
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-rose-300 bg-rose-50'
                }`}
              >
                <div className="text-[11px] font-medium text-[#4A5A53]">연락처·주소·민감어</div>
                <div className="tabular-nums mt-1 text-lg font-extrabold text-emerald-900">
                  {auditReport.piiFindingCount}건
                </div>
              </div>
              <div className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF8] p-3 text-center">
                <div className="text-[11px] font-medium text-[#4A5A53]">예상 입력 토큰</div>
                <div className="tabular-nums mt-1 text-lg font-extrabold text-[#17211D]">
                  ~{auditReport.estimatedTokens.toLocaleString()}
                </div>
              </div>
            </div>

            {auditReport.isClean ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                Zero-PII 전수 검사 통과: 학생 실명·학년반·연락처·주소·외부기관명·커스텀 지정어가 0건입니다. (`store: false` 비저장 전송)
              </div>
            ) : (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-950"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <strong>민감 항목이 감지되었습니다:</strong> {auditReport.leakedItems.join(', ')}
                </div>
              </div>
            )}

            {/* 교사 커스텀 비식별 단어장 빠른 추가 */}
            <div className="mt-4 rounded-xl border border-[#E2EAE5] bg-[#F9FBF9] p-3.5">
              <div className="text-xs font-bold text-[#17211D]">
                교사 커스텀 비식별 단어장 (또래 친구 이름·지역 병원·아파트명 즉시 차단)
              </div>
              <form onSubmit={handleAddCustomTerm} className="mt-2 flex gap-2">
                <input
                  type="text"
                  placeholder="예: 민수, 한빛아파트, OO아동센터"
                  value={newTerm}
                  onChange={(e) => setNewTerm(e.target.value)}
                  className="min-h-9 flex-1 rounded-lg border border-[#C6D4CD] bg-white px-3 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0F766E] bg-white px-3 text-xs font-bold text-[#0F766E] hover:bg-emerald-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  차단어 추가
                </button>
              </form>
              {privacySettings.customBlockedTerms.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {privacySettings.customBlockedTerms.map((term) => (
                    <span
                      key={term}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F5132]"
                    >
                      {term}
                      <button
                        type="button"
                        aria-label={`${term} 제거`}
                        onClick={() => handleRemoveCustomTerm(term)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* 실제 전송될 익명 JSON 페이로드 실물 미리보기 */}
            <div className="mt-4">
              <div className="text-xs font-bold text-[#354A42]">
                Gemini API로 실제 전송될 100% 익명화 JSON 페이로드 미리보기
              </div>
              <pre className="mt-1.5 max-h-56 overflow-auto rounded-xl border border-[#DCE5E0] bg-[#141E1A] p-3.5 font-mono text-[11px] leading-relaxed text-emerald-100">
                {auditReport.serializedPayload}
              </pre>
            </div>
          </>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF3F0] pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#4A5A53]">
            <input
              type="checkbox"
              checked={!privacySettings.requireAuditBeforeApiSend}
              onChange={(e) =>
                onUpdatePrivacySettings({
                  ...privacySettings,
                  requireAuditBeforeApiSend: !e.target.checked,
                })
              }
              className="h-4 w-4 accent-[#0F766E]"
            />
            다음부터는 감사 창 없이 자동 검증 후 바로 전송
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-10 rounded-lg border border-[#C6D4CD] px-4 text-xs font-semibold text-[#354A42]"
            >
              취소
            </button>
            <button
              type="button"
              disabled={!auditReport?.isClean}
              onClick={onConfirmSend}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-5 text-xs font-bold text-white hover:bg-[#0D625B] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              익명 검증 완료 · Gemini AI 전송
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
