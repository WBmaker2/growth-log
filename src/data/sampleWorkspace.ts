import type {
  DiagnosticDomain,
  DiagnosticScore,
  GrowthWorkspaceData,
  LearnerProfile,
  WeeklyMemo,
} from '../types/growthLog';

interface LearnerSeed {
  id: string;
  code: string;
  realName: string;
  gradeClass: string;
  primaryDomain: DiagnosticDomain;
  targetGoal: string;
  cutoffScore: number;
  pre: number;
  mid: number;
  post: number;
  memoTemplates: Array<{
    content: string;
    achievement: string;
    bottleneck: string;
    emotion: string;
  }>;
}

const SAMPLE_SEEDS: LearnerSeed[] = [
  {
    id: 'learner-a',
    code: '학습자 A',
    realName: '김서준',
    gradeClass: '3학년 1반',
    primaryDomain: '읽기',
    targetGoal: '받침 있는 낱말을 정확히 소리 내어 읽고 짧은 글의 중심 내용 파악하기',
    cutoffScore: 70,
    pre: 48,
    mid: 66,
    post: 82,
    memoTemplates: [
      {
        content: '쌍받침·겹받침 낱말 카드 음절 분해 읽기 연습',
        achievement: '대표음 규칙을 그림 카드와 연결해 10개 중 8개를 스스로 읽음',
        bottleneck: '‘닭, 흙’처럼 뒤 자음이 발음되는 겹받침에서 잠시 멈칫함',
        emotion: '처음에는 목소리가 작았으나 칭찬 스티커를 받으며 눈빛이 밝아짐',
      },
      {
        content: '3문장 이야기 글 소리 내어 읽고 주인공 찾기',
        achievement: '손가락으로 줄을 짚지 않고도 문장 끝까지 끊어 읽기에 성공함',
        bottleneck: '긴 문장에서 띄어쓰기 호흡 조절이 조금 빠름',
        emotion: '스스로 한 번 더 읽어보겠다고 먼저 제안하는 적극성을 보임',
      },
      {
        content: '짧은 동화 읽고 핵심 사건 2가지 말로 정리하기',
        achievement: '이야기의 처음과 끝 사건을 자기 말로 또박또박 설명함',
        bottleneck: '인물의 마음을 추론하는 질문에서 단서 문장 찾기에 힌트 필요',
        emotion: '읽기 자신감이 크게 올라 또래 친구 앞에서 발표하고 싶다고 말함',
      },
    ],
  },
  {
    id: 'learner-b',
    code: '학습자 B',
    realName: '이하윤',
    gradeClass: '3학년 2반',
    primaryDomain: '셈하기',
    targetGoal: '받아올림·받아내림이 있는 세 자리 수 덧셈·뺄셈 정확도 80% 이상 달성',
    cutoffScore: 70,
    pre: 52,
    mid: 68,
    post: 84,
    memoTemplates: [
      {
        content: '수 모형(십 모형·일 모형)을 활용한 받아올림 원리 탐구',
        achievement: '일 모형 10개를 십 모형 1개로 바꾸는 과정을 직접 손으로 설명함',
        bottleneck: '세로셈으로 옮겨 적을 때 받아올림 표시 ‘1’을 가끔 빼먹음',
        emotion: '조작 교구로 직접 만져보며 이해하자 “아, 이제 알겠어요!”라며 미소 지음',
      },
      {
        content: '받아내림이 있는 두 자리 수 뺄셈 및 검산 루틴 익히기',
        achievement: '스스로 덧셈으로 검산하여 틀린 1문제를 자기 힘으로 고쳐냄',
        bottleneck: '십의 자리가 0인 세 자리 수 받아내림에서 자리값 혼동',
        emotion: '실수를 두려워하지 않고 지우개로 차분히 다시 푸는 태도가 자리 잡음',
      },
      {
        content: '생활 속 문장제 덧셈·뺄셈 식 세우기 및 풀이 점검',
        achievement: '문장 속 핵심 숫자에 밑줄을 긋고 식을 정확히 세워 5문제 연속 정답',
        bottleneck: '두 단계로 풀어야 하는 복합 문장제에서 조건 확인 시간 소요',
        emotion: '풀이 과정에 스스로 체크 표시를 하며 성취감을 크게 표현함',
      },
    ],
  },
  {
    id: 'learner-c',
    code: '학습자 C',
    realName: '박도윤',
    gradeClass: '4학년 1반',
    primaryDomain: '쓰기',
    targetGoal: '문장 부호와 맞춤법을 지키며 5문장 이상의 경험 글 완성하기',
    cutoffScore: 70,
    pre: 45,
    mid: 61,
    post: 76,
    memoTemplates: [
      {
        content: '주어와 서술어가 호응하는 한 문장 만들기 놀이',
        achievement: '그림 장면을 보고 ‘누가-무엇을-어떻게’ 구조로 4문장을 바르게 씀',
        bottleneck: '조사(은/는, 이/가) 구분과 띄어쓰기 간격이 불규칙함',
        emotion: '연필 잡는 힘을 조절하며 글씨를 또박또박 쓰려고 정성을 들임',
      },
      {
        content: '마인드맵으로 주말 경험 떠올리고 3문장 이어 쓰기',
        achievement: '생각 그물 덕분에 멈추지 않고 10분 안에 4문장을 완성함',
        bottleneck: '소리 나는 대로 적는 받침(ㅅ/ㄷ) 표기에서 교정 필요',
        emotion: '자신이 쓴 글을 교사에게 읽어주며 뿌듯해하는 모습을 보임',
      },
      {
        content: '5문장 경험 글쓰기 및 스스로 맞춤법 체크리스트 점검',
        achievement: '마침표와 띄어쓰기를 스스로 검토해 3곳을 찾아 고침',
        bottleneck: '글의 마무리 느낌 표현이 ‘재미있었다’로 반복되는 경향',
        emotion: '글쓰기 시작 전 망설임이 크게 줄고 스스로 주제를 고름',
      },
    ],
  },
  {
    id: 'learner-d',
    code: '학습자 D',
    realName: '최지아',
    gradeClass: '4학년 3반',
    primaryDomain: '수학',
    targetGoal: '곱셈구구 완전 자동화 및 한 자리 수 나눗셈의 몫과 나머지 구하기',
    cutoffScore: 70,
    pre: 56,
    mid: 72,
    post: 86,
    memoTemplates: [
      {
        content: '6~8단 곱셈구구 리듬 카드 게임 및 배열 모델 확인',
        achievement: '헷갈리던 7단과 8단을 1분 내 정확히 암송하는 데 성공함',
        bottleneck: '7×8과 8×9에서 순간적으로 앞 단과 혼동함',
        emotion: '카드 게임 형식의 활동을 무척 즐거워하며 집중 시간이 길어짐',
      },
      {
        content: '바둑돌 묶음 활동을 통한 나눗셈의 몫과 나머지 이해',
        achievement: '나머지는 항상 나누는 수보다 작다는 원리를 스스로 발견해 말함',
        bottleneck: '세로 나눗셈 자리 맞추기와 뺄셈 과정 연결 연습 필요',
        emotion: '어려운 문제를 만나도 “잠깐만요, 제가 해볼게요!”라며 끈기를 보임',
      },
      {
        content: '두 자리 수÷한 자리 수 계산 및 검산식 작성 훈련',
        achievement: '검산식을 통해 계산 정확도를 90%까지 끌어올림',
        bottleneck: '문장제에서 ‘남은 개수’와 ‘필요한 상자 수’ 해석 구분 연습 중',
        emotion: '수학 시간에 손을 들고 발표할 정도로 자신감이 뚜렷하게 성장함',
      },
    ],
  },
  {
    id: 'learner-e',
    code: '학습자 E',
    realName: '정우진',
    gradeClass: '5학년 2반',
    primaryDomain: '영어',
    targetGoal: '파닉스 기본 음가 읽기와 기초 필수 어휘 60개 듣고 뜻 연결하기',
    cutoffScore: 70,
    pre: 44,
    mid: 58,
    post: 68,
    memoTemplates: [
      {
        content: '단모음(a, e, i, o, u) CVC 3글자 단어 음가 조합 읽기',
        achievement: 'cat, pen, pig 등 기본 단어 12개를 소리 조합으로 스스로 읽어냄',
        bottleneck: '단모음 e와 i의 소리 차이를 듣고 구분할 때 헷갈림',
        emotion: '발음을 따라 읽는 활동을 밝은 표정으로 즐겁게 참여함',
      },
      {
        content: '학교·가족·음식 주제 기초 영단어 그림 매칭 및 짧은 인사 표현',
        achievement: '그림 카드를 보고 15개 단어를 즉각 말하고 간단한 인사말을 주고받음',
        bottleneck: '철자 쓰기(b와 d 방향 혼동)에서 시각적 확인이 필요함',
        emotion: '영어 단어 퀴즈에서 연속 정답을 맞히며 자신감이 부쩍 생김',
      },
      {
        content: '3~4어절 기초 영어 문장 듣고 따라 읽기 (I like ~ / This is ~)',
        achievement: '자신이 좋아하는 음식과 취미를 영어 문장으로 또박또박 표현함',
        bottleneck: '장모음과 이중자음(sh, ch) 단어 읽기 정착을 위한 지속 연습 필요',
        emotion: '수업 마지막에 “다음 주엔 새 문장도 읽어보고 싶어요”라며 의욕을 보임',
      },
    ],
  },
];

