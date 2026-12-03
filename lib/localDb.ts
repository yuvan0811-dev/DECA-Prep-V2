'use client';

import { IDBPDatabase, openDB } from 'idb';
import { DecaAttempt, DecaExam } from '@/types/deca';

const DB_NAME = 'deca_prep_local_v1';
const DB_VERSION = 1;
const EXAMS_STORE = 'exams';
const ATTEMPTS_STORE = 'attempts';

interface DecaLocalSchema {
  exams: {
    key: string;
    value: DecaExam;
  };
  attempts: {
    key: string;
    value: DecaAttempt;
  };
}

let dbPromise: Promise<IDBPDatabase<DecaLocalSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<DecaLocalSchema>> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('IndexedDB is only available in the browser.'));
  }
  if (!dbPromise) {
    dbPromise = openDB<DecaLocalSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(EXAMS_STORE)) {
          db.createObjectStore(EXAMS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(ATTEMPTS_STORE)) {
          db.createObjectStore(ATTEMPTS_STORE, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllLocalExams(): Promise<DecaExam[]> {
  if (typeof window === 'undefined') return [];
  const db = await getDb();
  const list = await db.getAll(EXAMS_STORE);
  return list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export async function saveLocalExam(exam: DecaExam): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await getDb();
  await db.put(EXAMS_STORE, exam);
}

export async function deleteLocalExam(examId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await getDb();
  await db.delete(EXAMS_STORE, examId);
}

export async function getAllLocalAttempts(): Promise<DecaAttempt[]> {
  if (typeof window === 'undefined') return [];
  const db = await getDb();
  const list = await db.getAll(ATTEMPTS_STORE);
  return list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export async function saveLocalAttempt(attempt: DecaAttempt): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await getDb();
  await db.put(ATTEMPTS_STORE, attempt);
}

export async function deleteLocalAttempt(attemptId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await getDb();
  await db.delete(ATTEMPTS_STORE, attemptId);
}

export async function clearAllLocalData(): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await getDb();
  const tx = db.transaction([EXAMS_STORE, ATTEMPTS_STORE], 'readwrite');
  await Promise.all([
    tx.objectStore(EXAMS_STORE).clear(),
    tx.objectStore(ATTEMPTS_STORE).clear(),
    tx.done,
  ]);
}

export function estimateCacheBytes(exams: DecaExam[], attempts: DecaAttempt[]): number {
  if (typeof Blob === 'undefined') return 0;
  try {
    const examBytes = new Blob([JSON.stringify(exams)]).size;
    const attemptBytes = new Blob([JSON.stringify(attempts)]).size;
    return examBytes + attemptBytes;
  } catch {
    return 0;
  }
}

export function formatMegabytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.01) return '<0.01 MB';
  return `${mb.toFixed(2)} MB`;
}
