import {useTaxState} from '../../services/taxState';
import {TaxpayerPageHeading, TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {TaxPayTableState} from '../ui/TaxPayDataTable';
import {User1TaxpayerProfile} from './User1TaxpayerProfile';

/** Identical profile shell and field groups for every preview account (user1–user30).
 * The only variables are the authorized owner's account and registration data.
 */
export function UnifiedTaxpayerProfilePage(){
  const {language,previewAccount}=useTaxState();
  const bn=language==='bn';
  return <TaxpayerPageShell data-testid="taxpayer-unified-profile-page"
    className={'taxpayer-workspace mx-auto max-w-7xl space-y-4 pb-12 '+(bn?'font-bengali':'')}>
    <TaxpayerPageHeading className="taxpayer-page-heading--frameless"
      title={bn?'করদাতা প্রোফাইল':'Taxpayer profile'}
      description={bn?'আপনার করদাতা পরিচয়, নিবন্ধনের তথ্য ও কর সার্কেল দেখুন।':'Review your taxpayer identity, registration details and tax circle.'}/>
    {previewAccount?<User1TaxpayerProfile key={previewAccount.id} language={language} account={previewAccount}/>:
      <section className="rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5">
        <TaxPayTableState>{bn?'প্রোফাইল দেখতে লগইন করুন।':'Log in to view your profile.'}</TaxPayTableState>
      </section>}
  </TaxpayerPageShell>;
}
