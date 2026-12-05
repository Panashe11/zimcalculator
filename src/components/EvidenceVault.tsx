'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Upload,
  FileText,
  Image as ImageIcon,
  Trash2,
  Download,
  Search,
  Eye,
  EyeOff,
  Plus,
  AlertCircle,
  CheckCircle,
  FolderLock,
  X,
  Lock,
  RefreshCw,
} from 'lucide-react';

// ==========================================
// CONFIGURATION
// ==========================================

const DB_NAME = 'zimcalculator_safespace_vault';
const DB_VERSION = 2;

const STORE_NAME = 'vault';
const SETTINGS_STORE = 'settings';
const STAGING_STORE = 'vault_staging';

const PBKDF2_ITERATIONS = 310000;
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MAX_FILES = 100;

const LEGACY_VERIFICATION_TEXT =
  'ZIMCALCULATOR_SAFESPACE_VAULT_VERIFIED';

const CENTRAL_VERIFICATION_TEXT =
  'ZIMCALCULATOR_SAFESPACE_CENTRAL_KEY_VERIFIED';

const LEGACY_SETTINGS_ID = 'vault-settings';
const CENTRAL_SETTINGS_ID = 'vault-central-settings';

type EvidenceCategory =
  | 'Photo'
  | 'Document'
  | 'Audio'
  | 'Video'
  | 'Other';

type VaultStatus = 'loading' | 'migration' | 'unlocked' | 'error';

interface EncryptedRecord {
  id: string;
  iv: ArrayBuffer;
  encryptedData: ArrayBuffer;
  createdAt: number;
}

interface EvidenceMetadata {
  id: string;
  title: string;
  description: string;
  category: EvidenceCategory;
  filename: string;
  mimeType: string;
  size: number;
  dateAdded: string;
}

interface EvidenceRecord {
  id: string;
  metadata: EvidenceMetadata;
  file: Blob;
}

interface LegacyVaultSettings {
  id: string;
  salt: ArrayBuffer;
  verificationIv: ArrayBuffer;
  verificationData: ArrayBuffer;
}

interface CentralVaultSettings {
  id: string;
  verificationIv: ArrayBuffer;
  verificationData: ArrayBuffer;
}

interface NewEvidencePayload {
  metadata: EvidenceMetadata;
  fileDataBase64: string;
}

interface LegacyEvidencePayload {
  metadata: EvidenceMetadata;
  fileData: number[];
}

// ==========================================
// DATABASE FUNCTIONS
// ==========================================

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported by this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, { keyPath: 'id' });
      }

      // This store temporarily holds migrated encrypted records.
      // Original records remain untouched until migration is verified.
      if (!db.objectStoreNames.contains(STAGING_STORE)) {
        db.createObjectStore(STAGING_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;

      db.onversionchange = () => {
        db.close();
      };

      resolve(db);
    };

    request.onerror = () => {
      reject(
        request.error ||
          new Error('Could not open the vault database.')
      );
    };

    request.onblocked = () => {
      reject(
        new Error(
          'The vault database is being used by another tab. Close other SafeSpace tabs and try again.'
        )
      );
    };
  });
}

async function getDatabaseItem<T>(
  storeName: string,
  id: string
): Promise<T | undefined> {
  const db = await openDatabase();

  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).get(id);

      let result: T | undefined;

      request.onsuccess = () => {
        result = request.result as T | undefined;
      };

      request.onerror = () => {
        reject(request.error || new Error('Could not read the record.'));
      };

      transaction.oncomplete = () => resolve(result);

      transaction.onabort = () => {
        reject(
          transaction.error || new Error('Database read was cancelled.')
        );
      };

      transaction.onerror = () => {
        reject(
          transaction.error || new Error('Database read failed.')
        );
      };
    });
  } finally {
    db.close();
  }
}

async function getAllDatabaseItems<T>(
  storeName: string
): Promise<T[]> {
  const db = await openDatabase();

  try {
    return await new Promise<T[]>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).getAll();

      let result: T[] = [];

      request.onsuccess = () => {
        result = request.result as T[];
      };

      request.onerror = () => {
        reject(request.error || new Error('Could not read stored records.'));
      };

      transaction.oncomplete = () => resolve(result);

      transaction.onabort = () => {
        reject(
          transaction.error || new Error('Database read was cancelled.')
        );
      };

      transaction.onerror = () => {
        reject(
          transaction.error || new Error('Database read failed.')
        );
      };
    });
  } finally {
    db.close();
  }
}

