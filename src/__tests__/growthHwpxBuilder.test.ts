import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import { findStigmaTerms } from '../schemas/growthSchemas';
import {
  buildAttendanceLogbookHwpx,
  buildCombinedParentLettersHwpx,
  buildOfficialReportHwpx,
  buildParentLettersZipBundle,
  buildSingleParentLetterHwpx,
} from '../services/export/growthHwpxBuilder';
import { HWPX_MIMETYPE } from '../services/export/templates/containerXml';
import { translateParentLetterBilingual } from '../services/gemini/bilingualLetterService';
import { buildLocalDeterministicDraft } from '../services/gemini/growthReportPipeline';
import { countUnreplacedPlaceholders } from '../services/privacy/learnerAnonymizer';

/**
 * ZIP 바이너리 로컬 파일 헤더(PK\x03\x04)에서 첫 번째 엔트리 이름과 압축 방식(0=STORE)을 직접 검증
 */
function inspectFirstZipEntry(bytes: Uint8Array): { name: string; compressionMethod: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // PK\x03\x04 signature = 0x04034b50
  expect(view.getUint32(0, true)).toBe(0x04034b50);
  const compressionMethod = view.getUint16(8, true);
  const fileNameLength = view.getUint16(26, true);
  const nameBytes = bytes.slice(30, 30 + fileNameLength);
  const name = new TextDecoder().decode(nameBytes);
  return { name, compressionMethod };
}

