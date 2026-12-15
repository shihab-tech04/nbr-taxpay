import React from 'react';
import { recordedActivityCategoryLabel } from '../../../services/activityRecordedCategory';
import { canPayAgain } from '../../../services/payAgain';
import {
  formatSimulatedAmount,
  type SimulationTransaction,
  type SimulationUser,
} from '../../../services/simulatedPaymentsApi';
import { transactionYearLabel } from '../../../services/transactionTableSummary';
import type { Language } from '../../../types/tax';
import { TaxPayModal } from '../../ui/TaxPayModal';
import { PaymentStatusBadge } from '../../ui/PaymentStatusBadge';
import { StatusHistoryTimeline } from '../../ui/StatusHistoryTimeline';
import type {
  CanonicalPaymentStatus,
  PaymentStatusHistoryEntry,
} from '../../../services/paymentStatusLifecycle';
import { PaymentLifecycleDetails } from '../EventBasedTaxLedger';

interface PaymentActivityDetailModalProps {
  language: Language;
  selectedPayment: SimulationTransaction;
  userId: SimulationUser;
  view: 'beneficiary' | 'payer';
  currentStatus?: CanonicalPaymentStatus;
  statusHistory?: readonly PaymentStatusHistoryEntry[];
  allocationDisplayName: (beneficiary: SimulationUser) => string;
  allocationLabel: (beneficiary: SimulationUser) => React.ReactNode;
  lifecycleParts: (tx: SimulationTransaction) => {
    events: { id: string; title: string; occurredAt: string; source: string; note?: string }[];
    allocations: { id: string; title: string; assessmentYear: string; amountMinor: number }[];
  };
  onClose: () => void;
  onPayAgain: (record: SimulationTransaction) => void;
  onRequestCorrection: (reference: string) => void;
}

export function PaymentActivityDetailModal({
  language,
  selectedPayment,
  userId,
  view,
  currentStatus = 'RECORDED',
  statusHistory = [],
  allocationDisplayName,
  allocationLabel,
  lifecycleParts,
  onClose,
  onPayAgain,
  onRequestCorrection,
}: PaymentActivityDetailModalProps) {
  const txt = (en: string, bengali: string) => (language === 'bn' ? bengali : en);

  return (
    <TaxPayModal title={txt('Payment details', 'পেমেন্টের বিবরণ')} onClose={onClose} hideFooter className="taxpayer-transaction-detail">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc]/70 px-4 py-2.5">
        <span className="text-[13px] font-normal text-[#64748b]">
          {txt('Current payment status', 'বর্তমান পেমেন্টের অবস্থা')}
        </span>
        <PaymentStatusBadge status={currentStatus} language={language} testId="activity-detail-status-badge" />
      </div>
      <PaymentLifecycleDetails
        language={language}
        record={{
          reference: selectedPayment.id,
          transactionId: selectedPayment.transactionId,
          payerName: selectedPayment.payer,
          taxpayerName:
            selectedPayment.allocations.length === 1
              ? allocationDisplayName(selectedPayment.allocations[0].beneficiary)
              : undefined,
          assessmentYear: [
            ...new Set(selectedPayment.allocations.map(a => transactionYearLabel(a.assessmentYear, language))),
          ].join(', '),
          paymentType: [
            ...new Set(selectedPayment.allocations.map(a => recordedActivityCategoryLabel(a.category, language))),
          ].join(', '),
          amountMinor: selectedPayment.totalMinor,
          createdAt: selectedPayment.createdAt,
          status: currentStatus,
          financialReceiptStatus: txt('Not verified', 'যাচাই হয়নি'),
          taxCreditStatus: txt('Not verified', 'যাচাই হয়নি'),
          source: 'TaxPay SQL',
          ...lifecycleParts(selectedPayment),
        }}
      />
      {statusHistory.length > 0 && (
        <div className="mt-4">
          <StatusHistoryTimeline entries={statusHistory} language={language} testId="activity-detail-status-history" />
        </div>
      )}
      <section className="mt-4 rounded-lg border border-taxpay-border p-3" aria-label={txt('Allocation identities', 'বরাদ্দের পরিচয়')}>
        <ul className="divide-y divide-taxpay-border">
          {selectedPayment.allocations.map(a => (
            <li key={a.id} className="py-2 text-sm">
              {allocationLabel(a.beneficiary)} · {recordedActivityCategoryLabel(a.category, language)} ·{' '}
              {transactionYearLabel(a.assessmentYear, language)} · {formatSimulatedAmount(a.amountMinor, language)}
            </li>
          ))}
        </ul>
      </section>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {canPayAgain(selectedPayment, userId ?? '', view) && (
          <button
            type="button"
            data-testid="pay-again-details"
            onClick={() => onPayAgain(selectedPayment)}
            className="min-h-11 rounded-lg border border-taxpay-border px-4 text-sm text-taxpay-primary"
          >
            {txt('Pay again', 'আবার পরিশোধ')}
          </button>
        )}
        <button
          type="button"
          onClick={() => onRequestCorrection(selectedPayment.id)}
          className="min-h-11 rounded-lg border border-taxpay-border px-4 text-sm text-taxpay-primary"
        >
          {txt('Request correction', 'সংশোধনের আবেদন')}
        </button>
      </div>
    </TaxPayModal>
  );
}