async function saveDatabaseItem<T extends { id: string }>(
  storeName: string,
  item: T
): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');

      transaction.objectStore(storeName).put(item);

      transaction.oncomplete = () => resolve();

      transaction.onerror = () => {
        reject(
          transaction.error || new Error('Could not save the record.')
        );
      };

      transaction.onabort = () => {
        reject(
          transaction.error || new Error('Saving was cancelled.')
        );
      };
    });
  } finally {
    db.close();
  }
}

async function deleteDatabaseItem(
  storeName: string,
  id: string
): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');

      transaction.objectStore(storeName).delete(id);

      transaction.oncomplete = () => resolve();

      transaction.onerror = () => {
        reject(
          transaction.error || new Error('Could not delete the record.')
        );
      };

      transaction.onabort = () => {
        reject(
          transaction.error || new Error('Deletion was cancelled.')
        );
      };
    });
  } finally {
    db.close();
  }
}

async function clearDatabaseStore(storeName: string): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');

      transaction.objectStore(storeName).clear();

      transaction.oncomplete = () => resolve();

      transaction.onerror = () => {
        reject(
          transaction.error || new Error('Could not clear temporary records.')
        );
      };

      transaction.onabort = () => {
        reject(
          transaction.error || new Error('Clearing temporary records failed.')
        );
      };
    });
  } finally {
    db.close();
  }
}

/**
 * Atomically replaces the old records with verified migrated records.
 *
 * If this transaction fails, IndexedDB rolls it back. The original
 * records and legacy settings are therefore retained.
 */
async function commitMigration(
  migratedRecords: EncryptedRecord[],
  centralSettings: CentralVaultSettings
): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(
        [STORE_NAME, SETTINGS_STORE, STAGING_STORE],
        'readwrite'
      );

      const vaultStore = transaction.objectStore(STORE_NAME);
      const settingsStore = transaction.objectStore(SETTINGS_STORE);
      const stagingStore = transaction.objectStore(STAGING_STORE);

      for (const record of migratedRecords) {
        vaultStore.put(record);
      }

      settingsStore.put(centralSettings);

      // Delete the old passphrase settings only as part of the
      // same transaction that installs the migrated records.
      settingsStore.delete(LEGACY_SETTINGS_ID);

      stagingStore.clear();

      transaction.oncomplete = () => resolve();

      transaction.onerror = () => {
        reject(
          transaction.error || new Error('Migration could not be committed.')
        );
      };

      transaction.onabort = () => {
        reject(
          transaction.error || new Error('Migration was rolled back.')
        );
      };
    });
  } finally {
    db.close();
  }
}

// ==========================================
// ENCODING HELPERS
// ==========================================

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(
      offset,
      Math.min(offset + chunkSize, bytes.length)
    );

    for (let i = 0; i < chunk.length; i++) {
      binary += String.fromCharCode(chunk[i]);
    }
  }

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

// ==========================================
// ENCRYPTION FUNCTIONS
// ==========================================

function getCrypto(): Crypto {
  if (!window.crypto?.subtle) {
    throw new Error(
      'Secure encryption is unavailable. Use a supported browser in a secure context.'
    );
  }

  return window.crypto;
}

async function deriveLegacyEncryptionKey(
  passphrase: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const webCrypto = getCrypto();
  const encoder = new TextEncoder();

  const keyMaterial = await webCrypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return webCrypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptData(
  key: CryptoKey,
  data: ArrayBuffer
): Promise<{ iv: ArrayBuffer; encryptedData: ArrayBuffer }> {
  const webCrypto = getCrypto();
  const iv = webCrypto.getRandomValues(new Uint8Array(12));

  const encryptedData = await webCrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    data
  );

  return {
    iv: toArrayBuffer(iv),
    encryptedData,
  };
}

async function decryptData(
  key: CryptoKey,
  iv: ArrayBuffer,
  encryptedData: ArrayBuffer
): Promise<ArrayBuffer> {
  return getCrypto().subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(iv),
    },
    key,
    encryptedData
  );
}

