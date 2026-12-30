import type { PiiFinding, PiiRedactionResult } from '../../types/growthLog';

const PHONE_REGEX = /\b(?:01[016789]|02|0[3-6][1-5])[-.\s]?\d{3,4}[-.\s]?\d{4}\b/g;
const RRN_REGEX = /\b\d{6}[-\s]?[1-4]\d{6}\b/g;
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const GUARDIAN_NAME_REGEX =
  /(어머니|어머님|아버지|아버님|모친|부친|보호자|할머니|할아버지)\s*([가-힣]{2,4})(?=\s|님|씨|과|와|께서|께|이|가|은|는|을|를|,|\.|$)/g;

// 도로명 주소 / 아파트 동·호수 패턴
const STREET_ADDRESS_REGEX =
  /(?:[가-힣]{2,10}(?:로|길)\s*\d{1,4}(?:-\d{1,4})?|[가-힣A-Za-z0-9]{2,12}아파트\s*\d{1,4}동(?:\s*\d{1,4}호)?)/g;

const SENSITIVE_FAMILY_KEYWORDS = [
  '기초생활수급',
  '차상위',
  '한부모',
  '조손가정',
  '다문화가정',
  '부모 이혼',
  '이혼 가정',
  '이혼 소송',
  '아동학대',
  '보호관찰',
  '정신과',
  '약물복용',
  '약물 복용',
  'ADHD',
  '우울증',
  '지적장애',
  '경계선지능',
  '경제적 어려움',
  '가정폭력',
  '생활고',
] as const;

const SENSITIVE_INSTITUTION_KEYWORDS = [
  '소아정신과',
  '정신건강의학과',
  '아동발달센터',
  '청소년상담복지센터',
  '지역아동센터',
  '드림스타트',
  '위센터',
  'Wee센터',
  '종합사회복지관',
] as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface RedactionContext {
  studentNames?: Array<{ realName: string; code: string }>;
  customBlockedTerms?: string[];
}

/**
 * 주간 지도 메모 및 진단 비고 전송 전 Strict Zero-PII v2 탐지 및 마스킹
 * - 등록된 학습자 실명 → 익명 코드(학습자 A 등)로 치환
 * - 교사 커스텀 비식별 단어장(또래 친구 실명, 특정 병원·센터명 등) 차단
 * - 전화번호, 주민등록번호, 이메일, 보호자 실명, 도로명·아파트 주소, 민감 기관·가정사 키워드 탐지 및 치환
 */
