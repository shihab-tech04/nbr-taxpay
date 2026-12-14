import React from 'react';
import type { Language } from '../../types/tax';
import {
  canonicalPaymentStatusBadgeClass,
  canonicalPaymentStatusLabel,
  canonicalPaymentStatusTone,
  type CanonicalPaymentStatus,
} from '../../services/paymentStatusLifecycle';

export interface PaymentStatusBadgeProps {
  status: CanonicalPaymentStatus;
  language: Language;
  className?: string;
  testId?: string;
}

/**
 * Single canonical payment status badge.
 * Uses strictly three WCAG AA color tones (green / amber / red) and renders
 * exactly one current status label with zero secondary status text.
 */
export const PaymentStatusBadge: React.FC<PaymentStatusBadgeProps> = ({
  status,
  language,
  className,
  testId = 'payment-status-badge',
}) => {
  const label = canonicalPaymentStatusLabel(status, language);
  const tone = canonicalPaymentStatusTone(status);
  const badgeClass = canonicalPaymentStatusBadgeClass(status);

  return (
    <span
      className={className ? `${badgeClass} ${className}` : badgeClass}
      data-testid={testId}
      data-status={status}
      data-tone={tone}
    >
      {label}
    </span>
  );
};
