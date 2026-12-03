'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, Save, Search } from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { ChoiceLetter, ExamQuestion, getInstructionalAreaName } from '@/types/deca';
import { computeQuestionFlags, doesExamNeedReview } from '@/lib/analytics';

interface ExtractionReviewViewProps {
  examId: string;
}

type ReviewFilter = 'flagged' | 'missing_key' | 'all';
const CHOICE_LETTERS: ChoiceLetter[] = ['A', 'B', 'C', 'D'];

export function ExtractionReviewView({ examId }: ExtractionReviewViewProps) {
  const { exams, saveExam, showToast, isLoadingLocal } = useStudy();
  const exam = exams.find((e) => e.id === examId);

  const [questions, setQuestions] = useState<ExamQuestion[]>(() => exam?.questions ?? []);
  const [filter, setFilter] = useState<ReviewFilter>(() =>
    exam?.needsReview ? 'flagged' : 'all'
  );
  const [search, setSearch] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const hydratedExamIdRef = useRef<string | null>(exam ? exam.id : null);

  useEffect(() => {
    if (!exam) return;
    if (hydratedExamIdRef.current !== exam.id) {
      hydratedExamIdRef.current = exam.id;
      setQuestions(exam.questions);
      setFilter(exam.needsReview ? 'flagged' : 'all');
      setIsDirty(false);
    }
  }, [exam]);

  const flaggedQuestions = useMemo(
    () =>
      questions.filter(
        (q) =>
          q.flags.includes('missing_key') ||
          q.flags.includes('incomplete_choices') ||
          q.flags.includes('uncertain_text')
      ),
    [questions]
  );

  const missingKeyQuestions = useMemo(
    () => questions.filter((q) => q.correctAnswer === null),
    [questions]
  );

  const visibleQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions.filter((item) => {
      if (filter === 'flagged') {
        const isFlagged =
          item.flags.includes('missing_key') ||
          item.flags.includes('incomplete_choices') ||
          item.flags.includes('uncertain_text');
        if (!isFlagged) return false;
      } else if (filter === 'missing_key' && item.correctAnswer !== null) {
        return false;
      }

      if (!q) return true;
      return (
        String(item.number) === q ||
        item.prompt.toLowerCase().includes(q) ||
        item.performanceIndicator.toLowerCase().includes(q)
      );
    });
  }, [questions, filter, search]);

  if (isLoadingLocal && !exam) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 space-y-4">
        <div className="h-10 w-56 animate-pulse rounded-lg bg-[var(--bg-surface)]" />
        <div className="h-64 animate-pulse rounded-2xl studio-card" />
      </main>
    );
  }

  if (!exam) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
          Exam not found
        </h1>
        <Link
          href="/"
          className="mt-5 inline-flex items-center rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          Back to practice
        </Link>
      </main>
    );
  }

  if (exam.isBuiltIn) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
          {exam.title}
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-secondary)]">
          Built-in tests are already verified and read-only.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <Link
            href={`/exam/${encodeURIComponent(exam.id)}/questions`}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            Browse questions
          </Link>
          <Link
            href="/"
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Back to practice
          </Link>
        </div>
      </main>
    );
  }

  const updateItem = (number: number, updater: (prev: ExamQuestion) => ExamQuestion) => {
    setIsDirty(true);
    setQuestions((prev) =>
      prev.map((item) => {
        if (item.number !== number) return item;
        const next = updater(item);
        return {
          ...next,
          instructionalArea: next.performanceIndicator
            ? getInstructionalAreaName(next.performanceIndicator)
            : '',
          flags: computeQuestionFlags(next),
        };
      })
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const matchedKeyCount = questions.filter((q) => q.correctAnswer !== null).length;
      const piDetectedCount = questions.filter(
        (q) => q.performanceIndicator.trim().length > 0
      ).length;
      const flaggedCount = questions.filter(
        (q) =>
          q.flags.includes('missing_key') ||
          q.flags.includes('incomplete_choices') ||
          q.flags.includes('uncertain_text')
      ).length;

      await saveExam({
        ...exam,
        questions,
        needsReview: doesExamNeedReview(questions),
        parseReport: {
          ...exam.parseReport,
          questionCount: questions.length,
          matchedKeyCount,
          piDetectedCount,
          flaggedCount,
        },
      });
      setIsDirty(false);
      showToast('Changes saved', 'success');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 pb-20 sm:px-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href={`/exam/${encodeURIComponent(exam.id)}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{exam.title}</span>
          </Link>
          <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Review extraction
          </h1>
        </div>

        <button
          type="button"
          disabled={!isDirty || isSaving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 font-display text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-40 self-start sm:self-auto cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{isSaving ? 'Saving…' : 'Save changes'}</span>
        </button>
      </div>

      {/* Filter & Search */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1 self-start">
          {(
            [
              { id: 'flagged', label: `Flagged (${flaggedQuestions.length})` },
              { id: 'missing_key', label: `No key (${missingKeyQuestions.length})` },
              { id: 'all', label: `All (${questions.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by # or text…"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pl-9 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
          />
        </div>
      </div>

      {/* Editor List */}
      <div className="mt-6 space-y-5">
        {visibleQuestions.length === 0 ? (
          <div className="rounded-2xl studio-card px-6 py-12 text-center">
            <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Check className="h-5 w-5" />
            </div>
            <p className="mt-3 font-display text-sm font-semibold text-[var(--ink-primary)]">
              All clear
            </p>
          </div>
        ) : (
          visibleQuestions.map((q) => {
            const hasAttention =
              q.flags.includes('missing_key') ||
              q.flags.includes('incomplete_choices') ||
              q.flags.includes('uncertain_text');

            return (
              <div key={q.number} className="rounded-2xl studio-card p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[var(--ink-primary)]">
                      #{q.number}
                    </span>
                    {hasAttention && (
                      <>
                        <span aria-hidden="true" className="text-[var(--ink-muted)]">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {q.flags
                            .filter((f) => f !== 'missing_pi')
                            .map((f) => f.replace('_', ' '))
                            .join(', ')}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Key Selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="mr-1 text-xs text-[var(--ink-muted)]">Key</span>
                    {CHOICE_LETTERS.map((letter) => {
                      const active = q.correctAnswer === letter;
                      return (
                        <button
                          key={letter}
                          type="button"
                          onClick={() =>
                            updateItem(q.number, (prev) => ({ ...prev, correctAnswer: letter }))
                          }
                          className={`grid h-7 w-7 place-items-center rounded-md border font-mono text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {letter}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        updateItem(q.number, (prev) => ({ ...prev, correctAnswer: null }))
                      }
                      className={`rounded-md border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                        q.correctAnswer === null
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      None
                    </button>
                  </div>
                </div>

                {/* Stem */}
                <div className="mt-4">
                  <label className="block text-xs text-[var(--ink-secondary)]">Prompt</label>
                  <textarea
                    rows={2}
                    value={q.prompt}
                    onChange={(e) =>
                      updateItem(q.number, (prev) => ({ ...prev, prompt: e.target.value }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent)]"
                  />
                </div>

                {/* Choices */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {CHOICE_LETTERS.map((letter) => (
                    <div key={letter}>
                      <label className="block font-mono text-xs text-[var(--ink-muted)]">
                        {letter}
                      </label>
                      <input
                        type="text"
                        value={q.choices[letter]}
                        onChange={(e) =>
                          updateItem(q.number, (prev) => ({
                            ...prev,
                            choices: { ...prev.choices, [letter]: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent)]"
                      />
                    </div>
                  ))}
                </div>

                {/* PI & Rationale */}
                <div className="mt-4 grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-[var(--ink-secondary)]">PI</label>
                    <input
                      type="text"
                      value={q.performanceIndicator}
                      placeholder="CO:031"
                      onChange={(e) =>
                        updateItem(q.number, (prev) => ({
                          ...prev,
                          performanceIndicator: e.target.value.toUpperCase().slice(0, 12),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="sm:col-span-9">
                    <label className="block text-xs text-[var(--ink-secondary)]">Rationale</label>
                    <input
                      type="text"
                      value={q.rationale}
                      placeholder="Explanation…"
                      onChange={(e) =>
                        updateItem(q.number, (prev) => ({ ...prev, rationale: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
