import React, { useEffect, useRef, useState } from 'react';
import {
  applyPaymentRemarksInput,
  isPaymentRemarksValid,
  paymentRemarksCounter,
  paymentRemarksLabel,
  paymentRemarksOptionalLabel,
  paymentRemarksValidationMessage,
} from '../../services/challanRemarks';

export interface PaymentRemarksFieldProps {
  id: string;
  language: 'en' | 'bn';
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  rows?: number;
  variant?: 'unified' | 'card' | 'inline';
  validationId?: string;
  externalError?: string | null;
  testId?: string;
  textareaClassName?: string;
}

/**
 * Shared optional Payment remarks / Invoice reference field used across
 * Income Tax, Other Tax, Gift Tax and Payment Wizard.
 *
 * - Enforces a 450 Unicode character limit and 16,000-byte UTF-8 safeguard on new/edit input.
 * - Prevents excess typed, pasted or selection-replaced characters without corrupting Unicode
 *   or interrupting Bengali IME composition.
 * - Never auto-truncates recovered historical remarks already exceeding 450 characters.
 * - Renders a live right-aligned counter (e.g. 320/450) and at most one inline validation
 *   message referenced via aria-describedby.
 */
export function PaymentRemarksField({
  id,
  language,
  value,
  onChange,
  placeholder,
  rows = 4,
  variant = 'unified',
  validationId,
  externalError = null,
  testId = 'challan-remarks-field',
  textareaClassName,
}: PaymentRemarksFieldProps) {
  const [prevented, setPrevented] = useState(false);
  const [compositionDraft, setCompositionDraft] = useState<string | null>(null);
  const composingRef = useRef(false);
  const preComposeValueRef = useRef(value);
  const lastCommittedValueRef = useRef(value);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Clear transient limit notice when cleared or replaced externally (draft restore,
  // Pay Again, account switch) and discard stale composition draft when parent updates.
  useEffect(() => {
    if (value === '' || value !== lastCommittedValueRef.current) {
      setPrevented(false);
      lastCommittedValueRef.current = value;
    }
    if (!composingRef.current) {
      setCompositionDraft(null);
    }
  }, [value]);

  const displayedValue = compositionDraft ?? value;
  const labelText = paymentRemarksLabel(language);
  const optionalText = paymentRemarksOptionalLabel(language);
  const counterText = paymentRemarksCounter(displayedValue, language);
  const valid = isPaymentRemarksValid(displayedValue);
  const message = paymentRemarksValidationMessage(displayedValue, language, {
    prevented,
    externalError,
  });
  const messageId = validationId ?? `${id}-validation`;
  const isInvalid = !valid || Boolean(externalError);

  const commitValue = (
    element: HTMLTextAreaElement,
    previousValue: string,
    rawNext: string,
  ) => {
    const result = applyPaymentRemarksInput(previousValue, rawNext);
    lastCommittedValueRef.current = result.value;
    setPrevented(result.prevented);
    if (result.value !== rawNext) {
      // Explicitly synchronize the DOM textarea when clamped back to the same React
      // prop value (e.g. typing a 451st character when already at 450).
      element.value = result.value;
      if (typeof result.caretCodeUnits === 'number') {
        const pos = Math.min(result.caretCodeUnits, result.value.length);
        try {
          element.setSelectionRange(pos, pos);
        } catch {
          // Ignore selection errors on unfocused/detached nodes.
        }
      }
    }
    if (result.value !== value) {
      onChange(result.value);
    }
  };

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const rawNext = event.target.value;
    const nativeComposing = Boolean(
      (event.nativeEvent as InputEvent | undefined)?.isComposing,
    );
    if (composingRef.current || nativeComposing) {
      if (!composingRef.current) {
        composingRef.current = true;
        preComposeValueRef.current = value;
      }
      setCompositionDraft(rawNext);
      return;
    }
    setCompositionDraft(null);
    commitValue(event.target, value, rawNext);
  };

  const handleCompositionStart = (event: React.CompositionEvent<HTMLTextAreaElement>) => {
    composingRef.current = true;
    preComposeValueRef.current = value;
    setCompositionDraft(event.currentTarget.value);
  };

  const handleCompositionEnd = (event: React.CompositionEvent<HTMLTextAreaElement>) => {
    const preCompose = preComposeValueRef.current;
    const committedText = event.currentTarget.value;
    composingRef.current = false;
    setCompositionDraft(null);
    commitValue(event.currentTarget, preCompose, committedText);
  };

  const defaultTextareaClass =
    textareaClassName ??
    (variant === 'inline'
      ? 'w-full resize-y rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary'
      : 'min-h-24 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary');

  const fieldBody = (
    <>
      <textarea
        ref={inputRef}
        id={id}
        rows={rows}
        value={displayedValue}
        aria-invalid={isInvalid ? 'true' : undefined}
        aria-describedby={message ? messageId : undefined}
        onChange={handleChange}
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        placeholder={placeholder}
        className={defaultTextareaClass}
      />
      <div className="mt-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {message && (
            <p
              id={messageId}
              role={isInvalid ? 'alert' : 'status'}
              aria-live={isInvalid ? 'assertive' : 'polite'}
              data-testid="payment-remarks-validation"
              className={
                isInvalid
                  ? 'm-0 text-sm font-semibold text-rose-700'
                  : 'm-0 text-sm text-slate-600'
              }
            >
              {message}
            </p>
          )}
        </div>
        <span
          data-testid="payment-remarks-counter"
          aria-live="polite"
          className={
            isInvalid
              ? 'shrink-0 text-right text-sm font-semibold tabular-nums text-rose-700'
              : 'shrink-0 text-right text-sm tabular-nums text-slate-600'
          }
        >
          {counterText}
        </span>
      </div>
    </>
  );

  if (variant === 'unified') {
    return (
      <section className="unified-v5-remarks-section" data-testid={testId}>
        <h3 className="unified-v5-remarks-heading">
          {labelText}
          <small>{optionalText}</small>
        </h3>
        <div className="unified-v5-remarks-body">
          <label htmlFor={id} className="sr-only">
            {`${labelText} ${optionalText}`}
          </label>
          {fieldBody}
        </div>
      </section>
    );
  }

  if (variant === 'card') {
    return (
      <section
        className="rounded-lg border border-taxpay-border bg-white p-3 sm:p-4"
        data-testid={testId}
      >
        <label
          htmlFor={id}
          className="mb-2 block text-sm font-semibold text-taxpay-dark"
        >
          {labelText}{' '}
          <span className="font-normal text-slate-600">{optionalText}</span>
        </label>
        {fieldBody}
      </section>
    );
  }

  return (
    <div data-testid={testId}>
      <label
        htmlFor={id}
        className="mb-1 block text-sm font-semibold text-slate-700"
      >
        {labelText}{' '}
        <span className="font-normal text-slate-600">{optionalText}</span>
      </label>
      {fieldBody}
    </div>
  );
}
