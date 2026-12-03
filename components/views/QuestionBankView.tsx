'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Eye, EyeOff, Search } from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { ChoiceLetter } from '@/types/deca';

interface QuestionBankViewProps {
  examId: string;
}

const CHOICE_LETTERS: ChoiceLetter[] = ['A', 'B', 'C', 'D'];

export function QuestionBankView({ examId }: QuestionBankViewProps) {
  const { exams, isLoadingLocal } = useStudy();
  const exam = exams.find((e) => e.id === examId);

  const [query, setQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [showKeys, setShowKeys] = useState(true);

  const areas = useMemo(() => {
    if (!exam) return [];
    const set = new Set<string>();
    for (const q of exam.questions) {
      if (q.instructionalArea) set.add(q.instructionalArea);
    }
    return Array.from(set).sort();
  }, [exam]);

  const filtered = useMemo(() => {
    if (!exam) return [];
    const q = query.trim().toLowerCase();
    return exam.questions.filter((item) => {
      if (selectedArea !== 'all' && item.instructionalArea !== selectedArea) return false;
      if (!q) return true;
      return (
        String(item.number) === q ||
        item.prompt.toLowerCase().includes(q) ||
        item.performanceIndicator.toLowerCase().includes(q) ||
        item.instructionalArea.toLowerCase().includes(q)
      );
    });
  }, [exam, query, selectedArea]);

  if (isLoadingLocal && !exam) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 space-y-4">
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
          Practice
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 pb-20 sm:px-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Practice</span>
          </Link>
          <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            {exam.title}
          </h1>
          <p className="mt-1 font-mono text-xs tabular-nums text-[var(--ink-muted)]">
            {exam.questions.length} Qs · {exam.parseReport.matchedKeyCount} keys
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowKeys((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors self-start sm:self-auto cursor-pointer"
        >
          {showKeys ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{showKeys ? 'Hide keys' : 'Show keys'}</span>
        </button>
      </div>

      {/* Search & Area Filter */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search #, text, or PI…"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-10 pr-4 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
          />
        </div>

        {areas.length > 1 && (
          <select
            aria-label="Filter by instructional area"
            value={selectedArea}
            onChange={(e) => setSelectedArea(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent)]"
          >
            <option value="all">All instructional areas</option>
            {areas.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
        )}

        <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)] sm:ml-auto">
          {filtered.length} shown
        </span>
      </div>

      {/* Questions */}
      <div className="mt-6 space-y-4">
        {filtered.length === 0 ? (
          <div className="rounded-2xl studio-card p-10 text-center text-sm text-[var(--ink-muted)]">
            No questions match your search.
          </div>
        ) : (
          filtered.map((q) => (
            <article key={q.number} className="rounded-2xl studio-card p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                <span className="font-mono font-semibold text-[var(--ink-primary)]">#{q.number}</span>
                {q.performanceIndicator && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[var(--accent-text)]">
                      {q.performanceIndicator}
                    </span>
                  </>
                )}
                {q.instructionalArea && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{q.instructionalArea}</span>
                  </>
                )}
              </div>

              <p className="mt-3 text-[15px] font-medium leading-6 text-[var(--ink-primary)]">
                {q.prompt}
              </p>

              <div className="mt-4 grid gap-2">
                {CHOICE_LETTERS.map((letter) => {
                  const text = q.choices[letter];
                  if (!text) return null;
                  const highlight = showKeys && q.correctAnswer === letter;
                  return (
                    <div
                      key={letter}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                        highlight
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        <span className="mt-0.5 font-mono text-xs font-semibold opacity-75">
                          {letter}
                        </span>
                        <span>{text}</span>
                      </span>
                      {highlight && (
                        <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </div>
                  );
                })}
              </div>

              {showKeys && q.rationale && (
                <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs leading-6 text-[var(--ink-secondary)]">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {q.correctAnswer ?? '—'}:
                  </span>{' '}
                  {q.rationale}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </main>
  );
}
