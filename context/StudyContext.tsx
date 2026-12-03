'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import {
  CheckTiming,
  ChoiceLetter,
  DecaAttempt,
  DecaExam,
  ExamMode,
  ExamQuestion,
  StudyStatistics,
  SyncState,
} from '@/types/deca';
import { computeStudyStatistics, gradeAttempt } from '@/lib/analytics';
import { sanitizeExamContent, sanitizeQuestion } from '@/lib/textSanitizer';
import {
  clearAllLocalData,
  deleteLocalAttempt,
  deleteLocalExam,
  estimateCacheBytes,
  getAllLocalAttempts,
  getAllLocalExams,
  saveLocalAttempt,
  saveLocalExam,
} from '@/lib/localDb';
import { auth, googleProvider, testFirestoreConnection } from '@/lib/firebase';
import {
  deleteCloudAttempt,
  deleteCloudExam,
  fetchCloudAttempts,
  fetchCloudExams,
  formatFirestoreSyncError,
  upsertCloudAttempt,
  upsertCloudExam,
} from '@/lib/cloudSync';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'error';
}

export interface CustomAttemptOptions {
  title: string;
  questions: ExamQuestion[];
  mode: ExamMode;
  checkTiming: CheckTiming;
  timeLimitSeconds: number | null;
}

interface StudyContextValue {
  exams: DecaExam[];
  builtInExams: DecaExam[];
  userExams: DecaExam[];
  attempts: DecaAttempt[];
  statistics: StudyStatistics;
  isLoadingLocal: boolean;
  cacheBytes: number;
  user: User | null;
  authReady: boolean;
  syncState: SyncState;
  lastSyncedAtMs: number | null;
  syncError: string | null;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  saveExam: (exam: DecaExam) => Promise<DecaExam>;
  renameExam: (examId: string, newTitle: string) => Promise<void>;
  deleteExam: (examId: string) => Promise<void>;
  createAttempt: (
    exam: DecaExam,
    mode: ExamMode,
    options?: {
      timeLimitSeconds?: number | null;
      questionNumbers?: number[];
      checkTiming?: CheckTiming;
    }
  ) => Promise<DecaAttempt>;
  createCustomAttempt: (options: CustomAttemptOptions) => Promise<DecaAttempt>;
  updateAttempt: (attempt: DecaAttempt, syncCloud?: boolean) => Promise<void>;
  completeAttempt: (attempt: DecaAttempt, exam?: DecaExam | null) => Promise<DecaAttempt>;
  deleteAttempt: (attemptId: string) => Promise<void>;
  clearLocalStorage: () => Promise<void>;
}

const StudyContext = createContext<StudyContextValue | null>(null);

let cachedBuiltInPromise: Promise<DecaExam[]> | null = null;

function loadBuiltInExamsOnce(): Promise<DecaExam[]> {
  if (!cachedBuiltInPromise) {
    cachedBuiltInPromise = (async () => {
      try {
        const res = await fetch('/data/builtin-exams.json');
        if (!res.ok) return [];
        const data = (await res.json()) as DecaExam[];
        if (!Array.isArray(data)) return [];
        return data.map((e) => ({ ...e, isBuiltIn: true }));
      } catch (err) {
        console.error('Failed to load built-in exams:', err);
        return [];
      }
    })();
  }
  return cachedBuiltInPromise;
}

