import JSZip from 'jszip';
import type {
  GroupGrowthStats,
  GrowthReportPackage,
  HwpxLetterExportOptions,
  HwpxLogbookExportOptions,
  HwpxReportExportOptions,
  LearnerGrowthStats,
  LearnerProfile,
  ParentLetterDraft,
  ProgramConfig,
  WeeklyMemo,
} from '../../types/growthLog';
import { renderDomainBarChartPng, renderLearnerLineChartPng } from './chartImageRenderer';
import {
  buildContainerXml,
  buildManifestXml,
  buildSettingsXml,
  buildVersionXml,
  HWPX_MIMETYPE,
} from './templates/containerXml';
import { buildContentHpf, type EmbeddedImageManifestItem } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import {
  buildParentLettersSectionXml,
  DEFAULT_LETTER_HWPX_OPTIONS,
  type HydratedParentLetterEntry,
} from './templates/letterSectionXml';
import { buildAttendanceLogbookSectionXml } from './templates/logbookSectionXml';
import {
  buildOfficialReportSectionXml,
  DEFAULT_REPORT_HWPX_OPTIONS,
} from './templates/reportSectionXml';
import { sanitizeFileName } from './templates/xmlUtils';

interface EmbeddedBinaryAsset {
  id: string;
  href: string;
  bytes: Uint8Array;
}

/**
 * KS X 6101 OWPML (.hwpx) 패키저
 * - 규격 준수: `mimetype`을 ZIP 최우선 항목으로 무압축(STORE) 배치
 * - 내장 차트 PNG는 `BinData/*.png`에 STORE로 배치하고 `content.hpf` manifest에 등록
 */
