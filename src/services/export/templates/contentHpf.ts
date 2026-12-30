import { escapeXml } from './xmlUtils';

export interface EmbeddedImageManifestItem {
  id: string;
  href: string;
  mediaType?: string;
}

export function buildContentHpf(
  title: string,
  creator: string,
  embeddedImages: EmbeddedImageManifestItem[] = [],
): string {
  const nowIso = new Date().toISOString();
  const imageManifestXml = embeddedImages
    .map(
      (img) =>
        `    <opf:item id="${escapeXml(img.id)}" href="${escapeXml(img.href)}" media-type="${escapeXml(img.mediaType ?? 'image/png')}" isEmbeded="1"/>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<opf:package xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id="">
  <opf:metadata>
    <opf:title>${escapeXml(title)}</opf:title>
    <opf:language>ko</opf:language>
    <opf:meta name="creator" content="text">${escapeXml(creator)}</opf:meta>
    <opf:meta name="subject" content="text">기초학력 두드림학교 성장 리포트</opf:meta>
    <opf:meta name="description" content="text">GrowthLog OWPML 자동 생성 문서</opf:meta>
    <opf:meta name="CreatedDate" content="text">${nowIso}</opf:meta>
    <opf:meta name="ModifiedDate" content="text">${nowIso}</opf:meta>
  </opf:metadata>
  <opf:manifest>
    <opf:item id="header" href="Contents/header.xml" media-type="application/xml"/>
    <opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/>
    <opf:item id="settings" href="settings.xml" media-type="application/xml"/>${imageManifestXml ? `\n${imageManifestXml}` : ''}
  </opf:manifest>
  <opf:spine>
    <opf:itemref idref="header" linear="yes"/>
    <opf:itemref idref="section0" linear="yes"/>
  </opf:spine>
</opf:package>`;
}
