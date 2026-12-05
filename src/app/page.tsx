
'use client';

import React, { useCallback, useRef, useState } from 'react';

import CalculatorDisguise from '@/components/CalculatorDisguise';
import SafeSpaceDashboard from '@/components/SafeSpaceDashboard';

import {
  deriveEncryptionKey,
  generateSalt,
} from '@/lib/crypto';

// ======================================================
// STORAGE KEYS
// ======================================================

const SALT_KEY = 'zimcalc_salt';
const VERIFIER_KEY = 'zimcalc_pin_verifier';
const VERIFIER_IV_KEY = 'zimcalc_pin_verifier_iv';
const LEGACY_PIN_KEY = 'zimcalc_pin';

const VERIFICATION_MESSAGE =
  'zimCalculator-SafeSpace-PIN-Verification-v1';

// ======================================================
// ARRAY BUFFER CONVERSION
// ======================================================

// Creates a proper ArrayBuffer containing the same bytes.
// This avoids TypeScript BufferSource compatibility errors.

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(data.byteLength);

  new Uint8Array(buffer).set(data);

  return buffer;
}

// ======================================================
// BASE64 HELPERS
// ======================================================

function encodeBase64(data: Uint8Array): string {
  let binary = '';

  data.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return window.btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

// ======================================================
// CREATE ENCRYPTED PIN VERIFIER
// ======================================================

async function createPinVerifier(
  key: CryptoKey
): Promise<void> {
  if (!window.crypto?.subtle) {
    throw new Error('Secure encryption is unavailable.');
  }

  // AES-GCM requires a unique 12-byte IV for each encryption.
  const iv = window.crypto.getRandomValues(
    new Uint8Array(12)
  );

  const encrypted = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
    },
    key,
    toArrayBuffer(
      new TextEncoder().encode(VERIFICATION_MESSAGE)
    )
  );

  // Store the encrypted verifier and its IV.
  localStorage.setItem(
    VERIFIER_KEY,
    encodeBase64(new Uint8Array(encrypted))
  );

  localStorage.setItem(
    VERIFIER_IV_KEY,
    encodeBase64(iv)
  );
}

// ======================================================
// VERIFY EXISTING PIN
// ======================================================

async function verifyPin(
  key: CryptoKey
): Promise<boolean> {
  const storedVerifier = localStorage.getItem(VERIFIER_KEY);
  const storedIV = localStorage.getItem(VERIFIER_IV_KEY);

  // Both values must exist.
  if (!storedVerifier || !storedIV) {
    return false;
  }

  try {
    const encryptedData = decodeBase64(storedVerifier);
    const iv = decodeBase64(storedIV);

    if (iv.length !== 12) {
      return false;
    }

    const decrypted = await window.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
      },
      key,
      toArrayBuffer(encryptedData)
    );

    return (
      new TextDecoder().decode(decrypted) ===
      VERIFICATION_MESSAGE
    );
  } catch {
    // Wrong PIN or corrupted verifier.
    return false;
  }
}

// ======================================================
// MAIN HOME COMPONENT
// ======================================================

export default function Home() {
  const [cryptoKey, setCryptoKey] =
    useState<CryptoKey | null>(null);

  const [isUnlocking, setIsUnlocking] = useState(false);

  // Prevent multiple simultaneous unlock attempts.
  const unlockInProgress = useRef(false);

  const handleUnlockVault = useCallback(
    async (pin: string): Promise<boolean> => {
      if (unlockInProgress.current) {
        return false;
      }

      unlockInProgress.current = true;
      setIsUnlocking(true);

      let freshSetup = false;

      try {
        // ----------------------------------------------
        // 1. Validate PIN
        // ----------------------------------------------

        if (!/^\d{4,12}$/.test(pin)) {
          return false;
        }

        // ----------------------------------------------
        // 2. Check browser encryption support
        // ----------------------------------------------

        if (!window.crypto?.subtle) {
          return false;
        }

        // ----------------------------------------------
        // 3. Read existing installation data
        // ----------------------------------------------

        const salt = localStorage.getItem(SALT_KEY);

        const storedVerifier =
          localStorage.getItem(VERIFIER_KEY);

        const storedIV =
          localStorage.getItem(VERIFIER_IV_KEY);

        const legacyPin =
          localStorage.getItem(LEGACY_PIN_KEY);

        const hasVerifierData =
          storedVerifier !== null || storedIV !== null;

        // ----------------------------------------------
        // 4. First-time setup
        // ----------------------------------------------

        if (
          salt === null &&
          !hasVerifierData &&
          legacyPin === null
        ) {
          freshSetup = true;

          const newSalt = generateSalt();

          const newKey = await deriveEncryptionKey(
            pin,
            newSalt
          );

          await createPinVerifier(newKey);

          localStorage.setItem(SALT_KEY, newSalt);

          setCryptoKey(newKey);

          return true;
        }

        // ----------------------------------------------
        // 5. Existing installation must have a salt
        // ----------------------------------------------

        if (!salt) {
          return false;
        }

        const key = await deriveEncryptionKey(pin, salt);

        // ----------------------------------------------
        // 6. Verify an existing installation
        // ----------------------------------------------

        if (hasVerifierData) {
          // A verifier and IV must both exist.
          if (!storedVerifier || !storedIV) {
            return false;
          }

          const isValid = await verifyPin(key);

          if (!isValid) {
            return false;
          }
        }

        // ----------------------------------------------
        // 7. Migrate legacy plaintext PIN
        // ----------------------------------------------

        else if (legacyPin !== null) {
          if (legacyPin !== pin) {
            return false;
          }

          await createPinVerifier(key);

          // Remove plaintext PIN only after successful
          // creation of the encrypted verifier.
          localStorage.removeItem(LEGACY_PIN_KEY);
        }

        // ----------------------------------------------
        // 8. Incomplete or inconsistent installation
        // ----------------------------------------------

        else {
          // Do not silently create a new PIN.
          // Existing encrypted records may depend on
          // the original encryption key.
          return false;
        }

        // ----------------------------------------------
        // 9. Unlock SafeSpace
        // ----------------------------------------------

        setCryptoKey(key);

        return true;

      } catch {
        // Avoid logging PINs, keys or sensitive information.

        if (freshSetup) {
          // Clean up an interrupted first-time setup.
          localStorage.removeItem(SALT_KEY);
          localStorage.removeItem(VERIFIER_KEY);
          localStorage.removeItem(VERIFIER_IV_KEY);
        }

        return false;

      } finally {
        unlockInProgress.current = false;
        setIsUnlocking(false);
      }
    },
    []
  );

  // ====================================================
  // QUICK EXIT
  // ====================================================

  const handleQuickExit = useCallback(() => {
    setCryptoKey(null);
  }, []);

  // ====================================================
  // APPLICATION DISPLAY
  // ====================================================

  if (!cryptoKey) {
    return (
      <CalculatorDisguise
        onUnlockVault={handleUnlockVault}
      />
    );
  }

  return (
    <SafeSpaceDashboard
      cryptoKey={cryptoKey}
      onQuickExit={handleQuickExit}
    />
  );
}
