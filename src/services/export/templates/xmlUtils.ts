/**
 * OWPML (KS X 6101) XML 안전한 이스케이프 및 공용 헬퍼
 */
export function escapeXml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'document';
}

export function createParagraphXml(
  text: string,
  options: {
    id: number;
    paraPrIDRef?: number;
    charPrIDRef?: number;
    pageBreak?: number;
  },
): string {
  const { id, paraPrIDRef = 0, charPrIDRef = 0, pageBreak = 0 } = options;
  return `  <hp:p id="${id}" paraPrIDRef="${paraPrIDRef}" styleIDRef="0" pageBreak="${pageBreak}" columnBreak="0" merged="0">
    <hp:run charPrIDRef="${charPrIDRef}">
      <hp:t>${escapeXml(text)}</hp:t>
    </hp:run>
  </hp:p>`;
}

/**
 * OWPML 내장 이미지(<hp:pic>) 문단 빌더
 * - binaryItemId는 Contents/content.hpf의 <opf:item id="...">와 정확히 일치해야 함
 */
export function createImageParagraphXml(options: {
  id: number;
  picId: number;
  binaryItemId: string;
  widthHwp: number;
  heightHwp: number;
  caption?: string;
}): string {
  const { id, picId, binaryItemId, widthHwp, heightHwp, caption } = options;
  const captionXml = caption
    ? `\n  <hp:p id="${id + 1}" paraPrIDRef="2" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="5">
      <hp:t>${escapeXml(caption)}</hp:t>
    </hp:run>
  </hp:p>`
    : '';

  return `  <hp:p id="${id}" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:pic id="${picId}" zOrder="0" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${picId}" reverse="0">
        <hp:offset x="0" y="0"/>
        <hp:orgSz width="${widthHwp}" height="${heightHwp}"/>
        <hp:curSz width="${widthHwp}" height="${heightHwp}"/>
        <hp:flip horizontal="0" vertical="0"/>
        <hp:rotationInfo angle="0" centerX="${Math.round(widthHwp / 2)}" centerY="${Math.round(heightHwp / 2)}" rotateimage="1"/>
        <hp:renderingInfo>
          <hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
          <hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
          <hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>
        </hp:renderingInfo>
        <hc:img binaryItemIDRef="${escapeXml(binaryItemId)}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/>
        <hp:imgRect>
          <hc:pt0 x="0" y="0"/>
          <hc:pt1 x="${widthHwp}" y="0"/>
          <hc:pt2 x="${widthHwp}" y="${heightHwp}"/>
          <hc:pt3 x="0" y="${heightHwp}"/>
        </hp:imgRect>
        <hp:imgClip left="0" right="${widthHwp}" top="0" bottom="${heightHwp}"/>
        <hp:inMargin left="0" right="0" top="0" bottom="0"/>
        <hp:sz width="${widthHwp}" widthRelTo="ABSOLUTE" height="${heightHwp}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="CENTER" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="120" bottom="120"/>
      </hp:pic>
    </hp:run>
  </hp:p>${captionXml}`;
}

export interface HwpxTableCell {
  text: string;
  isHeader?: boolean;
  align?: 'left' | 'center' | 'right';
}

/**
 * OWPML 표준 표(<hp:tbl>) 빌더
 * - A4 본문 가용 너비: 48,188 HWPUNIT (약 170mm = 210mm - 좌20mm - 우20mm)
 */
export function createTableXml(options: {
  id: number;
  headers: string[];
  rows: HwpxTableCell[][];
  colWidths: number[];
  startParaId: number;
  rowHeight?: number;
}): { xml: string; nextParaId: number } {
  const { id, headers, rows, colWidths, startParaId, rowHeight = 2400 } = options;
  const totalWidth = colWidths.reduce((sum, w) => sum + w, 0);
  const rowCount = 1 + rows.length;
  const colCount = headers.length;
  let paraId = startParaId;

  const headerCells = headers
    .map((label, colIdx) => {
      const cellParaId = paraId++;
      return `          <hp:tc name="" header="1" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="3">
            <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
              <hp:p id="${cellParaId}" paraPrIDRef="2" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
                <hp:run charPrIDRef="4">
                  <hp:t>${escapeXml(label)}</hp:t>
                </hp:run>
              </hp:p>
            </hp:subList>
            <hp:cellAddr colAddr="${colIdx}" rowAddr="0"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
            <hp:cellSz width="${colWidths[colIdx]}" height="2500"/>
            <hp:cellMargin left="140" right="140" top="100" bottom="100"/>
          </hp:tc>`;
    })
    .join('\n');

  const bodyRowsXml = rows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((cell, cIdx) => {
          const cellParaId = paraId++;
          const paraPr = cell.align === 'left' ? 0 : cell.align === 'right' ? 5 : 2;
          const charPr = cell.isHeader ? 4 : 3;
          const fillRef = cell.isHeader ? 3 : 2;
          return `          <hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${fillRef}">
            <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
              <hp:p id="${cellParaId}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
                <hp:run charPrIDRef="${charPr}">
                  <hp:t>${escapeXml(cell.text)}</hp:t>
                </hp:run>
              </hp:p>
            </hp:subList>
            <hp:cellAddr colAddr="${cIdx}" rowAddr="${rIdx + 1}"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
            <hp:cellSz width="${colWidths[cIdx]}" height="${rowHeight}"/>
            <hp:cellMargin left="140" right="140" top="100" bottom="100"/>
          </hp:tc>`;
        })
        .join('\n');

      return `        <hp:tr>
${cellsXml}
        </hp:tr>`;
    })
    .join('\n');

  const wrapperParaId = paraId++;
  const xml = `  <hp:p id="${wrapperParaId}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${id}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCount}" colCnt="${colCount}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${totalWidth}" widthRelTo="ABSOLUTE" height="${2500 + rows.length * rowHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="140" bottom="240"/>
        <hp:inMargin left="140" right="140" top="100" bottom="100"/>
        <hp:tr>
${headerCells}
        </hp:tr>
${bodyRowsXml}
      </hp:tbl>
    </hp:run>
  </hp:p>`;

  return { xml, nextParaId: paraId };
}
