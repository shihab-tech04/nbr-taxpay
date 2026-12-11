import React from 'react';
import type { Language } from '../../types/tax';

interface ErrorBoundaryProps {
  language: Language;
  onBack?: () => void;
  backLabel?: string;
  title?: string;
  description?: string;
  testId?: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

/**
 * Reusable route-scoped error boundary for lazy screen chunks and render errors.
 * Prevents a failed screen from white-screening the application while keeping
 * user records untouched and providing clear bilingual recovery actions.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const bn = this.props.language === 'bn';
    const heading =
      this.props.title ??
      (bn ? 'এই পেজটি লোড করা যাচ্ছে না' : 'Could not load this page');
    const body =
      this.props.description ??
      (bn
        ? 'আপনার তথ্য পরিবর্তন করা হয়নি। পুনরায় চেষ্টা করুন অথবা আগের পেজে ফিরে যান।'
        : 'Your records have not been changed. Retry loading or return to the previous page.');
    const backText =
      this.props.backLabel ?? (bn ? 'সংক্ষিপ্ত বিবরণে ফিরুন' : 'Back to Overview');

    return (
      <section
        role="alert"
        data-testid={this.props.testId ?? 'route-error-recovery'}
        className="mx-auto max-w-5xl space-y-4 rounded-xl border border-taxpay-border bg-white p-5 sm:p-6"
      >
        <h1 className="text-xl font-semibold text-taxpay-text">{heading}</h1>
        <p className="text-sm text-taxpay-muted">{body}</p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="min-h-11 rounded-lg bg-taxpay-primary px-4 text-sm font-medium text-white hover:bg-taxpay-dark"
            onClick={() => window.location.reload()}
          >
            {bn ? 'আবার চেষ্টা করুন' : 'Retry'}
          </button>
          {this.props.onBack && (
            <button
              type="button"
              className="min-h-11 rounded-lg border border-taxpay-border px-4 text-sm font-medium text-taxpay-primary hover:bg-taxpay-surface-subtle"
              onClick={this.props.onBack}
            >
              {backText}
            </button>
          )}
        </div>
      </section>
    );
  }
}

/**
 * Isolates non-blocking background notice/authorization popups so a transient
 * dynamic-import or render failure never unmounts the signed-in workspace.
 */
export class SilentErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}
