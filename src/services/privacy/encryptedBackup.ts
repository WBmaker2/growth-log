import type { EncryptedBackupEnvelope, GrowthWorkspaceData } from '../../types/growthLog';

const PBKDF2_ITERATIONS = 120_000;
const SALT_LENGTH_BYTES = 16;
const IV_LENGTH_BYTES = 12;

function getSubtleCrypto(): SubtleCrypto {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) {
    throw new Error('이 환경에서는 Web Crypto API(AES-GCM 암호화)를 사용할 수 없습니다.');
  }
  return cryptoApi.subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

export function isEncryptedBackupEnvelope(value: unknown): value is EncryptedBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.format === 'growth-log-encrypted-v1' &&
    candidate.algorithm === 'AES-GCM' &&
    typeof candidate.saltBase64 === 'string' &&
    typeof candidate.ivBase64 === 'string' &&
    typeof candidate.ciphertextBase64 === 'string' &&
    typeof candidate.iterations === 'number'
  );
}

export async function encryptBackupPayload(
  data: GrowthWorkspaceData,
  password: string,
): Promise<EncryptedBackupEnvelope> {
  const trimmedPassword = password.trim();
  if (trimmedPassword.length < 4) {
    throw new Error('백업 암호화 비밀번호는 최소 4자 이상 입력해 주세요.');
  }

  const subtle = getSubtleCrypto();
  const salt = new Uint8Array(new ArrayBuffer(SALT_LENGTH_BYTES));
  const iv = new Uint8Array(new ArrayBuffer(IV_LENGTH_BYTES));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(trimmedPassword, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintextBytes);

  return {
    format: 'growth-log-encrypted-v1',
    algorithm: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(iv),
    ciphertextBase64: bytesToBase64(new Uint8Array(cipherBuffer)),
    createdAt: new Date().toISOString(),
  };
}

export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  password: string,
): Promise<GrowthWorkspaceData> {
  if (!isEncryptedBackupEnvelope(envelope)) {
    throw new Error('올바른 GrowthLog 암호화 백업 파일 형식이 아닙니다.');
  }

  const trimmedPassword = password.trim();
  if (!trimmedPassword) {
    throw new Error('복호화 비밀번호를 입력해 주세요.');
  }

  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(envelope.saltBase64);
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);

  try {
    const key = await deriveAesKey(trimmedPassword, salt, envelope.iterations, ['decrypt']);
    const decryptedBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const jsonText = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(jsonText) as GrowthWorkspaceData;

    if (!parsed || (parsed.version !== 1 && parsed.version !== 2) || !Array.isArray(parsed.learners)) {
      throw new Error('복호화된 데이터 구조가 올바르지 않습니다.');
    }

    return parsed;
  } catch (error) {
    if (error instanceof Error && error.message.includes('데이터 구조')) {
      throw error;
    }
    throw new Error('비밀번호가 일치하지 않거나 손상된 백업 파일입니다.');
  }
}
