import React from 'react';

/** Shared TaxPay controls. Mobile-first, accessible, semantic palette; no hardcoded CSS colors. */
const controlClass =
  'min-h-11 w-full rounded-lg border border-taxpay-border bg-taxpay-surface px-3 py-2.5 text-base text-taxpay-text ' +
  'placeholder:text-taxpay-muted transition-colors hover:border-taxpay-primary/50 ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary ' +
  'read-only:bg-taxpay-surface-subtle read-only:text-taxpay-muted read-only:cursor-default ' +
  'aria-[invalid=true]:border-taxpay-error aria-[invalid=true]:focus-visible:outline-taxpay-error ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

export type ButtonVariant = 'primary' | 'outline' | 'quiet' | 'danger';
type UiButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };
const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-taxpay-primary text-white hover:bg-taxpay-dark active:bg-taxpay-primary-active',
  outline: 'border border-taxpay-border bg-taxpay-surface text-taxpay-primary hover:bg-taxpay-light active:bg-taxpay-light',
  quiet: 'bg-transparent text-taxpay-primary hover:bg-taxpay-light active:bg-taxpay-light',
  danger: 'bg-taxpay-error text-white hover:bg-taxpay-error/90 active:bg-taxpay-error/80'
};
export const UiButton = React.forwardRef<HTMLButtonElement, UiButtonProps>(
  ({ variant = 'primary', type = 'button', className = '', ...props }, ref) =>
    <button ref={ref} type={type}
      className={'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-semibold transition-colors ' +
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary ' +
        'aria-[busy=true]:cursor-wait aria-[busy=true]:opacity-75 ' +
        'disabled:cursor-not-allowed disabled:opacity-50 ' + buttonVariants[variant] + ' ' + className}
      {...props} />
);
UiButton.displayName = 'UiButton';

export const UiInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className = '', ...props }, ref) =>
    <input ref={ref} className={controlClass + ' ' + className} {...props} />
);
UiInput.displayName = 'UiInput';

export const UiSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className = '', ...props }, ref) =>
    <select ref={ref} className={controlClass + ' ' + className} {...props} />
);
UiSelect.displayName = 'UiSelect';

export const UiTextarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className = '', ...props }, ref) =>
    <textarea ref={ref} className={controlClass + ' resize-y ' + className} {...props} />
);
UiTextarea.displayName = 'UiTextarea';
