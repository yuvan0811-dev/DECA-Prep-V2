'use client';

import React, { useState } from 'react';
import { Cloud, HardDrive, LogOut, Moon, Palette, RefreshCw, Sun, Trash2 } from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { useTheme } from '@/context/ThemeContext';
import { formatMegabytes } from '@/lib/localDb';
import { formatRelativeDate } from '@/lib/analytics';
import { Modal } from '@/components/Modal';

export function SettingsView() {
  const {
    builtInExams,
    userExams,
    attempts,
    cacheBytes,
    user,
    syncState,
    lastSyncedAtMs,
    syncError,
    signInWithGoogle,
    signOut,
    syncNow,
    clearLocalStorage,
  } = useStudy();
  const { theme, setTheme, mounted } = useTheme();

  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const handleConfirmClear = async () => {
    setIsClearing(true);
    try {
      await clearLocalStorage();
      setClearModalOpen(false);
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 pb-20 sm:px-6">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
          Manage appearance, optional Google cloud backup, and local browser storage.
        </p>
      </div>

      <div className="mt-7 space-y-5">
        {/* Appearance */}
        <section className="rounded-2xl studio-card p-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--accent-text)]">
              <Palette className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                Appearance
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                Choose the study surface theme that best fits your lighting.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-5">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                mounted && theme === 'light'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sun className="h-4 w-4 shrink-0 text-[var(--accent-warm)]" />
              <div>
                <p className="text-xs font-semibold">Light</p>
                <p className="text-[11px] opacity-75">Warm ivory paper</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                mounted && theme === 'dark'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Moon className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
              <div>
                <p className="text-xs font-semibold">Dark</p>
                <p className="text-[11px] opacity-75">Deep slate &amp; navy</p>
              </div>
            </button>
          </div>
        </section>

        {/* Cloud Sync */}
        <section className="rounded-2xl studio-card p-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--accent-text)]">
              <Cloud className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                Cloud sync
              </h2>
              {user ? (
                <div className="mt-1 space-y-1">
                  <p className="truncate text-sm text-[var(--ink-primary)]">{user.email}</p>
                  <p
                    className={`text-xs ${
                      syncState === 'error'
                        ? 'font-medium text-rose-600 dark:text-rose-400'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {syncState === 'syncing'
                      ? 'Syncing…'
                      : syncState === 'error'
                      ? 'Sync error'
                      : lastSyncedAtMs
                      ? `Synced ${formatRelativeDate(lastSyncedAtMs)}`
                      : 'Connected'}
                  </p>
                  {syncError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 break-words">
                      {syncError}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Sign in with Google to back up your imported PDFs and exam sessions across
                  devices.
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[var(--border-subtle)] pt-5">
            {user ? (
              <>
                <button
                  type="button"
                  disabled={syncState === 'syncing'}
                  onClick={() => void syncNow()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 text-[var(--accent-text)] ${
                      syncState === 'syncing' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{syncState === 'syncing' ? 'Syncing…' : 'Sync now'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 font-display text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </section>

        {/* Local Storage */}
        <section className="rounded-2xl studio-card p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--accent-text)]">
                <HardDrive className="h-4 w-4" />
              </div>
              <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                Local storage
              </h2>
            </div>
            <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
              {builtInExams.length} built-in
            </span>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-[var(--border-subtle)] pt-5 font-mono tabular-nums">
            <div>
              <p className="text-xl font-semibold text-[var(--ink-primary)]">{userExams.length}</p>
              <p className="mt-0.5 font-sans text-xs text-[var(--ink-muted)]">Imported</p>
            </div>
            <div>
              <p className="text-xl font-semibold text-[var(--ink-primary)]">{attempts.length}</p>
              <p className="mt-0.5 font-sans text-xs text-[var(--ink-muted)]">Sessions</p>
            </div>
            <div>
              <p className="text-xl font-semibold text-[var(--accent-text)]">
                {formatMegabytes(cacheBytes)}
              </p>
              <p className="mt-0.5 font-sans text-xs text-[var(--ink-muted)]">Used</p>
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--border-subtle)] pt-5">
            <button
              type="button"
              disabled={userExams.length === 0 && attempts.length === 0}
              onClick={() => setClearModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear local data</span>
            </button>
          </div>
        </section>
      </div>

      <Modal
        open={clearModalOpen}
        title="Clear local data?"
        description="Removes imported PDFs and saved sessions on this browser. Built-in tests remain available."
        onClose={() => setClearModalOpen(false)}
      >
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setClearModalOpen(false)}
            className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isClearing}
            onClick={() => void handleConfirmClear()}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition-colors disabled:opacity-50 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </Modal>
    </main>
  );
}
