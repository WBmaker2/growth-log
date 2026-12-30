import type {
  EarlyWarningSignal,
  GroupGrowthStats,
  LearnerProfile,
  WeeklyMemo,
} from '../../types/growthLog';

/**
 * 결정론적 조기 관심 신호(Early Warning) 엔진
 * - 연속 결석(2회+), 저출석(<80%), 중간 점수 정체/하락(Δ<=0), 도달선 5점 이내 집중 돌파 기회, 14일 이상 미기록 탐지
 */
export function computeEarlyWarningSignals(params: {
  learners: LearnerProfile[];
  memos: WeeklyMemo[];
  stats: GroupGrowthStats;
  referenceDate?: string; // YYYY-MM-DD (테스트 결정성용)
}): EarlyWarningSignal[] {
  const { learners, memos, stats, referenceDate } = params;
  const statById = new Map(stats.learnerStats.map((s) => [s.learnerId, s]));
  const signals: EarlyWarningSignal[] = [];

  const refTime = referenceDate ? new Date(`${referenceDate}T00:00:00`).getTime() : null;

  for (const learner of learners) {
    const stat = statById.get(learner.id);
    if (!stat) continue;

    const learnerMemos = memos
      .filter((m) => m.learnerId === learner.id)
      .sort((a, b) => b.weekNumber - a.weekNumber || b.sessionDate.localeCompare(a.sessionDate));

    // 1. 최근 2회 연속 결석
    if (
      learnerMemos.length >= 2 &&
      learnerMemos[0].attendance === '결석' &&
      learnerMemos[1].attendance === '결석'
    ) {
      signals.push({
        learnerId: learner.id,
        learnerCode: learner.code,
        kind: 'consecutive_absence',
        severity: 'alert',
        title: '2회 연속 결석',
        detail: `${learnerMemos[1].weekNumber}·${learnerMemos[0].weekNumber}주차 연속 결석 — 가정 안부 확인 및 보충 일정 조정 권장`,
      });
    } else if (stat.totalSessions >= 3 && stat.attendanceRate < 80) {
      // 2. 출석률 80% 미만
      signals.push({
        learnerId: learner.id,
        learnerCode: learner.code,
        kind: 'low_attendance',
        severity: 'alert',
        title: `출석률 ${stat.attendanceRate}%`,
        detail: `총 ${stat.totalSessions}회 중 결석 ${stat.absentSessions}회 — 참여 동기 격려 및 시간대 점검 필요`,
      });
    }

    // 3. 사전→중간 점수 정체 또는 하락
    if (stat.deltaPreToMid !== null && stat.deltaPreToMid <= 0) {
      signals.push({
        learnerId: learner.id,
        learnerCode: learner.code,
        kind: 'score_plateau',
        severity: 'watch',
        title: '중간 진단 정체',
        detail: `사전 ${stat.preScore}점 → 중간 ${stat.midScore}점(${stat.deltaPreToMid}점) — 지도 전략 및 난이도 조정 검토`,
      });
    }

    // 4. 도달 기준선 5점 이내 근접 (집중 돌파 기회!)
    const latestScore = stat.postScore ?? stat.midScore ?? stat.preScore;
    if (
      latestScore !== null &&
      latestScore < stat.cutoffScore &&
      stat.cutoffScore - latestScore <= 5
    ) {
      const gap = stat.cutoffScore - latestScore;
      signals.push({
        learnerId: learner.id,
        learnerCode: learner.code,
        kind: 'near_cutoff_opportunity',
        severity: 'opportunity',
        title: `도달까지 ${gap}점`,
        detail: `현재 ${latestScore}점(기준선 ${stat.cutoffScore}점) — 핵심 보완점 1~2회 집중 지도 시 도달 전환 유력`,
      });
    }

    // 5. 최근 14일 이상 기록 공백 (기준일이 지정된 경우에만 비교해 과거 샘플 오탐 방지)
    if (refTime !== null && learnerMemos.length > 0) {
      const latestTime = new Date(`${learnerMemos[0].sessionDate}T00:00:00`).getTime();
      const diffDays = Math.floor((refTime - latestTime) / (1000 * 60 * 60 * 24));
      if (diffDays >= 14) {
        signals.push({
          learnerId: learner.id,
          learnerCode: learner.code,
          kind: 'stale_record',
          severity: 'watch',
          title: `${diffDays}일 미기록`,
          detail: `마지막 지도 기록(${learnerMemos[0].sessionDate}) 이후 ${diffDays}일 경과`,
        });
      }
    }
  }

  return signals;
}

/**
 * 담임교사 전달용 NEIS 기초학력 성장 참고 문구(강점 중심 1~2문장, 익명/로컬 실명 공용)
 */
export function buildNeisReferenceDrafts(
  learners: LearnerProfile[],
  memos: WeeklyMemo[],
  stats: GroupGrowthStats,
): Array<{ learnerCode: string; primaryDomain: LearnerProfile['primaryDomain']; sentence: string }> {
  const statById = new Map(stats.learnerStats.map((s) => [s.learnerId, s]));

  return learners.map((learner) => {
    const stat = statById.get(learner.id);
    const activeMemos = memos
      .filter((m) => m.learnerId === learner.id && m.attendance !== '결석')
      .sort((a, b) => a.weekNumber - b.weekNumber);

    const latestAchievement =
      activeMemos[activeMemos.length - 1]?.achievementPoint ||
      `${learner.primaryDomain} 기초 개념을 스스로 점검하며 해결하는 힘을 기름`;
    const latestEmotion =
      activeMemos[activeMemos.length - 1]?.emotionAttitude ||
      '수업에 성실하고 긍정적인 태도로 참여하며 학습 자신감이 뚜렷하게 향상됨';

    const reachPhrase =
      stat?.convertedToReached
        ? '꾸준한 맞춤형 보충학습 참여를 통해 학기 말 기초학력 도달 기준을 성공적으로 충족하였으며,'
        : stat && stat.deltaPreToPost !== null && stat.deltaPreToPost > 0
          ? '단계별 기초학력 보충활동에 꾸준히 참여하여 학기 초 대비 뚜렷한 성취도 향상을 보였으며,'
          : '맞춤형 기초학력 지원 활동에 성실히 참여하며 기초 학습 루틴을 안정적으로 형성하였으며,';

    const sentence = `${learner.primaryDomain} 영역에서 ${reachPhrase} 특히 ${latestAchievement.replace(/\.$/, '')}. 또한 ${latestEmotion.replace(/\.$/, '')}.`;

    return {
      learnerCode: learner.code,
      primaryDomain: learner.primaryDomain,
      sentence,
    };
  });
}

/**
 * 알림장·e알리미·하이클래스 발송용 5줄 모바일 성장 소식 텍스트 생성 (로컬 실명 결합)
 */
export function buildMobileNoticeSummary(params: {
  studentName: string;
  schoolName: string;
  semester: string;
  domain: string;
  attendanceSummary: string;
  topMoment: string;
  homeTip: string;
}): string {
  const { studentName, schoolName, semester, domain, attendanceSummary, topMoment, homeTip } = params;
  return [
    `🌱 [${schoolName} ${semester} 기초학력 성장 소식]`,
    `안녕하세요, ${studentName} 학생 학부모님! 한 학기 동안 ${domain} 영역에서 꾸준히 성장한 소식을 전합니다.`,
    `• 참여 현황: ${attendanceSummary}`,
    `• 반짝였던 성장 순간: ${topMoment}`,
    `• 가정 응원 팁: ${homeTip}`,
  ].join('\n');
}
