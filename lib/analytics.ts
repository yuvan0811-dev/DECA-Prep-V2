import {
  AreaProgressSummary,
  AttemptScore,
  ChoiceLetter,
  DecaAttempt,
  DecaExam,
  ExamAccuracyStat,
  ExamQuestion,
  PerformanceIndicatorStat,
  PiProgressPoint,
  StudyStatistics,
  getInstructionalAreaName,
} from '@/types/deca';

export function computeQuestionFlags(q: ExamQuestion): ExamQuestion['flags'] {
  const flags: ExamQuestion['flags'] = [];
  if (!q.correctAnswer) {
    flags.push('missing_key');
  }
  const choiceValues = [q.choices.A, q.choices.B, q.choices.C, q.choices.D];
  const emptyChoices = choiceValues.filter((c) => !c || c.trim().length === 0).length;
  if (emptyChoices > 0) {
    flags.push('incomplete_choices');
  }
  if (!q.prompt || q.prompt.trim().length < 12) {
    flags.push('uncertain_text');
  }
  if (!q.performanceIndicator || !/^[A-Z]{2,3}:\d{3}$/.test(q.performanceIndicator.trim())) {
    flags.push('missing_pi');
  }
  return flags;
}

export function doesExamNeedReview(questions: ExamQuestion[]): boolean {
  return questions.some(
    (q) =>
      q.flags.includes('missing_key') ||
      q.flags.includes('incomplete_choices') ||
      q.flags.includes('uncertain_text')
  );
}

export function gradeQuestions(
  questions: ExamQuestion[],
  questionNumbers: number[],
  answers: Record<string, ChoiceLetter>
): AttemptScore {
  const qMap = new Map<number, ExamQuestion>();
  for (const q of questions) {
    qMap.set(q.number, q);
  }

  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  let ungradable = 0;

  for (const num of questionNumbers) {
    const q = qMap.get(num);
    if (!q || !q.correctAnswer) {
      ungradable += 1;
      continue;
    }
    const chosen = answers[String(num)];
    if (!chosen) {
      unanswered += 1;
    } else if (chosen === q.correctAnswer) {
      correct += 1;
    } else {
      incorrect += 1;
    }
  }

  const gradableTotal = correct + incorrect + unanswered;
  const percentage =
    gradableTotal > 0 ? Math.round((correct / gradableTotal) * 1000) / 10 : 0;

  return {
    correct,
    incorrect,
    unanswered,
    ungradable,
    gradableTotal,
    percentage,
  };
}

export function gradeAttempt(
  exam: DecaExam | null | undefined,
  questionNumbers: number[],
  answers: Record<string, ChoiceLetter>,
  customQuestions?: ExamQuestion[]
): AttemptScore {
  const pool =
    customQuestions && customQuestions.length > 0 ? customQuestions : exam?.questions ?? [];
  return gradeQuestions(pool, questionNumbers, answers);
}

