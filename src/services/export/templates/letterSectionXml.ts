import type {
  HwpxLetterExportOptions,
  LearnerGrowthStats,
  LearnerProfile,
  ParentLetterDraft,
  ProgramConfig,
} from '../../../types/growthLog';
import {
  countUnreplacedPlaceholders,
  hydrateStudentNameLocally,
} from '../../privacy/learnerAnonymizer';
import {
  createImageParagraphXml,
  createParagraphXml,
  createTableXml,
  escapeXml,
} from './xmlUtils';

export interface HydratedParentLetterEntry {
  letter: ParentLetterDraft;
  learner: LearnerProfile;
  stat?: LearnerGrowthStats;
  chartBinaryItemId?: string;
}

export const DEFAULT_LETTER_HWPX_OPTIONS: HwpxLetterExportOptions = {
  includeChart: true,
  includeParentReplyBox: true,
};

const SECTION_OPEN_PREFIX = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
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
      </hp:secPr>`;

/**
 * 학부모용 따뜻한 개별 성장 편지 section0.xml 빌더
 * - 브라우저 로컬에서만 {{STUDENT_NAME}}을 학생 실명으로 치환
 * - 선택형 개별 성장 차트 이미지(<hp:pic>) 및 가정 응원 회신란(절취선) 포함
 */
export function buildParentLettersSectionXml(
  entries: HydratedParentLetterEntry[],
  programConfig: ProgramConfig,
  dateStamp: string,
  options: Partial<HwpxLetterExportOptions> = {},
): { sectionXml: string; previewText: string } {
  if (entries.length === 0) {
    throw new Error('출력할 학부모 성장 편지가 없습니다.');
  }

  const opts = { ...DEFAULT_LETTER_HWPX_OPTIONS, ...options };
  const blocks: string[] = [];
  const previewLines: string[] = [];
  let paraId = 20;
  let tableId = 2001;
  let picId = 4001;

  entries.forEach((entry, index) => {
    const { letter, learner, stat, chartBinaryItemId } = entry;
    const hydrate = (text: string) => hydrateStudentNameLocally(text, learner.realName);

    const headerTitle = `${programConfig.semester} 기초학력 성장 편지`;
    const studentBadge = `${learner.gradeClass ? `${learner.gradeClass} ` : ''}${learner.realName} 학생 가정통신 안내`;

    if (index === 0) {
      blocks.push(`${SECTION_OPEN_PREFIX}
      <hp:t>${escapeXml(headerTitle)}</hp:t>
    </hp:run>
  </hp:p>`);
    } else {
      blocks.push(
        createParagraphXml(headerTitle, {
          id: paraId++,
          paraPrIDRef: 1,
          charPrIDRef: 1,
          pageBreak: 1,
        }),
      );
    }

    blocks.push(
      createParagraphXml(`${programConfig.schoolName} | ${studentBadge}`, {
        id: paraId++,
        paraPrIDRef: 1,
        charPrIDRef: 5,
      }),
    );

    const attendanceText = stat
      ? `${stat.attendedSessions + stat.lateSessions}회 참여 (출석률 ${stat.attendanceRate}%)`
      : '성실히 참여';
    const growthText =
      stat && stat.preScore !== null && stat.postScore !== null && stat.deltaPreToPost !== null
        ? `${stat.preScore}점 → ${stat.postScore}점 (${stat.deltaPreToPost >= 0 ? `+${stat.deltaPreToPost}점` : `${stat.deltaPreToPost}점`})`
        : '꾸준한 성장 관찰';

    const summaryCard = createTableXml({
      id: tableId++,
      headers: ['학생 성명', '중점 성장 영역', '한 학기 참여 현황', '진단 성장 추이'],
      rows: [
        [
          { text: `${learner.realName}${learner.gradeClass ? ` (${learner.gradeClass})` : ''}`, isHeader: true },
          { text: learner.primaryDomain },
          { text: attendanceText },
          { text: growthText },
        ],
      ],
      colWidths: [11000, 9200, 14000, 13988],
      startParaId: paraId,
    });
    blocks.push(summaryCard.xml);
    paraId = summaryCard.nextParaId;

    // 개별 성장 꺾은선 차트 임베딩
    if (opts.includeChart && chartBinaryItemId) {
      blocks.push(
        createImageParagraphXml({
          id: paraId,
          picId: picId++,
          binaryItemId: chartBinaryItemId,
          widthHwp: 42000,
          heightHwp: 14800,
        }),
      );
      paraId += 1;
    }

    const greeting = hydrate(letter.greeting);
    const opening = hydrate(letter.openingMessage);
    const moments = letter.observedMoments.map(hydrate);
    const progressSummary = hydrate(letter.semesterProgressSummary);
    const homeTip = hydrate(letter.homeEncouragementTip);
    const closing = hydrate(letter.closingMessage);
    const bilingual = letter.bilingualTranslation;

    blocks.push(createParagraphXml(greeting, { id: paraId++, paraPrIDRef: 3, charPrIDRef: 2 }));
    if (bilingual) {
      blocks.push(
        createParagraphXml(`[${bilingual.languageLabel}] ${hydrate(bilingual.greeting)}`, {
          id: paraId++,
          paraPrIDRef: 0,
          charPrIDRef: 5,
        }),
      );
    }

    blocks.push(createParagraphXml(opening, { id: paraId++, paraPrIDRef: 0, charPrIDRef: 0 }));
    if (bilingual) {
      blocks.push(
        createParagraphXml(hydrate(bilingual.openingMessage), {
          id: paraId++,
          paraPrIDRef: 0,
          charPrIDRef: 5,
        }),
      );
    }

    blocks.push(
      createParagraphXml('■ 이번 학기 교실에서 반짝였던 성장 순간', {
        id: paraId++,
        paraPrIDRef: 3,
        charPrIDRef: 2,
      }),
    );
    moments.forEach((moment, mIdx) => {
      blocks.push(
        createParagraphXml(`${mIdx + 1}. ${moment}`, {
          id: paraId++,
          paraPrIDRef: 4,
          charPrIDRef: 0,
        }),
      );
      if (bilingual?.observedMoments[mIdx]) {
        blocks.push(
          createParagraphXml(`   ↳ ${hydrate(bilingual.observedMoments[mIdx])}`, {
            id: paraId++,
            paraPrIDRef: 4,
            charPrIDRef: 5,
          }),
        );
      }
    });

    blocks.push(
      createParagraphXml('■ 학기 초와 비교해 자라난 강점', {
        id: paraId++,
        paraPrIDRef: 3,
        charPrIDRef: 2,
      }),
    );
    blocks.push(
      createParagraphXml(progressSummary, {
        id: paraId++,
        paraPrIDRef: 0,
        charPrIDRef: 0,
      }),
    );
    if (bilingual) {
      blocks.push(
        createParagraphXml(hydrate(bilingual.semesterProgressSummary), {
          id: paraId++,
          paraPrIDRef: 0,
          charPrIDRef: 5,
        }),
      );
    }

    blocks.push(
      createParagraphXml('■ 가정에서 함께해 주시면 좋은 하루 5분 격려 팁', {
        id: paraId++,
        paraPrIDRef: 3,
        charPrIDRef: 6,
      }),
    );
    blocks.push(createParagraphXml(homeTip, { id: paraId++, paraPrIDRef: 0, charPrIDRef: 0 }));
    if (bilingual) {
      blocks.push(
        createParagraphXml(hydrate(bilingual.homeEncouragementTip), {
          id: paraId++,
          paraPrIDRef: 0,
          charPrIDRef: 5,
        }),
      );
    }

    blocks.push(createParagraphXml(closing, { id: paraId++, paraPrIDRef: 0, charPrIDRef: 0 }));
    if (bilingual) {
      blocks.push(
        createParagraphXml(hydrate(bilingual.closingMessage), {
          id: paraId++,
          paraPrIDRef: 0,
          charPrIDRef: 5,
        }),
      );
    }
    blocks.push(
      createParagraphXml(
        `${dateStamp}  ${programConfig.schoolName} ${programConfig.instructorName} 올림`,
        { id: paraId++, paraPrIDRef: 5, charPrIDRef: 5 },
      ),
    );

    // 선택형 가정 응원 회신란 (절취선)
    if (opts.includeParentReplyBox) {
      blocks.push(
        createParagraphXml(
          '✂ - - - - - - - - - - - - - - - - - - - - 절  취  선 - - - - - - - - - - - - - - - - - - - -',
          { id: paraId++, paraPrIDRef: 1, charPrIDRef: 5 },
        ),
      );
      const replyTable = createTableXml({
        id: tableId++,
        headers: [`가정에서 ${learner.realName} 학생과 학교에 전하는 응원 한마디 (학부모 회신란)`],
        rows: [
          [
            {
              text: '가정에서 칭찬해 주고 싶은 점이나 다음 학기에 바라는 점:                                                                                                         보호자 서명:                 (인)',
              align: 'left',
            },
          ],
        ],
        colWidths: [48188],
        startParaId: paraId,
        rowHeight: 4200,
      });
      blocks.push(replyTable.xml);
      paraId = replyTable.nextParaId;
    }

    previewLines.push(
      `[${learner.realName}] ${greeting}`,
      opening,
      ...moments,
      progressSummary,
      homeTip,
      closing,
      '---',
    );
  });

  const sectionXml = `${blocks.join('\n')}\n</hs:sec>`;
  if (countUnreplacedPlaceholders(sectionXml) > 0) {
    throw new Error('{{STUDENT_NAME}} 실명 치환이 누락된 항목이 감지되었습니다.');
  }

  return { sectionXml, previewText: previewLines.join('\n') };
}