export function redactPiiText(rawText: string, context: RedactionContext = {}): PiiRedactionResult {
  if (!rawText) {
    return { sanitizedText: '', findings: [], hasPii: false, hasBlockingPii: false };
  }

  let sanitizedText = rawText;
  const findings: PiiFinding[] = [];
  const seen = new Set<string>();

  const pushFinding = (finding: PiiFinding) => {
    const key = `${finding.category}:${finding.matchedText}`;
    if (!seen.has(key)) {
      seen.add(key);
      findings.push(finding);
    }
  };

  // 1. 등록된 학생 실명 탐지 및 익명 코드 치환 (긴 이름 우선)
  const sortedStudents = [...(context.studentNames ?? [])]
    .filter((entry) => entry.realName.trim().length >= 2)
    .sort((a, b) => b.realName.trim().length - a.realName.trim().length);

  for (const { realName, code } of sortedStudents) {
    const trimmed = realName.trim();
    const pattern = new RegExp(escapeRegex(trimmed), 'g');
    if (pattern.test(sanitizedText)) {
      pushFinding({
        category: 'student_name',
        matchedText: trimmed,
        label: `학생 실명('${trimmed}') → '${code}'로 치환 필요`,
        severity: 'block',
      });
      sanitizedText = sanitizedText.replace(pattern, code);
    }
  }

  // 2. 교사 커스텀 비식별 단어장
  const sortedCustom = [...(context.customBlockedTerms ?? [])]
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const term of sortedCustom) {
    const pattern = new RegExp(escapeRegex(term), 'gi');
    if (pattern.test(sanitizedText)) {
      pushFinding({
        category: 'custom_term',
        matchedText: term,
        label: `커스텀 비식별 지정어('${term}') 탐지`,
        severity: 'block',
      });
      sanitizedText = sanitizedText.replace(pattern, '[비식별 제외]');
    }
  }

  // 3. 주민등록번호
  sanitizedText = sanitizedText.replace(RRN_REGEX, (match) => {
    pushFinding({
      category: 'rrn',
      matchedText: match,
      label: '주민등록번호 패턴 탐지',
      severity: 'block',
    });
    return '[민감번호 삭제]';
  });

  // 4. 연락처(전화번호)
  sanitizedText = sanitizedText.replace(PHONE_REGEX, (match) => {
    pushFinding({
      category: 'phone',
      matchedText: match,
      label: `연락처('${match}') 탐지`,
      severity: 'block',
    });
    return '[연락처 삭제]';
  });

  // 5. 이메일
  sanitizedText = sanitizedText.replace(EMAIL_REGEX, (match) => {
    pushFinding({
      category: 'email',
      matchedText: match,
      label: `이메일('${match}') 탐지`,
      severity: 'block',
    });
    return '[이메일 삭제]';
  });

  // 6. 보호자 실명
  sanitizedText = sanitizedText.replace(GUARDIAN_NAME_REGEX, (match, role: string, name: string) => {
    pushFinding({
      category: 'guardian_name',
      matchedText: match,
      label: `보호자 실명('${role} ${name}') 탐지`,
      severity: 'block',
    });
    return `${role} [보호자]`;
  });

  // 7. 도로명·아파트 주소 패턴
  sanitizedText = sanitizedText.replace(STREET_ADDRESS_REGEX, (match) => {
    pushFinding({
      category: 'address',
      matchedText: match,
      label: `주소 패턴('${match}') 탐지`,
      severity: 'block',
    });
    return '[주소 삭제]';
  });

  // 8. 민감 기관명(병원·상담·복지기관)
  for (const inst of SENSITIVE_INSTITUTION_KEYWORDS) {
    const pattern = new RegExp(escapeRegex(inst), 'gi');
    if (pattern.test(sanitizedText)) {
      pushFinding({
        category: 'institution',
        matchedText: inst,
        label: `민감 기관명('${inst}') 탐지`,
        severity: 'block',
      });
      sanitizedText = sanitizedText.replace(pattern, '[외부기관 제외]');
    }
  }

  // 9. 민감 가정사·진단 키워드
  for (const keyword of SENSITIVE_FAMILY_KEYWORDS) {
    const pattern = new RegExp(escapeRegex(keyword), 'gi');
    if (pattern.test(sanitizedText)) {
      pushFinding({
        category: 'sensitive_family',
        matchedText: keyword,
        label: `민감 가정사·임상 키워드('${keyword}') 탐지`,
        severity: 'block',
      });
      sanitizedText = sanitizedText.replace(pattern, '[가정·정서 민감정보 제외]');
    }
  }

  return {
    sanitizedText,
    findings,
    hasPii: findings.length > 0,
    hasBlockingPii: findings.some((f) => f.severity === 'block'),
  };
}

/**
 * 객체 내 여러 텍스트 필드를 한 번에 검사할 때 사용
 */
export function scanFieldsForPii(
  fields: Record<string, string>,
  context: RedactionContext = {},
): {
  sanitizedFields: Record<string, string>;
  findings: PiiFinding[];
  hasPii: boolean;
  hasBlockingPii: boolean;
} {
  const sanitizedFields: Record<string, string> = {};
  const allFindings: PiiFinding[] = [];
  const seen = new Set<string>();

  for (const [key, value] of Object.entries(fields)) {
    const result = redactPiiText(value, context);
    sanitizedFields[key] = result.sanitizedText;
    for (const finding of result.findings) {
      const dedupeKey = `${finding.category}:${finding.matchedText}`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        allFindings.push(finding);
      }
    }
  }

  return {
    sanitizedFields,
    findings: allFindings,
    hasPii: allFindings.length > 0,
    hasBlockingPii: allFindings.some((f) => f.severity === 'block'),
  };
}
