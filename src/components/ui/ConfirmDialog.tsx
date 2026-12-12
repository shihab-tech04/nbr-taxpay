import React from 'react';
import { UiButton } from './Controls';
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

  return (
    <TaxPayModal
      title={title}
      onClose={onCancel}
      closeIconLabel={closeIconLabel ?? cancelLabel}
      className="confirm-dialog"
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-3">
          <UiButton
            variant="outline"
            onClick={onCancel}
            className="rounded-xl text-sm text-taxpay-text hover:bg-taxpay-surface-subtle"
          >
            {cancelLabel}
          </UiButton>
          <UiButton
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            className="rounded-xl text-sm"
          >
            {confirmLabel}
          </UiButton>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-taxpay-text">{message}</p>
    </TaxPayModal>
  );
};
