
/**
 * zimCalculator - SafeSpace
 *
 * IndexedDB database utility.
 * Stores encrypted evidence, diary entries and safety plans.
 *
 * Database: zimCalc_sys_cache_v1
 * Object store: vault_records
 */

const DB_NAME = 'zimCalc_sys_cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'vault_records';

// ============================================================
// TYPES
// ============================================================

export type RecordCategory =
  | 'Evidence'
  | 'Diary'
  | 'SafetyPlan';

export interface EncryptedRecord {
  id: string;
  category: RecordCategory;
  createdAt: string;
  cipherText: string;
  iv: string;
  sha256Hash: string;
}

// ============================================================
// VALIDATION
// ============================================================

function validateRecord(record: EncryptedRecord): void {
  if (!record || typeof record !== 'object') {
    throw new Error('Invalid encrypted record.');
  }

  if (
    typeof record.id !== 'string' ||
    record.id.trim() === ''
  ) {
    throw new Error('A valid record ID is required.');
  }

  const validCategories: RecordCategory[] = [
    'Evidence',
    'Diary',
    'SafetyPlan',
  ];

  if (!validCategories.includes(record.category)) {
    throw new Error('Invalid record category.');
  }

  if (
    typeof record.createdAt !== 'string' ||
    Number.isNaN(Date.parse(record.createdAt))
  ) {
    throw new Error('Invalid record creation date.');
  }

  if (
    typeof record.cipherText !== 'string' ||
    record.cipherText.length === 0
  ) {
    throw new Error('Encrypted content is required.');
  }

  if (
    typeof record.iv !== 'string' ||
    record.iv.length === 0
  ) {
    throw new Error('Encryption IV is required.');
  }

  if (
    typeof record.sha256Hash !== 'string' ||
    !/^[a-fA-F0-9]{64}$/.test(record.sha256Hash)
  ) {
    throw new Error('Invalid SHA-256 hash.');
  }
}

// ============================================================
// CHECK INDEXEDDB SUPPORT
// ============================================================

function checkIndexedDB(): void {
  if (typeof indexedDB === 'undefined') {
    throw new Error(
      'IndexedDB is not supported in this browser.'
    );
  }
}

// ============================================================
// OPEN DATABASE
// ============================================================

function openDatabase(): Promise<IDBDatabase> {
  checkIndexedDB();

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(
      DB_NAME,
      DB_VERSION
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
        });
      }
    };

    request.onsuccess = () => {
      const db = request.result;

      // Close the connection if another tab upgrades the database.
      db.onversionchange = () => {
        db.close();
      };

      resolve(db);
    };

    request.onerror = () => {
      reject(
        request.error ??
          new Error('Unable to open the SafeSpace database.')
      );
    };

    request.onblocked = () => {
      console.warn(
        'SafeSpace database upgrade is blocked by another open connection.'
      );
    };
  });
}

// ============================================================
// DATABASE TRANSACTION HELPER
// ============================================================

function runTransaction<T>(
  mode: IDBTransactionMode,
  operation: (
    store: IDBObjectStore,
    setResult: (value: T) => void
  ) => void
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let settled = false;
        let result!: T;

        const closeDatabase = () => {
          try {
            db.close();
          } catch {
            // Ignore connection-close errors.
          }
        };

        const rejectOnce = (error: unknown) => {
          if (settled) return;

          settled = true;
          closeDatabase();

          reject(
            error instanceof Error
              ? error
              : new Error('Database operation failed.')
          );
        };

        let transaction: IDBTransaction;

        try {
          transaction = db.transaction(
            STORE_NAME,
            mode
          );
        } catch (error) {
          closeDatabase();
          reject(error);
          return;
        }

        const setResult = (value: T) => {
          result = value;
        };

        transaction.oncomplete = () => {
          if (settled) return;

          settled = true;
          closeDatabase();
          resolve(result);
        };

        transaction.onerror = () => {
          rejectOnce(
            transaction.error ??
              new Error('Database transaction failed.')
          );
        };

        transaction.onabort = () => {
          rejectOnce(
            transaction.error ??
              new Error('Database transaction was aborted.')
          );
        };

        try {
          const store = transaction.objectStore(
            STORE_NAME
          );

          operation(store, setResult);
        } catch (error) {
          try {
            transaction.abort();
          } catch {
            // Transaction may already have ended.
          }

          rejectOnce(error);
        }
      })
  );
}

// ============================================================
// SAVE ENCRYPTED RECORD
// ============================================================

export async function saveEncryptedRecord(
  record: EncryptedRecord
): Promise<void> {
  validateRecord(record);

  await runTransaction<void>(
    'readwrite',
    (store, setResult) => {
      store.put(record);
      setResult(undefined);
    }
  );
}

// ============================================================
// GET ONE ENCRYPTED RECORD
// ============================================================

export async function getEncryptedRecord(
  id: string
): Promise<EncryptedRecord | undefined> {
  if (
    typeof id !== 'string' ||
    id.trim() === ''
  ) {
    throw new Error('A valid record ID is required.');
  }

  return runTransaction<EncryptedRecord | undefined>(
    'readonly',
    (store, setResult) => {
      const request = store.get(id);

      request.onsuccess = () => {
        setResult(
          request.result as
            | EncryptedRecord
            | undefined
        );
      };

      request.onerror = () => {
        // The transaction will report the request error.
      };
    }
  );
}

// ============================================================
// GET ALL ENCRYPTED RECORDS
// ============================================================

export async function getAllEncryptedRecords(): Promise<
  EncryptedRecord[]
> {
  const records = await runTransaction<EncryptedRecord[]>(
    'readonly',
    (store, setResult) => {
      const request = store.getAll();

      request.onsuccess = () => {
        setResult(
          request.result as EncryptedRecord[]
        );
      };

      request.onerror = () => {
        // The transaction will report the request error.
      };
    }
  );

  return records.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() -
      new Date(a.createdAt).getTime()
  );
}

// ============================================================
// GET RECORDS BY CATEGORY
// ============================================================

export async function getRecordsByCategory(
  category: RecordCategory
): Promise<EncryptedRecord[]> {
  const validCategories: RecordCategory[] = [
    'Evidence',
    'Diary',
    'SafetyPlan',
  ];

  if (!validCategories.includes(category)) {
    throw new Error('Invalid record category.');
  }

  const records = await getAllEncryptedRecords();

  return records.filter(
    (record) => record.category === category
  );
}

// ============================================================
// DELETE ONE ENCRYPTED RECORD
// ============================================================

export async function deleteEncryptedRecord(
  id: string
): Promise<void> {
  if (
    typeof id !== 'string' ||
    id.trim() === ''
  ) {
    throw new Error('A valid record ID is required.');
  }

  await runTransaction<void>(
    'readwrite',
    (store, setResult) => {
      store.delete(id);
      setResult(undefined);
    }
  );
}

// ============================================================
// COUNT ENCRYPTED RECORDS
// ============================================================

export async function countEncryptedRecords(): Promise<number> {
  return runTransaction<number>(
    'readonly',
    (store, setResult) => {
      const request = store.count();

      request.onsuccess = () => {
        setResult(request.result);
      };
    }
  );
}

// ============================================================
// CLEAR ALL ENCRYPTED RECORDS
// ============================================================

export async function clearEncryptedRecords(): Promise<void> {
  await runTransaction<void>(
    'readwrite',
    (store, setResult) => {
      store.clear();
      setResult(undefined);
    }
  );
}
