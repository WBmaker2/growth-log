import type {
  DiagnosticScore,
  GroupGrowthStats,
  GrowthReportPackage,
  LearnerGrowthNarrative,
  LearnerProfile,
  OfficialReportDraft,
  ParentLetterDraft,
  ProgramConfig,
  Stage1AnalysisResult,
  WeeklyMemo,
} from '../../types/growthLog';
import {
  findStigmaTerms,
  growthReportsJsonSchema,
  stage1AnalysisSchema,
  stage1JsonSchema,
  stage2ReportsSchema,
} from '../../schemas/growthSchemas';
import {
  buildAnonymizedLearnerPayloads,
  STUDENT_NAME_PLACEHOLDER,
} from '../privacy/learnerAnonymizer';
import { calculateGroupGrowthStats } from '../stats/growthStatsEngine';
import { createGeminiClient, GROWTH_LOG_MODEL } from './geminiClient';

export type PipelineProgressStage =
  | 'preparing'
  | 'stage1_analyzing'
  | 'stage2_generating'
  | 'validating'
  | 'done';

export interface PipelineProgress {
  stage: PipelineProgressStage;
  message: string;
}

const STIGMA_REPLACEMENTS: Array<[RegExp, string]> = [
  [/학습\s*부진/g, '기초 다지기 과정'],
  [/부진/g, '성장 지원 필요'],
  [/지진/g, '천천히 익히는 속도'],
  [/결손/g, '보완이 필요한 부분'],
  [/산만함/g, '활동 에너지가 넘치는 모습'],
  [/산만하/g, '호기심이 풍부하'],
  [/뒤처짐/g, '차근차근 따라가는 과정'],
  [/뒤처지/g, '자기 속도로 나아가'],
  [/문제\s*행동/g, '도움이 필요한 순간'],
  [/열등/g, '성장이 기대되는'],
  [/학습장애/g, '개별 맞춤형 학습 지원'],
  [/부족함/g, '더 자라날 가능성'],
];

function sanitizeStigmaInText(text: string): string {
  let result = text;
  for (const [pattern, replacement] of STIGMA_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function sanitizeParentLetter(letter: ParentLetterDraft): ParentLetterDraft {
  const cleanGreeting = sanitizeStigmaInText(letter.greeting);
  const ensuredGreeting = cleanGreeting.includes(STUDENT_NAME_PLACEHOLDER)
    ? cleanGreeting
    : `${STUDENT_NAME_PLACEHOLDER} 학생 학부모님, 안녕하세요.`;

  const cleanOpening = sanitizeStigmaInText(letter.openingMessage);
  const ensuredOpening = cleanOpening.includes(STUDENT_NAME_PLACEHOLDER)
    ? cleanOpening
    : `한 학기 동안 ${STUDENT_NAME_PLACEHOLDER} 학생과 함께 기초학력 성장을 응원하며 소중한 시간을 보냈습니다. ${cleanOpening}`;

  return {
    learnerCode: letter.learnerCode,
    greeting: ensuredGreeting,
    openingMessage: ensuredOpening,
    observedMoments: letter.observedMoments.map(sanitizeStigmaInText),
    semesterProgressSummary: sanitizeStigmaInText(letter.semesterProgressSummary),
    homeEncouragementTip: sanitizeStigmaInText(letter.homeEncouragementTip),
    closingMessage: sanitizeStigmaInText(letter.closingMessage),
  };
}

function extractInteractionJsonText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (interaction.output_text && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const steps = interaction.steps ?? [];
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      const joined = step.content
        .filter((part) => part.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text ?? '')
        .join('')
        .trim();
      if (joined) return joined;
    }
  }
  throw new Error('Gemini API 응답에서 JSON 본문을 추출하지 못했습니다.');
}

