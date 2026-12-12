import type { Language } from '../../types/tax';
import type { PaymentAccountProfile } from '../../services/paymentAccountProfile';
import { TaxpayerIdentityDetailCard } from '../ui/TaxpayerIdentityCard';

export function SignedInTaxpayerCard({ profile, language, id = 'guest-tin' }: {
  profile: PaymentAccountProfile | null; language: Language; id?: string;
}) {
  const tr = (en: string, bn: string) => language === 'bn' ? bn : en;
  return <TaxpayerIdentityDetailCard
    variant="signed-in"
    as="section"
    id={id}
    tabIndex={-1}
    ariaLabel={tr('Account taxpayer details', 'অ্যাকাউন্টের করদাতার তথ্য')}
    className="account-taxpayer-summary col-span-full"
    heading={<div className="account-taxpayer-summary__heading mb-3">
      <h3 className="text-sm font-semibold text-taxpay-text">{tr('Taxpayer details', 'করদাতার তথ্য')}</h3>
    </div>}
    listClassName="account-taxpayer-summary__fields grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2"
    fields={profile ? ([
      ['name', tr('Taxpayer name', 'করদাতার নাম'), language === 'bn' ? profile.nameBn : profile.nameEn],
      ['tin', tr('Taxpayer TIN', 'করদাতার টিআইএন'), profile.tin],
      ['mobile', tr('Receipt mobile', 'রসিদের মোবাইল'), profile.receiptMobile],
      ['zone', tr('Taxes Zone', 'কর অঞ্চল'), profile.taxZone],
      ['circle', tr('Taxes Circle', 'কর সার্কেল'), profile.taxCircle],
    ] as const).map(([key, label, value]) => ({
      key,
      label,
      value: value || '—',
      rowClassName: 'min-w-0',
      dtClassName: 'text-sm font-medium text-taxpay-muted',
      ddClassName: 'mt-1 break-words text-sm font-semibold text-taxpay-text',
    })) : undefined}
    emptyMessage={<p role="status" className="text-sm text-taxpay-muted">{tr('Your linked taxpayer profile is unavailable. Check your account before continuing.', 'সংযুক্ত করদাতার তথ্য পাওয়া যায়নি। এগোনোর আগে অ্যাকাউন্ট দেখুন।')}</p>}
  />;
}
