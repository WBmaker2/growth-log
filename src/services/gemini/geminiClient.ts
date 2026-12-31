import { GoogleGenAI } from '@google/genai';

export const GROWTH_LOG_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_API_KEY_URL = 'https://aistudio.google.com/apikey';

const SESSION_KEY = 'growthlog_gemini_api_key_session';
const LOCAL_KEY = 'growthlog_gemini_api_key_local';

export interface GeminiApiKeyTestResult {
  ok: boolean;
  model: string;
  latencyMs: number;
  replyPreview?: string;
  message: string;
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('Google AI Studio API 키를 입력해 주세요.');
  }
  return new GoogleGenAI({ apiKey: trimmed });
}

interface RawStepContentPart {
  type?: string;
  text?: string;
}

interface RawInteractionStep {
  type?: string;
  content?: RawStepContentPart[];
}

function extractTestReplyText(interaction: {
  output_text?: string;
  steps?: RawInteractionStep[];
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const steps = interaction.steps ?? [];
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      const joined = step.content
        .filter((part) => part.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text ?? '')
        .join('')
        .trim();
      if (joined) return joined;
    }
  }
  return '';
}

export function formatGeminiTestError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '알 수 없는 오류가 발생했습니다.';
  const lower = raw.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('400')
  ) {
    return '유효하지 않은 API 키입니다. Google AI Studio에서 발급한 키를 다시 확인해 주세요.';
  }
  if (
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('forbidden')
  ) {
    return 'API 키 권한이 제한되어 있습니다. Google AI Studio에서 키 권한 설정을 확인해 주세요.';
  }
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return '요청 한도(할당량)를 초과했습니다. 잠시 후 다시 시도하거나 할당량을 확인해 주세요.';
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return `모델(${GROWTH_LOG_MODEL})에 접근할 수 없습니다. API 키의 모델 사용 권한을 확인해 주세요.`;
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network') ||
    lower.includes('timeout')
  ) {
    return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
  }

  const trimmed = raw.trim().slice(0, 140);
  return trimmed ? `연결 테스트 실패: ${trimmed}` : '연결 테스트에 실패했습니다.';
}

export async function testGeminiApiKey(
  apiKey: string,
  clientFactory: (key: string) => GoogleGenAI = createGeminiClient,
): Promise<GeminiApiKeyTestResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return {
      ok: false,
      model: GROWTH_LOG_MODEL,
      latencyMs: 0,
      message: '테스트할 Gemini API 키를 먼저 입력해 주세요.',
    };
  }

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const ai = clientFactory(trimmed);
    const interaction = await ai.interactions.create({
      model: GROWTH_LOG_MODEL,
      input: '연결 확인용 요청입니다. OK 한 단어만 출력하세요.',
      generation_config: {
        max_output_tokens: 16,
        thinking_level: 'minimal',
      },
      store: false,
    });

    const elapsed = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt),
    );
    const replyPreview = extractTestReplyText(
      interaction as unknown as { output_text?: string; steps?: RawInteractionStep[] },
    ).slice(0, 40);

    return {
      ok: true,
      model: GROWTH_LOG_MODEL,
      latencyMs: elapsed,
      replyPreview: replyPreview || 'OK',
      message: `연결 성공 · ${GROWTH_LOG_MODEL} 응답 확인 (${elapsed}ms)`,
    };
  } catch (error) {
    const elapsed = Math.max(
      0,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt),
    );
    return {
      ok: false,
      model: GROWTH_LOG_MODEL,
      latencyMs: elapsed,
      message: formatGeminiTestError(error),
    };
  }
}

export function loadStoredApiKey(): { apiKey: string; persistInLocal: boolean } {
  if (typeof window === 'undefined') {
    return { apiKey: '', persistInLocal: false };
  }
  const localVal = window.localStorage.getItem(LOCAL_KEY);
  if (localVal) {
    return { apiKey: localVal, persistInLocal: true };
  }
  const sessionVal = window.sessionStorage.getItem(SESSION_KEY) ?? '';
  return { apiKey: sessionVal, persistInLocal: false };
}

export function saveStoredApiKey(apiKey: string, persistInLocal: boolean): void {
  if (typeof window === 'undefined') return;
  const trimmed = apiKey.trim();
  if (!trimmed) {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(LOCAL_KEY);
    return;
  }
  if (persistInLocal) {
    window.localStorage.setItem(LOCAL_KEY, trimmed);
    window.sessionStorage.removeItem(SESSION_KEY);
  } else {
    window.sessionStorage.setItem(SESSION_KEY, trimmed);
    window.localStorage.removeItem(LOCAL_KEY);
  }
}
