'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileUp,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { CheckTiming, DecaExam, ExamMode, ExamQuestion } from '@/types/deca';
import { formatDuration, formatRelativeDate } from '@/lib/analytics';
import { Modal } from '@/components/Modal';

type CategoryFilter = 'all' | 'official' | 'sample' | 'imported';

interface ExamProgress {
  correctCount: number;
  total: number;
  pct: number;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getShortExamLabel(exam: DecaExam): string {
  if (exam.isBuiltIn && exam.year && exam.level) {
    return `${exam.year} ${exam.level}`;
  }
  return exam.title;
}

export function PracticeHubView() {
  const router = useRouter();
  const {
    exams,
    userExams,
    attempts,
    statistics,
    isLoadingLocal,
    createAttempt,
    createCustomAttempt,
    deleteExam,
  } = useStudy();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hasInitializedSelection, setHasInitializedSelection] = useState(false);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [topicsOpen, setTopicsOpen] = useState(false);

  const [mode, setMode] = useState<ExamMode>('practice');
  const [checkTiming, setCheckTiming] = useState<CheckTiming>('immediate');
  const [questionCount, setQuestionCount] = useState<number>(25);
  const [customCountInput, setCustomCountInput] = useState<string>('25');
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(false);
  const [timerPreset, setTimerPreset] = useState<'untimed' | 'auto' | 'custom' | number>('untimed');
  const [customMinutes, setCustomMinutes] = useState<string>('30');
  const [isStarting, setIsStarting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DecaExam | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!hasInitializedSelection && exams.length > 0) {
      setSelectedIds([exams[0].id]);
      setHasInitializedSelection(true);
    }
  }, [exams, hasInitializedSelection]);

  useEffect(() => {
    if (exams.length === 0) return;
    const valid = new Set(exams.map((e) => e.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [exams]);

  useEffect(() => {
    if (category === 'imported' && userExams.length === 0) {
      setCategory('all');
    }
  }, [category, userExams.length]);

  const progressByExam = useMemo(() => {
    const correctSets = new Map<string, Set<number>>();
    const examById = new Map<string, DecaExam>();
    const examIdByLabel = new Map<string, string>();
    const questionKeyByExam = new Map<string, Map<number, string | null>>();

    for (const exam of exams) {
      correctSets.set(exam.id, new Set<number>());
      examById.set(exam.id, exam);
      examIdByLabel.set(getShortExamLabel(exam), exam.id);
      examIdByLabel.set(exam.title, exam.id);
      const qMap = new Map<number, string | null>();
      for (const q of exam.questions) {
        qMap.set(q.number, q.correctAnswer);
      }
      questionKeyByExam.set(exam.id, qMap);
    }

    for (const attempt of attempts) {
      if (attempt.status !== 'completed') continue;

      if (attempt.isMixed && attempt.customQuestions && attempt.customQuestions.length > 0) {
        for (const q of attempt.customQuestions) {
          if (!q.correctAnswer) continue;
          const chosen = attempt.answers[String(q.number)];
          if (chosen !== q.correctAnswer) continue;

          const sourceId =
            (q.originExamId && examById.has(q.originExamId) ? q.originExamId : undefined) ||
            (q.originExamTitle ? examIdByLabel.get(q.originExamTitle) : undefined);

          if (sourceId) {
            const set = correctSets.get(sourceId);
            if (set) set.add(q.originNumber ?? q.number);
          }
        }
      } else {
        const set = correctSets.get(attempt.examId);
        const qMap = questionKeyByExam.get(attempt.examId);
        if (!set || !qMap) continue;

        for (const num of attempt.questionNumbers) {
          const correctAns = qMap.get(num);
          if (correctAns && attempt.answers[String(num)] === correctAns) {
            set.add(num);
          }
        }
      }
    }

    const result = new Map<string, ExamProgress>();
    for (const exam of exams) {
      const total = exam.questions.length;
      const correctCount = Math.min(total, correctSets.get(exam.id)?.size ?? 0);
      const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
      result.set(exam.id, { correctCount, total, pct });
    }
    return result;
  }, [exams, attempts]);

  const activeAttempt = useMemo(
    () => attempts.find((a) => a.status === 'in_progress'),
    [attempts]
  );

  const recentCompleted = useMemo(
    () => attempts.filter((a) => a.status === 'completed').slice(0, 4),
    [attempts]
  );

  const visibleExams = useMemo(() => {
    return exams.filter((exam) => {
      if (category === 'imported') return !exam.isBuiltIn;
      if (category === 'official') {
        return (
          exam.isBuiltIn &&
          (exam.level === 'ICDC' || exam.level === 'State' || exam.level === 'District')
        );
      }
      if (category === 'sample') return exam.isBuiltIn && exam.level === 'Sample';
      return true;
    });
  }, [exams, category]);

  const selectedExams = useMemo(() => {
    const set = new Set(selectedIds);
    return exams.filter((e) => set.has(e.id));
  }, [exams, selectedIds]);

  const areaCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const exam of selectedExams) {
      for (const q of exam.questions) {
        const area = q.instructionalArea || 'General';
        counts.set(area, (counts.get(area) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [selectedExams]);

  useEffect(() => {
    const available = new Set(areaCounts.map(([area]) => area));
    setSelectedAreas((prev) => {
      const next = prev.filter((a) => available.has(a));
      return next.length === prev.length ? prev : next;
    });
  }, [areaCounts]);

  const questionPool = useMemo(() => {
    const areaFilter = selectedAreas.length > 0 ? new Set(selectedAreas) : null;
    const pool: Array<{ exam: DecaExam; question: ExamQuestion }> = [];
    for (const exam of selectedExams) {
      for (const q of exam.questions) {
        const area = q.instructionalArea || 'General';
        if (areaFilter && !areaFilter.has(area)) continue;
        pool.push({ exam, question: q });
      }
    }
    return pool;
  }, [selectedExams, selectedAreas]);

  const totalPoolSize = questionPool.length;
  const maxSelectableCount = Math.min(totalPoolSize, 250);
  const effectiveCount =
    maxSelectableCount > 0 ? Math.max(1, Math.min(maxSelectableCount, questionCount || 25)) : 0;

  useEffect(() => {
    if (maxSelectableCount > 0 && questionCount > maxSelectableCount) {
      setQuestionCount(maxSelectableCount);
      setCustomCountInput(String(maxSelectableCount));
    }
  }, [maxSelectableCount, questionCount]);

  const isMultiTest = selectedExams.length > 1;
  const effectiveShuffle = shuffleQuestions || isMultiTest;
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

  const activeTimeSeconds = resolvedTimeLimitSeconds();

  const toggleExam = (examId: string) => {
    setSelectedIds((prev) =>
      prev.includes(examId) ? prev.filter((id) => id !== examId) : [...prev, examId]
    );
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const merged = new Set([...prev, ...visibleExams.map((e) => e.id)]);
      return Array.from(merged);
    });
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const toggleArea = (area: string) => {
    setSelectedAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    );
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
    if (maxSelectableCount === 0) return;
    const clamped = Math.max(1, Math.min(maxSelectableCount, count));
    setQuestionCount(clamped);
    setCustomCountInput(String(clamped));
  };

  const handleCustomCountChange = (val: string) => {
    setCustomCountInput(val);
    const parsed = parseInt(val, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && maxSelectableCount > 0) {
      setQuestionCount(Math.min(maxSelectableCount, parsed));
    }
  };

  const handleStart = async () => {
    if (effectiveCount === 0 || selectedExams.length === 0) return;
    setIsStarting(true);
    try {
      const timeLimit = resolvedTimeLimitSeconds();

      if (selectedExams.length === 1 && selectedAreas.length === 0) {
        const exam = selectedExams[0];
        const allNums = exam.questions.map((q) => q.number);
        const ordered = effectiveShuffle ? shuffleArray(allNums) : allNums;
        const pickedNums = ordered.slice(0, effectiveCount);

        const attempt = await createAttempt(exam, mode, {
          questionNumbers: pickedNums,
          checkTiming,
          timeLimitSeconds: timeLimit,
        });
        router.push(`/attempt/${attempt.id}`);
        return;
      }

      const orderedPool = effectiveShuffle ? shuffleArray(questionPool) : questionPool;
      const pickedQuestions: ExamQuestion[] = orderedPool
        .slice(0, effectiveCount)
        .map(({ exam, question }) => ({
          ...question,
          originExamId: exam.id,
          originExamTitle: getShortExamLabel(exam),
          originNumber: question.number,
        }));

      const title =
        selectedExams.length === 1
          ? `${getShortExamLabel(selectedExams[0])} · ${
              selectedAreas.length === 1 ? selectedAreas[0] : `${selectedAreas.length} areas`
            }`
          : selectedExams.length === exams.length
          ? `All ${exams.length} Finance Tests`
          : `${selectedExams.length} Selected Tests`;

      const attempt = await createCustomAttempt({
        title,
        questions: pickedQuestions,
        mode,
        checkTiming,
        timeLimitSeconds: timeLimit,
      });
      router.push(`/attempt/${attempt.id}`);
    } finally {
      setIsStarting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteExam(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const totalQuestionsBank = useMemo(
    () => exams.reduce((sum, e) => sum + e.questions.length, 0),
    [exams]
  );

  const countPresets = [10, 25, 50, 100].filter((n) => n < maxSelectableCount);

  const segBtn = (active: boolean) =>
    `rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
      active
        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
    }`;

  const chipBtn = (active: boolean) =>
    `rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
      active
        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
    }`;

  const categoryTabs: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: `All (${exams.length})` },
    { id: 'official', label: 'ICDC & State' },
    { id: 'sample', label: 'Sample' },
    ...(userExams.length > 0
      ? [{ id: 'imported' as const, label: `Imported (${userExams.length})` }]
      : []),
  ];

  const selectionSummaryTitle =
    selectedExams.length === 0
      ? 'No tests selected'
      : selectedExams.length === 1
      ? getShortExamLabel(selectedExams[0])
      : selectedExams.length === exams.length
      ? `All ${exams.length} tests`
      : `${selectedExams.length} tests selected`;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 pb-20 sm:px-6 sm:py-10">
      {/* Focused Hero & Workspace Utility Bar */}
      <section className="flex flex-col gap-5 border-b border-[var(--border-subtle)] pb-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl">
            Train with precision for DECA exams.
          </h1>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
            Select official cluster tests or import your own practice PDFs for deterministic
            grading and Performance Indicator mastery tracking.
          </p>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
            <span>
              {isLoadingLocal
                ? 'Loading library…'
                : `${exams.length} tests`}
            </span>
            {!isLoadingLocal && (
              <>
                <span aria-hidden="true">·</span>
                <span>{totalQuestionsBank.toLocaleString()} questions</span>
                {statistics.overallAccuracy !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {statistics.overallAccuracy}% accuracy
                    </span>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {activeAttempt ? (
            <Link
              href={`/attempt/${activeAttempt.id}`}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0" />
              <span className="max-w-[160px] truncate">Resume {activeAttempt.examTitle}</span>
              <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                {Object.keys(activeAttempt.answers).length}/{activeAttempt.questionNumbers.length}
              </span>
            </Link>
          ) : (
            <Link
              href="/upload"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
            >
              <FileUp className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>Import PDF</span>
            </Link>
          )}
        </div>
      </section>

      {/* Main Split Workspace: Test Picker + Sticky Session Setup */}
      <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1fr)_364px] lg:items-start">
        {/* LEFT: Test Picker */}
        <section aria-label="Test picker" className="min-w-0 space-y-5">
          {/* Picker Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter tests"
              className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1"
            >
              {categoryTabs.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={selectAllVisible}
                className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Select all
              </button>
              {selectedIds.length > 0 && (
                <>
                  <span className="text-[var(--border-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Tests Grid */}
          {isLoadingLocal ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-[96px] animate-pulse rounded-xl studio-card"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {visibleExams.map((exam) => {
                const isSelected = selectedIds.includes(exam.id);
                const shortLabel = getShortExamLabel(exam);
                const progress = progressByExam.get(exam.id) ?? {
                  correctCount: 0,
                  total: exam.questions.length,
                  pct: 0,
                };
                const isMastered = progress.total > 0 && progress.correctCount >= progress.total;

                return (
                  <div
                    key={exam.id}
                    onClick={() => toggleExam(exam.id)}
                    role="checkbox"
                    aria-checked={isSelected}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleExam(exam.id);
                      }
                    }}
                    className={`group relative flex flex-col justify-between rounded-xl border px-4 py-3.5 text-left transition-all duration-150 cursor-pointer select-none ${
                      isSelected
                        ? 'studio-selected'
                        : 'studio-card hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 grid h-4.5 w-4.5 shrink-0 place-items-center rounded-[5px] border transition-colors ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                              : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-transparent'
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[2.75]" />
                        </span>

                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-semibold text-[var(--ink-primary)]">
                            {shortLabel}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--ink-muted)]">
                            <span className="font-mono">{exam.testCode || exam.cluster}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{exam.questions.length} Qs</span>
                          </div>
                        </div>
                      </div>

                      {/* Subtle per-test utility buttons */}
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          href={`/exam/${encodeURIComponent(exam.id)}/questions`}
                          title="Browse question bank"
                          aria-label={`Browse questions in ${shortLabel}`}
                          className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-muted)] opacity-75 hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] hover:opacity-100 transition-colors"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                        </Link>
                        {!exam.isBuiltIn && (
                          <>
                            <Link
                              href={`/exam/${encodeURIComponent(exam.id)}/review`}
                              title="Review extraction"
                              aria-label={`Review extraction for ${shortLabel}`}
                              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-muted)] opacity-75 hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] hover:opacity-100 transition-colors"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(exam)}
                              title="Delete imported exam"
                              aria-label={`Delete ${shortLabel}`}
                              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-muted)] opacity-75 hover:bg-[var(--bg-surface)] hover:text-rose-600 dark:hover:text-rose-400 hover:opacity-100 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Per-Exam Mastery Bar */}
                    <div
                      className="mt-3.5 flex items-center gap-2.5 pl-[30px]"
                      title={`${progress.correctCount} of ${progress.total} questions answered correctly`}
                    >
                      <div
                        role="progressbar"
                        aria-valuenow={progress.correctCount}
                        aria-valuemin={0}
                        aria-valuemax={progress.total}
                        aria-label={`${shortLabel}: ${progress.correctCount} of ${progress.total} answered correctly`}
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--track-bg)]"
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isMastered
                              ? 'bg-emerald-500 dark:bg-emerald-400'
                              : 'bg-[var(--accent)]'
                          }`}
                          style={{ width: `${progress.pct}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          isMastered
                            ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                            : progress.correctCount > 0
                            ? 'font-medium text-[var(--accent-text)]'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {progress.correctCount}/{progress.total}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Collapsible Instructional Area Filter */}
          {selectedExams.length > 0 && areaCounts.length > 1 && (
            <div className="rounded-xl studio-card overflow-hidden">
              <button
                type="button"
                onClick={() => setTopicsOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer hover:bg-[var(--bg-subtle)]/60 transition-colors"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    Instructional areas
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    {selectedAreas.length === 0
                      ? `All (${areaCounts.length})`
                      : `${selectedAreas.length} selected`}
                  </span>
                </div>
                {topicsOpen ? (
                  <ChevronUp className="h-4 w-4 text-[var(--ink-muted)]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" />
                )}
              </button>

              <AnimatePresence initial={false}>
                {topicsOpen && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="border-t border-[var(--border-subtle)] px-4 py-3.5"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedAreas([])}
                        className={chipBtn(selectedAreas.length === 0)}
                      >
                        All areas
                      </button>
                      {areaCounts.map(([area, count]) => {
                        const active = selectedAreas.includes(area);
                        return (
                          <button
                            key={area}
                            type="button"
                            onClick={() => toggleArea(area)}
                            className={chipBtn(active)}
                          >
                            <span>{area}</span>
                            <span className="ml-1.5 font-mono text-[11px] opacity-70 tabular-nums">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Recent Completed Sessions */}
          {recentCompleted.length > 0 && (
            <div className="pt-2">
              <div className="flex items-center justify-between pb-2.5">
                <h2 className="text-xs font-semibold text-[var(--ink-muted)]">Recent sessions</h2>
                <Link
                  href="/statistics"
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline"
                >
                  View all stats
                </Link>
              </div>
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl studio-card overflow-hidden">
                {recentCompleted.map((att) => (
                  <Link
                    key={att.id}
                    href={`/attempt/${encodeURIComponent(att.id)}`}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                        {att.examTitle}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                        {att.mode === 'practice' ? 'Practice' : 'Exam'} ·{' '}
                        {formatDuration(att.elapsedSeconds)} ·{' '}
                        {formatRelativeDate(att.completedAtMs ?? att.updatedAtMs)}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                      {att.score?.percentage ?? 0}%
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Sticky Session Studio */}
        <aside className="lg:sticky lg:top-20">
          <div className="rounded-2xl studio-card p-5 sm:p-6 space-y-5">
            {/* Selection Summary */}
            <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <p className="truncate font-display text-sm font-semibold text-[var(--ink-primary)]">
                {selectionSummaryTitle}
              </p>
              <span className="font-mono text-xs tabular-nums text-[var(--accent-text)] shrink-0">
                {totalPoolSize.toLocaleString()} Qs
              </span>
            </div>

            {/* Mode */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--ink-secondary)]">Mode</p>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('practice')}
                  className={segBtn(mode === 'practice')}
                >
                  Practice
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('exam')}
                  className={segBtn(mode === 'exam')}
                >
                  Exam
                </button>
              </div>
            </div>

            {/* Check answers */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--ink-secondary)]">Check answers</p>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => setCheckTiming('immediate')}
                  className={segBtn(checkTiming === 'immediate')}
                >
                  Instant
                </button>
                <button
                  type="button"
                  onClick={() => setCheckTiming('end')}
                  className={segBtn(checkTiming === 'end')}
                >
                  At end
                </button>
              </div>
            </div>

            {/* Question Count */}
            <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Questions</p>
                <span className="font-mono text-xs tabular-nums text-[var(--ink-primary)]">
                  {effectiveCount}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {countPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={maxSelectableCount === 0}
                    onClick={() => handleSelectCountPreset(preset)}
                    className={`${chipBtn(effectiveCount === preset)} font-mono tabular-nums`}
                  >
                    {preset}
                  </button>
                ))}
                {maxSelectableCount > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSelectCountPreset(maxSelectableCount)}
                    className={`${chipBtn(
                      effectiveCount === maxSelectableCount
                    )} font-mono tabular-nums`}
                  >
                    {maxSelectableCount === totalPoolSize
                      ? `All (${maxSelectableCount})`
                      : `Max (${maxSelectableCount})`}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, maxSelectableCount)}
                  disabled={maxSelectableCount === 0}
                  value={customCountInput}
                  onChange={(e) => handleCustomCountChange(e.target.value)}
                  onBlur={() => {
                    if (effectiveCount > 0) setCustomCountInput(String(effectiveCount));
                  }}
                  aria-label="Custom question count"
                  className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[var(--ink-primary)] focus:border-[var(--accent)] disabled:opacity-40"
                />
                <button
                  type="button"
                  onClick={() => !isMultiTest && setShuffleQuestions((s) => !s)}
                  disabled={isMultiTest}
                  title={
                    isMultiTest
                      ? 'Automatically shuffled across multiple tests'
                      : 'Shuffle question order'
                  }
                  className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:cursor-default ${
                    effectiveShuffle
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
            <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--ink-secondary)]">Timer</p>
                <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                  <Clock className="h-3 w-3" />
                  {activeTimeSeconds !== null ? `${Math.round(activeTimeSeconds / 60)}m` : 'Off'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTimerPreset('untimed')}
                  className={chipBtn(timerPreset === 'untimed')}
                >
                  Off
                </button>
                <button
                  type="button"
                  onClick={() => setTimerPreset('auto')}
                  className={chipBtn(timerPreset === 'auto')}
                >
                  Pace ({autoPaceMinutes}m)
                </button>
                {[15, 30, 45, 70].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setTimerPreset(mins)}
                    className={`${chipBtn(timerPreset === mins)} font-mono tabular-nums`}
                  >
                    {mins}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTimerPreset('custom')}
                  className={chipBtn(timerPreset === 'custom')}
                >
                  Custom
                </button>
              </div>

              {timerPreset === 'custom' && (
                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    aria-label="Custom timer minutes"
                    className="w-20 rounded-lg border border-[var(--accent)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[var(--ink-primary)]"
                  />
                  <span className="text-xs text-[var(--ink-muted)]">minutes</span>
                </div>
              )}
            </div>

            {/* Start CTA */}
            <button
              type="button"
              disabled={isStarting || effectiveCount === 0}
              onClick={() => void handleStart()}
              className="studio-cta flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-5 py-3 font-display text-sm font-semibold text-white transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.99]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{mode === 'exam' ? 'Start exam' : 'Start practice'}</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Delete Modal for user-uploaded PDFs */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete imported exam"
        description={
          deleteTarget ? `Delete "${deleteTarget.title}" and its saved sessions?` : undefined
        }
        onClose={() => setDeleteTarget(null)}
      >
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => void handleDeleteConfirm()}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors disabled:opacity-50 cursor-pointer"
          >
            Delete
          </button>
        </div>
      </Modal>
    </main>
  );
}
