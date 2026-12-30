import { GoogleGenAI } from '@google/genai';

export const GROWTH_LOG_MODEL = 'gemini-3.5-flash-lite';

const SESSION_KEY = 'growthlog_gemini_api_key_session';
const LOCAL_KEY = 'growthlog_gemini_api_key_local';

export function createGeminiClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('Google AI Studio API 키를 입력해 주세요.');
  }
  return new GoogleGenAI({ apiKey: trimmed });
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
