import React from 'react';
import {PaymentHeadLawInfo} from '../ui/PaymentHeadLawInfo';
import type {GiftRelationshipEligibility} from '../../services/giftTaxRelationshipEligibility';
import {GIFT_RELATIONSHIP_LAW_URL} from '../../services/giftTaxRelationshipEligibility';

export type GiftTaxDeclaredRole = 'donor' | 'facilitator';

export function giftTaxDeclaredRoleLabel(role:GiftTaxDeclaredRole,language:'en'|'bn'):string {
  return role==='donor'?(language==='bn'?'দাতা':'Donor'):(language==='bn'?'সহায়তাকারী':'Facilitator');
}

interface Props {
  language:'en'|'bn';
  mode?: 'role'|'exemption'|'both';
  role:GiftTaxDeclaredRole;
  onRoleChange:(role:GiftTaxDeclaredRole)=>void;
  claimRequested:boolean;
  onClaimChange:(requested:boolean)=>void;
  eligibility:GiftRelationshipEligibility;
  confirmed:boolean;
  canConfirm:boolean;
  onConfirm:()=>void;
}

/** Declaration only: role never determines payer identity, authorization or tax credit.
 * The info control reveals conditions; the existing R02 confirmation controls the sample estimate.
 */
export function GiftTaxRoleExemptionControls({language,role,onRoleChange,claimRequested,onClaimChange,eligibility,confirmed,canConfirm,onConfirm,mode='both'}:Props){
  const t=(en:string,bn:string)=>language==='bn'?bn:en;
  return <section className={'gift-tax-person-section'+(mode==='exemption'?' gift-tax-exemption-section':'')} data-testid="gift-tax-role-exemption">
    {mode!=='exemption'&&<fieldset className="min-w-0 border-0 p-0 m-0">
      <legend className="gift-tax-field-label">{t('Who are you acting as?','আপনি কোন ভূমিকায় আছেন?')} *</legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2" data-testid="gift-tax-declared-role">
        {(['donor','facilitator'] as const).map(value=><label key={value}
          className={'flex min-w-0 items-start gap-2 rounded-lg border p-3 cursor-pointer '+(role===value?'border-[var(--citizen-primary,#2c5ead)] bg-[var(--citizen-primary-light,#eaf2ff)]':'border-[var(--citizen-border,#dce5f0)] bg-[var(--citizen-surface,#fff)]')}>
          <input className="mt-1 shrink-0 accent-[var(--citizen-primary,#2c5ead)]" type="radio" name="gift-tax-declared-role" value={value}
            checked={role===value} onChange={()=>onRoleChange(value)} aria-label={giftTaxDeclaredRoleLabel(value,language)} aria-describedby={'gift-role-'+value+'-hint'}/>
          <span className="min-w-0"><strong className="block text-sm">{giftTaxDeclaredRoleLabel(value,language)}</strong>
            <span className="block text-sm" id={'gift-role-'+value+'-hint'}>{value==='donor'?t('I am giving this gift.','আমি এই দান করছি।'):t('I am assisting the donor.','আমি দাতাকে সহায়তা করছি।')}</span>
          </span>
        </label>)}
      </div>
    </fieldset>}
    {mode==='both'&&<p className="gift-tax-lookup-notice">{t('Your declared role does not verify payer identity or change account authorization.','আপনার ঘোষিত ভূমিকা পরিশোধকারীর পরিচয় যাচাই করে না বা অ্যাকাউন্টের অনুমতি পরিবর্তন করে না।')}</p>}
    {mode!=='role'&&<fieldset className="min-w-0 border-0 p-0 m-0">
      <legend className="gift-tax-field-label">{t('Tax exemption','কর অব্যাহতি')}</legend>
      <div className="flex items-start gap-1 mt-2">
        <label className="flex items-start gap-2 text-sm cursor-pointer min-w-0">
          <input type="checkbox" className="mt-0.5 shrink-0 accent-[var(--citizen-primary,#2c5ead)]" data-testid="gift-tax-claim-exemption"
            checked={claimRequested} onChange={e=>onClaimChange(e.target.checked)}
            aria-controls={claimRequested?'gift-tax-exemption-conditions':undefined}/>
          <span className="min-w-0">{t('Claim exemption','অব্যাহতি দাবি করুন')}{mode==='exemption'&&canConfirm&&<small className="block text-sm text-slate-600 mt-0.5">{eligibility==='full_sibling_required'?t('I declare the donee is the donor’s full sibling (sample only).','ঘোষণা করছি গ্রহীতা দাতার আপন ভাই বা বোন (শুধু নমুনা)।'):t('I declare the selected donor–donee relationship is true (sample only).','ঘোষণা করছি নির্বাচিত দাতা–গ্রহীতার সম্পর্ক সত্য (শুধু নমুনা)।')}</small>}</span>
        </label>
        <PaymentHeadLawInfo language={language} information={{
          label:t('Claim exemption','অব্যাহতি দাবি করুন'),
          title:t('Exemption conditions','অব্যাহতির শর্তাবলি'),
          content:<>          <span className="block mt-2 space-y-2">
            <span className="block">• {t('The donor and donee must have the qualifying relationship in section 4(1)(h): parent, child, spouse, or full brother or sister.','ধারা ৪(১)(জ) অনুযায়ী দাতা ও গ্রহীতার সম্পর্ক পিতা-মাতা, সন্তান, স্বামী-স্ত্রী অথবা আপন ভাই বা বোন হতে হবে।')}</span>
            <span className="block">• {t('Confirm that the selected relationship is true; a tag or TIN lookup is not proof.','নির্বাচিত সম্পর্ক সত্য বলে নিশ্চিত করুন; ট্যাগ বা টিআইএন অনুসন্ধান প্রমাণ নয়।')}</span>
            <span className="block">• {t('The separate annual ৳20,000 allowance in section 4(2) depends on prior gifts. Other exemptions and official eligibility are not verified here.','ধারা ৪(২)-এর পৃথক বার্ষিক ২০,০০০ টাকার অব্যাহতি পূর্বের দানের ওপর নির্ভরশীল। অন্যান্য অব্যাহতি ও সরকারি যোগ্যতা এখানে যাচাই করা হয় না।')}</span>
          </span>
            <span className="block mt-2">{t('Sample only — not an official exemption determination.','শুধু নমুনা — সরকারি অব্যাহতির সিদ্ধান্ত নয়।')}</span></>
        }}/>
      </div>
      {mode==='exemption'&&claimRequested&&<div id="gift-tax-exemption-conditions" className="text-sm mt-2">
        <p role="status" data-testid="gift-tax-claim-status" className="text-slate-700">
          {confirmed
            ? t('Qualifying relationship declared for sample estimate (0%).','নমুনা হিসাবের জন্য যোগ্য সম্পর্ক ঘোষিত হয়েছে (০%)।')
            : t('The selected relationship does not establish this exemption. The standard estimate remains applicable.','নির্বাচিত সম্পর্ক এই অব্যাহতি প্রতিষ্ঠা করে না। সাধারণ আনুমানিক হিসাব প্রযোজ্য থাকবে।')}
        </p>
        <p className="gift-tax-lookup-notice mt-1">{t('Sample only — not an official exemption determination.','শুধু নমুনা — সরকারি অব্যাহতির সিদ্ধান্ত নয়।')} <a href={GIFT_RELATIONSHIP_LAW_URL} target="_blank" rel="noopener noreferrer">{t('Read law','আইন দেখুন')}</a></p>
      </div>}
      {mode==='both'&&<div id="gift-tax-exemption-conditions" hidden={!claimRequested} className="text-sm">
        {claimRequested&&<>
          <p className="mt-2" role="status" data-testid="gift-tax-claim-status">{confirmed?t('Qualifying relationship confirmed — sample estimate 0%.','যোগ্য সম্পর্ক নিশ্চিত — নমুনা আনুমানিক কর ০%।'):eligibility==='full_sibling_required'?t('Confirm that the donee is a full brother or sister.','গ্রহীতা আপন ভাই বা বোন বলে নিশ্চিত করুন।'):canConfirm?t('Confirmation is required before the sample exemption is applied.','নমুনা অব্যাহতি প্রযোজ্য করার আগে নিশ্চিতকরণ প্রয়োজন।'):t('The selected relationship does not establish this exemption. The standard estimate remains applicable.','নির্বাচিত সম্পর্ক এই অব্যাহতি প্রতিষ্ঠা করে না। সাধারণ আনুমানিক হিসাব প্রযোজ্য থাকবে।')}</p>
          {canConfirm&&<button type="button" className="gift-tax-action gift-tax-action--secondary mt-2" data-testid="gift-relationship-confirm-entry" onClick={onConfirm}>
            {confirmed?t('Cancel sample confirmation','নমুনা নিশ্চিতকরণ বাতিল করুন'):eligibility==='full_sibling_required'?t('Confirm full sibling for sample','নমুনার জন্য আপন ভাইবোন নিশ্চিত করুন'):t('Confirm relationship for sample','নমুনার জন্য সম্পর্ক নিশ্চিত করুন')}
          </button>}
          <p className="gift-tax-lookup-notice mt-2">{t('Sample only — not an official exemption determination.','শুধু নমুনা — সরকারি অব্যাহতির সিদ্ধান্ত নয়।')} <a href={GIFT_RELATIONSHIP_LAW_URL} target="_blank" rel="noopener noreferrer">{t('Read law','আইন দেখুন')}</a></p>
        </>}
      </div>}
    </fieldset>}
  </section>;
}
