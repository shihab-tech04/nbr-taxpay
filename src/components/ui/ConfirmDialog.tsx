import React from 'react';
import { TaxPayModal } from './TaxPayModal';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'primary' | 'danger';
  closeIconLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Reusable confirmation dialog built on the shared TaxPayModal system.
 * Keeps confirmations accessible, consistently styled, and reliable inside embedded frames.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  closeIconLabel,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const confirmClass =
    tone === 'danger'
      ? 'inline-flex min-h-11 items-center justify-center rounded-xl bg-taxpay-error px-4 py-2 text-sm font-semibold text-white hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-error'
      : 'inline-flex min-h-11 items-center justify-center rounded-xl bg-taxpay-primary px-4 py-2 text-sm font-semibold text-white hover:bg-taxpay-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary';

  return (
    <TaxPayModal
      title={title}
      onClose={onCancel}
      closeIconLabel={closeIconLabel ?? cancelLabel}
      className="confirm-dialog"
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-taxpay-border bg-white px-4 py-2 text-sm font-semibold text-taxpay-text hover:bg-taxpay-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary"
          >
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className={confirmClass}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-taxpay-text">{message}</p>
    </TaxPayModal>
  );
};
