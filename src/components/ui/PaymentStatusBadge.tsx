import React from 'react';
import type { Language } from '../../types/tax';
import { tableStatusBadgeClass } from '../../services/tableStatusGroup';
import {
  canonicalPaymentStatusLabel,
  type CanonicalPaymentStatus,
} from '../../services/paymentStatusLifecycle';

export interface PaymentStatusBadgeProps {
  status: CanonicalPaymentStatus | string;
  language: Language;
  testId?: string;
  className?: string;
}

export function PaymentStatusBadge({
  status,
  language,
  testId,
  className = '',
}: PaymentStatusBadgeProps) {
  return (
    <span
      data-testid={testId}
      className={`${tableStatusBadgeClass(status)} ${className}`.trim()}
    >
      {canonicalPaymentStatusLabel(status, language)}
    </span>
  );
}
