'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { CheckTiming, ExamMode } from '@/types/deca';
import { formatDuration, formatRelativeDate } from '@/lib/analytics';

interface ExamLauncherViewProps {
  examId: string;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function ExamLauncherView({ examId }: ExamLauncherViewProps) {
  const router = useRouter();
  const { exams, attempts, createAttempt, isLoadingLocal } = useStudy();
  const exam = exams.find((e) => e.id === examId);

  const totalAvailable = exam?.questions.length ?? 0;

  const [mode, setMode] = useState<ExamMode>('practice');
  const [checkTiming, setCheckTiming] = useState<CheckTiming>('immediate');
  const [questionCount, setQuestionCount] = useState<number>(25);
  const [customCountInput, setCustomCountInput] = useState<string>('25');
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(false);

  const [timerPreset, setTimerPreset] = useState<'untimed' | 'auto' | 'custom' | number>('untimed');
  const [customMinutes, setCustomMinutes] = useState<string>('30');
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    if (totalAvailable > 0) {
      const initial = Math.min(25, totalAvailable);
      setQuestionCount(initial);
      setCustomCountInput(String(initial));
    }
  }, [exam?.id, totalAvailable]);

  const examAttempts = useMemo(
    () => attempts.filter((a) => a.examId === examId),
    [attempts, examId]
  );

  const inProgress = examAttempts.find((a) => a.status === 'in_progress');
  const completed = examAttempts.filter((a) => a.status === 'completed');

  if (isLoadingLocal && !exam) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 space-y-4">
        <div className="h-10 w-56 animate-pulse rounded-lg bg-[var(--bg-surface)]" />
        <div className="h-80 animate-pulse rounded-2xl studio-card" />
      </main>
    );
  }

  if (!exam) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <h1 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
          Exam not found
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

  const effectiveCount = Math.max(1, Math.min(totalAvailable, questionCount || totalAvailable));
  const autoPaceMinutes = Math.max(1, Math.round((effectiveCount * 42) / 60));

  const resolvedTimeLimitSeconds = (): number | null => {
    if (timerPreset === 'untimed') return null;
    if (timerPreset === 'auto') return autoPaceMinutes * 60;
    if (timerPreset === 'custom') {
      const mins = Math.max(1, Math.min(180, parseInt(customMinutes, 10) || 30));
      return mins * 60;
    }
    return timerPreset * 60;
  };

  const handleModeSwitch = (nextMode: ExamMode) => {
    setMode(nextMode);
    if (nextMode === 'exam') {
      setCheckTiming('end');
      if (timerPreset === 'untimed') {
        setTimerPreset('auto');
      }
    } else {
      setCheckTiming('immediate');
      setTimerPreset('untimed');
    }
  };

  const handleSelectCountPreset = (count: number) => {
    const clamped = Math.max(1, Math.min(totalAvailable, count));
    setQuestionCount(clamped);
    setCustomCountInput(String(clamped));
  };

  const handleCustomCountChange = (val: string) => {
    setCustomCountInput(val);
    const parsed = parseInt(val, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      setQuestionCount(Math.min(totalAvailable, parsed));
    }
  };

  const countPresets = [10, 25, 50, 75].filter((n) => n < totalAvailable);

  const handleStart = async () => {
    if (totalAvailable === 0) return;
    setIsStarting(true);
    try {
      const allNumbers = exam.questions.map((q) => q.number);
      const ordered = shuffleQuestions ? shuffleArray(allNumbers) : allNumbers;
      const selectedNumbers = ordered.slice(0, effectiveCount);

      const attempt = await createAttempt(exam, mode, {
        questionNumbers: selectedNumbers,
        checkTiming,
        timeLimitSeconds: resolvedTimeLimitSeconds(),
      });
      router.push(`/attempt/${attempt.id}`);
    } finally {
      setIsStarting(false);
    }
  };

  const activeTimeSeconds = resolvedTimeLimitSeconds();

  const optionBtn = (active: boolean) =>
    `rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
      active
        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
    }`;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 pb-20 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Practice</span>
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            {exam.title}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-muted)]">
            <span className="font-medium text-[var(--accent-text)]">{exam.cluster}</span>
            {exam.testCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{exam.testCode}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{totalAvailable} Qs</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{exam.parseReport.matchedKeyCount} keys</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!exam.isBuiltIn && (
            <Link
              href={`/exam/${encodeURIComponent(exam.id)}/review`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Review</span>
            </Link>
          )}
          <Link
            href={`/exam/${encodeURIComponent(exam.id)}/questions`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Bank</span>
          </Link>
        </div>
      </div>

      {/* Warning if needs review */}
      {exam.needsReview && (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{exam.parseReport.flaggedCount} questions flagged for extraction review</span>
          </div>
          <Link
            href={`/exam/${encodeURIComponent(exam.id)}/review`}
            className="shrink-0 text-xs font-semibold text-amber-800 dark:text-amber-300 underline underline-offset-4"
          >
            Fix now
          </Link>
        </div>
      )}

      {/* Resume Banner */}
      {inProgress && (
        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-sm font-semibold text-[var(--ink-primary)]">
              In-progress {inProgress.mode === 'practice' ? 'practice' : 'exam'}
            </p>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
              {Object.keys(inProgress.answers).length}/{inProgress.questionNumbers.length} answered ·{' '}
              {formatDuration(inProgress.elapsedSeconds)}
            </p>
          </div>
          <Link
            href={`/attempt/${encodeURIComponent(inProgress.id)}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Resume</span>
          </Link>
        </div>
      )}

      {/* Streamlined Configurator */}
      <div className="mt-7 rounded-2xl studio-card p-6 space-y-6">
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">Mode</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleModeSwitch('practice')}
                className={optionBtn(mode === 'practice')}
              >
                Practice
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('exam')}
                className={optionBtn(mode === 'exam')}
              >
                Exam
              </button>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">Check answers</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCheckTiming('immediate')}
                className={optionBtn(checkTiming === 'immediate')}
              >
                Instant
              </button>
              <button
                type="button"
                onClick={() => setCheckTiming('end')}
                className={optionBtn(checkTiming === 'end')}
              >
                At end
              </button>
            </div>
          </div>
        </div>

        {/* Question Count */}
        <div className="border-t border-[var(--border-subtle)] pt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">Questions</p>
            <span className="font-mono text-xs tabular-nums text-[var(--accent-text)]">
              {effectiveCount} / {totalAvailable}
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {countPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleSelectCountPreset(preset)}
                className={`${optionBtn(effectiveCount === preset)} font-mono tabular-nums`}
              >
                {preset}
              </button>
            ))}

            <button
              type="button"
              onClick={() => handleSelectCountPreset(totalAvailable)}
              className={`${optionBtn(effectiveCount === totalAvailable)} font-mono tabular-nums`}
            >
              All ({totalAvailable})
            </button>

            <input
              type="number"
              min={1}
              max={totalAvailable}
              value={customCountInput}
              onChange={(e) => handleCustomCountChange(e.target.value)}
              onBlur={() => setCustomCountInput(String(effectiveCount))}
              aria-label="Custom question count"
              className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2 font-mono text-xs tabular-nums text-[var(--ink-primary)] focus:border-[var(--accent)]"
            />

            <button
              type="button"
              onClick={() => setShuffleQuestions((s) => !s)}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                shuffleQuestions
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Shuffle</span>
            </button>
          </div>
        </div>

        {/* Timer */}
        <div className="border-t border-[var(--border-subtle)] pt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">Timer</p>
            <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
              {activeTimeSeconds !== null ? `${Math.round(activeTimeSeconds / 60)} min` : 'Off'}
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTimerPreset('untimed')}
              className={optionBtn(timerPreset === 'untimed')}
            >
              Off
            </button>
            <button
              type="button"
              onClick={() => setTimerPreset('auto')}
              className={optionBtn(timerPreset === 'auto')}
            >
              DECA pace ({autoPaceMinutes}m)
            </button>
            {[15, 30, 45, 70].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setTimerPreset(mins)}
                className={`${optionBtn(timerPreset === mins)} font-mono tabular-nums`}
              >
                {mins}m
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTimerPreset('custom')}
              className={optionBtn(timerPreset === 'custom')}
            >
              Custom
            </button>
            {timerPreset === 'custom' && (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  aria-label="Custom timer minutes"
                  className="w-16 rounded-lg border border-[var(--accent)] bg-[var(--bg-subtle)] px-2 py-1.5 font-mono text-xs tabular-nums text-[var(--ink-primary)]"
                />
                <span className="text-xs text-[var(--ink-muted)]">m</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-secondary)]">
            <span className="font-mono font-medium text-[var(--ink-primary)]">
              {effectiveCount} Qs
            </span>
            <span aria-hidden="true">·</span>
            <span>{checkTiming === 'immediate' ? 'Instant check' : 'Check at end'}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              {activeTimeSeconds !== null ? `${Math.round(activeTimeSeconds / 60)}m` : 'Untimed'}
            </span>
          </div>

          <button
            type="button"
            disabled={isStarting || totalAvailable === 0}
            onClick={() => void handleStart()}
            className="studio-cta inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Start session</span>
          </button>
        </div>
      </div>

      {/* Past Completed Attempts */}
      {completed.length > 0 && (
        <section className="mt-9">
          <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
            Past sessions
          </h2>
          <div className="mt-3 divide-y divide-[var(--border-subtle)] rounded-xl studio-card overflow-hidden">
            {completed.map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-muted)]">
                  <span className="font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {att.score?.percentage ?? 0}%
                  </span>
                  <span className="font-mono tabular-nums text-[var(--ink-secondary)]">
                    {att.score?.correct}/{att.score?.gradableTotal}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{att.mode === 'practice' ? 'Practice' : 'Exam'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatDuration(att.elapsedSeconds)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRelativeDate(att.completedAtMs ?? att.updatedAtMs)}</span>
                </div>
                <Link
                  href={`/attempt/${encodeURIComponent(att.id)}`}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
                >
                  Review
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