function parseJsonResponse<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Gemini 3.5 Flash-Lite 2단계 성장 종합 & 보고서/학부모 성장 편지 파이프라인
 * - Strict Zero-PII: 익명 코드(학습자 A~H) 및 PII 마스킹 텍스트만 API로 전송
 * - Stage 1: 1M 컨텍스트 누적 메모 종합 + code_execution 검산 + thinking_level: medium
 * - Stage 2: 두드림학교 교육청 결과보고서 + 강점 중심 학부모 성장 편지(Structured Outputs)
 */
export async function runGrowthReportPipeline(params: {
  apiKey: string;
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  memos: WeeklyMemo[];
  onProgress?: (progress: PipelineProgress) => void;
}): Promise<GrowthReportPackage> {
  const { apiKey, programConfig, learners, scores, memos, onProgress } = params;

  if (learners.length === 0) {
    throw new Error('분석할 학습자가 없습니다. 먼저 학습자와 지도 기록을 등록해 주세요.');
  }

  onProgress?.({
    stage: 'preparing',
    message: 'Zero-PII 익명화 변환 및 결정론적 성장 통계 산출 중...',
  });

  const verifiedStats = calculateGroupGrowthStats(learners, scores, memos);
  const anonymizedPayloads = buildAnonymizedLearnerPayloads(learners, scores, memos);

  const ai = createGeminiClient(apiKey);

  // Stage 1: 1M 누적 메모 종합 + Code Execution 향상도·도달 전환율·출석률 검산
  onProgress?.({
    stage: 'stage1_analyzing',
    message: 'Stage 1: 1학기 누적 지도 메모 분석 및 Code Execution 통계 검산 중...',
  });

  const stage1Prompt = `당신은 대한민국 초·중등 기초학력 지원 및 두드림학교 전문 분석가입니다.
아래 데이터는 개인정보가 100% 제거된 익명 학습자(학습자 A~H)의 한 학기 진단 점수 및 주간 지도 메모 누적 데이터입니다.

[프로그램 정보]
- 프로그램명: ${programConfig.programName}
- 운영 학기: ${programConfig.semester}

[사전 산출 통계 (검산 대상)]
${JSON.stringify(verifiedStats, null, 2)}

[익명 학습자별 진단 점수 & 주간 누적 지도 메모]
${JSON.stringify(anonymizedPayloads, null, 2)}

[지시사항]
1. 반드시 code_execution(Python) 도구를 사용하여 다음 3가지 지표를 직접 검산하세요:
   - 전체 평균 향상 점수 (사후 - 사전)
   - 사전 미도달 학습자의 사후 도달 전환율(%)
   - 전체 평균 출석률(%)
2. 각 익명 학습자별로 주간 메모의 흐름을 분석하여 초기·중기·후기 변화 서사, 핵심 강점(2~3개), 실제 주간 기록에 근거한 구체적 성취 장면(2~3개), 다음 학기 연계 지도 제언을 작성하세요.
3. 주간 메모에 없는 사실을 지어내지 말고, 관찰된 사실과 강점·성장 중심으로 서술하세요.
4. 모든 출력은 지정된 JSON 스키마를 엄격히 준수하세요.`;

  const stage1Interaction = await ai.interactions.create({
    model: GROWTH_LOG_MODEL,
    input: stage1Prompt,
    system_instruction:
      '당신은 기초학력 전담교사를 돕는 교육 데이터 분석 전문가입니다. 오직 제공된 익명 기록에 근거하여 정확하게 검산하고 강점 중심의 성장 서사를 정리하세요.',
    tools: [{ type: 'code_execution' }],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: stage1JsonSchema as unknown as Record<string, unknown>,
    },
    generation_config: {
      thinking_level: 'medium',
    },
    store: false,
  });

  const stage1Steps = (stage1Interaction.steps ?? []) as Array<{ type?: string }>;
  const codeExecutionUsed = stage1Steps.some(
    (s) => s.type === 'code_execution_call' || s.type === 'code_execution_result',
  );

  const stage1Raw = extractInteractionJsonText(
    stage1Interaction as unknown as {
      output_text?: string;
      steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    },
  );
  const stage1Parsed = stage1AnalysisSchema.parse(parseJsonResponse<unknown>(stage1Raw));
  const stage1Result: Stage1AnalysisResult = {
    ...stage1Parsed,
    codeExecutionUsed,
  };

  // Stage 2: 교육청 두드림학교 결과보고서 + 학부모 개별 성장 편지 생성
  onProgress?.({
    stage: 'stage2_generating',
    message: 'Stage 2: 교육청 두드림학교 결과보고서 및 강점 중심 학부모 편지 작성 중...',
  });

  const stage2Prompt = `운영 프로그램: ${programConfig.programName} (${programConfig.semester})
검산 완료 전체 성과 통계: ${JSON.stringify(verifiedStats)}
익명 학습자별 성장 서사(Stage 1): ${JSON.stringify(stage1Result.learnerNarratives)}

아래 2가지 산출물을 JSON으로 생성해줘:
1. officialReport: 교육청 제출용 두드림학교/기초학력 운영 결과보고서
   - 문서 제목(documentTitle), 추진 개요(programOverview), 영역별 도달률 향상 분석(domainAnalysis), 주요 운영 성과(keyOutcomes 3~4개), 익명 우수 지도 사례(exemplaryCases 2~3개, 반드시 학습자 A~H 익명 코드만 사용), 차기 운영 개선안(nextTermImprovements 3개)
   - 행정 보고서 문체(간결하고 객관적인 개조식/보고체)를 사용하세요.
2. parentLetters[]: 모든 익명 학습자(${learners.map((l) => l.code).join(', ')}) 각각에 대한 학부모 성장 편지
   - 절대 금지어: '부진', '지진', '결손', '산만함', '뒤처짐', '문제 행동', '열등', '학습장애', '부족함' 등 부정적·낙인적 표현 일체 사용 금지
   - 필수 포함:
     * greeting, openingMessage에 실명 자리로 반드시 ${STUDENT_NAME_PLACEHOLDER} 플레이스홀더 사용
     * observedMoments: 주간 지도 기록에서 실제로 관찰된 구체적 성장 장면 2~3가지
     * semesterProgressSummary: 학기 초 대비 좋아진 점과 강점
     * homeEncouragementTip: 가정에서 하루 5분 실천할 수 있는 따뜻한 격려·칭찬 팁 1가지
     * closingMessage: 다음 학기를 응원하는 따뜻한 맺음말`;

  const stage2Interaction = await ai.interactions.create({
    model: GROWTH_LOG_MODEL,
    input: stage2Prompt,
    system_instruction:
      '당신은 따뜻한 소통 역량을 갖춘 기초학력 지도교사이자 교육청 보고서 작성 전문가입니다. 학부모 편지에는 어떠한 낙인적·부정적 표현도 쓰지 않고 실제 관찰된 성취와 가능성만을 따뜻하게 담아냅니다.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: growthReportsJsonSchema as unknown as Record<string, unknown>,
    },
    generation_config: {
      thinking_level: 'medium',
    },
    store: false,
  });

  onProgress?.({
    stage: 'validating',
    message: '생성 결과 스키마 검증 및 낙인 표현 자동 필터링 중...',
  });

  const stage2Raw = extractInteractionJsonText(
    stage2Interaction as unknown as {
      output_text?: string;
      steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    },
  );
  const stage2Parsed = stage2ReportsSchema.parse(parseJsonResponse<unknown>(stage2Raw));

  const cleanedLetters = stage2Parsed.parentLetters.map(sanitizeParentLetter);

  // 모든 학습자에 대한 편지가 빠지지 않도록 보정
  const existingCodes = new Set(cleanedLetters.map((l) => l.learnerCode));
  for (const learner of learners) {
    if (!existingCodes.has(learner.code)) {
      const fallback = buildLocalFallbackLetter(learner, verifiedStats, memos);
      cleanedLetters.push(fallback);
    }
  }

  onProgress?.({
    stage: 'done',
    message: '성장 리포트와 학부모 성장 편지 생성이 완료되었습니다.',
  });

  return {
    generatedAt: new Date().toISOString(),
    modelUsed: GROWTH_LOG_MODEL,
    verifiedStats,
    stage1: stage1Result,
    officialReport: stage2Parsed.officialReport,
    parentLetters: cleanedLetters,
  };
}

