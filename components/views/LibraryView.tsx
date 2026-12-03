'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BookOpen,
  FileUp,
  Pencil,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { DecaExam } from '@/types/deca';
import { formatRelativeDate } from '@/lib/analytics';
import { Modal } from '@/components/Modal';

type FilterMode = 'all' | 'ready' | 'needs_review' | 'in_progress';

export function LibraryView() {
  const { exams, attempts, renameExam, deleteExam, isLoadingLocal } = useStudy();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [renameTarget, setRenameTarget] = useState<DecaExam | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DecaExam | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const inProgressByExam = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of attempts) {
      if (a.status === 'in_progress' && !map.has(a.examId)) {
        map.set(a.examId, a.id);
      }
    }
    return map;
  }, [attempts]);

  const lastScoreByExam = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of attempts) {
      if (a.status === 'completed' && a.score && !map.has(a.examId)) {
        map.set(a.examId, a.score.percentage);
      }
    }
    return map;
  }, [attempts]);

  const filteredExams = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exams.filter((exam) => {
      if (filter === 'ready' && exam.needsReview) return false;
      if (filter === 'needs_review' && !exam.needsReview) return false;
      if (filter === 'in_progress' && !inProgressByExam.has(exam.id)) return false;

      if (!q) return true;
      return (
        exam.title.toLowerCase().includes(q) ||
        exam.filename.toLowerCase().includes(q) ||
        exam.testCode.toLowerCase().includes(q) ||
        exam.cluster.toLowerCase().includes(q)
      );
    });
  }, [exams, filter, query, inProgressByExam]);

  const openRename = (exam: DecaExam) => {
    setRenameTarget(exam);
    setRenameInput(exam.title);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameInput.trim()) return;
    setIsBusy(true);
    try {
      await renameExam(renameTarget.id, renameInput);
      setRenameTarget(null);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsBusy(true);
    try {
      await deleteExam(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setIsBusy(false);
    }
  };

  const filterTabs: Array<{ id: FilterMode; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'ready', label: 'Ready' },
    { id: 'needs_review', label: 'Review' },
    { id: 'in_progress', label: 'Active' },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 pb-20 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            Exam library
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
            Browse built-in DECA tests and manage your imported PDFs.
          </p>
        </div>
        <Link
          href="/upload"
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0"
        >
          <FileUp className="h-4 w-4" />
          <span>Import PDF</span>
        </Link>
      </div>

      {exams.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search exams by title, code, or cluster…"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-10 pr-4 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
            />
          </div>

          <div
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1 self-start"
            role="tablist"
            aria-label="Filter exams"
          >
            {filterTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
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
        </div>
      )}

      <div className="mt-6">
        {isLoadingLocal ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-20 animate-pulse rounded-xl studio-card" />
            ))}
          </div>
        ) : exams.length === 0 ? (
          <div className="rounded-2xl studio-card px-6 py-16 text-center">
            <p className="font-display text-base font-semibold text-[var(--ink-primary)]">
              No exams yet
            </p>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
              Import a DECA practice PDF to build your library.
            </p>
            <Link
              href="/upload"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors"
            >
              Import PDF
            </Link>
          </div>
        ) : filteredExams.length === 0 ? (
          <div className="rounded-2xl studio-card px-6 py-14 text-center">
            <p className="text-sm text-[var(--ink-secondary)]">No matching exams.</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
              className="mt-3 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-2xl studio-card overflow-hidden">
            {filteredExams.map((exam) => {
              const inProgressId = inProgressByExam.get(exam.id);
              const lastScore = lastScoreByExam.get(exam.id);

              return (
                <div
                  key={exam.id}
                  className="flex flex-col gap-4 p-5 hover:bg-[var(--bg-subtle)]/40 transition-colors lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-[15px] font-semibold text-[var(--ink-primary)]">
                      {exam.title}
                    </h2>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-muted)]">
                      <span className="text-[var(--ink-secondary)]">{exam.cluster}</span>
                      {exam.testCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{exam.testCode}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{exam.questions.length} Qs</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {exam.parseReport.matchedKeyCount}/{exam.questions.length} keys
                      </span>
                      {lastScore !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {lastScore}% latest
                          </span>
                        </>
                      )}
                      {exam.needsReview && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-3 w-3" />
                            Needs review
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(exam.updatedAtMs)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {inProgressId ? (
                      <Link
                        href={`/attempt/${encodeURIComponent(inProgressId)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Resume</span>
                      </Link>
                    ) : (
                      <Link
                        href={`/exam/${encodeURIComponent(exam.id)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Configure</span>
                      </Link>
                    )}

                    {!exam.isBuiltIn && (
                      <Link
                        href={`/exam/${encodeURIComponent(exam.id)}/review`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Review</span>
                      </Link>
                    )}

                    <Link
                      href={`/exam/${encodeURIComponent(exam.id)}/questions`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Bank</span>
                    </Link>

                    {!exam.isBuiltIn && (
                      <>
                        <button
                          type="button"
                          onClick={() => openRename(exam)}
                          aria-label={`Rename ${exam.title}`}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exam)}
                          aria-label={`Delete ${exam.title}`}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rename Modal */}
      <Modal
        open={Boolean(renameTarget)}
        title="Rename exam"
        onClose={() => setRenameTarget(null)}
      >
        <form onSubmit={handleRenameSubmit}>
          <label
            htmlFor="rename-exam-input"
            className="block text-xs font-medium text-[var(--ink-secondary)]"
          >
            Title
          </label>
          <input
            id="rename-exam-input"
            type="text"
            value={renameInput}
            onChange={(e) => setRenameInput(e.target.value)}
            maxLength={200}
            autoFocus
            className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:border-[var(--accent)]"
          />
          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy || !renameInput.trim()}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50 cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete exam"
        description={
          deleteTarget ? `Delete "${deleteTarget.title}" and its sessions?` : undefined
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
            disabled={isBusy}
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
