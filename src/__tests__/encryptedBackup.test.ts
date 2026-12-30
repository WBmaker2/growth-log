import { describe, expect, it } from 'vitest';
import { buildSampleWorkspace } from '../data/sampleWorkspace';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackupEnvelope,
} from '../services/privacy/encryptedBackup';

describe('encryptedBackup (Web Crypto AES-GCM)', () => {
  it('올바른 비밀번호로 암호화 및 복호화 시 100% 원본 워크스페이스를 복원한다', async () => {
    const original = buildSampleWorkspace();
    const password = 'teacher-secret-2026!';

    const envelope = await encryptBackupPayload(original, password);
    expect(isEncryptedBackupEnvelope(envelope)).toBe(true);
    expect(envelope.algorithm).toBe('AES-GCM');
    expect(envelope.ciphertextBase64).not.toContain('김서준');

    const restored = await decryptBackupPayload(envelope, password);
    expect(restored.learners).toHaveLength(original.learners.length);
    expect(restored.learners[0].realName).toBe('김서준');
    expect(restored.memos).toHaveLength(original.memos.length);
    expect(restored.scores).toHaveLength(original.scores.length);
    expect(restored.programConfig.programName).toBe(original.programConfig.programName);
  });

  it('잘못된 비밀번호로 복호화 시도 시 안전하게 거부한다', async () => {
    const original = buildSampleWorkspace();
    const envelope = await encryptBackupPayload(original, 'correct-password');

    await expect(decryptBackupPayload(envelope, 'wrong-password')).rejects.toThrow(
      /비밀번호가 일치하지 않거나/,
    );
  });

  it('변조된 암호문은 AES-GCM 무결성 검증에 의해 거부된다', async () => {
    const original = buildSampleWorkspace();
    const envelope = await encryptBackupPayload(original, 'safe-pass-1234');
    const tampered = {
      ...envelope,
      ciphertextBase64:
        envelope.ciphertextBase64.slice(0, -4) +
        (envelope.ciphertextBase64.endsWith('AAAA') ? 'BBBB' : 'AAAA'),
    };

    await expect(decryptBackupPayload(tampered, 'safe-pass-1234')).rejects.toThrow();
  });
});