describe('growthHwpxBuilder (OWPML KS X 6101)', () => {
  it('두드림학교 결과보고서 .hwpx는 mimetype 무압축(STORE) 최우선 배치 및 익명성과 표 구조를 준수한다', async () => {
    const sample = buildSampleWorkspace();
    const pkg = buildLocalDeterministicDraft({
      programConfig: sample.programConfig,
      learners: sample.learners,
      scores: sample.scores,
      memos: sample.memos,
    });

    const hwpxBytes = await buildOfficialReportHwpx(pkg, sample.programConfig);
    const firstEntry = inspectFirstZipEntry(hwpxBytes);
    expect(firstEntry.name).toBe('mimetype');
    expect(firstEntry.compressionMethod).toBe(0); // STORE (무압축)

    const zip = await JSZip.loadAsync(hwpxBytes);
    expect(await zip.file('mimetype')?.async('string')).toBe(HWPX_MIMETYPE);
    expect(zip.file('META-INF/container.xml')).not.toBeNull();
    expect(zip.file('Contents/content.hpf')).not.toBeNull();
    expect(zip.file('Contents/header.xml')).not.toBeNull();

    const sectionXml = await zip.file('Contents/section0.xml')?.async('string');
    const contentHpf = await zip.file('Contents/content.hpf')?.async('string');
    const chartPng = await zip.file('BinData/domain_growth_chart.png')?.async('uint8array');

    expect(sectionXml).toBeTruthy();
    expect(sectionXml).toContain('<hp:tbl');
    expect(sectionXml).toContain('<hp:pic');
    expect(sectionXml).toContain('결재');
    expect(sectionXml).toContain('도달 전환율');
    expect(contentHpf).toContain('BinData/domain_growth_chart.png');
    expect(chartPng).toBeDefined();
    // PNG magic signature: 89 50 4E 47
    expect(Array.from(chartPng!.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);

    // 교육청 보고서에는 어떤 학생 실명도 포함되지 않아야 함
    for (const learner of sample.learners) {
      expect(sectionXml).not.toContain(learner.realName);
    }
  });

  it('학부모 성장 편지 .hwpx는 {{STUDENT_NAME}} 치환 누락 0건, 낙인 표현 0건, mimetype STORE를 보장한다', async () => {
    const sample = buildSampleWorkspace();
    const pkg = buildLocalDeterministicDraft({
      programConfig: sample.programConfig,
      learners: sample.learners,
      scores: sample.scores,
      memos: sample.memos,
    });

    // 단일 편지 검증
    const firstLetter = pkg.parentLetters[0];
    const firstLearner = sample.learners[0];
    const singleBytes = await buildSingleParentLetterHwpx({
      letter: firstLetter,
      learner: firstLearner,
      stat: pkg.verifiedStats.learnerStats[0],
      programConfig: sample.programConfig,
    });

    const singleFirstEntry = inspectFirstZipEntry(singleBytes);
    expect(singleFirstEntry.name).toBe('mimetype');
    expect(singleFirstEntry.compressionMethod).toBe(0);

    const singleZip = await JSZip.loadAsync(singleBytes);
    const singleXml = (await singleZip.file('Contents/section0.xml')?.async('string')) ?? '';
    const singleChart = await singleZip.file('BinData/learner_growth_chart_0.png')?.async('uint8array');
    expect(countUnreplacedPlaceholders(singleXml)).toBe(0);
    expect(singleXml).toContain(firstLearner.realName);
    expect(singleXml).toContain('<hp:pic');
    expect(singleXml).toContain('학부모 회신란');
    expect(singleChart).toBeDefined();
    expect(Array.from(singleChart!.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(findStigmaTerms(singleXml)).toHaveLength(0);

    // 합본 및 일괄 ZIP 번들 검증
    const combinedBytes = await buildCombinedParentLettersHwpx(
      pkg,
      sample.learners,
      sample.programConfig,
    );
    const combinedZip = await JSZip.loadAsync(combinedBytes);
    const combinedXml = (await combinedZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(countUnreplacedPlaceholders(combinedXml)).toBe(0);
    expect(findStigmaTerms(combinedXml)).toHaveLength(0);
    for (const learner of sample.learners) {
      expect(combinedXml).toContain(learner.realName);
    }

    const zipBundleBytes = await buildParentLettersZipBundle(
      pkg,
      sample.learners,
      sample.programConfig,
    );
    const bundle = await JSZip.loadAsync(zipBundleBytes);
    const fileNames = Object.keys(bundle.files);
    // 개별 5개 + 전체 모음 1개 = 6개 .hwpx
    expect(fileNames.filter((n) => n.endsWith('.hwpx'))).toHaveLength(sample.learners.length + 1);
  });

  it('정산용 월별 출석부·지도일지 .hwpx 및 다문화 7개국 이중언어 성장 편지 .hwpx가 규격을 준수한다', async () => {
    const sample = buildSampleWorkspace();

    // 1. 월별 출석부·지도일지 .hwpx (익명 모드)
    const logbookBytes = await buildAttendanceLogbookHwpx({
      programConfig: sample.programConfig,
      learners: sample.learners,
      memos: sample.memos,
      options: { monthFilter: '2026-04', includeRealNames: false, includeSignatureBox: true },
    });
    const logFirst = inspectFirstZipEntry(logbookBytes);
    expect(logFirst.name).toBe('mimetype');
    expect(logFirst.compressionMethod).toBe(0);
    const logZip = await JSZip.loadAsync(logbookBytes);
    const logXml = (await logZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(logXml).toContain('2026-04');
    expect(logXml).toContain('지도 실적 확인 및 서명');
    expect(logXml).not.toContain('김서준');

    // 2. 다문화 이중언어 성장 편지 .hwpx (베트남어 vi 병기 + {{STUDENT_NAME}} 치환 누락 0건)
    const pkg = buildLocalDeterministicDraft({
      programConfig: sample.programConfig,
      learners: sample.learners,
      scores: sample.scores,
      memos: sample.memos,
    });
    const translation = await translateParentLetterBilingual({
      letter: pkg.parentLetters[0],
      languageCode: 'vi',
    });
    const bilingualBytes = await buildSingleParentLetterHwpx({
      letter: { ...pkg.parentLetters[0], bilingualTranslation: translation },
      learner: sample.learners[0],
      stat: pkg.verifiedStats.learnerStats[0],
      programConfig: sample.programConfig,
    });
    const biZip = await JSZip.loadAsync(bilingualBytes);
    const biXml = (await biZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(countUnreplacedPlaceholders(biXml)).toBe(0);
    expect(biXml).toContain('Tiếng Việt');
    expect(biXml).toContain('김서준');
  });
});