async function packHwpxDocument(options: {
  title: string;
  creator: string;
  sectionXml: string;
  previewText: string;
  images?: EmbeddedBinaryAsset[];
}): Promise<Uint8Array> {
  const zip = new JSZip();
  const images = options.images ?? [];
  const manifestImages: EmbeddedImageManifestItem[] = images.map((img) => ({
    id: img.id,
    href: img.href,
    mediaType: 'image/png',
  }));

  // MANDATORY: mimetype must be first entry and uncompressed (STORE)
  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('settings.xml', buildSettingsXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file(
    'Contents/content.hpf',
    buildContentHpf(options.title, options.creator, manifestImages),
    { compression: 'DEFLATE' },
  );
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', options.sectionXml, { compression: 'DEFLATE' });
  zip.file('Preview/PrvText.txt', options.previewText, { compression: 'DEFLATE' });

  for (const img of images) {
    zip.file(img.href, img.bytes, { compression: 'STORE' });
  }

  return zip.generateAsync({
    type: 'uint8array',
    mimeType: HWPX_MIMETYPE,
  });
}

/**
 * 1. 교육청 두드림학교 / 학습지원튜터 / 다중지원팀 공식 결과보고서 .hwpx 생성 (익명 코드 전용)
 */
export async function buildOfficialReportHwpx(
  reportPackage: GrowthReportPackage,
  programConfig: ProgramConfig,
  exportOptions: Partial<HwpxReportExportOptions> = {},
): Promise<Uint8Array> {
  const opts = { ...DEFAULT_REPORT_HWPX_OPTIONS, ...exportOptions };
  const images: EmbeddedBinaryAsset[] = [];
  let chartBinaryItemId: string | undefined;

  if (opts.includeChart && reportPackage.verifiedStats.domainSummaries.length > 0) {
    const pngBytes = await renderDomainBarChartPng(reportPackage.verifiedStats);
    chartBinaryItemId = 'img_domain_chart';
    images.push({
      id: chartBinaryItemId,
      href: 'BinData/domain_growth_chart.png',
      bytes: pngBytes,
    });
  }

  const { sectionXml, previewText } = buildOfficialReportSectionXml(
    reportPackage,
    programConfig,
    opts,
    chartBinaryItemId,
  );
  return packHwpxDocument({
    title: reportPackage.officialReport.documentTitle,
    creator: `${programConfig.schoolName} ${programConfig.instructorName}`,
    sectionXml,
    previewText,
    images,
  });
}

/**
 * 2. 개별 학생 학부모 성장 편지 .hwpx 생성 (로컬 실명 결합 + 선택형 성장 차트·회신란)
 */
export async function buildSingleParentLetterHwpx(options: {
  letter: ParentLetterDraft;
  learner: LearnerProfile;
  stat?: LearnerGrowthStats;
  programConfig: ProgramConfig;
  dateStamp?: string;
  exportOptions?: Partial<HwpxLetterExportOptions>;
}): Promise<Uint8Array> {
  const opts = { ...DEFAULT_LETTER_HWPX_OPTIONS, ...options.exportOptions };
  const dateStamp = options.dateStamp ?? new Date().toISOString().slice(0, 10);
  const images: EmbeddedBinaryAsset[] = [];
  let chartBinaryItemId: string | undefined;

  if (opts.includeChart && options.stat) {
    const pngBytes = await renderLearnerLineChartPng(options.learner.realName, options.stat);
    chartBinaryItemId = 'img_learner_chart_0';
    images.push({
      id: chartBinaryItemId,
      href: 'BinData/learner_growth_chart_0.png',
      bytes: pngBytes,
    });
  }

  const { sectionXml, previewText } = buildParentLettersSectionXml(
    [
      {
        letter: options.letter,
        learner: options.learner,
        stat: options.stat,
        chartBinaryItemId,
      },
    ],
    options.programConfig,
    dateStamp,
    opts,
  );

  return packHwpxDocument({
    title: `${options.learner.realName}_학부모_성장편지`,
    creator: `${options.programConfig.schoolName} ${options.programConfig.instructorName}`,
    sectionXml,
    previewText,
    images,
  });
}

/**
 * 3. 전체 학부모 성장 편지 합본 .hwpx 생성 (학생별 페이지 나누기 + 개별 차트 임베딩)
 */
export async function buildCombinedParentLettersHwpx(
  reportPackage: GrowthReportPackage,
  learners: LearnerProfile[],
  programConfig: ProgramConfig,
  exportOptions: Partial<HwpxLetterExportOptions> = {},
): Promise<Uint8Array> {
  const opts = { ...DEFAULT_LETTER_HWPX_OPTIONS, ...exportOptions };
  const learnerByCode = new Map(learners.map((l) => [l.code, l]));
  const statByCode = new Map(
    reportPackage.verifiedStats.learnerStats.map((s) => [s.learnerCode, s]),
  );

  const images: EmbeddedBinaryAsset[] = [];
  const entries: HydratedParentLetterEntry[] = [];

  for (let i = 0; i < reportPackage.parentLetters.length; i += 1) {
    const letter = reportPackage.parentLetters[i];
    const learner = learnerByCode.get(letter.learnerCode);
    if (!learner) continue;
    const stat = statByCode.get(letter.learnerCode);
    let chartBinaryItemId: string | undefined;

    if (opts.includeChart && stat) {
      const pngBytes = await renderLearnerLineChartPng(learner.realName, stat);
      chartBinaryItemId = `img_learner_chart_${i}`;
      images.push({
        id: chartBinaryItemId,
        href: `BinData/learner_growth_chart_${i}.png`,
        bytes: pngBytes,
      });
    }

    entries.push({ letter, learner, stat, chartBinaryItemId });
  }

  const dateStamp = reportPackage.generatedAt.slice(0, 10);
  const { sectionXml, previewText } = buildParentLettersSectionXml(
    entries,
    programConfig,
    dateStamp,
    opts,
  );

  return packHwpxDocument({
    title: `${programConfig.semester}_학부모_성장편지_모음`,
    creator: `${programConfig.schoolName} ${programConfig.instructorName}`,
    sectionXml,
    previewText,
    images,
  });
}

/**
 * 4. 개별 학부모 성장 편지 .hwpx 일괄 ZIP 번들 생성 (개별 파일 + 전체 모음)
 */
export async function buildParentLettersZipBundle(
  reportPackage: GrowthReportPackage,
  learners: LearnerProfile[],
  programConfig: ProgramConfig,
  exportOptions: Partial<HwpxLetterExportOptions> = {},
): Promise<Uint8Array> {
  const bundleZip = new JSZip();
  const learnerByCode = new Map(learners.map((l) => [l.code, l]));
  const statByCode = new Map(
    reportPackage.verifiedStats.learnerStats.map((s) => [s.learnerCode, s]),
  );
  const dateStamp = reportPackage.generatedAt.slice(0, 10);

  for (const letter of reportPackage.parentLetters) {
    const learner = learnerByCode.get(letter.learnerCode);
    if (!learner) continue;
    const hwpxBytes = await buildSingleParentLetterHwpx({
      letter,
      learner,
      stat: statByCode.get(letter.learnerCode),
      programConfig,
      dateStamp,
      exportOptions,
    });
    const safeName = sanitizeFileName(
      `${learner.gradeClass ? `${learner.gradeClass}_` : ''}${learner.realName}_성장편지`,
    );
    bundleZip.file(`${safeName}.hwpx`, hwpxBytes, { compression: 'DEFLATE' });
  }

  const combinedBytes = await buildCombinedParentLettersHwpx(
    reportPackage,
    learners,
    programConfig,
    exportOptions,
  );
  bundleZip.file('학부모용_개별_성장편지_전체모음.hwpx', combinedBytes, {
    compression: 'DEFLATE',
  });

  return bundleZip.generateAsync({ type: 'uint8array' });
}

/**
 * 4-B. 정산 증빙용 월별/전체 출석부 및 누적 지도일지 .hwpx 생성
 */
export async function buildAttendanceLogbookHwpx(params: {
  programConfig: ProgramConfig;
  learners: LearnerProfile[];
  memos: WeeklyMemo[];
  options?: Partial<HwpxLogbookExportOptions>;
}): Promise<Uint8Array> {
  const { sectionXml, previewText } = buildAttendanceLogbookSectionXml(params);
  const periodTag =
    !params.options?.monthFilter || params.options.monthFilter === 'ALL'
      ? '전체학기'
      : params.options.monthFilter;
  return packHwpxDocument({
    title: `${params.programConfig.programName}_출석부_지도일지_${periodTag}`,
    creator: `${params.programConfig.schoolName} ${params.programConfig.instructorName}`,
    sectionXml,
    previewText,
  });
}

/**
 * 5. 성장 통계 CSV 내보내기 (UTF-8 BOM 포함, 엑셀 한글 호환)
 */
export function buildGrowthStatsCsv(
  stats: GroupGrowthStats,
  learners: LearnerProfile[],
  includeRealNames: boolean,
): string {
  const learnerById = new Map(learners.map((l) => [l.id, l]));
  const escapeCsv = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = includeRealNames
    ? [
        '익명코드',
        '학생실명(로컬)',
        '학년반',
        '중점영역',
        '도달기준선',
        '사전점수',
        '중간점수',
        '사후점수',
        '향상도(Δ)',
        '도달전환여부',
        '총회차',
        '출석률(%)',
        '누적시수(h)',
      ]
    : [
        '익명코드',
        '중점영역',
        '도달기준선',
        '사전점수',
        '중간점수',
        '사후점수',
        '향상도(Δ)',
        '도달전환여부',
        '총회차',
        '출석률(%)',
        '누적시수(h)',
      ];

  const rows = stats.learnerStats.map((s) => {
    const learner = learnerById.get(s.learnerId);
    const base = [
      s.primaryDomain,
      s.cutoffScore,
      s.preScore ?? '',
      s.midScore ?? '',
      s.postScore ?? '',
      s.deltaPreToPost ?? '',
      s.convertedToReached ? '도달전환' : s.postReached ? '도달유지' : '지속지원',
      s.totalSessions,
      s.attendanceRate,
      s.totalHours,
    ];
    if (includeRealNames) {
      return [s.learnerCode, learner?.realName ?? '', learner?.gradeClass ?? '', ...base];
    }
    return [s.learnerCode, ...base];
  });

  const csvBody = [headers, ...rows]
    .map((row) => row.map(escapeCsv).join(','))
    .join('\r\n');

  return `\uFEFF${csvBody}`;
}

export function triggerBinaryDownload(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerTextDownload(text: string, fileName: string, mimeType: string): void {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
