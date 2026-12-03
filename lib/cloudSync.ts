'use client';

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ChoiceLetter, DecaAttempt, DecaExam } from '@/types/deca';
import { OperationType, db, handleFirestoreError } from '@/lib/firebase';

const VALID_CHOICES = new Set<string>(['A', 'B', 'C', 'D']);

function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `item_${Date.now().toString(36)}`;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeAnswers(
  raw: Record<string, ChoiceLetter> | undefined
): Record<string, ChoiceLetter> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, ChoiceLetter> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 250) break;
    if (typeof v === 'string' && VALID_CHOICES.has(v)) {
      result[String(k).slice(0, 16)] = v as ChoiceLetter;
      count += 1;
    }
  }
  return result;
}

function sanitizeNumberList(raw: number[] | undefined, maxLen = 250): number[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n))
    .slice(0, maxLen);
}

function sanitizeExamPayload(exam: DecaExam, userId: string) {
  const now = Date.now();
  const createdAtMs =
    Number.isFinite(Number(exam.createdAtMs)) && Number(exam.createdAtMs) > 0
      ? Number(exam.createdAtMs)
      : now;
  const rawUpdatedAtMs =
    Number.isFinite(Number(exam.updatedAtMs)) && Number(exam.updatedAtMs) > 0
      ? Number(exam.updatedAtMs)
      : now;
  const updatedAtMs = Math.max(createdAtMs, rawUpdatedAtMs);

  const rawHash = String(exam.sha256 || '').trim();
  const sha256 = (rawHash.length >= 8 ? rawHash : `${rawHash}localhash`).slice(0, 128);

  const report = exam.parseReport || {
    pageCount: 0,
    detectedSignals: [],
    questionCount: 0,
    matchedKeyCount: 0,
    piDetectedCount: 0,
    flaggedCount: 0,
    keySectionDetected: false,
    warnings: [],
  };

  return {
    id: sanitizeId(exam.id),
    userId,
    title: (String(exam.title || '').trim() || 'Untitled Exam').slice(0, 200),
    filename: (String(exam.filename || '').trim() || 'exam.pdf').slice(0, 255),
    sha256,
    cluster: String(exam.cluster || 'DECA Exam').slice(0, 120),
    testCode: String(exam.testCode || '').slice(0, 64),
    needsReview: Boolean(exam.needsReview),
    parseReport: {
      pageCount: Math.max(0, Number(report.pageCount) || 0),
      detectedSignals: (report.detectedSignals || [])
        .slice(0, 20)
        .map((s) => String(s).slice(0, 200)),
      questionCount: Math.max(0, Number(report.questionCount) || 0),
      matchedKeyCount: Math.max(0, Number(report.matchedKeyCount) || 0),
      piDetectedCount: Math.max(0, Number(report.piDetectedCount) || 0),
      flaggedCount: Math.max(0, Number(report.flaggedCount) || 0),
      keySectionDetected: Boolean(report.keySectionDetected),
      warnings: (report.warnings || []).slice(0, 20).map((w) => String(w).slice(0, 300)),
    },
    questions: (exam.questions || []).slice(0, 250).map((q) => ({
      number: Number(q.number) || 0,
      prompt: String(q.prompt || '').slice(0, 2000),
      choices: {
        A: String(q.choices?.A || '').slice(0, 800),
        B: String(q.choices?.B || '').slice(0, 800),
        C: String(q.choices?.C || '').slice(0, 800),
        D: String(q.choices?.D || '').slice(0, 800),
      },
      correctAnswer:
        q.correctAnswer && VALID_CHOICES.has(q.correctAnswer) ? q.correctAnswer : null,
      rationale: String(q.rationale || '').slice(0, 2500),
      performanceIndicator: String(q.performanceIndicator || '').slice(0, 24),
      instructionalArea: String(q.instructionalArea || '').slice(0, 80),
      sourceText: String(q.sourceText || '').slice(0, 500),
      flags: Array.isArray(q.flags) ? q.flags.slice(0, 6) : [],
    })),
    createdAtMs,
    updatedAtMs,
  };
}

function sanitizeAttemptPayload(attempt: DecaAttempt, userId: string) {
  const now = Date.now();
  const startedAtMs =
    Number.isFinite(Number(attempt.startedAtMs)) && Number(attempt.startedAtMs) > 0
      ? Number(attempt.startedAtMs)
      : now;
  const rawUpdatedAtMs =
    Number.isFinite(Number(attempt.updatedAtMs)) && Number(attempt.updatedAtMs) > 0
      ? Number(attempt.updatedAtMs)
      : now;
  const updatedAtMs = Math.max(startedAtMs, rawUpdatedAtMs);

  const isCompleted = attempt.status === 'completed' && attempt.score !== null;
  const completedAtMs = isCompleted
    ? Math.max(
        startedAtMs,
        Number.isFinite(Number(attempt.completedAtMs)) && Number(attempt.completedAtMs) > 0
          ? Number(attempt.completedAtMs)
          : updatedAtMs
      )
    : null;

  const score =
    isCompleted && attempt.score
      ? {
          correct: Math.max(0, Number(attempt.score.correct) || 0),
          incorrect: Math.max(0, Number(attempt.score.incorrect) || 0),
          unanswered: Math.max(0, Number(attempt.score.unanswered) || 0),
          ungradable: Math.max(0, Number(attempt.score.ungradable) || 0),
          gradableTotal: Math.max(0, Number(attempt.score.gradableTotal) || 0),
          percentage: clampNumber(attempt.score.percentage, 0, 100, 0),
        }
      : null;

  return {
    id: sanitizeId(attempt.id),
    userId,
    examId: sanitizeId(attempt.examId),
    examTitle: (String(attempt.examTitle || '').trim() || 'DECA Exam').slice(0, 200),
    mode: attempt.mode === 'exam' ? 'exam' : 'practice',
    checkTiming: attempt.checkTiming === 'end' ? 'end' : 'immediate',
    status: isCompleted ? 'completed' : 'in_progress',
    questionNumbers: sanitizeNumberList(attempt.questionNumbers, 250),
    answers: sanitizeAnswers(attempt.answers),
    checkedNumbers: sanitizeNumberList(attempt.checkedNumbers, 250),
    flaggedNumbers: sanitizeNumberList(attempt.flaggedNumbers, 250),
    currentIndex: Math.floor(clampNumber(attempt.currentIndex, 0, 250, 0)),
    elapsedSeconds: Math.floor(clampNumber(attempt.elapsedSeconds, 0, 86400, 0)),
    timeLimitSeconds:
      attempt.timeLimitSeconds === null || attempt.timeLimitSeconds === undefined
        ? null
        : Math.floor(clampNumber(attempt.timeLimitSeconds, 0, 86400, 0)),
    score,
    startedAtMs,
    completedAtMs,
    updatedAtMs,
  };
}

