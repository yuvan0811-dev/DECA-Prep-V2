'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { TopNav } from '@/components/TopNav';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { attempts, toast, dismissToast } = useStudy();

  const attemptMatch = pathname.match(/^\/attempt\/([^/]+)$/);
  const activeInProgressAttempt = attemptMatch
    ? attempts.find(
        (a) => a.id === decodeURIComponent(attemptMatch[1]) && a.status === 'in_progress'
      )
    : undefined;

  return (
    <div className="min-h-screen studio-canvas text-[var(--ink-primary)] flex flex-col">
      {!activeInProgressAttempt && <TopNav />}

      <div className="flex-1 flex flex-col">{children}</div>

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-5 right-5 z-50 max-w-sm"
          >
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
                toast.tone === 'success'
                  ? 'border-emerald-500/40 bg-[var(--bg-surface)] text-emerald-700 dark:text-emerald-300'
                  : toast.tone === 'error'
                  ? 'border-rose-500/40 bg-[var(--bg-surface)] text-rose-700 dark:text-rose-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={dismissToast}
                aria-label="Dismiss notification"
                className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
