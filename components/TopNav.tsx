'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, Menu, Moon, RefreshCw, Settings, Sun, X } from 'lucide-react';
import { useStudy } from '@/context/StudyContext';
import { useTheme } from '@/context/ThemeContext';

const NAV_ITEMS = [
  { id: 'practice', label: 'Practice', href: '/' },
  { id: 'missed', label: 'Missed', href: '/missed' },
  { id: 'statistics', label: 'Stats', href: '/statistics' },
  { id: 'upload', label: 'Import PDF', href: '/upload' },
  { id: 'settings', label: 'Settings', href: '/settings' },
] as const;

function resolveActiveNav(pathname: string): string {
  if (pathname.startsWith('/missed')) return 'missed';
  if (pathname.startsWith('/statistics')) return 'statistics';
  if (pathname.startsWith('/upload')) return 'upload';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'practice';
}

export function TopNav() {
  const pathname = usePathname() || '/';
  const activeId = resolveActiveNav(pathname);
  const { user, signInWithGoogle, signOut, syncNow, syncState } = useStudy();
  const { theme, setTheme, mounted } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <Link
          href="/"
          onClick={() => {
            setMobileOpen(false);
            setMenuOpen(false);
          }}
          className="font-display text-[17px] font-bold tracking-tight text-[var(--ink-primary)] transition-opacity hover:opacity-85 whitespace-nowrap shrink-0"
        >
          DECA<span className="font-semibold text-[var(--accent-text)]">lab</span>
        </Link>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="nav-active-underline"
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] rounded-full bg-[var(--accent-text)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Theme Switcher + Profile / Sign in + Mobile drawer toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Theme mode"
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-label="Light mode"
              aria-pressed={mounted && theme === 'light'}
              className={`grid h-7 w-7 place-items-center rounded-md transition-colors cursor-pointer ${
                mounted && theme === 'light'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-warm)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-label="Dark mode"
              aria-pressed={mounted && theme === 'dark'}
              className={`grid h-7 w-7 place-items-center rounded-md transition-colors cursor-pointer ${
                mounted && theme === 'dark'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
            </button>
          </div>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.photoURL ? (
                  <Image
                    src={user.photoURL}
                    alt={user.displayName || 'Account avatar'}
                    width={20}
                    height={20}
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 rounded-full object-cover"
                  />
                ) : (
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-text)]">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="max-w-[96px] truncate hidden sm:inline">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
              </button>

              <AnimatePresence>
                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl"
                    >
                      <div className="border-b border-[var(--border-subtle)] px-3 py-2">
                        <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                          {user.displayName || 'Signed in'}
                        </p>
                        <p className="truncate text-[11px] text-[var(--ink-muted)]">{user.email}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void syncNow();
                        }}
                        disabled={syncState === 'syncing'}
                        className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 text-[var(--accent-text)] ${
                            syncState === 'syncing' ? 'animate-spin' : ''
                          }`}
                        />
                        <span>{syncState === 'syncing' ? 'Syncing…' : 'Sync library'}</span>
                      </button>

                      <Link
                        href="/settings"
                        onClick={() => setMenuOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                      >
                        <Settings className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                        <span>Settings</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void signOut();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs text-rose-600 dark:text-rose-400 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign out</span>
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 font-display text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="grid h-9 w-9 place-items-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] md:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 md:hidden"
          >
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