export function StudyProvider({ children }: { children: React.ReactNode }) {
  const [builtInExams, setBuiltInExams] = useState<DecaExam[]>([]);
  const [userExams, setUserExams] = useState<DecaExam[]>([]);
  const [attempts, setAttempts] = useState<DecaAttempt[]>([]);
  const [isLoadingLocal, setIsLoadingLocal] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const builtInRef = useRef<DecaExam[]>([]);
  builtInRef.current = builtInExams;

  const userExamsRef = useRef<DecaExam[]>([]);
  userExamsRef.current = userExams;

  const cloudExamIdsRef = useRef<Set<string>>(new Set());
  const syncInFlightRef = useRef<Promise<void> | null>(null);

  const exams = useMemo(() => {
    const builtInIds = new Set(builtInExams.map((e) => e.id));
    const builtInHashes = new Set(builtInExams.map((e) => e.sha256).filter(Boolean));
    const uniqueUser = userExams
      .filter((e) => !builtInIds.has(e.id) && !builtInHashes.has(e.sha256))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return [...uniqueUser, ...builtInExams];
  }, [builtInExams, userExams]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(null);
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const ensureParentCloudExam = useCallback(
    async (userId: string, examId: string, candidateExam?: DecaExam | null): Promise<boolean> => {
      if (cloudExamIdsRef.current.has(examId)) return true;

      const resolved =
        candidateExam ||
        builtInRef.current.find((e) => e.id === examId) ||
        userExamsRef.current.find((e) => e.id === examId);

      if (!resolved) return false;

      await upsertCloudExam(userId, resolved);
      cloudExamIdsRef.current.add(resolved.id);
      return true;
    },
    []
  );

  // Hydrate built-in exams + local IndexedDB
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [loadedBuiltIns, localExams, localAttempts] = await Promise.all([
          loadBuiltInExamsOnce(),
          getAllLocalExams(),
          getAllLocalAttempts(),
        ]);
        if (active) {
          const builtInIds = new Set(loadedBuiltIns.map((e) => e.id));
          const builtInHashes = new Set(loadedBuiltIns.map((e) => e.sha256).filter(Boolean));
          const cleanedUserExams: DecaExam[] = [];
          const examsToResave: DecaExam[] = [];

          for (const rawExam of localExams) {
            if (builtInIds.has(rawExam.id) || builtInHashes.has(rawExam.sha256)) continue;
            const { exam: cleaned, changed } = sanitizeExamContent(rawExam);
            cleanedUserExams.push(cleaned);
            if (changed) examsToResave.push(cleaned);
          }

          if (examsToResave.length > 0) {
            void Promise.all(examsToResave.map((e) => saveLocalExam(e)));
          }

          builtInRef.current = loadedBuiltIns;
          setBuiltInExams(loadedBuiltIns);
          setUserExams(cleanedUserExams);
          setAttempts(
            localAttempts.map((a) => ({
              ...a,
              checkTiming: a.checkTiming ?? (a.mode === 'exam' ? 'end' : 'immediate'),
              checkedNumbers: a.checkedNumbers ?? [],
              customQuestions: a.customQuestions
                ? a.customQuestions.map((q) => sanitizeQuestion(q).question)
                : a.customQuestions,
            }))
          );
        }
      } catch (err) {
        console.error('Failed to load study library:', err);
      } finally {
        if (active) setIsLoadingLocal(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Bidirectional IndexedDB <-> Firestore sync
  const performCloudSync = useCallback(
    async (currentUser: User, silent = false) => {
      if (syncInFlightRef.current) {
        await syncInFlightRef.current;
        return;
      }

      const run = (async () => {
        setSyncState('syncing');
        setSyncError(null);
        try {
          await currentUser.getIdToken();
          const loadedBuiltIns = await loadBuiltInExamsOnce();
          builtInRef.current = loadedBuiltIns;

          const [localExams, localAttempts, cloudExams, cloudAttempts] = await Promise.all([
            getAllLocalExams(),
            getAllLocalAttempts(),
            fetchCloudExams(currentUser.uid),
            fetchCloudAttempts(currentUser.uid),
          ]);

          const builtInMap = new Map<string, DecaExam>();
          const builtInHashes = new Set<string>();
          for (const b of loadedBuiltIns) {
            builtInMap.set(b.id, b);
            if (b.sha256) builtInHashes.add(b.sha256);
          }

          const userExamMap = new Map<string, DecaExam>();
          for (const raw of localExams) {
            if (builtInMap.has(raw.id) || builtInHashes.has(raw.sha256)) continue;
            userExamMap.set(raw.id, sanitizeExamContent(raw).exam);
          }

          const cloudExamMap = new Map<string, DecaExam>();
          for (const ce of cloudExams) {
            cloudExamMap.set(ce.id, sanitizeExamContent(ce).exam);
            cloudExamIdsRef.current.add(ce.id);
          }

          const toPushExams: DecaExam[] = [];
          const toSaveLocalExams: DecaExam[] = [];

          for (const rawLe of localExams) {
            if (builtInMap.has(rawLe.id) || builtInHashes.has(rawLe.sha256)) continue;
            const le = sanitizeExamContent(rawLe).exam;
            const ce = cloudExamMap.get(le.id);
            if (!ce || le.updatedAtMs > ce.updatedAtMs) {
              toPushExams.push({ ...le, userId: currentUser.uid });
            }
          }

          for (const rawCe of cloudExams) {
            if (builtInMap.has(rawCe.id) || builtInHashes.has(rawCe.sha256)) continue;
            const ce = sanitizeExamContent(rawCe).exam;
            const le = userExamMap.get(ce.id);
            if (!le || ce.updatedAtMs > le.updatedAtMs) {
              userExamMap.set(ce.id, ce);
              toSaveLocalExams.push(ce);
            }
          }

          const attemptMap = new Map<string, DecaAttempt>();
          for (const a of localAttempts) attemptMap.set(a.id, a);

          const cloudAttemptMap = new Map<string, DecaAttempt>();
          for (const ca of cloudAttempts) cloudAttemptMap.set(ca.id, ca);

          const toPushAttempts: DecaAttempt[] = [];
          const toSaveLocalAttempts: DecaAttempt[] = [];

          for (const la of localAttempts) {
            if (la.isMixed || (la.customQuestions && la.customQuestions.length > 0)) continue;
            const ca = cloudAttemptMap.get(la.id);
            if (!ca) {
              toPushAttempts.push({ ...la, userId: currentUser.uid });
            } else if (ca.status !== 'completed' && la.updatedAtMs > ca.updatedAtMs) {
              toPushAttempts.push({ ...la, userId: currentUser.uid });
            }
          }

          for (const ca of cloudAttempts) {
            const la = attemptMap.get(ca.id);
            if (
              !la ||
              ca.updatedAtMs > la.updatedAtMs ||
              (ca.status === 'completed' && la.status !== 'completed')
            ) {
              attemptMap.set(ca.id, ca);
              toSaveLocalAttempts.push(ca);
            }
          }

          await Promise.all([
            ...toSaveLocalExams.map((e) => saveLocalExam(e)),
            ...toSaveLocalAttempts.map((a) => saveLocalAttempt(a)),
          ]);

          const pushedIds = new Set<string>(cloudExamMap.keys());
          for (const exam of toPushExams) {
            await upsertCloudExam(currentUser.uid, exam);
            pushedIds.add(exam.id);
            cloudExamIdsRef.current.add(exam.id);
          }
          for (const attempt of toPushAttempts) {
            if (!pushedIds.has(attempt.examId)) {
              const parentExam =
                builtInMap.get(attempt.examId) || userExamMap.get(attempt.examId);
              if (parentExam) {
                await upsertCloudExam(currentUser.uid, parentExam);
                pushedIds.add(parentExam.id);
                cloudExamIdsRef.current.add(parentExam.id);
              }
            }
            if (pushedIds.has(attempt.examId)) {
              await upsertCloudAttempt(currentUser.uid, attempt);
            }
          }

          const mergedUserExams = Array.from(userExamMap.values()).sort(
            (a, b) => b.updatedAtMs - a.updatedAtMs
          );
          const mergedAttempts = Array.from(attemptMap.values()).sort(
            (a, b) => b.updatedAtMs - a.updatedAtMs
          );

          setUserExams(mergedUserExams);
          setAttempts(mergedAttempts);
          setSyncState('synced');
          setSyncError(null);
          setLastSyncedAtMs(Date.now());
          if (!silent) {
            showToast('Library synced with your Google account', 'success');
          }
        } catch (err) {
          const msg = formatFirestoreSyncError(err);
          setSyncState('error');
          setSyncError(msg);
          if (!silent) {
            showToast('Cloud sync failed. Your local changes are safe.', 'error');
          }
        }
      })();

      syncInFlightRef.current = run;
      try {
        await run;
      } finally {
        if (syncInFlightRef.current === run) {
          syncInFlightRef.current = null;
        }
      }
    },
    [showToast]
  );

  // Observe Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      cloudExamIdsRef.current.clear();
      if (firebaseUser) {
        void performCloudSync(firebaseUser, true);
      } else {
        setSyncState('idle');
        setSyncError(null);
      }
    });
    return () => unsub();
  }, [performCloudSync]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google', 'success');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user')
      ) {
        return;
      }
      if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        showToast('Popup blocked — allow popups for this preview to sign in', 'error');
        return;
      }
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        showToast('Preview domain not authorized for Google sign-in', 'error');
        return;
      }
      showToast('Google sign-in could not complete', 'error');
    }
  }, [showToast]);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      showToast('Signed out');
    } catch {
      showToast('Sign-out failed', 'error');
    }
  }, [showToast]);

  const syncNow = useCallback(async () => {
    if (!user) return;
    await performCloudSync(user, false);
  }, [user, performCloudSync]);

  const saveExam = useCallback(
    async (exam: DecaExam): Promise<DecaExam> => {
      const existingBuiltIn = builtInRef.current.find(
        (b) => b.id === exam.id || (exam.sha256 && b.sha256 === exam.sha256)
      );
      if (existingBuiltIn) {
        return existingBuiltIn;
      }

      const now = Date.now();
      const updated: DecaExam = {
        ...exam,
        isBuiltIn: false,
        userId: user?.uid ?? exam.userId,
        createdAtMs: exam.createdAtMs || now,
        updatedAtMs: Math.max(exam.createdAtMs || now, now),
      };
      await saveLocalExam(updated);
      setUserExams((prev) => {
        const filtered = prev.filter((e) => e.id !== updated.id);
        return [updated, ...filtered].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      });

      if (user) {
        try {
          setSyncState('syncing');
          await upsertCloudExam(user.uid, updated);
          cloudExamIdsRef.current.add(updated.id);
          setSyncState('synced');
          setSyncError(null);
          setLastSyncedAtMs(Date.now());
        } catch (err) {
          setSyncState('error');
          setSyncError(formatFirestoreSyncError(err));
        }
      }
      return updated;
    },
    [user]
  );

  const renameExam = useCallback(
    async (examId: string, newTitle: string) => {
      const trimmed = newTitle.trim();
      if (!trimmed) return;
      const target = userExams.find((e) => e.id === examId);
      if (!target) return;
      await saveExam({ ...target, title: trimmed.slice(0, 200) });
      showToast('Exam renamed', 'success');
    },
    [userExams, saveExam, showToast]
  );

  const deleteExam = useCallback(
    async (examId: string) => {
      if (builtInRef.current.some((b) => b.id === examId)) {
        showToast('Built-in exams cannot be deleted');
        return;
      }
      const relatedAttempts = attempts.filter((a) => a.examId === examId);
      await deleteLocalExam(examId);
      await Promise.all(relatedAttempts.map((a) => deleteLocalAttempt(a.id)));

      setUserExams((prev) => prev.filter((e) => e.id !== examId));
      setAttempts((prev) => prev.filter((a) => a.examId !== examId));

      if (user) {
        try {
          await Promise.all(relatedAttempts.map((a) => deleteCloudAttempt(user.uid, a.id)));
          await deleteCloudExam(user.uid, examId);
          cloudExamIdsRef.current.delete(examId);
          showToast('Exam deleted from your account', 'success');
        } catch {
          showToast('Local exam deleted; cloud cleanup failed', 'error');
        }
      } else {
        showToast('Local exam deleted', 'success');
      }
    },
    [attempts, user, showToast]
  );

  const createAttempt = useCallback(
    async (
      exam: DecaExam,
      mode: ExamMode,
      options?: {
        timeLimitSeconds?: number | null;
        questionNumbers?: number[];
        checkTiming?: CheckTiming;
      }
    ): Promise<DecaAttempt> => {
      const now = Date.now();
      const qNums =
        options?.questionNumbers && options.questionNumbers.length > 0
          ? options.questionNumbers
          : exam.questions.map((q) => q.number);

      const checkTiming: CheckTiming =
        options?.checkTiming ?? (mode === 'exam' ? 'end' : 'immediate');

      const attempt: DecaAttempt = {
        id: `att_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        userId: user?.uid,
        examId: exam.id,
        examTitle: exam.title,
        mode,
        checkTiming,
        status: 'in_progress',
        questionNumbers: qNums,
        answers: {},
        checkedNumbers: [],
        flaggedNumbers: [],
        currentIndex: 0,
        elapsedSeconds: 0,
        timeLimitSeconds:
          options?.timeLimitSeconds !== undefined
            ? options.timeLimitSeconds
            : mode === 'exam'
            ? 70 * 60
            : null,
        score: null,
        startedAtMs: now,
        completedAtMs: null,
        updatedAtMs: now,
      };

      await saveLocalAttempt(attempt);
      setAttempts((prev) => [attempt, ...prev]);

      if (user) {
        try {
          await ensureParentCloudExam(user.uid, exam.id, exam);
          await upsertCloudAttempt(user.uid, attempt);
          setSyncState('synced');
          setSyncError(null);
          setLastSyncedAtMs(Date.now());
        } catch (err) {
          setSyncState('error');
          setSyncError(formatFirestoreSyncError(err));
        }
      }

      return attempt;
    },
    [user, ensureParentCloudExam]
  );

  const createCustomAttempt = useCallback(
    async (options: CustomAttemptOptions): Promise<DecaAttempt> => {
      const now = Date.now();
      const numberedQuestions: ExamQuestion[] = options.questions.map((q, idx) => ({
        ...q,
        originNumber: q.originNumber ?? q.number,
        number: idx + 1,
      }));
      const qNums = numberedQuestions.map((q) => q.number);

      const attempt: DecaAttempt = {
        id: `att_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        userId: user?.uid,
        examId: 'mixed_session',
        examTitle: options.title.slice(0, 200),
        mode: options.mode,
        checkTiming: options.checkTiming,
        status: 'in_progress',
        questionNumbers: qNums,
        answers: {},
        checkedNumbers: [],
        flaggedNumbers: [],
        currentIndex: 0,
        elapsedSeconds: 0,
        timeLimitSeconds: options.timeLimitSeconds,
        score: null,
        startedAtMs: now,
        completedAtMs: null,
        updatedAtMs: now,
        isMixed: true,
        customQuestions: numberedQuestions,
      };

      await saveLocalAttempt(attempt);
      setAttempts((prev) => [attempt, ...prev]);
      return attempt;
    },
    [user]
  );

  const updateAttempt = useCallback(
    async (attempt: DecaAttempt, syncCloud = false) => {
      const updated: DecaAttempt = {
        ...attempt,
        updatedAtMs: Math.max(attempt.startedAtMs || 0, Date.now()),
      };
      await saveLocalAttempt(updated);
      setAttempts((prev) => {
        const next = prev.map((a) => (a.id === updated.id ? updated : a));
        return next.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      });

      if (
        syncCloud &&
        user &&
        !updated.isMixed &&
        !(updated.customQuestions && updated.customQuestions.length > 0)
      ) {
        try {
          const hasParent = await ensureParentCloudExam(user.uid, updated.examId);
          if (hasParent) {
            await upsertCloudAttempt(user.uid, updated);
            setSyncState('synced');
            setSyncError(null);
            setLastSyncedAtMs(Date.now());
          }
        } catch (err) {
          setSyncState('error');
          setSyncError(formatFirestoreSyncError(err));
        }
      }
    },
    [user, ensureParentCloudExam]
  );

  const completeAttempt = useCallback(
    async (attempt: DecaAttempt, exam?: DecaExam | null): Promise<DecaAttempt> => {
      const now = Math.max(attempt.startedAtMs || 0, Date.now());
      const score = gradeAttempt(
        exam,
        attempt.questionNumbers,
        attempt.answers as Record<string, ChoiceLetter>,
        attempt.customQuestions
      );
      const finished: DecaAttempt = {
        ...attempt,
        status: 'completed',
        score,
        completedAtMs: now,
        updatedAtMs: now,
      };

      await saveLocalAttempt(finished);
      setAttempts((prev) => {
        const next = prev.map((a) => (a.id === finished.id ? finished : a));
        return next.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      });

      if (
        user &&
        !finished.isMixed &&
        !(finished.customQuestions && finished.customQuestions.length > 0)
      ) {
        try {
          setSyncState('syncing');
          const hasParent = await ensureParentCloudExam(user.uid, finished.examId, exam);
          if (hasParent) {
            await upsertCloudAttempt(user.uid, finished);
          }
          setSyncState('synced');
          setSyncError(null);
          setLastSyncedAtMs(Date.now());
        } catch (err) {
          setSyncState('error');
          setSyncError(formatFirestoreSyncError(err));
        }
      }

      return finished;
    },
    [user, ensureParentCloudExam]
  );

  const deleteAttempt = useCallback(
    async (attemptId: string) => {
      const target = attempts.find((a) => a.id === attemptId);
      await deleteLocalAttempt(attemptId);
      setAttempts((prev) => prev.filter((a) => a.id !== attemptId));
      if (user && target && !target.isMixed) {
        try {
          await deleteCloudAttempt(user.uid, attemptId);
        } catch {
          // ignore
        }
      }
      showToast('Session removed');
    },
    [attempts, user, showToast]
  );

  const clearLocalStorage = useCallback(async () => {
    await clearAllLocalData();
    setUserExams([]);
    setAttempts([]);
    showToast('Local data cleared', 'success');
  }, [showToast]);

  const statistics = useMemo(() => computeStudyStatistics(exams, attempts), [exams, attempts]);
  const cacheBytes = useMemo(() => estimateCacheBytes(userExams, attempts), [userExams, attempts]);

  const value = useMemo<StudyContextValue>(
    () => ({
      exams,
      builtInExams,
      userExams,
      attempts,
      statistics,
      isLoadingLocal,
      cacheBytes,
      user,
      authReady,
      syncState,
      lastSyncedAtMs,
      syncError,
      toast,
      showToast,
      dismissToast,
      signInWithGoogle,
      signOut,
      syncNow,
      saveExam,
      renameExam,
      deleteExam,
      createAttempt,
      createCustomAttempt,
      updateAttempt,
      completeAttempt,
      deleteAttempt,
      clearLocalStorage,
    }),
    [
      exams,
      builtInExams,
      userExams,
      attempts,
      statistics,
      isLoadingLocal,
      cacheBytes,
      user,
      authReady,
      syncState,
      lastSyncedAtMs,
      syncError,
      toast,
      showToast,
      dismissToast,
      signInWithGoogle,
      signOut,
      syncNow,
      saveExam,
      renameExam,
      deleteExam,
      createAttempt,
      createCustomAttempt,
      updateAttempt,
      completeAttempt,
      deleteAttempt,
      clearLocalStorage,
    ]
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudy must be used inside StudyProvider');
  }
  return ctx;
}
