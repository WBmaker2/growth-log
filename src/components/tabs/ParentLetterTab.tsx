import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Download,
  Globe,
  Heart,
  Mail,
  MessageSquareText,
  Pencil,
  Printer,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { findStigmaTerms } from '../../schemas/growthSchemas';
import {
  buildCombinedParentLettersHwpx,
  buildParentLettersZipBundle,
  buildSingleParentLetterHwpx,
  triggerBinaryDownload,
} from '../../services/export/growthHwpxBuilder';
import { HWPX_MIMETYPE } from '../../services/export/templates/containerXml';
import { sanitizeFileName } from '../../services/export/templates/xmlUtils';
import { BILINGUAL_LANGUAGES } from '../../services/gemini/bilingualLetterService';
import { LETTER_TONE_META } from '../../services/gemini/growthReportPipeline';
import { hydrateStudentNameLocally } from '../../services/privacy/learnerAnonymizer';
import { buildMobileNoticeSummary } from '../../services/stats/earlyWarningEngine';
import type {
  BilingualLanguageCode,
  GrowthReportPackage,
  HwpxLetterExportOptions,
  LearnerProfile,
  ParentLetterDraft,
  ParentLetterTone,
  ProgramConfig,
} from '../../types/growthLog';

const TONE_OPTIONS: ParentLetterTone[] = ['warm_elementary', 'calm_upper', 'formal_notice'];
const BILINGUAL_CODES: BilingualLanguageCode[] = ['vi', 'zh-CN', 'en', 'ja', 'ru', 'mn', 'tl'];

interface ParentLetterTabProps {
  reportPackage: GrowthReportPackage | null;
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  showRealNames: boolean;
  isGenerating: boolean;
  regeneratingCode: string | null;
  translatingCode: string | null;
  onUpdateLetter: (learnerCode: string, next: ParentLetterDraft) => void;
  onRegenerateSingleLetter: (
    learnerCode: string,
    tone: ParentLetterTone,
    extraRequest?: string,
  ) => void;
  onTranslateBilingual: (
    learnerCode: string,
    languageCode: BilingualLanguageCode | 'NONE',
  ) => void;
  onGenerateWithGemini: () => void;
  onGenerateOfflineDraft: () => void;
}