function buildLocalFallbackLetter(
  learner: LearnerProfile,
  stats: GroupGrowthStats,
  memos: WeeklyMemo[],
): ParentLetterDraft {
  const stat = stats.learnerStats.find((s) => s.learnerId === learner.id);
  const learnerMemos = memos
    .filter((m) => m.learnerId === learner.id && m.attendance !== '결석')
    .sort((a, b) => a.weekNumber - b.weekNumber);

  const firstAchievement =
    learnerMemos[0]?.achievementPoint ||
    `${learner.primaryDomain} 기초 활동에 차분히 참여하며 스스로 해내려는 의지를 보였습니다.`;
  const latestAchievement =
    learnerMemos[learnerMemos.length - 1]?.achievementPoint ||
    `학기 후반에는 자기 힘으로 문제를 확인하고 끝까지 해결하는 자신감이 크게 자랐습니다.`;
  const midEmotion =
    learnerMemos[Math.floor(learnerMemos.length / 2)]?.emotionAttitude ||
    `지도 시간마다 밝은 태도로 참여하며 작은 성취에도 환하게 웃는 모습을 보여주었습니다.`;

  const scoreLine =
    stat && stat.preScore !== null && stat.postScore !== null && stat.deltaPreToPost !== null
      ? `학기 초(${stat.preScore}점)와 비교해 학기 말(${stat.postScore}점)에는 ${stat.deltaPreToPost >= 0 ? `+${stat.deltaPreToPost}` : stat.deltaPreToPost}점의 의미 있는 성장을 이루었으며, 총 ${stat.attendedSessions + stat.lateSessions}회차(출석률 ${stat.attendanceRate}%)에 성실히 참여했습니다.`
      : `매주 정해진 보충지도 시간에 꾸준히 참여하며 ${learner.primaryDomain} 영역의 기초 자신감을 차곡차곡 쌓아 올렸습니다.`;

  return sanitizeParentLetter({
    learnerCode: learner.code,
    greeting: `${STUDENT_NAME_PLACEHOLDER} 학생 학부모님, 안녕하세요.`,
    openingMessage: `한 학기 동안 ${STUDENT_NAME_PLACEHOLDER} 학생과 함께 ${learner.primaryDomain} 기초학력 성장을 응원하며 소중한 배움의 시간을 보냈습니다. 매주 한 걸음씩 성장하는 모습을 가까이에서 지켜볼 수 있어 참 보람찼습니다.`,
    observedMoments: [
      `초기 학습 과정에서는 ${firstAchievement}`,
      `학기 후반으로 갈수록 ${latestAchievement}`,
      `학습 태도 면에서도 ${midEmotion}`,
    ],
    semesterProgressSummary: `${STUDENT_NAME_PLACEHOLDER} 학생은 ${scoreLine} 무엇보다 스스로 시도하고 점검하려는 자기주도적 학습 태도가 뚜렷하게 자리 잡은 점이 가장 큰 강점입니다.`,
    homeEncouragementTip: `가정에서는 하루 5분만 "${learner.primaryDomain} 활동에서 오늘 스스로 해낸 한 가지가 뭐였어?"라고 다정하게 물어봐 주시고, 결과보다 끝까지 시도한 과정을 구체적으로 칭찬해 주시면 자신감이 더욱 크게 자라납니다.`,
    closingMessage: `방학과 다음 학기에도 ${STUDENT_NAME_PLACEHOLDER} 학생만의 반짝이는 속도로 즐겁게 배워나갈 수 있도록 학교에서도 늘 응원하겠습니다. 가정에 늘 건강과 행복이 가득하시길 바랍니다.`,
  });
}

