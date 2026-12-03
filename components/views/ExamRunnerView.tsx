'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  LayoutGrid,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { useTheme } from '@/context/ThemeContext';
import { ChoiceLetter, ExamQuestion } from '@/types/deca';
import { formatDuration } from '@/lib/analytics';
import { Modal } from '@/components/Modal';

interface ExamRunnerViewProps {
  attemptId: string;
}

const CHOICE_LETTERS: ChoiceLetter[] = ['A', 'B', 'C', 'D'];

export function ExamRunnerView({ attemptId }: ExamRunnerViewProps) {
  const router = useRouter();
  const {
    exams,
    attempts,
    updateAttempt,
    completeAttempt,
    createAttempt,
    createCustomAttempt,
    isLoadingLocal,
  } = useStudy();
  const { theme, toggleTheme } = useTheme();

  const attempt = attempts.find((a) => a.id === attemptId);
  const exam = attempt && !attempt.isMixed ? exams.find((e) => e.id === attempt.examId) : undefined;
  const hasCustomPool = Boolean(attempt?.customQuestions && attempt.customQuestions.length > 0);
  const sessionTitle = exam?.title ?? attempt?.examTitle ?? 'Practice';

  const [gridOpen, setGridOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'missed' | 'flagged' | 'correct'>('all');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [timerPaused, setTimerPaused] = useState(false);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);

  const elapsedRef = useRef<number>(attempt?.elapsedSeconds ?? 0);
  const [displaySeconds, setDisplaySeconds] = useState<number>(attempt?.elapsedSeconds ?? 0);
  const submittingRef = useRef(false);

  const latestAttemptRef = useRef(attempt);
  const latestExamRef = useRef(exam);
  latestAttemptRef.current = attempt;
  latestExamRef.current = exam;

  useEffect(() => {
    if (attempt) {
      elapsedRef.current = attempt.elapsedSeconds;
      setDisplaySeconds(attempt.elapsedSeconds);
      setTimerPaused(false);
      submittingRef.current = false;
    }
  }, [attempt?.id]);

  const questionMap = useMemo(() => {
    const map = new Map<number, ExamQuestion>();
    const sourceList =
      attempt?.customQuestions && attempt.customQuestions.length > 0
        ? attempt.customQuestions
        : exam?.questions ?? [];
    for (const q of sourceList) map.set(q.number, q);
    return map;
  }, [attempt?.customQuestions, exam]);

  const orderedQuestions = useMemo(() => {
    if (!attempt) return [];
    return attempt.questionNumbers
      .map((num) => questionMap.get(num))
      .filter((q): q is ExamQuestion => Boolean(q));
  }, [attempt, questionMap]);

  const handleSubmit = useCallback(async () => {
    const currentAttempt = latestAttemptRef.current;
    const currentExam = latestExamRef.current;
    if (!currentAttempt || submittingRef.current) return;
    if (
      !currentExam &&
      !(currentAttempt.customQuestions && currentAttempt.customQuestions.length > 0)
    ) {
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitModalOpen(false);
    try {
      await completeAttempt(
        { ...currentAttempt, elapsedSeconds: elapsedRef.current },
        currentExam ?? null
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [completeAttempt]);

  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress' || timerPaused) return;

    if (attempt.timeLimitSeconds !== null && elapsedRef.current >= attempt.timeLimitSeconds) {
      void handleSubmitRef.current();
      return;
    }

    const interval = window.setInterval(() => {
      elapsedRef.current += 1;
      setDisplaySeconds(elapsedRef.current);

      const limit = latestAttemptRef.current?.timeLimitSeconds ?? null;
      if (limit !== null && elapsedRef.current >= limit) {
        window.clearInterval(interval);
        void handleSubmitRef.current();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [attempt?.id, attempt?.status, attempt?.timeLimitSeconds, timerPaused]);

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const saver = window.setInterval(() => {
      const current = latestAttemptRef.current;
      if (current && current.status === 'in_progress') {
        void updateAttempt({ ...current, elapsedSeconds: elapsedRef.current }, false);
      }
    }, 15000);
    return () => window.clearInterval(saver);
  }, [attempt?.id, attempt?.status, updateAttempt]);

  const currentIdx = attempt
    ? Math.min(Math.max(0, attempt.currentIndex), Math.max(0, orderedQuestions.length - 1))
    : 0;
  const currentQuestion = orderedQuestions[currentIdx];

  const checkTiming = attempt?.checkTiming ?? (attempt?.mode === 'exam' ? 'end' : 'immediate');
  const checkedNumbers = attempt?.checkedNumbers ?? [];

  const isCurrentChecked = Boolean(
    currentQuestion && checkedNumbers.includes(currentQuestion.number)
  );

  const handleSelectChoice = useCallback(
    (letter: ChoiceLetter) => {
      if (!attempt || !currentQuestion || attempt.status !== 'in_progress') return;
      if (checkedNumbers.includes(currentQuestion.number)) return;

      const key = String(currentQuestion.number);
      const nextAnswers = { ...attempt.answers, [key]: letter };
      void updateAttempt(
        {
          ...attempt,
          answers: nextAnswers,
          elapsedSeconds: elapsedRef.current,
        },
        false
      );
    },
    [attempt, currentQuestion, checkedNumbers, updateAttempt]
  );

  const handleCheckCurrentAnswer = useCallback(() => {
    if (!attempt || !currentQuestion || attempt.status !== 'in_progress') return;
    const key = String(currentQuestion.number);
    if (!attempt.answers[key]) return;
    if (checkedNumbers.includes(currentQuestion.number)) return;

    void updateAttempt(
      {
        ...attempt,
        checkedNumbers: [...checkedNumbers, currentQuestion.number],
        elapsedSeconds: elapsedRef.current,
      },
      false
    );
  }, [attempt, currentQuestion, checkedNumbers, updateAttempt]);

  const handleStep = useCallback(
    (delta: number) => {
      if (!attempt || attempt.status !== 'in_progress') return;
      const nextIdx = Math.min(
        Math.max(0, currentIdx + delta),
        Math.max(0, orderedQuestions.length - 1)
      );
      if (nextIdx === currentIdx) return;
      setSlideDir(delta > 0 ? 1 : -1);
      void updateAttempt(
        {
          ...attempt,
          currentIndex: nextIdx,
          elapsedSeconds: elapsedRef.current,
        },
        false
      );
    },
    [attempt, currentIdx, orderedQuestions.length, updateAttempt]
  );

  const handleJump = useCallback(
    (index: number) => {
      if (!attempt) return;
      setSlideDir(index >= currentIdx ? 1 : -1);
      setGridOpen(false);
      void updateAttempt(
        {
          ...attempt,
          currentIndex: index,
          elapsedSeconds: elapsedRef.current,
        },
        false
      );
    },
    [attempt, currentIdx, updateAttempt]
  );

  const handleToggleFlag = useCallback(() => {
    if (!attempt || !currentQuestion || attempt.status !== 'in_progress') return;
    const num = currentQuestion.number;
    const exists = attempt.flaggedNumbers.includes(num);
    const nextFlags = exists
      ? attempt.flaggedNumbers.filter((n) => n !== num)
      : [...attempt.flaggedNumbers, num];

    void updateAttempt(
      {
        ...attempt,
        flaggedNumbers: nextFlags,
        elapsedSeconds: elapsedRef.current,
      },
      false
    );
  }, [attempt, currentQuestion, updateAttempt]);

  // Keyboard shortcuts during active session
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress' || submitModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gridOpen) {
        setGridOpen(false);
        return;
      }
      if (gridOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const key = e.key.toLowerCase();
      if (key === 'a' || key === '1') handleSelectChoice('A');
      else if (key === 'b' || key === '2') handleSelectChoice('B');
      else if (key === 'c' || key === '3') handleSelectChoice('C');
      else if (key === 'd' || key === '4') handleSelectChoice('D');
      else if (e.key === 'Enter' && checkTiming === 'immediate') {
        if (currentQuestion && attempt.answers[String(currentQuestion.number)] && !isCurrentChecked) {
          e.preventDefault();
          handleCheckCurrentAnswer();
        } else if (isCurrentChecked && currentIdx < orderedQuestions.length - 1) {
          e.preventDefault();
          handleStep(1);
        }
      } else if (e.key === 'ArrowRight' || key === 'n') handleStep(1);
      else if (e.key === 'ArrowLeft' || key === 'p') handleStep(-1);
      else if (key === 'f') handleToggleFlag();
      else if (key === 'm') setGridOpen((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    attempt,
    submitModalOpen,
    gridOpen,
    checkTiming,
    currentQuestion,
    isCurrentChecked,
    currentIdx,
    orderedQuestions.length,
    handleSelectChoice,
    handleCheckCurrentAnswer,
    handleStep,
    handleToggleFlag,
  ]);

  if (isLoadingLocal && (!attempt || (!exam && !hasCustomPool))) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16">
        <div className="h-80 animate-pulse rounded-2xl studio-card" />
      </main>
    );
  }

  if (!attempt || (!exam && !hasCustomPool)) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
          Session not found
        </h1>
        <Link
          href="/"
          className="mt-5 inline-flex items-center rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          Back to practice
        </Link>
      </main>
    );
  }

  // COMPLETED REVIEW VIEW
  if (attempt.status === 'completed') {
    const score = attempt.score;
    const missedQuestions = orderedQuestions.filter(
      (q) => q.correctAnswer && attempt.answers[String(q.number)] !== q.correctAnswer
    );
    const missedNumbers = missedQuestions.map((q) => q.number);

    const filteredReview = orderedQuestions.filter((q) => {
      const chosen = attempt.answers[String(q.number)];
      const isCorrect = q.correctAnswer !== null && chosen === q.correctAnswer;
      const isMissed = q.correctAnswer !== null && chosen !== q.correctAnswer;
      const isFlagged = attempt.flaggedNumbers.includes(q.number);

      if (reviewFilter === 'missed') return isMissed;
      if (reviewFilter === 'flagged') return isFlagged;
      if (reviewFilter === 'correct') return isCorrect;
      return true;
    });

    const handlePracticeMissed = async () => {
      if (missedQuestions.length === 0) return;
      if (exam && !hasCustomPool) {
        const drill = await createAttempt(exam, 'practice', {
          questionNumbers: missedNumbers,
          checkTiming: 'immediate',
          timeLimitSeconds: null,
        });
        router.push(`/attempt/${drill.id}`);
      } else {
        const drillTitle = sessionTitle.endsWith('· Missed')
          ? sessionTitle
          : `${sessionTitle} · Missed`;
        const drill = await createCustomAttempt({
          title: drillTitle,
          questions: missedQuestions,
          mode: 'practice',
          checkTiming: 'immediate',
          timeLimitSeconds: null,
        });
        router.push(`/attempt/${drill.id}`);
      }
    };

    const handleRetake = async () => {
      if (exam && !hasCustomPool) {
        const fresh = await createAttempt(exam, attempt.mode, {
          questionNumbers: attempt.questionNumbers,
          checkTiming,
          timeLimitSeconds: attempt.timeLimitSeconds,
        });
        router.push(`/attempt/${fresh.id}`);
      } else {
        const fresh = await createCustomAttempt({
          title: sessionTitle,
          questions: orderedQuestions,
          mode: attempt.mode,
          checkTiming,
          timeLimitSeconds: attempt.timeLimitSeconds,
        });
        router.push(`/attempt/${fresh.id}`);
      }
    };

    const pct = score?.percentage ?? 0;
    const scoreTone =
      pct >= 80
        ? 'text-emerald-600 dark:text-emerald-400'
        : pct >= 65
        ? 'text-[var(--accent-text)]'
        : 'text-amber-600 dark:text-amber-400';

    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-10 pb-20 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Practice</span>
        </Link>

        {/* Score Summary */}
        <section className="mt-4 rounded-2xl studio-card p-6 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--ink-muted)]">{sessionTitle}</p>
              <div className="mt-2 flex items-baseline gap-3">
                <span
                  className={`font-mono text-4xl font-semibold tabular-nums sm:text-5xl ${scoreTone}`}
                >
                  {pct}%
                </span>
                <span className="font-mono text-sm tabular-nums text-[var(--ink-secondary)]">
                  {score?.correct ?? 0} / {score?.gradableTotal ?? 0}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                <span className="text-emerald-600 dark:text-emerald-400">
                  {score?.correct ?? 0} right
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-rose-600 dark:text-rose-400">
                  {score?.incorrect ?? 0} wrong
                </span>
                <span aria-hidden="true">·</span>
                <span>{score?.unanswered ?? 0} skipped</span>
                {score && score.ungradable > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-600 dark:text-amber-400">
                      {score.ungradable} no key
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{formatDuration(attempt.elapsedSeconds)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {missedNumbers.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handlePracticeMissed()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                >
                  <span>Drill {missedNumbers.length} missed</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleRetake()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retake</span>
              </button>
            </div>
          </div>
        </section>

        {/* Review Filter Tabs */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
            Answer breakdown
          </h2>
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
            {(
              [
                { id: 'all', label: `All (${orderedQuestions.length})` },
                { id: 'missed', label: `Missed (${missedNumbers.length})` },
                { id: 'flagged', label: `Flagged (${attempt.flaggedNumbers.length})` },
                { id: 'correct', label: `Right (${score?.correct ?? 0})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReviewFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  reviewFilter === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Questions Breakdown */}
        <div className="mt-4 space-y-4">
          {filteredReview.length === 0 ? (
            <div className="rounded-xl studio-card p-10 text-center text-sm text-[var(--ink-muted)]">
              No questions in this filter.
            </div>
          ) : (
            filteredReview.map((q) => {
              const chosen = attempt.answers[String(q.number)];
              const isCorrect = q.correctAnswer !== null && chosen === q.correctAnswer;
              const isUngradable = q.correctAnswer === null;
              const isFlagged = attempt.flaggedNumbers.includes(q.number);

              return (
                <article key={q.number} className="rounded-xl studio-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-[var(--ink-muted)]">
                      <span className="font-mono font-semibold text-[var(--ink-primary)]">
                        #{q.number}
                      </span>
                      {q.originExamTitle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{q.originExamTitle}</span>
                        </>
                      )}
                      {q.performanceIndicator && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[var(--accent-text)]">
                            {q.performanceIndicator}
                          </span>
                        </>
                      )}
                      {isFlagged && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Flag className="h-3 w-3" />
                            Flagged
                          </span>
                        </>
                      )}
                    </div>

                    {isUngradable ? (
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        No key
                      </span>
                    ) : isCorrect ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="h-3.5 w-3.5" />
                        Correct
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                        <X className="h-3.5 w-3.5" />
                        {chosen ? `${chosen} → ` : ''}
                        {q.correctAnswer}
                      </span>
                    )}
                  </div>

                  <p className="mt-3 text-[15px] font-medium leading-6 text-[var(--ink-primary)]">
                    {q.prompt}
                  </p>

                  <div className="mt-4 grid gap-2">
                    {CHOICE_LETTERS.map((letter) => {
                      const text = q.choices[letter];
                      if (!text) return null;
                      const isThisCorrect = q.correctAnswer === letter;
                      const isThisChosen = chosen === letter;

                      let cls =
                        'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]';
                      if (isThisCorrect) {
                        cls =
                          'border-emerald-500/50 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100';
                      } else if (isThisChosen && !isThisCorrect) {
                        cls = 'border-rose-500/50 bg-rose-500/10 text-rose-900 dark:text-rose-100';
                      }

                      return (
                        <div
                          key={letter}
                          className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${cls}`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 font-mono text-xs font-semibold opacity-75">
                              {letter}
                            </span>
                            <span>{text}</span>
                          </div>
                          {isThisCorrect && (
                            <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          )}
                          {isThisChosen && !isThisCorrect && (
                            <X className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(q.rationale || q.sourceText) && (
                    <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs leading-6 text-[var(--ink-secondary)]">
                      {q.rationale && <p className="text-[var(--ink-primary)]">{q.rationale}</p>}
                      {q.sourceText && (
                        <p className="mt-1 font-mono text-[11px] text-[var(--ink-muted)]">
                          {q.sourceText}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </main>
    );
  }

  // ACTIVE FOCUS-MODE RUNNER
  if (!currentQuestion) {
    return null;
  }

  const chosenAnswer = attempt.answers[String(currentQuestion.number)];
  const isFlagged = attempt.flaggedNumbers.includes(currentQuestion.number);
  const showFeedback = checkTiming === 'immediate' && isCurrentChecked;
  const answeredCount = Object.keys(attempt.answers).length;
  const remainingSeconds =
    attempt.timeLimitSeconds !== null
      ? Math.max(0, attempt.timeLimitSeconds - displaySeconds)
      : null;

  const isLowTime = remainingSeconds !== null && remainingSeconds <= 300 && remainingSeconds > 60;
  const isCriticalTime = remainingSeconds !== null && remainingSeconds <= 60;
  const progressPct = Math.round((answeredCount / Math.max(1, orderedQuestions.length)) * 100);

  return (
    <div className="min-h-screen studio-canvas flex flex-col">
      {/* Focus Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => {
                void updateAttempt({ ...attempt, elapsedSeconds: elapsedRef.current }, true);
                router.push('/');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
            <span className="hidden truncate text-xs text-[var(--ink-muted)] sm:inline">
              {sessionTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
              {currentIdx + 1}/{orderedQuestions.length}
            </span>

            {/* Timer */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium tabular-nums ${
                isCriticalTime
                  ? 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                  : isLowTime
                  ? 'border-amber-500/50 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : attempt.timeLimitSeconds !== null
                  ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                {remainingSeconds !== null
                  ? formatDuration(remainingSeconds)
                  : formatDuration(displaySeconds)}
              </span>
              {attempt.mode === 'practice' && (
                <button
                  type="button"
                  onClick={() => setTimerPaused((p) => !p)}
                  aria-label={timerPaused ? 'Resume timer' : 'Pause timer'}
                  className="ml-0.5 text-current opacity-75 hover:opacity-100 cursor-pointer"
                >
                  {timerPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setGridOpen((v) => !v)}
              aria-label="Toggle question map"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                gridOpen
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Map</span>
            </button>

            <button
              type="button"
              onClick={() => setSubmitModalOpen(true)}
              className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap cursor-pointer"
            >
              Finish
            </button>
          </div>
        </div>

        {/* Progress Line */}
        <div className="h-[3px] w-full bg-[var(--track-bg)]">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Question Navigator Grid */}
      <AnimatePresence>
        {gridOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14 }}
            className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span className="font-mono tabular-nums">
                  {answeredCount} answered · {attempt.flaggedNumbers.length} flagged
                </span>
                <button
                  type="button"
                  onClick={() => setGridOpen(false)}
                  className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="mt-3 grid grid-cols-8 gap-1.5 sm:grid-cols-12 md:grid-cols-15">
                {orderedQuestions.map((q, idx) => {
                  const ans = attempt.answers[String(q.number)];
                  const isChecked = checkedNumbers.includes(q.number);
                  const flagged = attempt.flaggedNumbers.includes(q.number);
                  const isCurrent = idx === currentIdx;

                  let cellCls =
                    'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]';
                  if (isCurrent) {
                    cellCls =
                      'border-[var(--accent)] bg-[var(--accent)] text-white font-semibold';
                  } else if (isChecked && ans && q.correctAnswer) {
                    cellCls =
                      ans === q.correctAnswer
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                  } else if (ans) {
                    cellCls =
                      'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent-text)]';
                  }

                  return (
                    <button
                      key={q.number}
                      type="button"
                      onClick={() => handleJump(idx)}
                      className={`relative grid h-8 place-items-center rounded-lg border font-mono text-xs tabular-nums transition-colors cursor-pointer ${cellCls}`}
                    >
                      {idx + 1}
                      {flagged && (
                        <span
                          className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                          aria-label="Flagged"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Question Stage */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentQuestion.number}
            initial={{ opacity: 0, x: slideDir * 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: slideDir * -14 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-2xl studio-card p-6 sm:p-8"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-muted)]">
                <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                  Q{currentIdx + 1} / {orderedQuestions.length}
                </span>
                {currentQuestion.originExamTitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentQuestion.originExamTitle}</span>
                  </>
                )}
                {(attempt.mode === 'practice' || showFeedback) &&
                  currentQuestion.performanceIndicator && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium text-[var(--accent-text)]">
                        {currentQuestion.performanceIndicator}
                      </span>
                    </>
                  )}
              </div>

              <button
                type="button"
                onClick={handleToggleFlag}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isFlagged
                    ? 'border-amber-500/50 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
              </button>
            </div>

            <h1 className="mt-5 font-display text-xl font-semibold leading-8 text-[var(--ink-primary)] sm:text-[22px]">
              {currentQuestion.prompt || 'Question text missing.'}
            </h1>

            {/* Choices */}
            <div className="mt-6 grid gap-2.5" role="radiogroup" aria-label="Answer choices">
              {CHOICE_LETTERS.map((letter) => {
                const text = currentQuestion.choices[letter];
                const isSelected = chosenAnswer === letter;
                const isCorrect = currentQuestion.correctAnswer === letter;

                let optionCls =
                  'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent)]/50';
                let keycapCls =
                  'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]';

                if (showFeedback) {
                  if (currentQuestion.correctAnswer === null) {
                    optionCls = isSelected
                      ? 'border-amber-500/60 bg-amber-500/12 text-amber-900 dark:text-amber-100'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]';
                    keycapCls = isSelected
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-muted)]';
                  } else if (isCorrect) {
                    optionCls =
                      'border-emerald-500/60 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100';
                    keycapCls = 'border-emerald-600 bg-emerald-600 text-white';
                  } else if (isSelected && !isCorrect) {
                    optionCls =
                      'border-rose-500/60 bg-rose-500/10 text-rose-900 dark:text-rose-100';
                    keycapCls = 'border-rose-600 bg-rose-600 text-white';
                  } else {
                    optionCls =
                      'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]';
                    keycapCls =
                      'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-muted)]';
                  }
                } else if (isSelected) {
                  optionCls =
                    'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-primary)]';
                  keycapCls = 'border-[var(--accent)] bg-[var(--accent)] text-white';
                }

                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => handleSelectChoice(letter)}
                    className={`flex items-start justify-between gap-4 rounded-xl border px-4 py-3.5 text-left text-[15px] leading-6 transition-all duration-120 cursor-pointer active:scale-[0.995] ${optionCls}`}
                  >
                    <span className="flex items-start gap-3.5">
                      <span
                        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border font-mono text-xs font-semibold transition-colors ${keycapCls}`}
                      >
                        {letter}
                      </span>
                      <span className="pt-0.5">
                        {text || <em className="text-[var(--ink-muted)]">Missing option</em>}
                      </span>
                    </span>
                    {showFeedback && currentQuestion.correctAnswer !== null && isCorrect && (
                      <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {showFeedback &&
                      isSelected &&
                      currentQuestion.correctAnswer !== null &&
                      !isCorrect && (
                        <X className="mt-1 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      )}
                  </button>
                );
              })}
            </div>

            {/* Instant Check Action */}
            {checkTiming === 'immediate' && !showFeedback && (
              <div className="mt-5">
                <button
                  type="button"
                  disabled={!chosenAnswer}
                  onClick={handleCheckCurrentAnswer}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  Check answer
                </button>
              </div>
            )}

            {/* Instant Feedback */}
            <AnimatePresence>
              {showFeedback && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className={`mt-5 rounded-xl border p-4 text-sm leading-6 ${
                    currentQuestion.correctAnswer === null
                      ? 'border-amber-500/35 bg-amber-500/10'
                      : chosenAnswer === currentQuestion.correctAnswer
                      ? 'border-emerald-500/35 bg-emerald-500/10'
                      : 'border-rose-500/35 bg-rose-500/10'
                  }`}
                >
                  {currentQuestion.correctAnswer === null ? (
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>No answer key for this question.</span>
                    </div>
                  ) : (
                    <>
                      <p
                        className={`font-display font-semibold ${
                          chosenAnswer === currentQuestion.correctAnswer
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {chosenAnswer === currentQuestion.correctAnswer
                          ? 'Correct.'
                          : `Correct answer: ${currentQuestion.correctAnswer}.`}
                      </p>
                      {currentQuestion.rationale && (
                        <p className="mt-1 text-[var(--ink-primary)]">
                          {currentQuestion.rationale}
                        </p>
                      )}
                      {currentQuestion.sourceText && (
                        <p className="mt-1.5 font-mono text-xs text-[var(--ink-muted)]">
                          {currentQuestion.sourceText}
                        </p>
                      )}
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Bottom Controls */}
            <div className="mt-7 flex items-center justify-between border-t border-[var(--border-subtle)] pt-5">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => handleStep(-1)}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <span className="hidden font-mono text-[11px] text-[var(--ink-muted)] sm:inline">
                A–D · ← → · F · M
              </span>

              {currentIdx < orderedQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSubmitModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                >
                  <span>Submit</span>
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Submit Modal */}
      <Modal
        open={submitModalOpen}
        title="Submit session?"
        onClose={() => setSubmitModalOpen(false)}
      >
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 text-center font-mono tabular-nums">
          <div>
            <p className="text-lg font-semibold text-[var(--accent-text)]">{answeredCount}</p>
            <p className="mt-0.5 font-sans text-[11px] text-[var(--ink-muted)]">Answered</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-[var(--ink-primary)]">
              {orderedQuestions.length - answeredCount}
            </p>
            <p className="mt-0.5 font-sans text-[11px] text-[var(--ink-muted)]">Left</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-amber-600 dark:text-amber-400">
              {attempt.flaggedNumbers.length}
            </p>
            <p className="mt-0.5 font-sans text-[11px] text-[var(--ink-muted)]">Flagged</p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setSubmitModalOpen(false)}
            className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleSubmit()}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Submit
          </button>
        </div>
      </Modal>
    </div>
  );
}
