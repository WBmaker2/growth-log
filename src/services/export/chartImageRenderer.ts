import type { GroupGrowthStats, LearnerGrowthStats } from '../../types/growthLog';

// Valid 1x1 emerald PNG fallback for non-DOM environments (e.g., Node/Vitest unit tests)
const FALLBACK_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(base64ToUint8Array(FALLBACK_PNG_BASE64));
        return;
      }
      blob
        .arrayBuffer()
        .then((buf) => resolve(new Uint8Array(buf)))
        .catch(() => resolve(base64ToUint8Array(FALLBACK_PNG_BASE64)));
    }, 'image/png');
  });
}

function createOffscreenCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

/**
 * 영역별 사전→사후 평균 점수 비교 막대 차트를 고해상도 PNG(Uint8Array)로 렌더링
 */
export async function renderDomainBarChartPng(stats: GroupGrowthStats): Promise<Uint8Array> {
  const width = 1040;
  const height = 420;
  const surface = createOffscreenCanvas(width, height);
  if (!surface) {
    return base64ToUint8Array(FALLBACK_PNG_BASE64);
  }

  const { canvas, ctx } = surface;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // 외곽 테두리
  ctx.strokeStyle = '#D5E1DB';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // 제목
  ctx.fillStyle = '#0F5132';
  ctx.font = 'bold 24px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText('영역별 사전 · 사후 진단 평균 점수 비교', 36, 44);

  // 범례
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(width - 270, 26, 18, 18);
  ctx.fillStyle = '#334155';
  ctx.font = '16px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText('사전 평균', width - 244, 41);

  ctx.fillStyle = '#0F766E';
  ctx.fillRect(width - 145, 26, 18, 18);
  ctx.fillStyle = '#0F5132';
  ctx.fillText('사후 평균', width - 119, 41);

  const pad = { top: 82, right: 44, bottom: 68, left: 70 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  // 가로 눈금선
  for (const tick of [0, 25, 50, 75, 100]) {
    const y = pad.top + ((100 - tick) / 100) * plotH;
    ctx.strokeStyle = '#E6EEEA';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${tick}`, pad.left - 12, y + 5);
  }

  // 도달 기준선 (70점)
  const cutoffY = pad.top + ((100 - 70) / 100) * plotH;
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad.left, cutoffY);
  ctx.lineTo(pad.left + plotW, cutoffY);
  ctx.stroke();
  ctx.restore();

  const domains = stats.domainSummaries;
  if (domains.length > 0) {
    const groupW = plotW / domains.length;
    const barW = Math.min(44, groupW * 0.28);

    domains.forEach((d, idx) => {
      const centerX = pad.left + groupW * (idx + 0.5);
      const preVal = d.preAverage ?? 0;
      const postVal = d.postAverage ?? 0;

      const preH = (Math.max(0, Math.min(100, preVal)) / 100) * plotH;
      const postH = (Math.max(0, Math.min(100, postVal)) / 100) * plotH;

      // 사전 막대
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(centerX - barW - 5, pad.top + plotH - preH, barW, preH);

      // 사후 막대
      ctx.fillStyle = '#0F766E';
      ctx.fillRect(centerX + 5, pad.top + plotH - postH, barW, postH);

      // 값 레이블
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = '#475569';
      if (d.preAverage !== null) {
        ctx.fillText(`${d.preAverage}`, centerX - barW / 2 - 5, pad.top + plotH - preH - 8);
      }
      ctx.fillStyle = '#0F5132';
      if (d.postAverage !== null) {
        ctx.fillText(`${d.postAverage}`, centerX + barW / 2 + 5, pad.top + plotH - postH - 8);
      }

      // X축 영역명
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 16px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      ctx.fillText(`${d.domain} (${d.learnerCount}명)`, centerX, height - 24);
    });
  }

  return canvasToPngBytes(canvas);
}

/**
 * 개별 학습자 사전·중간·사후 꺾은선 성장 차트 PNG 렌더링 (학부모 성장 편지 임베딩용)
 */
export async function renderLearnerLineChartPng(
  studentLabel: string,
  stat: LearnerGrowthStats,
): Promise<Uint8Array> {
  const width = 960;
  const height = 340;
  const surface = createOffscreenCanvas(width, height);
  if (!surface) {
    return base64ToUint8Array(FALLBACK_PNG_BASE64);
  }

  const { canvas, ctx } = surface;
  ctx.fillStyle = '#FFFEFA';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#E5DEC9';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0F5132';
  ctx.font = 'bold 21px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText(`${studentLabel} · ${stat.primaryDomain} 성장 추이`, 32, 38);

  const pad = { top: 62, right: 64, bottom: 52, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const cutoffY = pad.top + ((100 - stat.cutoffScore) / 100) * plotH;

  // 도달 구간 연두색 음영
  ctx.fillStyle = '#ECFDF5';
  ctx.fillRect(pad.left, pad.top, plotW, Math.max(0, cutoffY - pad.top));

  // 눈금선
  for (const tick of [0, 25, 50, 75, 100]) {
    const y = pad.top + ((100 - tick) / 100) * plotH;
    ctx.strokeStyle = '#ECEAE2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#6B7280';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${tick}`, pad.left - 10, y + 4);
  }

  // 도달 기준선
  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad.left, cutoffY);
  ctx.lineTo(pad.left + plotW, cutoffY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#047857';
  ctx.font = 'bold 13px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`도달 기준선 ${stat.cutoffScore}점`, pad.left + plotW - 4, cutoffY - 8);

  const phases: Array<{ label: string; score: number | null; x: number }> = [
    { label: '사전 진단', score: stat.preScore, x: pad.left + plotW * 0.12 },
    { label: '중간 진단', score: stat.midScore, x: pad.left + plotW * 0.5 },
    { label: '사후 진단', score: stat.postScore, x: pad.left + plotW * 0.88 },
  ];

  // X축 레이블
  ctx.textAlign = 'center';
  ctx.fillStyle = '#374151';
  ctx.font = 'bold 15px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  phases.forEach((p) => {
    ctx.fillText(p.label, p.x, height - 18);
  });

  const validPoints = phases
    .filter((p): p is { label: string; score: number; x: number } => p.score !== null)
    .map((p) => ({
      ...p,
      y: pad.top + ((100 - Math.max(0, Math.min(100, p.score))) / 100) * plotH,
    }));

  if (validPoints.length >= 2) {
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    validPoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
  }

  validPoints.forEach((pt) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#17211D';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${pt.score}점`, pt.x, pt.y - 16);
  });

  return canvasToPngBytes(canvas);
}
