import { maskTinForDisplay } from '../../services/tinDisplay';
import { maskDisplayName } from '../../utils/nameMask';
import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { UiButton } from '../ui/Controls';
import { SelectedIdentityRail } from '../ui/SelectedIdentityRail';
import { TaxpayerIdentityCard } from '../ui/TaxpayerIdentityCard';
import { TaxpayerTinLookup, TaxpayerTinSearchResultCard } from '../ui/TaxpayerTinLookup';
import { lookupSampleTaxpayer } from '../../services/sampleTaxpayerLookup';
import { demoIncomeTaxTypeForTin, taxpayerCardClassificationLabel } from '../../services/demoIncomeTaxType';
import { resolveUnifiedTaxpayerSearch, type SavedBeneficiarySearchEntry } from '../../utils/tinLookupState';
import type { OtherTaxAllocation, OtherTaxTaxpayer } from './OtherTaxBatchComposer';
import '../../styles/taxpay-unified-v3.css';

/**
 * Frozen All Tax Payments v3 Step 1. The existing GuestPayment flow owns all
 * payer, allocation, receipt and SQL/API state. This is presentation only and
 * does not replace the original four-step Pay Tax / Travel Tax components.
 */
interface Props {
  language: 'en' | 'bn';
  primaryTin: string;
  primaryName: string;
  additional: OtherTaxTaxpayer[];
  confirmedTins: Record<string, string>;
  allocations: OtherTaxAllocation[];
  onAddPrimary: (tin: string, name: string) => void;
  onAddAdditional: (person: OtherTaxTaxpayer) => void;
  onRemove: (id: string) => void;
  error?: string;
  account?: {
    own: { tin: string; name: string } | null;
    selected: OtherTaxTaxpayer[];
    onToggleOwn: () => void;
    savedBeneficiaries: React.ReactNode;
    savedBeneficiaryPeople?: readonly SavedBeneficiarySearchEntry[];
    canAdd: (tin: string) => boolean;
    onAdd: (tin: string, name: string) => void;
    classification: (tin: string) => 'COMPANY' | 'NON_COMPANY' | null;
  };
}

