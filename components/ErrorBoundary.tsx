'use client';

import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl studio-card p-6">
            <h1 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Reload the page to continue.
            </p>
            <p className="mt-3 rounded-lg bg-[var(--bg-subtle)] p-3 font-mono text-xs text-rose-600 dark:text-rose-400 break-words">
              {this.state.message.slice(0, 260)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
