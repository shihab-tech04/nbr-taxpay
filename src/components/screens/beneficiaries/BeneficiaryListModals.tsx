import React from 'react';
import { ChevronRight, FileSpreadsheet, Trash2, UserPlus } from 'lucide-react';
import type { Beneficiary, BeneficiaryList } from '../../../services/beneficiaries';
import type { Language } from '../../../types/tax';
import { UiButton, UiInput } from '../../ui/Controls';
import { SearchableSelect } from '../../ui/SearchableSelect';
import { TaxPayModal } from '../../ui/TaxPayModal';

export interface BeneficiaryEntryChoiceModalProps {
  language: Language;
  onClose: () => void;
  onSelectFlow: (flow: 'single' | 'bulk') => void;
}

export const BeneficiaryEntryChoiceModal: React.FC<BeneficiaryEntryChoiceModalProps> = ({
  language,
  onClose,
  onSelectFlow,
}) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  return (
    <TaxPayModal
      title={tr('Add beneficiary', 'উপকারভোগী যোগ')}
      ariaLabel={tr('Choose how to add beneficiaries', 'কীভাবে উপকারভোগী যোগ করবেন')}
      className="beneficiary-workflow-modal beneficiary-choice-modal"
      hideFooter
      initialFocusSelector="#beneficiary-entry-single"
      onClose={onClose}
    >
      <div className="beneficiary-entry-choice">
        <p className="beneficiary-entry-choice__intro">{tr('How would you like to add beneficiaries?', 'কীভাবে উপকারভোগী যোগ করতে চান?')}</p>
        <div className="beneficiary-entry-choice__grid" role="group" aria-label={tr('Beneficiary entry method', 'উপকারভোগী যোগ করার পদ্ধতি')}>
          <button id="beneficiary-entry-single" type="button" className="tax-service-choice__card beneficiary-entry-choice__card" onClick={() => onSelectFlow('single')}>
            <span className="tax-service-choice__icon beneficiary-entry-choice__icon"><UserPlus size={22} aria-hidden="true" /></span>
            <span className="tax-service-choice__copy">
              <strong>{tr('Add one beneficiary', 'একজন উপকারভোগী যোগ')}</strong>
              <span className="tax-service-choice__description">{tr('Enter a TIN and an optional name.', 'টিআইএন ও ঐচ্ছিক নাম লিখুন।')}</span>
            </span>
            <ChevronRight size={20} className="beneficiary-entry-choice__arrow" aria-hidden="true" />
          </button>
          <button type="button" className="tax-service-choice__card beneficiary-entry-choice__card" onClick={() => onSelectFlow('bulk')}>
            <span className="tax-service-choice__icon beneficiary-entry-choice__icon"><FileSpreadsheet size={22} aria-hidden="true" /></span>
            <span className="tax-service-choice__copy">
              <strong>{tr('Import from Excel', 'এক্সেল থেকে আমদানি')}</strong>
              <span className="tax-service-choice__description">{tr('Add multiple beneficiaries from an .xlsx file.', '.xlsx ফাইল থেকে একাধিক উপকারভোগী যোগ করুন।')}</span>
            </span>
            <ChevronRight size={20} className="beneficiary-entry-choice__arrow" aria-hidden="true" />
          </button>
        </div>
      </div>
    </TaxPayModal>
  );
};

export interface BeneficiaryEditListModalProps {
  language: Language;
  busy: boolean;
  editingListName: string;
  modalError: string;
  onNameChange: (value: string) => void;
  onRequestDelete: () => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
}

