'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Play,
  Search,
  Target,
  X,
} from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { formatRelativeDate } from '@/lib/analytics';
import { ChoiceLetter, DecaExam, ExamQuestion, getInstructionalAreaName } from '@/types/deca';

interface MissedRecord {
  key: string;
  question: ExamQuestion;
  examId: string;
  examTitle: string;
  questionNumber: number;
  yourAnswer: ChoiceLetter | null;
  correctAnswer: ChoiceLetter;
  area: string;
  piCode: string;
  missCount: number;
  lastMissedAtMs: number;
  latestAttemptId: string;
}

const CHOICE_LETTERS: ChoiceLetter[] = ['A', 'B', 'C', 'D'];

export function MissedReviewView() {
  const router = useRouter();
  const { exams, attempts, statistics, isLoadingLocal, createCustomAttempt, showToast } =
    useStudy();

  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [isStartingDrill, setIsStartingDrill] = useState(false);

  const missedRecords = useMemo<MissedRecord[]>(() => {
    const examMap = new Map<string, DecaExam>();
    for (const exam of exams) {
      examMap.set(exam.id, exam);
    }

    const completed = attempts
      .filter((a) => a.status === 'completed')
      .sort((a, b) => (b.completedAtMs ?? b.updatedAtMs) - (a.completedAtMs ?? a.updatedAtMs));

    const recordMap = new Map<string, MissedRecord>();

    for (const attempt of completed) {
      const exam = examMap.get(attempt.examId);
      const sourceQuestions =
        attempt.customQuestions && attempt.customQuestions.length > 0
          ? attempt.customQuestions
          : exam?.questions;
      if (!sourceQuestions) continue;

      const qMap = new Map<number, ExamQuestion>();
      for (const q of sourceQuestions) {
        qMap.set(q.number, q);
      }

      const timestamp = attempt.completedAtMs ?? attempt.updatedAtMs;

      for (const num of attempt.questionNumbers) {
        const q = qMap.get(num);
        if (!q || !q.correctAnswer) continue;

        const chosen = attempt.answers[String(num)] ?? null;
        if (chosen === q.correctAnswer) continue;

        const originExamId = q.originExamId || attempt.examId;
        const originNumber = q.originNumber ?? q.number;
        const originExam = examMap.get(originExamId);
        const examTitle =
          q.originExamTitle ||
          (originExam?.isBuiltIn && originExam.year && originExam.level
            ? `${originExam.year} ${originExam.level}`
            : originExam?.title || attempt.examTitle);

        const dedupeKey = `${originExamId}::${originNumber}::${q.prompt.slice(0, 48)}`;
        const piCode = q.performanceIndicator?.trim().toUpperCase() || '';
        const area =
          q.instructionalArea ||
          (piCode ? getInstructionalAreaName(piCode) : 'General');

        const existing = recordMap.get(dedupeKey);
        if (!existing) {
          recordMap.set(dedupeKey, {
            key: dedupeKey,
            question: q,
            examId: originExamId,
            examTitle,
            questionNumber: originNumber,
            yourAnswer: chosen,
            correctAnswer: q.correctAnswer,
            area,
            piCode,
            missCount: 1,
            lastMissedAtMs: timestamp,
            latestAttemptId: attempt.id,
          });
        } else {
          existing.missCount += 1;
        }
      }
    }

    return Array.from(recordMap.values()).sort(
      (a, b) => b.missCount - a.missCount || b.lastMissedAtMs - a.lastMissedAtMs
    );
  }, [exams, attempts]);

  // Top 3 simple focus recommendations derived from missed areas & accuracy
  const focusRecommendations = useMemo(() => {
    if (statistics.areaSummaries.length > 0) {
      return [...statistics.areaSummaries]
        .filter((a) => a.missed > 0)
        .sort((a, b) => b.missed - a.missed || a.accuracy - b.accuracy)
        .slice(0, 3)
        .map((area) => {
          const topPi = statistics.weakPIs.find(
            (pi) => pi.missed > 0 && pi.code.split(':')[0] === area.prefix
          );
          const actionHint =
            area.accuracy < 50
              ? 'High priority — review explanations below before retesting.'
              : area.accuracy < 75
              ? 'Close to target — drill a few missed items to lock in 80%+.'
              : 'Quick polish — revisit the specific missed questions.';
          return {
            areaName: area.name,
            prefix: area.prefix,
            missed: area.missed,
            total: area.total,
            accuracy: area.accuracy,
            topPiCode: topPi?.code || null,
            actionHint,
          };
        });
    }

    // Fallback when missed questions don't have PI prefixes
    const counts = new Map<string, number>();
    for (const item of missedRecords) {
      counts.set(item.area, (counts.get(item.area) || 0) + item.missCount);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([areaName, missed]) => ({
        areaName,
        prefix: '',
        missed,
        total: missed,
        accuracy: 0,
        topPiCode: null,
        actionHint: 'Review these missed questions and retest to build confidence.',
      }));
  }, [statistics.areaSummaries, statistics.weakPIs, missedRecords]);

  const availableAreas = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of missedRecords) {
      counts.set(item.area, (counts.get(item.area) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [missedRecords]);

  const filteredMissed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return missedRecords.filter((item) => {
      if (selectedArea !== 'all' && item.area !== selectedArea) return false;
      if (!q) return true;
      return (
        item.question.prompt.toLowerCase().includes(q) ||
        item.area.toLowerCase().includes(q) ||
        item.piCode.toLowerCase().includes(q) ||
        item.examTitle.toLowerCase().includes(q)
      );
    });
  }, [missedRecords, selectedArea, searchQuery]);

  const startDrill = async (records: MissedRecord[], title: string) => {
    if (records.length === 0) return;
    setIsStartingDrill(true);
    try {
      const pool: ExamQuestion[] = records.slice(0, 25).map((r) => ({
        ...r.question,
        originExamId: r.examId,
        originExamTitle: r.examTitle,
        originNumber: r.questionNumber,
      }));
      const attempt = await createCustomAttempt({
        title,
        questions: pool,
        mode: 'practice',
        checkTiming: 'immediate',
        timeLimitSeconds: null,
      });
      router.push(`/attempt/${attempt.id}`);
    } catch {
      showToast('Could not start practice drill', 'error');
    } finally {
      setIsStartingDrill(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 pb-20 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            Missed questions
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
            See what to focus on next and click any question to review what you missed.
          </p>
        </div>

        {missedRecords.length > 0 && (
          <button
            type="button"
            disabled={isStartingDrill}
            onClick={() =>
              void startDrill(
                filteredMissed.length > 0 ? filteredMissed : missedRecords,
                selectedArea === 'all'
                  ? `Missed Questions Drill (${Math.min(25, missedRecords.length)})`
                  : `${selectedArea} Missed Drill`
              )
            }
            className="studio-cta inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-display text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>
              Practice missed ({Math.min(25, (filteredMissed.length || missedRecords.length))})
            </span>
          </button>
        )}
      </div>

      {isLoadingLocal ? (
        <div className="mt-8 space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-2xl studio-card" />
          ))}
        </div>
      ) : missedRecords.length === 0 ? (
        <div className="mt-8 rounded-2xl studio-card px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-[var(--ink-primary)]">
            No missed questions yet
          </p>
          <p className="mt-1.5 mx-auto max-w-md text-sm text-[var(--ink-secondary)]">
            Once you complete a practice or exam session, any questions you miss will appear here
            with simple focus recommendations.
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
          {/* Focus Recommendations */}
          {focusRecommendations.length > 0 && (
            <section>
              <div className="flex items-center gap-2 pb-3">
                <Target className="h-4 w-4 text-[var(--accent-warm)]" />
                <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                  What to focus on next
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {focusRecommendations.map((rec, index) => {
                  const isActiveFilter = selectedArea === rec.areaName;
                  const areaQuestions = missedRecords.filter((r) => r.area === rec.areaName);
                  return (
                    <div
                      key={rec.areaName}
                      className={`flex flex-col justify-between rounded-2xl p-5 transition-colors ${
                        isActiveFilter ? 'studio-selected border' : 'studio-card'
                      }`}
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-warm)]">
                            Priority {index + 1}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                            {rec.accuracy}% accuracy
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-sm font-semibold text-[var(--ink-primary)]">
                          {rec.areaName}
                        </h3>
                        <p className="mt-1 font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
                          {rec.missed} missed{rec.total > rec.missed ? ` of ${rec.total}` : ''}
                          {rec.topPiCode ? ` · Top PI: ${rec.topPiCode}` : ''}
                        </p>
                        <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-muted)]">
                          {rec.actionHint}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center gap-4 border-t border-[var(--border-subtle)] pt-3 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedArea(isActiveFilter ? 'all' : rec.areaName)
                          }
                          className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {isActiveFilter ? 'Show all topics' : 'Filter questions'}
                        </button>
                        {areaQuestions.length > 0 && (
                          <button
                            type="button"
                            disabled={isStartingDrill}
                            onClick={() =>
                              void startDrill(areaQuestions, `${rec.areaName} Focus Drill`)
                            }
                            className="font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            Practice ({areaQuestions.length})
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Clickable Missed Questions List */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                  All missed questions ({filteredMissed.length})
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Click any question to see your answer, the right answer, and why.
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search questions or topic…"
                  className="w-56 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
                />
              </div>
            </div>

            {/* Topic Filter Bar */}
            {availableAreas.length > 1 && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedArea('all')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    selectedArea === 'all'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  All ({missedRecords.length})
                </button>
                {availableAreas.slice(0, 8).map(([area, count]) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setSelectedArea(selectedArea === area ? 'all' : area)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selectedArea === area
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {area} ({count})
                  </button>
                ))}
              </div>
            )}

            {filteredMissed.length === 0 ? (
              <div className="mt-5 rounded-2xl studio-card p-8 text-center">
                <p className="text-sm text-[var(--ink-muted)]">
                  No missed questions match your current filter.
                </p>
              </div>
            ) : (
              <div className="mt-5 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl studio-card">
                {filteredMissed.map((item) => {
                  const isOpen = expandedKey === item.key;
                  return (
                    <div key={item.key}>
                      <button
                        type="button"
                        onClick={() => setExpandedKey(isOpen ? null : item.key)}
                        aria-expanded={isOpen}
                        className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left hover:bg-[var(--bg-subtle)]/70 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--ink-muted)]">
                            <span className="font-medium text-[var(--ink-secondary)]">
                              {item.area}
                            </span>
                            {item.piCode && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-semibold text-[var(--accent-text)]">
                                  {item.piCode}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{item.examTitle}</span>
                            {item.missCount > 1 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-semibold text-[var(--accent-warm)]">
                                  Missed {item.missCount}x
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeDate(item.lastMissedAtMs)}</span>
                          </div>
                          <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--ink-primary)]">
                            {item.question.prompt}
                          </p>
                        </div>

                        <div className="mt-1 flex items-center gap-2 shrink-0 text-xs text-[var(--ink-muted)]">
                          <span className="hidden sm:inline font-mono">
                            {item.yourAnswer ? `Picked ${item.yourAnswer}` : 'Skipped'} →{' '}
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {item.correctAnswer}
                            </span>
                          </span>
                          {isOpen ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </div>
                      </button>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.14 }}
                            className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 px-5 py-5"
                          >
                            <div className="space-y-2">
                              {CHOICE_LETTERS.map((letter) => {
                                const text = item.question.choices[letter];
                                if (!text) return null;
                                const isCorrect = letter === item.correctAnswer;
                                const isPickedWrong =
                                  item.yourAnswer === letter && !isCorrect;

                                return (
                                  <div
                                    key={letter}
                                    className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                                      isCorrect
                                        ? 'border-emerald-500/45 bg-emerald-500/10 text-[var(--ink-primary)]'
                                        : isPickedWrong
                                        ? 'border-rose-500/45 bg-rose-500/10 text-[var(--ink-primary)]'
                                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                                    }`}
                                  >
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <span
                                        className={`mt-0.5 font-mono text-xs font-semibold shrink-0 ${
                                          isCorrect
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : isPickedWrong
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-[var(--ink-muted)]'
                                        }`}
                                      >
                                        {letter}.
                                      </span>
                                      <span className="leading-relaxed">{text}</span>
                                    </div>

                                    {isCorrect && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                                        <Check className="h-3.5 w-3.5" />
                                        Correct answer
                                      </span>
                                    )}
                                    {isPickedWrong && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0">
                                        <X className="h-3.5 w-3.5" />
                                        Your answer
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {!item.yourAnswer && (
                              <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">
                                You left this question unanswered on your last attempt.
                              </p>
                            )}

                            {item.question.rationale && (
                              <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
                                <p className="text-xs font-semibold text-[var(--ink-primary)]">
                                  Why {item.correctAnswer} is correct
                                </p>
                                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                                  {item.question.rationale}
                                </p>
                              </div>
                            )}

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                              <span className="text-[var(--ink-muted)]">
                                {item.examTitle} · Question #{item.questionNumber}
                              </span>
                              <Link
                                href={`/attempt/${encodeURIComponent(item.latestAttemptId)}`}
                                className="font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap"
                              >
                                Open full session review
                              </Link>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
