import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ClipboardPenLine,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { scanFieldsForPii } from '../services/privacy/piiRedactor';
import type {
  AttendanceStatus,
  DiagnosticDomain,
  DiagnosticPhase,
  DiagnosticScore,
  LearnerProfile,
  WeeklyMemo,
} from '../types/growthLog';

const DOMAINS: DiagnosticDomain[] = ['읽기', '쓰기', '셈하기', '국어', '수학', '영어'];
const ATTENDANCE_OPTIONS: AttendanceStatus[] = ['출석', '지각', '결석'];
const PHASES: DiagnosticPhase[] = ['사전', '중간', '사후'];

interface WeeklyMemoInputCardProps {
  learner: LearnerProfile;
  allLearners: LearnerProfile[];
  learnerScores: DiagnosticScore[];
  nextWeekNumber: number;
  showRealNames: boolean;
  onAddMemo: (memo: Omit<WeeklyMemo, 'id' | 'createdAt'>) => void;
  onSaveScore: (score: {
    learnerId: string;
    phase: DiagnosticPhase;
    domain: DiagnosticDomain;
    score: number;
    cutoffScore: number;
    assessedDate: string;
    note?: string;
  }) => void;
}

export function WeeklyMemoInputCard({
  learner,
  allLearners,
  learnerScores,
  nextWeekNumber,
  showRealNames,
  onAddMemo,
  onSaveScore,
}: WeeklyMemoInputCardProps) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [weekNumber, setWeekNumber] = useState(nextWeekNumber);
  const [sessionDate, setSessionDate] = useState(todayStr);
  const [attendance, setAttendance] = useState<AttendanceStatus>('출석');
  const [durationMinutes, setDurationMinutes] = useState(40);
  const [domain, setDomain] = useState<DiagnosticDomain>(learner.primaryDomain);

  const [learningContent, setLearningContent] = useState('');
  const [achievementPoint, setAchievementPoint] = useState('');
  const [bottleneck, setBottleneck] = useState('');
  const [emotionAttitude, setEmotionAttitude] = useState('');

  // 진단 점수 빠른 입력 상태
  const [scorePhase, setScorePhase] = useState<DiagnosticPhase>('사전');
  const [scoreValue, setScoreValue] = useState<string>('');
  const [scoreDate, setScoreDate] = useState(todayStr);
  const [showScoreForm, setShowScoreForm] = useState(false);

  useEffect(() => {
    setWeekNumber(nextWeekNumber);
    setDomain(learner.primaryDomain);
  }, [learner.id, learner.primaryDomain, nextWeekNumber]);

  useEffect(() => {
    const existing = learnerScores.find(
      (s) => s.phase === scorePhase && s.domain === learner.primaryDomain,
    );
    setScoreValue(existing ? String(existing.score) : '');
    if (existing?.assessedDate) {
      setScoreDate(existing.assessedDate);
    }
  }, [learner.id, learner.primaryDomain, learnerScores, scorePhase]);

  const redactionContext = useMemo(
    () => ({
      studentNames: allLearners.map((l) => ({ realName: l.realName, code: l.code })),
    }),
    [allLearners],
  );

  const piiScan = useMemo(
    () =>
      scanFieldsForPii(
        {
          learningContent,
          achievementPoint,
          bottleneck,
          emotionAttitude,
        },
        redactionContext,
      ),
    [learningContent, achievementPoint, bottleneck, emotionAttitude, redactionContext],
  );

  const handleAutoSanitize = () => {
    setLearningContent(piiScan.sanitizedFields.learningContent);
    setAchievementPoint(piiScan.sanitizedFields.achievementPoint);
    setBottleneck(piiScan.sanitizedFields.bottleneck);
    setEmotionAttitude(piiScan.sanitizedFields.emotionAttitude);
  };

  const handleMemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!learningContent.trim() && !achievementPoint.trim()) return;

    // 전송 전 안전 차단: PII가 남아 있으면 자동 비식별화 적용 후 저장 안내
    if (piiScan.hasBlockingPii) {
      handleAutoSanitize();
      return;
    }

    onAddMemo({
      learnerId: learner.id,
      weekNumber,
      sessionDate,
      attendance,
      durationMinutes: attendance === '결석' ? 0 : durationMinutes,
      domain,
      learningContent: learningContent.trim(),
      achievementPoint: achievementPoint.trim(),
      bottleneck: bottleneck.trim(),
      emotionAttitude: emotionAttitude.trim(),
    });

    setLearningContent('');
    setAchievementPoint('');
    setBottleneck('');
    setEmotionAttitude('');
    setWeekNumber((prev) => prev + 1);
  };

  const handleScoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(scoreValue);
    if (Number.isNaN(numeric) || scoreValue.trim() === '') return;

    onSaveScore({
      learnerId: learner.id,
      phase: scorePhase,
      domain: learner.primaryDomain,
      score: numeric,
      cutoffScore: learner.cutoffScore,
      assessedDate: scoreDate,
    });
  };

  const displayName = showRealNames
    ? `${learner.realName} (${learner.code})`
    : `${learner.code} (${learner.primaryDomain} 중점)`;

  return (
    <section
      aria-labelledby="weekly-memo-heading"
      className="no-print rounded-2xl border border-[#DCE5E0] bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAF0EC] pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardPenLine className="h-5 w-5 text-[#0F766E]" />
            <h2 id="weekly-memo-heading" className="text-base font-bold text-[#17211D]">
              1분 주간 지도 메모 누적 · {displayName}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#4A5A53]">
            목표: {learner.targetGoal} (도달 기준선 {learner.cutoffScore}점)
          </p>
        </div>
        <button
          type="button"
          aria-expanded={showScoreForm}
          onClick={() => setShowScoreForm((prev) => !prev)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C6D4CD] bg-[#F7FAF8] px-3 py-1.5 text-xs font-semibold text-[#0F5132] hover:bg-emerald-50"
        >
          <TrendingUp className="h-4 w-4" />
          {showScoreForm ? '진단 점수 입력 닫기' : '사전·중간·사후 진단 점수 입력'}
        </button>
      </div>

      {/* 사전·중간·사후 진단 점수 입력 패널 */}
      {showScoreForm && (
        <form
          onSubmit={handleScoreSubmit}
          aria-label="진단 점수 등록"
          className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"
        >
          <div className="flex flex-wrap items-end gap-3">
            <fieldset className="flex items-center gap-2">
              <legend className="mb-1 text-xs font-semibold text-[#0F5132]">진단 시기</legend>
              <div className="flex gap-1.5">
                {PHASES.map((phase) => (
                  <label
                    key={phase}
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                      scorePhase === phase
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-[#C6D4CD] bg-white text-[#354A42]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="scorePhase"
                      value={phase}
                      checked={scorePhase === phase}
                      onChange={() => setScorePhase(phase)}
                      className="sr-only"
                    />
                    {phase} 진단
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="diag-score-val" className="block text-xs font-semibold text-[#0F5132]">
                점수 (0~100)
              </label>
              <input
                id="diag-score-val"
                type="number"
                min={0}
                max={100}
                required
                placeholder="예: 78"
                value={scoreValue}
                onChange={(e) => setScoreValue(e.target.value)}
                className="tabular-nums mt-1 min-h-10 w-28 rounded-lg border border-[#C6D4CD] bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="diag-score-date" className="block text-xs font-semibold text-[#0F5132]">
                진단일
              </label>
              <input
                id="diag-score-date"
                type="date"
                value={scoreDate}
                onChange={(e) => setScoreDate(e.target.value)}
                className="mt-1 min-h-10 rounded-lg border border-[#C6D4CD] bg-white px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              className="min-h-10 rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#0D625B]"
            >
              {scorePhase} 점수 저장
            </button>
          </div>
        </form>
      )}

      {/* 실시간 PII 차단 경고 배너 */}
      {piiScan.hasPii && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-rose-950"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="text-sm font-bold">
                  Strict Zero-PII 가드: 민감 개인정보 {piiScan.findings.length}건이 감지되었습니다!
                </p>
                <ul className="mt-1 list-disc pl-4 text-xs space-y-0.5">
                  {piiScan.findings.map((f, idx) => (
                    <li key={`${f.category}-${idx}`}>{f.label}</li>
                  ))}
                </ul>
              </div>
            </div>
            <button
              type="button"
              onClick={handleAutoSanitize}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              비식별 자동 치환
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleMemoSubmit} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="memo-week" className="block text-xs font-semibold text-[#354A42]">
              주차
            </label>
            <input
              id="memo-week"
              name="weekNumber"
              type="number"
              min={1}
              max={40}
              required
              value={weekNumber}
              onChange={(e) => setWeekNumber(Number(e.target.value))}
              className="tabular-nums mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 text-base"
            />
          </div>

          <div>
            <label htmlFor="memo-date" className="block text-xs font-semibold text-[#354A42]">
              지도 일자
            </label>
            <input
              id="memo-date"
              name="sessionDate"
              type="date"
              required
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 text-base"
            />
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-[#354A42]">출석 체크</legend>
            <div className="mt-1 flex gap-1.5">
              {ATTENDANCE_OPTIONS.map((status) => (
                <label
                  key={status}
                  className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                    attendance === status
                      ? status === '결석'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#C6D4CD] bg-white text-[#354A42] hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="attendance"
                    value={status}
                    checked={attendance === status}
                    onChange={() => setAttendance(status)}
                    className="sr-only"
                  />
                  {status}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="memo-domain" className="block text-xs font-semibold text-[#354A42]">
                영역
              </label>
              <select
                id="memo-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as DiagnosticDomain)}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] bg-white px-2 text-sm"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="memo-duration" className="block text-xs font-semibold text-[#354A42]">
                시간(분)
              </label>
              <input
                id="memo-duration"
                type="number"
                min={0}
                max={180}
                step={5}
                value={attendance === '결석' ? 0 : durationMinutes}
                disabled={attendance === '결석'}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="tabular-nums mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-2 text-sm disabled:bg-slate-100"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label htmlFor="memo-content" className="block text-xs font-semibold text-[#354A42]">
              학습 내용 <span className="text-rose-600">*</span>
            </label>
            <input
              id="memo-content"
              name="learningContent"
              type="text"
              required
              placeholder="예: 받아올림이 있는 두 자리 수 덧셈 수 모형 활동"
              value={learningContent}
              onChange={(e) => setLearningContent(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 text-base"
            />
          </div>

          <div>
            <label
              htmlFor="memo-achievement"
              className="flex items-center gap-1 text-xs font-semibold text-[#0F766E]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              오늘의 성취 포인트 (학부모 편지 핵심 소재) <span className="text-rose-600">*</span>
            </label>
            <input
              id="memo-achievement"
              name="achievementPoint"
              type="text"
              required
              placeholder="예: 스스로 받아올림 표시를 적고 5문제 연속 정답을 맞힘"
              value={achievementPoint}
              onChange={(e) => setAchievementPoint(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-emerald-300 bg-emerald-50/30 px-3 text-base"
            />
          </div>

          <div>
            <label htmlFor="memo-bottleneck" className="block text-xs font-semibold text-[#354A42]">
              막힌 부분 / 다음 보완점
            </label>
            <input
              id="memo-bottleneck"
              name="bottleneck"
              type="text"
              placeholder="예: 십의 자리가 0인 받아내림에서 자리값 힌트 필요"
              value={bottleneck}
              onChange={(e) => setBottleneck(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 text-base"
            />
          </div>

          <div>
            <label htmlFor="memo-emotion" className="block text-xs font-semibold text-[#354A42]">
              정서·태도 관찰
            </label>
            <input
              id="memo-emotion"
              name="emotionAttitude"
              type="text"
              placeholder="예: 처음엔 조심스러웠으나 칭찬을 받으며 자신 있게 발표함"
              value={emotionAttitude}
              onChange={(e) => setEmotionAttitude(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#C6D4CD] px-3 text-base"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="inline-flex items-center gap-1.5 text-xs text-[#4A5A53]">
            {piiScan.hasBlockingPii ? (
              <>
                <ShieldAlert className="h-4 w-4 text-rose-600" />
                <span className="text-rose-700 font-medium">
                  저장 전 [비식별 자동 치환]을 누르거나 민감 정보를 수정해 주세요.
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Zero-PII 실시간 검사 통과 · IndexedDB 자동 저장</span>
              </>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#0D625B]"
          >
            <CalendarCheck className="h-4 w-4" />
            {piiScan.hasBlockingPii ? '먼저 비식별 자동 치환하기' : `${weekNumber}주차 지도 메모 누적`}
          </button>
        </div>
      </form>
    </section>
  );
}
