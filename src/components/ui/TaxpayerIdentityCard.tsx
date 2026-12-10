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
 * Shared confirmed taxpayer / passenger identity card modeled on the main
 * TaxPay payment taxpayer card. Supports typed slots for Gift Tax
 * relationship/exemption controls and Travel Tax nationality/passport entries
 * while keeping caller-owned lookup, masking, validation and actions.
 */
export function TaxpayerIdentityCard({
  name,
  identifier,
  avatar,
  meta,
  actions,
  onEditName,
  editNameAriaLabel,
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
  const identity = (
    <div className={identityClassName || undefined}>
      {onEditName ? (
        <button type="button" onClick={onEditName} aria-label={editNameAriaLabel}>
          <strong className={nameClassName || undefined} data-testid={nameTestId}>{name}</strong>
        </button>
      ) : (
        <strong className={nameClassName || undefined} data-testid={nameTestId}>{name}</strong>
      )}
      {onEditName ? (
        <small className={identifierClassName || undefined}>{identifier}</small>
      ) : (
        <span className={identifierClassName || undefined}>{identifier}</span>
      )}
      {meta}
    </div>
  );

  return (
    <div
      className={['taxpay-shared-identity-card', className].filter(Boolean).join(' ')}
      data-testid={testId}
      data-shared-identity-card="true"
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
    </div>
  );
}
