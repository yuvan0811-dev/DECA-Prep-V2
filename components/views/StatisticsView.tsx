'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Play, Search } from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { formatRelativeDate } from '@/lib/analytics';
import { ExamQuestion } from '@/types/deca';
import { PiProgressDashboard } from '@/components/views/PiProgressDashboard';

export function StatisticsView() {
  const router = useRouter();
  const { exams, statistics, isLoadingLocal, createCustomAttempt, showToast } = useStudy();
  const [piFilter, setPiFilter] = useState<'weak' | 'all'>('weak');
  const [piSearch, setPiSearch] = useState('');
  const [selectedAreaPrefix, setSelectedAreaPrefix] = useState<string | null>(null);
  const [isStartingDrill, setIsStartingDrill] = useState(false);

  const weakPiCodes = useMemo(
    () => new Set(statistics.weakPIs.filter((p) => p.missed > 0).map((p) => p.code)),
    [statistics.weakPIs]
  );

  const displayedPIs = useMemo(() => {
    let base =
      piFilter === 'weak'
        ? statistics.weakPIs.filter((p) => p.missed > 0)
        : statistics.weakPIs;
    if (selectedAreaPrefix) {
      base = base.filter((pi) => pi.code.split(':')[0] === selectedAreaPrefix);
    }
    const q = piSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (pi) => pi.code.toLowerCase().includes(q) || pi.area.toLowerCase().includes(q)
    );
  }, [statistics.weakPIs, piFilter, piSearch, selectedAreaPrefix]);

  const handleDrillWeakPIs = async () => {
    if (weakPiCodes.size === 0) return;
    setIsStartingDrill(true);
    try {
      const pool: ExamQuestion[] = [];
      for (const exam of exams) {
        for (const q of exam.questions) {
          const code = q.performanceIndicator?.trim().toUpperCase();
          if (code && weakPiCodes.has(code)) {
            pool.push({
              ...q,
              originExamId: exam.id,
              originExamTitle:
                exam.isBuiltIn && exam.year && exam.level ? `${exam.year} ${exam.level}` : exam.title,
              originNumber: q.number,
            });
          }
        }
      }
      if (pool.length === 0) {
        showToast('No matching PI questions found in library');
        return;
      }
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picked = pool.slice(0, 25);
      const attempt = await createCustomAttempt({
        title: `Weak PIs Drill (${weakPiCodes.size} PIs)`,
        questions: picked,
        mode: 'practice',
        checkTiming: 'immediate',
        timeLimitSeconds: null,
      });
      router.push(`/attempt/${attempt.id}`);
    } finally {
      setIsStartingDrill(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 pb-20 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            Performance statistics
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
            Track your score progress over time and see which DECA topics need focus.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {statistics.totalMissed > 0 && (
            <Link
              href="/missed"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
            >
              <span>Review missed</span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            </Link>
          )}
          {weakPiCodes.size > 0 && (
            <button
              type="button"
              disabled={isStartingDrill}
              onClick={() => void handleDrillWeakPIs()}
              className="studio-cta inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-display text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Drill weak PIs ({weakPiCodes.size})</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="mt-7 grid grid-cols-2 divide-y divide-[var(--border-subtle)] rounded-2xl studio-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-[var(--ink-muted)]">Overall accuracy</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {isLoadingLocal
              ? '—'
              : statistics.overallAccuracy !== null
              ? `${statistics.overallAccuracy}%`
              : '—'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[var(--ink-muted)]">Questions missed</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-warm)]">
            {isLoadingLocal ? '—' : statistics.totalMissed}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[var(--ink-muted)]">PI-tagged answers</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-text)]">
            {isLoadingLocal ? '—' : statistics.piQuestionCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[var(--ink-muted)]">Completed sessions</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {isLoadingLocal ? '—' : statistics.completedAttempts}
          </p>
        </div>
      </div>

      {!isLoadingLocal && statistics.completedAttempts === 0 ? (
        <div className="mt-8 rounded-2xl studio-card px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-[var(--ink-primary)]">
            No completed sessions yet
          </p>
          <p className="mt-1.5 mx-auto max-w-md text-sm text-[var(--ink-secondary)]">
            Complete a practice or timed exam session to see your score progress and topic accuracy
            charts.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors"
          >
            <span>Start practicing</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {/* Simplified Recharts Progress Dashboard */}
          {!isLoadingLocal && statistics.timeline.length > 0 && (
            <PiProgressDashboard
              statistics={statistics}
              selectedAreaPrefix={selectedAreaPrefix}
              onSelectAreaPrefix={setSelectedAreaPrefix}
            />
          )}

          {/* Performance Indicators Table */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                  Performance indicators
                </h2>
                {selectedAreaPrefix && (
                  <button
                    type="button"
                    onClick={() => setSelectedAreaPrefix(null)}
                    className="text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    Filtered by {selectedAreaPrefix} · Show all topics
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="search"
                    value={piSearch}
                    onChange={(e) => setPiSearch(e.target.value)}
                    placeholder="Filter PI or topic…"
                    className="w-44 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
                  />
                </div>
                <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
                  <button
                    type="button"
                    onClick={() => setPiFilter('weak')}
                    className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      piFilter === 'weak'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    Missed
                  </button>
                  <button
                    type="button"
                    onClick={() => setPiFilter('all')}
                    className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      piFilter === 'all'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    All ({statistics.weakPIs.length})
                  </button>
                </div>
              </div>
            </div>

            {displayedPIs.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--ink-muted)]">No matching PI records.</p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-2xl studio-card">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--ink-muted)]">
                      <th className="px-5 py-3 font-medium">PI</th>
                      <th className="px-5 py-3 font-medium">Topic</th>
                      <th className="px-5 py-3 font-medium hidden sm:table-cell">Mastery</th>
                      <th className="px-5 py-3 text-right font-medium">Missed</th>
                      <th className="px-5 py-3 text-right font-medium">Accuracy</th>
                      <th className="px-5 py-3 text-right font-medium">Recent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {displayedPIs.map((pi) => (
                      <tr
                        key={pi.code}
                        className="hover:bg-[var(--bg-subtle)] transition-colors"
                      >
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[var(--accent-text)] whitespace-nowrap">
                          {pi.code}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[var(--ink-secondary)]">
                          {pi.area}
                        </td>
                        <td className="px-5 py-3.5 hidden sm:table-cell w-36">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--track-bg)]">
                            <div
                              className={`h-full rounded-full ${
                                pi.accuracy >= 80
                                  ? 'bg-emerald-500'
                                  : pi.accuracy >= 60
                                  ? 'bg-[var(--accent)]'
                                  : 'bg-[var(--accent-warm)]'
                              }`}
                              style={{ width: `${pi.accuracy}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--accent-warm)]">
                          {pi.missed} / {pi.total}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ink-primary)]">
                          {pi.accuracy}%
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
                          {pi.recentAccuracy}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* By Exam */}
          <section>
            <div className="border-b border-[var(--border-subtle)] pb-3">
              <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                Exam history
              </h2>
            </div>

            <div className="mt-4 overflow-x-auto rounded-2xl studio-card">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--ink-muted)]">
                    <th className="px-5 py-3 font-medium">Exam</th>
                    <th className="px-5 py-3 text-right font-medium">Runs</th>
                    <th className="px-5 py-3 text-right font-medium">Latest</th>
                    <th className="px-5 py-3 text-right font-medium">Best</th>
                    <th className="px-5 py-3 text-right font-medium">Date</th>
                    <th className="px-5 py-3 text-right font-medium"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {statistics.byExam.map((row) => (
                    <tr
                      key={row.examId}
                      className="hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-display text-xs font-semibold text-[var(--ink-primary)]">
                          {row.examTitle}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{row.cluster}</p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
                        {row.attempts}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ink-primary)]">
                        {row.latestScorePct}%
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                        {row.bestScorePct}%
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs text-[var(--ink-muted)] whitespace-nowrap">
                        {formatRelativeDate(row.lastCompletedAtMs)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/attempt/${encodeURIComponent(row.latestAttemptId)}`}
                          className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap"
                        >
                          Review
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