/**
 * API 키 없이도 누적 기록과 결정론적 통계를 바탕으로 즉시 초안을 생성하는 오프라인 빌더
 * (실사용 미리보기·HWPX 구조 검증 및 오프라인 환경 지원)
 */
export function buildLocalDeterministicDraft(params: {
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  scores: DiagnosticScore[];
  memos: WeeklyMemo[];
}): GrowthReportPackage {
  const { programConfig, learners, scores, memos } = params;
  const verifiedStats = calculateGroupGrowthStats(learners, scores, memos);

  const narratives: LearnerGrowthNarrative[] = learners.map((learner) => {
    const learnerMemos = memos
      .filter((m) => m.learnerId === learner.id && m.attendance !== '결석')
      .sort((a, b) => a.weekNumber - b.weekNumber);

    const early = learnerMemos.slice(0, Math.max(1, Math.ceil(learnerMemos.length / 3)));
    const mid = learnerMemos.slice(
      Math.ceil(learnerMemos.length / 3),
      Math.ceil((learnerMemos.length * 2) / 3),
    );
    const late = learnerMemos.slice(Math.ceil((learnerMemos.length * 2) / 3));

    return {
      learnerCode: learner.code,
      primaryDomain: learner.primaryDomain,
      earlyPhaseSummary:
        early[0]?.achievementPoint || `${learner.primaryDomain} 기초 개념 탐색 및 학습 루틴 형성`,
      midPhaseSummary:
        mid[0]?.achievementPoint || `반복 활동과 교구·전략 활용을 통해 문제 해결 안정감 확보`,
      latePhaseSummary:
        late[late.length - 1]?.achievementPoint ||
        `스스로 점검하고 해결하는 자기주도적 성취 단계로 성장`,
      keyStrengths: [
        `${learner.primaryDomain} 영역 과제에 꾸준히 참여하는 성실성`,
        `교사 피드백을 수용하고 스스로 다시 시도하는 회복 탄력성`,
      ],
      observedMilestones: [
        early[0]?.achievementPoint || '기초 개념을 자기 말로 설명하기 시작함',
        late[late.length - 1]?.achievementPoint || '스스로 검산·점검하며 정확도를 끌어올림',
      ],
      nextSemesterSupport: `${learner.primaryDomain} 성취 경험을 정규 교과 활동과 연계하여 자신감을 유지하도록 지속 격려`,
    };
  });

  const stage1: Stage1AnalysisResult = {
    verificationSummary: `결정론적 통계 엔진 검산 완료: 참여 학생 ${verifiedStats.totalLearners}명, 총 ${verifiedStats.totalSessions}회(${verifiedStats.totalHours}시간), 평균 출석률 ${verifiedStats.averageAttendanceRate}%, 사전 미도달 ${verifiedStats.preUnreachedCount}명 중 사후 도달 ${verifiedStats.postReachedFromUnreachedCount}명(도달 전환율 ${verifiedStats.reachConversionRate}%), 평균 점수 향상 ${verifiedStats.averageDelta !== null ? `+${verifiedStats.averageDelta}점` : '산출 대기'}.`,
    verifiedAverageDelta: verifiedStats.averageDelta ?? 0,
    verifiedReachConversionRate: verifiedStats.reachConversionRate,
    verifiedAttendanceRate: verifiedStats.averageAttendanceRate,
    learnerNarratives: narratives,
    codeExecutionUsed: false,
  };

  const domainLines = verifiedStats.domainSummaries
    .map(
      (d) =>
        `${d.domain}(${d.learnerCount}명): 사전 평균 ${d.preAverage ?? '-'}점 → 사후 평균 ${d.postAverage ?? '-'}점(평균 ${d.averageDelta !== null ? (d.averageDelta >= 0 ? `+${d.averageDelta}` : d.averageDelta) : '-'}점, 도달 전환율 ${d.reachConversionRate}%)`,
    )
    .join(' / ');

  const topCases = [...verifiedStats.learnerStats]
    .sort((a, b) => (b.deltaPreToPost ?? -999) - (a.deltaPreToPost ?? -999))
    .slice(0, Math.min(3, verifiedStats.learnerStats.length))
    .map((stat) => {
      const narrative = narratives.find((n) => n.learnerCode === stat.learnerCode);
      const scoreChangeLabel =
        stat.preScore !== null && stat.postScore !== null && stat.deltaPreToPost !== null
          ? `${stat.preScore}점 → ${stat.postScore}점 (${stat.deltaPreToPost >= 0 ? `+${stat.deltaPreToPost}` : stat.deltaPreToPost}점)`
          : '누적 관찰 진행';
      return {
        learnerCode: stat.learnerCode,
        domain: stat.primaryDomain,
        scoreChangeLabel,
        summary: `${narrative?.earlyPhaseSummary ?? ''} 이후 꾸준한 주간 맞춤 지도를 통해 ${narrative?.latePhaseSummary ?? '뚜렷한 자신감과 성취도 향상을 보임.'}`,
      };
    });

  const officialReport: OfficialReportDraft = {
    documentTitle: `${programConfig.programName} 운영 결과보고서`,
    programOverview: `${programConfig.schoolName}에서는 ${programConfig.semester} 동안 기초학력 지원 대상 학생 ${verifiedStats.totalLearners}명을 대상으로 맞춤형 소집단·개별 보충지도를 총 ${verifiedStats.totalSessions}회(${verifiedStats.totalHours}시간) 운영하였습니다. 사전 진단 결과에 기반한 개별 목표 수립 및 매주 누적 관찰 기록을 통해 인지적·정서적 성장을 통합 지원하였습니다.`,
    domainAnalysis: domainLines
      ? `영역별 사전·사후 진단 비교 결과는 다음과 같습니다. ${domainLines}. 전반적으로 맞춤형 스캐폴딩과 반복 성취 경험이 점수 향상 및 도달 기준선 충족으로 이어졌습니다.`
      : '진단 점수 입력이 누적됨에 따라 영역별 도달률 변화가 자동 분석됩니다.',
    keyOutcomes: [
      `사전 미도달 대상 ${verifiedStats.preUnreachedCount}명 중 ${verifiedStats.postReachedFromUnreachedCount}명이 사후 도달 기준선을 충족하여 도달 전환율 ${verifiedStats.reachConversionRate}% 달성`,
      `전체 참여 학습자 평균 점수 ${verifiedStats.averageDelta !== null ? `+${verifiedStats.averageDelta}점` : '향상'} 상승 및 평균 출석률 ${verifiedStats.averageAttendanceRate}% 기록`,
      `매주 관찰된 긍정적 성취 포인트를 학부모와 강점 중심으로 공유하여 학습 효능감 및 가정 연계 시너지 제고`,
    ],
    exemplaryCases: topCases,
    nextTermImprovements: [
      '사후 도달 전환 학생의 성취 유지를 위한 정규 수업 내 월 1회 추적 점검 및 칭찬 피드백 정례화',
      '기준선 근접 학생 대상 핵심 선수 개념 집중 모듈 및 시각적·조작적 교구 활용 확대',
      '담임교사·기초학력 전담교사·학부모 간 월간 성장 메모 공유 체계 고도화',
    ],
  };

  const parentLetters = learners.map((learner) =>
    buildLocalFallbackLetter(learner, verifiedStats, memos),
  );

  // 검증: 낙인 표현 0건 보장
  for (const letter of parentLetters) {
    const combined = [
      letter.greeting,
      letter.openingMessage,
      ...letter.observedMoments,
      letter.semesterProgressSummary,
      letter.homeEncouragementTip,
      letter.closingMessage,
    ].join(' ');
    if (findStigmaTerms(combined).length > 0) {
      throw new Error('학부모 성장 편지 낙인 표현 검증에 실패했습니다.');
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    modelUsed: '로컬 결정론적 초안 (API 미호출)',
    verifiedStats,
    stage1,
    officialReport,
    parentLetters,
  };
}
