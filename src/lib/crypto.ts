
/**
 * zimCalculator - SafeSpace
 * Encryption utilities
 *
 * Key derivation: PBKDF2-SHA256
 * Encryption: AES-GCM-256
 * Salt: 16 random bytes
 * IV: 12 random bytes per encryption
 */

const PBKDF2_ITERATIONS = 310_000;
const AES_KEY_LENGTH = 256;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;

// ---------------------------------------------------------------------
// CRYPTO AVAILABILITY
// ---------------------------------------------------------------------

function getCrypto(): Crypto {
  const cryptoAPI = globalThis.crypto;

  if (!cryptoAPI || !cryptoAPI.subtle) {
    throw new Error(
      'Secure encryption is unavailable. Use a supported browser over HTTPS or localhost.'
    );
  }

  return cryptoAPI;
}

// ---------------------------------------------------------------------
// ARRAY BUFFER HELPER
// ---------------------------------------------------------------------

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

// ---------------------------------------------------------------------
// BASE64 ENCODING
// ---------------------------------------------------------------------

export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);

  // Convert in chunks to avoid exceeding the function argument limit.
  const chunkSize = 0x8000;
  let binary = '';

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);

    for (let j = 0; j < chunk.length; j++) {
      binary += String.fromCharCode(chunk[j]);
    }
  }

  return btoa(binary);
}

// ---------------------------------------------------------------------
// BASE64 DECODING
// ---------------------------------------------------------------------

export function fromBase64(base64: string): Uint8Array {
  if (
    typeof base64 !== 'string' ||
    base64.length === 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      base64
    )
  ) {
    throw new Error('Invalid Base64 data.');
  }

  let binary: string;

  try {
    binary = atob(base64);
  } catch {
    throw new Error('Unable to decode Base64 data.');
  }

  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

// ---------------------------------------------------------------------
// GENERATE A RANDOM SALT
// ---------------------------------------------------------------------

export function generateSalt(): string {
  const cryptoAPI = getCrypto();

  const salt = cryptoAPI.getRandomValues(
    new Uint8Array(SALT_LENGTH)
  );

  return toBase64(toArrayBuffer(salt));
}

// ---------------------------------------------------------------------
// DERIVE ENCRYPTION KEY
// ---------------------------------------------------------------------

export async function deriveEncryptionKey(
  passcode: string,
  saltBase64: string
): Promise<CryptoKey> {
  if (typeof passcode !== 'string' || passcode.length === 0) {
    throw new Error('A passphrase is required.');
  }

  const cryptoAPI = getCrypto();

  const salt = fromBase64(saltBase64);

  if (salt.length !== SALT_LENGTH) {
    throw new Error('Invalid encryption salt.');
  }

  const encoder = new TextEncoder();

  // Import the passphrase as key material.
  const keyMaterial = await cryptoAPI.subtle.importKey(
    'raw',
    encoder.encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  // Derive an AES-GCM 256-bit encryption key.
  return cryptoAPI.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    {
      name: 'AES-GCM',
      length: AES_KEY_LENGTH,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

// ---------------------------------------------------------------------
// SHA-256 HASH
// ---------------------------------------------------------------------

export async function calculateSHA256(
  data: Uint8Array
): Promise<string> {
  const cryptoAPI = getCrypto();

  const hashBuffer = await cryptoAPI.subtle.digest(
    'SHA-256',
    toArrayBuffer(data)
  );

  return Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

// ---------------------------------------------------------------------
// ENCRYPT DATA
// ---------------------------------------------------------------------

export async function encryptPayload(
  plaintext: string,
  key: CryptoKey
): Promise<{
  cipherText: string;
  iv: string;
  sha256Hash: string;
}> {
  if (typeof plaintext !== 'string') {
    throw new Error('The data to encrypt must be text.');
  }

  const cryptoAPI = getCrypto();
  const encoder = new TextEncoder();

  const data = encoder.encode(plaintext);

  // Generate a fresh, random 12-byte IV for every encryption.
  const iv = cryptoAPI.getRandomValues(
    new Uint8Array(IV_LENGTH)
  );

  // Calculate the hash of the original plaintext.
  const sha256Hash = await calculateSHA256(data);

  // Encrypt using AES-GCM.
  const encryptedBuffer = await cryptoAPI.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      tagLength: 128,
    },
    key,
    toArrayBuffer(data)
  );

  return {
    cipherText: toBase64(encryptedBuffer),
    iv: toBase64(toArrayBuffer(iv)),
    sha256Hash,
  };
}

// ---------------------------------------------------------------------
// DECRYPT DATA
// ---------------------------------------------------------------------

export async function decryptPayload(
  cipherTextBase64: string,
  ivBase64: string,
  key: CryptoKey,
  expectedSha256Hash?: string
): Promise<string> {
  const cryptoAPI = getCrypto();

  const cipherText = fromBase64(cipherTextBase64);
  const iv = fromBase64(ivBase64);

  if (iv.length !== IV_LENGTH) {
    throw new Error('Invalid encryption IV.');
  }

  if (cipherText.length < 16) {
    throw new Error('Invalid or incomplete encrypted data.');
  }

  let decryptedBuffer: ArrayBuffer;

  try {
    decryptedBuffer = await cryptoAPI.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        tagLength: 128,
      },
      key,
      toArrayBuffer(cipherText)
    );
  } catch {
    throw new Error(
      'Decryption failed. The passphrase may be incorrect or the encrypted data may have been modified.'
    );
  }

  const decryptedBytes = new Uint8Array(decryptedBuffer);

  // Optionally verify the original plaintext hash.
  if (expectedSha256Hash !== undefined) {
    if (!/^[a-fA-F0-9]{64}$/.test(expectedSha256Hash)) {
      throw new Error('Invalid SHA-256 hash.');
    }

    const actualHash = await calculateSHA256(decryptedBytes);

    if (actualHash !== expectedSha256Hash.toLowerCase()) {
      throw new Error('The decrypted data failed hash verification.');
    }
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(
      decryptedBytes
    );
  } catch {
    throw new Error('The decrypted data is not valid UTF-8 text.');
  }
}
