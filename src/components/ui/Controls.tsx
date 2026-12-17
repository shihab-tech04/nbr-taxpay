import React from 'react';

/** Shared TaxPay controls. Mobile-first, accessible, semantic palette; no hardcoded CSS colors. */
const controlClass =
  'min-h-11 w-full rounded-lg border border-taxpay-border bg-taxpay-surface px-3 py-2.5 text-base text-taxpay-text ' +
  'placeholder:text-taxpay-muted transition-all duration-200 ease-in-out hover:border-taxpay-primary/50 ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary ' +
  'read-only:bg-taxpay-surface-subtle read-only:text-taxpay-muted read-only:cursor-default ' +
  'aria-[invalid=true]:border-taxpay-error aria-[invalid=true]:focus-visible:outline-taxpay-error ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'quiet' | 'danger';
type UiButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };
const secondaryButtonClass =
  'border border-taxpay-border bg-taxpay-surface text-taxpay-primary hover:bg-taxpay-light active:bg-taxpay-light';
const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'border border-taxpay-primary bg-taxpay-primary text-white hover:border-taxpay-dark hover:bg-taxpay-dark active:bg-taxpay-primary-active',
  secondary: secondaryButtonClass,
  outline: secondaryButtonClass,
  quiet: 'border border-transparent bg-transparent text-taxpay-primary hover:bg-taxpay-light active:bg-taxpay-light',
  danger: 'border border-taxpay-error/45 bg-taxpay-surface text-taxpay-error hover:border-taxpay-error hover:bg-taxpay-error/10 active:bg-taxpay-error/15',
};
export const UiButton = React.forwardRef<HTMLButtonElement, UiButtonProps>(
  ({ variant = 'primary', type = 'button', className = '', ...props }, ref) =>
    <button ref={ref} type={type}
      data-button-style={variant === 'primary' ? 'primary' : 'secondary'}
      data-button-tone={variant === 'danger' ? 'destructive' : undefined}
      className={'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-semibold leading-5 transition-all duration-200 ease-in-out ' +
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary ' +
        'aria-[busy=true]:cursor-wait aria-[busy=true]:opacity-75 ' +
        'disabled:cursor-not-allowed disabled:opacity-50 ' + buttonVariants[variant] + ' ' + className}
      {...props} />
);
UiButton.displayName = 'UiButton';

export type IconButtonVariant = 'secondary' | 'danger' | 'quiet';
type UiIconButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  'aria-label': string;
  variant?: IconButtonVariant;
};
const iconButtonVariants: Record<IconButtonVariant, string> = {
  secondary:
    'border border-taxpay-border bg-taxpay-surface text-taxpay-primary hover:border-taxpay-primary/50 hover:bg-taxpay-light active:bg-taxpay-light',
  quiet:
    'border border-transparent bg-transparent text-taxpay-muted hover:border-taxpay-border hover:bg-taxpay-light hover:text-taxpay-primary active:bg-taxpay-light',
  danger:
    'border border-taxpay-error/35 bg-taxpay-surface text-taxpay-error hover:border-taxpay-error hover:bg-taxpay-error/10 active:bg-taxpay-error/15',
};
export const UiIconButton = React.forwardRef<HTMLButtonElement, UiIconButtonProps>(
  ({ variant = 'secondary', type = 'button', className = '', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-icon-only="true"
      data-button-style="icon"
      data-button-tone={variant === 'danger' ? 'destructive' : undefined}
      className={
        'inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[12px] p-0 transition-all duration-200 ease-in-out ' +
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary ' +
        'disabled:cursor-not-allowed disabled:opacity-50 ' +
        iconButtonVariants[variant] +
        (className ? ' ' + className : '')
      }
      {...props}
    />
  ),
);
UiIconButton.displayName = 'UiIconButton';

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