const mask = maskTinForDisplay;
export function UnifiedTaxpayerWorkspace({
  language, primaryTin, primaryName, additional, confirmedTins,
  allocations, onAddPrimary, onAddAdditional, onRemove, error, account
}: Props) {
  const bn = language === 'bn';
  const tx = (en: string, bangla: string) => bn ? bangla : en;
  const [draftTin, setDraftTin] = useState('');
  const [searchedTin, setSearchedTin] = useState<string | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const searched = searchedTin === draftTin
    ? resolveUnifiedTaxpayerSearch({
        tin: draftTin,
        ownProfile: account?.own ?? null,
        savedBeneficiaries: account?.savedBeneficiaryPeople ?? [],
        lookupDatabaseTaxpayer: lookupSampleTaxpayer,
        resolveClassification: account ? account.classification : demoIncomeTaxTypeForTin,
      })
    : null;
  const classification = searched?.classification ?? null;
  const selected: OtherTaxTaxpayer[] = account?.selected ?? [
    ...(primaryTin && confirmedTins.primary === primaryTin
      ? [{id:'primary', tin:primaryTin, name:primaryName}] : []),
    ...additional.filter(p => p.tin && confirmedTins[p.id] === p.tin),
  ];
  const duplicate = selected.some(p => p.tin === draftTin) && !(account?.canAdd(draftTin));
  const validTin = /^\d{12}$/.test(draftTin);
  const supportedProfile = Boolean(searched && classification && validTin);
  const canAdd = supportedProfile && !duplicate && (!account || account.canAdd(draftTin));
  const ownClassificationLabel = account?.own
    ? taxpayerCardClassificationLabel(account.classification(account.own.tin), language)
    : undefined;
  const searchedClassificationLabel = (() => {
    const base = taxpayerCardClassificationLabel(classification, language);
    if (!account || !searched) return base;
    const sourceLabel = searched.source === 'beneficiary'
      ? (searched.listName ? tx(`Saved beneficiary · ${searched.listName}`, `সংরক্ষিত উপকারভোগী · ${searched.listName}`) : tx('Saved beneficiary', 'সংরক্ষিত উপকারভোগী'))
      : searched.source === 'self'
        ? tx('My taxpayer profile', 'আমার করদাতার প্রোফাইল')
        : tx('Not in beneficiaries', 'উপকারভোগীতে নেই');
    return base ? `${base} · ${sourceLabel}` : sourceLabel;
  })();
  const add = () => {
    if (!searched || !canAdd) return;
    const name = bn ? searched.nameBn : searched.nameEn;
    if (account) account.onAdd(searched.tin, searched.nameEn);
    else if (!selected.some(p => p.id === 'primary')) onAddPrimary(searched.tin, name);
    else onAddAdditional({id:crypto.randomUUID(),tin:searched.tin,name});
    setDraftTin(''); setSearchedTin(null);
    setPendingRemoval(null);
  };
  return <div className="payment-form-layout payment-flow-embedded__identity unified-taxpayer-workspace" data-testid="unified-taxpayer-workspace">
    <section className="payment-form-layout__sections unified-taxpayer-workspace__editor">
      {account && <section className="unified-account-identity" data-testid="unified-account-own">
        <h2 className="unified-taxpayer-workspace__heading">{tx('My taxpayer information', 'আমার করদাতার তথ্য')}</h2>
        {account.own ? <label className="unified-account-identity__card">
          <input type="checkbox" checked={selected.some(p=>p.tin===account.own?.tin)}
            onChange={()=>{
              const self=selected.find(p=>p.tin===account.own?.tin);
              if(self && allocations.some(line=>line.taxpayerId===self.id)) setPendingRemoval(self.id);
              else account.onToggleOwn();
            }} />
          <span><strong>{account.own.name}{ownClassificationLabel && <span> · {ownClassificationLabel}</span>}</strong><small>{mask(account.own.tin)}</small></span>
        </label> : <p role="status">{tx('Linked taxpayer profile is unavailable.', 'সংযুক্ত করদাতার তথ্য পাওয়া যায়নি।')}</p>}
      </section>}
      <h2 className="unified-taxpayer-workspace__heading">{account ? tx('Add other taxpayers', 'অন্যান্য করদাতা যোগ করুন') : tx('Add taxpayer', 'করদাতা যোগ করুন')}</h2>
      <p className="unified-taxpayer-workspace__subheading">
        {account
          ? tx('Search a TIN from your beneficiaries or the taxpayer database.', 'আপনার উপকারভোগী বা করদাতা ডাটাবেজ থেকে টিআইএন অনুসন্ধান করুন।')
          : tx('Enter a TIN and search.', 'টিআইএন লিখে অনুসন্ধান করুন।')}
      </p>
      <TaxpayerTinLookup
        language={language} tinId="guest-tin" nameId="unified-taxpayer-name"
        tin={draftTin} name={searched ? (bn ? searched.nameBn : searched.nameEn) : ''}
        onTinChange={value => {setDraftTin(value);setSearchedTin(null);}}
        onClear={() => {setDraftTin('');setSearchedTin(null);}}
        onSearch={() => setSearchedTin(draftTin)} canSearch={validTin}
        resultShown={Boolean(searchedTin && searchedTin === draftTin)}
        maxTinLength={12} suggestedTins={[]} omitNameField submitOnEnter showClearButton={false} directDigitEdit
        searchLabel={tx('Search taxpayer TIN','করদাতার টিআইএন অনুসন্ধান')}
        inputTestId="unified-tin-input" segmentsTestId="unified-v5-tin-blocks"
        className="unified-taxpayer-workspace__shared-lookup"
      />
      {searchedTin && (
        <div className="unified-taxpayer-workspace__result" aria-live="polite">
          {!searched && <p role="alert" className="unified-taxpayer-workspace__error">{tx('TIN information not found.', 'টিআইএন তথ্য পাওয়া যায়নি।')}</p>}
          {searched && <TaxpayerTinSearchResultCard
            key={searched.tin} language={language} tin={searched.tin}
            name={bn ? searched.nameBn : searched.nameEn}
            classification={searchedClassificationLabel}
            duplicateMessage={duplicate ? tx('Taxpayer already added.', 'করদাতা ইতিমধ্যে যোগ করা হয়েছে।') : undefined}
            classificationError={!classification
              ? tx('Income tax type is not confirmed for this sample profile.', 'এই নমুনা প্রোফাইলে আয়করের ধরন নিশ্চিত নয়।')
              : undefined}
            onAdd={add} canAdd={canAdd} testId="unified-taxpayer-search-result"
          />}
        </div>
      )}
      {account && <section className="unified-account-beneficiaries">
        <h2 className="unified-taxpayer-workspace__heading">{tx('Saved beneficiaries', 'সংরক্ষিত উপকারভোগী')}</h2>
        {account.savedBeneficiaries}
      </section>}
      {error && <p role="alert" className="unified-taxpayer-workspace__error">{error}</p>}
    </section>
    <SelectedIdentityRail prefix="unified-taxpayer-workspace"
      label={tx('Taxpayers in this payment', 'এই পেমেন্টের করদাতারা')}
      count={selected.length}
      countTestId="unified-taxpayer-count" announceCount
      emptyLabel={tx('No taxpayers added', 'কোনো করদাতা যোগ করা হয়নি')}>
        {selected.map((person,index) => {
          const count = allocations.filter(line=>line.taxpayerId===person.id).length;
          const confirming = pendingRemoval === person.id;
          const personType=account?account.classification(person.tin):demoIncomeTaxTypeForTin(person.tin);
          const personTypeLabel=taxpayerCardClassificationLabel(personType,language);
          const visibleName = person.tin === account?.own?.tin ? person.name : maskDisplayName(person.name);
          return <TaxpayerIdentityCard
            key={person.id}
            className="unified-taxpayer-workspace__person"
            contentClassName="unified-taxpayer-workspace__person-main"
            avatar={<span className="unified-taxpayer-workspace__avatar" aria-hidden="true">{index+1}</span>}
            identityClassName="unified-taxpayer-workspace__person-copy"
            name={<>{visibleName}{personTypeLabel && <span> · {personTypeLabel}</span>}</>}
            identifier={mask(person.tin)}
            identifierTag="small"
            actions={<button className="unified-taxpayer-workspace__remove" aria-label={tx('Remove ', 'সরান ') + visibleName}
              title={tx('Remove taxpayer', 'করদাতা সরান')} type="button"
              onClick={()=>count ? setPendingRemoval(person.id):onRemove(person.id)}><Trash2 size={17}/></button>}
            footer={(!personType || confirming) ? <>
              {!personType&&<p role="status" className="unified-taxpayer-workspace__error">{tx('Taxpayer type unverified. Remove this taxpayer to continue.', 'করদাতার ধরন যাচাই করা যায়নি। এগোতে এই করদাতাকে সরান।')}</p>}
              {confirming && <div className="unified-taxpayer-workspace__confirm" role="alert">
                <span>{tx('This also removes the taxpayer’s assigned payment heads. Continue?', 'এই করদাতার নির্বাচিত খাতও বাদ যাবে। এগোবেন?')}</span>
                <UiButton type="button" variant="danger" className="!min-h-9 !px-3 !py-1.5 text-sm" onClick={()=>{onRemove(person.id);setPendingRemoval(null);}}>{tx('Remove', 'সরান')}</UiButton>
                <UiButton type="button" variant="outline" className="!min-h-9 !px-3 !py-1.5 text-sm" onClick={()=>setPendingRemoval(null)}>{tx('Cancel', 'বাতিল')}</UiButton>
              </div>}
            </> : undefined}
          />;
        })}
    </SelectedIdentityRail>
  </div>;
}
