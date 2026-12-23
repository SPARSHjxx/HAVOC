/**
 * HAVOC Offline Sync Queue
 *
 * Keeps a durable localStorage queue of writes made while offline or when a
 * network request fails, and replays them automatically once connectivity
 * returns. Uses `updatedAt` timestamps (latest write wins) so bills and
 * station updates made on the counter device are never silently lost.
 */

import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

const QUEUE_KEY = 'havoc_offline_sync_queue_v1';

export type OfflineOpKind = 'set' | 'delete';

export interface OfflineSyncOp {
  id: string;
  collectionPath: string; // e.g. 'cafes/cafe_1/bills' or 'cafes'
  docId: string;
  kind: OfflineOpKind;
  data?: Record<string, unknown>;
  updatedAt: number;
  attempts: number;
}

export type SyncStatus = 'idle' | 'offline' | 'syncing' | 'synced';

type QueueListener = (count: number) => void;
const listeners = new Set<QueueListener>();

function cleanUndefined(input: unknown): unknown {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.filter((v) => v !== undefined).map(cleanUndefined);
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) out[k] = cleanUndefined(v);
    }
    return out;
  }
  return input;
}

export function loadOfflineQueue(): OfflineSyncOp[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(ops: OfflineSyncOp[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(ops));
  } catch (err) {
    console.warn('Could not persist offline sync queue:', err);
  }
  listeners.forEach((fn) => fn(ops.length));
}

export function subscribeOfflineQueueCount(listener: QueueListener): () => void {
  listeners.add(listener);
  listener(loadOfflineQueue().length);
  return () => listeners.delete(listener);
}

export function getOfflineQueueCount(): number {
  return loadOfflineQueue().length;
}

export function enqueueOfflineOp(
  collectionPath: string,
  docId: string,
  kind: OfflineOpKind,
  data?: Record<string, unknown>,
  updatedAt: number = Date.now()
): void {
  const ops = loadOfflineQueue();
  const key = `${collectionPath}/${docId}`;
  const cleanedData = data ? (cleanUndefined({ ...data, updatedAt }) as Record<string, unknown>) : undefined;

  // Deduplicate by document path, keeping whichever mutation has the newer updatedAt timestamp.
  const idx = ops.findIndex((o) => `${o.collectionPath}/${o.docId}` === key);
  const nextOp: OfflineSyncOp = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    collectionPath,
    docId,
    kind,
    data: cleanedData,
    updatedAt,
    attempts: 0,
  };

  if (idx >= 0) {
    if (ops[idx].updatedAt <= updatedAt) {
      ops[idx] = nextOp;
    }
  } else {
    ops.push(nextOp);
  }
  saveOfflineQueue(ops);
}

/**
 * Latest-timestamp-wins helper for merging local and remote entity lists.
 * Ensures an offline bill or updated station record is never overwritten by an older cloud copy.
 */
export function mergeByUpdatedAt<T extends { id: string; updatedAt?: number; createdAt?: number }>(
  remoteItems: T[],
  localItems: T[]
): T[] {
  const map = new Map<string, T>();
  for (const r of remoteItems) {
    map.set(r.id, r);
  }
  for (const l of localItems) {
    const existing = map.get(l.id);
    if (!existing) {
      map.set(l.id, l);
      continue;
    }
    const localTs = l.updatedAt ?? l.createdAt ?? 0;
    const remoteTs = existing.updatedAt ?? existing.createdAt ?? 0;
    if (localTs >= remoteTs) {
      map.set(l.id, l);
    }
  }
  return Array.from(map.values());
}

let flushInFlight = false;

export async function flushOfflineQueue(): Promise<{ flushed: number; remaining: number }> {
  if (flushInFlight) {
    return { flushed: 0, remaining: loadOfflineQueue().length };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0, remaining: loadOfflineQueue().length };
  }

  const queue = loadOfflineQueue();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  flushInFlight = true;
  let flushed = 0;
  const remaining: OfflineSyncOp[] = [];

  try {
    for (const op of queue) {
      try {
        const ref = doc(db, op.collectionPath, op.docId);
        if (op.kind === 'delete') {
          await deleteDoc(ref);
        } else if (op.data) {
          // Last-write-wins check against remote updatedAt when available.
          let shouldWrite = true;
          try {
            const snap = await getDoc(ref);
            if (snap.exists()) {
              const remoteUpdatedAt = Number(snap.data()?.updatedAt || 0);
              if (remoteUpdatedAt > op.updatedAt) {
                shouldWrite = false;
              }
            }
          } catch {
            // If check fails due to read rules or transient error, still push the queued write.
            shouldWrite = true;
          }
          if (shouldWrite) {
            await setDoc(ref, op.data, { merge: true });
          }
        }
        flushed += 1;
      } catch (err) {
        console.warn(`Offline sync retry queued for ${op.collectionPath}/${op.docId}:`, err);
        remaining.push({ ...op, attempts: op.attempts + 1 });
      }
    }
    saveOfflineQueue(remaining);
  } finally {
    flushInFlight = false;
  }

  return { flushed, remaining: remaining.length };
}
