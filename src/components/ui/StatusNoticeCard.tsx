import React from 'react';

export interface StatusNoticeCardProps {
  title: string;
  description: string;
  titleId?: string;
  testId?: string;
  className?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  role?: 'status' | 'alert';
}

/**
 * Reusable card for informational notices, unavailable states, and empty panels
 * with consistent heading hierarchy, border tokens, and readable body text.
 */
export const StatusNoticeCard: React.FC<StatusNoticeCardProps> = ({
  title,
  description,
  titleId,
  testId,
  className = 'rounded-xl border border-taxpay-border bg-white p-4 sm:p-6',
  icon,
  action,
  role = 'status',
}) => (
  <section
    data-testid={testId}
    className={className}
    aria-labelledby={titleId}
  >
    {icon ? <div className="mb-3">{icon}</div> : null}
    <h2 id={titleId} className="text-base font-semibold text-taxpay-text">
      {title}
    </h2>
    <p className="mt-2 text-sm text-taxpay-muted" role={role}>
      {description}
    </p>
    {action ? <div className="mt-4">{action}</div> : null}
  </section>
);
