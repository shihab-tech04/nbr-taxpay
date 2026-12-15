import React from 'react';
import { ArrowRight, CalendarDays, Trash2 } from 'lucide-react';
import { UiButton } from './Controls';

export interface SavedDraftCardLabels {
  continueWork: string;
  opening: string;
  delete: string;
  confirmDelete: string;
  cancel: string;
}

export interface SavedDraftCardProps {
  draftId: string;
  title: string;
  assessmentYear?: string;
  savedDateLabel: string;
  savedDateIso?: string;
  amountLabel?: string | null;
  recipientLabel?: string | null;
  busy?: boolean;
  opening?: boolean;
  confirmingDelete?: boolean;
  labels: SavedDraftCardLabels;
  onContinue: () => void;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

/**
 * Compact card representation of a saved payment draft with direct reuse
 * (Continue) and two-step delete controls, avoiding cramped multi-column tables.
 */
export const SavedDraftCard: React.FC<SavedDraftCardProps> = ({
  draftId,
  title,
  assessmentYear,
  savedDateLabel,
  savedDateIso,
  amountLabel,
  recipientLabel,
  busy = false,
  opening = false,
  confirmingDelete = false,
  labels,
  onContinue,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}) => {
  return (
    <article
      data-draft-id={draftId}
      className="flex flex-col gap-3 rounded-xl border border-taxpay-border bg-white p-4 transition-colors hover:border-[#bfd2ec]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h4 className="break-words text-base font-semibold leading-snug text-taxpay-text">
            {title}
          </h4>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-taxpay-muted">
            {assessmentYear ? (
              <span className="font-semibold text-taxpay-text">{assessmentYear}</span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={14} aria-hidden="true" className="shrink-0" />
              {savedDateIso ? (
                <time dateTime={savedDateIso}>{savedDateLabel}</time>
              ) : (
                <span>{savedDateLabel}</span>
              )}
            </span>
          </div>
          {recipientLabel ? (
            <p className="truncate text-sm text-taxpay-muted" title={recipientLabel}>
              {recipientLabel}
            </p>
          ) : null}
        </div>
        {amountLabel ? (
          <strong className="shrink-0 text-base font-semibold tabular-nums text-taxpay-text">
            {amountLabel}
          </strong>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eef2f6] pt-3">
        <UiButton
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onContinue}
          className="border-taxpay-primary px-3.5 py-2 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-primary/5"
        >
          <span>{opening ? labels.opening : labels.continueWork}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </UiButton>

        {confirmingDelete ? (
          <div className="flex flex-wrap items-center gap-2">
            <UiButton
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onConfirmDelete}
              className="border-taxpay-error px-3 py-2 text-sm font-semibold text-taxpay-error hover:bg-taxpay-error/10"
            >
              {labels.confirmDelete}
            </UiButton>
            <UiButton
              type="button"
              variant="quiet"
              disabled={busy}
              onClick={onCancelDelete}
              className="px-3 py-2 text-sm text-taxpay-text"
            >
              {labels.cancel}
            </UiButton>
          </div>
        ) : (
          <UiButton
            type="button"
            variant="quiet"
            disabled={busy}
            onClick={onRequestDelete}
            aria-label={`${labels.delete}: ${title}`}
            className="gap-1.5 px-3 py-2 text-sm text-taxpay-muted hover:text-taxpay-error"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>{labels.delete}</span>
          </UiButton>
        )}
      </div>
    </article>
  );
};
