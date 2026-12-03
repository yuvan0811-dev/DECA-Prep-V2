'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowRight, CheckCircle2, FileText, Upload } from 'lucide-react';
import { DecaExam } from '@/types/deca';
import { parseDecaPdfFile } from '@/lib/pdfParser';
import { useStudy } from '@/context/StudyContext';

export function UploadView() {
  const router = useRouter();
  const { exams, saveExam, showToast } = useStudy();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draftExam, setDraftExam] = useState<DecaExam | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [clusterInput, setClusterInput] = useState('');
  const [testCodeInput, setTestCodeInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const duplicateExam = draftExam
    ? exams.find((e) => e.sha256 === draftExam.sha256)
    : undefined;

  const processFile = async (file: File) => {
    setErrorMsg(null);
    setDraftExam(null);
    setIsParsing(true);
    setProgressPct(5);
    setStageLabel('Reading PDF…');

    try {
      const parsed = await parseDecaPdfFile(file, (stage, pct) => {
        setStageLabel(stage);
        setProgressPct(pct);
      });
      setDraftExam(parsed);
      setTitleInput(parsed.title);
      setClusterInput(parsed.cluster);
      setTestCodeInput(parsed.testCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to parse this PDF.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleSave = async (destination: 'review' | 'start') => {
    if (!draftExam) return;
    if (duplicateExam?.isBuiltIn) {
      showToast('This test is already included in DECAlab', 'neutral');
      router.push(`/exam/${encodeURIComponent(duplicateExam.id)}`);
      return;
    }
    setIsSaving(true);
    try {
      const finalExam: DecaExam = {
        ...draftExam,
        title: titleInput.trim() || draftExam.title,
        cluster: clusterInput.trim() || draftExam.cluster,
        testCode: testCodeInput.trim(),
      };
      const saved = await saveExam(finalExam);
      showToast('Exam saved to library', 'success');
      if (destination === 'review' && !saved.isBuiltIn) {
        router.push(`/exam/${encodeURIComponent(saved.id)}/review`);
      } else {
        router.push(`/exam/${encodeURIComponent(saved.id)}`);
      }
    } catch {
      showToast('Failed to save exam', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 pb-20 sm:px-6">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
          Import DECA PDF
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
          Parse permitted DECA practice exam PDFs locally in your browser. Questions, descriptive
          keys, and Performance Indicators are extracted deterministically without guessing.
        </p>
      </div>

      {!draftExam && (
        <div className="mt-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isParsing && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isParsing) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="grid h-12 w-12 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--accent-text)]">
              <Upload className="h-5 w-5" />
            </div>

            {isParsing ? (
              <div className="mt-5 w-full max-w-xs">
                <p className="font-display text-sm font-semibold text-[var(--ink-primary)]">
                  {stageLabel}
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--track-bg)]">
                  <div
                    className="h-full bg-[var(--accent)] transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="mt-2 font-mono text-xs tabular-nums text-[var(--accent-text)]">
                  {progressPct}%
                </p>
              </div>
            ) : (
              <>
                <p className="mt-4 font-display text-sm font-semibold text-[var(--ink-primary)]">
                  Drop a DECA exam PDF here or click to browse
                </p>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  Selectable text PDF · up to 4 MB · processed locally
                </p>
              </>
            )}
          </div>

          {errorMsg && (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <p>{errorMsg}</p>
            </div>
          )}
        </div>
      )}

      {draftExam && (
        <div className="mt-7">
          <div className="rounded-2xl studio-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-[var(--accent-text)]" />
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                    Extraction summary
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {draftExam.filename} · {draftExam.parseReport.pageCount} pages
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDraftExam(null)}
                className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
              >
                Replace PDF
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Questions</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {draftExam.parseReport.questionCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Matched keys</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {draftExam.parseReport.matchedKeyCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--ink-muted)]">PIs detected</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--accent-text)]">
                  {draftExam.parseReport.piDetectedCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Flagged</p>
                <p
                  className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                    draftExam.parseReport.flaggedCount > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {draftExam.parseReport.flaggedCount}
                </p>
              </div>
            </div>

            {draftExam.parseReport.detectedSignals.length > 0 && (
              <ul className="mt-5 space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
                {draftExam.parseReport.detectedSignals.map((sig, i) => (
                  <li
                    key={i}
                    className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            )}

            {draftExam.parseReport.warnings.length > 0 && (
              <div className="mt-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4">
                <ul className="space-y-1 text-xs leading-5 text-amber-800 dark:text-amber-200">
                  {draftExam.parseReport.warnings.map((w, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {duplicateExam && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3.5 text-xs text-[var(--ink-secondary)]">
                <span>
                  Already in library as{' '}
                  <strong className="text-[var(--ink-primary)]">{duplicateExam.title}</strong>.
                </span>
                <Link
                  href={`/exam/${encodeURIComponent(duplicateExam.id)}`}
                  className="font-semibold text-[var(--accent-text)] hover:underline"
                >
                  Open test
                </Link>
              </div>
            )}

            <div className="mt-6 grid gap-4 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="exam-title"
                  className="block text-xs font-medium text-[var(--ink-secondary)]"
                >
                  Title
                </label>
                <input
                  id="exam-title"
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  maxLength={200}
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label
                  htmlFor="exam-cluster"
                  className="block text-xs font-medium text-[var(--ink-secondary)]"
                >
                  Cluster
                </label>
                <input
                  id="exam-cluster"
                  type="text"
                  value={clusterInput}
                  onChange={(e) => setClusterInput(e.target.value)}
                  maxLength={120}
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label
                  htmlFor="exam-code"
                  className="block text-xs font-medium text-[var(--ink-secondary)]"
                >
                  Test code
                </label>
                <input
                  id="exam-code"
                  type="text"
                  value={testCodeInput}
                  onChange={(e) => setTestCodeInput(e.target.value)}
                  maxLength={64}
                  placeholder="TEST 1152"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 font-mono text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-5">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave('review')}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer disabled:opacity-50"
              >
                {draftExam.parseReport.flaggedCount > 0
                  ? `Review (${draftExam.parseReport.flaggedCount})`
                  : 'Review extraction'}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave('start')}
                className="studio-cta inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>Save &amp; start</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
