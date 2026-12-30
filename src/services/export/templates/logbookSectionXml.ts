import type {
  HwpxLogbookExportOptions,
  LearnerProfile,
  ProgramConfig,
  WeeklyMemo,
} from '../../../types/growthLog';
import { createParagraphXml, createTableXml, escapeXml } from './xmlUtils';

const LOGBOOK_SECTION_OPEN = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head">
  <hp:p id="1" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="1">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY">
          <hp:margin header="2834" footer="2834" gutter="0" left="5669" right="5669" top="5669" bottom="4252"/>
        </hp:pagePr>
        <hp:footNotePr/>
        <hp:endNotePr/>
      </hp:secPr>
      <hp:ctrl>
        <hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar="-"/>
      </hp:ctrl>`;

export const DEFAULT_LOGBOOK_OPTIONS: HwpxLogbookExportOptions = {
  monthFilter: 'ALL',
  includeRealNames: false,
  includeSignatureBox: true,
};

/**
 * 교육청 정산·수당 증빙용 「기초학력 보충지도 출석부 및 누적 지도일지」 section0.xml 빌더
 */
export function buildAttendanceLogbookSectionXml(params: {
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  memos: WeeklyMemo[];
  options?: Partial<HwpxLogbookExportOptions>;
}): { sectionXml: string; previewText: string; filteredCount: number } {
  const { programConfig, learners, memos } = params;
  const opts = { ...DEFAULT_LOGBOOK_OPTIONS, ...params.options };

  const filteredMemos = memos
    .filter((m) => opts.monthFilter === 'ALL' || m.sessionDate.startsWith(opts.monthFilter))
    .sort(
      (a, b) =>
        a.sessionDate.localeCompare(b.sessionDate) ||
        a.weekNumber - b.weekNumber ||
        a.learnerId.localeCompare(b.learnerId),
    );

  const learnerById = new Map(learners.map((l) => [l.id, l]));
  const periodLabel = opts.monthFilter === 'ALL' ? '전체 학기' : `${opts.monthFilter}월`;
  const docTitle = `${programConfig.programName} 출석부 및 지도일지 (${periodLabel})`;

  const blocks: string[] = [];
  const previewLines: string[] = [docTitle];
  let paraId = 15;

  blocks.push(`${LOGBOOK_SECTION_OPEN}
      <hp:t>${escapeXml(docTitle)}</hp:t>
    </hp:run>
  </hp:p>`);

  const totalMinutes = filteredMemos
    .filter((m) => m.attendance !== '결석')
    .reduce((acc, m) => acc + Math.max(0, m.durationMinutes), 0);
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;

  blocks.push(
    createParagraphXml(
      `${programConfig.schoolName} | ${programConfig.semester} | 지도교사: ${programConfig.instructorName} | 조회기간: ${periodLabel} (총 ${filteredMemos.length}건 · ${totalHours}시간)`,
      { id: paraId++, paraPrIDRef: 1, charPrIDRef: 5 },
    ),
  );

  // 1. 학생별 출석부 요약 표
  blocks.push(
    createParagraphXml('1. 대상 학생별 출석 및 지도 시수 현황', {
      id: paraId++,
      paraPrIDRef: 3,
      charPrIDRef: 2,
    }),
  );

  const attendanceRows = learners.map((learner) => {
    const lm = filteredMemos.filter((m) => m.learnerId === learner.id);
    const present = lm.filter((m) => m.attendance === '출석').length;
    const late = lm.filter((m) => m.attendance === '지각').length;
    const absent = lm.filter((m) => m.attendance === '결석').length;
    const rate = lm.length > 0 ? Math.round(((present + late) / lm.length) * 1000) / 10 : 0;
    const mins = lm
      .filter((m) => m.attendance !== '결석')
      .reduce((acc, m) => acc + Math.max(0, m.durationMinutes), 0);
    const hours = Math.round((mins / 60) * 10) / 10;
    const label = opts.includeRealNames
      ? `${learner.realName}${learner.gradeClass ? ` (${learner.gradeClass})` : ''}`
      : learner.code;

    return [
      { text: label, isHeader: true },
      { text: learner.primaryDomain },
      { text: `${lm.length}회` },
      { text: `${present}회` },
      { text: `${late}회` },
      { text: `${absent}회` },
      { text: `${rate}%` },
      { text: `${hours}h` },
    ];
  });

  const attTable = createTableXml({
    id: 5001,
    headers: ['대상자', '영역', '총회차', '출석', '지각', '결석', '출석률', '누적시수'],
    rows:
      attendanceRows.length > 0
        ? attendanceRows
        : [[{ text: '기록 없음' }, { text: '-' }, { text: '0회' }, { text: '0' }, { text: '0' }, { text: '0' }, { text: '0%' }, { text: '0h' }]],
    colWidths: [10200, 5600, 5400, 5200, 5000, 5000, 5800, 5988],
    startParaId: paraId,
  });
  blocks.push(attTable.xml);
  paraId = attTable.nextParaId;

  // 2. 회차별 누적 지도일지 표
  blocks.push(
    createParagraphXml('2. 회차별 보충지도 일지 내역', {
      id: paraId++,
      paraPrIDRef: 3,
      charPrIDRef: 2,
    }),
  );

  const logRows = filteredMemos.map((memo) => {
    const learner = learnerById.get(memo.learnerId);
    const targetName = learner
      ? opts.includeRealNames
        ? learner.realName
        : learner.code
      : '학습자';
    const detail = `${memo.learningContent}${memo.achievementPoint ? ` / 성취: ${memo.achievementPoint}` : ''}`;
    previewLines.push(`${memo.sessionDate} [${targetName}] ${memo.attendance} - ${detail}`);
    return [
      { text: memo.sessionDate },
      { text: `${memo.weekNumber}주` },
      { text: targetName, isHeader: true },
      { text: memo.domain },
      { text: `${memo.attendance}(${memo.durationMinutes}분)` },
      { text: detail, align: 'left' as const },
    ];
  });

  const logTable = createTableXml({
    id: 5002,
    headers: ['지도일자', '주차', '대상자', '영역', '출결(시간)', '지도 내용 및 관찰 요약'],
    rows:
      logRows.length > 0
        ? logRows
        : [[{ text: '-' }, { text: '-' }, { text: '-' }, { text: '-' }, { text: '-' }, { text: '선택한 기간의 지도 기록이 없습니다.', align: 'left' }]],
    colWidths: [6400, 3800, 6200, 4400, 6800, 20588],
    startParaId: paraId,
  });
  blocks.push(logTable.xml);
  paraId = logTable.nextParaId;

  // 3. 정산 확인 서명란 표
  if (opts.includeSignatureBox) {
    blocks.push(
      createParagraphXml('3. 지도 실적 확인 및 서명', {
        id: paraId++,
        paraPrIDRef: 3,
        charPrIDRef: 2,
      }),
    );
    const sigTable = createTableXml({
      id: 5003,
      headers: ['구분', '지도교사 / 튜터', '기초학력 담당 부장', '학교 확인 (교감/교장)'],
      rows: [
        [
          { text: '성명 / 서명', isHeader: true },
          { text: `${programConfig.instructorName}  (인)` },
          { text: '                      (인)' },
          { text: '                      (인)' },
        ],
      ],
      colWidths: [8188, 13400, 13300, 13300],
      startParaId: paraId,
      rowHeight: 3400,
    });
    blocks.push(sigTable.xml);
    paraId = sigTable.nextParaId;
  }

  const today = new Date().toISOString().slice(0, 10);
  blocks.push(
    createParagraphXml(
      `출력일: ${today} | ${programConfig.schoolName} | ${opts.includeRealNames ? '내부 정산 확인용(실명 포함)' : '비식별 제출용(익명 코드)'}`,
      { id: paraId++, paraPrIDRef: 5, charPrIDRef: 5 },
    ),
  );

  return {
    sectionXml: `${blocks.join('\n')}\n</hs:sec>`,
    previewText: previewLines.join('\n'),
    filteredCount: filteredMemos.length,
  };
}
