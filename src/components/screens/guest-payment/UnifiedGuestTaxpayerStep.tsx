import React from 'react';
import { demoIncomeTaxTypeForTin, resolveUnifiedIncomeTaxType } from '../../../services/demoIncomeTaxType';
import type { PaymentAccountProfile } from '../../../services/paymentAccountProfile';
import type { Language, PaymentCategory } from '../../../types/tax';
import { type OtherTaxAllocation, type OtherTaxTaxpayer } from '../OtherTaxBatchComposer';
import { SavedBeneficiaryPicker } from '../SavedBeneficiaryPicker';
import { UnifiedTaxpayerWorkspace } from '../UnifiedTaxpayerWorkspace';
import type { GuestErrorField } from './constants';

export interface UnifiedGuestTaxpayerStepProps {
  mode: 'account' | 'guest';
  language: Language;
  category: PaymentCategory;
  taxpayerTin: string;
  otherTaxpayerName: string;
  signedInPayerName: string;
  signedInProfile: PaymentAccountProfile | null;
  beneficiaryRefreshKey: number;
  availableSavedTins: string[] | null;
  savedBeneficiaryPeople: Array<{ tin: string; display_name?: string | null; listName?: string | null }> | null;
  additionalTaxpayers: OtherTaxTaxpayer[];
  selectedAccountRecipients: OtherTaxTaxpayer[];
  confirmedOtherTaxTins: Record<string, string>;
  otherTaxLines: OtherTaxAllocation[];
  unifiedOtherTaxParkedLines: OtherTaxAllocation[];
  errorField: GuestErrorField | null;
  errorMessage: string;
  clearValidationError: () => void;
  setValidationError: (message: string, field: GuestErrorField, headId?: number | null) => void;
  onManageBeneficiaries?: () => void;
  onSetAvailableSavedTins: (tins: string[] | null) => void;
  onSetSavedBeneficiaryPeople: (people: Array<{ tin: string; display_name?: string | null; listName?: string | null }> | null) => void;
  onAddAccountRecipient: (tin: string, name: string) => void;
  onReplaceAccountRecipients: (requested: OtherTaxTaxpayer[]) => void;
  onCanAddAccountRecipient: (tin: string) => boolean;
  onSetOtherTaxLines: React.Dispatch<React.SetStateAction<OtherTaxAllocation[]>>;
  onSetUnifiedOtherTaxParkedLines: React.Dispatch<React.SetStateAction<OtherTaxAllocation[]>>;
  onSetAdditionalTaxpayers: React.Dispatch<React.SetStateAction<OtherTaxTaxpayer[]>>;
  onSetConfirmedOtherTaxTins: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onSetTin: React.Dispatch<React.SetStateAction<string>>;
  onSetOtherTaxpayerName: React.Dispatch<React.SetStateAction<string>>;
  onSetLastSearchedTin: React.Dispatch<React.SetStateAction<string | null>>;
  onSetIncomeTaxType: React.Dispatch<React.SetStateAction<'NON_COMPANY' | 'COMPANY' | null>>;
  onSetCategory: React.Dispatch<React.SetStateAction<PaymentCategory>>;
  onSetUnifiedReturnSelectionNotice: React.Dispatch<React.SetStateAction<string>>;
}