async function createCentralSettings(
  key: CryptoKey
): Promise<CentralVaultSettings> {
  const verification = await encryptData(
    key,
    toArrayBuffer(new TextEncoder().encode(CENTRAL_VERIFICATION_TEXT))
  );

  return {
    id: CENTRAL_SETTINGS_ID,
    verificationIv: verification.iv,
    verificationData: verification.encryptedData,
  };
}

async function verifyCentralKey(
  key: CryptoKey,
  settings: CentralVaultSettings
): Promise<boolean> {
  try {
    const decrypted = await decryptData(
      key,
      settings.verificationIv,
      settings.verificationData
    );

    return (
      new TextDecoder().decode(decrypted) === CENTRAL_VERIFICATION_TEXT
    );
  } catch {
    return false;
  }
}

// ==========================================
// PAYLOAD FUNCTIONS
// ==========================================

function parseEvidencePayload(
  decryptedBuffer: ArrayBuffer
): {
  metadata: EvidenceMetadata;
  fileBytes: Uint8Array;
} {
  const json = new TextDecoder().decode(decryptedBuffer);
  const parsed = JSON.parse(json) as
    | NewEvidencePayload
    | LegacyEvidencePayload;

  if (!parsed || typeof parsed !== 'object' || !parsed.metadata) {
    throw new Error('Invalid evidence record.');
  }

  if ('fileDataBase64' in parsed) {
    return {
      metadata: parsed.metadata,
      fileBytes: decodeBase64(parsed.fileDataBase64),
    };
  }

  if ('fileData' in parsed && Array.isArray(parsed.fileData)) {
    return {
      metadata: parsed.metadata,
      fileBytes: new Uint8Array(parsed.fileData),
    };
  }

  throw new Error('The evidence file format is not recognised.');
}

function createBlobFromEvidence(
  metadata: EvidenceMetadata,
  bytes: Uint8Array
): Blob {
  return new Blob([toArrayBuffer(bytes)], {
    type: metadata.mimeType || 'application/octet-stream',
  });
}

// ==========================================
// MAIN COMPONENT
// ==========================================

interface EvidenceVaultProps {
  cryptoKey: CryptoKey;
}