export const BeneficiaryEditListModal: React.FC<BeneficiaryEditListModalProps> = ({
  language,
  busy,
  editingListName,
  modalError,
  onNameChange,
  onRequestDelete,
  onClose,
  onSubmit,
}) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  return (
    <TaxPayModal
      className="beneficiary-workflow-modal"
      title={tr('Edit beneficiary list', 'উপকারভোগীর তালিকা সম্পাদনা')}
      ariaLabel={tr('Edit beneficiary list', 'উপকারভোগীর তালিকা সম্পাদনা')}
      initialFocusSelector="#beneficiary-edit-list-name"
      onClose={onClose}
      footer={
        <div className="beneficiary-list-edit__footer">
          <UiButton type="button" variant="quiet" disabled={busy} className="gap-2 text-taxpay-error hover:bg-taxpay-error/10" onClick={onRequestDelete}>
            <Trash2 size={17} aria-hidden="true" />
            {tr('Delete list', 'তালিকা মুছুন')}
          </UiButton>
          <div className="flex items-center gap-2">
            <UiButton type="button" variant="outline" disabled={busy} onClick={onClose}>{tr('Cancel', 'বাতিল')}</UiButton>
            <UiButton type="submit" form="beneficiary-edit-list-form" variant="primary" disabled={busy}>{busy ? tr('Saving…', 'সংরক্ষণ হচ্ছে…') : tr('Save changes', 'পরিবর্তন সংরক্ষণ')}</UiButton>
          </div>
        </div>
      }
    >
      <form id="beneficiary-edit-list-form" className="space-y-3 py-2" onSubmit={onSubmit}>
        <div>
          <label htmlFor="beneficiary-edit-list-name" className="mb-1 block text-sm font-semibold">{tr('List name', 'তালিকার নাম')} *</label>
          <UiInput id="beneficiary-edit-list-name" maxLength={80} required value={editingListName} onChange={(event) => onNameChange(event.target.value)} />
        </div>
        {modalError && <p role="alert" className="text-sm text-taxpay-error">{modalError}</p>}
      </form>
    </TaxPayModal>
  );
};

export interface BeneficiaryDeleteListModalProps {
  language: Language;
  busy: boolean;
  editingList: BeneficiaryList;
  lists: BeneficiaryList[];
  people: Beneficiary[];
  transferTarget: string;
  modalError: string;
  nonEmptyErrorText: string;
  onTransferTargetChange: (value: string) => void;
  onClose: () => void;
  onConfirmDelete: () => void;
}

export const BeneficiaryDeleteListModal: React.FC<BeneficiaryDeleteListModalProps> = ({
  language,
  busy,
  editingList,
  lists,
  people,
  transferTarget,
  modalError,
  nonEmptyErrorText,
  onTransferTargetChange,
  onClose,
  onConfirmDelete,
}) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  const hasMembers = people.some((person) => person.list_id === editingList.id);
  return (
    <TaxPayModal
      className="beneficiary-workflow-modal"
      title={tr('Delete beneficiary list?', 'উপকারভোগীর তালিকা মুছবেন?')}
      ariaLabel={tr('Confirm list deletion', 'তালিকা মুছে ফেলা নিশ্চিত করুন')}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <UiButton type="button" variant="outline" disabled={busy} onClick={onClose}>{tr('Cancel', 'বাতিল')}</UiButton>
          <UiButton type="button" variant="primary" disabled={busy || (hasMembers && !lists.some((list) => list.id === transferTarget && list.id !== editingList.id))} className="gap-2" onClick={onConfirmDelete}>
            <Trash2 size={17} aria-hidden="true" />
            {busy ? tr('Deleting…', 'মুছে ফেলা হচ্ছে…') : tr('Delete list', 'তালিকা মুছুন')}
          </UiButton>
        </div>
      }
    >
      <p className="text-sm text-taxpay-text">
        {hasMembers
          ? nonEmptyErrorText
          : tr(`Delete “${editingList.name}”? This cannot be undone. Existing payment and tax records will not be affected.`, `“${editingList.name}” তালিকা মুছে ফেলবেন? এটি ফিরিয়ে আনা যাবে না। বিদ্যমান পেমেন্ট বা করের রেকর্ড পরিবর্তন হবে না।`)}
      </p>
      {hasMembers && (
        <div className="mt-3">
          <label htmlFor="beneficiary-transfer-destination" className="mb-1 block text-sm font-semibold">{tr('Transfer to list', 'যে তালিকায় স্থানান্তর করবেন')}</label>
          <SearchableSelect
            id="beneficiary-transfer-destination"
            language={language}
            value={transferTarget}
            onChange={onTransferTargetChange}
            ariaLabel={tr('Transfer to list', 'যে তালিকায় স্থানান্তর করবেন')}
            searchPlaceholder={tr('Search lists', 'তালিকা খুঁজুন')}
            options={lists.filter((list) => list.id !== editingList.id).map((list) => ({ value: list.id, label: list.name }))}
          />
        </div>
      )}
      {modalError && <p role="alert" className="mt-2 text-sm text-taxpay-error">{modalError}</p>}
    </TaxPayModal>
  );
};