export const UnifiedGuestTaxpayerStep: React.FC<UnifiedGuestTaxpayerStepProps> = ({
  mode,
  language,
  category,
  taxpayerTin,
  otherTaxpayerName,
  signedInPayerName,
  signedInProfile,
  beneficiaryRefreshKey,
  availableSavedTins,
  savedBeneficiaryPeople,
  additionalTaxpayers,
  selectedAccountRecipients,
  confirmedOtherTaxTins,
  otherTaxLines,
  unifiedOtherTaxParkedLines,
  errorField,
  errorMessage,
  clearValidationError,
  setValidationError,
  onManageBeneficiaries,
  onSetAvailableSavedTins,
  onSetSavedBeneficiaryPeople,
  onAddAccountRecipient,
  onReplaceAccountRecipients,
  onCanAddAccountRecipient,
  onSetOtherTaxLines,
  onSetUnifiedOtherTaxParkedLines,
  onSetAdditionalTaxpayers,
  onSetConfirmedOtherTaxTins,
  onSetTin,
  onSetOtherTaxpayerName,
  onSetLastSearchedTin,
  onSetIncomeTaxType,
  onSetCategory,
  onSetUnifiedReturnSelectionNotice,
}) => {
  if (mode === 'account') {
    return (
      <UnifiedTaxpayerWorkspace
        language={language}
        primaryTin={taxpayerTin}
        primaryName={otherTaxpayerName}
        additional={additionalTaxpayers}
        confirmedTins={confirmedOtherTaxTins}
        allocations={otherTaxLines.length ? otherTaxLines : unifiedOtherTaxParkedLines}
        error={errorField === 'tin' || errorField === 'incomeTaxType' ? errorMessage : undefined}
        onAddPrimary={onAddAccountRecipient}
        onAddAdditional={p => onAddAccountRecipient(p.tin, p.name)}
        onRemove={id => onReplaceAccountRecipients(selectedAccountRecipients.filter(p => p.id !== id))}
        account={{
          own: signedInProfile ? { tin: signedInProfile.tin, name: signedInPayerName } : null,
          selected: selectedAccountRecipients,
          onToggleOwn: () => {
            if (!signedInProfile) return;
            onReplaceAccountRecipients(
              selectedAccountRecipients.some(p => p.tin === signedInProfile.tin)
                ? selectedAccountRecipients.filter(p => p.tin !== signedInProfile.tin)
                : [{ id: crypto.randomUUID(), tin: signedInProfile.tin, name: signedInPayerName }, ...selectedAccountRecipients],
            );
          },
          canAdd: onCanAddAccountRecipient,
          onAdd: onAddAccountRecipient,
          classification: (tinValue: string) =>
            demoIncomeTaxTypeForTin(tinValue) ?? (availableSavedTins?.includes(tinValue) ? 'NON_COMPANY' : null),
          savedBeneficiaryPeople: savedBeneficiaryPeople ?? [],
          onManageBeneficiaries,
          savedBeneficiaries: (
            <SavedBeneficiaryPicker
              key={beneficiaryRefreshKey}
              language={language}
              allowMultiple
              hideManageButton
              hideSearchInput
              hideSelectionCount
              selectedTins={selectedAccountRecipients.filter(p => p.tin !== signedInProfile?.tin).map(p => p.tin)}
              onAvailableTins={onSetAvailableSavedTins}
              onAvailablePeople={onSetSavedBeneficiaryPeople}
              onManage={onManageBeneficiaries}
              onChoose={people => {
                if (!signedInProfile || !availableSavedTins) return;
                const preserved = selectedAccountRecipients.filter(p => p.tin === signedInProfile.tin || !availableSavedTins.includes(p.tin));
                const saved = people
                  .filter(p => p.tin !== signedInProfile.tin && availableSavedTins.includes(p.tin))
                  .map(p => ({ ...p, id: selectedAccountRecipients.find(old => old.tin === p.tin)?.id ?? crypto.randomUUID() }));
                const requested = [...preserved, ...saved];
                const removed = selectedAccountRecipients.find(
                  p => !requested.some(n => n.tin === p.tin) && [...otherTaxLines, ...unifiedOtherTaxParkedLines].some(l => l.taxpayerId === p.id),
                );
                if (removed) {
                  setValidationError(
                    language === 'bn' ? 'নির্বাচিত খাতসহ করদাতা সরাতে ডান পাশের তালিকা ব্যবহার করুন।' : 'To remove a taxpayer with assigned payment heads, use the selected taxpayer list.',
                    'tin',
                  );
                  return;
                }
                onReplaceAccountRecipients(requested);
              }}
            />
          ),
        }}
      />
    );
  }

  return (
    <UnifiedTaxpayerWorkspace
      language={language}
      primaryTin={taxpayerTin}
      primaryName={otherTaxpayerName}
      additional={additionalTaxpayers}
      confirmedTins={confirmedOtherTaxTins}
      allocations={otherTaxLines.length ? otherTaxLines : unifiedOtherTaxParkedLines}
      error={errorField === 'tin' ? errorMessage : undefined}
      onAddPrimary={(newTin, newName) => {
        onSetTin(newTin);
        onSetOtherTaxpayerName(newName);
        onSetLastSearchedTin(newTin);
        onSetConfirmedOtherTaxTins(current => ({ ...current, primary: newTin }));
        if (category === 'TAX_WITH_RETURN') {
          onSetIncomeTaxType(resolveUnifiedIncomeTaxType(newTin, demoIncomeTaxTypeForTin));
        }
        clearValidationError();
      }}
      onAddAdditional={person => {
        onSetAdditionalTaxpayers(current => [...current, person]);
        onSetConfirmedOtherTaxTins(current => ({ ...current, [person.id]: person.tin }));
        if (category === 'TAX_WITH_RETURN') {
          onSetCategory('OTHER_TAX_PAYMENT');
          if (unifiedOtherTaxParkedLines.length) {
            onSetOtherTaxLines(unifiedOtherTaxParkedLines);
            onSetUnifiedOtherTaxParkedLines([]);
          }
          onSetUnifiedReturnSelectionNotice(
            language === 'bn'
              ? 'একাধিক করদাতার জন্য অন্যান্য কর নির্বাচন করা হয়েছে। রিটার্নসহ কর কেবল একজনের জন্য।'
              : 'Other tax is selected for multiple taxpayers. Tax with Return is available for one taxpayer only.',
          );
        }
        clearValidationError();
      }}
      onRemove={id => {
        if (id === 'primary') {
          const [promote, ...rest] = additionalTaxpayers;
          onSetTin(promote?.tin ?? '');
          onSetOtherTaxpayerName(promote?.name ?? '');
          onSetLastSearchedTin(promote?.tin ?? null);
          onSetAdditionalTaxpayers(rest);
          onSetConfirmedOtherTaxTins(current => {
            const next = { ...current };
            delete next.primary;
            if (promote) {
              delete next[promote.id];
              next.primary = promote.tin;
            }
            return next;
          });
          onSetOtherTaxLines(current =>
            current.filter(line => line.taxpayerId !== 'primary').map(line => (line.taxpayerId === promote?.id ? { ...line, taxpayerId: 'primary' } : line)),
          );
          onSetUnifiedOtherTaxParkedLines(current =>
            current.filter(line => line.taxpayerId !== 'primary').map(line => (line.taxpayerId === promote?.id ? { ...line, taxpayerId: 'primary' } : line)),
          );
          if (category === 'TAX_WITH_RETURN') {
            onSetIncomeTaxType(resolveUnifiedIncomeTaxType(promote?.tin, demoIncomeTaxTypeForTin));
          }
        } else {
          onSetAdditionalTaxpayers(current => current.filter(person => person.id !== id));
          onSetConfirmedOtherTaxTins(current => {
            const next = { ...current };
            delete next[id];
            return next;
          });
          onSetOtherTaxLines(current => current.filter(line => line.taxpayerId !== id));
          onSetUnifiedOtherTaxParkedLines(current => current.filter(line => line.taxpayerId !== id));
        }
        onSetUnifiedReturnSelectionNotice('');
        clearValidationError();
      }}
    />
  );
};
