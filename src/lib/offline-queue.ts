export interface OfflineTransactionPayload {
  txType: 'sale' | 'credit_sale' | 'payment_in' | 'expense' | 'purchase' | 'payment_out' | 'refund';
  customerId?: string | null;
  customerName?: string | null;
  supplierId?: string | null;
  supplierName?: string | null;
  totalMajor: number;
  paidMajor: number;
  paymentMethod: string;
  notes: string;
  txDate: string;
  expenseCategory?: string;
}

export interface OfflineQueueItem {
  operationId: string;
  businessId: string;
  payload: OfflineTransactionPayload;
  status: 'pending' | 'syncing' | 'conflict' | 'failed';
  attempts: number;
  errorMessage?: string;
  createdAt: string;
}

const DB_NAME = 'bolkhata_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_transactions';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'operationId' });
        store.createIndex('businessId', 'businessId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineOperation(
  businessId: string,
  payload: OfflineTransactionPayload,
): Promise<OfflineQueueItem> {
  const db = await openDb();
  const item: OfflineQueueItem = {
    operationId: `offline-${crypto.randomUUID()}`,
    businessId,
    payload,
    status: 'pending',
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve(item);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineOperations(businessId: string): Promise<OfflineQueueItem[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index('businessId');
      const req = index.getAll(businessId);
      req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeOfflineOperation(operationId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(operationId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateOfflineOperation(item: OfflineQueueItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
