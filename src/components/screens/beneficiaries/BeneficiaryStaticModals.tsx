import React from 'react';
import type { Language } from '../../../types/tax';
import { UiButton, UiInput } from '../../ui/Controls';
import { TaxPayModal } from '../../ui/TaxPayModal';

export interface BeneficiaryCreateListModalProps {
  language: Language;
  busy: boolean;
  groupLimitReached: boolean;
  listName: string;
  modalError: string;
  onListNameChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
}

export const BeneficiaryCreateListModal: React.FC<BeneficiaryCreateListModalProps> = ({
  language,
  busy,
  groupLimitReached,
  listName,
  modalError,
  onListNameChange,
  onClose,
  onSubmit,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);
  return (
    <TaxPayModal
      className="beneficiary-workflow-modal"
      title={tr('Create beneficiary list', 'উপকারভোগীর তালিকা তৈরি')}
      ariaLabel={tr('Create list', 'তালিকা তৈরি')}
      onClose={onClose}
      initialFocusSelector="#beneficiary-create-list-name"
      footer={
        <div className="flex w-full justify-end gap-2">
          <UiButton type="button" variant="outline" disabled={busy} onClick={onClose}>
            {tr('Cancel', 'বাতিল')}
          </UiButton>
          <UiButton type="submit" form="beneficiary-create-list-form" variant="primary" disabled={busy || groupLimitReached}>
            {busy ? tr('Creating…', 'তৈরি হচ্ছে…') : tr('Create list', 'তালিকা তৈরি')}
          </UiButton>
        </div>
      }
    >
      <form id="beneficiary-create-list-form" className="space-y-3 py-2" onSubmit={onSubmit}>
        <div>
          <label htmlFor="beneficiary-create-list-name" className="mb-1 block text-sm font-semibold">
            {tr('List name', 'তালিকার নাম')} *
          </label>
          <UiInput
            id="beneficiary-create-list-name"
            maxLength={80}
            required
            value={listName}
            onChange={(event) => onListNameChange(event.target.value)}
            placeholder={tr('e.g. Family or Clients', 'যেমন পরিবার বা ক্লায়েন্ট')}
          />
        </div>
        {modalError && (
          <p role="alert" className="text-sm text-taxpay-error">
            {modalError}
          </p>
        )}
      </form>
    </TaxPayModal>
  );
};

export interface BeneficiaryBulkRemoveModalProps {
  language: Language;
  busy: boolean;
  count: number;
  modalError: string;
  onClose: () => void;
  onConfirm: () => void;
}

export const BeneficiaryBulkRemoveModal: React.FC<BeneficiaryBulkRemoveModalProps> = ({
  language,
  busy,
  count,
  modalError,
  onClose,
  onConfirm,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);
  return (
    <TaxPayModal
      className="beneficiary-workflow-modal"
      title={tr('Remove selected beneficiaries?', 'নির্বাচিত উপকারভোগীদের সরাবেন?')}
      ariaLabel={tr('Confirm bulk beneficiary removal', 'একাধিক উপকারভোগী সরানো নিশ্চিত করুন')}
      onClose={onClose}
      footer={
        <div className="flex w-full justify-end gap-2">
          <UiButton type="button" variant="outline" disabled={busy} onClick={onClose}>
            {tr('Cancel', 'বাতিল')}
          </UiButton>
          <UiButton type="button" variant="primary" disabled={busy} onClick={onConfirm}>
            {busy ? tr('Removing…', 'সরানো হচ্ছে…') : tr('Remove selected', 'নির্বাচিতদের সরান')}
          </UiButton>
        </div>
      }
    >
      <p className="py-2 text-sm text-taxpay-text">
        {tr(
          `Remove ${count} selected beneficiaries from this list? Payment and tax records will not change.`,
          `এই তালিকা থেকে নির্বাচিত ${count} জন উপকারভোগী সরাবেন? পেমেন্ট বা করের রেকর্ড পরিবর্তন হবে না।`,
        )}
      </p>
      {modalError && (
        <p role="alert" className="text-sm text-taxpay-error">
          {modalError}
        </p>
      )}
    </TaxPayModal>
  );
};


