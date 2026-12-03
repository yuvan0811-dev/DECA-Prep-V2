import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <p className="font-mono text-xs font-medium text-[var(--accent-text)]">404</p>
      <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
        Page not found
      </h1>
      <p className="mt-2 text-sm text-[var(--ink-secondary)]">
        The study page you requested does not exist or was moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 font-display text-sm font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Return to Practice</span>
      </Link>
    </div>
  );
}
