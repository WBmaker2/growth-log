import { z } from 'zod';

export const FORBIDDEN_STIGMA_TERMS = [
  '부진',
  '지진',
  '결손',
  '산만함',
  '산만하',
  '뒤처짐',
  '뒤처지',
  '문제 행동',
  '문제행동',
  '열등',
  '학습장애',
  '부족함',
] as const;

export function findStigmaTerms(text: string): string[] {
  return FORBIDDEN_STIGMA_TERMS.filter((term) => text.includes(term));
}

export const learnerGrowthNarrativeSchema = z.object({
  learnerCode: z.string().min(1),
  primaryDomain: z.string().min(1),
  earlyPhaseSummary: z.string().min(1),
  midPhaseSummary: z.string().min(1),
  latePhaseSummary: z.string().min(1),
  keyStrengths: z.array(z.string().min(1)).min(1),
  observedMilestones: z.array(z.string().min(1)).min(1),
  nextSemesterSupport: z.string().min(1),
});

export const stage1AnalysisSchema = z.object({
  verificationSummary: z.string().min(1),
  verifiedAverageDelta: z.number(),
  verifiedReachConversionRate: z.number(),
  verifiedAttendanceRate: z.number(),
  learnerNarratives: z.array(learnerGrowthNarrativeSchema).min(1),
});

export const officialReportCaseSchema = z.object({
  learnerCode: z.string().min(1),
  domain: z.string().min(1),
  scoreChangeLabel: z.string().min(1),
  summary: z.string().min(1),
});

export const officialReportSchema = z.object({
  documentTitle: z.string().min(1),
  programOverview: z.string().min(1),
  domainAnalysis: z.string().min(1),
  keyOutcomes: z.array(z.string().min(1)).min(1),
  exemplaryCases: z.array(officialReportCaseSchema).min(1),
  nextTermImprovements: z.array(z.string().min(1)).min(1),
});

export const parentLetterSchema = z.object({
  learnerCode: z.string().min(1),
  greeting: z.string().min(1),
  openingMessage: z.string().min(1),
  observedMoments: z.array(z.string().min(1)).min(2),
  semesterProgressSummary: z.string().min(1),
  homeEncouragementTip: z.string().min(1),
  closingMessage: z.string().min(1),
});

export const stage2ReportsSchema = z.object({
  officialReport: officialReportSchema,
  parentLetters: z.array(parentLetterSchema).min(1),
});

export const stage1JsonSchema = {
  type: 'object',
  properties: {
    verificationSummary: {
      type: 'string',
      description: 'Code Execution으로 검산한 사전·사후 향상도, 도달 전환율, 출석률 검증 요약 (한국어)',
    },
    verifiedAverageDelta: {
      type: 'number',
      description: '검산된 전체 평균 향상 점수(사후 - 사전)',
    },
    verifiedReachConversionRate: {
      type: 'number',
      description: '검산된 도달 전환율(%)',
    },
    verifiedAttendanceRate: {
      type: 'number',
      description: '검산된 전체 평균 출석률(%)',
    },
    learnerNarratives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          learnerCode: { type: 'string', description: '익명 학습자 코드 (예: 학습자 A)' },
          primaryDomain: { type: 'string', description: '중점 지도 영역' },
          earlyPhaseSummary: { type: 'string', description: '초기(1~4주차) 관찰 요약' },
          midPhaseSummary: { type: 'string', description: '중기(5~8주차) 변화 요약' },
          latePhaseSummary: { type: 'string', description: '후기(9주차~) 성취 요약' },
          keyStrengths: {
            type: 'array',
            items: { type: 'string' },
            description: '관찰된 핵심 강점 2~3가지',
          },
          observedMilestones: {
            type: 'array',
            items: { type: 'string' },
            description: '주간 메모에 근거한 구체적 성취 장면 2~3가지',
          },
          nextSemesterSupport: { type: 'string', description: '다음 학기 연계 지도 제언' },
        },
        required: [
          'learnerCode',
          'primaryDomain',
          'earlyPhaseSummary',
          'midPhaseSummary',
          'latePhaseSummary',
          'keyStrengths',
          'observedMilestones',
          'nextSemesterSupport',
        ],
      },
    },
  },
  required: [
    'verificationSummary',
    'verifiedAverageDelta',
    'verifiedReachConversionRate',
    'verifiedAttendanceRate',
    'learnerNarratives',
  ],
} as const;

export const growthReportsJsonSchema = {
  type: 'object',
  properties: {
    officialReport: {
      type: 'object',
      properties: {
        documentTitle: { type: 'string', description: '공문서 제목 (예: 2026학년도 1학기 두드림학교 기초학력 지원 운영 결과보고서)' },
        programOverview: { type: 'string', description: '운영 추진 개요 및 목적 (행정 보고체, 간결한 개조식/서술체)' },
        domainAnalysis: { type: 'string', description: '영역별 사전·사후 도달률 및 점수 향상 분석' },
        keyOutcomes: {
          type: 'array',
          items: { type: 'string' },
          description: '주요 운영 성과 3~4가지',
        },
        exemplaryCases: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              learnerCode: { type: 'string', description: '익명 코드 (예: 학습자 A)' },
              domain: { type: 'string', description: '지도 영역' },
              scoreChangeLabel: { type: 'string', description: '점수 변화 요약 (예: 52점 → 78점, +26점)' },
              summary: { type: 'string', description: '익명 우수 지도 사례 요약' },
            },
            required: ['learnerCode', 'domain', 'scoreChangeLabel', 'summary'],
          },
        },
        nextTermImprovements: {
          type: 'array',
          items: { type: 'string' },
          description: '차기 학기 연계 및 운영 개선 방안 3가지',
        },
      },
      required: [
        'documentTitle',
        'programOverview',
        'domainAnalysis',
        'keyOutcomes',
        'exemplaryCases',
        'nextTermImprovements',
      ],
    },
    parentLetters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          learnerCode: { type: 'string', description: '익명 코드 (예: 학습자 A)' },
          greeting: { type: 'string', description: '학부모님께 드리는 인사말 (실명 자리에 {{STUDENT_NAME}} 사용)' },
          openingMessage: { type: 'string', description: '한 학기 함께한 따뜻한 도입 문단 ({{STUDENT_NAME}} 사용)' },
          observedMoments: {
            type: 'array',
            items: { type: 'string' },
            description: '주간 기록에서 실제로 관찰된 구체적 성장 장면 2~3가지 (낙인 표현 절대 금지)',
          },
          semesterProgressSummary: { type: 'string', description: '학기 초 대비 눈에 띄게 좋아진 점과 강점 정리' },
          homeEncouragementTip: { type: 'string', description: '가정에서 하루 5분 실천할 수 있는 따뜻한 격려·칭찬 팁 1가지' },
          closingMessage: { type: 'string', description: '다음 학기를 응원하는 마무리 인사' },
        },
        required: [
          'learnerCode',
          'greeting',
          'openingMessage',
          'observedMoments',
          'semesterProgressSummary',
          'homeEncouragementTip',
          'closingMessage',
        ],
      },
    },
  },
  required: ['officialReport', 'parentLetters'],
} as const;
