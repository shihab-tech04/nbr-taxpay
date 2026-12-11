import React from 'react';

export interface TaxpayerIdentityCardProps {
  /** Primary display name (masked or formatted by the caller). */
  name: React.ReactNode;
  /** Masked TIN, passport, or secondary identifier line. */
  identifier: React.ReactNode;
  /** Optional avatar/index badge (used by Travel Tax passenger list). */
  avatar?: React.ReactNode;
  /** Optional metadata slot (e.g. Gift Tax donee relationship & exemption status). */
  meta?: React.ReactNode;
  /** Optional action buttons slot (Change, Edit, Withdraw, Remove). */
  actions?: React.ReactNode;
  /** Optional click-to-edit handler for the name button (used by Travel Tax). */
  onEditName?: () => void;
  editNameAriaLabel?: string;
  /** Optional HTML tag for the identifier line (defaults to small when editable, span otherwise). */
  identifierTag?: 'span' | 'small';
  /** Optional footer slot rendered beneath the main identity row (e.g. inline confirmation or status). */
  footer?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  identityClassName?: string;
  nameClassName?: string;
  identifierClassName?: string;
  actionsClassName?: string;
  testId?: string;
  nameTestId?: string;
  dataAttributes?: Record<string, string | undefined>;
}

/**
 * Authoritative shared pure-presentation confirmed taxpayer / passenger
 * identity card derived from the main TaxPay payment taxpayer card. Supports
 * typed slots for Gift Tax relationship/exemption controls, main payment
 * selected rail items, and Travel Tax nationality/passport entries while
 * keeping caller-owned lookup, masking, validation and actions.
 */
export function TaxpayerIdentityCard({
  name,
  identifier,
  avatar,
  meta,
  actions,
  onEditName,
  editNameAriaLabel,
  identifierTag,
  footer,
  className = '',
  contentClassName,
  identityClassName = '',
  nameClassName = '',
  identifierClassName = '',
  actionsClassName = '',
  testId,
  nameTestId,
  dataAttributes,
}: TaxpayerIdentityCardProps) {
  const IdentifierTag = identifierTag ?? (onEditName ? 'small' : 'span');
  const identity = (
    <div className={identityClassName || undefined}>
      {onEditName ? (
        <button type="button" onClick={onEditName} aria-label={editNameAriaLabel}>
          <strong className={nameClassName || undefined} data-testid={nameTestId}>{name}</strong>
        </button>
      ) : (
        <strong className={nameClassName || undefined} data-testid={nameTestId}>{name}</strong>
      )}
      <IdentifierTag className={identifierClassName || undefined}>{identifier}</IdentifierTag>
      {meta}
    </div>
  );

  return (
    <div
      className={['taxpay-shared-identity-card', className].filter(Boolean).join(' ')}
      data-testid={testId}
      data-shared-identity-card="true"
      data-identity-variant="confirmed"
      {...dataAttributes}
    >
      {contentClassName ? (
        <div className={contentClassName}>
          {avatar}
          {identity}
          {actions && (actionsClassName ? <div className={actionsClassName}>{actions}</div> : actions)}
        </div>
      ) : (
        <>
          {avatar}
          {identity}
          {actions && (actionsClassName ? <div className={actionsClassName}>{actions}</div> : actions)}
        </>
      )}
      {footer}
    </div>
  );
}

export interface TaxpayerIdentityDetailField {
  key: string;
  label: React.ReactNode;
  value: React.ReactNode;
  rowClassName?: string;
  dtClassName?: string;
  ddClassName?: string;
  ddTestId?: string;
}

export interface TaxpayerIdentityDetailCardProps {
  /** 'lookup' for TIN search preview cards; 'signed-in' for own-account summary cards. */
  variant: 'lookup' | 'signed-in';
  as?: 'div' | 'section';
  id?: string;
  tabIndex?: number;
  className?: string;
  testId?: string;
  role?: React.AriaRole;
  ariaLive?: 'off' | 'polite' | 'assertive';
  ariaAtomic?: boolean;
  ariaLabel?: string;
  heading?: React.ReactNode;
  fields?: readonly TaxpayerIdentityDetailField[];
  emptyMessage?: React.ReactNode;
  listClassName?: string;
  listTestId?: string;
  footer?: React.ReactNode;
}

/**
 * Authoritative shared structured taxpayer identity card derived from the main
 * payment taxpayer card (`.taxpayer-tin-lookup__result-card` and
 * `.account-taxpayer-summary`). Consumed by `TaxpayerTinSearchResultCard`
 * (main payments, Gift Tax lookup, Beneficiaries, Authorization) and
 * `SignedInTaxpayerCard` (signed-in own-account payment).
 */
export function TaxpayerIdentityDetailCard({
  variant,
  as = 'div',
  id,
  tabIndex,
  className = '',
  testId,
  role,
  ariaLive,
  ariaAtomic,
  ariaLabel,
  heading,
  fields,
  emptyMessage,
  listClassName,
  listTestId,
  footer,
}: TaxpayerIdentityDetailCardProps) {
  const Container = as;
  return (
    <Container
      id={id}
      tabIndex={tabIndex}
      className={['taxpay-shared-identity-card', className].filter(Boolean).join(' ')}
      data-testid={testId}
      data-shared-identity-card="true"
      data-identity-variant={variant}
      role={role}
      aria-live={ariaLive}
      aria-atomic={ariaAtomic}
      aria-label={ariaLabel}
    >
      {heading}
      {fields && fields.length > 0 ? (
        <dl className={listClassName} data-testid={listTestId}>
          {fields.map((field) => (
            <div key={field.key} className={field.rowClassName}>
              <dt className={field.dtClassName}>{field.label}</dt>
              <dd className={field.ddClassName} data-testid={field.ddTestId}>{field.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        emptyMessage ?? null
      )}
      {footer}
    </Container>
  );
}
