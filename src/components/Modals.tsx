import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GitMerge,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { triggerTextDownload } from '../services/export/growthHwpxBuilder';
import {
  GEMINI_API_KEY_URL,
  testGeminiApiKey,
} from '../services/gemini/geminiClient';
import { isEncryptedBackupEnvelope } from '../services/privacy/encryptedBackup';
import type {
  DiagnosticDomain,
  LearnerProfile,
  ProgramConfig,
  WorkspaceMergePreview,
} from '../types/growthLog';

const DOMAINS: DiagnosticDomain[] = ['읽기', '쓰기', '셈하기', '국어', '수학', '영어'];

function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onClose]);

  return ref;
}

interface AddLearnerDialogProps {
  open: boolean;
  nextCode: string;
  editingLearner?: LearnerProfile | null;
  onClose: () => void;
  onSubmit: (data: {
    realName: string;
    gradeClass: string;
    primaryDomain: DiagnosticDomain;
    supportDomains: DiagnosticDomain[];
    targetGoal: string;
    cutoffScore: number;
  }) => void;
}

export function AddLearnerDialog({
  open,
  nextCode,
  editingLearner,
  onClose,
  onSubmit,
}: AddLearnerDialogProps) {
  const titleId = useId();
  const dialogRef = useModalDialog(open, onClose);
  const [realName, setRealName] = useState('');
  const [gradeClass, setGradeClass] = useState('');
  const [primaryDomain, setPrimaryDomain] = useState<DiagnosticDomain>('읽기');
  const [extraDomains, setExtraDomains] = useState<DiagnosticDomain[]>([]);
  const [cutoffScore, setCutoffScore] = useState(70);
  const [targetGoal, setTargetGoal] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingLearner) {
      setRealName(editingLearner.realName);
      setGradeClass(editingLearner.gradeClass);
      setPrimaryDomain(editingLearner.primaryDomain);
      setExtraDomains(
        (editingLearner.supportDomains ?? []).filter((d) => d !== editingLearner.primaryDomain),
      );
      setCutoffScore(editingLearner.cutoffScore);
      setTargetGoal(editingLearner.targetGoal);
    } else {
      setRealName('');
      setGradeClass('');
      setPrimaryDomain('읽기');
      setExtraDomains([]);
      setCutoffScore(70);
      setTargetGoal('');
    }
  }, [open, editingLearner]);

  const toggleExtraDomain = (d: DiagnosticDomain) => {
    setExtraDomains((prev) =>
      prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!realName.trim()) return;
    const supportDomains = Array.from(new Set([primaryDomain, ...extraDomains]));
    onSubmit({
      realName,
      gradeClass,
      primaryDomain,
      supportDomains,
      targetGoal,
      cutoffScore,
    });
    onClose();
  };

  const activeCode = editingLearner?.code ?? nextCode;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="w-[min(480px,92vw)] rounded-2xl border border-[#DCE5E0] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              익명 코드: {activeCode}
            </span>
            <h1 id={titleId} className="mt-2 text-lg font-bold text-[#17211D]">
              {editingLearner ? `${activeCode} 프로필 수정` : '새 학습자 등록 (로컬 전용 명단)'}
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

        <p className="mt-2 rounded-lg bg-[#EFF4F1] px-3 py-2 text-xs leading-relaxed text-[#354A42]">
          학생 실명과 학년·반은 이 브라우저의 로컬 저장소(IndexedDB)에만 보관되며, AI 리포트 생성 시에는{' '}
          <strong>{activeCode}</strong> 익명 코드만 전송됩니다.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="learner-real-name" className="block text-sm font-medium text-[#17211D]">
                학생 실명 <span className="text-rose-600">*</span>
              </label>
              <input
                id="learner-real-name"
                name="realName"
                type="text"
                required
                autoFocus
                placeholder="예: 김서준"
                value={realName}
                onChange={(e) => setRealName(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base text-[#17211D]"
              />
            </div>
            <div>
              <label htmlFor="learner-grade-class" className="block text-sm font-medium text-[#17211D]">
                학년·반 (선택)
              </label>
              <input
                id="learner-grade-class"
                name="gradeClass"
                type="text"
                placeholder="예: 3학년 2반"
                value={gradeClass}
                onChange={(e) => setGradeClass(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base text-[#17211D]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="learner-domain" className="block text-sm font-medium text-[#17211D]">
                중점 지도 영역
              </label>
              <select
                id="learner-domain"
                name="primaryDomain"
                value={primaryDomain}
                onChange={(e) => setPrimaryDomain(e.target.value as DiagnosticDomain)}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] bg-white px-3 py-2 text-base text-[#17211D]"
              >
                {DOMAINS.map((domain) => (
                  <option key={domain} value={domain}>
                    {domain}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="learner-cutoff" className="block text-sm font-medium text-[#17211D]">
                도달 기준선 (점)
              </label>
              <input
                id="learner-cutoff"
                name="cutoffScore"
                type="number"
                min={0}
                max={100}
                value={cutoffScore}
                onChange={(e) => setCutoffScore(Number(e.target.value))}
                className="tabular-nums mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base text-[#17211D]"
              />
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-[#354A42]">
              추가 병행 지원 영역 (선택 · 복수 영역 추적)
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {DOMAINS.filter((d) => d !== primaryDomain).map((d) => {
                const checked = extraDomains.includes(d);
                return (
                  <label
                    key={d}
                    className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium ${
                      checked
                        ? 'border-[#0F766E] bg-emerald-50 text-[#0F5132]'
                        : 'border-[#DCE5E0] bg-white text-[#4A5A53]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleExtraDomain(d)}
                      className="h-3.5 w-3.5 accent-[#0F766E]"
                    />
                    {d}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="learner-goal" className="block text-sm font-medium text-[#17211D]">
              학기 성장 목표
            </label>
            <textarea
              id="learner-goal"
              name="targetGoal"
              rows={2}
              placeholder="예: 받아올림·받아내림이 있는 덧셈과 뺄셈을 스스로 검산하며 풀기"
              value={targetGoal}
              onChange={(e) => setTargetGoal(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base text-[#17211D]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-lg border border-[#C6D4CD] px-4 py-2 text-sm font-medium text-[#354A42] hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="min-h-11 rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0D625B]"
            >
              {editingLearner ? '수정 저장' : `${nextCode} 등록`}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

interface SettingsDialogProps {
  open: boolean;
  apiKey: string;
  persistApiKey: boolean;
  programConfig: ProgramConfig;
  onClose: () => void;
  onSaveApiKey: (key: string, persist: boolean) => void;
  onSaveProgramConfig: (cfg: ProgramConfig) => void;
}

export function SettingsDialog({
  open,
  apiKey,
  persistApiKey,
  programConfig,
  onClose,
  onSaveApiKey,
  onSaveProgramConfig,
}: SettingsDialogProps) {
  const titleId = useId();
  const dialogRef = useModalDialog(open, onClose);
  const [localKey, setLocalKey] = useState(apiKey);
  const [localPersist, setLocalPersist] = useState(persistApiKey);
  const [showKey, setShowKey] = useState(false);
  const [cfg, setCfg] = useState<ProgramConfig>(programConfig);
  const [testState, setTestState] = useState<
    | { status: 'idle' }
    | { status: 'testing' }
    | { status: 'success'; message: string; replyPreview?: string }
    | { status: 'error'; message: string }
  >({ status: 'idle' });
  const testRequestIdRef = useRef(0);

  useEffect(() => {
    if (open) {
      setLocalKey(apiKey);
      setLocalPersist(persistApiKey);
      setCfg(programConfig);
      testRequestIdRef.current += 1;
      setTestState({ status: 'idle' });
    }
  }, [open, apiKey, persistApiKey, programConfig]);

  const handleKeyChange = (nextKey: string) => {
    setLocalKey(nextKey);
    testRequestIdRef.current += 1;
    setTestState({ status: 'idle' });
  };

  const handleTestApiKey = async () => {
    const reqId = ++testRequestIdRef.current;
    setTestState({ status: 'testing' });
    const result = await testGeminiApiKey(localKey);
    if (testRequestIdRef.current !== reqId) return;
    if (result.ok) {
      setTestState({
        status: 'success',
        message: result.message,
        replyPreview: result.replyPreview,
      });
    } else {
      setTestState({
        status: 'error',
        message: result.message,
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(localKey, localPersist);
    onSaveProgramConfig(cfg);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="w-[min(560px,94vw)] rounded-2xl border border-[#DCE5E0] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
              <KeyRound className="h-3.5 w-3.5" />
              BYOK · gemini-3.5-flash-lite
            </span>
            <h1 id={titleId} className="mt-2 text-lg font-bold text-[#17211D]">
              API 키 및 두드림학교 프로그램 설정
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          <fieldset className="rounded-xl border border-[#DCE5E0] bg-[#F8FAF8] p-4">
            <legend className="px-1 text-sm font-semibold text-[#0F766E]">
              Google AI Studio API 키 (BYOK)
            </legend>
            <div className="mt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="gemini-api-key" className="block text-sm font-medium text-[#17211D]">
                  Gemini API Key
                </label>
                <a
                  href={GEMINI_API_KEY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-[#0F766E] underline decoration-[#0F766E]/40 underline-offset-2 transition-colors hover:bg-teal-50 hover:text-[#0B5A54]"
                >
                  Google AI Studio에서 API 키 발급받기
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <input
                  id="gemini-api-key"
                  name="apiKey"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="AIzaSy..."
                  value={localKey}
                  onChange={(e) => handleKeyChange(e.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#C6D4CD] bg-white px-3 py-2 text-base text-[#17211D]"
                />
                <button
                  type="button"
                  aria-pressed={showKey}
                  aria-label={showKey ? 'API 키 숨기기' : 'API 키 보기'}
                  onClick={() => setShowKey((prev) => !prev)}
                  className="min-h-11 rounded-lg border border-[#C6D4CD] bg-white px-3 text-[#354A42] hover:bg-slate-50"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleTestApiKey}
                  disabled={!localKey.trim() || testState.status === 'testing'}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-3.5 py-2 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-teal-50 disabled:cursor-not-allowed disabled:border-[#C6D4CD] disabled:text-[#8A9A93] disabled:hover:bg-white"
                >
                  {testState.status === 'testing' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      테스트 중...
                    </>
                  ) : (
                    <>
                      <Zap className="h-4 w-4" aria-hidden="true" />
                      연결 테스트
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-[#54655E]">
                API 키를 발급받아 붙여넣은 뒤 <strong className="font-semibold text-[#17211D]">연결 테스트</strong>로 정상 작동 여부를 바로 확인할 수 있습니다.
              </p>
              <div aria-live="polite" className="mt-2">
                {testState.status === 'success' && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{testState.message}</p>
                      {testState.replyPreview && (
                        <p className="mt-0.5 text-[11px] text-emerald-800/90">
                          테스트 응답: <code className="rounded bg-white/80 px-1 py-0.5">{testState.replyPreview}</code>
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {testState.status === 'error' && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <p className="font-medium leading-relaxed">{testState.message}</p>
                  </div>
                )}
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  id="persist-api-key"
                  type="checkbox"
                  checked={localPersist}
                  onChange={(e) => setLocalPersist(e.target.checked)}
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <label htmlFor="persist-api-key" className="text-xs text-[#4A5A53]">
                  이 브라우저(localStorage)에 키 기억하기 (미체크 시 탭 종료 후 자동 삭제)
                </label>
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-xl border border-[#DCE5E0] p-4">
            <legend className="px-1 text-sm font-semibold text-[#17211D]">
              두드림학교 / 기초학력 프로그램 기본 정보
            </legend>
            <div>
              <label htmlFor="cfg-program-name" className="block text-sm font-medium text-[#17211D]">
                프로그램명 (보고서 제목 반영)
              </label>
              <input
                id="cfg-program-name"
                type="text"
                required
                value={cfg.programName}
                onChange={(e) => setCfg({ ...cfg, programName: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cfg-school-name" className="block text-sm font-medium text-[#17211D]">
                  학교명
                </label>
                <input
                  id="cfg-school-name"
                  type="text"
                  required
                  value={cfg.schoolName}
                  onChange={(e) => setCfg({ ...cfg, schoolName: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base"
                />
              </div>
              <div>
                <label htmlFor="cfg-semester" className="block text-sm font-medium text-[#17211D]">
                  운영 학기
                </label>
                <input
                  id="cfg-semester"
                  type="text"
                  required
                  value={cfg.semester}
                  onChange={(e) => setCfg({ ...cfg, semester: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cfg-instructor" className="block text-sm font-medium text-[#17211D]">
                  지도교사 / 작성자 표기
                </label>
                <input
                  id="cfg-instructor"
                  type="text"
                  required
                  value={cfg.instructorName}
                  onChange={(e) => setCfg({ ...cfg, instructorName: e.target.value })}
                  className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base"
                />
              </div>
              <div>
                <label htmlFor="cfg-target-sessions" className="block text-sm font-medium text-[#17211D]">
                  1인당 목표 지도 회차
                </label>
                <input
                  id="cfg-target-sessions"
                  type="number"
                  min={1}
                  max={60}
                  value={cfg.targetSessionsPerLearner}
                  onChange={(e) =>
                    setCfg({ ...cfg, targetSessionsPerLearner: Number(e.target.value) })
                  }
                  className="tabular-nums mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 py-2 text-base"
                />
              </div>
            </div>
          </fieldset>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-lg border border-[#C6D4CD] px-4 py-2 text-sm font-medium text-[#354A42] hover:bg-slate-50"
            >
              닫기
            </button>
            <button
              type="submit"
              className="min-h-11 rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0D625B]"
            >
              설정 저장
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

interface BackupDialogProps {
  open: boolean;
  onClose: () => void;
  onExport: (
    password: string,
    useEncryption: boolean,
  ) => Promise<{ fileName: string; content: string }>;
  onPreviewMerge: (rawJsonText: string, password?: string) => Promise<WorkspaceMergePreview>;
  onImport: (
    rawJsonText: string,
    password: string | undefined,
    mode: 'replace' | 'merge',
  ) => Promise<void>;
}

export function BackupDialog({
  open,
  onClose,
  onExport,
  onPreviewMerge,
  onImport,
}: BackupDialogProps) {
  const titleId = useId();
  const dialogRef = useModalDialog(open, onClose);
  const [useEncryption, setUseEncryption] = useState(true);
  const [exportPassword, setExportPassword] = useState('');
  const [importFileText, setImportFileText] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState<string>('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [importPassword, setImportPassword] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [mergePreview, setMergePreview] = useState<WorkspaceMergePreview | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const { fileName, content } = await onExport(exportPassword, useEncryption);
      triggerTextDownload(content, fileName, 'application/json;charset=utf-8');
      setFeedback({
        type: 'ok',
        text: useEncryption
          ? `AES-GCM 256bit 암호화 백업(${fileName})이 저장되었습니다.`
          : `일반 JSON 백업(${fileName})이 저장되었습니다.`,
      });
      setExportPassword('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '백업 생성에 실패했습니다.',
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    setMergePreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportFileText(text);
    setImportFileName(file.name);
    try {
      const parsed = JSON.parse(text);
      const encrypted = isEncryptedBackupEnvelope(parsed);
      setNeedsPassword(encrypted);
      if (!encrypted) {
        const preview = await onPreviewMerge(text);
        setMergePreview(preview);
      }
    } catch {
      setNeedsPassword(false);
    }
  };

  const handleCheckMergePreview = async () => {
    if (!importFileText) return;
    setFeedback(null);
    try {
      const preview = await onPreviewMerge(importFileText, importPassword);
      setMergePreview(preview);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '병합 미리보기에 실패했습니다.',
      });
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFileText) return;
    setFeedback(null);
    try {
      await onImport(importFileText, importPassword, importMode);
      setImportFileText(null);
      setImportFileName('');
      setImportPassword('');
      setMergePreview(null);
      onClose();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '백업 복원에 실패했습니다.',
      });
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="w-[min(580px,94vw)] max-h-[88dvh] overflow-y-auto rounded-2xl border border-[#DCE5E0] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <Lock className="h-3.5 w-3.5" />
              Web Crypto AES-GCM 256-bit · 팀 스마트 병합 지원
            </span>
            <h1 id={titleId} className="mt-2 text-lg font-bold text-[#17211D]">
              암호화 백업 내보내기 · 복원 & 팀 협업 병합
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

        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-3 rounded-lg px-3 py-2 text-sm ${
              feedback.type === 'ok'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-4 space-y-5">
          <form
            onSubmit={handleExport}
            className="space-y-3 rounded-xl border border-[#DCE5E0] bg-[#F8FAF8] p-4"
          >
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#17211D]">
              <Download className="h-4 w-4 text-[#0F766E]" />
              1. 현재 학기 누적 데이터 백업 / 튜터 기록 내보내기
            </h2>
            <div className="flex items-center gap-2">
              <input
                id="backup-use-encryption"
                type="checkbox"
                checked={useEncryption}
                onChange={(e) => setUseEncryption(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
              <label htmlFor="backup-use-encryption" className="text-sm text-[#17211D]">
                비밀번호 기반 AES-GCM 암호화 적용 (권장)
              </label>
            </div>
            {useEncryption && (
              <div>
                <label htmlFor="export-password" className="block text-xs font-medium text-[#4A5A53]">
                  암호화 비밀번호 (최소 4자)
                </label>
                <input
                  id="export-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={4}
                  placeholder="백업 복원·병합 시 사용할 비밀번호 입력"
                  value={exportPassword}
                  onChange={(e) => setExportPassword(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] bg-white px-3 py-2 text-base"
                />
              </div>
            )}
            <button
              type="submit"
              className="min-h-11 w-full rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D625B]"
            >
              {useEncryption ? '암호화 백업 JSON 다운로드' : '일반 JSON 백업 다운로드'}
            </button>
          </form>

          <form
            onSubmit={handleImport}
            className="space-y-3 rounded-xl border border-[#DCE5E0] p-4"
          >
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#17211D]">
              <Upload className="h-4 w-4 text-[#0F766E]" />
              2. 백업 복원 또는 튜터·동료 교사 기록 스마트 병합
            </h2>

            <fieldset className="flex gap-2">
              <legend className="sr-only">불러오기 방식</legend>
              <label
                className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold ${
                  importMode === 'merge'
                    ? 'border-[#0F766E] bg-emerald-50 text-[#0F5132]'
                    : 'border-[#DCE5E0] bg-white text-[#4A5A53]'
                }`}
              >
                <input
                  type="radio"
                  name="importMode"
                  value="merge"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="sr-only"
                />
                <GitMerge className="h-3.5 w-3.5" />
                스마트 병합 (팀 협업·중복 제거)
              </label>
              <label
                className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold ${
                  importMode === 'replace'
                    ? 'border-amber-500 bg-amber-50 text-amber-950'
                    : 'border-[#DCE5E0] bg-white text-[#4A5A53]'
                }`}
              >
                <input
                  type="radio"
                  name="importMode"
                  value="replace"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="sr-only"
                />
                전체 덮어쓰기 (복원)
              </label>
            </fieldset>

            <div>
              <label htmlFor="backup-file-input" className="block text-xs font-medium text-[#4A5A53]">
                백업 JSON 파일 선택
              </label>
              <input
                id="backup-file-input"
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="mt-1 block w-full text-sm text-[#354A42] file:mr-3 file:rounded-lg file:border-0 file:bg-[#EFF4F1] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#0F766E] hover:file:bg-emerald-100"
              />
              {importFileName && (
                <p className="mt-1 text-xs text-[#4A5A53]">
                  선택됨: <strong>{importFileName}</strong>{' '}
                  {needsPassword ? '(AES-GCM 암호화 파일)' : '(일반 JSON 파일)'}
                </p>
              )}
            </div>

            {needsPassword && (
              <div>
                <label htmlFor="import-password" className="block text-xs font-medium text-[#4A5A53]">
                  복호화 비밀번호
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="import-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    placeholder="백업 시 설정한 비밀번호 입력"
                    value={importPassword}
                    onChange={(e) => setImportPassword(e.target.value)}
                    className="min-h-11 flex-1 rounded-lg border border-[#C6D4CD] px-3 py-2 text-base"
                  />
                  {importMode === 'merge' && (
                    <button
                      type="button"
                      onClick={() => void handleCheckMergePreview()}
                      className="min-h-11 rounded-lg border border-[#C6D4CD] bg-[#F7FAF8] px-3 text-xs font-semibold text-[#0F5132] hover:bg-emerald-50"
                    >
                      미리보기
                    </button>
                  )}
                </div>
              </div>
            )}

            {importMode === 'merge' && mergePreview && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-950">
                <div className="font-bold">스마트 병합 미리보기 ({mergePreview.incomingSemesterLabel})</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  <li>
                    기존 학습자 매칭 {mergePreview.matchedLearnerCount}명 / 신규 추가{' '}
                    {mergePreview.newLearnerCount}명
                  </li>
                  <li>
                    신규 주간 메모 +{mergePreview.newMemoCount}건 (중복 자동 제외{' '}
                    {mergePreview.duplicateMemoSkippedCount}건)
                  </li>
                  <li>
                    진단 점수 신규 +{mergePreview.newScoreCount}건 / 최신 갱신{' '}
                    {mergePreview.updatedScoreCount}건
                  </li>
                </ul>
              </div>
            )}

            <button
              type="submit"
              disabled={!importFileText}
              className="min-h-11 w-full rounded-lg border border-[#0F766E] px-4 py-2 text-sm font-semibold text-[#0F766E] hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {importMode === 'merge' ? '현재 학기에 스마트 병합 실행' : '선택한 백업으로 전체 복원'}
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
