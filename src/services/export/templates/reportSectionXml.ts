import type {
  GrowthReportPackage,
  HwpxReportExportOptions,
  ProgramConfig,
} from '../../../types/growthLog';
import {
  createImageParagraphXml,
  createParagraphXml,
  createTableXml,
  escapeXml,
} from './xmlUtils';

function buildSectionHeaderOpen(includePageNumbers: boolean): string {
  const pageNumXml = includePageNumbers
    ? `\n        <hp:ctrl>
          <hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar="-"/>
        </hp:ctrl>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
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
      </hp:secPr>${pageNumXml}`;
}

function fmtScore(val: number | null): string {
  return val === null ? '-' : `${val}점`;
}

function fmtDelta(val: number | null): string {
  if (val === null) return '-';
  return val >= 0 ? `+${val}점` : `${val}점`;
}

export const DEFAULT_REPORT_HWPX_OPTIONS: HwpxReportExportOptions = {
  includeChart: true,
  includeApprovalBox: true,
  includePageNumbers: true,
};

export function buildOfficialReportSectionXml(
  reportPackage: GrowthReportPackage,
  programConfig: ProgramConfig,
  options: Partial<HwpxReportExportOptions> = {},
  chartBinaryItemId?: string,
): { sectionXml: string; previewText: string } {
  const opts = { ...DEFAULT_REPORT_HWPX_OPTIONS, ...options };
  const { officialReport, verifiedStats } = reportPackage;
  const blocks: string[] = [];
  const previewLines: string[] = [];
  let paraId = 10;

  // 첫 문단(secPr 포함) — 보고서 대제목
  blocks.push(`${buildSectionHeaderOpen(opts.includePageNumbers)}
      <hp:t>${escapeXml(officialReport.documentTitle)}</hp:t>
    </hp:run>
  </hp:p>`);
  previewLines.push(officialReport.documentTitle);

  const metaLine = `${programConfig.schoolName} | ${programConfig.semester} | 담당: ${programConfig.instructorName}`;
  blocks.push(
    createParagraphXml(metaLine, { id: paraId++, paraPrIDRef: 1, charPrIDRef: 5 }),
  );
  previewLines.push(metaLine);

  // 선택형 공문 결재란 표 (담당 / 부장 / 교감 / 교장)
  if (opts.includeApprovalBox) {
    const approvalTable = createTableXml({
      id: 1000,
      headers: ['결재', '담당', '부장', '교감', '교장'],
      rows: [[{ text: '확인', isHeader: true }, { text: '' }, { text: '' }, { text: '' }, { text: '' }]],
      colWidths: [6188, 10500, 10500, 10500, 10500],
      startParaId: paraId,
      rowHeight: 3600,
    });
    blocks.push(approvalTable.xml);
    paraId = approvalTable.nextParaId;
  }

  // 1. 운영 추진 개요
  blocks.push(createParagraphXml('1. 운영 추진 개요', { id: paraId++, paraPrIDRef: 3, charPrIDRef: 2 }));
  blocks.push(createParagraphXml(officialReport.programOverview, { id: paraId++, paraPrIDRef: 0, charPrIDRef: 0 }));
  previewLines.push('1. 운영 추진 개요', officialReport.programOverview);

  const summaryTable = createTableXml({
    id: 1001,
    headers: ['참여 인원', '총 지도 회차', '누적 지도 시수', '평균 출석률', '평균 점수 향상', '도달 전환율'],
    rows: [
      [
        { text: `${verifiedStats.totalLearners}명` },
        { text: `${verifiedStats.totalSessions}회` },
        { text: `${verifiedStats.totalHours}시간` },
        { text: `${verifiedStats.averageAttendanceRate}%` },
        { text: fmtDelta(verifiedStats.averageDelta) },
        {
          text: `${verifiedStats.reachConversionRate}% (${verifiedStats.postReachedFromUnreachedCount}/${verifiedStats.preUnreachedCount}명)`,
        },
      ],
    ],
    colWidths: [6800, 7400, 8200, 7600, 8200, 9988],
    startParaId: paraId,
  });
  blocks.push(summaryTable.xml);
  paraId = summaryTable.nextParaId;

  // 2. 영역별 사전→사후 진단 도달률 향상 비교
  blocks.push(
    createParagraphXml('2. 영역별 사전·사후 진단 도달률 향상 분석', {
      id: paraId++,
      paraPrIDRef: 3,
      charPrIDRef: 2,
    }),
  );
  blocks.push(
    createParagraphXml(officialReport.domainAnalysis, {
      id: paraId++,
      paraPrIDRef: 0,
      charPrIDRef: 0,
    }),
  );
  previewLines.push('2. 영역별 사전·사후 진단 도달률 향상 분석', officialReport.domainAnalysis);

  const domainRows =
    verifiedStats.domainSummaries.length > 0
      ? verifiedStats.domainSummaries.map((d) => [
          { text: d.domain, isHeader: true },
          { text: `${d.learnerCount}명` },
          { text: fmtScore(d.preAverage) },
          { text: fmtScore(d.midAverage) },
          { text: fmtScore(d.postAverage) },
          { text: fmtDelta(d.averageDelta) },
          { text: `${d.reachConversionRate}% (${d.postReachedFromUnreachedCount}/${d.preUnreachedCount})` },
        ])
      : [[{ text: '데이터 없음' }, { text: '-' }, { text: '-' }, { text: '-' }, { text: '-' }, { text: '-' }, { text: '-' }]];

  const domainTable = createTableXml({
    id: 1002,
    headers: ['지도 영역', '인원', '사전 평균', '중간 평균', '사후 평균', '향상도(Δ)', '도달 전환율'],
    rows: domainRows,
    colWidths: [6800, 4800, 6600, 6600, 6600, 7200, 9588],
    startParaId: paraId,
  });
  blocks.push(domainTable.xml);
  paraId = domainTable.nextParaId;

  // 성장 차트 PNG 이미지(<hp:pic>) 임베딩
  if (opts.includeChart && chartBinaryItemId) {
    blocks.push(
      createImageParagraphXml({
        id: paraId,
        picId: 3001,
        binaryItemId: chartBinaryItemId,
        widthHwp: 44000,
        heightHwp: 17800,
        caption: '<그림 1> 영역별 사전·사후 진단 평균 점수 향상 비교',
      }),
    );
    paraId += 2;
  }

  // 3. 주요 운영 성과
  blocks.push(createParagraphXml('3. 주요 운영 성과', { id: paraId++, paraPrIDRef: 3, charPrIDRef: 2 }));
  officialReport.keyOutcomes.forEach((outcome, idx) => {
    const line = `${idx + 1}) ${outcome}`;
    blocks.push(createParagraphXml(line, { id: paraId++, paraPrIDRef: 4, charPrIDRef: 0 }));
    previewLines.push(line);
  });

  // 4. 익명 우수 지도 사례
  blocks.push(
    createParagraphXml('4. 익명 우수 지도 사례 (개인정보 비식별 처리)', {
      id: paraId++,
      paraPrIDRef: 3,
      charPrIDRef: 2,
    }),
  );

  const caseRows = officialReport.exemplaryCases.map((item) => [
    { text: item.learnerCode, isHeader: true },
    { text: item.domain },
    { text: item.scoreChangeLabel },
    { text: item.summary, align: 'left' as const },
  ]);

  if (caseRows.length > 0) {
    const caseTable = createTableXml({
      id: 1003,
      headers: ['익명 코드', '영역', '진단 변화', '주요 성장 및 지도 사례'],
      rows: caseRows,
      colWidths: [6200, 5200, 9200, 27588],
      startParaId: paraId,
    });
    blocks.push(caseTable.xml);
    paraId = caseTable.nextParaId;
  }

  // 5. 차기 학기 연계 및 운영 개선 방안
  blocks.push(
    createParagraphXml('5. 차기 학기 연계 및 운영 개선 계획', {
      id: paraId++,
      paraPrIDRef: 3,
      charPrIDRef: 2,
    }),
  );
  officialReport.nextTermImprovements.forEach((item, idx) => {
    const line = `${idx + 1}) ${item}`;
    blocks.push(createParagraphXml(line, { id: paraId++, paraPrIDRef: 4, charPrIDRef: 0 }));
    previewLines.push(line);
  });

  const dateStamp = reportPackage.generatedAt.slice(0, 10);
  blocks.push(
    createParagraphXml(`작성일: ${dateStamp} | ${programConfig.schoolName} ${programConfig.instructorName}`, {
      id: paraId++,
      paraPrIDRef: 5,
      charPrIDRef: 5,
    }),
  );

  const sectionXml = `${blocks.join('\n')}\n</hs:sec>`;
  return { sectionXml, previewText: previewLines.join('\n') };
}