export function formatFirestoreSyncError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      detail = parsed.error.trim();
    }
  } catch {
    // Plain error message
  }

  const lower = detail.toLowerCase();
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return 'Cloud storage quota reached. Your local data is still saved.';
  }
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'Unable to reach cloud sync right now. Try again when online.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Cloud sync permission check failed. Try signing out and back in.';
  }
  return detail ? detail.slice(0, 140) : 'Cloud sync failed. Try again shortly.';
}

export async function fetchCloudExams(userId: string): Promise<DecaExam[]> {
  const path = `users/${userId}/exams`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        userId: data.userId,
        title: data.title,
        filename: data.filename,
        sha256: data.sha256,
        cluster: data.cluster,
        testCode: data.testCode,
        needsReview: Boolean(data.needsReview),
        parseReport: data.parseReport,
        questions: data.questions || [],
        createdAtMs: Number(data.createdAtMs) || Date.now(),
        updatedAtMs: Number(data.updatedAtMs) || Date.now(),
      } as DecaExam;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCloudAttempts(userId: string): Promise<DecaAttempt[]> {
  const path = `users/${userId}/attempts`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        userId: data.userId,
        examId: data.examId,
        examTitle: data.examTitle,
        mode: data.mode,
        checkTiming: data.checkTiming || (data.mode === 'exam' ? 'end' : 'immediate'),
        status: data.status,
        questionNumbers: data.questionNumbers || [],
        answers: data.answers || {},
        checkedNumbers: data.checkedNumbers || [],
        flaggedNumbers: data.flaggedNumbers || [],
        currentIndex: Number(data.currentIndex) || 0,
        elapsedSeconds: Number(data.elapsedSeconds) || 0,
        timeLimitSeconds: data.timeLimitSeconds ?? null,
        score: data.score ?? null,
        startedAtMs: Number(data.startedAtMs) || Date.now(),
        completedAtMs: data.completedAtMs ?? null,
        updatedAtMs: Number(data.updatedAtMs) || Date.now(),
      } as DecaAttempt;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCloudExam(userId: string, exam: DecaExam): Promise<void> {
  const sanitized = sanitizeExamPayload(exam, userId);
  if (sanitized.questions.length === 0) return;

  const path = `users/${userId}/exams/${sanitized.id}`;
  const ref = doc(db, `users/${userId}/exams`, sanitized.id);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      if (exam.isBuiltIn) return;
      const existingData = existing.data();
      const minUpdatedAt = Math.max(
        sanitized.updatedAtMs,
        Number(existingData.createdAtMs) || 0
      );
      await updateDoc(ref, {
        title: sanitized.title,
        cluster: sanitized.cluster,
        testCode: sanitized.testCode,
        needsReview: sanitized.needsReview,
        parseReport: sanitized.parseReport,
        questions: sanitized.questions,
        updatedAtMs: minUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudExam(userId: string, examId: string): Promise<void> {
  const safeId = sanitizeId(examId);
  const path = `users/${userId}/exams/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${userId}/exams`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudAttempt(userId: string, attempt: DecaAttempt): Promise<void> {
  const sanitized = sanitizeAttemptPayload(attempt, userId);
  if (sanitized.questionNumbers.length === 0) return;

  const path = `users/${userId}/attempts/${sanitized.id}`;
  const ref = doc(db, `users/${userId}/attempts`, sanitized.id);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existing.data();
      if (existingData.status === 'completed') {
        return;
      }
      const existingStartedAt = Number(existingData.startedAtMs) || sanitized.startedAtMs;
      const safeUpdatedAt = Math.max(sanitized.updatedAtMs, existingStartedAt);
      const safeCompletedAt =
        sanitized.completedAtMs !== null
          ? Math.max(sanitized.completedAtMs, existingStartedAt)
          : null;

      await updateDoc(ref, {
        status: sanitized.status,
        answers: sanitized.answers,
        checkedNumbers: sanitized.checkedNumbers,
        flaggedNumbers: sanitized.flaggedNumbers,
        currentIndex: sanitized.currentIndex,
        elapsedSeconds: sanitized.elapsedSeconds,
        score: sanitized.score,
        completedAtMs: safeCompletedAt,
        updatedAtMs: safeUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudAttempt(userId: string, attemptId: string): Promise<void> {
  const safeId = sanitizeId(attemptId);
  const path = `users/${userId}/attempts/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${userId}/attempts`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