export function computeStudyStatistics(
  exams: DecaExam[],
  attempts: DecaAttempt[]
): StudyStatistics {
  const examMap = new Map<string, DecaExam>();
  for (const exam of exams) {
    examMap.set(exam.id, exam);
  }

  const completed = attempts
    .filter((a) => a.status === 'completed' && a.score !== null)
    .sort((a, b) => (b.completedAtMs ?? b.updatedAtMs) - (a.completedAtMs ?? a.updatedAtMs));

  let totalAnswered = 0;
  let totalCorrect = 0;
  let totalMissed = 0;
  let piQuestionCount = 0;

  const piOutcomes = new Map<string, { area: string; results: boolean[] }>();
  const areaTotals = new Map<
    string,
    { name: string; total: number; correct: number; piCodes: Set<string>; history: number[] }
  >();
  const examGroups = new Map<string, DecaAttempt[]>();
  const timeline: PiProgressPoint[] = [];

  const chronological = [...completed].reverse();

  chronological.forEach((attempt, idx) => {
    const exam = examMap.get(attempt.examId);
    const groupKey = attempt.isMixed ? `${attempt.examId}_${attempt.examTitle}` : attempt.examId;
    const group = examGroups.get(groupKey) || [];
    group.push(attempt);
    examGroups.set(groupKey, group);

    const sourceQuestions =
      attempt.customQuestions && attempt.customQuestions.length > 0
        ? attempt.customQuestions
        : exam?.questions;

    const sessionAreaTallies = new Map<string, { total: number; correct: number }>();
    let sessionAnswered = 0;
    let sessionCorrect = 0;

    if (!sourceQuestions) {
      if (attempt.score) {
        totalCorrect += attempt.score.correct;
        totalMissed += attempt.score.incorrect + attempt.score.unanswered;
        totalAnswered += attempt.score.gradableTotal;
        sessionCorrect = attempt.score.correct;
        sessionAnswered = attempt.score.gradableTotal;
      }
    } else {
      const qMap = new Map<number, ExamQuestion>();
      for (const q of sourceQuestions) {
        qMap.set(q.number, q);
      }

      for (const num of attempt.questionNumbers) {
        const q = qMap.get(num);
        if (!q || !q.correctAnswer) continue;

        const chosen = attempt.answers[String(num)];
        const isCorrect = chosen === q.correctAnswer;

        totalAnswered += 1;
        sessionAnswered += 1;
        if (isCorrect) {
          totalCorrect += 1;
          sessionCorrect += 1;
        } else {
          totalMissed += 1;
        }

        const piCode = q.performanceIndicator?.trim().toUpperCase();
        if (piCode) {
          piQuestionCount += 1;
          const areaName = q.instructionalArea || getInstructionalAreaName(piCode);
          const existing = piOutcomes.get(piCode) || {
            area: areaName,
            results: [],
          };
          existing.results.push(isCorrect);
          piOutcomes.set(piCode, existing);

          const prefix = piCode.split(':')[0] || 'GEN';
          const areaEntry = areaTotals.get(prefix) || {
            name: areaName,
            total: 0,
            correct: 0,
            piCodes: new Set<string>(),
            history: [],
          };
          areaEntry.total += 1;
          if (isCorrect) areaEntry.correct += 1;
          areaEntry.piCodes.add(piCode);
          areaTotals.set(prefix, areaEntry);

          const sessionArea = sessionAreaTallies.get(prefix) || { total: 0, correct: 0 };
          sessionArea.total += 1;
          if (isCorrect) sessionArea.correct += 1;
          sessionAreaTallies.set(prefix, sessionArea);
        }
      }
    }

    const areaCumulative: Record<string, number> = {};
    for (const [prefix, entry] of areaTotals.entries()) {
      const pct = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
      areaCumulative[prefix] = pct;
      if (sessionAreaTallies.has(prefix)) {
        entry.history.push(pct);
      }
    }

    const areaSession: Record<string, number> = {};
    for (const [prefix, tally] of sessionAreaTallies.entries()) {
      areaSession[prefix] = tally.total > 0 ? Math.round((tally.correct / tally.total) * 100) : 0;
    }

    const piCumulative: Record<string, number> = {};
    for (const [code, data] of piOutcomes.entries()) {
      const c = data.results.filter(Boolean).length;
      piCumulative[code] = data.results.length > 0 ? Math.round((c / data.results.length) * 100) : 0;
    }

    const completedAtMs = attempt.completedAtMs ?? attempt.updatedAtMs;
    const dateLabel = new Date(completedAtMs).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });

    const overallAccuracy =
      attempt.score?.percentage ??
      (sessionAnswered > 0 ? Math.round((sessionCorrect / sessionAnswered) * 1000) / 10 : 0);
    const cumulativeAccuracy =
      totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 1000) / 10 : overallAccuracy;

    timeline.push({
      attemptId: attempt.id,
      sessionIndex: idx + 1,
      label: `#${idx + 1} · ${dateLabel}`,
      dateLabel,
      examTitle: exam?.title || attempt.examTitle,
      mode: attempt.mode,
      completedAtMs,
      overallAccuracy,
      cumulativeAccuracy,
      questionsAnswered: sessionAnswered,
      areaCumulative,
      areaSession,
      piCumulative,
    });
  });

  const weakPIs: PerformanceIndicatorStat[] = Array.from(piOutcomes.entries())
    .map(([code, data]) => {
      const total = data.results.length;
      const correct = data.results.filter(Boolean).length;
      const missed = total - correct;
      const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
      const recentSlice = data.results.slice(-3);
      const recentCorrect = recentSlice.filter(Boolean).length;
      const recentAccuracy =
        recentSlice.length > 0 ? Math.round((recentCorrect / recentSlice.length) * 100) : 0;

      return {
        code,
        area: data.area,
        total,
        correct,
        missed,
        accuracy,
        recentAccuracy,
      };
    })
    .sort((a, b) => {
      if (b.missed !== a.missed) return b.missed - a.missed;
      if (a.recentAccuracy !== b.recentAccuracy) return a.recentAccuracy - b.recentAccuracy;
      return a.accuracy - b.accuracy;
    });

  const areaSummaries: AreaProgressSummary[] = Array.from(areaTotals.entries())
    .map(([prefix, entry]) => {
      const missed = entry.total - entry.correct;
      const accuracy = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
      const trendDelta =
        entry.history.length >= 2
          ? entry.history[entry.history.length - 1] - entry.history[0]
          : null;
      return {
        prefix,
        name: entry.name,
        total: entry.total,
        correct: entry.correct,
        missed,
        accuracy,
        piCount: entry.piCodes.size,
        trendDelta,
      };
    })
    .sort((a, b) => b.total - a.total || a.accuracy - b.accuracy);

  const byExam: ExamAccuracyStat[] = Array.from(examGroups.entries())
    .map(([examId, list]) => {
      const sorted = [...list].sort(
        (a, b) => (b.completedAtMs ?? b.updatedAtMs) - (a.completedAtMs ?? a.updatedAtMs)
      );
      const latest = sorted[0];
      const exam = examMap.get(examId);
      const scores = sorted.map((a) => a.score?.percentage ?? 0);
      const bestScorePct = Math.max(...scores);
      const avgScorePct =
        Math.round((scores.reduce((sum, s) => sum + s, 0) / scores.length) * 10) / 10;

      return {
        examId,
        examTitle: exam?.title || latest.examTitle,
        cluster: exam?.cluster || 'DECA Exam',
        attempts: sorted.length,
        latestAttemptId: latest.id,
        latestMode: latest.mode,
        latestScorePct: latest.score?.percentage ?? 0,
        bestScorePct,
        avgScorePct,
        lastCompletedAtMs: latest.completedAtMs ?? latest.updatedAtMs,
      };
    })
    .sort((a, b) => b.lastCompletedAtMs - a.lastCompletedAtMs);

  const overallAccuracy =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 1000) / 10 : null;

  return {
    completedAttempts: completed.length,
    overallAccuracy,
    totalAnswered,
    totalCorrect,
    totalMissed,
    piQuestionCount,
    weakPIs,
    byExam,
    timeline,
    areaSummaries,
  };
}

export function formatDuration(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRelativeDate(ms: number): string {
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