export default function EvidenceVault({
  cryptoKey,
}: EvidenceVaultProps) {
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [migrationRequired, setMigrationRequired] = useState(false);

  const [evidence, setEvidence] = useState<EvidenceRecord[]>([]);
  const [unreadableCount, setUnreadableCount] = useState(0);

  const [legacyPassphrase, setLegacyPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [showUploadForm, setShowUploadForm] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] =
    useState<EvidenceCategory>('Document');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);

  // ------------------------------------------
  // LOAD EVIDENCE WITH THE CENTRAL KEY
  // ------------------------------------------

  const loadEvidence = useCallback(
    async (key: CryptoKey) => {
      const encryptedRecords =
        await getAllDatabaseItems<EncryptedRecord>(STORE_NAME);

      const decryptedRecords: EvidenceRecord[] = [];
      let failedRecords = 0;

      for (const record of encryptedRecords) {
        try {
          const decryptedBuffer = await decryptData(
            key,
            record.iv,
            record.encryptedData
          );

          const parsed = parseEvidencePayload(decryptedBuffer);

          const file = createBlobFromEvidence(
            parsed.metadata,
            parsed.fileBytes
          );

          decryptedRecords.push({
            id: record.id,
            metadata: parsed.metadata,
            file,
          });
        } catch {
          failedRecords++;
        }
      }

      decryptedRecords.sort(
        (a, b) =>
          new Date(b.metadata.dateAdded).getTime() -
          new Date(a.metadata.dateAdded).getTime()
      );

      if (mountedRef.current) {
        setEvidence(decryptedRecords);
        setUnreadableCount(failedRecords);
      }

      return failedRecords;
    },
    []
  );

  // ------------------------------------------
  // INITIALISE CENTRAL-KEY VAULT
  // ------------------------------------------

  useEffect(() => {
    mountedRef.current = true;

    async function initialise() {
      try {
        getCrypto();

        const centralSettings =
          await getDatabaseItem<CentralVaultSettings>(
            SETTINGS_STORE,
            CENTRAL_SETTINGS_ID
          );

        if (centralSettings) {
          const valid = await verifyCentralKey(
            cryptoKey,
            centralSettings
          );

          if (!valid) {
            throw new Error(
              'The central encryption key could not verify this vault. Your stored evidence has not been changed.'
            );
          }

          await loadEvidence(cryptoKey);

          if (mountedRef.current) {
            setMigrationRequired(false);
            setStatus('unlocked');
          }

          return;
        }

        const legacySettings =
          await getDatabaseItem<LegacyVaultSettings>(
            SETTINGS_STORE,
            LEGACY_SETTINGS_ID
          );

        if (legacySettings) {
          if (mountedRef.current) {
            setMigrationRequired(true);
            setStatus('migration');
          }

          return;
        }

        const existingRecords =
          await getAllDatabaseItems<EncryptedRecord>(STORE_NAME);

        if (existingRecords.length > 0) {
          throw new Error(
            'Encrypted evidence exists, but its original vault settings are missing. The application will not overwrite these records.'
          );
        }

        // First-time setup: create the vault using the central key.
        const newSettings = await createCentralSettings(cryptoKey);

        await saveDatabaseItem(SETTINGS_STORE, newSettings);

        if (mountedRef.current) {
          setMigrationRequired(false);
          setEvidence([]);
          setStatus('unlocked');
          setMessage(
            'Your encrypted Evidence Vault is ready. It uses your central SafeSpace PIN.'
          );
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not initialise the Evidence Vault.'
          );
          setStatus('error');
        }
      }
    }

    initialise();

    return () => {
      mountedRef.current = false;
    };
  }, [cryptoKey, loadEvidence]);

  // ------------------------------------------
  // MIGRATE OLD VAULT
  // ------------------------------------------

  async function migrateLegacyVault() {
    setError('');
    setMessage('');

    if (!legacyPassphrase) {
      setError('Enter your previous Evidence Vault passphrase.');
      return;
    }

    setLoading(true);

    try {
      const legacySettings =
        await getDatabaseItem<LegacyVaultSettings>(
          SETTINGS_STORE,
          LEGACY_SETTINGS_ID
        );

      if (!legacySettings) {
        throw new Error(
          'The previous vault settings could not be found. Your original records have not been changed.'
        );
      }

      const oldKey = await deriveLegacyEncryptionKey(
        legacyPassphrase,
        new Uint8Array(legacySettings.salt)
      );

      // Verify the old passphrase before touching any records.
      const oldVerification = await decryptData(
        oldKey,
        legacySettings.verificationIv,
        legacySettings.verificationData
      );

      if (
        new TextDecoder().decode(oldVerification) !==
        LEGACY_VERIFICATION_TEXT
      ) {
        throw new Error('The previous vault passphrase is incorrect.');
      }

      const oldRecords =
        await getAllDatabaseItems<EncryptedRecord>(STORE_NAME);

      if (oldRecords.length > MAX_FILES) {
        throw new Error(
          'The previous vault contains more records than this version supports. No records have been changed.'
        );
      }

      // Remove only incomplete temporary staging data from an earlier
      // interrupted attempt. The original vault records remain untouched.
      await clearDatabaseStore(STAGING_STORE);

      const migratedRecords: EncryptedRecord[] = [];

      for (const oldRecord of oldRecords) {
        const decryptedBuffer = await decryptData(
          oldKey,
          oldRecord.iv,
          oldRecord.encryptedData
        );

        const parsed = parseEvidencePayload(decryptedBuffer);

        const newPayload: NewEvidencePayload = {
          metadata: parsed.metadata,
          fileDataBase64: encodeBase64(parsed.fileBytes),
        };

        const encoded = new TextEncoder().encode(
          JSON.stringify(newPayload)
        );

        const encrypted = await encryptData(
          cryptoKey,
          toArrayBuffer(encoded)
        );

        const migratedRecord: EncryptedRecord = {
          id: oldRecord.id,
          iv: encrypted.iv,
          encryptedData: encrypted.encryptedData,
          createdAt: oldRecord.createdAt || Date.now(),
        };

        // Verify every newly encrypted record before staging it.
        const verificationBuffer = await decryptData(
          cryptoKey,
          migratedRecord.iv,
          migratedRecord.encryptedData
        );

        const verifiedPayload = parseEvidencePayload(
          verificationBuffer
        );

        if (
          verifiedPayload.metadata.id !== parsed.metadata.id ||
          verifiedPayload.fileBytes.length !== parsed.fileBytes.length
        ) {
          throw new Error(
            'A migrated evidence record could not be verified. The original vault has been preserved.'
          );
        }

        await saveDatabaseItem(STAGING_STORE, migratedRecord);
        migratedRecords.push(migratedRecord);
      }

      // Verify the central key using a new marker.
      const centralSettings = await createCentralSettings(cryptoKey);

      const markerValid = await verifyCentralKey(
        cryptoKey,
        centralSettings
      );

      if (!markerValid) {
        throw new Error(
          'The new vault verification failed. Your original vault has been preserved.'
        );
      }

      // Confirm every staged record is present before committing.
      const stagedRecords =
        await getAllDatabaseItems<EncryptedRecord>(STAGING_STORE);

      if (stagedRecords.length !== migratedRecords.length) {
        throw new Error(
          'Not all migrated records were staged successfully. Your original vault has been preserved.'
        );
      }

      // This final transaction installs the migrated records and central
      // settings, and removes the old settings as one atomic operation.
      await commitMigration(migratedRecords, centralSettings);

      await loadEvidence(cryptoKey);

      setLegacyPassphrase('');
      setMigrationRequired(false);
      setStatus('unlocked');
      setMessage(
        'Your existing evidence has been migrated to your central SafeSpace encryption key.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Migration failed. Your original encrypted evidence has been retained.'
      );

      // Do not delete old records or old settings on failure.
    } finally {
      setLoading(false);
    }
  }

  // ------------------------------------------
  // SELECT FILE
  // ------------------------------------------

  function handleFileSelection(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    setError('');
    setMessage('');

    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setError('File is too large. Maximum file size is 15 MB.');
      event.target.value = '';
      return;
    }

    setSelectedFile(file);

    if (!title.trim()) {
      setTitle(file.name);
    }

    if (file.type.startsWith('image/')) {
      setCategory('Photo');
    } else if (file.type.startsWith('audio/')) {
      setCategory('Audio');
    } else if (file.type.startsWith('video/')) {
      setCategory('Video');
    } else if (
      file.type === 'application/pdf' ||
      file.type.includes('document') ||
      file.type.includes('text')
    ) {
      setCategory('Document');
    } else {
      setCategory('Other');
    }
  }

  // ------------------------------------------
  // SAVE ENCRYPTED EVIDENCE
  // ------------------------------------------

  async function saveEvidence() {
    if (!cryptoKey) {
      setError('The central SafeSpace key is unavailable.');
      return;
    }

    if (!selectedFile) {
      setError('Please select a file.');
      return;
    }

    if (!title.trim()) {
      setError('Please enter a title for this evidence.');
      return;
    }

    if (title.trim().length > 100) {
      setError('The evidence title must not exceed 100 characters.');
      return;
    }

    if (description.length > 500) {
      setError('The description must not exceed 500 characters.');
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError('File exceeds the 15 MB limit.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      const existingRecords =
        await getAllDatabaseItems<EncryptedRecord>(STORE_NAME);

      if (existingRecords.length >= MAX_FILES) {
        throw new Error('Your vault has reached its 100-file limit.');
      }

      const fileBuffer = await selectedFile.arrayBuffer();
      const fileBytes = new Uint8Array(fileBuffer);

      const metadata: EvidenceMetadata = {
        id: window.crypto.randomUUID(),
        title: title.trim(),
        description: description.trim(),
        category,
        filename: selectedFile.name,
        mimeType: selectedFile.type || 'application/octet-stream',
        size: selectedFile.size,
        dateAdded: new Date().toISOString(),
      };

      const payload: NewEvidencePayload = {
        metadata,
        fileDataBase64: encodeBase64(fileBytes),
      };

      const encodedPayload = new TextEncoder().encode(
        JSON.stringify(payload)
      );

      const encrypted = await encryptData(
        cryptoKey,
        toArrayBuffer(encodedPayload)
      );

      const record: EncryptedRecord = {
        id: metadata.id,
        iv: encrypted.iv,
        encryptedData: encrypted.encryptedData,
        createdAt: Date.now(),
      };

      await saveDatabaseItem(STORE_NAME, record);

      setEvidence((previous) => [
        {
          id: metadata.id,
          metadata,
          file: selectedFile,
        },
        ...previous,
      ]);

      setSelectedFile(null);
      setTitle('');
      setDescription('');
      setCategory('Document');
      setShowUploadForm(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      setMessage('Evidence encrypted and saved successfully.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save evidence.'
      );
    } finally {
      setLoading(false);
    }
  }

  // ------------------------------------------
  // DOWNLOAD / DECRYPT FILE
  // ------------------------------------------

  function downloadEvidence(record: EvidenceRecord) {
    try {
      const url = URL.createObjectURL(record.file);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = record.metadata.filename;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);

      setMessage(
        'Decrypted download requested. Keep the downloaded copy safe.'
      );
    } catch {
      setError('Could not download this evidence.');
    }
  }

  // ------------------------------------------
  // DELETE EVIDENCE
  // ------------------------------------------

  async function deleteEvidence(id: string) {
    const confirmed = window.confirm(
      'Are you sure you want to permanently delete this evidence from this vault?'
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    try {
      await deleteDatabaseItem(STORE_NAME, id);

      setEvidence((previous) =>
        previous.filter((item) => item.id !== id)
      );

      setMessage('Evidence deleted from your vault.');
    } catch {
      setError('Could not delete this evidence.');
    }
  }

  // ------------------------------------------
  // FILTER EVIDENCE
  // ------------------------------------------

  const filteredEvidence = evidence.filter((item) => {
    const term = searchTerm.toLowerCase();

    const matchesSearch =
      item.metadata.title.toLowerCase().includes(term) ||
      item.metadata.description.toLowerCase().includes(term) ||
      item.metadata.filename.toLowerCase().includes(term);

    const matchesCategory =
      categoryFilter === 'All' ||
      item.metadata.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  // ==========================================
  // LOADING SCREEN
  // ==========================================

  if (status === 'loading') {
    return (
      <div className="flex min-h-[400px] items-center justify-center bg-slate-950 text-white">
        <div className="text-center">
          <Lock className="mx-auto mb-4 h-10 w-10 text-emerald-400" />
          <p>Preparing your private vault...</p>
        </div>
      </div>
    );
  }

  // ==========================================
  // ERROR SCREEN
  // ==========================================

  if (status === 'error') {
    return (
      <div className="flex min-h-[400px] items-center justify-center bg-slate-950 px-4 py-10 text-white">
        <div className="w-full max-w-lg rounded-2xl border border-red-900 bg-slate-900 p-8">
          <AlertCircle className="mx-auto mb-4 h-10 w-10 text-red-400" />

          <h2 className="text-center text-xl font-bold">
            Vault could not be opened
          </h2>

          <p className="mt-4 text-center text-sm leading-6 text-red-200">
            {error}
          </p>

          <p className="mt-5 text-center text-xs text-slate-500">
            Your stored evidence has not been intentionally deleted or reset.
            Do not clear your browser storage.
          </p>
        </div>
      </div>
    );
  }

  // ==========================================
  // LEGACY MIGRATION SCREEN
  // ==========================================

  if (status === 'migration' || migrationRequired) {
    return (
      <div className="flex min-h-[500px] items-center justify-center bg-slate-950 px-4 py-10 text-white">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/10">
              <RefreshCw className="h-9 w-9 text-amber-400" />
            </div>

            <h1 className="text-2xl font-bold">
              Secure Vault Migration
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              An existing Evidence Vault was found. Your previous evidence
              uses a separate passphrase. Enter that passphrase once to
              migrate your records to your central SafeSpace PIN.
            </p>
          </div>

          <div className="mb-6 flex gap-3 rounded-lg border border-amber-900 bg-amber-950/30 p-3">
            <ShieldCheck className="h-6 w-6 shrink-0 text-amber-400" />

            <p className="text-xs leading-5 text-amber-200">
              Your original encrypted records are retained until the
              migrated records have been verified and committed.
            </p>
          </div>

          {error && (
            <div className="mb-4 flex gap-2 rounded-lg bg-red-950/40 p-3 text-sm text-red-300">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              migrateLegacyVault();
            }}
          >
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Previous vault passphrase
            </label>

            <div className="relative">
              <input
                type={showPassphrase ? 'text' : 'password'}
                value={legacyPassphrase}
                onChange={(event) =>
                  setLegacyPassphrase(event.target.value)
                }
                autoComplete="off"
                placeholder="Enter your old vault passphrase"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 pr-12 text-white outline-none focus:border-emerald-500"
                required
              />

              <button
                type="button"
                onClick={() => setShowPassphrase((value) => !value)}
                className="absolute right-3 top-3 text-slate-400"
                aria-label={
                  showPassphrase ? 'Hide passphrase' : 'Show passphrase'
                }
              >
                {showPassphrase ? (
                  <EyeOff size={20} />
                ) : (
                  <Eye size={20} />
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-3 font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {loading ? (
                'Migrating and verifying evidence...'
              ) : (
                <>
                  <ShieldCheck size={18} />
                  Migrate to Central PIN
                </>
              )}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-800 pt-5 text-center text-xs leading-5 text-slate-500">
            This is a one-time migration. Your old passphrase is not saved
            by this application.
          </p>
        </div>
      </div>
    );
  }

  // ==========================================
  // UNLOCKED VAULT
  // ==========================================

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        {/* HEADER */}

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-emerald-500/10 p-3">
              <FolderLock className="h-8 w-8 text-emerald-400" />
            </div>

            <div>
              <h1 className="text-2xl font-bold">
                Evidence Vault
              </h1>

              <p className="text-sm text-slate-400">
                Your private encrypted storage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-emerald-900 bg-emerald-950/30 px-3 py-2 text-sm text-emerald-300">
            <ShieldCheck size={17} />
            Protected by SafeSpace PIN
          </div>
        </div>

        {/* PRIVACY NOTICE */}

        <div className="mb-6 flex gap-3 rounded-xl border border-emerald-900 bg-emerald-950/30 p-4">
          <ShieldCheck className="h-6 w-6 shrink-0 text-emerald-400" />

          <div>
            <h3 className="font-semibold text-emerald-300">
              Encrypted storage is active
            </h3>

            <p className="mt-1 text-sm text-emerald-200/70">
              Your files are encrypted before being saved. Downloading a
              file creates a decrypted copy outside this vault. The central
              SafeSpace lock protects access to this module.
            </p>
          </div>
        </div>

        {/* MESSAGES */}

        {message && (
          <div className="mb-5 flex items-center gap-2 rounded-lg border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-300">
            <CheckCircle size={18} />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-800 bg-red-950/30 p-3 text-sm text-red-300">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {unreadableCount > 0 && (
          <div className="mb-5 flex items-start gap-2 rounded-lg border border-amber-800 bg-amber-950/30 p-3 text-sm text-amber-200">
            <AlertCircle size={18} className="shrink-0" />
            <span>
              {unreadableCount} encrypted record(s) could not be opened.
              They have not been deleted. Avoid clearing browser storage.
            </span>
          </div>
        )}

        {/* STATISTICS */}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              Stored evidence
            </p>

            <p className="mt-2 text-3xl font-bold">
              {evidence.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              Storage limit
            </p>

            <p className="mt-2 text-3xl font-bold">
              {MAX_FILES}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">
              Security status
            </p>

            <p className="mt-2 flex items-center gap-2 text-lg font-semibold text-emerald-400">
              <ShieldCheck size={20} />
              Encrypted
            </p>
          </div>
        </div>

        {/* ACTIONS */}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">
            My Evidence
          </h2>

          <button
            onClick={() => {
              setShowUploadForm(true);
              setError('');
              setMessage('');
            }}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 font-semibold transition hover:bg-emerald-500"
          >
            <Plus size={19} />
            Add Evidence
          </button>
        </div>

        {/* UPLOAD FORM */}

        {showUploadForm && (
          <div className="mb-8 rounded-xl border border-slate-700 bg-slate-900 p-6">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                Add New Evidence
              </h3>

              <button
                onClick={() => setShowUploadForm(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Close upload form"
              >
                <X size={21} />
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-2 block text-sm text-slate-300">
                  Select file
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf,text/plain,audio/*,video/*,.doc,.docx,.xls,.xlsx"
                  onChange={handleFileSelection}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-sm text-slate-300 file:mr-4 file:rounded-md file:border-0 file:bg-emerald-600 file:px-4 file:py-2 file:text-white"
                />

                <p className="mt-2 text-xs text-slate-500">
                  Maximum file size: 15 MB.
                </p>

                {selectedFile && (
                  <p className="mt-2 text-sm text-emerald-400">
                    Selected: {selectedFile.name}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Evidence title
                </label>

                <input
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={100}
                  placeholder="Enter a title"
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Category
                </label>

                <select
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value as EvidenceCategory)
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white outline-none focus:border-emerald-500"
                >
                  <option value="Photo">Photo</option>
                  <option value="Document">Document</option>
                  <option value="Audio">Audio</option>
                  <option value="Video">Video</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="mb-2 block text-sm text-slate-300">
                  Description (optional)
                </label>

                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Add a private description..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={saveEvidence}
                disabled={loading || !selectedFile}
                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 font-semibold hover:bg-emerald-500 disabled:opacity-50"
              >
                <Lock size={17} />
                {loading ? 'Encrypting...' : 'Encrypt and Save'}
              </button>

              <button
                onClick={() => {
                  setShowUploadForm(false);
                  setSelectedFile(null);
                  setTitle('');
                  setDescription('');
                  setCategory('Document');

                  if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                  }
                }}
                className="rounded-lg border border-slate-700 px-5 py-3 text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* SEARCH AND FILTER */}

        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3.5 h-5 w-5 text-slate-500" />

            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search your evidence..."
              className="w-full rounded-lg border border-slate-800 bg-slate-900 py-3 pl-11 pr-4 text-white outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-white outline-none focus:border-emerald-500"
          >
            <option value="All">All categories</option>
            <option value="Photo">Photos</option>
            <option value="Document">Documents</option>
            <option value="Audio">Audio</option>
            <option value="Video">Videos</option>
            <option value="Other">Other</option>
          </select>
        </div>

        {/* EVIDENCE LIST */}

        {filteredEvidence.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 px-6 py-16 text-center">
            <FolderLock className="mx-auto mb-4 h-12 w-12 text-slate-600" />

            <h3 className="text-lg font-semibold text-slate-300">
              {evidence.length === 0
                ? 'Your vault is empty'
                : 'No matching evidence found'}
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              {evidence.length === 0
                ? 'Add your first file to begin building your private evidence collection.'
                : 'Try a different search term or category.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEvidence.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5 transition hover:border-emerald-800"
              >
                <div className="mb-4 flex items-start justify-between">
                  <div className="rounded-lg bg-slate-800 p-3">
                    {item.metadata.category === 'Photo' ? (
                      <ImageIcon className="h-6 w-6 text-emerald-400" />
                    ) : (
                      <FileText className="h-6 w-6 text-emerald-400" />
                    )}
                  </div>

                  <span className="rounded-full bg-emerald-950 px-3 py-1 text-xs text-emerald-400">
                    Encrypted
                  </span>
                </div>

                <h3 className="truncate font-semibold">
                  {item.metadata.title}
                </h3>

                <p className="mt-2 min-h-10 text-sm text-slate-400">
                  {item.metadata.description || 'No description provided.'}
                </p>

                <div className="mt-4 space-y-2 border-t border-slate-800 pt-4 text-xs text-slate-500">
                  <p>Category: {item.metadata.category}</p>
                  <p>File: {item.metadata.filename}</p>
                  <p>
                    Size:{' '}
                    {(item.metadata.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                  <p>
                    Added:{' '}
                    {new Date(item.metadata.dateAdded).toLocaleDateString()}
                  </p>
                </div>

                <div className="mt-5 flex gap-2">
                  <button
                    onClick={() => downloadEvidence(item)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-sm font-medium hover:bg-emerald-500"
                  >
                    <Download size={16} />
                    Download
                  </button>

                  <button
                    onClick={() => deleteEvidence(item.id)}
                    className="rounded-lg border border-red-900 px-3 text-red-400 hover:bg-red-950"
                    aria-label={`Delete ${item.metadata.title}`}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* FOOTER */}

        <div className="mt-10 border-t border-slate-800 pt-6 text-center">
          <p className="text-xs leading-6 text-slate-500">
            Your evidence belongs to you. You decide what to store,
            download or delete. This vault does not automatically send
            your evidence to anyone.
          </p>

          <p className="mt-2 text-xs text-slate-600">
            zimCalculator – SafeSpace | Privacy-first. AI-powered.
            Survivor-centred.
          </p>
        </div>
      </div>
    </div>
  );
}