export function ParentLetterTab({
  reportPackage,
  programConfig,
  learners,
  showRealNames,
  isGenerating,
  regeneratingCode,
  translatingCode,
  onUpdateLetter,
  onRegenerateSingleLetter,
  onTranslateBilingual,
  onGenerateWithGemini,
  onGenerateOfflineDraft,
}: ParentLetterTabProps) {
  const [activeCode, setActiveCode] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [selectedTone, setSelectedTone] = useState<ParentLetterTone>('warm_elementary');
  const [selectedLang, setSelectedLang] = useState<BilingualLanguageCode>('vi');
  const [extraRequest, setExtraRequest] = useState('');
  const [copiedMobile, setCopiedMobile] = useState(false);
  const [hwpxOpts, setHwpxOpts] = useState<HwpxLetterExportOptions>({
    includeChart: true,
    includeParentReplyBox: true,
  });

  useEffect(() => {
    if (reportPackage?.parentLetters.length && !activeCode) {
      setActiveCode(reportPackage.parentLetters[0].learnerCode);
    }
  }, [activeCode, reportPackage]);

  const learnerByCode = useMemo(
    () => new Map(learners.map((l) => [l.code, l])),
    [learners],
  );

  const statByCode = useMemo(
    () =>
      new Map(
        (reportPackage?.verifiedStats.learnerStats ?? []).map((s) => [s.learnerCode, s]),
      ),
    [reportPackage],
  );

  if (!reportPackage || reportPackage.parentLetters.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-[#B7C9C0] bg-white px-6 py-14 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Mail className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-lg font-bold text-[#17211D]">
          학부모용 개별 성장 편지가 아직 생성되지 않았습니다
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#4A5A53]">
          낙인적 표현 없이 매주 관찰된 작은 성취 순간과 가정 내 5분 격려 팁을 담아, 브라우저 로컬에서만 학생 실명을 결합해 개별 <code>.hwpx</code>로 출력합니다.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            disabled={isGenerating}
            onClick={onGenerateWithGemini}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#0D625B] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            Gemini 3.5 Flash-Lite로 성장 편지 생성
          </button>
          <button
            type="button"
            disabled={isGenerating}
            onClick={onGenerateOfflineDraft}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0F766E] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F766E] hover:bg-emerald-50 disabled:opacity-50"
          >
            오프라인 초안 즉시 완성
          </button>
        </div>
      </section>
    );
  }

  const activeLetter =
    reportPackage.parentLetters.find((l) => l.learnerCode === activeCode) ??
    reportPackage.parentLetters[0];
  const activeLearner = learnerByCode.get(activeLetter.learnerCode);
  const activeStat = statByCode.get(activeLetter.learnerCode);

  const localDisplayName = activeLearner?.realName || activeLetter.learnerCode;
  const hydrate = (text: string) =>
    hydrateStudentNameLocally(text, showRealNames ? localDisplayName : activeLetter.learnerCode);

  const combinedTextForStigmaCheck = [
    activeLetter.greeting,
    activeLetter.openingMessage,
    ...activeLetter.observedMoments,
    activeLetter.semesterProgressSummary,
    activeLetter.homeEncouragementTip,
    activeLetter.closingMessage,
  ].join(' ');
  const stigmaHits = findStigmaTerms(combinedTextForStigmaCheck);

  const handleCopyMobileNotice = async () => {
    const studentNameForNotice = activeLearner?.realName || activeLetter.learnerCode;
    const summary = buildMobileNoticeSummary({
      studentName: studentNameForNotice,
      schoolName: programConfig.schoolName,
      semester: programConfig.semester,
      domain: activeLearner?.primaryDomain ?? activeStat?.primaryDomain ?? '기초학력',
      attendanceSummary: activeStat
        ? `총 ${activeStat.attendedSessions + activeStat.lateSessions}회 참여 (출석률 ${activeStat.attendanceRate}%)`
        : '성실히 참여',
      topMoment: hydrateStudentNameLocally(
        activeLetter.observedMoments[0] ?? '스스로 문제를 해결하는 자신감이 자람',
        studentNameForNotice,
      ),
      homeTip: hydrateStudentNameLocally(activeLetter.homeEncouragementTip, studentNameForNotice),
    });
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedMobile(true);
      window.setTimeout(() => setCopiedMobile(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadSingle = async () => {
    if (!activeLearner) return;
    setBusyAction('single');
    try {
      const bytes = await buildSingleParentLetterHwpx({
        letter: activeLetter,
        learner: activeLearner,
        stat: activeStat,
        programConfig,
        dateStamp: reportPackage.generatedAt.slice(0, 10),
        exportOptions: hwpxOpts,
      });
      const langSuffix = activeLetter.bilingualTranslation
        ? `_${activeLetter.bilingualTranslation.languageCode}`
        : '';
      const fileName = `${sanitizeFileName(activeLearner.realName)}_학부모_성장편지${langSuffix}.hwpx`;
      triggerBinaryDownload(bytes, fileName, HWPX_MIMETYPE);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadCombined = async () => {
    setBusyAction('combined');
    try {
      const bytes = await buildCombinedParentLettersHwpx(
        reportPackage,
        learners,
        programConfig,
        hwpxOpts,
      );
      triggerBinaryDownload(
        bytes,
        `학부모용_개별_성장편지_모음_${reportPackage.generatedAt.slice(0, 10)}.hwpx`,
        HWPX_MIMETYPE,
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadZip = async () => {
    setBusyAction('zip');
    try {
      const bytes = await buildParentLettersZipBundle(
        reportPackage,
        learners,
        programConfig,
        hwpxOpts,
      );
      triggerBinaryDownload(
        bytes,
        `학부모_개별_성장편지_일괄_${reportPackage.generatedAt.slice(0, 10)}.zip`,
        'application/zip',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const isRegeneratingActive = regeneratingCode === activeLetter.learnerCode;
  const isTranslatingActive = translatingCode === activeLetter.learnerCode;
  const bilingual = activeLetter.bilingualTranslation;

  return (
    <div className="space-y-4">
      {/* 상단 툴바 & HWPX/어조/다문화 번역 옵션 */}
      <div className="no-print space-y-3 rounded-2xl border border-[#DCE5E0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                stigmaHits.length === 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {stigmaHits.length === 0
                ? '강점 중심 화법 · 낙인 표현 0건 검증 통과'
                : `주의 표현 감지: ${stigmaHits.join(', ')}`}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-[#4A5A53]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
              실명 결합은 .hwpx 출력 시 로컬에서만 실행
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMobileNotice()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
            >
              {copiedMobile ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  알림장 5줄 복사됨
                </>
              ) : (
                <>
                  <MessageSquareText className="h-3.5 w-3.5" />
                  알림장·e알리미 5줄 복사
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              {isEditing ? '편집 완료' : '문구 편집'}
            </button>
            <button
              type="button"
              disabled={busyAction !== null || !activeLearner}
              onClick={handleDownloadSingle}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-emerald-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              현재 학생 .hwpx
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadCombined}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              전체 모음 .hwpx
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadZip}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#0D625B] disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              {busyAction === 'zip' ? 'ZIP 생성 중...' : '일괄 ZIP'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-white px-3 py-1.5 text-xs font-semibold text-[#354A42] hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              인쇄
            </button>
          </div>
        </div>

        {/* 편지 .hwpx 옵션 & 개별 편지 톤별 부분 재생성 바 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF3F0] pt-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#354A42]">
            <span className="font-bold text-[#0F5132]">편지 .hwpx 옵션:</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={hwpxOpts.includeChart}
                onChange={(e) => setHwpxOpts((o) => ({ ...o, includeChart: e.target.checked }))}
                className="h-4 w-4 accent-[#0F766E]"
              />
              개별 성장 차트 이미지 삽입
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={hwpxOpts.includeParentReplyBox}
                onChange={(e) =>
                  setHwpxOpts((o) => ({ ...o, includeParentReplyBox: e.target.checked }))
                }
                className="h-4 w-4 accent-[#0F766E]"
              />
              하단 가정 응원 회신란(절취선) 포함
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="편지 어조 선택"
              value={selectedTone}
              onChange={(e) => setSelectedTone(e.target.value as ParentLetterTone)}
              className="min-h-9 rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-xs font-medium text-[#17211D]"
            >
              {TONE_OPTIONS.map((tone) => (
                <option key={tone} value={tone}>
                  {LETTER_TONE_META[tone].label}
                </option>
              ))}
            </select>
            <input
              type="text"
              aria-label="개별 편지 재생성 추가 요청"
              placeholder="추가 요청 (예: 발표 자신감 강조)"
              value={extraRequest}
              onChange={(e) => setExtraRequest(e.target.value)}
              className="min-h-9 w-44 rounded-lg border border-[#C6D4CD] px-2.5 text-xs"
            />
            <button
              type="button"
              disabled={isRegeneratingActive || isGenerating}
              onClick={() =>
                onRegenerateSingleLetter(activeLetter.learnerCode, selectedTone, extraRequest)
              }
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRegeneratingActive ? 'animate-spin' : ''}`} />
              {isRegeneratingActive ? '재생성 중...' : '이 학생 편지만 재생성'}
            </button>
          </div>
        </div>

        {/* 다문화 가정 이중언어 번역 바 (7개국어) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF3F0] pt-3">
          <div className="flex items-center gap-2 text-xs">
            <Globe className="h-4 w-4 text-[#0F766E]" />
            <span className="font-bold text-[#0F5132]">다문화 가정 이중언어 병기 (7개 언어):</span>
            {bilingual && (
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-900 border border-teal-200">
                현재 적용: {bilingual.languageLabel}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="다문화 번역 언어 선택"
              value={selectedLang}
              onChange={(e) => setSelectedLang(e.target.value as BilingualLanguageCode)}
              className="min-h-9 rounded-lg border border-[#C6D4CD] bg-white px-2.5 text-xs font-medium text-[#17211D]"
            >
              {BILINGUAL_CODES.map((code) => (
                <option key={code} value={code}>
                  {BILINGUAL_LANGUAGES[code].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isTranslatingActive}
              onClick={() => onTranslateBilingual(activeLetter.learnerCode, selectedLang)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 text-xs font-bold text-teal-950 hover:bg-teal-100 disabled:opacity-50"
            >
              <Globe className="h-3.5 w-3.5" />
              {isTranslatingActive ? '번역 중...' : '이중언어 번역 병기'}
            </button>
            {bilingual && (
              <button
                type="button"
                onClick={() => onTranslateBilingual(activeLetter.learnerCode, 'NONE')}
                className="min-h-9 rounded-lg border border-[#DCE5E0] bg-white px-2.5 text-xs font-semibold text-[#4A5A53] hover:bg-slate-50"
              >
                한국어만 보기
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 학생 선택 칩 바 */}
      <div className="no-print flex flex-wrap gap-2">
        {reportPackage.parentLetters.map((letter) => {
          const learner = learnerByCode.get(letter.learnerCode);
          const isSelected = letter.learnerCode === activeLetter.learnerCode;
          return (
            <button
              key={letter.learnerCode}
              type="button"
              onClick={() => setActiveCode(letter.learnerCode)}
              className={`min-h-10 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-[#0F766E] bg-[#0F766E] text-white shadow-xs'
                  : 'border-[#DCE5E0] bg-white text-[#354A42] hover:bg-[#F3F8F5]'
              }`}
            >
              {showRealNames && learner
                ? `${learner.realName} (${learner.code})`
                : `${letter.learnerCode}${learner ? ` · ${learner.primaryDomain}` : ''}`}
              {letter.bilingualTranslation ? ` [${letter.bilingualTranslation.languageCode}]` : ''}
            </button>
          );
        })}
      </div>

      {/* 따뜻한 학부모 성장 편지 A4 카드 */}
      <article className="a4-sheet mx-auto max-w-3xl rounded-2xl border border-[#E5DEC9] bg-[#FFFEFA] p-8 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE3CE] pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/80 px-3 py-0.5 text-xs font-bold text-amber-900">
              <Heart className="h-3.5 w-3.5" />
              {programConfig.semester} 기초학력 성장 편지
              {bilingual ? ` · ${bilingual.languageLabel}` : ''}
            </span>
            <h2 className="mt-2 text-xl font-bold text-[#1C2A24]">
              {showRealNames && activeLearner
                ? `${activeLearner.gradeClass ? `${activeLearner.gradeClass} ` : ''}${activeLearner.realName} 학생 가정통신`
                : `${activeLetter.learnerCode} 학생 가정통신 (.hwpx 출력 시 실명 자동 결합)`}
            </h2>
          </div>
          <div className="text-right text-xs text-[#5A6760]">
            <div className="font-semibold text-[#1C2A24]">{programConfig.schoolName}</div>
            <div>{programConfig.programName}</div>
          </div>
        </div>

        {/* 한 학기 참여 요약 미니 배지 */}
        {activeStat && (
          <div className="mt-5 grid grid-cols-3 gap-2.5 rounded-xl border border-[#E7E3D5] bg-[#FBF8EE] p-3.5 text-center">
            <div>
              <div className="text-[11px] font-medium text-[#6B6350]">중점 성장 영역</div>
              <div className="mt-0.5 text-sm font-bold text-[#1C2A24]">
                {activeStat.primaryDomain}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[#6B6350]">한 학기 참여</div>
              <div className="tabular-nums mt-0.5 text-sm font-bold text-[#0F766E]">
                {activeStat.attendedSessions + activeStat.lateSessions}회 (출석률{' '}
                {activeStat.attendanceRate}%)
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[#6B6350]">진단 성장 추이</div>
              <div className="tabular-nums mt-0.5 text-sm font-bold text-emerald-700">
                {activeStat.preScore !== null && activeStat.postScore !== null
                  ? `${activeStat.preScore}점 → ${activeStat.postScore}점`
                  : '꾸준한 성장'}
              </div>
            </div>
          </div>
        )}

        {isEditing ? (
          <div className="mt-6 space-y-4">
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              편집 시 학생 실명 자리는 <code>{'{{STUDENT_NAME}}'}</code>으로 유지하시면 `.hwpx` 출력 시 자동으로 실명이 안전하게 결합됩니다.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#354A42]">인사말</label>
              <input
                type="text"
                value={activeLetter.greeting}
                onChange={(e) =>
                  onUpdateLetter(activeLetter.learnerCode, {
                    ...activeLetter,
                    greeting: e.target.value,
                  })
                }
                className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#354A42]">도입 인사</label>
              <textarea
                rows={3}
                value={activeLetter.openingMessage}
                onChange={(e) =>
                  onUpdateLetter(activeLetter.learnerCode, {
                    ...activeLetter,
                    openingMessage: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#C6D4CD] bg-white p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#354A42]">
                구체적 성장 순간 (줄바꿈으로 구분)
              </label>
              <textarea
                rows={4}
                value={activeLetter.observedMoments.join('\n')}
                onChange={(e) =>
                  onUpdateLetter(activeLetter.learnerCode, {
                    ...activeLetter,
                    observedMoments: e.target.value.split('\n').filter((line) => line.trim()),
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#C6D4CD] bg-white p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#354A42]">학기 초 대비 자라난 강점</label>
              <textarea
                rows={3}
                value={activeLetter.semesterProgressSummary}
                onChange={(e) =>
                  onUpdateLetter(activeLetter.learnerCode, {
                    ...activeLetter,
                    semesterProgressSummary: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#C6D4CD] bg-white p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#354A42]">
                가정 내 하루 5분 격려 팁
              </label>
              <textarea
                rows={3}
                value={activeLetter.homeEncouragementTip}
                onChange={(e) =>
                  onUpdateLetter(activeLetter.learnerCode, {
                    ...activeLetter,
                    homeEncouragementTip: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#C6D4CD] bg-white p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#354A42]">마무리 인사</label>
              <textarea
                rows={2}
                value={activeLetter.closingMessage}
                onChange={(e) =>
                  onUpdateLetter(activeLetter.learnerCode, {
                    ...activeLetter,
                    closingMessage: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#C6D4CD] bg-white p-3 text-sm"
              />
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-6 text-sm leading-7 text-[#22302A]">
            <div>
              <p className="text-base font-bold text-[#0F5132]">{hydrate(activeLetter.greeting)}</p>
              {bilingual && (
                <p className="mt-1 text-sm font-semibold text-teal-800">
                  {hydrate(bilingual.greeting)}
                </p>
              )}
            </div>

            <div>
              <p>{hydrate(activeLetter.openingMessage)}</p>
              {bilingual && (
                <p className="mt-1.5 rounded-lg bg-teal-50/60 px-3 py-2 text-xs leading-relaxed text-teal-950">
                  {hydrate(bilingual.openingMessage)}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-5">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-emerald-900">
                <Sparkles className="h-4 w-4 text-emerald-700" />
                이번 학기 교실에서 반짝였던 성장 순간
              </h3>
              <ul className="mt-3 list-disc space-y-2.5 pl-5 text-[#1F312A]">
                {activeLetter.observedMoments.map((moment, idx) => (
                  <li key={idx}>
                    <div>{hydrate(moment)}</div>
                    {bilingual?.observedMoments[idx] && (
                      <div className="mt-0.5 text-xs text-teal-900">
                        ↳ {hydrate(bilingual.observedMoments[idx])}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#0F766E]">학기 초와 비교해 자라난 강점</h3>
              <p className="mt-1.5">{hydrate(activeLetter.semesterProgressSummary)}</p>
              {bilingual && (
                <p className="mt-1.5 rounded-lg bg-teal-50/60 px-3 py-2 text-xs leading-relaxed text-teal-950">
                  {hydrate(bilingual.semesterProgressSummary)}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-5">
              <h3 className="text-sm font-bold text-amber-900">
                가정에서 함께해 주시면 좋은 하루 5분 격려 팁
              </h3>
              <p className="mt-1.5 text-amber-950">{hydrate(activeLetter.homeEncouragementTip)}</p>
              {bilingual && (
                <p className="mt-2 border-t border-amber-200/80 pt-2 text-xs leading-relaxed text-amber-950">
                  {hydrate(bilingual.homeEncouragementTip)}
                </p>
              )}
            </div>

            <div>
              <p>{hydrate(activeLetter.closingMessage)}</p>
              {bilingual && (
                <p className="mt-1.5 text-xs leading-relaxed text-teal-900">
                  {hydrate(bilingual.closingMessage)}
                </p>
              )}
            </div>

            <footer className="border-t border-[#EAE3CE] pt-4 text-right text-xs font-medium text-[#5A6760]">
              {reportPackage.generatedAt.slice(0, 10)} · {programConfig.schoolName}{' '}
              {programConfig.instructorName} 올림
            </footer>

            {hwpxOpts.includeParentReplyBox && (
              <div className="mt-6 pt-2">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[#7A7260]">
                  <Scissors className="h-3.5 w-3.5" />
                  <div className="flex-1 border-b border-dashed border-[#C7BEA6]" />
                  <span>절 취 선</span>
                  <div className="flex-1 border-b border-dashed border-[#C7BEA6]" />
                </div>
                <div className="mt-3 rounded-xl border border-[#DDD5BF] bg-white p-4">
                  <div className="text-xs font-bold text-[#0F5132]">
                    가정에서{' '}
                    {showRealNames && activeLearner
                      ? activeLearner.realName
                      : activeLetter.learnerCode}{' '}
                    학생과 학교에 전하는 응원 한마디 (학부모 회신란)
                  </div>
                  <div className="mt-3 h-14 rounded-lg border border-dashed border-[#DDD5BF] bg-[#FCFBF7]" />
                  <div className="mt-2 text-right text-xs text-[#5A6760]">
                    보호자 서명: ___________________ (인)
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
