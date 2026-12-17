import React, { useRef, useState } from 'react';

export interface SegmentedTinInputProps {
  id: string;
  value: string;
  onChange: (nextDigits: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  maxLength?: number;
  segmented?: boolean;
  directDigitEdit?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  inputTestId?: string;
  segmentsTestId?: string;
  className?: string;
  role?: React.AriaRole;
  ariaAutocomplete?: 'none' | 'inline' | 'list' | 'both';
  ariaHaspopup?: boolean | 'false' | 'true' | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog';
  ariaControls?: string;
  ariaExpanded?: boolean;
  ariaActiveDescendant?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  onFocus?: (event: React.FocusEvent<HTMLInputElement>) => void;
  onBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
  onClick?: (event: React.MouseEvent<HTMLInputElement>) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  onKeyUp?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  onPasteDigits?: (digits: string, event: React.ClipboardEvent<HTMLInputElement>) => void;
}

/**
 * Shared approved 12/13-digit segmented TIN input primitive.
 * One real accessible <input> drives all visible digit boxes, supporting
 * direct digit click editing, numeric paste sanitization, keyboard navigation,
 * and mobile 6x2 wrapping via taxpayer-tin-lookup.css.
 */
export const SegmentedTinInput: React.FC<SegmentedTinInputProps> = ({
  id,
  value,
  onChange,
  inputRef: externalInputRef,
  maxLength = 12,
  segmented = true,
  directDigitEdit = false,
  readOnly = false,
  disabled = false,
  required = false,
  autoFocus = false,
  placeholder,
  inputTestId,
  segmentsTestId = 'taxpayer-tin-digits',
  className = '',
  role,
  ariaAutocomplete,
  ariaHaspopup,
  ariaControls,
  ariaExpanded,
  ariaActiveDescendant,
  ariaInvalid,
  ariaDescribedBy,
  onFocus,
  onBlur,
  onClick,
  onKeyDown,
  onKeyUp,
  onPasteDigits,
}) => {
  const internalRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalRef;
  const [activeDigit, setActiveDigit] = useState<number | null>(null);
  const pointerDigitRef = useRef<number | null>(null);
  const locked = disabled || readOnly;

  const sanitize = (raw: string) => raw.replace(/\D/g, '').slice(0, maxLength);

  return (
    <div
      className={[
        'taxpayer-tin-lookup__tin-entry',
        'taxpay-taxpayer-row__tin-entry',
        segmented ? 'taxpayer-tin-lookup__tin-entry--segmented' : '',
        segmented && directDigitEdit ? 'taxpayer-tin-lookup__tin-entry--direct-edit' : '',
        ariaInvalid ? 'taxpayer-tin-lookup__tin-entry--invalid' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid={segmented ? segmentsTestId : undefined}
      style={segmented ? ({ '--taxpay-tin-digit-count': maxLength } as React.CSSProperties) : undefined}
      onPointerDown={(event) => {
        if (!directDigitEdit || locked || event.button !== 0) return;
        const input = inputRef.current;
        if (!input) return;
        // Prevent the transparent full-width input from resetting the
        // selection after the user explicitly chooses a digit cell.
        event.preventDefault();
        const cells = Array.from(event.currentTarget.querySelectorAll(':scope > span'));
        const hit = cells.findIndex((cell) => {
          const rect = cell.getBoundingClientRect();
          return (
            event.clientX >= rect.left &&
            event.clientX <= rect.right &&
            event.clientY >= rect.top &&
            event.clientY <= rect.bottom
          );
        });
        const index = Math.min(hit < 0 ? maxLength - 1 : hit, value.length);
        pointerDigitRef.current = index;
        input.focus();
        input.setSelectionRange(index, index < value.length ? index + 1 : index);
        setActiveDigit(Math.min(index, maxLength - 1));
      }}
      onPointerUp={() => {
        const index = pointerDigitRef.current;
        pointerDigitRef.current = null;
        if (!directDigitEdit || locked || index === null) return;
        const input = inputRef.current;
        if (!input) return;
        input.setSelectionRange(index, index < value.length ? index + 1 : index);
        setActiveDigit(Math.min(index, maxLength - 1));
      }}
      onPointerCancel={() => {
        pointerDigitRef.current = null;
      }}
    >
      {segmented &&
        Array.from({ length: maxLength }, (_, index) => (
          <span
            key={index}
            className={[
              index < value.length ? 'is-filled' : '',
              directDigitEdit && activeDigit === index ? 'is-active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-hidden="true"
          >
            {value[index] ?? ''}
          </span>
        ))}
      <input
        ref={inputRef}
        id={id}
        data-testid={inputTestId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={maxLength}
        value={value}
        required={required}
        autoFocus={autoFocus}
        readOnly={readOnly}
        disabled={disabled}
        aria-readonly={readOnly || undefined}
        role={role}
        aria-autocomplete={ariaAutocomplete}
        aria-haspopup={ariaHaspopup}
        aria-controls={ariaControls}
        aria-expanded={ariaExpanded}
        aria-activedescendant={ariaActiveDescendant}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy || undefined}
        placeholder={placeholder}
        onFocus={(event) => {
          if (directDigitEdit) {
            setActiveDigit(Math.min(inputRef.current?.selectionStart ?? value.length, maxLength - 1));
          }
          onFocus?.(event);
        }}
        onBlur={(event) => {
          if (directDigitEdit) setActiveDigit(null);
          onBlur?.(event);
        }}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          if (directDigitEdit) {
            setActiveDigit(Math.min(event.currentTarget.selectionStart ?? value.length, maxLength - 1));
          }
          onKeyUp?.(event);
        }}
        onPaste={(event) => {
          if (locked) return;
          const pasted = sanitize(event.clipboardData.getData('text'));
          if (pasted.length === maxLength) {
            event.preventDefault();
            onChange(pasted);
            if (directDigitEdit) setActiveDigit(maxLength - 1);
            onPasteDigits?.(pasted, event);
          } else if (onPasteDigits && pasted.length > 0) {
            onPasteDigits(pasted, event);
          }
        }}
        onChange={(event) => {
          const next = sanitize(event.target.value);
          onChange(next);
          if (directDigitEdit) {
            setActiveDigit(Math.min(event.target.selectionStart ?? next.length, maxLength - 1));
          }
        }}
      />
    </div>
  );
};
