import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import { findStigmaTerms } from '../schemas/growthSchemas';
import {
  buildCombinedParentLettersHwpx,
  buildOfficialReportHwpx,
  buildParentLettersZipBundle,
  buildSingleParentLetterHwpx,
} from '../services/export/growthHwpxBuilder';
import { HWPX_MIMETYPE } from '../services/export/templates/containerXml';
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
});