function formatDateOffset(baseDate: string, addDays: number): string {
  const date = new Date(`${baseDate}T00:00:00`);
  date.setDate(date.getDate() + addDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 5명 × 12주 누적 지도 메모 + 사전·중간·사후 진단 점수 샘플 데이터 생성
 * (계획서 수동 실사용 검증 시나리오와 정확히 일치)
 */
export function buildSampleWorkspace(): GrowthWorkspaceData {
  const learners: LearnerProfile[] = SAMPLE_SEEDS.map((seed) => ({
    id: seed.id,
    code: seed.code,
    realName: seed.realName,
    gradeClass: seed.gradeClass,
    primaryDomain: seed.primaryDomain,
    targetGoal: seed.targetGoal,
    cutoffScore: seed.cutoffScore,
    createdAt: '2026-03-04T09:00:00.000Z',
  }));

  const scores: DiagnosticScore[] = [];
  const memos: WeeklyMemo[] = [];

  for (const seed of SAMPLE_SEEDS) {
    scores.push(
      {
        id: `${seed.id}-pre`,
        learnerId: seed.id,
        phase: '사전',
        domain: seed.primaryDomain,
        score: seed.pre,
        cutoffScore: seed.cutoffScore,
        assessedDate: '2026-03-10',
        note: '학기 초 기초학력 진단검사 결과',
      },
      {
        id: `${seed.id}-mid`,
        learnerId: seed.id,
        phase: '중간',
        domain: seed.primaryDomain,
        score: seed.mid,
        cutoffScore: seed.cutoffScore,
        assessedDate: '2026-05-08',
        note: '1학기 중간 점검 형성평가 결과',
      },
      {
        id: `${seed.id}-post`,
        learnerId: seed.id,
        phase: '사후',
        domain: seed.primaryDomain,
        score: seed.post,
        cutoffScore: seed.cutoffScore,
        assessedDate: '2026-07-03',
        note: '1학기 말 향상도 진단 결과',
      },
    );

    for (let week = 1; week <= 12; week += 1) {
      const stageIdx = week <= 4 ? 0 : week <= 8 ? 1 : 2;
      const tpl = seed.memoTemplates[stageIdx];
      const isAbsent = seed.id === 'learner-e' && week === 6;
      const isLate = seed.id === 'learner-c' && week === 4;

      memos.push({
        id: `${seed.id}-w${week}`,
        learnerId: seed.id,
        weekNumber: week,
        sessionDate: formatDateOffset('2026-03-16', (week - 1) * 7),
        attendance: isAbsent ? '결석' : isLate ? '지각' : '출석',
        durationMinutes: isAbsent ? 0 : 40,
        domain: seed.primaryDomain,
        learningContent: isAbsent
          ? '개인 사정(병원 진료)으로 결석 — 다음 차시 보충 자료 준비'
          : `[${week}주차] ${tpl.content}`,
        achievementPoint: isAbsent
          ? '가정 연계 복습 활동지 전달 완료'
          : tpl.achievement,
        bottleneck: isAbsent ? '다음 주 연계 복습 예정' : tpl.bottleneck,
        emotionAttitude: isAbsent
          ? '다음 차시 건강한 모습으로 등교 예정'
          : tpl.emotion,
        createdAt: `${formatDateOffset('2026-03-16', (week - 1) * 7)}T15:30:00.000Z`,
      });
    }
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    programConfig: {
      programName: '2026학년도 1학기 두드림학교 기초학력 지원 프로그램',
      schoolName: '한빛초등학교',
      semester: '2026학년도 1학기',
      instructorName: '김민지 (기초학력 전담교사)',
      targetSessionsPerLearner: 12,
    },
    learners,
    scores,
    memos,
    reportPackage: null,
  };
}
