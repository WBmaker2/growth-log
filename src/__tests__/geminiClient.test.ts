import { describe, expect, it, vi } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import {
  formatGeminiTestError,
  GEMINI_API_KEY_URL,
  GROWTH_LOG_MODEL,
  testGeminiApiKey,
} from '../services/gemini/geminiClient';

describe('geminiClient API key test & URL', () => {
  it('exposes official Google AI Studio API key URL', () => {
    expect(GEMINI_API_KEY_URL).toBe('https://aistudio.google.com/apikey');
  });

  it('rejects empty or whitespace-only API key before making a request', async () => {
    const factory = vi.fn();
    const res = await testGeminiApiKey('   ', factory);
    expect(res.ok).toBe(false);
    expect(res.message).toContain('먼저 입력');
    expect(factory).not.toHaveBeenCalled();
  });

  it('returns ok=true with latency and replyPreview on successful ping', async () => {
    const createMock = vi.fn().mockResolvedValue({ output_text: 'OK' });
    const fakeClient = {
      interactions: { create: createMock },
    } as unknown as GoogleGenAI;

    const res = await testGeminiApiKey('  AIzaSy-test-key  ', () => fakeClient);
    expect(res.ok).toBe(true);
    expect(res.model).toBe(GROWTH_LOG_MODEL);
    expect(res.replyPreview).toBe('OK');
    expect(res.latencyMs).toBeGreaterThanOrEqual(1);
    expect(res.message).toContain('연결 성공');
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: GROWTH_LOG_MODEL,
        store: false,
      }),
    );
  });

  it('maps common Gemini API errors into clear Korean guidance', () => {
    expect(formatGeminiTestError(new Error('400 API_KEY_INVALID'))).toContain('유효하지 않은 API 키');
    expect(formatGeminiTestError(new Error('403 PERMISSION_DENIED'))).toContain('권한이 제한');
    expect(formatGeminiTestError(new Error('429 RESOURCE_EXHAUSTED'))).toContain('할당량');
    expect(formatGeminiTestError(new Error('Failed to fetch'))).toContain('네트워크 연결');
  });

  it('returns ok=false when interactions.create rejects', async () => {
    const fakeClient = {
      interactions: {
        create: vi.fn().mockRejectedValue(new Error('API key not valid')),
      },
    } as unknown as GoogleGenAI;

    const res = await testGeminiApiKey('AIzaSy-invalid', () => fakeClient);
    expect(res.ok).toBe(false);
    expect(res.message).toContain('유효하지 않은 API 키');
  });
});
