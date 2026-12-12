import React from 'react';
import { CreditCard, FileText } from 'lucide-react';
import type { Language, PaymentCategory } from '../../../types/tax';

export interface GuestPaymentUnifiedServiceChoiceProps {
  language: Language;
  category: PaymentCategory;
  notice: string;
  batchTaxpayerCount: number;
  onSelectService: (next: 'TAX_WITH_RETURN' | 'OTHER_TAX_PAYMENT') => void;
  onEditTaxpayers: () => void;
}

export const GuestPaymentUnifiedServiceChoice: React.FC<GuestPaymentUnifiedServiceChoiceProps> = ({
  language,
  category,
  notice,
  batchTaxpayerCount,
  onSelectService,
  onEditTaxpayers,
}) => (
  <section className="payment-unified-service-selection" aria-labelledby="unified-service-heading">
    <h3 id="unified-service-heading" className="tax-service-choice__entry-heading">
      {language === 'bn' ? 'কোন ধরনের কর পরিশোধ করতে চান?' : 'Which tax would you like to pay?'}
    </h3>
    <div className="tax-service-choice__grid tax-service-choice__tax-grid" role="group" aria-labelledby="unified-service-heading">
      {(
        [
          { id: 'TAX_WITH_RETURN' as const, Icon: FileText, en: 'Tax with Return', bn: 'রিটার্নসহ কর', descriptionEn: 'Section 173', descriptionBn: 'ধারা ১৭৩' },
          { id: 'OTHER_TAX_PAYMENT' as const, Icon: CreditCard, en: 'Other Tax', bn: 'অন্যান্য কর', descriptionEn: 'Other tax payments.', descriptionBn: 'অন্যান্য কর পরিশোধ।' },
        ]
      ).map(({ id, Icon, en, bn, descriptionEn, descriptionBn }) => (
        <button
          type="button"
          key={id}
          data-unified-tax-service={id}
          className="tax-service-choice__card"
          aria-pressed={category === id}
          onClick={() => onSelectService(id)}
        >
          <span className="tax-service-choice__icon"><Icon size={22} strokeWidth={1.9} aria-hidden="true" /></span>
          <span className="tax-service-choice__copy">
            <strong>{language === 'bn' ? bn : en}</strong>
            <span className="tax-service-choice__description">{language === 'bn' ? descriptionBn : descriptionEn}</span>
          </span>
          <span className="tax-service-choice__radio" aria-hidden="true"><span /></span>
        </button>
      ))}
    </div>
    {notice && (
      <p role="alert" className="payment-unified-service-selection__notice" data-testid="unified-return-eligibility">
        {notice}
        {batchTaxpayerCount !== 1 && (
          <button type="button" className="payment-unified-service-selection__edit" onClick={onEditTaxpayers}>
            {language === 'bn' ? 'করদাতা সম্পাদনা করুন' : 'Edit taxpayers'}
          </button>
        )}
      </p>
    )}
  </section>
);
